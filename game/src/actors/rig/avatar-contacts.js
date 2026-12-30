import {Euler,Matrix4,Quaternion,Vector3,MathUtils} from 'three'
import {oarTransform,solveLeg,soleOffset,shoeCenter,shin,thigh} from '../../vehicles/bicycle/cycling.js'
import {poseRotation} from '../animation/avatar-poses.js'

const {clamp}=MathUtils,axisX=new Vector3(1,0,0),axisZ=new Vector3(0,0,1)
const down=new Quaternion(1,0,0,0),shoe=down.clone().multiply(new Quaternion().setFromAxisAngle(axisX,Math.atan2(soleOffset,.062)))
const a=new Vector3(),b=new Vector3(),c=new Vector3(),d=new Vector3(),pivot=new Vector3()
const q=new Quaternion(),r=new Quaternion(),hand=new Quaternion(),euler=new Euler(),basis=new Matrix4()
const bend=x=>Math.acos(clamp(x,-1,1))

// Work entirely in model space, including when a reflection pass asks for the
// same pose a second time. Reading matrixWorld here would use the previous frame.
function chain(model,bone,point,rotation){
  if(bone===model){point.setScalar(0);rotation.identity();return}
  chain(model,bone.parent,point,rotation)
  point.add(d.copy(bone.position).applyQuaternion(rotation));rotation.multiply(bone.quaternion)
}

// Visible hand meshes use the Handle morph around the transverse shaft axis.
function grasp(model,{arm,fore,palm,s},target,orientation){
  hand.setFromEuler(euler.set(1.48,s*1.52,0,'XYZ')).premultiply(orientation)
  target.divideScalar(model.scale.x).add(a.set(0,.06,0).applyQuaternion(hand))
    .add(a.set(0,.026,0).applyQuaternion(orientation))
  chain(model,arm.parent,pivot,r)
  pivot.add(a.copy(arm.position).applyQuaternion(r))
  const u=fore.position.length(),v=palm.position.length(),len=clamp(target.distanceTo(pivot),Math.abs(u-v)+.001,u+v-.0001)
  b.subVectors(pivot,target).normalize();c.set(.38*s,-.95,.43)
  a.crossVectors(b,c).normalize();c.crossVectors(a,b)
  q.setFromRotationMatrix(basis.makeBasis(a,b,c)).multiply(handTemp.setFromAxisAngle(axisX,-bend((len*len+u*u-v*v)/(2*u*len)))).multiply(down)
  arm.quaternion.copy(r).invert().multiply(q)
  fore.quaternion.setFromAxisAngle(axisX,bend((len*len-u*u-v*v)/(2*u*v)))
  palm.quaternion.copy(q).multiply(fore.quaternion).invert().multiply(hand).multiply(down)
}
const handTemp=new Quaternion()

export function contactSolver(model,rig,cycle){
  const at=name=>model.getObjectByName(name),pelvis=at('Pelvis'),spine=at('Spine')
  const limbs=rig.limbs.map(driver=>{
    const s=driver.side,k=s<0?'L':'R'
    return {s,driver,leg:at(k+'Thigh'),knee:at(k+'Shin'),foot:at(k+'Ankle'),
      arm:at(k+'Arm'),fore:at(k+'Forearm'),palm:at(k+'Palm'),angles:{},goal:new Vector3(),rotation:new Quaternion()}
  })
  const hands=['ArmsM','ArmsF','HandsM','HandsF'].map(at).filter(Boolean)
  const shortSleevesF=at('ArmsF')
  const digits=limbs.flatMap(({s})=>Array.from({length:5},(_,i)=>at((s<0?'L':'R')+'Digit'+i))).filter(Boolean)
  const target=new Vector3(),orientation=new Quaternion()
  let incoming
  function beginImpact(){
    const joints=[]
    model.traverse(o=>{if(o.isBone||o===model)joints.push([o,o.quaternion.clone()])})
    incoming={joints,hip:pelvis.position.clone(),offset:model.position.clone()}
  }
  function contactFall(){
    if(incoming&&rig.impactWeight<1){
      const weight=1-rig.impactWeight
      model.position.lerp(incoming.offset,weight);pelvis.position.lerp(incoming.hip,weight)
      for(const [bone,rotation] of incoming.joints)bone.quaternion.slerp(rotation,weight)
    }else incoming=null
    clearGround(model,limbs)
  }
  function curl(active){
    for(const part of hands){
      const index=part.morphTargetDictionary?.Handle
      if(index!==undefined)part.morphTargetInfluences[index]=Number(active)
    }
    if(active)for(const digit of digits)digit.quaternion.identity()
  }
  function legs(mode){
    const scale=model.scale.x
    for(const {driver,leg,s,goal,rotation} of limbs){
      rotation.identity()
      if(mode==='row')goal.set(s*.114,.259,-.707)
      else if(mode==='bike'){
        goal.copy(cycle.pedals[+(s>0)].position).applyQuaternion(cycle.crank.quaternion).add(cycle.crank.position)
        goal.y+=.018
      }else{
        const pad=driver.foot.userData.contact
        if(!pad)return
        goal.copy(pad.point);rotation.copy(pad.rotation)
      }
      goal.divideScalar(scale).add(a.set(0,soleOffset,shoeCenter).applyQuaternion(rotation)).sub(leg.position)
      const gap=(goal.x-pelvis.position.x)**2+(goal.z-pelvis.position.z)**2
      pelvis.position.y=Math.min(pelvis.position.y,goal.y+Math.sqrt(Math.max(.04,(thigh+shin-.001)**2-gap)))
    }
    for(const {leg,knee,foot,angles,goal,rotation} of limbs){
      const {x,y,z}=goal.sub(pelvis.position)
      solveLeg(Math.hypot(x,y),-z,0,angles)
      leg.quaternion.setFromEuler(euler.set(angles.hip,0,Math.atan2(x,-y),'ZXY')).multiply(down)
      knee.quaternion.setFromAxisAngle(axisX,angles.knee)
      foot.quaternion.copy(leg.quaternion).multiply(knee.quaternion).invert().multiply(rotation).multiply(shoe)
    }
  }
  // Seat the smaller palms against the same full-size props. The phone rests
  // between both hands when typing, but against the right thumb during a call.
  function fitProp({id,weight}){
    const {arm,fore,palm}=limbs[1]
    if(id==='phone'){
      for(const limb of limbs)limb.palm.rotateZ(-limb.s*.04*weight)
    }else if(id==='call')palm.rotateY(.1*weight)
    else if(id==='drink'){
      // Shift the elbow a few millimetres while retaining the bottle's tilt.
      const slim=shortSleevesF.visible
      q.setFromEuler(euler.set((slim?.024:.009)*weight,0,(slim?.013:.006)*weight))
      arm.quaternion.multiply(q);fore.quaternion.premultiply(q.invert())
    }
  }
  function solve(_,pose,vehicle){
    if(pose==='fall'){contactFall();return}
    if(!vehicle&&rig.female&&rig.heldProp?.item)fitProp(rig.heldProp)
    if(vehicle==='board'){legs(vehicle);return}
    if(vehicle==='bike'){bars();return}
    if(vehicle==='scooter'){
      if(!limbs[0].driver.hand.userData.grip)return
      pelvis.position.copy(rig.body.position);pelvis.position.y+=.01;pelvis.position.divideScalar(model.scale.x)
      legs(vehicle)
      for(const limb of limbs){
        const grip=limb.driver.hand.userData.grip
        grasp(model,limb,target.copy(grip.point),grip.rotation)
      }
      return
    }
    if(pose!=='row'&&vehicle!=='car')return
    if(pose==='row')pelvis.position.set(0,.535,.038).divideScalar(model.scale.x)
    else{
      const lean=poseRotation(model,'Drive','Chest',.5)
      if(lean)at('Chest').quaternion.slerp(lean,.45)
    }
    curl(true);legs(pose==='row'?'row':'car')
    for(const limb of limbs){
      const {s,driver}=limb
      if(pose==='row'){
        oarTransform(s,rig.strokePhase,target,euler);orientation.setFromEuler(euler)
        target.add(a.set(-s*.30,0,0).applyQuaternion(orientation))
      }else{
        const rim=driver.hand.userData.rim
        if(!rim)continue
        target.copy(rim.point);orientation.copy(rim.rotation).multiply(q.setFromAxisAngle(axisZ,-s*Math.PI/2))
      }
      grasp(model,limb,target,orientation)
    }
  }
  function npcRide(){
    pelvis.position.set(0,1.019,.135);pelvis.quaternion.identity()
    spine.quaternion.copy(rig.body.quaternion);at('Chest').quaternion.identity()
    legs('bike');curl(true);bars()
  }
  function bars(){
    for(const limb of limbs){
      orientation.copy(cycle.steer.quaternion)
      target.copy(cycle.grips[+(limb.s>0)].position).applyQuaternion(orientation).add(cycle.steer.position)
      grasp(model,limb,target,orientation)
    }
  }
  function npcFall(frame){
    model.quaternion.copy(frame.quaternion);model.position.copy(frame.position)
    pelvis.position.copy(rig.body.position);pelvis.position.y+=.01;pelvis.quaternion.identity()
    spine.quaternion.copy(rig.body.quaternion);at('Chest').quaternion.identity()
    for(const {leg,knee,foot,arm,fore,driver} of limbs){
      leg.quaternion.copy(driver.leg.quaternion).multiply(down)
      knee.quaternion.copy(driver.knee.quaternion);foot.quaternion.copy(driver.foot.quaternion).multiply(down).multiply(shoe)
      arm.quaternion.copy(arm.parent.quaternion).invert().multiply(driver.arm.quaternion).multiply(down)
      fore.quaternion.copy(driver.elbow.quaternion)
    }
    contactFall()
  }
  return {solve,npcRide,npcFall,beginImpact,curl}
}

// Physics uses calf colliders. Bound the additional toe and heel volume during
// the tumble, in the tilted character frame, before the next matrix pass.
function clearGround(model,limbs){
  let low=0
  for(const {foot,arm,palm} of limbs){
    chain(model,foot,pivot,r)
    pivot.multiplyScalar(model.scale.x).applyQuaternion(model.quaternion).add(model.position)
    r.multiply(q.copy(shoe).invert()).premultiply(model.quaternion)
    const normal=a.set(0,1,0).applyQuaternion(r.invert())
    // Let the ankle flex before raising the whole character. In a prone pose
    // the uncorrected toe can otherwise lever the torso above the floor.
    const roll=clamp(Math.atan2(normal.z,normal.y),-.82,.82)*MathUtils.smoothstep(.22-pivot.y,0,.13)
    foot.quaternion.multiply(q.copy(shoe).invert().multiply(handTemp.setFromAxisAngle(axisX,roll)).multiply(shoe))
    normal.applyQuaternion(handTemp.invert())
    const edge=Math.hypot(.062*normal.x,.143*normal.z)
    low=Math.min(low,pivot.y-model.scale.x*(edge+shoeCenter*normal.z+(normal.y>0?.108:.064)*normal.y))

    // Keep the fingers above the contact plane while using the original
    // shoulder pivot and both bone lengths from the physics pose.
    chain(model,palm,pivot,r)
    pivot.add(a.set(0,.158,0).applyQuaternion(r)).applyQuaternion(model.quaternion)
    const height=pivot.y*model.scale.x+model.position.y
    if(height<.036){
      chain(model,arm.parent,b,r);b.add(a.copy(arm.position).applyQuaternion(r)).applyQuaternion(model.quaternion)
      c.subVectors(pivot,b);const len=c.length()
      if(len<.01)continue
      const tilt=Math.asin(clamp((c.y+(.036-height)/model.scale.x)/len,-1,1))-Math.asin(clamp(c.y/len,-1,1))
      a.set(-c.z,0,c.x).normalize().applyQuaternion(r.premultiply(model.quaternion).invert())
      arm.quaternion.premultiply(q.setFromAxisAngle(a,Math.min(.65,tilt)))
    }
  }
  model.position.y-=low
}
