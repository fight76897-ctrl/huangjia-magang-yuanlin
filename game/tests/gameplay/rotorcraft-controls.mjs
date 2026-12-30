// Real campus, round, controls, collision and renderer with a deterministic game clock.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'

const out='local/test-output/rotorcraft-controls',entry='/rotorcraft-probe.js'
mkdirSync(out,{recursive:true})
const probe={name:'rotorcraft-probe',enforce:'pre',configureServer(server){
  server.middlewares.use('/flight.html',(_,res)=>{
    res.setHeader('Content-Type','text/html;charset=utf-8')
    res.end(`<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><link rel=icon href='data:,'>
      <style>body{margin:0;font-family:system-ui;overflow:hidden}*{box-sizing:border-box}[hidden]{display:none!important}canvas{display:block;touch-action:none}button{background:none;border:0;color:inherit}</style>
      <body class=playing><main id=game><canvas id=scene></canvas></main><script type=module src='${entry}'></script>`)
  })
},resolveId:id=>id===entry?id:null,load:id=>id===entry?`
  import * as T from 'three'
  import {Capsule} from 'three/addons/math/Capsule.js'
  import {kit} from '/src/shared/utils/draw.js'
  import {gateway,ground} from '/src/world/map/layout.js'
  import {architecture} from '/src/world/buildings/architecture.js'
  import {buildRooftops} from '/src/world/interiors/rooftop.js'
  import {garden} from '/src/world/vegetation/garden.js'
  import {streets} from '/src/world/roads/streets.js'
  import {student} from '/src/actors/player/people.js'
  import {atmosphere} from '/src/presentation/lighting/sky.js'
  import {demolition} from '/src/gameplay/demolition/session.js'
  import {mountArsenal} from '/src/gameplay/demolition/arsenal.js'
  window.modules={T,Capsule,kit,gateway,ground,architecture,buildRooftops,garden,streets,student,atmosphere,demolition,mountArsenal}
`:null,transform(code,id){
  if(!id.endsWith('/demolition/session.js'))return
  const anchor='stage:{map,effects,tank'
  if(!code.includes(anchor))throw Error('session probe anchor missing')
  return code.replace(anchor,anchor+',flight,ray,trace,get reload(){return reload}')
}}
const vite=await createServer({configFile:false,publicDir:false,appType:'custom',cacheDir:out+'/vite',plugins:[probe],logLevel:'error',
  optimizeDeps:{noDiscovery:true,include:['three','lucide','cannon-es']},
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null,preTransformRequests:false,forwardConsole:false}})

async function setup(small){
  const {T,Capsule,kit,gateway,ground,architecture,buildRooftops,garden,streets,student,atmosphere,demolition,mountArsenal}=modules
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(54,innerWidth/innerHeight,.075,330)
  const renderer=new T.WebGLRenderer({canvas:document.querySelector('#scene'),preserveDrawingBuffer:true,antialias:!small})
  renderer.setSize(innerWidth,innerHeight)
  const sky=atmosphere(scene,small),k=kit(scene)
  await architecture(k);buildRooftops(k);const trees=garden(k);k.placements.push(...streets(k))
  const world=k.finish(),hero=student(scene,0xfffbef,0x22475b,true),pos=hero.root.position
  pos.set(gateway.x,ground(gateway.x,46),46)
  const state={pos,yaw:0,hour:11,quality:1,season:1},start=pos.clone()
  const flightBase=start.clone()
  const pursuit={guards:[],reset(){},update:()=>({caught:false})}
  const storage=()=>JSON.stringify(Object.entries(localStorage).sort()),initialStorage=storage()
  const shots=[],impacts=[],signals=[],touches=[],held=new Map()
  let time=0,frame=0
  const sound=(kind,n,p)=>signals.push({kind,n,frame,p:p?.toArray()});sound.stop=()=>{}
  const session=mountArsenal(demolition({scene,camera,state,world,hero,sound,finish:()=>session.dispose()},
    {small,trees,pursuit,actors:[]}),sound),s=session.stage,{jet,flight,map,effects}=s
  const hud=document.querySelector('#demolitionHud'),root=scene.getObjectByName('JumpJet')
  const main=root.getObjectByName('Main rotor'),tail=root.getObjectByName('Tail rotor')
  const muzzle=new T.Vector3(),expected=new T.Vector3(),dir=new T.Vector3()
  const check=(ok,reason)=>{if(!ok)throw Error(reason)}
  const active=()=>flight.shots.filter(q=>q.body.visible)
  // Crop a second pass to the sight at 1:1 screen scale. Only the aircraft writes
  // alpha, so sky, tracer, terrain and HUD colors cannot masquerade as a blade.
  const size=320,mask=new T.WebGLRenderTarget(size,size),pixels=new Uint8Array(size*size*4)
  const crop=new T.PerspectiveCamera(),background=new T.Color()
  function clearance(){
    const rect=document.querySelector('.dm-sight').getBoundingClientRect()
    const cx=rect.left+rect.width/2,cy=rect.top+rect.height/2,radius=Math.max(rect.width,rect.height)/2
    crop.copy(camera,false);crop.setViewOffset(innerWidth,innerHeight,cx-size/2,cy-size/2,size,size)
    const old=renderer.getRenderTarget(),alpha=renderer.getClearAlpha()
    renderer.getClearColor(background)
    try{
      renderer.setRenderTarget(mask);renderer.setClearColor(0,0);renderer.render(root,crop)
      renderer.readRenderTargetPixels(mask,0,0,size,size,pixels)
    }finally{renderer.setRenderTarget(old);renderer.setClearColor(background,alpha)}
    let closest=Infinity,occupied=0,inside=0,nearby=0
    for(let i=3;i<pixels.length;i+=4){
      if(pixels[i]<128)continue
      const n=i>>2,x=n%size+.5-size/2,y=(n/size|0)+.5-size/2,d=x*x+y*y
      occupied++;closest=Math.min(closest,d)
      if(d<=radius*radius)inside++
      if(d<=(radius+8)**2)nearby++
    }
    check(occupied>0&&occupied<size*size*.8,'empty or opaque aircraft mask')
    return {frame,radius,nearest:Math.sqrt(closest),gap:Math.sqrt(closest)-radius,inside,nearby,
      occupied,angle:-camera.rotation.x,altitude:jet.position.y,rotor:main.rotation.y}
  }
  const keys=new Set()
  window.addEventListener('keydown',e=>{if(e.isTrusted)keys.add(e.code)})
  window.addEventListener('keyup',e=>keys.delete(e.code))
  for(const type of ['pointerdown','pointerup','pointercancel'])document.addEventListener(type,e=>{
    if(!e.isTrusted||e.pointerType!=='touch')return
    const el=e.target.closest('button,.cp-stick,#scene')
    const name=el?.getAttribute('aria-label')||el?.className
    if(type==='pointerdown')held.set(e.pointerId,name);else held.delete(e.pointerId)
    if(held.size>=3)touches.push([...held.values()])
  },true)
  function run(n,samples){
    for(let i=0;i<n;i++){
      const pod=jet.rocketMuzzle,previous=signals.length
      session.update(time+=1/60,1/60);frame++
      if(jet.active){
        check(state.flightPosition===jet.position&&session.skyPosition===jet.position,'wrong airborne focus')
        check(pos.equals(flightBase)&&pos!==jet.position,'flight moved ground player')
        check(!hero.root.visible&&!s.hand.root.visible&&!s.tank.root.visible&&root.visible,'ground model in flight')
        check(camera.getWorldDirection(dir).angleTo(s.ray.direction)<1e-5,'aim and camera diverged')
        if(samples)samples.push(clearance())
      }
      const launches=active().filter(q=>q.age===0)
      const feedback=signals.slice(previous).filter(e=>e.kind==='fire')
      check(launches.length===feedback.length,'mismatch between launch and fire feedback')
      for(const q of launches){
        const rocket=q.weapon.kind==='rocket',mount=rocket?pod:jet.muzzle
        mount.getWorldPosition(expected);muzzle.copy(q.origin)
        const error=muzzle.distanceTo(expected),side=rocket?Math.sign(mount.position.x):0
        const event={frame,kind:q.weapon.kind,weapon:q.weapon.name,origin:muzzle.toArray(),pos:jet.position.toArray(),side,error,
          keys:[...keys],touches:[...held.values()],sound:feedback[0]?.n}
        shots.push(event)
        check(jet.active&&q.weapon===s.airWeapons[rocket?2:1],'ground weapon fired in air')
        check(error<.002&&q.body.position.distanceTo(expected)<.002,'wrong muzzle '+JSON.stringify(event))
        check(rocket?jet.rocketMuzzle!==pod&&jet.rocketMuzzle.position.x*pod.position.x<0:jet.rocketMuzzle===pod,'wrong pod cycle')
        check(event.sound===(rocket?1:2),'wrong air weapon feedback')
      }
      for(const e of signals.slice(previous))if(['impact','wood','water'].includes(e.kind))impacts.push(e)
    }
    return snapshot()
  }
  function snapshot(){
    const hit=s.trace(s.ray,true)
    return {frame,active:jet.active,mode:hud.dataset.mode,weapon:hud.dataset.weapon,ground:pos.toArray(),position:jet.position.toArray(),
      landing:jet.landing,landed:jet.landed,parked:jet.parked,blocked:jet.blocked,height:jet.altitude,
      heading:state.yaw,altitude:jet.position.y,rotors:[main.rotation.y,tail.rotation.x],shots:shots.length,impacts:impacts.length,
      airborne:active().length,nextPod:Math.sign(jet.rocketMuzzle.position.x),reload:s.reload,target:hit.id,range:hit.length,
      structural:map.parts.has(hit.id),direction:s.ray.direction.toArray(),
      hits:[...map.damage].map(([id,b])=>[id,b.hits,b.limit]),falling:map.falling.size,fallen:map.fallen.size,held:[...held.values()]}
  }
  function foot(clean){
    check(!jet.active&&hero.root.visible&&s.hand.root.visible&&!s.tank.root.visible,'wrong return visibility')
    check(!('flightPosition' in state)&&session.skyPosition===pos,'ground focus not restored')
    check(hud.dataset.mode==='foot'&&hud.dataset.weapon==='2'&&!document.querySelector('#courtPad.rotorcraft'),'ground controls not restored')
    if(clean){
      check(!root.visible&&!jet.parked&&pos.equals(start),'restart did not restore the ground position and hide the helicopter')
      check(!map.damage.size&&!map.falling.size&&!map.fallen.size&&!s.props.broken.size&&!map.timber.size,'damage survived restart')
      check(!effects.fires.length&&!effects.pits.length&&!effects.chunks.count&&!effects.activeBodies,'effects survived restart')
      check(!active().length&&flight.shots.every(q=>!q.trail.visible)&&!s.reload,'in-flight shot, trail or reload survived restart')
      check(hud.dataset.unlocked==='false'&&state.yaw===0&&s.phase==='play','round state survived restart')
    }else{
      check(root.visible&&jet.parked&&jet.landed&&jet.near(pos),'helicopter not parked within boarding range')
      check(!pos.equals(start)&&pos.y===ground(pos.x,pos.z)&&pos.distanceTo(jet.position)<5&&!jet.blocks(pos.x,pos.z),'bad dismount position')
      const center=jet.position.clone().project(camera)
      check(center.toArray().every(n=>Math.abs(n)<1),'parked helicopter out of view after dismount')
    }
    // The hidden player stays at the last boarding point, not necessarily the round origin.
    flightBase.copy(pos)
    check(storage()===initialStorage,'storage changed')
    return snapshot()
  }
  function render(){
    sky(time,session.skyPosition,0,state,state.yaw);renderer.render(scene,camera)
    const c=document.createElement('canvas');c.width=144;c.height=96
    const ctx=c.getContext('2d');ctx.drawImage(renderer.domElement,0,0,144,96)
    const colors=new Set(new Uint32Array(ctx.getImageData(0,0,144,96).data.buffer)).size
    check(colors>150,'blank WebGL canvas')
    const sight=document.querySelector('.dm-sight')?.getBoundingClientRect()
    if(sight)check(Math.abs(sight.x+sight.width/2-innerWidth/2)<1&&Math.abs(sight.y+sight.height/2-innerHeight/2)<1,'sight off-center')
    const span=new T.Box3(),p=new T.Vector3()
    if(jet.active)root.traverseVisible(m=>{
      if(!m.isMesh)return
      const a=m.geometry.attributes.position
      for(let i=0;i<a.count;i++)span.expandByPoint(p.fromBufferAttribute(a,i).applyMatrix4(m.matrixWorld).project(camera))
    })
    return {colors,projection:jet.active?[span.min.toArray(),span.max.toArray()]:null,sight:jet.active?clearance():null,...snapshot()}
  }
  function remember(){
    const ray=s.ray.clone(),hit=s.trace(ray,true),id=hit.id,parts=map.parts.get(id)
    check(jet.active&&parts?.length&&hit.length>6,'no clear structural target '+String(id))
    const tri=map.collision.rayIntersect(ray)
    check(tri?.triangle.structure===id,'collision and aim disagree')
    const normal=tri.triangle.getNormal(new T.Vector3()),a=tri.position.clone().addScaledVector(normal,.05)
    const cap=new Capsule(a,a.clone().addScaledVector(normal,.045),.11)
    const original=parts.map(mesh=>({mesh,material:mesh.material,visible:mesh.visible,matrix:mesh.matrix.clone(),auto:mesh.matrixAutoUpdate}))
    const collision=()=>({ray:map.collision.rayIntersect(ray)?.triangle?.structure===id,flight:s.trace(ray,true).id===id,
      capsule:!!map.collision.capsuleIntersect(cap),base:!!world.capsuleIntersect(cap)})
    const before=collision();check(Object.values(before).every(Boolean),'invalid collision probe')
    window.target={id,original,collision,inspect(stage){
      const c=collision(),b=map.damage.get(id)
      if(stage==='fallen'){
        check(jet.active&&map.fallen.has(id)&&b?.hits===b?.limit&&!map.falling.has(b),'structure did not collapse from flight')
        check(original.every(o=>!o.mesh.visible)&&!c.flight&&!c.ray&&!c.capsule&&c.base,'fallen target still present')
      }else{
        check(!b&&Object.values(c).every(Boolean),'collision not restored')
        check(original.every(o=>o.mesh.material===o.material&&o.mesh.visible===o.visible&&o.mesh.matrix.equals(o.matrix)&&o.mesh.matrixAutoUpdate===o.auto),'original mesh not restored')
      }
      return {stage,collision:c,hits:b?.hits,limit:b?.limit,parts:parts.length}
    }}
    return {id,before,parts:parts.length,point:hit.point.toArray()}
  }
  function photo({azimuth,low,roll,hour,weather}){
    const width=2400,height=1600,eye=new T.PerspectiveCamera(24,width/height,.075,330)
    const at=jet.position.clone().add(new T.Vector3(0,.3,.3)),p=new T.Vector3()
    eye.position.copy(at).addScaledVector(new T.Vector3(Math.sin(azimuth),-low,-Math.cos(azimuth)).normalize(),19)
    eye.lookAt(at);eye.rotateZ(roll);eye.updateMatrixWorld();root.updateMatrixWorld(true)
    const extent=()=>{
      const box=new T.Box3()
      root.traverseVisible(mesh=>{
        if(!mesh.isMesh)return
        const a=mesh.geometry.attributes.position
        for(let i=0;i<a.count;i++)box.expandByPoint(p.fromBufferAttribute(a,i).applyMatrix4(mesh.matrixWorld).project(eye))
      })
      return box
    }
    const size=extent().getSize(new T.Vector3())
    eye.fov=2*Math.atan(Math.tan(eye.fov*Math.PI/360)*Math.max(size.x/1.86,size.y/1.72))*180/Math.PI
    eye.updateProjectionMatrix()
    const center=extent().getCenter(new T.Vector3())
    eye.setViewOffset(width,height,center.x*width/2,-(center.y+.035)*height/2,width,height)
    const box=extent(),gears=root.getObjectByName('Landing gear')
    const settings={...state,quality:2,hour,weather,fog:.056}
    sky(time,jet.position,.08,settings,state.yaw)
    renderer.setSize(width,height,false)
    try{
      renderer.render(scene,eye)
      return {png:renderer.domElement.toDataURL('image/png').split(',')[1],width,height,gear:!!gears?.visible,
        projection:[box.min.toArray(),box.max.toArray()],position:jet.position.toArray(),eye:eye.position.toArray(),fov:eye.fov}
    }finally{
      renderer.setSize(innerWidth,innerHeight,false)
      sky(time,jet.position,0,state,state.yaw)
    }
  }
  function sample(n){
    const samples=[];run(n,samples)
    check(samples.length===n,'flight stopped during sight sweep')
    return {frames:n,closest:samples.reduce((a,b)=>a.gap<b.gap?a:b),end:samples.at(-1),
      covered:samples.filter(p=>p.inside>0).length,near:samples.filter(p=>p.nearby>0).length}
  }
  window.qa={run,render,sample,photo,foot,check,snapshot,shots,impacts,touches,remember,cleanup(){
    check(!scene.getObjectByName('DemolitionRound')&&!scene.getObjectByName('JumpJet')&&!state.specialRound&&!state.flightPosition,'round not disposed')
    check(hero.root.visible&&storage()===initialStorage,'exit altered ordinary state');mask.dispose();renderer.dispose()
  }}
  run(2);foot(true)
  return {trees:trees.length,structures:map.parts.size,start:start.toArray()}
}

async function exercise(browser,small,report){
  const label=small?'touch':'desktop',viewport=small?{width:390,height:844}:{width:1180,height:720}
  const page=await browser.newPage({viewport,hasTouch:small,isMobile:small})
  const row={label,viewport,errors:[],screens:[],moves:[],checks:[]};report.push(row)
  if(!small)await page.addInitScript(()=>Object.defineProperty(navigator,'maxTouchPoints',{value:0}))
  page.setDefaultTimeout(15000)
  page.on('pageerror',e=>{row.errors.push(e.message);console.error(label,e.message)})
  page.on('console',m=>{if(m.type()==='error'){row.errors.push(m.text().slice(0,480));console.error(label,m.text().slice(0,480))}})
  const click=selector=>small?page.tap(selector):page.click(selector)
  const nav=name=>`#demolitionHud nav [aria-label="${name}"]`
  const action=name=>`#courtPad .cp-actions [aria-label="${name}"]`
  const run=n=>page.evaluate(n=>qa.run(n),n),now=()=>run(0)
  const cannon='机鼻机炮',rocket='机载火箭'
  const cdp=small?await page.context().newCDPSession(page):null
  const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
  async function center(selector,id){
    const loc=page.locator(selector),r=await loc.boundingBox();assert(r,'missing '+selector)
    const p={id,x:r.x+r.width/2,y:r.y+r.height/2}
    assert(p.x>0&&p.y>0&&p.x<viewport.width&&p.y<viewport.height,'offscreen '+selector)
    assert(await loc.evaluate((el,p)=>el.contains(document.elementFromPoint(p.x,p.y)),p),'covered '+selector)
    return p
  }
  async function shot(name){
    const info=await page.evaluate(()=>qa.render()),file=`${label}-${name}.png`
    const image=PNG.sync.read(await page.screenshot({path:`${out}/${file}`}))
    assert.equal(image.width,viewport.width);assert.equal(image.height,viewport.height)
    row.screens.push({file,...info})
    if(info.projection){
      const [lo,hi]=info.projection
      assert(lo.every(n=>n>-1)&&hi.every(n=>n<1),`rotorcraft cropped: ${file} ${JSON.stringify(info.projection)}`)
      assert(hi[0]-lo[0]>.42,'rotorcraft too small')
    }
  }
  async function selected(name){
    const i=name===cannon?1:2
    assert.equal(await page.getAttribute('#demolitionHud','data-weapon'),String(i))
    assert.equal(await page.textContent('.dm-charge b'),name)
    assert.equal(await page.getAttribute('.dm-arsenal button[aria-pressed=true]','aria-label'),name)
    assert.deepEqual(await page.locator('.dm-arsenal button:visible').evaluateAll(buttons=>buttons.map(b=>b.getAttribute('aria-label'))),[cannon,rocket])
  }
  async function launch(){
    if(small)await click(nav('神秘代码'));else await page.keyboard.press('Enter')
    await page.waitForSelector('#dm-console[open]')
    if(small)await click('#dm-console [data-code="JUMPJET"]')
    else await page.keyboard.type('JUMPJET')
    assert.equal(await page.inputValue('#dm-console input'),'JUMPJET')
    if(small)await click('#dm-console form button');else await page.keyboard.press('Enter')
    await page.waitForSelector('#courtPad.rotorcraft:visible')
    const first=await run(2)
    assert(first.active&&first.mode==='jet'&&first.altitude>first.ground[1]+8,'failed to launch')
    await selected(cannon)
    for(const name of ['上升','下降','开火','切换','加速'])await center(action(name),1)
    assert.equal(await page.locator('#courtPad .cp-actions button:visible').count(),5)
    return first
  }
  async function confirm(name,label){
    const before=await now()
    await click(nav(name))
    assert.equal(await page.innerText('#dm-pause:modal #dm-confirm-action'),label)
    assert.equal(await page.evaluate(()=>document.activeElement.id),'dm-resume')
    assert.equal(await page.isVisible('#courtPad'),false)
    assert.deepEqual(await now(),before,`${name} changed the round before confirmation`)
    await click('#dm-confirm-action')
    assert.equal(await page.locator('#dm-pause[open]').count(),0)
  }
  async function restart(){
    await confirm('重新开始','确认重新开始');await run(3)
    await page.evaluate(()=>qa.foot(true))
    assert.equal(await page.locator('.dm-arsenal button:visible:disabled').count(),4)
    assert.equal(await page.locator('#courtPad .cp-actions button:visible').count(),2)
    assert.equal(await page.textContent('.dm-charge b'),'速射炮')
  }
  async function choose(name){
    if(small)await click(`.dm-arsenal [aria-label="${name}"]`)
    else await page.keyboard.press(name===cannon?'1':'2')
    await selected(name)
  }
  const swap=()=>small?click(action('切换')):page.keyboard.press('r')
  async function move(key,index,sign,n=21){
    const before=await now();await page.keyboard.down(key)
    let during
    try{during=await run(n)}finally{await page.keyboard.up(key)}
    const after=await run(50),delta=(during.position[index]-before.position[index])*sign
    row.moves.push({key,before:before.position,during:during.position,after:after.position,delta})
    assert(delta>2,`${key} did not move in expected direction: ${delta}`)
    assert.equal(after.shots,before.shots,`${key} also fired`)
  }
  async function keyboard(){
    for(const [key,i,sign] of [['w',2,-1],['a',0,-1],['s',2,1],['d',0,1],['Space',1,1],['Shift',1,-1]])await move(key,i,sign)
    assert.equal((await now()).shots,0,'motion or altitude caused launch')
    row.checks.push('WASD, Space, Shift without fire')
    await choose(rocket);await choose(cannon);await swap();await selected(rocket);await swap();await selected(cannon)
    await page.keyboard.press('4');await selected(cannon)
    await page.mouse.move(viewport.width/2,viewport.height/2)
    const before=await now()
    await page.keyboard.down('w');await page.mouse.down({button:'left'})
    let a
    try{a=await run(32);await shot('moving-mouse')}finally{await page.mouse.up();await page.keyboard.up('w')}
    assert(before.position[2]-a.position[2]>5&&a.shots-before.shots>=3,'W + held left button')
    assert.deepEqual(await page.evaluate(i=>qa.shots.slice(i).map(e=>[e.kind,e.keys.includes('KeyW')]),before.shots),Array(a.shots-before.shots).fill(['dart',true]))
    await page.evaluate(()=>document.exitPointerLock?.());await page.waitForFunction(()=>!document.pointerLockElement)
    const rest=await run(50);assert.equal(rest.shots,a.shots,'mouse release leaked shots')
    await page.keyboard.down('a');await page.keyboard.down('x')
    let b
    try{b=await run(29)}finally{await page.keyboard.up('x');await page.keyboard.up('a')}
    assert(rest.position[0]-b.position[0]>4&&b.shots-rest.shots>=3,'A + held X')
    assert(await page.evaluate(i=>qa.shots.slice(i).every(e=>e.kind==='dart'&&e.keys.includes('KeyX')&&e.keys.includes('KeyA')),rest.shots))
    row.checks.push('1, 2, R, moving left mouse and X')
  }
  async function chord(up){
    const vertical=up?'上升':'下降',stick=await center('.cp-stick',1),axis=await center(action(vertical),2),fire=await center(action('开火'),3)
    const drag={...stick,x:stick.x+(up?-35:35)},before=await now()
    await touch('touchStart',stick);await touch('touchMove',drag)
    await touch('touchStart',drag,axis);await touch('touchStart',drag,axis,fire)
    let during
    try{during=await run(34);await shot(up?'climb-fire':'descend-fire')}finally{await touch('touchEnd')}
    const after=await run(50),sign=up?1:-1
    row.moves.push({chord:vertical,before:before.position,during:during.position,after:after.position,held:during.held})
    assert((during.altitude-before.altitude)*sign>3,'vertical input missing during '+vertical)
    assert((before.position[0]-during.position[0])*sign>5,'joystick missing during '+vertical)
    assert(during.shots-before.shots>=3&&during.shots===after.shots,'held fire or release missing during '+vertical)
    assert.equal(after.held.length,0,'touch pointer release')
    assert(await page.evaluate(({i,vertical})=>qa.shots.slice(i).every(e=>e.kind==='dart'&&['cp-stick',vertical,'开火'].every(n=>e.touches.includes(n))),{i:before.shots,vertical}),'three trusted simultaneous pointers')
    row.checks.push('stick + '+vertical+' + fire')
  }
  async function fireFor(frames){
    if(small)await touch('touchStart',await center(action('开火'),3));else await page.keyboard.down('x')
    try{return await run(frames)}finally{if(small)await touch('touchEnd');else await page.keyboard.up('x')}
  }
  async function access(label){
    assert.equal(await page.getAttribute('#dm-leave','aria-label'),label)
    if(small)await click('#dm-leave');else await page.keyboard.press('f')
  }
  async function landing(){
    const hover=await run(90)
    await access('降落')
    const approach=await run(4)
    assert(approach.active&&approach.landing&&!approach.landed&&approach.altitude<hover.altitude,'F did not start a gradual descent')
    await access('取消降落')
    const hold=await run(12)
    assert(hold.active&&!hold.landing&&!hold.landed&&hold.altitude===approach.altitude,'cancel did not hold altitude')
    await access('降落')
    const landed=await run(210)
    assert(landed.active&&landed.landed&&!landed.landing&&!landed.blocked&&landed.height===0,'did not land: '+JSON.stringify(landed))
    assert.deepEqual(landed.ground,hover.ground);assert.deepEqual((await run(12)).position,landed.position)
    await access('下机');await run(4)
    const foot=await page.evaluate(()=>qa.foot(false))
    assert.deepEqual(foot.position,landed.position);await shot('dismounted')
    await access('登机')
    const boarded=await run(2)
    assert(boarded.active&&boarded.landed&&!boarded.parked&&boarded.mode==='jet','reboarding did not retain the parked aircraft')
    assert.deepEqual(boarded.position,landed.position);assert.deepEqual(boarded.ground,foot.ground)
    await selected(cannon)
    if(small)await touch('touchStart',await center(action('上升'),2));else await page.keyboard.down('Space')
    let lifted
    try{lifted=await run(60)}finally{if(small)await touch('touchEnd');else await page.keyboard.up('Space')}
    assert(lifted.active&&!lifted.landed&&lifted.height>10&&lifted.shots===hover.shots,'takeoff after reboarding failed or fired')
    row.landing={hover:hover.position,landed:landed.position,foot:foot.ground,boarded:boarded.position,height:lifted.height}
    row.checks.push('F descent, cancel, land, dismount beside parked aircraft, board and take off')
  }
  async function acceleration(){
    async function forward(boost){
      await restart();const start=await launch()
      if(small){
        const stick=await center('.cp-stick',1)
        stick.y-=48
        await touch('touchStart',stick)
        if(boost)await touch('touchStart',stick,await center(action('加速'),2))
      }else{
        await page.keyboard.down('w');if(boost)await page.keyboard.down('b')
      }
      let end
      try{end=await run(24)}finally{
        if(small)await touch('touchEnd')
        else{if(boost)await page.keyboard.up('b');await page.keyboard.up('w')}
      }
      const rest=await run(50)
      if(small)assert.deepEqual(end.held,boost?['cp-stick','加速']:['cp-stick'])
      assert.equal(rest.shots,start.shots,'forward flight fired');assert.equal(rest.held.length,0)
      return {start:start.position,distance:start.position[2]-end.position[2]}
    }
    const normal=await forward(false),boosted=await forward(true)
    assert.deepEqual(boosted.start,normal.start)
    assert(normal.distance>5&&boosted.distance>normal.distance*1.5,'boost did not increase forward travel')
    row.boost={frames:24,normal:normal.distance,boosted:boosted.distance}
    row.checks.push('normal versus boosted forward flight')
  }
  async function controls(){
    const initial=await launch();await shot('hover')
    const hover=await run(24);assert.deepEqual(hover.position,initial.position)
    assert(hover.rotors.every((angle,i)=>Math.abs(angle-initial.rotors[i])>1),'rotors stationary')
    if(small){await chord(true);await chord(false);await swap();await selected(rocket);await swap();await selected(cannon)}
    else await keyboard()
    await run(55);await choose(rocket)
    const before=await now(),after=await fireFor(113)
    await shot('rockets');const series=await page.evaluate(i=>qa.shots.slice(i),before.shots)
    assert.equal(after.shots-before.shots,3,'expected three held rocket launches')
    assert(series.every(e=>e.kind==='rocket'&&e.side!==0))
    assert.deepEqual(series.map(e=>e.side),[before.nextPod,-before.nextPod,before.nextPod])
    row.rocketSides=series.map(e=>e.side)
    await landing()
    row.checks.push('alternating hardpoints and return to foot')
  }
  async function closeups(){
    await restart();await launch()
    for(const key of ['w','b','Shift'])await page.keyboard.down(key)
    try{await run(537)}finally{for(const key of ['w','b','Shift'])await page.keyboard.up(key)}
    await run(65)
    row.photos=[]
    for(const [name,azimuth,low,roll,hour,weather,advance] of [
      ['front',-.79,.118,-.031,9,6,0],['quarter',.93,.094,.035,15,6,3]
    ]){
      await run(advance)
      const {png,...view}=await page.evaluate(options=>qa.photo(options),{azimuth,low,roll,hour,weather})
      const file=`rotorcraft-${name}.png`,bytes=Buffer.from(png,'base64')
      writeFileSync(`${out}/${file}`,bytes);row.photos.push({file,...view})
      console.log('Photo ready',file,view)
      assert(view.gear&&view.projection.flat().every(x=>Math.abs(x)<1),'gear missing or airframe cropped')
    }
    await restart()
  }
  async function sightSweep(){
    await restart();await launch()
    row.sight=[]
    async function measure(name,n){
      const stats=await page.evaluate(n=>qa.sample(n),n)
      row.sight.push({name,...stats})
      console.log(label,name,'min gap px',stats.closest.gap.toFixed(2),'covered frames',stats.covered)
    }
    await measure('hover',32)
    if(small){
      const finger={id:5,x:viewport.width*.5,y:viewport.height*.31}
      await touch('touchStart',finger)
      try{
        for(let i=1;i<=8;i++){
          await touch('touchMove',{...finger,y:finger.y+i*29})
          await measure('pitch-'+i,5)
        }
      }finally{await touch('touchEnd')}
    }else{
      await page.keyboard.down('PageDown')
      try{await measure('pitch-down',88)}finally{await page.keyboard.up('PageDown')}
    }
    await measure('dive',42)
    assert(row.sight.at(-1).end.angle>1.1,'dive did not reach steep aim')
    await shot('dive')
    if(small){
      const stick=await center('.cp-stick',1)
      await touch('touchStart',stick);await touch('touchMove',{...stick,y:stick.y-36})
    }else await page.keyboard.down('w')
    try{await measure('moving-dive',42);await shot('moving-dive')}
    finally{if(small)await touch('touchEnd');else await page.keyboard.up('w')}
    await restart()
    assert(row.sight.every(s=>s.covered===0),'aircraft overlaps reticle during chase sweep')
    row.checks.push('unobstructed chase sight during hover, pitch down and moving dive')
  }
  async function destruction(){
    await restart();const initial=await launch()
    let current=initial
    // Aim through the game's controls. Only accept an actual registered scenery mesh.
    for(let i=0;i<10&&!current.structural;i++){
      if(small){
        const finger={x:viewport.width*.5,y:viewport.height*.45,id:4}
        await touch('touchStart',finger);await touch('touchMove',{...finger,y:finger.y-11});await touch('touchEnd')
      }else{await page.keyboard.down('PageUp');await run(4);await page.keyboard.up('PageUp')}
      current=await run(28)
    }
    row.destruction={start:current,target:await page.evaluate(()=>qa.remember())}
    const record=row.destruction
    await shot('intact');await choose(rocket)
    const first=await fireFor(1);assert.equal(first.shots,current.shots+1)
    assert.equal(first.nextPod,-initial.nextPod,'first pod after relaunch')
    let live=await run(100)
    const hp=live.hits.find(([id])=>id===record.target.id)
    assert(hp&&hp[1]===2&&hp[2]>=4,'first air rocket missed '+JSON.stringify(live))
    const count=Math.ceil(hp[2]/2)
    for(let i=1;i<count;i++){
      await fireFor(1)
      for(let n=0;n<28;n++){
        live=await run(4)
        if(live.hits.some(([id,h])=>id===record.target.id&&h>=Math.min(2*(i+1),hp[2])))break
      }
      assert.equal(live.hits.find(([id])=>id===record.target.id)?.[1],Math.min(2*(i+1),hp[2]))
      if(i<count-1)assert.equal(live.falling,0,'premature collapse')
      if(live.reload>0)await run(Math.ceil(60*live.reload)+1)
    }
    assert(live.falling>0&&live.active,'missing airborne collapse')
    record.launches=live.shots-current.shots;await run(38);await shot('collapsing')
    await run(210);record.fallen=await page.evaluate(()=>target.inspect('fallen'));await shot('fallen')
    const heldKeys=small?[]:['d','Space','x']
    for(const key of heldKeys)await page.keyboard.down(key)
    try{
      record.beforeReset=small?await fireFor(1):await run(6)
      const pending=record.beforeReset
      assert(pending.airborne>0&&pending.active,'no shot in flight at reset')
      if(!small)assert(pending.position[0]>current.position[0]&&pending.altitude>current.altitude,'no movement at restart')
      await restart()
      record.afterReset=await now()
    }finally{for(const key of heldKeys)await page.keyboard.up(key)}
    record.restored=await page.evaluate(()=>target.inspect('restored'));await shot('restored')
    const stable=await run(120);await page.evaluate(()=>qa.foot(true))
    assert.equal(stable.shots,record.beforeReset.shots,'stale held fire after reset')
    assert.equal(stable.impacts,record.beforeReset.impacts,'stale projectile impact after reset')
    const again=await launch();assert.equal(again.nextPod,initial.nextPod)
    assert.deepEqual(again.position,initial.position);assert.deepEqual(again.direction,initial.direction)
    assert.deepEqual(again.target,initial.target);assert.equal(again.range,initial.range)
    await restart();await confirm('退出特殊模式','确认退出');await page.waitForSelector('#demolitionHud',{state:'detached'})
    await page.evaluate(()=>qa.cleanup());row.checks.push('airborne collapse, collision, reset while firing, relaunch and exit')
  }
  try{
    await page.goto(vite.resolvedUrls.local[0]+'flight.html',{timeout:90000})
    row.campus=await page.evaluate(setup,small);console.log(label,'campus ready',row.campus)
    assert(row.campus.structures>40&&row.campus.trees>100)
    const cases=small?[]:[['photos',closeups]]
    if(!photoOnly)cases.push(['controls',controls],['boost',acceleration],['sight',sightSweep],['destruction',destruction])
    for(const [name,fn] of cases){
      try{await fn();console.log(label,name,'PASS')}
      catch(e){
        row.errors.push(`${name}: ${e.message}`);console.error(label,name,e.stack)
        await page.evaluate(()=>qa.render()).catch(()=>{})
        await page.screenshot({path:`${out}/${label}-${name}-failed.png`}).catch(()=>{})
      }
    }
  }catch(e){row.errors.push(e.message);console.error(label,e.stack)}
  finally{
    for(const s of row.screens)if(s.sight?.inside)row.errors.push(`aircraft overlaps reticle in ${s.file}`)
    row.trace=await page.evaluate(()=>({shots:qa.shots,impacts:qa.impacts,touches:qa.touches})).catch(()=>null)
    await cdp?.detach();await page.close()
    writeFileSync(out+(photoOnly?'/photos.json':'/report.json'),JSON.stringify(report,null,2))
  }
}

let browser
const report=[],photoOnly=process.argv.includes('--photo-only')
try{
  await vite.listen()
  browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader','--mute-audio']})
  for(const small of photoOnly?[false]:[false,true])await exercise(browser,small,report)
}finally{await browser?.close();await vite.close()}
assert.deepEqual(report.flatMap(row=>row.errors),[])
console.log(photoOnly?'Rotorcraft photos PASS':'Rotorcraft controls PASS',out)
