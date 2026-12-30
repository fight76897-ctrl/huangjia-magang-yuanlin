import {MathUtils,Vector3} from 'three'
import {Capsule} from 'three/addons/math/Capsule.js'
import {aStar} from 'ngraph.path'
import {ground,canStep} from '../../world/map/layout.js'
import {gaitSpeeds} from '../../physics/movement/motion.js'
import {gaitPhase} from '../animation/avatar-gait.js'
import {part} from '../avatar/avatar-mesh.js'
import {ambientPerson} from './named-actors.js'
import {vehicleThreat,dash,alertness} from './evade.js'
import {torch} from './torch.js'
import {haltSignal} from '../animation/detention.js'
import {enableImpact,advanceImpact,clearImpact} from '../../physics/impact/resident-impact.js'

const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const yaw=(a,b)=>Math.atan2(a.x-b.x,a.z-b.z)

function uniform(skin){
  for(const side of ['L','R']){
    const band=part(skin.getObjectByName(side+'Arm'),'security-armband',({line})=>{
      line(0xd4e957,[0,.129,0],[0,.216,0],.066,.071,16)
      line(0xf4f8e8,[0,.157,0],[0,.183,0],.069,.071,16)
    })
    band.name='SecurityBand'+side
  }
}

// Build only the cells visited by A*. Each edge uses the same capsule sweep as
// actual movement, including diagonals around the end of a thin wall.
function detour(from,to,clear,size){
  const nodes=new Map(),limit=12
  function cell(i,j){
    const id=i*100+j
    if(!nodes.has(id))nodes.set(id,{id,i,j,x:from.x+i*size,z:from.z+j*size})
    return nodes.get(id)
  }
  const start=cell(0,0),scale=Math.min(1,(limit-1)*size/gap(from,to))
  const end={id:'goal',x:from.x+(to.x-from.x)*scale,z:from.z+(to.z-from.z)*scale}
  nodes.set(end.id,end)
  const search=aStar({
    getNode:id=>nodes.get(id),
    forEachLinkedNode(id,visit){
      const a=nodes.get(id)
      if(gap(a,end)<size*2&&clear(a,end)){visit(end);return}
      for(let i=a.i-1;i<=a.i+1;i++)for(let j=a.j-1;j<=a.j+1;j++){
        if(Math.abs(i)>limit||Math.abs(j)>limit||i===a.i&&j===a.j)continue
        const b=cell(i,j)
        if(!b.closed&&clear(a,b))visit(b)
      }
      a.closed=true
    }
  },{distance:gap,heuristic:gap})
  return search.find(start.id,end.id).reverse().slice(1)
}

// Approach from behind, the two forward corners, then the flanks. All officers
// sample the same twelve rays so they can also queue along a narrow walkway.
const sectors=[0,5,-5,2,-2],spacing=.88

// Nobody pulls a driver out of a moving car. An officer has to stand at the
// door, or run level with a bicycle, for this long before the arrest counts.
const doorTime=.55,sideTime=.4,crawl=2.2,arm=.62

// Keep the original root available at boot. The other residents and their rigs
// are allocated on demand and stay out of the population and contact queues.
export function createPursuit(scene,world){
  const probe=new Capsule(new Vector3(),new Vector3(),.32)
  const next=new Vector3(),previous=new Vector3()
  const guards=[],team={},local={x:0,z:0}
  let searched=false
  function recruit(){
    const index=guards.length
    const guard=ambientPerson(scene,'NightPatrolPursuit'+(index||''),index,0x214d73,true)
    guard.profile.appearance.lower=1
    guard.floor=ground;enableImpact(guard,world)
    guard.light=torch(scene,'PursuitTorch'+index);guard.light.hide()
    Object.assign(guard,{pursuer:true,run:{x:0,z:0},alarm:0,alert:alertness(index*23+7,.55)})
    guard.nav={sector:sectors[index],goal:new Vector3(),aim:new Vector3(),path:[],equipped:false,hold:0,signal:0,look:0,sight:false}
    hide(guard)
    guards.push(guard)
    team.onRecruit?.(guard)
  }
  function hide(guard){
    if(guard.nav.blast){guard.root.scale.copy(guard.nav.blast);guard.nav.blast=null}
    if(guard.flight)clearImpact(guard)
    guard.light?.hide();guard.root.visible=false;guard.speed=guard.phase=guard.alarm=guard.run.x=guard.run.z=0
    guard.nav.path.length=0;guard.nav.cellSize=.8;guard.nav.retry=guard.nav.hold=guard.nav.signal=guard.nav.look=0
  }
  function reset(){for(const guard of guards)hide(guard)}
  function distanceTo(pos){
    let distance=Infinity
    for(const guard of guards)if(guard.root.visible&&!guard.nav.blast)distance=Math.min(distance,gap(guard.root.position,pos))
    return distance
  }
  // Round-only knockback. A vehicle impact in free roam still uses the normal get-up sequence.
  function blast(guard,flight){
    if(!flight||!guards.includes(guard)||!guard.root.visible||guard.down)return
    const {nav,root}=guard
    nav.blast=root.scale.clone();nav.hold=nav.signal=nav.path.length=0
    guard.flight=flight;guard.down=true;guard.speed=0;guard.light.hide()
    guard.previous.copy(root.position)
  }
  function blownAway(guard,t,dt,focus){
    const {root,nav,flight}=guard
    guard.previous.copy(root.position)
    const done=flight.update(dt),rest=flight.landed==null?0:flight.elapsed-flight.landed
    if(done||rest>=.66){
      hide(guard);nav.retry=5
      return
    }
    root.scale.copy(nav.blast).multiplyScalar(1-MathUtils.smoothstep(rest,.12,.66))
    if(!flight.grounded)root.rotation.y+=dt*(nav.sector<0?-3.5:3.5)
    guard.pose(t,'guard',gap(root.position,focus))
  }
  recruit()
  function clear(a,b){
    let x=a.x,z=a.z,y=ground(x,z)
    const n=Math.max(1,Math.ceil(gap(a,b)/.2))
    for(let i=1;i<=n;i++){
      const u=a.x+(b.x-a.x)*i/n,v=a.z+(b.z-a.z)*i/n,h=ground(u,v)
      if(Math.abs(h-y)>.25||!canStep(x,z,u,v))return false
      probe.start.set(u,h+.355,v);probe.end.set(u,h+1.42,v)
      if(world?.capsuleIntersect(probe))return false
      x=u;z=v;y=h
    }
    return true
  }
  function neighbour(guard,point){
    for(const other of guards){
      if(other!==guard&&other.root.visible&&gap(point,other.root.position)<spacing)return other.root.position
    }
  }
  function dispatch(guard,target,heading,riding){
    const {root,nav}=guard,pos=root.position
    // A faster player needs more warning, and a longer run-up looks less sudden.
    for(const radius of riding?[24,17,11,6]:[16,11,7,4])for(let i=0;i<12;i++){
      const offset=i%2?(i+1)/2:-i/2
      const angle=heading+(nav.sector+offset)*Math.PI/6
      next.set(target.x-radius*Math.sin(angle),0,target.z+radius*Math.cos(angle))
      if(neighbour(guard,next)||!clear(target,next))continue
      pos.set(next.x,ground(next.x,next.z),next.z);guard.previous.copy(pos)
      root.rotation.y=yaw(pos,target);root.visible=true
      guard.phase=MathUtils.euclideanModulo(nav.sector,12)*Math.PI/6
      return true
    }
    return false
  }
  // Moving teammates are temporary obstacles. Slide past on the open side or
  // wait in line, without invalidating the route around permanent walls.
  function sidestep(guard,other,dx,dz){
    const pos=guard.root.position
    const side=dx*(other.z-pos.z)-dz*(other.x-pos.x)>0?-1:1
    for(const s of [side,-side]){
      next.set(pos.x-s*dz,0,pos.z+s*dx)
      if(!neighbour(guard,next)&&clear(pos,next))return true
    }
    return false
  }
  // Where to run for a vehicle: round the nearer corner to the door, or to the
  // point that a moving one is about to reach.
  function approach(guard,hull,out){
    const pos=guard.root.position
    hull.toLocal(pos.x,pos.z,local)
    const side=Math.abs(local.x)<.25?(guard.nav.sector<0?-1:1):Math.sign(local.x)
    const beside=Math.abs(local.x)>hull.w+.30
    const x=side*(hull.w+(beside?.44:.62)),z=beside?-.12:Math.sign(local.z||1)*(hull.l+.36)
    const c=Math.cos(hull.yaw),s=Math.sin(hull.yaw)
    const lead=hull.speed>crawl?MathUtils.clamp(gap(pos,hull)/(gaitSpeeds.sprint+hull.speed),0,1.1):0
    out.set(hull.x+c*x-s*z+hull.vx*lead,0,hull.z+s*x+c*z+hull.vz*lead)
    return out
  }
  // Coachwork is solid for officers as well.
  function keepOut(pos,hull){
    hull.toLocal(pos.x,pos.z,local)
    const px=hull.w+.29-Math.abs(local.x),pz=hull.l+.29-Math.abs(local.z)
    if(px<=0||pz<=0)return
    const lateral=px<pz,x=lateral?px*(Math.sign(local.x)||1):0,z=lateral?0:pz*(Math.sign(local.z)||1)
    const c=Math.cos(hull.yaw),s=Math.sin(hull.yaw)
    next.set(pos.x+c*x-s*z,0,pos.z+s*x+c*z)
    if(clear(pos,next))pos.set(next.x,ground(next.x,next.z),next.z)
  }
  // Jump clear of a bumper that will not stop, then take up the chase again.
  function dodge(guard,t,dt,hull){
    const {root,run}=guard,pos=root.position,threat=vehicleThreat(pos,hull,guard.alert),rush=dash(run,threat,dt,4.6)
    guard.alarm=threat.side?Math.min(1,guard.alarm+7*dt):Math.max(0,guard.alarm-1.4*dt)
    if(!threat.side||rush<.3)return false
    previous.copy(pos)
    next.set(pos.x+run.x*dt,0,pos.z+run.z*dt)
    if(clear(pos,next)&&!neighbour(guard,next))pos.set(next.x,ground(next.x,next.z),next.z)
    const angle=Math.atan2(-run.x,-run.z)-root.rotation.y,travel=gap(previous,pos)
    root.rotation.y+=MathUtils.clamp(Math.atan2(Math.sin(angle),Math.cos(angle)),-11*dt,11*dt)
    guard.speed=dt>0?travel/dt:0;guard.phase+=gaitPhase(travel,guard.speed)
    guard.nav.path.length=0;guard.nav.hold=0;guard.nav.signal*=Math.exp(-12*dt)
    guard.pose(t,'chase',gap(pos,hull))
    return true
  }
  // With the vehicle still some way off, stand in its path and wave it down.
  function block(guard,t,dt,hull){
    const {root,nav}=guard,pos=root.position,{speed}=hull
    if(speed<=crawl)return false
    const ux=hull.vx/speed,uz=hull.vz/speed,dx=pos.x-hull.x,dz=pos.z-hull.z
    const ahead=dx*ux+dz*uz-hull.l
    if(ahead<0||ahead>17||Math.abs(dz*ux-dx*uz)>hull.w+1.1)return false
    // The sweep along the road is long, so look again only a few times a second.
    nav.look-=dt
    if(nav.look<=0){nav.look=.3;nav.sight=clear(pos,hull)}
    if(!nav.sight)return false
    const angle=yaw(pos,hull)-root.rotation.y
    root.rotation.y+=MathUtils.clamp(Math.atan2(Math.sin(angle),Math.cos(angle)),-9*dt,9*dt)
    guard.speed=nav.hold=0;nav.path.length=0
    nav.signal=MathUtils.damp(nav.signal,1,11,dt)
    guard.pose(t,'guard',gap(pos,hull));haltSignal(guard,nav.signal)
    return true
  }
  function advance(guard,t,dt,target,reach,hull,quarry){
    const {root,nav}=guard,pos=root.position
    previous.copy(pos)
    const speed=Math.min(gaitSpeeds.sprint,guard.speed+12*dt,gaitSpeeds.brisk+2.4*Math.max(0,gap(pos,target)-reach)+(hull?hull.speed:0))
    let budget=speed*dt
    if(!nav.retry&&gap(nav.goal,target)>2){nav.path.length=0;nav.cellSize=.8}
    while(budget>1e-6){
      // A player within arm's reach may still be on the far side of a fence.
      if(gap(pos,target)<=reach&&clear(pos,target)){nav.path.length=0;break}
      const aim=nav.path[0]??target,d=gap(pos,aim)
      const step=Math.min(budget,d,.2)
      if(step<=1e-6){
        if(!nav.path.length)break
        nav.path.shift();continue
      }
      const dx=(aim.x-pos.x)*step/d,dz=(aim.z-pos.z)*step/d
      next.set(pos.x+dx,0,pos.z+dz)
      if(!clear(pos,next)){
        // Spread expensive searches over successive frames at a shared bottleneck.
        if(nav.retry||searched)break
        searched=true;nav.goal.copy(target);nav.retry=.6
        // A long facade may extend past the first search window. Widen it on
        // retry without increasing the number of cells or skipping the sweep.
        nav.path=detour(pos,target,clear,nav.cellSize)
        if(!nav.path.length){
          nav.retry=nav.cellSize;nav.cellSize=Math.min(3.2,nav.cellSize*2)
          break
        }
        nav.cellSize=.8
        continue
      }
      const other=neighbour(guard,next)
      if(other&&!sidestep(guard,other,dx,dz))break
      pos.set(next.x,ground(next.x,next.z),next.z)
      budget-=step
      if(other)break
      if(nav.path.length&&d-step<1e-6)nav.path.shift()
    }
    if(hull&&hull.speed<=crawl)keepOut(pos,hull)
    const distance=gap(pos,quarry),travel=gap(previous,pos)
    const angle=yaw(pos,nav.path[0]??(gap(pos,target)>.3?target:quarry))-root.rotation.y
    root.rotation.y+=MathUtils.clamp(Math.atan2(Math.sin(angle),Math.cos(angle)),-10*dt,10*dt)
    guard.speed=dt>0?travel/dt:0
    guard.phase+=gaitPhase(travel,guard.speed)
    // An officer in front of the bumper signals the driver to pull over.
    const halt=!!hull&&hull.speed<=crawl&&distance<3.6&&guard.speed<2.6
    nav.signal=MathUtils.damp(nav.signal,+halt,9,dt)
    guard.pose(t,travel>.4*dt?'chase':'guard',distance)
    if(nav.signal>.01&&distance<30)haltSignal(guard,nav.signal)
    if(guard.model&&!nav.equipped){uniform(guard.model.skin);nav.equipped=true}
    return distance
  }
  function update(t,dt,state,count=1,door){
    if((state.inside&&!door)||state.swim||state.boat||state.aerial||state.deck||state.lookout){
      reset();return {caught:false,distance:Infinity,officer:null}
    }
    count=MathUtils.clamp(Math.trunc(count)||1,1,sectors.length)
    if(state.flightPosition)count=guards.length
    while(guards.length<count)recruit()
    for(let i=count;i<guards.length;i++)hide(guards[i])
    dt=MathUtils.clamp(dt,0,.12);searched=false
    const quarry=door??state.pos,hull=!door&&state.hull?.active?state.hull:null,reach=hull?.12:state.mode==='car'?1.8:1.05
    const enclosed=state.mode==='car'
    let distance=Infinity,catchDistance=Infinity,officer=null,grabbing=0
    for(let i=0;i<count;i++){
      const guard=guards[i],{root,nav}=guard,pos=root.position
      if(nav.blast){blownAway(guard,t,dt,state.flightPosition??quarry);continue}
      if(state.flightPosition)continue
      nav.retry=Math.max(0,nav.retry-dt)
      if(!root.visible){
        if(nav.retry)continue
        if(!dispatch(guard,quarry,state.yaw??0,!!hull)){nav.retry=.5;continue}
      }
      guard.previous.copy(pos)
      if(guard.flight){
        // Knocked over by the vehicle: get up and carry on from there.
        advanceImpact(guard,dt)
        if(!guard.down){clearImpact(guard);guard.protectedUntil=t+.5}
        guard.speed=0;nav.hold=0;nav.path.length=0
        const d=gap(pos,quarry)
        guard.pose(t,'guard',d);if(!door)distance=Math.min(distance,d)
        continue
      }
      if(hull&&(dodge(guard,t,dt,hull)||block(guard,t,dt,hull))){distance=Math.min(distance,gap(pos,quarry));continue}
      const d=advance(guard,t,dt,hull?approach(guard,hull,nav.aim):quarry,reach,hull,quarry)
      // The entrance is a navigation target, never an arrestable player.
      if(door){nav.hold=0;continue}
      distance=Math.min(distance,d)
      const close=(hull?hull.gap(pos.x,pos.z)<=arm:d<=reach)&&Math.abs(pos.y-quarry.y)<.65&&clear(pos,hull?nav.aim:quarry)
      if(!hull){if(close&&d<catchDistance){catchDistance=d;officer=guard}continue}
      const level=enclosed?hull.speed<crawl:Math.abs(hull.speed-guard.speed)<3&&hull.speed<6.6
      nav.hold=close&&level?nav.hold+dt:Math.max(0,nav.hold-2*dt)
      const need=enclosed?doorTime:sideTime
      grabbing=Math.max(grabbing,Math.min(1,nav.hold/need))
      if(nav.hold>=need&&d<catchDistance){catchDistance=d;officer=guard}
    }
    if(officer)for(const guard of guards)guard.nav.hold=0
    return {caught:!!officer,distance,officer,...hull&&{grabbing}}
  }
  // After dark the chase is lit by torches, all of them on you.
  function shine(t,dt,state){
    const dark=!state.inside&&(state.hour>=18.7||state.hour<6)
    for(const guard of guards){
      if(dark&&!state.flightPosition&&guard.root.visible&&!guard.down&&guard.nav.signal<=0)guard.light.update(t,dt,guard,ground,state.pos)
      else guard.light.hide()
    }
  }
  function patrolling(t,dt,state,count,door){const result=update(t,dt,state,count,door);shine(t,dt,state);return result}
  return Object.assign(team,{root:guards[0].root,guards,update:patrolling,distanceTo,reset,blast})
}
