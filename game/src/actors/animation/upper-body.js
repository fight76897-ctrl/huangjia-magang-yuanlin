// Arm poses laid over whatever clip or rig the avatar is playing. Directions are
// given in world space, so they do not depend on the skeleton's bind axes.
import * as T from 'three'

const {smoothstep}=T.MathUtils
export const punchTime=.38
export const punchStrike=.125 // first frame at full reach
export const punchCooldown=.44,punchBuffer=.1

export function punchPhase(age){
  if(!(age>=0&&age<punchTime))return null
  return {w:smoothstep(age,0,.055)*(1-smoothstep(age,.25,punchTime)),
    k:smoothstep(age,.045,punchStrike)*(1-smoothstep(age,.185,.32))}
}

const up=new T.Vector3(0,1,0),ahead=new T.Vector3(),right=new T.Vector3()
const a=new T.Vector3(),from=new T.Vector3(),dir=new T.Vector3(),other=new T.Vector3()
const turn=new T.Quaternion(),parent=new T.Quaternion(),still=new T.Quaternion()
const boneCache=new WeakMap()

function getBone(model,name){
  let map=boneCache.get(model)
  if(!map){map=new Map();boneCache.set(model,map)}
  let bone=map.get(name)
  if(bone===undefined){bone=model.getObjectByName(name)||null;map.set(name,bone)}
  return bone
}

function apply(bone,weight){
  turn.slerp(still,1-weight)
  bone.parent.getWorldQuaternion(parent)
  bone.quaternion.premultiply(parent).premultiply(turn).premultiply(parent.invert())
  bone.updateWorldMatrix(false,true)
}
// Swing a bone so that it points from its joint along "dir".
function point(bone,child,direction,weight){
  if(!bone||!child)return
  bone.updateWorldMatrix(true,false)
  child.updateWorldMatrix(child.parent!==bone,false)
  from.setFromMatrixPosition(child.matrixWorld).sub(a.setFromMatrixPosition(bone.matrixWorld)).normalize()
  turn.setFromUnitVectors(from,direction)
  apply(bone,weight)
}
const mix=(out,f,r,u)=>out.set(0,0,0).addScaledVector(ahead,f).addScaledVector(right,r).addScaledVector(up,u)
function face(root){
  const ry=root.rotation.y
  ahead.set(-Math.sin(ry),0,-Math.cos(ry));right.set(Math.cos(ry),0,-Math.sin(ry))
}

// Point one bone of a posed model along a direction given in world space.
export function aimBone(model,name,child,x,y,z,w=1){
  const bone=getBone(model,name),end=getBone(model,child)
  if(bone&&end&&w>0)point(bone,end,other.set(x,y,z).normalize(),w)
}
// Upper arm and forearm as the body sees them: [forward, outward, up].
export function aimArm(model,root,side,upper,lower,w=1){
  face(root)
  const out=side==='R'?1:-1
  mix(dir,upper[0],upper[1]*out,upper[2])
  aimBone(model,side+'Arm',side+'Forearm',dir.x,dir.y,dir.z,w)
  mix(dir,lower[0],lower[1]*out,lower[2])
  aimBone(model,side+'Forearm',side+'Palm',dir.x,dir.y,dir.z,w)
}
// Bow forward by "pitch" and lean to the body's right by "roll".
export function tilt(model,root,name,pitch,roll=0,w=1){
  const bone=getBone(model,name)
  if(!bone||w<=0)return
  face(root);bone.updateWorldMatrix(true,false)
  turn.setFromAxisAngle(right,-pitch);apply(bone,w)
  if(roll){turn.setFromAxisAngle(ahead,roll);apply(bone,w)}
}

// side is 'R' or 'L'; w blends the whole guard in, k extends the punching arm.
export function punchPose(model,root,side,w,k){
  if(!model||w<=0)return
  face(root)
  const chest=getBone(model,'Chest')
  if(chest){
    chest.updateWorldMatrix(true,false)
    turn.setFromAxisAngle(up,(side==='R'?1:-1)*.38*k)
    apply(chest,w)
  }
  for(const s of ['R','L']){
    const out=s==='R'?1:-1,reach=s===side?k:0
    const arm=getBone(model,s+'Arm'),fore=getBone(model,s+'Forearm'),palm=getBone(model,s+'Palm')
    mix(dir,.35,.3*out,-.85).lerp(mix(other,1,-.1*out,-.06),reach).normalize()
    point(arm,fore,dir,w)
    mix(dir,.5,-.28*out,.85).lerp(mix(other,1,-.18*out,.04),reach).normalize()
    point(fore,palm,dir,w)
  }
}

// Two hands on a water gun held at the chest.
export function gunPose(model,root,pitch=0,w=1){
  if(!model||w<=0)return
  face(root)
  const lift=Math.sin(pitch)
  const set=(s,upper,lower)=>{
    const arm=getBone(model,s+'Arm'),fore=getBone(model,s+'Forearm'),palm=getBone(model,s+'Palm')
    point(arm,fore,mix(dir,...upper).normalize(),w)
    point(fore,palm,mix(dir,...lower).normalize(),w)
  }
  set('R',[.45,.2,-.8],[1,-.08,lift+.08])
  set('L',[.8,-.05,-.55],[.8,.55,lift+.12])
}
