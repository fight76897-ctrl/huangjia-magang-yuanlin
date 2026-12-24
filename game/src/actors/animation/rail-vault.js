import {Euler,MathUtils,Quaternion,Vector3} from 'three'
import {armHold,restFingers} from '../rig/arm-hold.js'

const {clamp,smoothstep}=MathUtils,rigs=new WeakMap()
const rotation=new Euler(),shoulder=new Vector3(),reach=new Vector3()
const hand={wrist:new Vector3(),fingers:new Vector3(),palm:new Vector3(),bend:new Vector3()}
const orient=(bone,x,y=0,z=0)=>bone.quaternion.setFromEuler(rotation.set(x,y,z,'ZXY'))

function rigFor(model){
  if(rigs.has(model))return rigs.get(model)
  const at=name=>model.getObjectByName(name),hips=at('Pelvis')
  const limbs=['L','R'].map((key,i)=>({sign:i?1:-1,arm:at(key+'Arm'),thigh:at(key+'Thigh'),
    shin:at(key+'Shin'),ankle:at(key+'Ankle'),toe:at(key+'Toe')}))
  const joints=[]
  const controlled=/^(Pelvis|Spine|Chest|Neck|Skull|[LR](Clavicle|Arm|Forearm|Palm|Digit[0-4]|Thigh|Shin|Ankle|Toe))$/
  model.traverse(b=>{if(b.isBone&&controlled.test(b.name))joints.push({b,base:new Quaternion(),last:new Quaternion()})})
  const rig={hips,spine:at('Spine'),chest:at('Chest'),neck:at('Neck'),head:at('Skull'),limbs,joints,
    base:new Vector3(),last:new Vector3(),phase:null}
  rigs.set(model,rig)
  return rig
}

// Call after hero.animate. All motion is relative to the avatar, facing local -Z.
// The path owns the root and the water entry. Positive side leads with the right knee.
export function railVaultPose(hero,progress,side=1){
  const model=hero.avatar?.model
  if(!model||!Number.isFinite(progress))return
  const rig=rigFor(model),{hips,spine,chest,neck,head,limbs,joints}=rig
  const u=clamp(progress,0,1),lead=side<0?-1:1,scale=model.scale.y
  // Blend from take-off, before the ordinary Jump clip throws the arms up.
  // Rendering a frame twice must not make its output the next input.
  const replay=rig.phase!==null&&hips.position.equals(rig.last)&&joints.every(j=>j.b.quaternion.equals(j.last))
  if(!replay&&(rig.phase===null||u<rig.phase)){
    rig.base.copy(hips.position)
    for(const j of joints)j.base.copy(j.b.quaternion)
  }
  for(const j of joints)j.b.quaternion.copy(j.base)
  const load=smoothstep(u,0,.18)*(1-smoothstep(u,.22,.37))
  const push=smoothstep(u,.27,.43),bank=smoothstep(u,.2,.44)*(1-smoothstep(u,.49,.72))
  // Match the first part of bridgeVault's rise, then release at arm's length.
  const rise=Math.min(.39,1.7*smoothstep(u,.19,.46))
  const open=smoothstep(u,.4,.65),stream=smoothstep(u,.6,.85),entry=smoothstep(u,.85,1)
  const spread=open*(1-stream)
  hips.position.set(lead*.083*bank,.904-.105*load+.057*bank,.052*load)
  orient(hips,-.14-.14*load-.24*bank-.63*open-.82*stream+.58*entry,-lead*.55*bank,lead*1.03*bank)
  orient(spine,-.09-.22*load-.19*bank,lead*.26*bank,-lead*.33*bank)
  orient(chest,-.05-.12*load-.09*bank,lead*.2*bank,-lead*.24*bank)
  orient(neck,-.13+.14*load+.16*bank)
  orient(head,.26+.19*load+.28*bank-.14*stream+.24*entry,lead*.13*bank)
  model.updateWorldMatrix(true,false)
  for(const {sign,arm,thigh,shin,ankle,toe} of limbs){
    const delay=sign===lead?0:.088
    const tuck=smoothstep(u,.16+delay,.35+delay)*(1-smoothstep(u,.45+delay,.68+delay))
    orient(thigh,-Math.PI+.26+.56*load+1.95*tuck-.14*stream+.36*entry,-sign*.2*tuck,sign*(.05+.18*tuck))
    orient(shin,-.43-.73*load-1.84*tuck+.24*stream-.4*entry)
    orient(ankle,1.13+.21*load-.45*tuck-.56*open+.21*entry)
    orient(toe,.4-.13*open)

    // Plant both palms at rail height, push past the hips, then sweep outward
    // into the dive. The same wrist targets work with both shoulder widths.
    arm.getWorldPosition(shoulder)
    hand.wrist.set(sign*.238,1.115-rise,-.397+.34*push).divideScalar(scale).applyMatrix4(model.matrixWorld)
    hand.fingers.set(sign*(.04+.92*spread+.49*entry),-.09-.27*stream-.18*entry,-1+.8*spread).transformDirection(model.matrixWorld)
    hand.palm.set(-sign*.18*stream,-1,.15*spread).transformDirection(model.matrixWorld)
    hand.bend.set(sign*.85,-.56,.76).transformDirection(model.matrixWorld)
    reach.set(sign*(.93*spread-.19*stream+.58*entry),-.32+.42*spread-.11*stream,-1+.77*spread)
      .transformDirection(model.matrixWorld).multiplyScalar(scale*(.574-.11*entry)).add(shoulder)
    hand.wrist.lerp(reach,open)
    // Ease the last few centimetres of reach to avoid snapping the elbow straight.
    const length=hand.wrist.distanceTo(shoulder)/scale
    if(length>.53)hand.wrist.lerp(shoulder,1-(.53+.048*Math.tanh((length-.53)/.048))/length)
    armHold(model,sign,hand)
    restFingers(model,sign,.08+.28*(1-open))
  }
  const weight=smoothstep(u,0,.16)
  hips.position.lerp(rig.base,1-weight);rig.last.copy(hips.position)
  for(const {b,base,last} of joints){
    if(weight<1)b.quaternion.slerp(base,1-weight)
    last.copy(b.quaternion)
  }
  rig.phase=u
  model.userData.correctClothing?.()
}
