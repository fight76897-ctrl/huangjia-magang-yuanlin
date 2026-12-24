// Somebody at the wheel of a car that is not the player's: seated, hands on the
// rim, feet on the pedals, eyes on the bend.
import * as T from 'three'
import {npcStudent,expression} from '../../actors/animation/npc-motion.js'
import {contactSolver} from '../../actors/rig/avatar-contacts.js'
import {driver,gripRadius} from './player-car.js'

const {clamp,damp}=T.MathUtils,right=new T.Vector3(1,0,0)
const seat=new T.Vector3(driver,0,.112)

export function carDriver(car,{tint=0x3f5c7a,appearance={}}={}){
  const steer=car.getObjectByName('SteeringWheel')
  const pedals=[car.getObjectByName('BrakePedal'),car.getObjectByName('Accelerator')]
  const limbs=[-1,1].map(side=>({side,
    hand:{userData:{rim:{point:new T.Vector3(),rotation:new T.Quaternion()}}},
    foot:{userData:{contact:{point:new T.Vector3(),rotation:new T.Quaternion()}}}}))
  const actor={id:'driver-'+(appearance.face??0),style:appearance.face??0,seat:true,speed:0,carry:-1,look:0,posePhase:0,range:0,
    appearance:{female:false,hair:0,layer:4,face:0,age:22,skin:0xf1cbb0,accessories:[],...appearance,lower:1,bag:null}}
  const at=name=>skin.root.getObjectByName(name)
  let skin,solver,bones,turn=0,push=0,last=-1
  // `bend` steers from -1 (right) to 1 (left), `gas` from braking to full.
  return {update(t,bend=0,gas=0,range=0){
    if(!skin){
      skin=npcStudent()
      if(!skin)return
      car.add(skin.root);skin.root.position.copy(seat);skin.root.scale.setScalar(actor.appearance.female?.938:.985)
      solver=contactSolver(skin.root,{limbs},null)
      bones=Object.fromEntries(['Pelvis','Spine','Chest','Neck','Skull'].map(n=>[n,at(n)]))
    }
    skin.root.visible=range<80
    if(!skin.root.visible)return
    const dt=last<0?1:clamp(t-last,0,.1);last=t
    turn=damp(turn,clamp(bend,-1,1),7,dt);push=damp(push,clamp(gas,-1,1),6,dt)
    steer.rotation.set(-.36,0,turn*.68)
    for(const [i,s] of [-1,1].entries()){
      const press=Math.max(0,s*push),pedal=pedals[i],{rim}=limbs[i].hand.userData,pad=limbs[i].foot.userData.contact
      pedal.rotation.x=-.27+.075*press;pedal.position.z=-.593-.016*press
      rim.point.set(s*gripRadius,0,0).applyQuaternion(steer.quaternion).add(steer.position).sub(seat)
      rim.rotation.copy(steer.quaternion)
      pad.point.set(0,0,.012).applyQuaternion(pedal.quaternion).add(pedal.position).sub(seat)
      pad.rotation.setFromAxisAngle(right,Math.PI/2+pedal.rotation.x)
    }
    const detail=range<14?0:1
    skin.update(actor,t,tint,detail)
    bones.Pelvis.position.set(0,.584,0).divideScalar(skin.root.scale.x);bones.Pelvis.quaternion.identity()
    bones.Spine.rotation.set(.04+.005*Math.sin(2*t)-.03*push,.034*turn,-.02*turn);bones.Chest.quaternion.identity()
    solver.solve(null,'sit','car')
    // Look where the road goes.
    bones.Neck.rotateY(.10*turn);bones.Skull.rotateY(.16*turn+.02*Math.sin(t));bones.Skull.rotateZ(-.03*turn)
    if(!detail){
      expression(at(actor.appearance.female?'FaceF':'FaceM'),'Squint',.18)
      skin.root.userData.correctClothing?.()
    }
  },dispose(){skin?.root.removeFromParent()}}
}
