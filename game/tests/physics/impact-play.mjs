// Deterministic inputs in the real campus frame loop. The public game has no probe.
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const out=process.env.IMPACT_OUT||'local/test-output/impact-qa'
mkdirSync(out,{recursive:true})
const server=await createServer({configFile:false,cacheDir:'local/test-output/impact-qa/vite',logLevel:'error',
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null,forwardConsole:false},optimizeDeps:{entries:['src/core/main.js']},
  plugins:[{name:'campus-hit-test',enforce:'pre',transform(code,id){
    if(!id.endsWith('/src/core/main.js'))return
    return code.replace('renderer.setAnimationLoop(frame)',`window.gameplay={students,state,keys,travel,hero,world,renderer,scene,camera,riders,
      step(){frame(prev+1000/60)},get time(){return t}}`)
  }}]})
let browser
try{
  await server.listen();browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
  const errors=[],page=await browser.newPage({viewport:{width:1120,height:650}})
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,140))})
  await page.goto(server.resolvedUrls.local[0]+'#guard');await page.waitForFunction(()=>window.gameplay,null,{timeout:90000})
  const data=await page.evaluate(()=>{
    const {travel,state,step,students,keys,renderer,camera,scene}=gameplay
    travel({x:27,z:-50,yaw:0});Object.assign(state,{hour:8,weather:0,timeScale:0,syncClock:false,trafficDensity:0,mode:'scooter',quality:2})
    const render=renderer.render.bind(renderer);renderer.render=()=>{}
    for(let n=0;n<38;n++)step()
    const subject=students.people.find(p=>p.root.visible&&!p.seat&&!p.leaving)
    if(!subject)throw Error('No visible pedestrian')
    const start=subject.root.position.set(27,0,-65).clone()
    subject.previous.copy(start);subject.speed=0;subject.wait=gameplay.time+25;subject.alpha=1;subject.alert=0 // does not see the scooter coming
    const captures={},log={id:subject.id,peak:0,seen:0,approachSpeed:0,closest:Infinity,stages:[],recovered:false}
    keys.add('KeyW');keys.add('ShiftLeft')
    const capture=name=>{
      camera.position.copy(subject.root.position);camera.position.x+=5;camera.position.y=2.01;camera.position.z+=2.6
      camera.lookAt(subject.root.position.x,1.3,subject.root.position.z+.8)
      render(scene,camera);captures[name]=renderer.domElement.toDataURL('image/jpeg',.94).split(',')[1]
    }
    let reaction,peakShot=false
    for(let n=0;n<600;n++){
      step()
      const distance=state.pos.distanceTo(start)
      log.closest=Math.min(log.closest,distance)
      if(!reaction)log.approachSpeed=Math.max(log.approachSpeed,state.speed)
      if(subject.down&&subject.flight){
        const f=subject.flight
        if(!reaction){
          reaction=f;log.stages.push(f.stage);log.impactSpeed=f.impactSpeed;log.parts=f.parts.length
          keys.clear();capture('contact')
        }
        if(f!==reaction)throw Error('Repeated impact')
        const skin=students.group.children.find(m=>m.visible&&m.userData.actorId===subject.id)
        if(!skin)throw Error('Lost visible rig during collision')
        log.seen++;log.peak=Math.max(log.peak,f.air)
        if(f.air>.2&&!peakShot&&f.air<log.peak){capture('air');peakShot=true}
        if(f.grounded&&peakShot&&!captures.landing)capture('landing')
      }else if(reaction){log.recovered=true;log.distance=reaction.travel;capture('recovered');break}
    }
    // Use the live traffic controller, including its braking and bend limits.
    // Step into the lane only after a scooter reaches cruising speed.
    const vehicle=gameplay.riders.people.find(p=>p.mode==='scooter')
    travel({x:vehicle.root.position.x+7,z:vehicle.root.position.z,yaw:0})
    state.trafficDensity=1
    let incoming
    for(let i=0;i<1200;i++){
      step()
      if(vehicle.root.visible&&vehicle.speed>6.95&&!state.fall){
        const point=vehicle.root.position,unit=point.clone().sub(vehicle.previous).normalize()
        state.pos.copy(point).addScaledVector(unit,.81)
        step()
        if(state.fall){incoming=state.fall.reaction;break}
      }
    }
    if(!incoming)throw Error('Traffic failed to hit the player, speed '+vehicle.speed)
    for(let i=0;i<380&&state.fall;i++){
      step()
      if(incoming.air>.18&&!captures.player){
        camera.position.copy(state.pos);camera.position.x+=4;camera.position.y+=1.8;camera.position.z+=3
        camera.lookAt(state.pos.x,state.pos.y+1,state.pos.z);render(scene,camera)
        captures.player=renderer.domElement.toDataURL('image/jpeg',.94).split(',')[1]
      }
    }
    const after=state.pos.clone(),travelled=incoming.travel
    keys.add('KeyW');for(let i=0;i<30;i++)step();keys.clear()
    log.player={stage:incoming.stage,peak:incoming.peak,travel:travelled,recovered:!state.fall,walk:after.distanceTo(state.pos)}
    return {log,captures}
  })
  console.log(data.log);assert.deepEqual(errors,[])
  assert(data.log.impactSpeed>=6.5&&data.log.peak>.2&&data.log.recovered&&data.log.parts===11)
  assert(data.log.player.peak>.2&&data.log.player.recovered&&data.log.player.walk>.1)
  assert.equal(Object.keys(data.captures).length,5)
  for(const [name,data64] of Object.entries(data.captures))writeFileSync(`${out}/campus-${name}.jpg`,Buffer.from(data64,'base64'))
  writeFileSync(`${out}/campus.json`,JSON.stringify(data.log,null,2))
}finally{await browser?.close();await server.close()}
