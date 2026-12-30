import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {PNG} from 'pngjs'

const out=process.env.NPC_OUTPUT||'local/test-output/character-shadows'
mkdirSync(out,{recursive:true})
const errors=[],captures=[],args=process.argv.slice(2)
const report={captures,errors}
const probe={name:'shadow-test-only',enforce:'pre',transform(code,id){
  if(id.endsWith('/src/actors/avatar/avatar-runtime.js')){
    if(args.includes('--character'))code=code.replace('students.glb?inline','character.glb?inline')
    const models=[...code.matchAll(/\.\.\/assets\/([\w-]+\.glb)\?inline/g)].map(m=>m[1])
    assert(models.length,'No inline character models found')
    report.model=models[0]
    report.assets=Object.fromEntries(models.map(name=>[name,createHash('sha256').update(readFileSync('src/actors/assets/'+name)).digest('hex')]))
    report.sha256=report.assets[report.model]
    return code
  }
  if(!id.endsWith('/src/core/main.js'))return
  const existing=code.match(/(\w+)\s*=\s*characterShadows\(/)?.[1]
  report.connected=!!existing
  const hook='renderer.setAnimationLoop(frame)'
  assert.equal(code.split(hook).length,2)
  return code.replace(hook,`{
    const {setWeather}=await import('/src/presentation/weather/environment.js')
    const driver=${existing||"(await import('/src/presentation/lighting/character-shadows.js')).characterShadows({renderer,scene,state,hero,floorAt})"}
    const {market,bank}=await import('/src/gameplay/shopping/commerce-catalog.js')
    window.probe={T,driver,named,market,bank,renderer,camera,hero,state,scene,ground,sky,plants,students,riders,security,crowd,
      volunteers,nature,cats,herd,swans,sites,enter,travel,sail,boatUpdate,ride,car,garage,residents,setWeather,
      getHost:()=>host,floorAt,frame,follow,resize,openStop,gender,ui,changeMode,gaitPhase,crankAngle}
    load.hidden=true;document.body.classList.add('playing')}`)
}}
if(args.includes('--models-only')){
  probe.transform(readFileSync('src/actors/avatar/avatar-runtime.js','utf8'),'/src/actors/avatar/avatar-runtime.js')
  console.log(report.model,report.assets)
  process.exit(0)
}
const dev=await createServer({configFile:false,logLevel:'error',cacheDir:'node_modules/.vite-shadow-probe',
  server:{host:'127.0.0.1',port:0,watch:null,forwardConsole:false},plugins:[probe]})
let browser
try{
  await dev.listen()
  browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader','--enable-precise-memory-info']})
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  page.setDefaultTimeout(90000)
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(0,1450))}})
  await page.goto(dev.resolvedUrls.local[0]+'#guard')
  await page.waitForFunction(()=>!!window.probe||document.querySelector('#load')?.innerText.includes('失败'))
  assert.deepEqual(errors,[])
  report.environment=await page.evaluate(()=>{
    const {T,renderer:r,camera,hero,state:s,scene,driver}=probe,gl=r.getContext(),debug=gl.getExtension('WEBGL_debug_renderer_info')
    Object.assign(s,{autoQuality:false,timeScale:0,syncClock:false,curfew:false,quiet:false,crowdDensity:1,trafficDensity:1,paused:false})
    probe.clock=0
    probe.renderPair=(target,actor,level)=>{
      const parts=[],cast=[],depth=[],batches=[],missing=[]
      actor.traverseVisible(o=>{
        if(!o.isMesh||!o.layers.test(camera.layers)||o.material.transparent&&!o.material.alphaTest)return
        parts.push(o)
        const f=o.onBeforeShadow
        o.onBeforeShadow=function(...args){depth.push(o.name||o.parent.name||o.type);return f.apply(o,args)}
        cast.push([o,f])
      })
      const before=target.onBeforeRender
      let disable=false
      target.onBeforeRender=function(...args){
        before.apply(this,args)
        if(r.shadowMap.autoUpdate===false)return
        if(disable){
          for(const m of parts)m.castShadow=false
          if(!level)target.getObjectByName('SoleContacts').visible=false
        }
      }
      // Freeze the game clock and keep every visible mesh and contact unchanged.
      // The comparison only removes the selected owner's depth contribution.
      const pixels=()=>{
        const data=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4)
        gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,data)
        return data
      }
      r.render(target,camera)
      const canvas=r.domElement.toDataURL('image/png'),full=pixels(),stats={...driver.stats}
      const calls=r.info.render.calls,triangles=r.info.render.triangles
      for(const m of parts){
        if(m.castShadow&&m.receiveShadow&&m.isInstancedMesh)batches.push(m.name)
        if(m.isSkinnedMesh&&(!m.castShadow||!m.receiveShadow))missing.push(m.name)
      }
      const original=parts.map(m=>m.castShadow)
      disable=true;r.render(target,camera)
      const off=pixels(),img=new Uint8ClampedArray(full.length),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
      let changed=0,weight=0,dx=0,dy=0
      for(let i=0;i<full.length;i+=4){
        const d=Math.max(off[i]-full[i],off[i+1]-full[i+1],off[i+2]-full[i+2])
        const x=(i/4)%w,y=h-1-Math.floor(i/4/w),p=4*(y*w+x)
        if(d>=3){changed++;weight+=d;dx+=d*x;dy+=d*y}
        img[p]=img[p+1]=img[p+2]=d*5;img[p+3]=255
      }
      const c=document.createElement('canvas');c.width=w;c.height=h
      c.getContext('2d').putImageData(new ImageData(img,w,h),0,0)
      for(const [i,[o,f]] of cast.entries()){o.castShadow=original[i];o.onBeforeShadow=f}
      target.onBeforeRender=before
      const key=target.children.find(o=>o.isDirectionalLight),lamp=target.getObjectByName('LocalStreetLamp')
      return {canvas,mask:c.toDataURL(),changed,centroid:weight?[dx/weight,dy/weight]:null,quality:level,
        calls,triangles,stats,parts:parts.length,depth,batches,missing,player:s.pos.toArray(),camera:camera.position.toArray(),
        light:key.name,keySize:key.castShadow&&r.shadowMap.enabled?key.shadow.map?.width:0,
        direction:key.position.clone().sub(key.target.position).normalize().toArray(),sunWeight:key.shadow.intensity,
        lamp:lamp?.visible?{position:lamp.position.toArray(),brightness:lamp.intensity,size:lamp.shadow.map?.width}:null,
        shadows:r.shadowMap.enabled,pcf:r.shadowMap.type===T.PCFShadowMap,glError:gl.getError()}
    }
    return {gpu:debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):'unknown',three:T.REVISION,webgl:gl.getParameter(gl.VERSION)}
  })
  console.log(report.model,report.environment)
  const cases=[...[7,10,12,17,20,2].map(hour=>({name:'time-'+String(hour).padStart(2,'0'),hour})),
    {name:'tree-occlusion',hour:17,x:22.3,z:-85.5},{name:'sunset-plaza',hour:17,x:1.6,z:33},
    {name:'overcast',weather:1},{name:'rain',weather:2},{name:'grass',x:0,z:-112},
    {name:'lamp-west',x:14,z:-87,hour:20},{name:'lamp-east',x:18,z:-81,hour:20},
    {name:'asphalt',x:28,z:-133},{name:'run',speed:5},{name:'jump',lift:.74},{name:'walk',speed:1.79},
    {name:'ponytail',female:true,speed:3.1},{name:'rain-ponytail',female:true,weather:2},
    ...['bike','scooter','car','board','boat'].map(mode=>({name:mode,mode})),
    {name:'cat',x:381.5,z:-502},{name:'herd',x:-202,z:-647},
    {name:'crowd',x:60,z:-239,hour:8},{name:'rider',hour:8},{name:'guard',hour:10},
    {name:'shopkeeper',room:'auntie'},{name:'fallen',x:60,z:-239,hour:8},
    {name:'wardrobe',female:true},{name:'wardrobe-return'},
    {name:'named-campus',named:'zhou-yuan',x:59.25,z:-247.2,hour:8},
    {name:'named-night',named:'wang',x:5.5,z:22,hour:20},
    {name:'named-rain',named:'wang',x:9.65,z:21.9,hour:10,weather:2},
    {name:'named-library',room:'study',named:'lin-zhixia'},
    {name:'named-clerk',room:'market',named:'lin-clerk'},
    ...['study','lecture','room303','auntie','bank','market','stairs'].map(room=>({name:room,room})),
    {name:'library-night',room:'study',hour:20},
    ...[0,1,2,3].map(quality=>({name:'quality-'+quality,quality})),
    {name:'aerial-return',aerial:true},{name:'mobile',mobile:true,quality:1}]
  for(const test of cases){
    if(args.includes('--quick')&&!['time-07','time-17','time-20','boat','stairs','named-library','named-campus','named-rain','named-night','crowd'].includes(test.name))continue
    if(test.mobile)await page.setViewportSize({width:390,height:844})
    const {canvas,mask,...data}=await page.evaluate(spec=>{
      const {T,driver,renderer:r,camera,hero,state:s,scene,sky,setWeather,students,riders,security,crowd,plants,nature,
        cats,swans,herd,travel,openStop,enter,sites,sail,boatUpdate,ride,car,garage,residents,floorAt,getHost,gaitPhase}=probe
      const {x=22.3,z=-82.3,hour=10,weather=0,name,room,mode='walk',speed=0,lift=0,quality=2,mobile}=spec
      const solar=12-Math.abs(12-hour),dusk=T.MathUtils.clamp((8-solar)/1.55,0,1)
      Object.assign(s,{quality,night:T.MathUtils.clamp((6.1-solar)/1.3,0,1),hour,mode:'walk',first:false,boat:false,swim:false,bike:false})
      setWeather(s,weather);s.raining=!!s.rain
      ride.hide();car.hide();probe.gender(!!spec.female)
      if(room==='stairs')enter(sites[17],'楼梯间',1,null,false,2)
      else if(room==='bank'||room==='market')enter(sites[24],probe[room])
      else if(room)openStop(room)
      else if(mode==='boat')sail()
      else if(name==='guard')openStop('guard')
      else travel({x,z,yaw:0})
      const p=s.pos,inside=s.inside,target=inside?.scene||scene
      if(room==='stairs')p.set(0,floorAt(0,3.56),3.56)
      if(room==='room303')p.z=2.45
      if(name==='named-library')p.set(-4.45,0,5.57)
      if(name==='named-clerk')p.set(-1.43,0,4.4)
      if(name==='rider')p.copy(riders.people[2].root.position).add(new T.Vector3(1.8,0,0))
      if(name==='guard')p.set(14.5,floorAt(14.5,18.93),18.93)
      if(name==='shopkeeper')p.set(-.54,0,-.55)
      if(name==='wardrobe'||name==='wardrobe-return'){
        const clothes=hero.root.getObjectByName('Portrait').userData
        Object.assign(clothes,name==='wardrobe'?{hair:4,bag:1,layer:3,access:3}:{hair:0,bag:0,layer:0,access:2})
      }
      p.y+=lift
      s.mode=mode==='boat'?'walk':mode;s.bike=mode==='bike';s.speed=speed
      hero.root.visible=true;hero.root.rotation.y=room?-.24:mode==='walk'?-.64:1.14
      let t=probe.clock,dt=1/30
      for(let j=0;j<(name==='crowd'?130:23);j++){
        t+=dt
        if(s.bike)hero.animate(t,j*.16,4.8,true,0)
        else if(mode==='boat')hero.animate(t,j*.13,2,false,0,true)
        else if(mode==='walk')hero.animate(t,gaitPhase(speed*j*dt,speed),speed,false,lift,false,s.raining,false,floorAt,{forward:1,vertical:0})
        else{
          hero.animate(t,j*.1,mode==='car'?0:4,false,0,false,false,mode==='car')
          if(mode==='car')car.update(t,4,j*.1,.21,s.night,false,{})
          else ride.update(mode,t,4,j*.1,.17,s.night,false,{})
        }
        if(inside){
          const host=getHost();host.animate(t,0,0,false,0)
          inside.tick(t,dt,s);residents.update(t,s)
        }else{
          students.update(t,dt,s);riders.update(t,dt,s);crowd.update(t,s,null,dt);security.update(t,s)
          herd.update(t,s);cats.update(t,s);swans.update(t,s);sky(t,p,dusk,s,0)
        }
        probe.named.update(t,dt,getHost())
      }
      probe.clock=t
      if(!inside){plants(t,dt,s);nature(t,dt,s);garage.animate(t,0);boatUpdate(s,0,t,2.3)}
      let actor=hero.root,aim=p.clone(),view=[1.35,2.45,4.32],fov=39
      if(name==='grass')view=[-1.28,2.63,4.1]
      if(name==='guard'||name==='rider'){
        actor=name==='rider'?riders.people[2].root:security.guards[0].root
        aim.copy(actor.position);view=[.5,2.52,5.2]
      }
      if(name==='cat'){actor=cats.cats[0].root;aim.copy(actor.position);view=[.95,.66,1.17]}
      if(name==='herd'){actor=herd.animals[0].root;aim.copy(actor.position);view=[-2.1,1.49,2.48]}
      if(name==='crowd'){actor=students.group;view=[2,4.1,8.5];fov=58}
      if(name==='fallen'){
        const nearest=students.people.filter(q=>q.root.visible&&!q.seat).sort((a,b)=>a.range-b.range)[0]
        if(!nearest?.knockDown(t,1))throw Error('No walker to test')
        p.copy(nearest.root.position).add(new T.Vector3(2,0,0))
        p.y=floorAt(p.x,p.z)
        for(let j=0;j<27;j++)students.update(t+=dt,dt,s)
        probe.clock=t
        actor=students.group.children.find(c=>c.visible&&c.userData.actorId===nearest.id)
        if(!actor||!nearest.down)throw Error('Missing skinned fall')
        aim.copy(actor.position);view=[2.5,1.45,2.5]
      }
      if(mode==='car'||mode==='boat')view=[2.92,3.1,5.55]
      if(room)view=[.6,1.72,Math.min(3.05,inside.depth-p.z-.64)],fov=57
      if(room==='stairs')view=[1.21,1.92,2.35]
      if(name==='shopkeeper'){
        actor=getHost().root;actor.rotation.y=Math.PI;getHost().animate(.3)
        aim.copy(actor.position);view=[.24,1.8,2.45];fov=43
      }
      if(spec.named){
        actor=probe.named.people.find(p=>p.id===spec.named).root
        if(!actor.visible)throw Error('Scheduled character absent '+spec.named)
        aim.copy(actor.position);view=room?[.25,1.94,2.68]:[-1.6,2,4.2];fov=room?56:42
      }
      if(mobile)view=[1.15,2.35,4.36],fov=52
      camera.position.set(...view).add(aim);camera.fov=fov;camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()
      camera.lookAt(aim.x,aim.y+(name==='cat'?.18:name==='herd'?.43:name==='shopkeeper'?1.28:name==='fallen'?.31:lift?.22:.78),aim.z)
      r.setPixelRatio(1);r.setSize(innerWidth,innerHeight,false)
      if(spec.aerial){s.aerial=true;sky(t,p,dusk,s);driver.update(t,camera);r.render(scene,camera);s.aerial=false;sky(t,p,dusk,s)}
      driver.update(t,camera)
      return probe.renderPair(target,actor,quality)
    },test)
    const image=Buffer.from(canvas.split(',')[1],'base64'),pixels=PNG.sync.read(image)
    assert(new Set(pixels.data).size>60,test.name+' blank')
    writeFileSync(`${out}/${test.name}.png`,image)
    writeFileSync(`${out}/${test.name}-mask.png`,Buffer.from(mask.split(',')[1],'base64'))
    captures.push({...test,...data})
    assert.equal(data.glError,0,test.name)
    if(test.name==='stairs')assert(data.stats.players>=1,'No tread contact')
    if(['wardrobe','wardrobe-return','shopkeeper','fallen'].includes(test.name)){
      assert.deepEqual(data.missing,[],test.name)
      for(const prefix of [/^Face/,/^(Hair|Cut)/,/^(Hands|Arms)/,/^Soles/])assert(data.depth.some(n=>prefix.test(n)),test.name+' '+prefix)
      assert(data.changed>0,test.name+' empty differential')
      if(test.name.startsWith('wardrobe'))assert(data.depth.some(n=>n.startsWith('Satchel')))
    }
    console.log(test.name,'pixels',data.changed,'depth draws',data.depth.length,'key',data.keySize,'soles',data.stats.players,'tyres',data.stats.wheels,'paws',data.stats.paws)
    assert.deepEqual(errors,[])
  }
}finally{
  writeFileSync(out+(args.includes('--quick')?'/quick.json':'/verification.json'),JSON.stringify(report,null,2))
  await browser?.close();await dev.close()
}
