// Put a hand somewhere in the world with the palm and the elbow where they
// belong. Used wherever people touch each other.
import {MathUtils,Matrix4,Quaternion,Vector3} from 'three'

const {clamp}=MathUtils,v=()=>new Vector3()
const hinge=v(),at=v(),line=v(),pole=v(),elbow=v(),x=v(),y=v(),z=v(),along=v(),scale=v()
const basis=new Matrix4(),turn=new Quaternion(),parent=new Quaternion(),twist=new Quaternion(),share=new Quaternion(),still=new Quaternion(),place=v(),tip=v(),mostFold=1.12
const saved=[0,1,2].map(()=>new Quaternion()),limbs=new WeakMap()

export function limbsOf(root){
  if(!limbs.has(root))limbs.set(root,['L','R'].map(k=>['Arm','Forearm','Palm'].map(n=>root.getObjectByName(k+n))))
  return limbs.get(root)
}
// Bone y runs along the limb and x is its hinge. Bones hang in unscaled frames,
// so the build of a person must not leak into the rotation.
function orient(bone,hinge,direction){
  y.copy(direction).normalize();x.copy(hinge).addScaledVector(y,-hinge.dot(y)).normalize();z.crossVectors(x,y)
  bone.parent.updateWorldMatrix(true,false);bone.parent.matrixWorld.decompose(place,parent,scale)
  bone.quaternion.copy(parent.invert()).multiply(turn.setFromRotationMatrix(basis.makeBasis(x,y,z)))
}
// `wrist` is a place. `fingers`, `palm` (where the palm faces) and `bend` (where
// the elbow points) are directions. All of them are in the world. `roll` is the
// part of the turn of the palm that the upper arm takes over at the shoulder.
export function armHold(root,side,{wrist,fingers,palm,bend},weight=1,roll=.35){
  if(weight<=0)return
  const bones=limbsOf(root)[side>0?1:0],[arm,fore,hand]=bones
  for(const [i,b] of bones.entries())saved[i].copy(b.quaternion)
  arm.updateWorldMatrix(true,false);arm.getWorldPosition(at)
  const size=root.scale.y,l=fore.position.length()*size,r=hand.position.length()*size
  line.subVectors(wrist,at)
  const d=clamp(line.length(),Math.abs(l-r)+.03,(l+r)*.9995);line.normalize()
  const u=(l*l+d*d-r*r)/(2*d)
  pole.copy(bend).addScaledVector(line,-bend.dot(line)).normalize()
  elbow.copy(at).addScaledVector(line,u).addScaledVector(pole,Math.sqrt(Math.max(0,l*l-u*u)))
  const reached=along.copy(at).addScaledVector(line,d)
  orient(arm,hinge.crossVectors(pole,line),y.subVectors(elbow,at))
  orient(fore,hinge,y.subVectors(reached,elbow))
  // No wrist folds further than this. Beyond it the hand follows the forearm.
  y.subVectors(reached,elbow).normalize();tip.copy(fingers).normalize()
  const fold=Math.acos(clamp(y.dot(tip),-1,1))
  if(fold>mostFold&&fold<3.1)tip.multiplyScalar(Math.sin(mostFold)).addScaledVector(y,Math.sin(fold-mostFold)).normalize()
  orient(hand,hinge.copy(palm).multiplyScalar(-side),tip)
  // The skin wrings at the wrist unless the whole arm turns with the palm.
  twist.set(0,hand.quaternion.y,0,hand.quaternion.w).normalize()
  share.slerpQuaternions(still,twist,.84);fore.quaternion.multiply(share);hand.quaternion.premultiply(share.invert())
  if(roll){share.slerpQuaternions(still,twist,roll);arm.quaternion.multiply(share);fore.quaternion.premultiply(share.invert())}
  if(weight<1)for(const [i,b] of bones.entries())b.quaternion.copy(saved[i].slerp(b.quaternion,weight))
}
// Fingers of a resting hand, from flat (0) to a loose grip (1).
export function restFingers(root,side,curl,weight=1){
  for(const digit of limbsOf(root)[side>0?1:0][2].children){
    if(!digit.isBone)continue
    const thumb=digit.name.endsWith('Digit4')
    digit.quaternion.slerp(turn.setFromAxisAngle(z.set(0,0,1),side*(thumb?.12:curl*(.9+.08*Number(digit.name.slice(-1))))),weight)
  }
}
