// How a passenger sits. The desk-chair pose the classrooms use put feet under the
// floor of a car and legs inside the hull of the tank, so every seat has its own.
// Targets are in the passenger's frame: forward is -Z, the hips are over the
// origin, and the avatar copies these joints when it draws.
import * as T from 'three'
import {upper,fore} from '../../actors/avatar/avatar-student.js'
import {thigh,shin,pedalX} from '../../vehicles/bicycle/cycling.js'

const {clamp}=T.MathUtils
const u=new T.Vector3(),v=new T.Vector3(),t=new T.Vector3(),s=new T.Vector3(),w=new T.Vector3()
const x=new T.Vector3(),y=new T.Vector3(),z=new T.Vector3(),basis=new T.Matrix4()
const origin=new T.Vector3(),goal=new T.Vector3(),pole=new T.Vector3()
const inverse=new T.Quaternion(),flat=new T.Quaternion()

// ankle: where each ankle goes. knee: which way the knees point. hands: a point,
// or "lap" to rest them on the thighs. x values are mirrored for the two sides.
export const poses={
  car:{hip:.575,lean:.08,head:-.07,ankle:[.13,.385,-.5],knee:[.16,1,-.4],hands:'lap',elbow:[.7,-.4,.6]},
  carRear:{hip:.575,lean:.01,head:-.02,ankle:[.11,.385,-.3],knee:[.2,1,-.6],hands:'lap',elbow:[.6,-.4,.7]},
  // Knees apart around the driver, feet on the rear pegs, hands on the driver's waist.
  pillion:{hip:.855,lean:-.06,head:.04,ankle:[.245,.47,-.11],knee:[1,.25,-.85],hands:[.215,1.0,-.2],elbow:[1,-.25,.55]},
  // Sat on the back edge of the deck, shins hanging clear of the hull.
  deck:{hip:.575,lean:.07,head:-.06,ankle:[.13,.2,-.47],knee:[.14,.6,-1],hands:'lap',elbow:[.7,-.4,.6]},
  // Waist deep in the hatch, forearms on the rim. The legs are inside the turret.
  hatch:{lean:-.07,head:.05,hands:[.17,1.07,-.27],elbow:[1,-.35,.25]}
}

const rigs=new WeakMap()
function rigOf(root){
  let rig=rigs.get(root)
  if(!rig){
    const frame=root.getObjectByName('RiderFrame'),body=frame.getObjectByName('Torso')
    const at=name=>frame.getObjectByName(name)
    rig={body,head:body.getObjectByName('Head'),limbs:[-1,1].map(side=>{
      const p=side<0?'Left':'Right'
      return {side,arm:at(p+'Shoulder'),elbow:at(p+'Elbow'),hand:at(p+'Hand'),leg:at(p+'Hip'),knee:at(p+'Knee'),foot:at(p+'Foot')}
    })}
    rigs.set(root,rig)
  }
  return rig
}

// Aim a two-bone limb whose bones hang down their local -Y. The middle joint is
// pushed towards "pole". flex is 1 for an elbow and -1 for a knee. Writes the
// upper bone's rotation, in the frame of "from" and "to", into "out".
function solve(from,to,towards,first,second,flex,lower,out){
  u.subVectors(to,from)
  const d=clamp(u.length(),Math.abs(first-second)+.002,first+second-.002)
  u.normalize()
  v.copy(towards).addScaledVector(u,-towards.dot(u)).normalize()
  const cos=clamp((first*first+d*d-second*second)/(2*first*d),-1,1)
  t.copy(u).multiplyScalar(cos).addScaledVector(v,Math.sqrt(1-cos*cos))
  s.copy(u).multiplyScalar(d).addScaledVector(t,-first).normalize()
  const bend=Math.acos(clamp(s.dot(t),-1,1))
  w.copy(s).addScaledVector(t,-s.dot(t))
  if(w.lengthSq()<1e-10)w.copy(v).negate()
  w.normalize()
  y.copy(t).negate();z.copy(w).multiplyScalar(flex<0?1:-1);x.crossVectors(y,z)
  lower.rotation.set(flex*bend,0,0)
  return out.setFromRotationMatrix(basis.makeBasis(x,y,z))
}

// Call after animate(), which would otherwise overwrite every joint set here.
export function sitPose(root,name){
  const pose=poses[name]
  if(!pose)return
  const {body,head,limbs}=rigOf(root)
  if(pose.hip)body.position.set(0,pose.hip-.01,0)
  else body.position.z=0
  body.rotation.set(pose.lean,0,0)
  head.rotation.set(pose.head,head.rotation.y,0)
  for(const limb of limbs){
    const {side,arm,elbow,hand,leg,knee,foot}=limb
    // Hands resting on a lap lie open; around a waist or a hatch rim they hold on.
    hand.children[0].visible=pose.hands!=='lap'
    if(pose.ankle){
      leg.position.set(pedalX*side,pose.hip,0)
      goal.set(pose.ankle[0]*side,pose.ankle[1],pose.ankle[2])
      pole.set(pose.knee[0]*side,pose.knee[1],pose.knee[2])
      solve(leg.position,goal,pole,thigh,shin,-1,knee,leg.quaternion)
      foot.quaternion.copy(leg.quaternion).multiply(knee.quaternion).invert().multiply(flat)
    }else{
      leg.position.z=0;leg.rotation.set(0,0,0);knee.rotation.x=0;foot.rotation.x=0
    }
    origin.copy(arm.position).applyQuaternion(body.quaternion).add(body.position)
    if(pose.hands==='lap'){
      // Two thirds of the way down the thigh, on top of it.
      goal.set(0,-thigh*.64,0).applyQuaternion(leg.quaternion).add(leg.position)
      goal.y+=.085;goal.x+=.012*side
    }else goal.set(pose.hands[0]*side,pose.hands[1],pose.hands[2])
    pole.set(pose.elbow[0]*side,pose.elbow[1],pose.elbow[2])
    solve(origin,goal,pole,upper,fore,1,elbow,arm.quaternion)
    arm.quaternion.premultiply(inverse.copy(body.quaternion).invert())
  }
}
