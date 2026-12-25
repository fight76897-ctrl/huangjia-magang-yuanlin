import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {build} from 'vite'
import {chromium} from 'playwright'
import * as T from 'three'
import {createJet} from '../../src/gameplay/demolition/jet.js'
import {kit} from '../../src/shared/utils/draw.js'
import {boundary,contains,segmentDistance} from '../../src/world/map/layout.js'

const folder='local/test-output/special-jet',entry='jet-probe.js'
mkdirSync(folder,{recursive:true})
const report={simulations:[],browser:[]}
const idle={x:0,z:0},forward={x:0,z:-1}
function simulate(dt){
  const group=new T.Group(),k=kit(group),camera=new T.PerspectiveCamera(59,1.5,.075,330)
  k.building('high');k.wall(0,-38,48,.04,39);k.building('roof');k.wall(0,-85,33,28,25)
  k.building([34,-8,19]);k.wall(34,-8,.32,.32,9);k.building(null)
  const map={collision:k.finish(),fallen:new Set()}
  camera.position.set(3,7,15);camera.lookAt(2,1,-5)
  const initial=camera.clone(),pos=new T.Vector3(0,0,0),start=pos.clone(),jet=createJet({group,map,camera,small:false})
  const root=group.getObjectByName('JumpJet'),body=root.getObjectByName('JetBank'),main=root.getObjectByName('Main rotor'),tail=root.getObjectByName('Tail rotor')
  const step=(stick=idle,yaw=0,boost=false,vertical=0)=>{jet.update(dt,stick,yaw,0,boost,vertical);jet.view()}
  const run=(seconds,...args)=>{for(let i=0;i<Math.round(seconds/dt);i++)step(...args)}
  assert(!jet.active&&!root.visible&&jet.muzzle.isObject3D)
  assert(jet.launch(pos,0)&&!jet.launch(pos,1));assert(jet.active&&root.visible&&jet.position!==pos)
  const hover=jet.position.clone(),eye=camera.position.clone()
  run(1);assert(jet.position.equals(hover)&&camera.position.distanceTo(eye)<.3&&Math.abs(body.position.y)>.01)
  const ray=new T.Ray();jet.aim(ray);assert(ray.direction.z<-.9&&ray.direction.y<-.3)
  assert(ray.direction.angleTo(camera.getWorldDirection(new T.Vector3()))<1e-5)
  assert(ray.at(20,new T.Vector3()).project(camera).setZ(0).length()<1e-5)
  assert(jet.muzzle.getWorldPosition(new T.Vector3()).distanceTo(jet.position)>4)
  assert(main.rotation.y>12&&tail.rotation.x< -20)
  const first=jet.rocketMuzzle;jet.cyclePod();assert(first.position.x*jet.rocketMuzzle.position.x<0)
  let crossed=false,maxRise=0,roof=false
  for(let i=0;i<Math.ceil(4/dt);i++){
    const before=jet.position.clone();step(forward,0,true,-1)
    const p=jet.position;maxRise=Math.max(maxRise,p.y-before.y)
    assert(p.y>=10&&p.y<=115&&Math.abs(p.y-before.y)<=24*dt+1e-6,'vertical teleport')
    if(Math.abs(p.z+38)<5.3){crossed=true;assert(p.y>=45,'thin wall penetration')}
    if(Math.abs(p.z+85)<19){roof=true;assert(p.y>=31,'roof penetration')}
    assert(Math.abs(camera.matrixWorld.elements[1])<1e-6,'camera inherited bank')
  }
  assert(crossed&&roof&&jet.position.z< -100&&main.rotation.y>80&&tail.rotation.x< -130)
  run(.35,forward,1.5,true,1);assert(body.rotation.z<-.1&&jet.position.x>2,'no steering or roll')
  run(1.7,idle,1.5);const rest=jet.position.clone();run(1,idle,1.5)
  assert(jet.position.distanceTo(rest)<.001&&Math.abs(body.rotation.z)<.01,'drifting hover')
  run(9,idle,Math.PI-.01,true,1);assert.equal(jet.position.y,115)
  step(idle,-Math.PI+.01);assert(Math.abs(body.rotation.z)<.05,'yaw wrap rolled the jet')
  jet.reset();jet.reset();step();assert(!jet.active&&!root.visible&&pos.equals(start))
  assert(camera.position.equals(initial.position)&&camera.quaternion.equals(initial.quaternion)&&camera.fov===initial.fov)
  const reverse={x:0,z:1},line=new T.Ray()
  let maxSwing=0
  assert(jet.launch(pos,Math.PI))
  for(let i=0;i<Math.ceil(3/dt);i++){
    const before=camera.quaternion.clone()
    step(i*dt<1.6?reverse:idle,i*dt<1.6?Math.PI:0,true,-1)
    maxSwing=Math.max(maxSwing,before.angleTo(camera.quaternion))
    line.origin.copy(jet.position);line.direction.subVectors(camera.position,jet.position).normalize()
    const obstruction=map.collision.rayIntersect(line)
    assert(!obstruction||obstruction.distance>camera.position.distanceTo(jet.position),'camera behind wall')
  }
  assert(maxSwing<8*dt,'camera snapped during reverse or sudden turn');jet.reset()
  assert(jet.launch(new T.Vector3(34,0,-8),0)&&jet.position.y>=25,'missed tree canopy');jet.reset()
  assert(jet.launch(new T.Vector3(0,0,-85),0)&&jet.position.y>=31);jet.reset()
  map.fallen.add('roof');assert(jet.launch(new T.Vector3(0,0,-85),0)&&jet.position.y<25,'stale collapsed roof');jet.reset()
  const boundaryRuns=[]
  for(const [x,z,yaw] of [[0,49,Math.PI],[644,-421,Math.PI/2],[-283,-920,0],[810,-610,Math.PI/2]]){
    const origin=new T.Vector3(x,0,z),before=origin.clone();assert(jet.launch(origin,yaw),'edge spawn')
    let minimum=Infinity
    for(let i=0;i<Math.ceil(3/dt);i++){
      step(forward,yaw,true);const p=jet.position
      assert(contains(boundary,p.x,p.z),'escaped campus')
      for(let j=0;j<boundary.length;j++)minimum=Math.min(minimum,segmentDistance(p.x,p.z,boundary[j],boundary[(j+1)%boundary.length]))
    }
    assert(minimum>=6.49,'tail rotor outside campus');boundaryRuns.push(minimum)
    const stopped=jet.position.clone();run(.8,forward,yaw+Math.PI,true)
    assert(jet.position.distanceTo(stopped)>5,'stuck at fence');assert(origin.equals(before));jet.reset()
  }
  assert(jet.launch(pos,0));run(1,forward);const normal=-jet.position.z;jet.reset()
  assert(jet.launch(pos,0));run(1,forward,0,true);const fast=-jet.position.z
  assert(fast>normal*1.25,'boost not applied')
  jet.dispose();jet.dispose();assert(!jet.active&&!group.getObjectByName('JumpJet')&&!jet.launch(pos,0))
  assert(camera.position.equals(initial.position)&&camera.quaternion.equals(initial.quaternion)&&pos.equals(start))
  return {dt,maxRise,maxSwing,normal,fast,boundaryRuns}
}
for(const dt of [1/60,1/30,.08])report.simulations.push(simulate(dt))
console.log('Simulation passed',report.simulations)

// The sight must remain usable as the blades rotate and the pilot tilts down over a target.
function checkSight(aspect){
  const group=new T.Group(),camera=new T.PerspectiveCamera(54,aspect,.075,330),probe=new T.Raycaster()
  const map={fallen:new Set(),collision:{getBoxTriangles(){}}},center=new T.Vector2()
  const jet=createJet({group,map,camera,small:aspect<1})
  assert(jet.launch(new T.Vector3(),0))
  let frames=0
  for(const pitch of [-1.05,-.75,-.45,-.25,0,.25,.6,.85])for(let i=0;i<64;i++){
    jet.update(1/60,idle,0,pitch);jet.view();group.updateMatrixWorld()
    probe.setFromCamera(center,camera)
    const hit=probe.intersectObject(group)[0]
    assert(!hit,`sight blocked at ${pitch} by ${hit?.object.name||hit?.object.parent.name}`)
    frames++
  }
  jet.dispose()
  return {aspect,frames}
}
report.sight=[checkSight(1180/720),checkSight(390/844)]

// Load just the campus and flight dependencies, without the application entry or a release build.
const [{output}]=await build({configFile:false,publicDir:false,cacheDir:folder+'/vite',logLevel:'error',plugins:[{
  name:'jet-probe',resolveId:id=>id.endsWith(entry)?id:null,load:id=>id.endsWith(entry)?`
    import * as T from 'three'
    import {kit} from '/src/shared/utils/draw.js'
    import {architecture} from '/src/world/buildings/architecture.js'
    import {garden} from '/src/world/vegetation/garden.js'
    import {buildRooftops} from '/src/world/interiors/rooftop.js'
    import {hong,tower,ground,contains,boundary} from '/src/world/map/layout.js'
    import {atmosphere} from '/src/presentation/lighting/sky.js'
    import {courtPad} from '/src/gameplay/sports/court/court-pad.js'
    import {structures} from '/src/gameplay/demolition/structures.js'
    import {createJet} from '/src/gameplay/demolition/jet.js'
    window.api={T,kit,architecture,garden,buildRooftops,hong,tower,ground,contains,boundary,atmosphere,courtPad,structures,createJet}
  `:null
}],build:{write:false,outDir:folder,emptyOutDir:false,lib:{entry,formats:['es'],fileName:'jet-probe'}}})

async function prepare(small){
  const {T,kit,architecture,garden,buildRooftops,hong,tower,ground,atmosphere,courtPad,structures,createJet}=api
  const renderer=new T.WebGLRenderer({canvas:document.querySelector('#scene'),antialias:!small,preserveDrawingBuffer:true})
  renderer.setSize(innerWidth,innerHeight)
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(54,innerWidth/innerHeight,.075,330)
  const sky=atmosphere(scene,small),k=kit(scene);await architecture(k);buildRooftops(k);garden(k)
  const world=k.finish(),map=structures(scene,world,{}),group=new T.Group();scene.add(group)
  const pad=courtPad([{id:'up',name:'Up',code:['PageUp']},{id:'down',name:'Down',code:['PageDown']}],{hint:{keys:'',touch:''}})
  pad.show(true)
  const [x,z]=hong.points[0],pos=new T.Vector3(x,ground(x,z),z),origin=pos.clone(),state={hour:10.5,season:1,quality:1}
  let yaw=Math.atan2(tower[0]-x,z-tower[1]),time=0
  const jet=createJet({group,map,camera,small})
  if(!jet.launch(pos,yaw))throw Error('campus launch failed')
  const root=group.getObjectByName('JumpJet'),body=root.getObjectByName('JetBank')
  const run=(n,turn=0,boost=false)=>{
    for(let i=0;i<n;i++){
      time+=1/60;yaw+=turn/60
      jet.update(1/60,pad.stick,yaw,.08,boost,Number(pad.held('up'))-Number(pad.held('down')));jet.view()
      if(!pos.equals(origin)||!api.contains(api.boundary,jet.position.x,jet.position.z))throw Error('player or flight bounds')
    }
  }
  const frame=()=>{
    sky(time,jet.position,0,state,yaw);renderer.render(scene,camera)
    const canvas=renderer.domElement,c=document.createElement('canvas');c.width=canvas.width;c.height=canvas.height
    const ctx=c.getContext('2d');ctx.drawImage(canvas,0,0)
    const pixels=new Uint32Array(ctx.getImageData(0,0,c.width,c.height).data.buffer)
    const vertex=new T.Vector3(),rect=new T.Box3();let vertices=0
    root.traverse(m=>{
      if(!m.isMesh)return
      const p=m.geometry.attributes.position
      for(let i=0;i<p.count;i++){
        vertex.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).project(camera)
        rect.expandByPoint(vertex);vertices++
      }
    })
    // Compare the same view with and without the model. Counting saturated
    // colours alone also counted roofs and lake reflections as aircraft.
    root.visible=false;renderer.render(scene,camera);ctx.drawImage(canvas,0,0)
    const background=new Uint32Array(ctx.getImageData(0,0,c.width,c.height).data.buffer)
    root.visible=true;renderer.render(scene,camera)
    let visible=0,olive=0,matte=0
    for(let y=Math.max(0,Math.floor((1-rect.max.y)*c.height/2));y<Math.min(c.height,(1-rect.min.y)*c.height/2);y++){
      for(let x=Math.max(0,Math.floor((1+rect.min.x)*c.width/2));x<Math.min(c.width,(1+rect.max.x)*c.width/2);x++){
        const index=y*c.width+x,v=pixels[index],base=background[index],r=v&255,g=v>>8&255,b=v>>16&255
        if(Math.abs(r-(base&255))+Math.abs(g-(base>>8&255))+Math.abs(b-(base>>16&255))<42)continue
        visible++
        if(Math.max(r,g,b)<150&&Math.max(r,g,b)-Math.min(r,g,b)<46)matte++
        if(Math.min(r,g)>b+7&&Math.abs(r-g)<25&&r<163)olive++
      }
    }
    return {colors:new Set(pixels).size,visible,olive,matte,min:rect.min.toArray(),max:rect.max.toArray(),vertices,
      bank:body.rotation.z,position:jet.position.toArray(),camera:camera.position.toArray(),rotor:root.getObjectByName('Main rotor').rotation.y}
  }
  window.flight={jet,run,frame,root,scene,map,pad,camera,renderer,origin,pos}
  return {buildings:map.parts.size,origin:origin.toArray()}
}

const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader','--mute-audio']})
try{
  for(const mobile of [false,true]){
    const viewport=mobile?{width:390,height:844}:{width:1180,height:720},label=mobile?'touch':'desktop'
    const page=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile}),errors=[]
    if(!mobile)await page.addInitScript(()=>Object.defineProperty(navigator,'maxTouchPoints',{value:0}))
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
    page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(0,700))}})
    await page.route('**/*',r=>{
      const path=new URL(r.request().url()).pathname
      if(path==='/')return r.fulfill({contentType:'text/html',body:`<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><style>*{margin:0;box-sizing:border-box}canvas{display:block}#courtPad>*:not(.cp-stick){display:none!important}</style><body class=playing><canvas id=scene></canvas><script type=module src=/test.js></script>`})
      if(path==='/test.js')return r.fulfill({contentType:'text/javascript;charset=utf-8',body:output.find(o=>o.isEntry).code})
      return r.fulfill({status:204})
    })
    try{
      await page.goto('https://jet.test/')
      await page.addStyleTag({content:output.filter(o=>o.fileName.endsWith('.css')).map(o=>o.source).join('\n')})
      await page.evaluate(()=>localStorage.setItem('jet-check','keep'))
      const campus=await page.evaluate(prepare,mobile);assert(campus.buildings>40);console.log(label,'campus ready',campus)
      const shot=async name=>{
        const info=await page.evaluate(()=>flight.frame())
        await page.screenshot({path:`${folder}/${label}-${name}.png`})
        console.log(label,name,info)
        assert(info.colors>500&&info.visible>viewport.width*viewport.height*.007&&info.matte>info.visible*.3&&info.vertices>1000,'blank or missing helicopter')
        assert(info.olive>info.visible*.15,'missing olive armour')
        assert(info.min.every(n=>n>-.98)&&info.max.every(n=>n<1),'jet outside viewport')
        assert(info.max[0]-info.min[0]>(mobile?.85:.45),'jet too small')
        return info
      }
      await page.evaluate(()=>flight.run(22));const hover=await shot('hover')
      const stick=page.locator('.cp-stick'),up='.cp-actions button:first-child'
      if(mobile){
        const r=await stick.boundingBox();assert(r)
        await stick.dispatchEvent('pointerdown',{pointerType:'touch',pointerId:7,clientX:r.x+r.width*.5,clientY:r.y+r.height*.08})
        await page.dispatchEvent(up,'pointerdown',{pointerType:'touch',pointerId:8})
      }else{await page.keyboard.down('w');await page.keyboard.down('PageUp')}
      await page.evaluate(()=>flight.run(65,0,true));const climb=await shot('climb')
      assert(climb.position[1]>hover.position[1]+15&&climb.position[2]<hover.position[2]-25&&climb.rotor>hover.rotor+14)
      if(mobile)await page.dispatchEvent(up,'pointerup',{pointerType:'touch',pointerId:8})
      else await page.keyboard.up('PageUp')
      await page.evaluate(()=>flight.run(25,1.65,true));const turn=await shot('turn')
      assert(turn.bank<-.15&&turn.position[0]>climb.position[0]+4)
      if(mobile)await stick.dispatchEvent('pointerup',{pointerType:'touch',pointerId:7})
      else await page.keyboard.up('w')
      const result=await page.evaluate(()=>{
        const {jet,run,scene,camera,pad,pos,origin,renderer}=flight
        run(120);const p=jet.position.clone();run(60)
        const drift=jet.position.distanceTo(p)
        jet.reset();const restored=!jet.active&&camera.fov===54&&pos.equals(origin)
        const relaunch=jet.launch(pos,Math.PI*.5);run(2);jet.dispose();pad.dispose();renderer.dispose()
        return {drift,restored,relaunch,clean:!scene.getObjectByName('JumpJet')&&localStorage.length===1&&localStorage.getItem('jet-check')==='keep'}
      })
      assert(result.drift<.001&&result.restored&&result.relaunch&&result.clean)
      assert.deepEqual(errors,[]);report.browser.push({label,viewport,campus,hover,climb,turn,result,errors})
    }finally{await page.close()}
  }
  writeFileSync(`${folder}/report.json`,JSON.stringify(report,null,2));console.log('JUMPJET PASS',folder)
}finally{await browser.close()}
