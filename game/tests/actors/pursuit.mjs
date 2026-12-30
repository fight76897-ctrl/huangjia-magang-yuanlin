import assert from 'node:assert/strict'
import {Group,Scene,Vector3} from 'three'
import {Capsule} from 'three/addons/math/Capsule.js'
import {prepareAvatar} from '../../src/actors/avatar/avatar-runtime.js'
import {createPursuit} from '../../src/actors/npc/pursuit.js'
import {crowds} from '../../src/actors/npc/crowds.js'
import {traffic} from '../../src/vehicles/traffic/traffic.js'
import {campusLife,contactImpact} from '../../src/physics/collision/life.js'
import {npcFlight} from '../../src/physics/impact/npc-flight.js'
import {enableImpact} from '../../src/physics/impact/resident-impact.js'
import {gaitSpeeds} from '../../src/physics/movement/motion.js'
import {kit} from '../../src/shared/utils/draw.js'
import {ground} from '../../src/world/map/layout.js'

const point=(x,z=20)=>new Vector3(x,ground(x,z),z)
const dt=1/60,world={capsuleIntersect:()=>false},scene=new Scene()
const state={pos:point(0),mode:'car',quality:2,trafficDensity:1,crowdDensity:1,hour:10,night:0,weather:0}
const events=[]
state.onStudentHit=(actor,strike)=>{
  assert(actor.root.position.y>ground(actor.root.position.x,actor.root.position.z))
  events.push({actor,strike})
}

// Mimic main's contact pass. The player's fall can receive the same strike.
function strike(actor,speed,incoming=0,mode='car',callback=state.onStudentHit){
  const radius=mode==='car'?1.46:mode==='walk'&&!actor.riding?.527:.79
  actor.root.visible=true
  actor.previous.copy(point(radius+(speed+incoming)*dt/2))
  actor.root.position.copy(actor.previous);actor.root.position.x-=incoming*dt
  const from=point(0),to=point(speed*dt)
  const hit=contactImpact(actor,from,to,dt,mode,callback)
  assert(hit?.other)
  assert.equal(contactImpact(actor,from,to,dt,mode,callback),null)
  return hit
}
function resident(id){
  const p={id,root:new Group()}
  scene.add(p.root);enableImpact(p,world)
  return p
}
const cases=[
  ['car',.6,0,false],['car',2,0,false],['car',6.499,0,false],['walk',9,0,false],
  ['car',6.5,0,true],['bike',8,0,true],['board',10,0,true],['scooter',14,0,true],
  ['car',0,8,false],['car',1,7,false],['car',8,2,true],['car',8,-3,false]
]
for(const [mode,speed,incoming,report] of cases){
  const p=resident('lin-zhixia'),before=events.length
  if(incoming){p.riding=true;p.mode='scooter'}
  const hit=strike(p,speed,incoming,mode)
  assert(p.knockDown(1,-hit.side,hit))
  npcFlight(new Group(),world,{...hit,mode:'scooter'}).update(dt)
  p.flight.update(1/240)
  assert.equal(events.length,before,'Reported before actual lift-off')
  while(!p.flight.update(dt));
  assert.equal(events.length,before+Number(report),[mode,speed,incoming].join('/'))
  if(report){
    const event=events.at(-1)
    assert.equal(event.actor,p);assert.equal(event.strike.mode,mode)
    assert.equal(event.strike.stage,p.flight.stage);assert.equal(event.strike.impactSpeed,speed+incoming)
  }
}
for(const id of ['prof-chen','wang','lin-clerk','NightPatrol0','dragon','race','student']){
  const p=resident(id),before=events.length,hit=strike(p,11)
  assert(p.knockDown(1,-hit.side,hit));p.flight.update(dt)
  assert.equal(events.length-before,Number(['dragon','race','student'].includes(id)),id)
}
const blocked=resident('lu-jingming'),before=events.length
blocked.protectedUntil=2
assert(!blocked.knockDown(1,1,strike(blocked,14)))
assert.equal(events.length,before)
assert(!strike(resident('lin-zhixia'),14,0,'car',null).onLaunch)

await prepareAvatar()
const pool=crowds(scene,world),riders=traffic(scene,world)
pool.update(0,dt,state)
for(const p of [pool.people.find(p=>p.root.visible&&!p.seat),riders.people[0]]){
  const count=events.length,hit=strike(p,12)
  assert(p.knockDown(1,-hit.side,hit));p.flight.update(dt);p.flight.update(dt)
  assert.equal(events.length,count+1);assert.equal(events.at(-1).actor,p)
}
const routes=campusLife(scene,world)
for(const i of [0,1,23]){
  const p=routes.people[i],count=events.length,time=3+i
  const [x,z]=p.sections[0].a
  state.pos.copy(point(x,z));routes.update(time,state,null,dt)
  state.pos.copy(p.root.position);routes.update(time+dt,state,null,dt)
  assert(p.root.visible)
  const from=p.root.position.clone();from.x-=1.56
  state.pos.copy(from);state.pos.x+=.22
  const hit=routes.update(time+2*dt,state,from,dt)
  assert(hit&&p.down);assert.equal(events.length,count)
  routes.update(time+3*dt,state,null,dt)
  assert.equal(events.length,count+Number(p.visitor==null))
  if(p.visitor==null)assert.equal(events.at(-1).actor,p)
}

const campus=new Scene(),k=kit(campus)
k.wall(0,25,4,.12,3);k.wall(-6,12,1,1);k.wall(6,38,1,1)
const walls=k.finish(),chase=createPursuit(campus,walls),root=chase.root
assert.equal(chase.guards.length,1)
assert.equal(chase.guards[0].root,root)
assert(!chase.guards[0].model,'Rig allocated before dispatch')
const capsule=new Capsule(new Vector3(),new Vector3(),.32)
const at=name=>root.getObjectByName(name)
for(const fps of [30,60,120]){
  chase.reset();assert(!root.visible)
  state.pos.copy(point(0));state.mode='walk'
  let caught=false,arm,swung=false
  for(let i=0;i<fps*4;i++){
    const prev=root.position.clone(),r=chase.update(i/fps,1/fps,state)
    assert(root.visible&&Number.isFinite(r.distance))
    if(i)assert(prev.distanceTo(root.position)<=gaitSpeeds.sprint/fps+1e-6)
    assert(Math.abs(root.position.distanceTo(state.pos)-r.distance)<1e-6)
    if(r.distance<7&&r.distance>3){
      for(const name of ['Layer2M','CasualM','BadgeM','CapM','SecurityBandR','SecurityBandL'])assert(at(name)?.visible,name)
      assert.equal(at('Layer2M').skeleton,at('FaceM').skeleton)
      arm??=at('LArm').quaternion.clone()
      swung||=arm.angleTo(at('LArm').quaternion)>.35
    }
    if(r.caught){caught=true;assert(r.distance<=1.05);assert.equal(r.officer,chase.guards[0]);break}
    assert.equal(r.officer,null)
  }
  assert(caught&&swung)
}
for(const [start,target] of [[30,20],[25.42,24.58]]){
  chase.reset();state.mode='car';state.pos.copy(point(0,target))
  chase.update(0,dt,state);root.position.copy(point(0,start))
  let around=false,caught=false
  for(let i=1;i<300;i++){
    const previous=root.position.clone(),r=chase.update(i*dt,dt,state)
    const p=root.position
    assert(previous.distanceTo(p)<.13)
    capsule.start.copy(p);capsule.start.y+=.355;capsule.end.copy(p);capsule.end.y+=1.42
    assert(!walls.capsuleIntersect(capsule))
    if(Math.abs(p.x)>2.3)around=true
    if(r.caught){assert(around&&r.distance<=1.8);caught=true;break}
  }
  assert(caught,'Could not reach player around wall')
}
state.pos.copy(root.position);state.pos.y+=3
const above=chase.update(10,dt,state)
assert(!above.caught);assert.equal(above.officer,null)
assert(!chase.update(11,dt,{...state,inside:{}}).caught&&!root.visible)
assert.equal(campus.children.filter(o=>o===root).length,1)
assert.equal(root.getObjectsByProperty('name','SecurityBandL').length,1)
const longWall=createPursuit(new Scene(),{
  capsuleIntersect:({start:{x,z},radius})=>Math.abs(x)<11+radius&&Math.abs(z-25)<.08+radius
})
state.pos.copy(point(0,32));longWall.update(0,dt,state)
longWall.root.position.copy(point(0,30));state.pos.copy(point(0,20))
let sidestep=0,arrived=false
for(let i=1;i<540;i++){
  const r=longWall.update(i*dt,dt,state),p=longWall.root.position
  sidestep=Math.max(sidestep,Math.abs(p.x))
  assert(Math.abs(p.x)>=11.32||Math.abs(p.z-25)>=.4)
  if(r.caught){arrived=true;break}
}
assert(arrived&&sidestep>11.32,'No recovery when a wall spans the local search window')

const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
function teamStep(team,t,delta,player,count,expected=count){
  const before=team.guards.map(g=>g.root.visible?g.root.position.clone():null)
  const result=team.update(t,delta,player,count)
  const active=team.guards.filter(g=>g.root.visible)
  assert.equal(active.length,expected)
  let nearest=Infinity
  for(const [index,g] of team.guards.entries()){
    if(!g.root.visible)continue
    const p=g.root.position
    nearest=Math.min(nearest,range(p,player.pos))
    assert.equal(p.y,ground(p.x,p.z))
    assert(Number.isFinite(g.phase)&&g.speed>=0&&g.speed<=gaitSpeeds.sprint+1e-6)
    if(before[index])assert(range(p,before[index])<=gaitSpeeds.sprint*delta+1e-6,'Officer jumped')
    for(const other of active)if(g!==other)assert(range(p,other.root.position)>=.86,'Officers overlapped')
  }
  assert.equal(result.distance,nearest)
  assert.equal(result.caught,result.officer!==null)
  if(result.caught)assert(active.includes(result.officer),'Lost arresting officer before handoff')
  return result
}

const field=new Scene(),team=createPursuit(field,world),guards=team.guards
const walker={pos:point(0),mode:'walk',yaw:0}
for(let count=1;count<=5;count++){
  const result=teamStep(team,count*dt,dt,walker,count)
  assert(!result.caught&&result.distance>10)
  assert.equal(team.guards,guards);assert.equal(guards.length,count)
  assert.equal(field.children.filter(o=>o.name.startsWith('NightPatrolPursuit')).length,count)
  assert.equal(field.children.length,count*3) // guard root + torch lamp + ground light pool
  for(const g of guards){
    assert(g.model&&g.phase!==undefined&&g.speed>0&&typeof g.pose==='function')
    for(const other of guards)if(g!==other){
      const a=g.root.position.clone().sub(walker.pos),b=other.root.position.clone().sub(walker.pos)
      assert(a.angleTo(b)>.9,'Reinforcement arrived from the same direction')
    }
  }
}
const models=guards.map(g=>g.model),members=guards.slice()
assert.equal(new Set(models).size,5)
assert.equal(new Set(guards.map(g=>g.root.name)).size,5)
let capture
for(let i=6;i<210;i++){
  walker.pos.z-=gaitSpeeds.walk*dt
  const result=teamStep(team,i*dt,dt,walker,5)
  if(result.caught){capture=result;break}
}
assert(capture&&capture.distance<=1.05)
assert.notEqual(capture.officer,guards[0],'Forward officers did not intercept the walker')
assert.equal(range(capture.officer.root.position,walker.pos),capture.distance)
const paused=guards.map(g=>g.root.position.clone())
for(const g of guards){g.speed=0;g.pose(45,'guard',g.range)}
assert(guards.every((g,i)=>g.root.visible&&g.root.position.equals(paused[i])))
teamStep(team,46,dt,walker,2)
assert(guards.slice(2).every(g=>!g.root.visible&&g.speed===0))
teamStep(team,47,dt,walker,10,5)
teamStep(team,48,dt,walker,0,1)
team.reset()
assert(guards.every(g=>!g.root.visible&&g.speed===0&&g.phase===0))
teamStep(team,49,dt,walker,5)
assert.equal(field.children.filter(o=>o.name.startsWith('NightPatrolPursuit')).length,5)
assert.equal(field.children.length,15) // 5 guards * (root + torch lamp + ground light pool)
for(const [i,g] of guards.entries()){
  assert.equal(g,members[i]);assert.equal(g.model,models[i])
  for(const side of ['L','R'])assert.equal(g.root.getObjectsByProperty('name','SecurityBand'+side).length,1)
}
for(const flag of ['inside','swim','boat','aerial','deck','lookout']){
  assert.deepEqual(team.update(50,dt,{...walker,[flag]:true},5),{caught:false,distance:Infinity,officer:null})
  assert(guards.every(g=>!g.root.visible))
  teamStep(team,51,dt,walker,5)
}

// Sample live positions, not last frame's range or the first officer alone.
team.reset();assert.equal(team.distanceTo(walker.pos),Infinity)
const door=point(0),room={inside:{room:'303'},mode:'walk',hour:23,pos:point(400,-500)}
team.update(52,0,{...walker,pos:door},2)
guards[0].root.position.copy(point(-16));guards[1].root.position.copy(point(9,32))
guards[2].root.position.copy(door) // inactive reserve
assert.equal(team.distanceTo(door),15)
for(let i=0;i<80;i++){
  if(i===30){room.inside={room:'hall'};room.pos.set(-500,0,400)}
  assert.deepEqual(team.update(52+i*.1,.1,room,2,door),{caught:false,distance:Infinity,officer:null})
  assert(guards.slice(0,2).every(g=>g.root.visible&&!g.light.lamp.visible))
}
assert(team.distanceTo(door)<=1.05,'No officer waited at the original door')
assert(team.update(60,dt,{...walker,pos:door},2).caught,'Pursuit did not resume at the door')

// Only four safe placements fit in a one-way passage. A large jump in the
// animation clock must not consume the fifth officer's dispatch cooldown.
let open=false
const passage=createPursuit(new Scene(),{
  capsuleIntersect:({start:{x,z}})=>!open&&(Math.abs(x)>.1||z<20)
})
walker.pos.copy(point(0))
teamStep(passage,0,dt,walker,5,4)
assert(!passage.guards[4].model)
open=true
teamStep(passage,100,dt,walker,5,4)
for(let i=1;i<=5;i++)teamStep(passage,100+i*.1,.1,walker,5,i===5?5:4)
assert(passage.guards[4].model)

// A fence separates the closest officer from the car. Of the two on the
// correct side, only the nearest one should lead the subsequent scene.
chase.reset();state.mode='car';state.pos.copy(point(0,24.58))
teamStep(chase,0,dt,state,3)
for(const [i,[x,z]] of [[0,25.42],[1.65,24.58],[-1.24,24.58]].entries())chase.guards[i].root.position.copy(point(x,z))
const arrest=teamStep(chase,dt,dt,state,3)
assert.equal(arrest.officer,chase.guards[2]);assert(arrest.distance<.9&&arrest.distance<arrest.officer.range)
assert.equal(teamStep(chase,2*dt,dt,state,1).officer,null,'Caught through fence or with inactive officer')

// Push all five through the two ends of the same wall. A raised player keeps
// the chase live while the rear officers navigate the bottleneck.
chase.reset();state.mode='walk';state.pos.copy(point(0));state.pos.y+=2
teamStep(chase,0,dt,state,5)
for(const [i,g] of chase.guards.entries())g.root.position.copy(point(i-2,30))
const aroundWall=new Set()
for(let i=1;i<=270&&aroundWall.size<5;i++){
  const result=teamStep(chase,i/30,1/30,state,5)
  assert(!result.caught)
  for(const g of chase.guards){
    const p=g.root.position
    capsule.start.copy(p);capsule.start.y+=.355;capsule.end.copy(p);capsule.end.y+=1.42
    assert(!walls.capsuleIntersect(capsule),'Officer entered wall')
    if(p.z<24.5)aroundWall.add(g)
  }
}
assert.equal(aroundWall.size,5,'A teammate blocked the wall detour')
state.pos.y=ground(state.pos.x,state.pos.z)
for(let i=1;i<=120;i++)if(teamStep(chase,9+i/30,1/30,state,5).caught)break
assert(teamStep(chase,14,dt,state,5).caught,'Squad did not finish the detour')
console.log('Pursuit passed: launches, student filters, riders, crowds, uniform, 1-5 guards, spacing, reuse, wall detours and capture handoff')
