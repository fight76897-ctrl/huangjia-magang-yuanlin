// node tests/actors/toon-actions.mjs           960 x 540, 30 fps previews
// node tests/actors/toon-actions.mjs --final   1280 x 720, 60 fps for quarter-speed review
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'

const final=process.argv.includes('--final'),sample=process.argv.includes('--sample')
const out=process.env.MOTION_OUT?process.env.MOTION_OUT+'/':sample?
  `local/test-output/toon-actions/${new Date().toISOString().replace(/[:.]/g,'-')}/`:fileURLToPath(new URL('../../local/renders/toon/actions/',import.meta.url))
const fps=final?60:30,width=final?1280:960,height=width*9/16
const suffix=sample?'-sample':final?'':'-preview'
const assetName='hero-toon.glb'
const modelBytes=await readFile(new URL('../../src/actors/assets/'+assetName,import.meta.url))
const modelSource={file:assetName,bytes:modelBytes.length,sha256:createHash('sha256').update(modelBytes).digest('hex')}
const gltf=JSON.parse(modelBytes.toString('utf8',20,20+modelBytes.readUInt32LE(12)))
const chapters=[
  ['walk','正常步行',3],['fast','快走',2.4],['jog','慢跑',2.6],['run','跑步',2.6],['sprint','全速奔跑',2.6],['stop','急停及收步',1.6],
  ['left','左轉 90°',1.4],['right','右轉 90°',1.4],['around','左轉 180°',1.8],['return','右轉 180°',1.8],
  ['jump','跳躍及落地',2.2],['stairs','上樓及下樓',5.8],
  ['bike','自行車',8.4],['scooter','電動車',8.4],['car','汽車',10.4],['board','滑板',7.2],
  ['boat','划船',4.8],['swim','游泳及踩水',4.6],['umbrella','撐傘行走',3.2],['sit','坐下及站起',3.2],['lie','躺下及起身',4],['fall','跌倒及起身',4.4]
]
let frames=0
const timeline=chapters.map(([id,label,seconds])=>{
  const count=Math.round(seconds*fps),start=frames
  frames+=count
  return {id,label,seconds,start,count}
})
const entry=`import * as T from 'three'
import {student,gaitPhase,prepareAvatar,swimRootDepth} from '/src/actors/player/people.js'
import {parking} from '/src/vehicles/traffic/rides.js'
import {playerCar} from '/src/vehicles/car/player-car.js'
import {boardScooter} from '/src/vehicles/scooter/board-scooter.js'
import {rowingBoat} from '/src/vehicles/boat/boat.js'
import {waterLevel} from '/src/world/map/layout.js'
import {crankAngle} from '/src/vehicles/bicycle/cycling.js'
import {knockdown} from '/src/physics/impact/knockdown.js'
import {speeds,gaitSpeeds,controller} from '/src/physics/movement/motion.js'
import {fields} from '/src/actors/wardrobe/character-look.js'
import {characterShadows} from '/src/presentation/lighting/character-shadows.js'
window.game={T,student,gaitPhase,prepareAvatar,swimRootDepth,parking,playerCar,boardScooter,rowingBoat,waterLevel,crankAngle,knockdown,speeds,gaitSpeeds,controller,fields,characterShadows}`
const server=await createServer({configFile:false,logLevel:'error',cacheDir:'node_modules/.vite-toon-actions',
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null,forwardConsole:false},
  optimizeDeps:{entries:['src/actors/player/people.js','src/vehicles/traffic/rides.js','src/physics/impact/knockdown.js','src/presentation/lighting/character-shadows.js']},
  plugins:[{name:'toon-actions',resolveId(id){if(id==='/__actions.js')return id},load(id){if(id==='/__actions.js')return entry},
    configureServer(server){server.middlewares.use('/__stage',(_req,res)=>{
      res.setHeader('Content-Type','text/html');res.end('<!doctype html><link rel="icon" href="data:,"><style>body{margin:0}</style><script type="module" src="/__actions.js"></script>')
    })}}]})

async function setup({female,width,height,fps,timeline,frames}){
  const {T,student,gaitPhase,prepareAvatar,swimRootDepth,parking,playerCar,boardScooter,rowingBoat,waterLevel,crankAngle,knockdown,speeds,gaitSpeeds,controller,fields,characterShadows}=window.game
  await prepareAvatar()
  const {sin,cos,PI,min,max}=Math,{smoothstep:s,clamp}=T.MathUtils,dt=1/fps
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(34,16/9,.035,65)
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'})
  renderer.setSize(width,height);renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
  const output=document.createElement('canvas');output.width=width;output.height=height;document.body.append(output)
  const ctx=output.getContext('2d',{alpha:false}),buffer=document.createElement('canvas')
  buffer.width=buffer.height=512
  const c=buffer.getContext('2d')
  c.fillStyle='#e9eeed';c.fillRect(0,0,512,512)
  c.fillStyle='#cbd8d7';c.fillRect(0,0,2,512);c.fillRect(0,0,512,2)
  c.fillStyle='#abc4bd';c.fillRect(0,0,20,4);c.fillRect(0,0,4,20)
  const tile=new T.CanvasTexture(buffer);tile.colorSpace=T.SRGBColorSpace
  tile.wrapS=tile.wrapT=T.RepeatWrapping;tile.repeat.set(200,200);tile.anisotropy=4
  const backdrop=0xe6efed
  scene.background=new T.Color(backdrop);scene.fog=new T.Fog(backdrop,5.3,13)
  const key=new T.DirectionalLight(0xfff0dc,2.03),rim=new T.DirectionalLight(0xf1faff,1.08)
  rim.position.set(-4,3,3);key.castShadow=true
  Object.assign(key.shadow.camera,{near:.1,far:27,left:-4,right:4,top:4,bottom:-4});key.shadow.camera.updateProjectionMatrix()
  key.shadow.mapSize.setScalar(width>1000?2048:1024);key.shadow.normalBias=.007;key.shadow.bias=-.00015;key.shadow.radius=2.5
  scene.add(key,key.target,rim,new T.HemisphereLight(0xfffaff,0xffe2c7,1.54))
  const plane=new T.PlaneGeometry(200,200).rotateX(-PI/2)
  const ground=new T.Mesh(plane,new T.MeshLambertMaterial({map:tile}));ground.receiveShadow=true;scene.add(ground)
  const water=new T.Mesh(plane,new T.MeshPhongMaterial({color:0x3daeb2,shininess:47,transparent:true,opacity:.76,depthWrite:false}))
  water.position.y=waterLevel;water.receiveShadow=true;scene.add(water)
  const waterBase=new T.Mesh(plane,new T.MeshBasicMaterial({color:0x83cec9}));waterBase.position.y=waterLevel-2.8;scene.add(waterBase)
  const oars=rowingBoat(scene),vessel=scene.getObjectByName('RowingBoat')
  function box(parent,hex,w,h,d,x,y,z){
    const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshLambertMaterial({color:hex}))
    m.position.set(x,y,z);m.receiveShadow=m.castShadow=true;parent.add(m);return m
  }
  const steps=new T.Group(),bench=new T.Group();scene.add(steps,bench)
  for(let i=0;i<7;i++){
    const h=(i+1)*.144,d=i===6?1.56:.38,z=-.38*i-d/2
    box(steps,0x839c9c,1.94,h-.028,d,0,h/2-.014,z)
    box(steps,0xc9d8d2,1.96,.028,d,0,h-.014,z)
  }
  const stairY=(x,z)=>clamp(Math.floor(-z/.38)+1,0,7)*.144
  for(let i=0;i<4;i++)box(bench,0xb48159,1.76,.062,.093,0,.427,.005+.109*i)
  for(const side of [-1,1])box(bench,0x36585a,.085,.398,.379,side*.67,.199,.164)
  const hero=student(scene,0xfffbef,0x22475b,true),root=hero.root,pos=root.position
  const car=playerCar(hero),ride=boardScooter(hero),motion=controller(new T.Vector3())
  const look=root.getObjectByName('Portrait').userData
  look.setGender(female);Object.assign(look,fields,{hair:0,lower:female?0:1,access:2,helmet:1})
  const vehicleStarts={bike:-73,scooter:-109,car:-147,board:-191}
  // The page is in a new browser context. Only its disposable test fleet is seeded.
  localStorage.setItem('smu:parking:2',JSON.stringify(Object.entries(vehicleStarts).map(([mode,z])=>[mode,27,z,0])))
  const garage=parking(scene,root),state={pos,quality:2,mode:'walk',boat:false,swim:false,speed:0,night:0}
  const shadows=characterShadows({renderer,scene,state,hero,floorAt:(x,z)=>steps.visible?stairY(x,z):0})
  const focus=new T.Vector3(),keyOffset=new T.Vector3(4.7,8.6,-4.4)
  const model=hero.avatar.model,skull=model.getObjectByName('Skull'),ankle=model.getObjectByName('LAnkle')
  const bounds=[skull,ankle,...['RAnkle','LPalm','RPalm'].map(name=>model.getObjectByName(name))]
  const found=new Set(),checks={clips:[],changes:[],minHeadY:10,maxHeadY:0,contacts:0,frames:0,clipped:0}
  // Braking is an upper-body layer, not a playing mixer action. Count actual changes to the chest.
  const {player}=hero.avatar,overlay=player.overlay,chest=model.getObjectByName('Chest'),before=new T.Quaternion()
  let chapter
  checks.overlays={}
  player.overlay=function(name,u,w){
    before.copy(chest.quaternion)
    overlay.call(this,name,u,w)
    const angle=before.angleTo(chest.quaternion)
    if(w>.001&&angle>.0001){
      found.add(name)
      const key=chapter+':'+name,hit=checks.overlays[key]??={frames:0,peak:0}
      hit.frames++;hit.peak=max(hit.peak,angle)
    }
  }
  const projected=new T.Vector3(),colors=new Set(),moving=new Set()
  const noHit={capsuleIntersect(){return false}}
  let phase=0,distance=0,speed=0,fall=null,shotStart,pedalDistance=0,stamp=-1
  const flat=()=>0,foot=()=>{checks.contacts++}
  function walk(t,v,opts={},lift=0,floor=flat){
    speed=v
    if(!lift)phase+=gaitPhase(v*dt,v,floor===stairY)
    hero.animate(t,phase,v,false,lift,false,!!opts.rain,false,floor,{forward:1,lateral:0,vertical:0,onStep:foot,...opts})
  }
  function change(mode,t){
    const before=state.mode
    if(!garage.change(before,mode,pos,0,t,mode==='walk'?null:mode))throw Error(`Cannot change ${before} to ${mode}`)
    const transition=root.userData.transit
    const record={from:before,to:mode,t,position:pos.toArray(),duration:transition?.duration,applied:0}
    if(transition){
      const apply=transition.apply
      let sampled=-1
      transition.apply=function(current){
        if(current===model&&sampled!==this.progress){record.applied++;sampled=this.progress}
        return apply.call(this,current)
      }
    }
    checks.changes.push(record)
    ride.hide();car.hide();motion.reset();state.mode=mode;root.rotation.y=0;distance=pedalDistance=0
  }
  function title(chapter,index,n,subtitle){
    ctx.drawImage(renderer.domElement,0,0)
    ctx.save();ctx.scale(width/1280,height/720)
    const dark='#163536',accent=female?'#ae4a42':'#146e61'
    ctx.fillStyle=dark;ctx.font='bold 16px Arial';ctx.fillText('SHUNDE  /  '+(female?'B     STUDENT  F':'A     STUDENT  M'),36,41)
    ctx.textAlign='right';ctx.font='bold 16px Consolas, monospace';ctx.fillText(`${String(index+1).padStart(2,'0')}  /  ${timeline.length}`,1244,41)
    ctx.textAlign='left';ctx.font='bold 28px Microsoft YaHei, sans-serif'
    const line=chapter.label+(subtitle?' · '+subtitle:'')
    const size=ctx.measureText(line).width
    ctx.fillStyle='#ffffffed';ctx.fillRect(35,630,size+41,58);ctx.fillStyle=accent;ctx.fillRect(35,630,5,58)
    ctx.fillStyle=dark;ctx.fillText(line,55,669)
    const counter=((chapter.start+n)/fps).toFixed(2).padStart(5,'0')+' s'
    ctx.fillStyle='#ffffffed';ctx.fillRect(1124,646,120,42);ctx.fillStyle=dark;ctx.textAlign='right'
    ctx.font='bold 19px Consolas,monospace';ctx.fillText(counter,1226,674)
    ctx.fillStyle=accent;ctx.fillRect(0,715,1280*(chapter.start+n+1)/frames,5)
    ctx.restore()
  }
  function frame(index,n,capture){
    const ch=timeline[index],{id,seconds}=ch,u=n*dt,t=(ch.start+n+1)*dt,waterShot=id==='boat'||id==='swim'
    chapter=id
    let feedback
    if(n===0){
      if(garage.busy?.(t))throw Error('Unfinished dismount before '+id)
      if(index===0||index>5&&!['right','around','return'].includes(id)){
        hero.avatar.reset();ride.hide();car.hide();phase=distance=speed=0;pos.set(0,0,0);root.rotation.set(0,0,0)
      }
      if(id in vehicleStarts)pos.set(27-(id==='car'?1.29:.85),0,vehicleStarts[id]+.82)
      if(id==='fall')pos.set(27,0,-50)
      if(id==='stairs')pos.z=.52
      shotStart=pos.clone()
      bench.visible=id==='sit';steps.visible=id==='stairs'
      water.visible=waterBase.visible=waterShot;ground.visible=!waterShot
      state.boat=vessel.visible=id==='boat';state.swim=id==='swim'
    }
    let a=1.22,r=4.24,centre=.94,rise=.36,subtitle='',lift=0
    if(index<6){
      const v=[speeds.walk.cruise,speeds.walk.max,gaitSpeeds.jog,speeds.run.cruise,speeds.run.max,0][index]
      speed+=clamp(v-speed,-speeds.run.brake*dt,speeds.run.accel*dt)
      pos.z-=speed*dt;walk(t,speed)
      a=.54+1.03*s(t,.3,6.78)+.18*s(t,7.2,10)-.46*s(t,10.6,14)
    }else if(['left','right','around','return'].includes(id)){
      const half=PI/2,angle=s(u,.24,seconds>1.5?1.08:.95)
      root.rotation.y=id==='return'?PI*(1-angle):id==='around'?PI*angle:id==='left'?half*angle:half*(1-angle)
      walk(t,0);a=.35;rise=.67
    }else if(id==='jump'){
      const air=max(0,u-.55)
      lift=max(0,air*(4.85-6.775*air));pos.y=lift;pos.z-=1.18*dt
      walk(t,1.18,{vertical:lift?4.85-13.55*air:0},lift);r=5.42;centre=1.33;rise=.16
    }else if(id==='stairs'){
      const d=min(2.37,u,max(0,5.52-u))
      root.rotation.y=PI*s(u,2.37,3.15);pos.z=shotStart.z-d*1.42;pos.y=stairY(0,pos.z)
      walk(t,u<2.37||u>=3.15&&u<5.52?1.42:0,{},0,stairY)
      a=1.37;r=4.75;rise=.76;centre+=clamp((-pos.z/.38+.5)*.144,0,1.008)
      subtitle=u<2.37?'上行':u<3.15?'轉身':'下行'
    }else if(id in vehicleStarts){
      const start=.8,go=id==='car'?3.28:id==='board'?2:2.38
      const end=seconds-(id==='car'?2.87:id==='board'?1.63:2.12),brake=end-1.31
      if(u<start){
        speed=1.01;pos.z=shotStart.z-speed*u;walk(t,speed)
      }else if(u<end){
        if(state.mode==='walk')change(id,t)
        const throttle=Number(!garage.busy?.(t)&&u>=go&&u<brake-.33)
        const input=motion.advance({mode:id,x:0,z:-throttle,brake:u>=brake,yaw:0,heading:0,surface:'asphalt'},dt)
        speed=input.speed;distance+=dt*speed;pos.z=vehicleStarts[id]-distance
        if(throttle)pedalDistance+=dt*speed
        const steering=.13*sin(PI*s(u,go,brake))
        hero.animate(t,id==='bike'?crankAngle(pedalDistance):phase,id==='car'?0:speed,id==='bike',0,false,false,id==='car')
        const settings={signedSpeed:speed,roughness:.11,door:false,throttle}
        feedback={speed,distance,throttle,braking:input.braking}
        if(id==='car')car.update(t,speed,distance,steering,0,input.braking,settings)
        if(id==='scooter'||id==='board')ride.update(id,t,speed,distance,steering,0,input.braking,settings)
      }else{
        if(state.mode!=='walk')change('walk',t)
        speed=garage.busy?.(t)?0:.88;pos.z-=speed*dt;walk(t,speed)
      }
      subtitle=u<go?'上車':u>brake?(u<end?'煞車':'下車'):id==='board'?'滑行':id==='car'?'駕駛':'騎行'
      if(id==='board')subtitle=u<go?'上板':u>brake?(u<end?'減速':'下板'):'滑行'
      a=id==='car'?-1.19+.55*sin(PI*u/seconds):1.28+.31*sin(PI*u/seconds)
      r=id==='car'?6.36:4.69;rise=id==='car'?1.02:.39;centre=.91
    }else if(waterShot){
      // Cruise now selects breaststroke. Accelerate into front crawl before treading water.
      const swimSpeed=T.MathUtils.lerp(speeds.swim.cruise,speeds.swim.max,s(u,1,1.6))
      speed=id==='boat'?speeds.boat.cruise:swimSpeed*(1-s(u,3,3.55))
      pos.z-=speed*dt;pos.y=waterLevel+(state.swim?-swimRootDepth:.074)+.018*sin(t*2.5)
      phase+=dt*(.56+speed*1.06)
      if(state.swim)hero.animate(t,phase,speed,false,0,false,false,false,null,{swim:true})
      else hero.animate(t,phase,speed,false,0,true)
      state.speed=speed;oars(state,0,t,phase);vessel.visible=state.boat
      a=state.boat?.49+.46*u/seconds:1.04;centre=waterLevel+(state.boat?.38:.04);rise=state.boat?2.22:1.57;r=state.boat?6.87:3.34
    }else if(id==='umbrella'){
      speed=speeds.walk.cruise*s(u,.49,1.1);pos.z-=speed*dt
      walk(t,speed,{rain:true});centre=1.2;a=-.38-u*.33;r=5.34
    }else if(id==='sit'||id==='lie'){
      const lying=id==='lie',pose=u>.24&&u<seconds-(lying?1.15:.85)?id:null
      walk(t,0,{pose,support:{height:lying?0:.458}});a=lying?1.29:.87;rise=lying?1.61:.5;r=lying?4.52:4.12;centre=lying?.71:.87
    }else if(id==='fall'){
      if(!fall&&u>=.5)fall=knockdown(hero,noHit,{x:.03,z:-1},5.75,1)
      if(!fall){pos.z-=2.8*dt;walk(t,2.8)}
      else if(u<.5+fall.duration)fall.update(t,dt)
      else walk(t,0)
      a=1.34;rise=1.21;r=5.17;centre=.77
    }
    if(!waterShot){oars(state,0,t,phase);vessel.visible=false}
    garage.animate(t,0,feedback)
    ground.position.set(Math.round(pos.x),-.007,Math.round(pos.z))
    focus.set(pos.x,centre,pos.z)
    if(id in vehicleStarts)focus.x=27-(id==='car'?.49:.28)*(1-s(u,.8,2.2)+s(u,seconds-2.1,seconds-.5))
    camera.position.set(focus.x+r*sin(a),centre+rise,focus.z-r*cos(a));camera.lookAt(focus)
    key.position.copy(focus).add(keyOffset);key.target.position.copy(focus)
    shadows.update(t,camera);renderer.render(scene,camera)
    if(!model.visible||!model.getObjectByName(female?'FaceF':'FaceM')?.visible)throw Error('Lost avatar at '+id+' '+n)
    const headY=skull.matrixWorld.elements[13]
    if(!Number.isFinite(headY))throw Error('Non-finite pose '+id)
    checks.minHeadY=min(checks.minHeadY,headY);checks.maxHeadY=max(checks.maxHeadY,headY)
    for(const bone of bounds){
      projected.setFromMatrixPosition(bone.matrixWorld).project(camera)
      if(!Number.isFinite(projected.lengthSq())||Math.abs(projected.x)>.97||Math.abs(projected.y)>.98||Math.abs(projected.z)>1)checks.clipped++
    }
    for(const clip of model.animations){
      const action=hero.avatar.mixer.existingAction(clip)
      if(action?.enabled&&action.getEffectiveWeight()>.001)found.add(clip.name)
    }
    const transition=root.userData.transit
    const mark=transition&&transition.stepOver>.95&&stamp!==transition.start
    if(mark)stamp=transition.start
    if(!capture&&!mark)return
    title(ch,index,n,subtitle);checks.frames++
    if(n===Math.floor(ch.count/2)){
      const pixels=ctx.getImageData(width*.33,height*.19,width*.34,height*.63).data
      colors.clear();for(let i=0;i<pixels.length;i+=88)colors.add(pixels[i]*65536+pixels[i+1]*256+pixels[i+2])
      if(colors.size<95)throw Error('Blank WebGL frame '+id)
      moving.add(ankle.matrixWorld.elements[13].toFixed(3))
    }
    return {data:output.toDataURL('image/jpeg',.955).split(',')[1],extra:mark?(transition.entering?'mount':'dismount'):null}
  }
  window.take=(i,n,capture)=>frame(i,n,capture)
  window.finish=()=>{
    checks.clips=[...found];checks.ankleHeights=moving.size
    const face=model.getObjectByName(female?'FaceF':'FaceM')
    checks.faceVertices=face.geometry.attributes.position.count
    checks.toon=face.material.userData.styled===true||face.material.customProgramCacheKey().startsWith('sd-toon-')
    shadows.dispose();garage.dispose();renderer.dispose();return checks
  }
}

async function record(browser,female){
  const label=(female?'female':'male')+suffix,file=out+label+'.mp4'
  const page=await browser.newPage({viewport:{width,height}}),errors=[]
  page.on('pageerror',e=>{console.error(e);errors.push(e.message)})
  page.on('response',r=>{if(r.status()>=400)console.error(r.status(),r.url())})
  page.on('console',m=>{if(m.type()==='error'){console.error(m.text());errors.push(m.text())}})
  await page.goto(server.resolvedUrls.local[0]+'__stage');await page.waitForFunction(()=>window.game)
  await page.evaluate(setup,{female,width,height,fps,timeline,frames})
  const enc=sample?null:spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate',String(fps),'-c:v','mjpeg','-i','pipe:0','-an','-c:v','libx264','-crf','16','-preset','fast','-pix_fmt','yuv420p','-movflags','+faststart',file],{stdio:['pipe','ignore','inherit'],windowsHide:true})
  const done=enc&&once(enc,'close')
  try{
    for(const [i,ch] of timeline.entries()){
      for(let n=0;n<ch.count;n++){
        const keep=n===Math.floor(ch.count/2)
        const frame=await page.evaluate(([i,n,capture])=>window.take(i,n,capture),[i,n,!sample||keep])
        if(!frame)continue
        const jpeg=Buffer.from(frame.data,'base64')
        if(keep)await writeFile(out+label+'-'+ch.id+'.jpg',jpeg)
        if(frame.extra)await writeFile(`${out}${label}-${ch.id}-${frame.extra}.jpg`,jpeg)
        if(enc&&!enc.stdin.write(jpeg))await once(enc.stdin,'drain')
      }
      console.log(label,ch.id,ch.count)
    }
  }finally{if(enc){enc.stdin.end();assert.equal((await done)[0],0)}}
  const report=await page.evaluate(()=>window.finish());await page.close()
  // Inline Vite data URLs do not appear in Resource Timing. Compare the live
  // face mesh with the GLB accessor and retain its version for this recording.
  const node=gltf.nodes.find(n=>n.name===(female?'FaceF':'FaceM'))
  const position=gltf.meshes[node.mesh].primitives[0].attributes.POSITION
  assert.equal(report.faceVertices,gltf.accessors[position].count)
  report.source=modelSource
  assert.deepEqual(errors,[]);assert.equal(report.changes.length,8);assert(report.ankleHeights>=5)
  if(!sample){
    const {streams:[stream]}=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=codec_name,width,height,nb_frames,avg_frame_rate,duration','-of','json',file],{windowsHide:true}))
    assert.equal(+stream.nb_frames,frames);assert.equal(stream.width,width);assert.equal(stream.height,height)
    report.video=stream
  }
  await writeFile(out+label+'.json',JSON.stringify({fps,timeline,...report},null,2))
  for(const change of report.changes){
    assert(change.duration>0,`Missing transition ${change.from} to ${change.to}`)
    assert(Math.abs(change.duration*fps-change.applied)<=1.01,`Incomplete visible transition ${change.from} to ${change.to}`)
  }
  assert(report.overlays['stop:Hard Stop']?.frames>=fps/4,'Hard Stop must visibly affect the sprint stop')
  for(const name of ['Walk','Fast Walk','Jog','Run','Sprint','Hard Stop','Turn Left','Turn Right','Turn Around L','Turn Around R','Jump','Land','Stairs Up','Stairs Down','Breaststroke','Swim','Tread']){
    assert(report.clips.includes(name),`Missing animation ${name}`)
  }
  assert.equal(report.clipped,0)
  console.log(label,report.video??report.overlays,report.changes.map(c=>c.applied),report.source.sha256)
}

let browser
try{
  await mkdir(out,{recursive:true});await server.listen()
  browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
  for(const f of [false,true])await record(browser,f)
}finally{await browser?.close();await server.close()}
