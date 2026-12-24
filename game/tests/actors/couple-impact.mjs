import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {Scene,Vector3} from 'three'
import {prepareAvatar} from '../../src/actors/avatar/avatar-runtime.js'
import {campusSocial} from '../../src/actors/npc/campus-social.js'
import {vehicleHull,personRadius,bodies} from '../../src/physics/collision/vehicle-hull.js'
import {ground} from '../../src/world/map/layout.js'

await prepareAvatar()
const folder='local/test-output/party-c',rows=[]
mkdirSync(folder,{recursive:true})
const v=(...args)=>new Vector3(...args)
const palm=p=>p.palm.localToWorld(v(0,.079,0))

function setup(fps,roll=0){
  const dt=1/fps,hull=vehicleHull(),world={vehicle:hull,capsuleIntersect:()=>false}
  const contacts=[],launched=[],state={hour:12,pos:v(91,0,-346),racing:true,
    onContact:(hit,p)=>contacts.push(p),onStudentHit:p=>launched.push(p)}
  const social=campusSocial(new Scene(),world),pair=social.walking
  const random=Math.random
  try{Math.random=()=>roll;social.update(0,dt,state)}finally{Math.random=random}
  assert(pair.group.visible)
  const [a,b]=pair.people
  const right=b.root.position.clone().sub(a.root.position).normalize()
  const forward=v(-right.z,0,right.x)
  const eye=state.pos.clone()
  let time=0
  function step(){pair.update(time+=dt,dt,eye,state.pos,state)}
  function approach(index,speed,mode='walk',running=false,offset=0){
    const vehicle=mode!=='walk',reach=vehicle?bodies[mode].length/2+personRadius:.527
    const point=pair.people[index].root.position.clone().addScaledVector(right,offset)
    const from=point.clone().addScaledVector(forward,-reach-speed*dt*.5)
    const to=from.clone().addScaledVector(forward,speed*dt)
    if(vehicle)hull.set(mode,to,Math.atan2(forward.x,-forward.z),forward.clone().multiplyScalar(speed))
    else hull.clear()
    const touch=()=>social.bump(time,from,to,dt,mode,running,hull)
    return {touch,from,to}
  }
  return {dt,step,hull,pair,approach,social,state,contacts,launched,world}
}

// Place the blocker in the path of a moving pair, including the tight U-turn.
const routes=[]
for(const fps of [30,60,120])for(const scenario of ['straight','close','wall','hairpin','second','after contact']){
  const {pair,step,state,world}=setup(fps),[a,b]=pair.people
  const center=()=>a.root.position.clone().lerp(b.root.position,.5)
  state.pos.set(0,0,0)
  const warmup=scenario==='hairpin'?27.3:1
  for(let i=0;i<fps*warmup;i++)step()
  const start=center(),right=b.root.position.clone().sub(a.root.position).normalize(),forward=v(right.z,0,-right.x)
  const lane=p=>(p.x-start.x)*right.x+(p.z-start.z)*right.z
  if(scenario==='wall')world.capsuleIntersect=cap=>lane(cap.start)>.56
  state.pos.copy(start).addScaledVector(forward,scenario==='close'?.6:1.25)
  if(scenario==='after contact'){
    const from=start.clone().addScaledVector(forward,.425)
    assert.equal(typeof pair.bump(warmup,from,from.clone().addScaledVector(forward,-2/fps),1/fps,'walk',false),'string')
    state.pos.copy(start).addScaledVector(forward,.68).addScaledVector(right,.56)
  }
  let minGap=Infinity,minWidth=Infinity,maxStep=0,maxLane=0,minLane=0,last=center()
  for(let i=1;i<=fps*7.8;i++){
    if(scenario==='second'&&i===fps*2)state.pos.copy(center()).addScaledVector(forward,1)
    step()
    const c=center(),width=a.root.position.distanceTo(b.root.position)
    const gap=Math.min(...pair.people.map(p=>p.root.position.distanceTo(state.pos)))
    minGap=Math.min(gap,minGap);minWidth=Math.min(width,minWidth);maxStep=Math.max(maxStep,c.distanceTo(last));last=c
    maxLane=Math.max(maxLane,lane(c));minLane=Math.min(minLane,lane(c))
    if(i===Math.round(fps*.25))assert(c.distanceTo(start)<.11,'no short pause')
    if(scenario==='wall')assert(pair.people.every(p=>lane(p.root.position)<=.56),'walked into wall')
    assert(pair.people.every(p=>!p.down&&!p.flight),'detour impact')
  }
  const progress=center().distanceTo(start),grip=palm(a).distanceTo(palm(b))
  const row={scenario,fps,minGap,minWidth,maxStep,progress,grip,minLane,maxLane}
  assert(minGap>.59&&minWidth>.6&&maxStep*fps<3.7,JSON.stringify(row))
  assert(progress>2&&grip<.046&&pair.phase==='walk',JSON.stringify(row))
  if(scenario==='wall')assert(minLane< -1&&maxLane<.1)
  if(scenario==='straight')assert(minLane>-.1&&maxLane>1)
  routes.push(row)
}
writeFileSync(folder+'/couple-routes.json',JSON.stringify(routes,null,2))
console.log(routes.length,'stationary blockers, constrained lanes, second blockers and hairpins passed')

for(const [speed,running] of [[2,false],[2.39,false],[5.4,false],[3.3,true]]){
  const {pair,step,approach}=setup(60)
  const {touch}=approach(0,speed,'walk',running)
  assert.equal(typeof touch(),'string')
  step();assert.equal(pair.phase,'apart')
  assert(pair.people.every(p=>!p.down&&!p.flight&&!p.p.down))
  for(let i=0;i<190;i++)step()
  assert.equal(pair.phase,'walk')
}

for(const fps of [30,60,120])for(const [mode,speed,index] of [['walk',5.4,0],['scooter',8,1],['car',12,0],['car',14,1]]){
  const test=setup(fps,fps===30?.84:fps===120?.97:0)
  const {pair,step,hull,approach,contacts,launched}=test
  const struck=pair.people[index],partner=pair.people[1-index],stop=partner.root.position.clone()
  const offset=mode==='walk'?0:(index?1:-1)*bodies[mode].width*.42
  const {touch}=approach(index,speed,mode,true,offset)
  touch();const flight=struck.flight
  assert(struck.down&&flight?.fallen&&flight.parts.length===11,`${mode} ${fps} missing articulated flight`)
  assert(!partner.down&&!partner.flight&&pair.recovering,'untouched partner fell')
  assert(!struck.palm.userData.clasp&&!partner.palm.userData.clasp,'hands not released')
  touch();assert.equal(struck.flight,flight)
  if(mode!=='walk')assert.deepEqual(contacts,[struck])
  hull.clear()
  let frames=0,peak=0,travel=0,air=0,maxStep=0,last=struck.root.position.clone()
  while(pair.recovering){
    assert(++frames<fps*18,`recovery stuck ${mode} ${fps}`)
    step()
    const pos=struck.root.position
    peak=Math.max(peak,flight.peak);travel=Math.max(travel,flight.travel)
    maxStep=Math.max(maxStep,last.distanceTo(pos));last.copy(pos)
    assert(pos.y>=ground(pos.x,pos.z)-1e-6,'root below ground')
    assert(struck.pelvis.position.toArray().every(Number.isFinite),'invalid rig')
    if(struck.down){assert.equal(struck.p.flight,flight);air+=Number(flight.air>.03)}
    assert(!partner.down&&partner.root.position.distanceTo(stop)<1e-7,'waiting partner followed flight')
    assert.equal(partner.palm.userData.clasp,0)
  }
  assert(!struck.down&&!struck.flight&&travel>.2&&maxStep*fps<21,'return jump')
  assert(mode==='walk'?peak===0&&launched.length===0:peak>.1&&air>0&&launched.length===1,'wrong impulse or repeated launch')
  for(let i=0;i<fps*.6;i++)step()
  assert.equal(pair.phase,'walk')
  assert(palm(struck).distanceTo(palm(partner))<.046&&struck.palm.userData.clasp===1,'failed to rejoin')
  rows.push({fps,mode,speed,index,stage:flight.stage,peak,travel,maxStep,seconds:frames/fps})
}

{
  const {approach,pair,step,hull}=setup(60)
  approach(0,1.9,'car').touch();step();assert(!pair.people.some(p=>p.down),'parking speed')
  hull.clear()
}
{
  const {approach,pair,step,hull,state,social}=setup(60)
  approach(0,11,'car',false,.33).touch()
  assert(pair.people.every(p=>p.down&&p.flight),'both inside a real bumper sweep')
  hull.clear();step()
  state.inside={};social.update(.1,1/60,state)
  assert(!pair.recovering&&pair.people.every(p=>!p.flight&&!p.down&&!p.p.flight),'scene transition kept physics alive')
}
for(const [i,row] of rows.entries())if(i>=4){
  assert(Math.abs(row.peak-rows[i%4].peak)<1e-6)
  assert(Math.abs(row.travel-rows[i%4].travel)<.02)
}
writeFileSync(folder+'/couple-impact.json',JSON.stringify(rows,null,2))
console.table(rows)
