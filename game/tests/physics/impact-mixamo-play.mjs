// --check only inspects assets and interfaces. --video records 1x, 0.5x and 0.25x.
// All browser instrumentation is confined to the in-memory build.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {execFileSync,spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {build} from 'vite'
import {viteSingleFile} from 'vite-plugin-singlefile'
import {compressModels} from '../../tools/build/offline-game.mjs'

const root='local/test-output/semester/impact',video=process.argv.includes('--video')
const asset='src/actors/assets/hero-toon.glb',flightFile='src/physics/impact/npc-flight.js'
const inputs=[asset,flightFile,'src/physics/impact/knockdown.js','src/physics/ragdoll/impact-rig.js',
  'src/physics/collision/life.js','src/core/main.js','src/actors/animation/npc-motion.js',
  'src/actors/avatar/avatar-runtime.js','src/actors/npc/crowds.js','src/actors/npc/crowds-model.js',
  'src/actors/player/people.js','src/actors/animation/clip-player.js']
const digest=file=>createHash('sha256').update(readFileSync(file)).digest('hex')
const hashes=()=>Object.fromEntries(inputs.map(file=>[file,digest(file)]))
const sources=hashes(),raw=readFileSync(asset),required=['Impact Air','Impact Side','Impact Front','Fall','Get Up','Rise Prone']
assert.equal(raw.toString('ascii',0,4),'glTF');assert.equal(raw.readUInt32LE(8),raw.length)
const {animations,nodes,accessors}=JSON.parse(raw.toString('utf8',20,20+raw.readUInt32LE(12)))
const missing=required.filter(name=>animations.filter(c=>c.name===name&&c.channels.some(ch=>nodes[ch.target.node].name==='Pelvis')).length!==1)
const api=readFileSync(flightFile,'utf8')
const pending=['impactClip','recoveryClip','riseAt'].filter(name=>!api.includes(name))
console.log({sha:sources[asset],clips:animations.length,missing,pending})
if(missing.length||pending.length||process.argv.includes('--check'))process.exit(missing.length||pending.length?2:0)
mkdirSync(root,{recursive:true})
const dir=mkdtempSync(root+'/'+sources[asset].slice(0,10)+'-')
console.log('Output',dir)
const report={sources,required,errors:[],matrix:[],videos:[],pass:false}
report.library=animations.filter(a=>required.includes(a.name)).map(a=>({name:a.name,tracks:a.channels.length,
  duration:Math.max(...a.samplers.map(s=>accessors[s.input].max[0]))}))
const save=()=>writeFileSync(dir+'/report.json',JSON.stringify(report,null,2)+'\n')
const probe={name:'impact-observer',enforce:'pre',transform(code,id){
  if(id.endsWith('/'+flightFile)){
    // Keep the actual reaction object even when knockdown exposes only a subset.
    const signature='export function npcFlight('
    assert(code.includes(signature))
    return code.replace(signature,'function recordedFlight(')+`
      export function npcFlight(...args){
        const f=recordedFlight(...args)
        if(f)(window.impactReactions??=new WeakMap()).set(args[0],f)
        return f
      }`
  }
  if(!id.endsWith('/src/core/main.js'))return
  const loop='renderer.setAnimationLoop(frame)'
  assert(code.includes(loop))
  return `import {npcStudent as testStudent} from '../actors/animation/npc-motion.js'
    import {npcFlight as testFlight} from '../physics/impact/npc-flight.js'\n`+code.replace(loop,`
    window.__impactQA={T,students,hero,state,renderer,camera,scene,world,riders,keys,travel,student,ground,impact,
      boardScooter,knockdown,testStudent,testFlight,step(){frame(prev+1000/60)},get time(){return t}}`)
}}

// Run the real campus loop with a stationary pedestrian and then live traffic.
function play(){
  const game=window.__impactQA
  const {state,travel,students,riders,keys,step,hero,renderer,scene,camera}=game
  const render=renderer.render,log={},captures={},view=camera.clone()
  function shot(name,root){
    const p=root.position
    view.position.set(p.x+4.75,p.y+1.75,p.z+2.25);view.lookAt(p.x,p.y+.88,p.z)
    render.call(renderer,scene,view)
    captures[name]=renderer.domElement.toDataURL('image/jpeg',.94).split(',')[1]
  }
  renderer.render=()=>{}
  try{
    travel({x:27,z:-50,yaw:0})
    Object.assign(state,{mode:'scooter',quality:2,autoQuality:false,hour:8,weather:0,timeScale:0,syncClock:false,trafficDensity:0,crowdDensity:1})
    for(let i=0;i<38;i++)step()
    const p=students.people.find(s=>s.root.visible&&!s.seat&&!s.leaving)
    p.root.position.set(27,0,-65);p.previous.copy(p.root.position);p.speed=0;p.wait=game.time+25;p.alpha=1;p.alert=0 // does not see the scooter coming
    keys.add('KeyW');keys.add('ShiftLeft')
    let flight,seen=0,skin
    for(let i=0;i<650;i++){
      step()
      if(p.down&&p.flight){
        keys.clear();flight??=p.flight
        const live=students.group.children.find(o=>o.visible&&o.userData.actorId===p.id)
        skin??=live
        if(!live||skin!==live||flight!==p.flight||live.position.distanceTo(p.root.position)>.001)throw Error('NPC identity or rig lost')
        if(flight.air>.15&&flight.air<flight.peak&&!captures.npcAir)shot('npcAir',p.root)
        if(flight.grounded&&captures.npcAir&&!captures.npcLanded)shot('npcLanded',p.root)
        seen++
      }else if(flight)break
    }
    if(!flight||p.down)throw Error('Campus pedestrian missed impact or did not recover')
    const summary=f=>({stage:f.stage,parts:f.parts.length,peak:f.peak,travel:f.travel,faceUp:f.faceUp,
      impactClip:f.impactClip,recoveryClip:f.recoveryClip})
    log.npc={...summary(flight),id:p.id,seen};shot('npcRecovered',p.root)
    const vehicle=riders.people.find(v=>v.mode==='scooter')
    travel({x:vehicle.root.position.x+7,z:vehicle.root.position.z,yaw:0});state.trafficDensity=1
    let incoming
    for(let i=0;i<1200;i++){
      step()
      if(vehicle.root.visible&&vehicle.speed>6.95&&!state.fall){
        const point=vehicle.root.position,unit=point.clone().sub(vehicle.previous).normalize()
        state.pos.copy(point).addScaledVector(unit,.81);step()
        if(state.fall){incoming=window.impactReactions.get(hero.root);break}
      }
    }
    if(!incoming)throw Error('No incoming traffic collision')
    for(let i=0;i<380&&state.fall;i++){
      step()
      if(incoming.air>.15&&incoming.air<incoming.peak&&!captures.playerAir)shot('playerAir',hero.root)
      if(incoming.grounded&&captures.playerAir&&!captures.playerLanded)shot('playerLanded',hero.root)
    }
    shot('playerRecovered',hero.root)
    const after=state.pos.clone();keys.add('KeyW');for(let i=0;i<30;i++)step()
    log.player={...summary(incoming),walk:after.distanceTo(state.pos),recovered:!state.fall}
    return {log,captures}
  }finally{keys.clear();renderer.render=render}
}

// Reproduce the same sweep on a clear campus road at three animation rates.
// Test actors use the campus collision world and the normal near-detail samplers.
function stage(){
  const game=window.__impactQA
  const {T,student,scene,world,impact,knockdown,testStudent,testFlight,renderer,camera,boardScooter,ground,state,step,travel}=game
  travel({x:27,z:-65,yaw:0})
  Object.assign(state,{hour:11,weather:0,quiet:true,crowdDensity:0,trafficDensity:0,mode:'walk'})
  step();game.hero.root.visible=false
  const player=student(scene,0xfffbef,0x22475b,true),npc=testStudent(),driver=student(scene,0x75acaa,0x34466a,true)
  player.root.getObjectByName('Portrait').userData.setGender(false)
  const ride=boardScooter(driver);scene.add(npc.root)
  const size=[960,540],canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false})
  ;[canvas.width,canvas.height]=size
  camera.aspect=size[0]/size[1];camera.fov=39;camera.updateProjectionMatrix()
  const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
  const start=v(27,ground(27,-65),-65),target=v(),point=v(),q=new T.Quaternion()
  let advance
  window.beginImpact=({role,fps,name,speed,x,z,swap=false})=>{
    const main=role==='player',dt=1/fps,normal=v(x,0,z).normalize(),side=v(-normal.z,0,normal.x)
    const model=main?player.avatar.model:npc.root,root=main?player.root:npc.root
    player.root.visible=main;npc.root.visible=!main;driver.root.visible=true
    root.position.copy(start);root.rotation.set(0,0,0);player.avatar.reset()
    const p={root,id:241,style:7,kind:'class',height:1,width:1,down:false,speed:0,range:3,look:0,carry:-1,
      posePhase:0,appearance:{female:true,face:3,hair:1,layer:1,lower:1,bag:false}}
    const at=n=>model.getObjectByName(n),pelvis=at('Pelvis'),chest=at('Chest'),head=at('Skull')
    const data={role,fps,name,speed,swap,changes:[],samples:[],peak:0,minHead:Infinity,maxStep:0,maxAngle:0,
      viewed:0,minBorder:1,visible:0,detailChanges:0,contacts:[],beforeRise:[]}
    const vertex=v()
    function contact(u){
      let y=Infinity,part,base
      model.traverseVisible(m=>{
        if(!m.isSkinnedMesh)return
        for(let i=0;i<m.geometry.attributes.position.count;i++){
          m.getVertexPosition(i,vertex).applyMatrix4(m.matrixWorld)
          if(vertex.y<y){y=vertex.y;part=m.name;base=ground(vertex.x,vertex.z)}
        }
      })
      data.contacts.push({u,part,gapMm:(y-base)*1000})
    }
    const last=v(),lastQ=new T.Quaternion(),basis=new T.Quaternion(),lead=Math.round(.4*fps)
    let index=-lead,flight,response,doneAt,previous,oldDetail=0,oldKey,low=false
    driver.root.rotation.set(0,Math.atan2(-normal.x,-normal.z),0)
    function render(u,phase){
      const progress=T.MathUtils.smoothstep(u,0,flight?.duration||4)
      const pos=root.position,alt=flight?.air||0
      target.copy(pos).addScaledVector(normal,-.24*(1-progress));target.y=start.y+.91+.57*alt
      camera.position.copy(target).addScaledVector(side,4.65+.9*alt).addScaledVector(normal,1.65-2.6*progress)
      camera.position.y=target.y+1.02+.39*progress;camera.lookAt(target);camera.updateMatrixWorld()
      for(const bone of [head,pelvis,at('LAnkle'),at('RAnkle'),at('LPalm'),at('RPalm')]){
        point.setFromMatrixPosition(bone.matrixWorld).project(camera)
        data.minBorder=Math.min(data.minBorder,1-Math.abs(point.x),1-Math.abs(point.y))
      }
      renderer.render(scene,camera);ctx.drawImage(renderer.domElement,0,0,...size)
      ctx.fillStyle='rgba(14,29,32,.84)';ctx.fillRect(0,0,960,40)
      ctx.fillStyle='#f9faee';ctx.font='600 17px Arial';ctx.textAlign='left'
      ctx.fillText(`${main?'Player':'NPC'}   /   ${name}    ${speed} m/s`,18,26)
      ctx.fillStyle='#89e2c2';ctx.fillText(phase,381,26)
      ctx.textAlign='right';ctx.fillStyle='#fff';ctx.font='16px Consolas'
      ctx.fillText(`${u.toFixed(2)} s      ${alt.toFixed(2)} m`,940,26)
      data.viewed++
      return canvas.toDataURL('image/jpeg',.93).split(',')[1]
    }
    advance=draw=>{
      const u=index*dt,t=10+u,origin=driver.root.position
      origin.copy(start).addScaledVector(normal,-.79+Math.min(0,u)*speed)
      if(draw){
        driver.animate(t,0,u<0?speed:0,false,0)
        ride.update('scooter',t,u<0?speed:0,Math.min(0,u)*speed,0,0,u>=0,{throttle:u<0?1:0,roughness:0})
      }
      if(index<=0&&previous){
        const hit=main?impact(start,start,previous,origin,dt,'walk','scooter'):impact(previous,origin,start,start,dt,'scooter',false)
        if(index<0&&hit)throw Error('Contact before sweep end')
        if(index===0){
          if(!(main?hit?.player:hit?.other)||Math.abs(hit.impactSpeed-speed)>1e-6)throw Error('Missing swept collision')
          const n=main?{x:-hit.dx,z:-hit.dz}:hit.normal
          const strike={...hit,normal:n,mode:main?hit.playerMode:hit.mode,range:3,source:driver.root}
          if(main)response=knockdown(player,world,n,speed,hit.side,strike)
          else{p.down=true;p.fell=t;p.flight=testFlight(root,world,strike)}
          flight=window.impactReactions.get(root)
          Object.assign(data,{stage:flight.stage,duration:flight.duration,riseAt:flight.riseAt,parts:flight.parts.length})
          if(!main&&flight!==p.flight)throw Error('Lost NPC reaction')
        }
      }
      previous??=v();previous.copy(origin)
      const detail=Number(swap&&u>.25&&u<.63)
      if(detail!==oldDetail){oldDetail=detail;data.detailChanges++}
      p.range=detail?11:3
      if(index>0&&doneAt===undefined){
        if(main?response.update(t,dt):flight.update(dt)){doneAt=u;p.down=false;p.flight=null}
      }else if(main)player.animate(t,0,0,false,0,false,false,false,null,{ik:false})
      if(!main)npc.update(p,t,0x8ebaca,detail,root,ground)
      root.updateMatrixWorld(true)
      const face=at((detail?'CampusLOD1':'Face')+(main?'M':'F'))
      if(!root.visible||!model.visible||!face?.visible)throw Error('Lost '+role+' geometry at '+u)
      data.visible++
      const h=point.setFromMatrixPosition(head.matrixWorld),height=h.y-start.y
      chest.getWorldQuaternion(q)
      if(index===-1)basis.copy(q).invert()
      if(index>=0){
        const delta=last.distanceTo(h)
        if(delta>data.maxStep){data.maxStep=delta;data.maxStepAt=u}
        data.maxAngle=Math.max(data.maxAngle,lastQ.angleTo(q))
        data.minHead=Math.min(data.minHead,height)
        if(flight.air>data.peak){data.peak=flight.air;data.peakAt=u}
        if(!Number.isFinite(height+data.maxAngle+pelvis.position.y))throw Error('Non-finite pose')
        const facing=v(0,0,-1).applyQuaternion(q.clone().multiply(basis)).y
        const grounded=flight.grounded,faceUp=flight.faceUp
        const key=[flight.impactClip,flight.recoveryClip,grounded,faceUp,detail,doneAt!==undefined].join('/')
        if(key!==oldKey){data.changes.push({u,impact:flight.impactClip,recovery:flight.recoveryClip,grounded,faceUp,detail,done:doneAt!==undefined});oldKey=key}
        if(index%(fps/30)===0)data.samples.push({u,air:flight.air,travel:flight.travel,height,facing,hip:pelvis.position.y})
        if(grounded&&u<flight.riseAt){
          if(u>=flight.riseAt-.25)data.beforeRise.push({u,facing,height})
          if(!data.contacts.length||index%(fps/30)===0)contact(u)
        }
        if(grounded&&height<1.1){low=true;data.downAt??=u;data.lastDown=u}
      }
      last.copy(h);lastQ.copy(q)
      const phase=!flight?'Approach':doneAt!==undefined?'Standing':flight.air>.001?'Airborne':
        u>=flight.riseAt?flight.recoveryClip:low?'Grounded':flight.impactClip
      const jpeg=draw&&render(u,phase)
      index++
      if(u>6)throw Error('No recovery within six seconds')
      if(doneAt!==undefined&&u>=doneAt+.3){
        Object.assign(data,{doneAt,landed:flight.landed,travel:flight.travel,faceUp:flight.faceUp,impactClip:flight.impactClip,
          recoveryClip:flight.recoveryClip,finalHead:height,low,along:root.position.clone().sub(start).dot(normal)})
        return {jpeg,data}
      }
      return {jpeg}
    }
  }
  window.nextImpact=(draw=false)=>{
    const frames=[]
    for(let i=0;i<(draw?6:1000);i++){
      const {jpeg,data}=advance(draw)
      if(jpeg)frames.push(jpeg)
      if(data)return {frames,data}
    }
    return {frames}
  }
}

const directions=[
  {name:'Front',speed:13,x:0,z:1},{name:'Rear',speed:13,x:0,z:-1},
  {name:'Left',speed:10,x:1,z:0},{name:'Right',speed:10,x:-1,z:0},
  {name:'Fall',speed:5,x:0,z:1},{name:'Oblique',speed:8,x:.6,z:.8}
]
const near=(a,b,eps,tag)=>assert(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=eps,`${tag}: ${a} vs ${b}`)
function check(r,base){
  const label=`${r.role} ${r.name} ${r.fps} Hz`
  assert.equal(r.parts,11,label+' near rig')
  assert(required.slice(0,4).includes(r.impactClip),label+' impact '+r.impactClip)
  assert.equal(r.recoveryClip,r.faceUp?'Get Up':'Rise Prone',label+' orientation')
  assert.equal(r.peak>0,r.speed>=6.5,label+' launch')
  assert(r.travel>0&&r.low&&r.finalHead>1.25&&r.minHead>0,label+' incomplete fall/recovery')
  near(r.along,r.travel,.001,label+' impulse direction')
  near(r.doneAt,r.duration,1/r.fps+1e-6,label+' duration')
  assert(r.landed>=0&&r.landed<r.doneAt&&r.visible>=r.doneAt*r.fps,label+' phase order')
  if(r.peak>0)assert(r.peakAt>0&&r.peakAt<r.landed,label+' apex order')
  assert(r.downAt>=r.landed-1e-6&&r.lastDown<r.doneAt,label+' did not stand up')
  // The chest's neutral -Z normal points up on the back and down on the front.
  const settled=r.beforeRise
  assert(settled.length>=Math.floor(r.fps/4)&&settled.every(s=>s.u>=r.riseAt-.25&&s.u<r.riseAt),label+' pre-rise window')
  assert(r.contacts.length&&r.contacts.every(c=>Number.isFinite(c.gapMm)),label+' contact bounds')
  const stable=r.contacts.filter(c=>c.u>=r.riseAt-.25)
  r.groundCheck={landing:r.contacts[0],firstTouch:r.contacts.find(c=>c.gapMm<=20)?.u??null,
    highest:r.contacts.reduce((a,b)=>a.gapMm>b.gapMm?a:b),
    minGap:Math.min(...r.contacts.filter(c=>c.u>0).map(c=>c.gapMm)),maxRestGap:Math.max(...stable.map(c=>c.gapMm))}
  r.chestUp=settled.reduce((sum,s)=>sum+s.facing,0)/settled.length
  r.orientationConsistent=r.faceUp?r.chestUp>0:r.chestUp<0
  if(r.swap)assert.equal(r.detailChanges,2,label+' detail changes')
  if(r.viewed)assert(r.minBorder>0&&r.viewed===r.visible,label+' framing')
  if(!base)return
  for(const k of ['stage','impactClip','recoveryClip','faceUp'])assert.equal(r[k],base[k],label+' '+k)
  for(const k of ['duration','travel','landed','riseAt'])near(r[k],base[k],1e-6,label+' '+k)
  for(const k of ['downAt','lastDown','doneAt'])near(r[k],base[k],1/r.fps+1/30,label+' '+k)
  near(r.peak,base.peak,.005,label+' sampled apex')
  const deltas={height:0,hip:0,facing:0}
  for(const [i,s] of r.samples.entries()){
    if(s.u>=r.duration||s.u>=base.duration)break
    const ref=base.samples[i]
    near(s.u,ref.u,1e-7,label+' aligned frame')
    for(const k of ['travel','air'])near(s[k],ref[k],1e-5,label+' '+k+' at '+s.u)
    for(const k in deltas)deltas[k]=Math.max(deltas[k],Math.abs(s[k]-ref[k]))
  }
  r.maxDeltaVs120=deltas
}

async function record(page,chapters){
  const one=dir+'/impact-1x.mp4',slow=dir+'/impact-05x.mp4'
  const ff=spawn('ffmpeg',['-nostdin','-n','-loglevel','error','-f','image2pipe','-vcodec','mjpeg','-framerate','60','-i','pipe:0',
    '-an','-c:v','libx264','-preset','veryfast','-crf','17','-threads','4','-pix_fmt','yuv420p','-movflags','+faststart',
    '-metadata','comment=Shunde Explorer GLB '+sources[asset],one],{stdio:['pipe','ignore','inherit'],windowsHide:true})
  const closed=once(ff,'close')
  let total=0
  report.chapters=[]
  try{
    for(const c of chapters){
      const first=total
      await page.evaluate(o=>window.beginImpact(o),c)
      for(;;){
        const block=await page.evaluate(()=>window.nextImpact(true))
        for(const data of block.frames){
          const frame=Buffer.from(data,'base64')
          if(!ff.stdin.write(frame))await once(ff.stdin,'drain')
          total++
        }
        if(!block.data)continue
        const row=block.data
        report.chapters.push({...row,start:first/60,frames:total-first})
        check(row,report.matrix.find(r=>r.role===row.role&&r.name===row.name&&r.fps===120))
        console.log('Recorded',row.role,row.name,row.impactClip,row.recoveryClip,total-first)
        break
      }
    }
  }finally{ff.stdin.end();assert.equal((await closed)[0],0,'ffmpeg recording failed')}
  const run=args=>execFileSync('ffmpeg',['-nostdin','-n','-v','error','-xerror',...args],{windowsHide:true})
  run(['-i',one,'-vf','setpts=2*PTS','-r','30','-an','-c:v','libx264','-crf','17','-preset','veryfast','-threads','4','-pix_fmt','yuv420p','-movflags','+faststart',slow])
  const quarter=dir+'/impact-025x.mp4'
  run(['-i',one,'-vf','setpts=4*PTS','-r','15','-an','-c:v','libx264','-crf','17','-preset','veryfast','-threads','4','-pix_fmt','yuv420p','-movflags','+faststart',quarter])
  for(const [file,fps] of [[one,60],[slow,30],[quarter,15]]){
    const stream=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=nb_frames,width,height,avg_frame_rate,duration',
      '-of','json',file],{windowsHide:true})).streams[0]
    assert.equal(+stream.nb_frames,total);assert.equal(stream.avg_frame_rate,fps+'/1')
    assert.equal(stream.width,960);assert.equal(stream.height,540)
    near(+stream.duration,total/fps,.002,'encoded duration')
    run(['-i',file,'-f','null','-'])
    report.videos.push({file,fps,frames:total,seconds:+stream.duration,sha256:digest(file)})
  }
  for(const c of report.chapters){
    const times=[0,c.peakAt,c.landed,c.riseAt-.14,c.lastDown,c.duration+.2]
    const frames=times.map(t=>Math.round((c.start+.4+t)*60))
    const filter=`select='${frames.map(i=>'eq(n,'+i+')').join('+')}',scale=480:270,tile=3x2`
    run(['-i',one,'-vf',filter,'-frames:v','1',`${dir}/${c.role}-${c.name}.png`])
  }
}

let browser
try{
  const {output}=await build({configFile:false,logLevel:'error',cacheDir:dir+'/vite',plugins:[probe,viteSingleFile()],
    build:{outDir:dir,write:false,emptyOutDir:false}})
  const html=compressModels(output.find(f=>f.fileName==='index.html').source)
  browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
  report.browser=browser.version()
  const page=await browser.newPage({viewport:{width:960,height:540}})
  page.on('pageerror',e=>report.errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text().slice(0,250))})
  await page.route('**/*',r=>r.request().isNavigationRequest()?r.fulfill({contentType:'text/html',body:html}):r.abort())
  await page.goto('http://impact.test/#guard',{waitUntil:'domcontentloaded',timeout:90000})
  await page.waitForFunction(()=>!!window.__impactQA?.renderer,null,{timeout:100000})
  const {log,captures}=await page.evaluate(play)
  report.campus=log;console.log(report.campus);save()
  for(const [name,jpeg] of Object.entries(captures))writeFileSync(`${dir}/campus-${name}.jpg`,Buffer.from(jpeg,'base64'))
  assert.equal(Object.keys(captures).length,6,'missing live campus phases')
  for(const r of Object.values(report.campus)){
    assert(r.peak>.2&&r.travel>0&&r.parts===11)
    assert(required.slice(0,4).includes(r.impactClip))
    assert.equal(r.recoveryClip,r.faceUp?'Get Up':'Rise Prone')
  }
  assert(report.campus.player.recovered&&report.campus.player.walk>.1&&report.campus.npc.seen>0)
  await page.evaluate(stage)
  async function run(c,base){
    await page.evaluate(o=>window.beginImpact(o),c)
    const {data}=await page.evaluate(()=>window.nextImpact())
    report.matrix.push(data);check(data,base)
    return data
  }
  for(const role of ['player','npc']){
    for(const test of directions){
      const base=await run({role,...test,fps:120})
      for(const fps of [60,30])await run({role,...test,fps},base)
      console.log(role,test.name,base.impactClip,base.recoveryClip,base.peak,base.travel,base.doneAt)
    }
    const group=report.matrix.filter(r=>r.role===role&&r.fps===120)
    assert.deepEqual(new Set(group.map(r=>r.faceUp)),new Set([true,false]),role+' recovery coverage')
    save()
  }
  await run({role:'npc',...directions[2],fps:60,swap:true},report.matrix.find(r=>r.role==='npc'&&r.name==='Left'&&r.fps===120))
  const covered=new Set(report.matrix.flatMap(r=>[r.impactClip,r.recoveryClip]))
  assert.deepEqual(covered,new Set(required),'missing clip coverage')
  report.orientationReview=report.matrix.filter(r=>!r.orientationConsistent).map(({role,name,fps,chestUp,faceUp})=>({role,name,fps,chestUp,faceUp}))
  report.groundReview=report.matrix.filter(r=>r.groundCheck.maxRestGap>20||r.groundCheck.highest.gapMm>20||
    r.groundCheck.minGap< -2||r.groundCheck.firstTouch===null).map(({role,name,fps,groundCheck})=>({role,name,fps,groundCheck}))
  report.stepReview=report.matrix.filter(r=>r.maxStep*r.fps>12).map(({role,name,fps,maxStep,maxStepAt})=>({role,name,fps,maxStep,maxStepAt}))
  save()
  if(video){
    const close=report.matrix.filter(r=>r.fps===60&&r.peak>.2&&!r.swap)
    const first=close.find(r=>r.role==='player'&&r.faceUp),second=close.find(r=>r.role==='npc'&&!r.faceUp)
    assert(first&&second,'Missing airborne supine or prone example')
    await record(page,[first,second,close.find(r=>r.role==='npc'&&r.name==='Right')].map(r=>({...directions.find(d=>d.name===r.name),role:r.role,fps:60})))
  }
  assert.deepEqual(report.errors,[]);assert.deepEqual(hashes(),sources,'Inputs changed during capture')
  assert.deepEqual(report.orientationReview,[],'Review rendered chest direction before recovery')
  assert.deepEqual(report.stepReview,[],'Head moved more than 12 m/s between consecutive poses')
  assert.deepEqual(report.groundReview,[],'Review visible ground contact (mm)')
  report.pass=true;console.log('Passed',report.matrix.length,'trials',report.videos)
}catch(e){report.failure=e.stack;throw e}
finally{save();await browser?.close()}
