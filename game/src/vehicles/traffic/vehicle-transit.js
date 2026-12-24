import * as T from 'three'
import {part} from '../../actors/avatar/avatar-mesh.js'
import {wheelRadius} from '../bicycle/cycling.js'
import {speeds} from '../../physics/movement/motion.js'
import {poseRotation,poseHeight} from '../../actors/animation/avatar-poses.js'

const {smoothstep:ease,clamp,damp}=T.MathUtils
const up=new T.Vector3(0,1,0),axisX=new T.Vector3(1,0,0),axisZ=new T.Vector3(0,0,1)
const lengths={bike:1.12,scooter:1.03,board:.72,car:1.84}
// Metres covered by one cycle of the recorded walk, and the joints it moves.
const walkCycle=1.65,walkers=['Pelvis','Spine','Chest','LThigh','LShin','LAnkle','LToe','RThigh','RShin','RAnkle','RToe',
  'LClavicle','LArm','LForearm','RClavicle','RArm','RForearm']
const envelope=(v,a,b,c,d)=>ease(v,a,b)*(1-ease(v,c,d))
const scratch=new T.Quaternion(),rotation=new T.Quaternion()
const angles=new T.Euler(),thighRest=new T.Quaternion(1,0,0,0)
const soleRest=thighRest.clone().multiply(new T.Quaternion().setFromAxisAngle(axisX,Math.atan2(.108,.062)))
const pivot=new T.Vector3(),armAxis=new T.Vector3(),reachVector=new T.Vector3()

// Steering and pedals remain driven by the rider rig. The freewheel uses
// travelled distance even while both pedals hold their last angle.
export function bicycleFeedback(root){
  const at=n=>root.getObjectByName(n),bike=at('Bicycle')
  if(!bike)return {reset(){},update(){}}
  const front=at('FrontWheel'),rear=at('RearWheel'),chest=at('Torso')
  const levers=['Left','Right'].map((name,i)=>{
    const current=at(name+'BrakeLever')
    if(current)return current
    const lever=part(at(name+'Grip'),'bike:brake'+i,({line})=>{
      const s=i?1:-1
      line(0x394451,[0,0,0],[s*.07,0,-.043],.007)
      line(0xb9c6cd,[s*.07,0,-.043],[s*.124,.005,-.041],.0075)
    })
    lever.name=name+'BrakeLever';lever.position.set(i?-.065:.065,-.012,-.017)
    return lever
  })
  const f=root.userData.bikeFeedback={coasting:false,power:0,brake:0,lean:0}
  let last=-1,previous=0,basePitch=0,appliedPitch=null
  function reset(){
    if(chest&&chest.rotation.x===appliedPitch)chest.rotation.x=basePitch
    appliedPitch=null
    last=-1;previous=0;f.coasting=false;f.power=f.brake=f.lean=0
    for(const l of levers)l.rotation.y=0
  }
  function update(t,{distance,speed=0,braking=false,throttle}={}){
    const dt=last<0?1/60:clamp(t-last,0,.12)
    const load=last<0||dt<.0001?0:clamp((previous-speed)/(speeds.bike.brake*dt),0,1)
    last=t;previous=speed
    if(Number.isFinite(distance))front.rotation.x=rear.rotation.x=-distance/wheelRadius
    const push=braking?0:clamp(Math.abs(throttle??(speed>.1?1:0)),0,1)
    f.coasting=!braking&&!push&&speed>.1
    f.power=damp(f.power,push,10,dt)
    f.brake=damp(f.brake,braking?1:0,17,dt)
    f.lean=damp(f.lean,(braking?.77:.16)*ease(speed,.08,2)+.23*load,11,dt)
    levers[0].rotation.y=-.25*f.brake;levers[1].rotation.y=.25*f.brake
    if(chest&&bike.visible){
      if(chest.rotation.x!==appliedPitch)basePitch=chest.rotation.x
      appliedPitch=chest.rotation.x=basePitch-.079*f.lean
    }
  }
  return {reset,update}
}

// Snapshot only the visible rig, before changeMode releases the old driver.
// The destination pose is supplied by the live animation/IK result each frame.
function capture(model){
  const bones=[],lookup={}
  model?.traverse(o=>{
    if(!o.isBone)return
    const item={bone:o,from:o.quaternion.clone(),final:o.quaternion.clone()}
    bones.push(item);lookup[o.name]=o
  })
  if(!lookup.Pelvis)return null
  return {bones,lookup,base:model.position.clone(),angle:model.quaternion.clone(),pelvis:lookup.Pelvis.position.clone(),
    final:new T.Vector3(),finalAngle:new T.Quaternion(),hip:new T.Vector3()}
}

// The actual grip follows the hinge through the whole swing. Work in the
// rendered character's local space without forcing a recursive matrix update.
function handleReach(rig,model,hinge,car,weight,outer){
  if(weight<.001||!hinge)return
  const {target}=rig
  const door=hinge.parent
  target.set(outer?-.833:-.62,outer?.713:.77,outer?.459:-.243).sub(hinge.position)
    .applyQuaternion(hinge.quaternion).add(hinge.position).multiply(door.scale).applyQuaternion(door.quaternion).add(car)
  target.sub(model.position).applyQuaternion(scratch.copy(model.quaternion).invert()).divideScalar(model.scale.x)
  armTo(rig,weight,-1,false)
}

function armTo(rig,weight,sign,helmet){
  const {Pelvis}=rig.lookup
  const {shoulder,target,orientation,side,elbow,dir}=rig
  const {path,arm,forearm,palm}=rig.arms[sign<0?0:1]
  shoulder.copy(Pelvis.position);orientation.copy(Pelvis.quaternion)
  for(const joint of path){
    shoulder.add(dir.copy(joint.position).applyQuaternion(orientation))
    if(joint!==arm)orientation.multiply(joint.quaternion)
  }
  // If the handle is beyond arm span, rotate the spine about its bind pivot
  // until the shoulder, elbow and palm can reach it without lengthening a bone.
  const span=forearm.position.length()+palm.position.length()+.055
  if(!helmet&&target.distanceToSquared(shoulder)>span*span){
    const torso=rig.lookup.Spine
    pivot.copy(torso.position).applyQuaternion(Pelvis.quaternion).add(Pelvis.position)
    dir.subVectors(shoulder,pivot);reachVector.subVectors(target,pivot)
    armAxis.crossVectors(dir,reachVector).normalize()
    const reach=dir.length(),gap=reachVector.length()
    const goal=Math.acos(clamp((gap*gap+reach*reach-span*span)/(2*gap*reach),-1,1))
    const bend=clamp(dir.angleTo(reachVector)-goal,0,.95)*weight
    rotation.setFromAxisAngle(armAxis,bend)
    shoulder.copy(dir).applyQuaternion(rotation).add(pivot)
    orientation.premultiply(rotation)
    scratch.copy(Pelvis.quaternion).invert().multiply(rotation).multiply(Pelvis.quaternion)
    torso.quaternion.premultiply(scratch)
  }
  dir.subVectors(target,shoulder)
  const length=dir.length(),a=forearm.position.length(),b=palm.position.length()+.063
  if(length<.001)return
  dir.normalize()
  if(helmet)side.set(sign*.69,-.62,-.86)
  else side.set(-.47,-.84,.52)
  side.addScaledVector(dir,-dir.dot(side)).normalize()
  const d=clamp(length,Math.abs(a-b)+.003,a+b-.002),u=(d*d+a*a-b*b)/(2*d)
  elbow.copy(dir).multiplyScalar(u).addScaledVector(side,Math.sqrt(Math.max(0,a*a-u*u)))
  rotation.setFromUnitVectors(up,elbow.normalize()).premultiply(scratch.copy(orientation).invert())
  arm.quaternion.slerp(rotation,weight)
  orientation.multiply(arm.quaternion)
  dir.multiplyScalar(d).addScaledVector(elbow,-a).normalize().applyQuaternion(orientation.invert())
  forearm.quaternion.slerp(rotation.setFromUnitVectors(up,dir),weight)
  palm.quaternion.slerp(scratch.identity(),weight)
}

function adjustHelmet(rig,phase){
  const weight=envelope(phase,0,.115,.216,.376)
  if(!weight)return
  const {target,orientation,dir,lookup:{Pelvis}}=rig
  for(const sign of [-1,1]){
    target.copy(Pelvis.position);orientation.copy(Pelvis.quaternion)
    for(const bone of rig.headPath){
      target.add(dir.copy(bone.position).applyQuaternion(orientation));orientation.multiply(bone.quaternion)
    }
    target.add(dir.set(sign*.138,.092+.067*(1-ease(phase,.085,.22)),-.006).applyQuaternion(orientation))
    armTo(rig,weight,sign,true)
  }
}

// During the step across the frame the outside shoe still carries the rider.
// Release this temporary lock before the normal saddle and pedal solve takes over.
function support(rig,model,anchor,side,width,phase){
  const weight=envelope(phase,.09,.32,.53,.79)
  if(!weight)return
  const {Pelvis}=rig.lookup,{orientation,dir,target}=rig
  const [thigh,knee,ankle]=rig.legs[side>0?1:0]
  orientation.copy(model.quaternion).multiply(Pelvis.quaternion)
  dir.copy(Pelvis.position).applyQuaternion(model.quaternion).add(target.copy(thigh.position).applyQuaternion(orientation))
  target.set(side*(width+.186),.108*model.scale.x,.084).add(anchor).sub(model.position).divideScalar(model.scale.x).sub(dir)
  const a=knee.position.length(),b=ankle.position.length(),range=a+b-.002
  const vertical=Math.sqrt(Math.max(.28,range*range-target.x**2-target.z**2))
  const lower=weight*clamp(-target.y-vertical,0,.132)
  Pelvis.position.y-=lower;target.y+=lower
  const d=clamp(target.length(),.2,range),pitch=Math.atan2(-target.z,Math.hypot(target.x,target.y))
  const hip=pitch+Math.acos(clamp((d*d+a*a-b*b)/(2*a*d),-1,1))
  const bend=-Math.acos(clamp((d*d-a*a-b*b)/(2*a*b),-1,1))
  rotation.setFromEuler(angles.set(hip,0,Math.atan2(target.x,-target.y),'ZXY')).multiply(thighRest)
  thigh.quaternion.slerp(scratch.copy(orientation).invert().multiply(rotation),weight)
  knee.quaternion.slerp(scratch.setFromAxisAngle(axisX,bend),weight)
  ankle.quaternion.slerp(rotation.multiply(scratch).invert().multiply(soleRest),weight)
}

export function boarding(root,from,to,delta,yaw,t,vehicle,summon=false,minApproach=.13){
  const entering=to!=='walk',mode=entering?to:from,car=mode==='car',board=mode==='board'
  const model=root.getObjectByName('CampusAvatar'),rig=capture(model)
  const near=delta.clone().multiplyScalar(entering?1:-1),side=car?-1:Math.sign(near.x)||-1
  const width=vehicle.width/2,stand=new T.Vector3(side*(width+(board?.22:car?.445:.232)),0,car?.51:board?0:.076)
  const angle=Math.atan2(Math.sin(root.rotation.y+yaw),Math.cos(root.rotation.y+yaw))
  const anchor=new T.Vector3(),path=new T.Vector3(),start=near.clone()
  const hinge=car?root.getObjectByName('DriverDoor'):null
  // A pickup from beyond the bonnet or the passenger side walks around the
  // nearest end of the car. The short side approach needs no detour.
  const route=[start]
  if(car&&!summon&&start.x>-.78*width){
    const z=(Math.sign(start.z)||1)*(vehicle.length/2+.35)
    route.push(new T.Vector3(Math.max(start.x,width+.33),0,z),new T.Vector3(stand.x,0,z))
  }
  route.push(stand)
  const track=new T.CatmullRomCurve3(route),length=summon?0:track.getLength()
  const approach=summon?.22:clamp(length/(speeds.walk.cruise*.905),minApproach,4.6),duration=lengths[mode]+approach
  // Further than a step or two away, walk to the vehicle facing where you go.
  const stroll=ease(length,.6,1.3),tangent=new T.Vector3()
  let lastSample=-1
  if(rig){
    const {Spine,Chest,Neck,Skull}=rig.lookup
    const arms=['L','R'].map(k=>({path:[Spine,Chest,rig.lookup[k+'Clavicle'],rig.lookup[k+'Arm']],
      arm:rig.lookup[k+'Arm'],forearm:rig.lookup[k+'Forearm'],palm:rig.lookup[k+'Palm']}))
    const legs=['L','R'].map(k=>['Thigh','Shin','Ankle','Toe'].map(name=>rig.lookup[k+name]))
    Object.assign(rig,{shoulder:new T.Vector3(),target:new T.Vector3(),orientation:new T.Quaternion(),
      side:new T.Vector3(),elbow:new T.Vector3(),dir:new T.Vector3(),legs,arms,headPath:[Spine,Chest,Neck,Skull]})
  }
  const state={from,to,mode,entering,side,start:t,duration,progress:0,offset:new T.Vector3(),anchor,
    seat:entering?0:1,reach:0,stepOver:0,door:0,duck:0,going:0,gait:0,apply,advance}
  function advance(now){
    state.progress=clamp((now-t)/duration,0,1)
    const elapsed=(entering?state.progress:1-state.progress)*duration
    const u=state.phase=clamp((elapsed-approach)/lengths[mode],0,1)
    const approachMix=ease(elapsed,0,approach)
    state.seat=car?ease(u,.36,.78):board?ease(u,.21,.89):ease(u,.31,.87)
    state.door=car?envelope(u,.085,.37,.79,.985):0
    state.reach=car?envelope(u,.01,.115,.21,.35):ease(u,.02,.42)
    state.duck=car?envelope(u,.31,.47,.65,.81):0
    state.stepOver=board?envelope(u,.14,.37,.47,.62):envelope(u,.26,.48,.56,.78)
    state.walk=Math.sin(approachMix*Math.PI*2*Math.max(1,Math.round(length/1.2)))*Math.min(1,length*3)*Math.sin(Math.PI*approachMix)
    state.turn=angle*(1-approachMix)+side*(car?.79:.21)*envelope(u,0,.22,.5,.86)
    if(summon){anchor.copy(stand).multiplyScalar(approachMix-1);path.copy(stand)}
    else {anchor.set(0,0,0);track.getPointAt(approachMix,path)}
    if(!entering)anchor.add(delta)
    state.going=0
    if(stroll>0){
      track.getTangentAt(clamp(approachMix,.002,.998),tangent)
      const s=entering?1:-1,heading=Math.atan2(-s*tangent.x,-s*tangent.z)-state.turn
      state.turn+=Math.atan2(Math.sin(heading),Math.cos(heading))*stroll*envelope(approachMix,.01,.17,.76,.98)
      state.going=stroll*envelope(approachMix,0,.10,.86,1)
      state.gait=((s*approachMix*length/walkCycle)%1+1)%1
      state.walk*=1-state.going
    }
    state.offset.copy(path).multiplyScalar(1-state.seat).add(anchor)
    if(car){
      state.offset.x+=.130*envelope(u,.010,.094,.128,.205)-.33*envelope(u,.13,.28,.32,.53)
      state.offset.z+=.32*envelope(u,.12,.26,.33,.54)
    }
    return state.progress<1
  }
  function apply(current){
    if(!rig||current!==model)return
    const {bones,lookup,base,angle,pelvis,final,finalAngle,hip}=rig
    const {Pelvis,Spine,Chest,Skull}=lookup
    // Reflectors and model queries may request the same pose several times.
    if(lastSample===state.progress){
      for(const item of bones)item.bone.quaternion.copy(item.final)
      Pelvis.position.copy(hip);model.position.copy(final);model.quaternion.copy(finalAngle);return
    }
    lastSample=state.progress
    const {seat,stepOver,duck,reach,walk,phase:u}=state,mix=entering?seat:1-seat
    model.position.lerp(base,1-mix).add(state.offset)
    model.quaternion.slerp(angle,1-mix).premultiply(scratch.setFromAxisAngle(up,state.turn))
    for(const {bone,from} of bones){
      const arms=/Arm|Forearm|Palm|Digit/.test(bone.name)
      const guided=!car&&!board&&arms?(entering?reach:1-reach):mix
      bone.quaternion.slerp(from,1-guided)
    }
    Pelvis.position.lerp(pelvis,1-mix)
    if(state.going>.001){
      for(const name of walkers){
        const q=poseRotation(model,'Walk',name,state.gait)
        if(q)lookup[name].quaternion.slerp(q,state.going)
      }
      const height=poseHeight(model,'Walk',state.gait)
      if(height!==null)Pelvis.position.y+=(height-Pelvis.position.y)*state.going
    }
    Pelvis.position.y+=.013*walk*walk+(car?-.093*duck:board?-.035*stepOver:.047*stepOver)
    Spine.rotateX(car?-.54*duck-.19*state.reach:-.2*stepOver)
    Chest.rotateZ(side*(car?.21*duck:-.105*stepOver))
    if(!car&&!board){
      const lean=poseRotation(model,entering?'Mount':'Dismount','Chest',entering?u:1-u)
      if(lean)Chest.quaternion.slerp(lean,.48*stepOver)
    }
    Skull.rotateY(-state.turn*.52);Skull.rotateX(car?-.12*duck:.086*stepOver)
    for(const s of [-1,1]){
      const k=s<0?'L':'R',thigh=lookup[k+'Thigh'],shin=lookup[k+'Shin'],arm=lookup[k+'Arm']
      const crossing=s!==side,swing=board?(crossing?envelope(u,.56,.7,.74,.96):stepOver):stepOver
      const stride=walk*s,knee=Math.max(0,stride)*.38
      const bend=swing*(car?(crossing?.48:.94):board?.71:crossing?1.68:.38)
      thigh.quaternion.premultiply(scratch.setFromAxisAngle(axisX,.34*stride+.45*knee+bend*(car?.79:board?.62:mode==='bike'?.17:.71)))
      thigh.quaternion.premultiply(scratch.setFromAxisAngle(axisZ,s*swing*(car?.26:board?.13:crossing?.84:.14)))
      shin.rotateX(-bend-knee)
      arm.rotateX(-.24*stride);arm.rotateZ(-s*(board?.49:.13)*swing)
    }
    if(!board&&!car)support(rig,model,anchor,side,width,u)
    // Include the outer heel and toe during the step across the frame. The
    // tread is an ellipse, so its support radius depends on shoe orientation.
    let height=Infinity
    for(const leg of rig.legs){
      rig.orientation.copy(model.quaternion).multiply(Pelvis.quaternion)
      rig.target.copy(Pelvis.position).applyQuaternion(model.quaternion)
      for(let i=0;i<3;i++){
        const bone=leg[i]
        rig.target.add(rig.dir.copy(bone.position).applyQuaternion(rig.orientation))
        rig.orientation.multiply(bone.quaternion)
      }
      const normal=rig.dir.copy(up).applyQuaternion(rig.orientation.multiply(scratch.copy(soleRest).invert()).invert())
      const edge=Math.hypot(.062*normal.x,.143*normal.z)
      height=Math.min(height,rig.target.y-.055*normal.z-.108*normal.y-edge+model.position.y/model.scale.y)
    }
    Pelvis.position.y+=clamp(-height,0,.16)
    if(car){
      handleReach(rig,model,hinge,anchor,reach,true)
      handleReach(rig,model,hinge,anchor,envelope(u,.61,.79,.955,1),false)
    }
    if(root.userData.helmet&&(board||mode==='scooter'))adjustHelmet(rig,u)
    for(const item of bones)item.final.copy(item.bone.quaternion)
    hip.copy(Pelvis.position);final.copy(model.position);finalAngle.copy(model.quaternion)
  }
  advance(t)
  return state
}
