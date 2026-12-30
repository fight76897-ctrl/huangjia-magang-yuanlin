import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {PNG} from 'pngjs'

// Only the development server gets the camera and clock probe.
const probe={name:'crowd-capture',enforce:'pre',transform(code,id){
  if(!id.endsWith('/src/core/main.js'))return
  const hook='renderer.setAnimationLoop(frame)'
  assert.equal(code.split(hook).length,2)
  return code.replace(hook,`{
    const {setWeather:weatherForCapture}=await import('/src/presentation/weather/environment.js')
    window.probe={T,Capsule,extras:students,renderer,camera,scene,world,hero,state,sky,security,crowd,riders,volunteers,weatherForCapture,named,shadows}
    load.hidden=true;document.body.classList.add('playing')}`)
}}
const dev=await createServer({configFile:false,logLevel:'error',server:{host:'127.0.0.1',port:0,forwardConsole:false,watch:null},plugins:[probe]})
const folder='local/test-output/crowds-capture'
mkdirSync(folder,{recursive:true})
let browser
try{
  await dev.listen()
  browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
  const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(0,900))}})
  page.setDefaultTimeout(90000)
  await page.goto(dev.resolvedUrls.local[0]);await page.waitForFunction(()=>!!window.probe)
  const config=await page.evaluate(()=>{
    const {T,extras,renderer,camera,scene,hero,state}=probe
    Object.assign(state,{quality:2,quiet:false,crowdDensity:1,trafficDensity:1,timeScale:0,syncClock:false})
    state.pos.set(60,0,-239);hero.root.visible=false
    camera.position.set(9,5.7,-235);camera.lookAt(67,1.3,-244);camera.fov=46;camera.aspect=16/9;camera.updateProjectionMatrix()
    renderer.setPixelRatio(1);renderer.setSize(1280,720,false)
    const target=new T.WebGLRenderTarget(1280,720),pixels=new Uint8Array(1280*720*4)
    const mask=new T.Scene(),instanceMat=new T.ShaderMaterial({
      vertexShader:`varying vec3 code; void main(){code=instanceColor;vec4 p=instanceMatrix*vec4(position,1.);gl_Position=projectionMatrix*(modelViewMatrix*p);}`,
      fragmentShader:`varying vec3 code; void main(){gl_FragColor=vec4(code,1.);}`
    })
    const parts=new Map(),plain=new Map(),encoded=new T.Color()
    const encode=id=>encoded.setRGB((id&255)/255,(id>>8)/255,1)
    // Reuse the real scene's depth buffer so buildings, other students and trees occlude the ID pass.
    window.countVisible=(others)=>{
      renderer.setRenderTarget(target);renderer.render(scene,camera)
      renderer.autoClear=false;renderer.setClearColor(0,1);renderer.clear(true,false,false)
      mask.clear()
      for(const part of extras.group.children){
        if(!part.visible||part.name==='Crowd_shadow')continue
        if(!part.isInstancedMesh){
          part.traverseVisible(o=>{
            if(!o.isSkinnedMesh)return
            let m=plain.get(o)
            if(!m){m=o.clone();m.material=new T.MeshBasicMaterial({side:T.DoubleSide});m.matrixAutoUpdate=false;plain.set(o,m)}
            m.matrix.copy(o.matrixWorld);m.material.color.copy(encode(1+part.userData.actorId));mask.add(m)
          })
          continue
        }
        let proxy=parts.get(part)
        if(!proxy){proxy=new T.InstancedMesh(part.geometry,instanceMat,part.owners.length);proxy.frustumCulled=false;parts.set(part,proxy)}
        proxy.instanceMatrix=part.instanceMatrix;proxy.count=part.count
        for(let j=0;j<part.count;j++)proxy.setColorAt(j,encode(1+part.owners[j]))
        proxy.instanceColor.needsUpdate=true;mask.add(proxy)
      }
      others.forEach(({root},i)=>{
        root.traverseVisible(o=>{
          if(!o.isMesh||o.material.transparent||!o.layers.test(camera.layers))return
          let m=plain.get(o)
          if(!m){m=o.isSkinnedMesh?o.clone(false):new T.Mesh(o.geometry);m.material=new T.MeshBasicMaterial({side:o.material.side});m.matrixAutoUpdate=false;plain.set(o,m)}
          m.matrix.copy(o.matrixWorld);m.material.color.copy(encode(1024+i));mask.add(m)
        })
      })
      renderer.render(mask,camera);renderer.readRenderTargetPixels(target,0,0,1280,720,pixels)
      renderer.autoClear=true;renderer.setRenderTarget(null)
      const counts=new Map()
      for(let i=0;i<pixels.length;i+=4)if(pixels[i+2]===255){
        const id=pixels[i]+pixels[i+1]*256;counts.set(id,(counts.get(id)||0)+1)
      }
      const ids=[...counts.keys()].filter(id=>counts.get(id)>=12)
      return {onScreen:ids.length,onScreenCrowd:ids.filter(id=>id<1024).length,onScreenOther:ids.filter(id=>id>=1024).length}
    }
    return {location:'春华堂北侧翰林路',focus:state.pos.toArray(),camera:camera.position.toArray(),rotation:camera.rotation.toArray(),fov:camera.fov,
      resolution:[1280,720],quality:2,density:1,method:'60 m horizontal distance. On-screen counts require 12 or more unoccluded actor pixels, excluding shadows. CPU timings are for crowd update only.'}
  })
  const captures=[]
  for(const [label,hour,weather] of [['08',8,0],['10',10,0],['12',12,0],['17',17,0],['21',21,0],['02',2,0],['rain',8,4]]){
    const result=await page.evaluate(({hour,weather,index})=>{
      const {T,extras,renderer,camera,scene,world,state,sky,security,crowd,riders,volunteers,weatherForCapture}=probe
      const dt=.05,solar=12-Math.abs(hour-12),dusk=T.MathUtils.clamp((8-solar)/1.55,0,1)
      state.hour=hour;state.night=T.MathUtils.clamp((6.1-solar)/1.3,0,1);weatherForCapture(state,weather);state.raining=!!state.rain
      const actors=[...crowd.people,...riders.people,...security.guards,...volunteers,...probe.named.people]
      let t=index*6,elapsed=0
      for(let i=0;i<120;i++){
        t+=dt
        const start=performance.now();extras.update(t,dt,state);elapsed+=performance.now()-start
        riders.update(t,dt,state);crowd.update(t,state,null,dt);security.update(t,state);probe.named.update(t,dt);probe.shadows.update(t,camera)
      }
      const nearby=actors.filter(a=>a.root.visible&&a.root.position.distanceTo(state.pos)<=60).length
      const active=extras.people.filter(p=>p.root.visible)
      const within=r=>[...actors,...active].filter(a=>a.root.visible&&Math.hypot(a.root.position.x-state.pos.x,a.root.position.z-state.pos.z)<=r).length
      const hits=active.filter(p=>{
        const {x,y,z}=p.root.position
        return !p.seat&&!!world.capsuleIntersect(new probe.Capsule(new T.Vector3(x,y+.36,z),new T.Vector3(x,y+1.39,z),.31))
      }).length
      sky(t,state.pos,dusk,state);renderer.render(scene,camera)
      const counts=window.countVisible(actors)
      renderer.render(scene,camera)
      return {hour,weather,...extras.stats,nearbyOther:nearby,totalWithin60m:within(60),within10:within(10),within5:within(5),...counts,obstacleHits:hits,
        crowdDrawCalls:extras.group.children.filter(m=>m.visible).length,cpuMsPerStep:+(elapsed/120).toFixed(3)}
    },{hour,weather,index:captures.length})
    assert.deepEqual(errors,[])
    const file=`crowd-${label}.png`
    const png=PNG.sync.read(await page.screenshot({path:`${folder}/${file}`}))
    assert(new Set(png.data).size>80);assert.equal(result.obstacleHits,0)
    console.log(file,result.totalWithin60m,result.onScreen,result.umbrellas,result.cpuMsPerStep)
    captures.push({file,...result})
  }
  const samples=await page.evaluate(()=>{
    const {extras,world,state,weatherForCapture,T}=probe
    const samples=[]
    let t=40
    for(const [place,x,z,hour] of [['春华堂',60,-239,8],['秋实堂',-92,-258,8],['图书馆',2,-493,21],['陶然轩',355,-419,12],
      ['如意坊',444,-421,12],['春草园',380,-505,21],['操场',549,-211,17],['北门',2,28,8],['景湖',138,-373,17],['湿地',111,-687,12]]){
      for(const quality of [0,1,2,3]){
        state.quiet=true;extras.update(t+=.05,.05,state)
        Object.assign(state,{quality,hour,quiet:false,raining:false});weatherForCapture(state,0);state.pos.set(x,0,z)
        for(let i=0;i<70;i++)extras.update(t+=.05,.05,state)
        const active=extras.people.filter(p=>p.root.visible)
        const hits=active.filter(({root:{position:p},seat})=>!seat&&world.capsuleIntersect(new probe.Capsule(new T.Vector3(p.x,p.y+.36,p.z),new T.Vector3(p.x,p.y+1.39,p.z),.31))).length
        samples.push({place,x,z,hour,quality,...extras.stats,obstacleHits:hits})
      }
    }
    return samples
  })
  assert(samples.every(s=>s.obstacleHits===0&&s.nearby>0))
  writeFileSync(`${folder}/crowd-metrics.json`,JSON.stringify({...config,boot:'main.js',captures,samples},null,2)+'\n')
  const [morning,,lunch,afternoon,night,late,rain]=captures
  for(const day of [morning,lunch,afternoon])assert(day.onScreen>night.onScreen&&day.totalWithin60m>night.totalWithin60m)
  assert(night.onScreen>late.onScreen&&rain.umbrellas>0&&rain.totalWithin60m<morning.totalWithin60m)
}finally{await browser?.close();await dev.close()}
