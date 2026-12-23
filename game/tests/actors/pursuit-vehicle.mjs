import assert from 'node:assert/strict'
import {Scene,Vector3} from 'three'
import {prepareAvatar} from '../../src/actors/avatar/avatar-runtime.js'
import {createPursuit} from '../../src/actors/npc/pursuit.js'
import {contactImpact} from '../../src/physics/collision/life.js'
import {vehicleHull} from '../../src/physics/collision/vehicle-hull.js'
import {ground} from '../../src/world/map/layout.js'

await prepareAvatar()
const dt=1/60,range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const point=(x,z)=>new Vector3(x,ground(x,z),z)
function setup(mode='car',at=point(0,20)){
  const hull=vehicleHull(),world={capsuleIntersect:()=>false,vehicle:hull}
  const team=createPursuit(new Scene(),world),state={pos:at,mode,yaw:0,hull}
  const drive=(vx,vz,kind=mode)=>{
    const yaw=vx||vz?Math.atan2(-vx,-vz):hull.yaw
    state.pos.x+=vx*dt;state.pos.z+=vz*dt;state.pos.y=ground(state.pos.x,state.pos.z)
    hull.set(kind,state.pos,yaw,{x:vx,z:vz})
  }
  hull.set(mode,at,0,{x:0,z:0});hull.set(mode,at,0,{x:0,z:0})
  return {hull,team,state,drive}
}

// A stopped car: officers run up, go round the bodywork and stand at a door
// for a moment before the arrest.
for(const count of [1,3,5]){
  const {hull,team,state,drive}=setup()
  let first=null,caught=null
  for(let i=0;i<60*9;i++){
    drive(0,0)
    const before=team.guards.map(g=>g.root.position.clone())
    const r=team.update(i*dt,dt,state,count)
    for(const [j,g] of team.guards.entries()){
      if(!g.root.visible)continue
      const p=g.root.position
      assert(hull.gap(p.x,p.z)>.25,'Officer inside the car')
      if(before[j]&&i)assert(range(p,before[j])<.35)
      if(hull.gap(p.x,p.z)<=.62)first??=i
    }
    assert(r.grabbing>=0&&r.grabbing<=1)
    if(r.caught){caught={i,...r};break}
  }
  assert(caught,'Stationary car never stopped by '+count)
  assert((caught.i-first)*dt>=.5,'Arrest without a moment at the door')
  const p=caught.officer.root.position
  assert(hull.gap(p.x,p.z)<=.7&&range(p,state.pos)>=caught.distance-1e-6,JSON.stringify({gap:hull.gap(p.x,p.z),range:range(p,state.pos),caught:caught.distance,count}))
}

// Driving through the whole squad is not an arrest. Officers get out of the
// way or are knocked down, and nobody is towed along by the bumper.
for(const [mode,speed] of [['car',8],['car',12],['tank',7],['scooter',9]]){
  const {hull,team,state,drive}=setup(mode)
  let down=0
  for(const g of team.guards)g.root.visible=false
  team.update(0,dt,state,5)
  for(const [i,g] of team.guards.entries())g.root.position.copy(point((i-2)*.9,6-i))
  const from=state.pos.clone()
  for(let i=1;i<60*6;i++){
    from.copy(state.pos);drive(0,-speed)
    const r=team.update(i*dt,dt,state,5)
    assert(!r.caught,`${mode} caught at ${speed} m/s`)
    for(const g of team.guards){
      const hit=contactImpact(g,from,state.pos,dt,mode==='tank'?'car':mode,null,hull)
      if(hit?.other&&g.knockDown(i*dt,-hit.side,hit))down++
    }
  }
  // The squad gets up again and keeps after the player.
  let upright=0
  for(let i=0;i<60*8;i++){drive(0,0);const r=team.update(7+i*dt,dt,state,5);if(r.caught){upright=1;break}}
  assert(upright||range(team.guards[0].root.position,state.pos)<60)
  assert(team.guards.every(g=>Number.isFinite(g.root.position.x)))
  console.log(mode,speed,'m/s',{down})
}

// An officer who is too close to jump aside goes down, gets up and carries on.
{
  const {hull,team,state,drive}=setup()
  team.update(0,dt,state,1)
  const [g]=team.guards,from=state.pos.clone()
  g.root.position.copy(point(0,20-hull.l-1.1))
  let fell=-1,rose=-1,caught=false
  for(let i=1;i<60*16&&!caught;i++){
    from.copy(state.pos);drive(0,-(i<60?11:Math.max(0,11-.2*(i-60))))
    caught=team.update(i*dt,dt,state,1).caught
    const hit=contactImpact(g,from,state.pos,dt,'car',null,hull)
    if(hit?.other&&g.knockDown(i*dt,-hit.side,hit))fell=i
    if(fell>0&&rose<0&&!g.down&&i>fell)rose=i
  }
  assert(fell>0&&rose>fell+60&&caught,JSON.stringify({fell,rose,caught}))
}

// Slowing to walking pace hands the arrest back to the officers.
{
  const {team,state,drive}=setup()
  let at=null
  for(let i=0;i<60*14&&at===null;i++){
    drive(0,-(i<240?7:Math.max(0,7-.12*(i-240))))
    if(team.update(i*dt,dt,state,3).caught)at=i
  }
  assert(at>240,'No arrest after braking')
}
console.log('Vehicle pursuit passed: door time, bodywork, moving traffic, knockdowns and braking')
