import {Matrix4,Quaternion,Vector3} from 'three'
import {elbowFor} from './social-poses.js'

const rigs=new WeakMap(),down=new Quaternion(1,0,0,0),vertical=new Vector3(0,-1,0)
const shoulder=new Vector3(),elbow=new Vector3(),wrist=new Vector3(),point=new Vector3()
const upper=new Vector3(),lower=new Vector3(),x=new Vector3(),y=new Vector3(),z=new Vector3()
const basis=new Matrix4(),parent=new Quaternion(),armPose=new Quaternion(),forePose=new Quaternion(),palmPose=new Quaternion()
const finger=new Quaternion(),axisZ=new Vector3(0,0,1),axisY=new Vector3(0,1,0)

function rig(model){
  if(!model)return
  if(!rigs.has(model)){
    const at=name=>model.getObjectByName(name)
    function limb(key,side){
      const arm=at(key+'Arm'),fore=at(key+'Forearm'),palm=at(key+'Palm')
      return {model,arm,fore,palm,side,digits:palm.children.filter(b=>b.isBone)}
    }
    const shirts=[]
    model.traverse(o=>{if(o.isSkinnedMesh&&/^(Student|Layer)/.test(o.name))shirts.push(o)})
    rigs.set(model,{model,hands:[limb('L',-1),limb('R',1)],head:at('Skull'),slim:at('HandsF'),shirts})
  }
  return rigs.get(model)
}

// How far the cloth stands off the back of the right upper arm. A summer
// shirt and a winter coat differ by centimetres, so measure each one once.
const sleeves=new WeakMap()
function sleeve({shirts}){
  const shirt=shirts.find(o=>o.visible)
  if(!shirt)return -.06
  if(!sleeves.has(shirt)){
    const {position,skinIndex,skinWeight}=shirt.geometry.attributes,{bones,boneInverses}=shirt.skeleton
    const arm=bones.findIndex(b=>b.name==='RArm'),frame=basis.multiplyMatrices(boneInverses[arm],shirt.bindMatrix)
    const back=[]
    for(let i=0;i<position.count;i++){
      let held=0
      for(let j=0;j<4;j++)if(skinIndex.getComponent(i,j)===arm)held+=skinWeight.getComponent(i,j)
      if(held<.6)continue
      point.fromBufferAttribute(position,i).applyMatrix4(frame)
      if(Math.abs(point.y-.115)<.06&&Math.abs(point.x)<.04&&point.z<-.02)back.push(point.z)
    }
    // Folds stand proud of the surface that a palm settles on.
    back.sort((a,b)=>a-b);sleeves.set(shirt,back[Math.floor(back.length*.12)]??-.06)
  }
  return sleeves.get(shirt)
}

// In the Student bind frame +Y points to the fingertips. The palm pad is
// on +X for the left hand and -X for the right. Solve in unscaled skin space.
function gesture({model,arm,fore,palm,side,digits},weight,curl,back=0,pole=side){
  y.normalize();z.crossVectors(x,y).normalize();x.crossVectors(y,z)
  palmPose.setFromRotationMatrix(basis.makeBasis(x,y,z))
  wrist.copy(point).addScaledVector(y,-.075)
  model.worldToLocal(arm.getWorldPosition(shoulder))
  elbowFor(elbow,shoulder,wrist,fore.position.length(),palm.position.length(),pole,back)
  upper.subVectors(elbow,shoulder).normalize();lower.subVectors(wrist,elbow).normalize()
  armPose.setFromUnitVectors(vertical,upper).multiply(down)
  // Carry the roll through the forearm so the wrist only bends to face the palm.
  forePose.setFromUnitVectors(y,lower).multiply(palmPose)
  parent.identity()
  for(let b=arm.parent;b!==model;b=b.parent)parent.premultiply(b.quaternion)
  arm.quaternion.slerp(parent.invert().multiply(armPose),weight)
  fore.quaternion.slerp(armPose.invert().multiply(forePose),weight)
  palm.quaternion.slerp(forePose.invert().multiply(palmPose),weight)
  for(const digit of digits){
    const bend=digit.name.endsWith('Digit4')?curl*.6:curl
    digit.quaternion.slerp(finger.setFromAxisAngle(axisZ,side*bend),weight)
  }
}

function open(hand,weight,px,py,pz,tilt){
  point.set(hand.side*px,py,pz)
  x.set(0,0,hand.side);y.set(hand.side*tilt,1,-.09)
  gesture(hand,weight,.035,-.18)
}

// The short animate() form rebuilds the skinned pose from the hidden driver
// on every render pass. Invert avatar-runtime's bind conversion for that path.
function syncDriver(hero,body,arms){
  const {player}=hero.avatar
  if(player.clip||player.state!=='Interaction')return
  const at=name=>hero.root.getObjectByName(name)
  if(arms)for(const {arm,fore,palm,side} of body.hands){
    const key=side<0?'Left':'Right'
    // The driver only resets elbow X. Roll the shoulder around its long axis
    // to put the forearm in that hinge plane, then preserve the palm frame.
    lower.copy(axisY).applyQuaternion(fore.quaternion)
    armPose.setFromAxisAngle(axisY,Math.atan2(lower.x,lower.z))
    const hinge=at(key+'Elbow')
    hinge.rotation.set(axisY.angleTo(lower),0,0)
    at(key+'Shoulder').quaternion.copy(arm.parent.quaternion).multiply(arm.quaternion).multiply(armPose).multiply(down)
    at(key+'Hand').quaternion.copy(down).multiply(parent.copy(hinge.quaternion).invert())
      .multiply(armPose.invert()).multiply(fore.quaternion).multiply(palm.quaternion).multiply(down)
  }
  at('Head').quaternion.copy(body.head.parent.quaternion).multiply(body.head.quaternion)
}

// One raised palm: pull over. Also used on the road during a chase.
export function haltSignal(officer,weight){
  const guard=rig(officer.model?.skin)
  if(!guard||!weight)return
  open(guard.hands[1],weight,.263,1.545,-.526,.03)
  guard.model.userData.correctClothing?.()
}

export function detentionPose(hero,officer,{stop=0,hands=0,hold=0,release=0,time=0}){
  if(!stop&&!hands&&!hold&&!release)return
  const body=rig(hero.avatar?.model),guard=rig(officer.model?.skin)
  if(body&&(hands||hold||release)){
    for(const hand of body.hands){
      if(hands)open(hand,hands,.347,1.735+.009*Math.sin(2*time+hand.side),-.23,.07)
      if(hold){
        point.set(hand.side*.077,1.045+.006*Math.sin(3*time),-.34)
        x.set(1,0,0);y.set(-hand.side*.28,-.12,-1)
        gesture(hand,hold,.32)
      }
    }
    body.head.rotateX(-.29*hold-(.21+.14*Math.sin(5.6*time))*release)
    syncDriver(hero,body,hands||hold)
    body.model.userData.correctClothing?.()
  }
  if(guard&&(stop||hold||release)){
    const [left,right]=guard.hands
    if(stop)open(right,stop,.263,1.545,-.526,.03)
    if(hold&&body){
      // Keep the pad and both hand axes in the moving right sleeve's frame.
      const depth=sleeve(body),arm=body.hands[1].arm
      arm.updateWorldMatrix(true,false)
      guard.model.updateWorldMatrix(true,false)
      basis.copy(guard.model.matrixWorld).invert().multiply(arm.matrixWorld)
      point.set(.055,.15,depth-(guard.slim?.visible?.0318:.0358)).applyMatrix4(basis)
      x.set(.3,-.3,1).transformDirection(basis);y.set(-.6,-.8,.05).transformDirection(basis)
      gesture(left,hold,.09,0,-.5)
    }
    if(release){
      const wave=Math.sin(7*time)
      open(right,release,.43+.104*wave,1.72-.028*wave*wave,-.235,.16+.41*wave)
    }
    guard.model.userData.correctClothing?.()
  }
}
