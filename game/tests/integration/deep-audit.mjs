import {chromium} from 'playwright'
import {build} from 'vite'
import {viteSingleFile} from 'vite-plugin-singlefile'
import {compressModels} from '../../tools/build/offline-game.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {controller,speeds} from '../../src/physics/movement/motion.js'
import {Vector3} from 'three'
import {stepLength} from '../../src/actors/animation/avatar-gait.js'

const out='local/test-output/deep-audit'
mkdirSync(out,{recursive:true})
const spec={}
for(const [id,tune] of Object.entries(speeds)){
  const foot=id==='walk'||id==='run',mode=foot?'walk':id
  const samples=[]
  for(const hz of [30,60,120])for(const boost of [false,true]){
    const vel=new Vector3(),model=controller(vel),input={mode,x:0,z:-1,yaw:0,heading:0,boost:foot?id==='run':boost,brisk:id==='walk'&&boost}
    for(let n=0;n<(id==='run'&&!boost?hz:5*hz);n++)model.advance(input,1/hz)
    const speed=vel.length(),target=boost?tune.max:tune.cruise
    assert(Math.abs(speed-target)<.001)
    let braking=0
    for(let i=0;i<hz*10&&vel.length()>.001;i++){
      const before=vel.length();model.advance({...input,z:0,brake:true},1/hz)
      braking+=(before+vel.length())/(2*hz)
    }
    assert(vel.length()<.001)
    samples.push({hz,speed,braking:+braking.toFixed(3),cadence:foot?Math.round(60*speed/stepLength(speed)):undefined})
  }
  spec[id]=samples
}
const probe={name:'audit',enforce:'pre',transform(code,id){
  if(id.endsWith('/src/core/main.js'))return `import {survey,standable} from '../shared/utils/placement.js';import {patrolRoutes} from '../actors/npc/patrol.js';\n`+code.replace('openStop(firstStop)',`window.app={world,k,standable,survey,patrolRoutes,trees,sites,posts,security,garage,renderer,camera,state,scene,travel,hero,openStop,follow,walk,keys,fallOver,impact,students,ui,crowd,actors,changeMode,exercisePoint};openStop(firstStop)`)
}}
const {output}=await build({configFile:false,logLevel:'error',plugins:[probe,viteSingleFile()],build:{write:false}})
const html=compressModels(output.find(f=>f.fileName==='index.html').source)
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
const p=await browser.newPage({viewport:{width:1200,height:740}}),errors=[]
try{
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await p.route('**/*',r=>r.fulfill({body:html,contentType:'text/html'}))
  await p.goto('http://campus.test/#guard')
  await p.waitForFunction(()=>window.app&&document.querySelector('#load').hidden,null,{timeout:70000})
  const tick=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  const shot=async name=>{await tick();await p.screenshot({path:`${out}/${name}.jpg`,quality:91})}
  const placement=await p.evaluate(()=>{
    const {k,trees,survey,world,posts,patrolRoutes,garage,sites,exercisePoint,standable,crowd}=app
    const records=[...k.placements,...trees.map(([x,z])=>({kind:'tree',x,z,w:.28,d:.28})),
      ...k.benches.map(b=>({...b,kind:'bench',w:b.length,d:.48})),
      ...posts.map(({x,z})=>({x,z:z+.9,w:3.5,d:4.95,kind:'guardPost',grade:.04})),
      ...posts.map(({x,z})=>({x,z:z+1.83,kind:'guard',person:true})),
      ...sites.map(({x,z})=>({x,z,kind:'entrance',person:true})),
      ...[...garage.fleet.values()].map(v=>({x:v.x,z:v.z,yaw:v.yaw,w:v.width,d:v.length,kind:v.mode})),
      {...exercisePoint,kind:'exercise',person:true}]
    for(const [[a,b],[c,d]] of patrolRoutes)for(let j=0;j<=100;j++)records.push({kind:'patrol',x:a+(c-a)*j/100,z:b+(d-b)*j/100,person:true})
    for(const person of crowd.people){
      const d=person.total*.2,q=person.sections.find(s=>s.end>=d),f=(d-q.start)/q.length
      records.push({kind:'pedestrian',person:true,x:q.a[0]+f*(q.b[0]-q.a[0]),z:q.a[1]+f*(q.b[1]-q.a[1])})
    }
    return survey(records,world)
  })
  console.log('Objects',placement.counts,'flags',placement.issues.length,placement.issues.slice(0,6))
  for(const i of [0,1]){
    await p.evaluate(i=>{const {posts,travel}=app;const {x,z}=posts[i];travel({x:x-2,z:z+4,yaw:.43})},i)
    await shot('guard-'+i)
  }
  const perf=await p.evaluate(async()=>{
    const {renderer,state}=app
    const times=[]
    for(let j=0;j<65;j++)times.push(await new Promise(r=>requestAnimationFrame(r)))
    const intervals=times.slice(1).map((v,i)=>v-times[i]).sort((a,b)=>a-b)
    return {quality:state.quality,fps:+(64000/(times.at(-1)-times[0])).toFixed(1),p95ms:Math.round(intervals[60]),jsHeapMiB:Math.round(performance.memory.usedJSHeapSize/1048576),...renderer.info.memory,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles}
  })
  console.log(perf)
  const physics=await p.evaluate(()=>{
    const {travel,fallOver,walk,state,hero,keys,impact,world,standable}=app
    const results=[]
    for(const speed of [1.7,3.2,6,11.3,16])for(const side of [false,true]){
      travel({x:1.88,z:32});const a=state.pos.clone(),c=a.clone(),d=a.clone()
      const axis=side?'x':'z';c[axis]+=.83;d[axis]+=.83-speed/20
      const hit=impact(a,a,c,d,.05,false,true)
      if(!hit)throw Error('missed sweep '+speed)
      fallOver(hit);const r=state.fall.reaction
      const rig=hero.avatar.model
      // The fixed-step solver ends at the first 120 Hz tick at or after the clip duration.
      if(!(r.duration>0&&r.duration<=5))throw Error('Invalid reaction length '+r.duration)
      const expected=Math.ceil(r.duration*60)
      let frames=0
      while(state.fall&&frames<=expected){
        frames++
        walk(1/60);hero.root.updateWorldMatrix(true,true)
        let bones=0
        rig.traverseVisible(m=>{
          if(m.isBone)bones++
          if(!m.matrixWorld.elements.every(Number.isFinite))throw Error('Invalid ragdoll transform '+m.name)
        })
        if(bones<30)throw Error(`Missing visible skeleton at frame ${frames}: ${bones} bones`)
      }
      if(state.fall||frames<expected||frames>expected+1)throw Error(`Recovery at ${frames} frames, expected ${expected} for ${speed} m/s`)
      const travelDistance=state.pos.distanceTo(a),end=state.pos.clone()
      keys.add('KeyW');for(let i=0;i<25;i++)walk(1/60);keys.clear()
      results.push({speed,side,frames,duration:r.duration,travel:+travelDistance.toFixed(3),peak:+(r.peak||0).toFixed(3),recovered:!state.fall&&state.pos.distanceTo(end)>.12&&standable(world,end.x,end.z)})
    }
    travel({x:1.88,z:32});return results
  })
  console.log('Impacts',physics)
  await p.evaluate(()=>{const {state,fallOver,travel}=app;state.quiet=true;travel({x:1.88,z:32});state.paused=true;fallOver({side:1,force:14,dx:-14,dz:0})})
  for(const [name,n] of [['air',22],['land',48],['up',140]]){
    await p.evaluate(n=>{
      const {walk,renderer,scene,camera,state}=app
      for(let i=0;i<n;i++)walk(1/60)
      camera.position.copy(state.pos);camera.position.y+=1.85;camera.position.z+=4.9;camera.lookAt(state.pos.x,state.pos.y+.99,state.pos.z);renderer.render(scene,camera)
    },n)
    await shot('impact-'+name)
  }
  writeFileSync(`${out}/audit.json`,JSON.stringify({spec,placement,physics,perf,errors},null,2))
  assert.equal(physics.filter(v=>!v.recovered).length,0)
  assert(physics.at(-1).peak>.45&&physics.at(-1).travel>2)
  assert.deepEqual(placement.issues.filter(o=>['patrol','guard','guardPost','exercise'].includes(o.kind)),[])
  assert.deepEqual(errors,[])
}finally{await browser.close()}
