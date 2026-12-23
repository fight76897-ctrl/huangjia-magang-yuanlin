import {MathUtils,Quaternion,Vector3} from 'three'
import {Capsule} from 'three/addons/math/Capsule.js'
import {gaitPhase} from '../../actors/animation/avatar-gait.js'
import {npcFlight} from './npc-flight.js'
import {solveLeg,soleOffset} from '../../vehicles/bicycle/cycling.js'

// A scene may stop ticking immediately on entry to a room. Retire its active
// reactions at the handoff, without relying on another physics frame.
const active=new WeakMap()
export function clearSceneImpacts(scene){
  const actors=active.get(scene)
  if(!actors)return
  for(const p of actors){
    clearImpact(p)
    p.root.visible=false
    p.indoorRoom=null
  }
  active.delete(scene)
}

// In a narrow aisle, fold the legs underneath the body. Keep both ankles
// planted and retain a fraction of the solver's directional upper-body pose.
function confinedFall(flight){
  let bones,hip,legs
  const axis=new Vector3(1,0,0),rot=new Quaternion(),angles={}
  const reaction=Object.create(flight)
  reaction.apply=model=>{
    if(!bones){
      const at=name=>model.getObjectByName(name)
      hip=at('Pelvis')
      bones=at('FaceM').skeleton.bones.map(b=>[b,new Quaternion()])
      legs=['L','R'].map(k=>[at(k+'Thigh'),at(k+'Shin'),at(k+'Ankle'),new Quaternion()])
    }
    const y=hip.position.y,u=flight.elapsed/flight.duration
    const drop=MathUtils.smoothstep(u,0,.31)*(1-MathUtils.smoothstep(u,.51,1))
    for(const [b,q] of bones)q.copy(b.quaternion)
    flight.apply(model)
    for(const [b,q] of bones)b.quaternion.slerp(q,b===hip?1:.87)
    hip.position.y=y-.46*drop;hip.position.z+=.125*drop
    solveLeg(hip.position.y-soleOffset,.125*drop,0,angles)
    for(const [leg,knee,ankle,foot] of legs){
      foot.copy(leg.quaternion).multiply(knee.quaternion).multiply(ankle.quaternion)
      leg.quaternion.setFromAxisAngle(axis,angles.hip-Math.PI)
      knee.quaternion.setFromAxisAngle(axis,angles.knee)
      ankle.quaternion.copy(rot.copy(leg.quaternion).multiply(knee.quaternion).invert()).multiply(foot)
    }
  }
  return reaction
}

// A resident keeps the same rig while the physics and schedule take turns
// controlling its root. Indoor roots stay at their floor and furniture anchors.
export function enableImpact(person,world,eligible=()=>true){
  const {root}=person
  person.previous=root.position.clone()
  person.down=false;person.flight=null;person.protectedUntil=-Infinity
  person.knockDown=(t,side,hit)=>{
    // Someone walking back to their spot can be hit again. They still return
    // to the original place, not to wherever the first collision left them.
    if(!hit||!root.visible||person.seated||person.flight&&person.down||t<person.protectedUntil||!eligible())return false
    const indoor=!!person.indoorRoom
    if(indoor&&hit.mode!=='walk')return false
    const strike={...hit,side:side??hit.side,anchor:person.flight?.anchor}
    const obstacles=indoor?person.indoorRoom.world:world
    if(indoor)strike.floor=person.indoorRoom.heightAt??(()=>0)
    let flight=npcFlight(root,obstacles,strike)
    if(!flight)return false
    if(indoor&&flight.fallen){
      const a=root.position.clone(),b=a.clone()
      a.y+=.38;b.y+=1.21
      if(obstacles?.capsuleIntersect(new Capsule(a,b,1.22)))flight=confinedFall(flight)
    }
    const scene=person.indoorRoom?.scene??root.parent
    if(!active.has(scene))active.set(scene,new Set())
    person.reactions=active.get(scene);person.reactions.add(person)
    person.flight=flight;person.down=true;person.fell=t;person.side=strike.side
    person.speed=0;person.protectedUntil=t+flight.duration+.45
    person.greet=person.talking=false
    person.previous.copy(root.position)
    return true
  }
}

function finishImpact(p){
  p.reactions?.delete(p);p.reactions=null
  p.flight=null;p.down=false;p.speed=0;p.fell=-Infinity
}

export function clearImpact(p){
  finishImpact(p);p.protectedUntil=-Infinity
  p.previous.copy(p.root.position)
}

export function advanceImpact(p,dt){
  if(!p.flight)return false
  const {position,rotation}=p.root
  if(p.down){
    const done=p.flight.update(dt)
    if(p.indoorRoom)position.copy(p.previous)
    if(done){
      p.down=false
      if(p.indoorRoom||p.flight.travel<1e-6)finishImpact(p)
      else{
        p.returnTime=0
        p.returnDistance=p.flight.travel
      }
    }
  }else if(dt>0){
    // A nudge can move a person less than one normal walking step. Ease the
    // weight shift back over 240 ms without turning the whole actor around.
    const short=p.returnDistance<.25
    p.returnTime+=dt
    const remaining=p.returnDistance*(1-MathUtils.smoothstep(p.returnTime,0,.24))
    const pace=short&&remaining>0?Math.max(0,p.flight.travel-remaining)/dt:1.65
    const arrived=p.flight.returnToStart(dt,pace)
    const dx=p.previous.x-position.x,dz=p.previous.z-position.z,distance=Math.hypot(dx,dz)
    if(!short&&distance>1e-6){
      const angle=Math.atan2(dx,dz)-rotation.y
      rotation.y+=MathUtils.clamp(Math.atan2(Math.sin(angle),Math.cos(angle)),-dt*6,dt*6)
      p.speed=distance/dt;p.phase+=gaitPhase(distance/p.root.scale.y,p.speed)
    }
    if(arrived)finishImpact(p)
  }
  return true
}
