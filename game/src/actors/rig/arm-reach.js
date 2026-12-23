// Solve an arm on the skeleton of a student, after the clips have played. Used
// for rackets, balls and the phone, wherever a hand has to be at a point.
import * as T from 'three'

const {clamp}=T.MathUtils
const basis=new T.Matrix4(),q=new T.Quaternion(),p=new T.Vector3(),one=new T.Vector3(),yaw=new T.Quaternion(),parent=new T.Quaternion()
const shoulder=new T.Vector3(),dir=new T.Vector3(),bend=new T.Vector3(),elbow=new T.Vector3(),hinge=new T.Vector3(),third=new T.Vector3(),wrist=new T.Vector3(),down=new T.Vector3(),upper=new T.Vector3()
const upperLength=.307,foreLength=.276

// Bind rotation of every arm bone in the frame of the model.
function bindings(model){
  let skin
  model.traverse(o=>{if(!skin&&o.isSkinnedMesh)skin=o})
  const {bones,boneInverses}=skin.skeleton,rest=new Map()
  for(const side of 'LR')for(const part of ['Arm','Forearm','Palm']){
    const bone=model.getObjectByName(side+part),r=new T.Quaternion()
    boneInverses[bones.indexOf(bone)].clone().invert().decompose(p,r,one);rest.set(side+part,{bone,r})
  }
  return rest
}
export function armReach(root,model){
  const rest=bindings(model),fore={L:new T.Vector3(),R:new T.Vector3()}
  const hands=['ArmsM','ArmsF','HandsM','HandsF'].map(n=>model.getObjectByName(n)).filter(Boolean)
  // Basis of the bone in the world: hinge, up the bone, and the third axis.
  function turn(name,h,y,z,weight=1){
    const {bone,r}=rest.get(name)
    q.setFromRotationMatrix(basis.makeBasis(h,y,z)).multiply(r).premultiply(bone.parent.getWorldQuaternion(parent).invert())
    if(weight<1)bone.quaternion.slerp(q,weight);else bone.quaternion.copy(q)
    bone.updateWorldMatrix(false,false)
  }
  return {hands,fore,
    joint:(name,out)=>rest.get(name).bone.getWorldPosition(out),
    // Wrist to a world point. `pole` says where the elbow should go. Returns where the wrist really is.
    reach(side,target,pole,weight=1){
      const scale=model.scale.x,u=upperLength*scale,f=foreLength*scale
      rest.get(side+'Arm').bone.getWorldPosition(shoulder)
      dir.subVectors(target,shoulder)
      const d=clamp(dir.length(),Math.abs(u-f)+.03,(u+f)*.998);dir.normalize()
      const a=(u*u-f*f+d*d)/(2*d),h=Math.sqrt(Math.max(0,u*u-a*a))
      bend.copy(pole).addScaledVector(dir,-pole.dot(dir)).normalize()
      elbow.copy(shoulder).addScaledVector(dir,a).addScaledVector(bend,h)
      wrist.copy(shoulder).addScaledVector(dir,d)
      upper.subVectors(elbow,shoulder).normalize();fore[side].subVectors(wrist,elbow).normalize()
      hinge.crossVectors(upper,fore[side])
      if(hinge.lengthSq()<1e-6)hinge.set(1,0,0).applyQuaternion(root.getWorldQuaternion(yaw))
      hinge.normalize()
      for(const [name,d] of [[side+'Arm',upper],[side+'Forearm',fore[side]]]){down.copy(d).negate();turn(name,hinge,down,third.crossVectors(hinge,down),weight)}
      return wrist
    },
    // Fingers along `f`, the thumb towards `t`.
    palm(side,t,f,weight=1){
      const z=third.copy(t).normalize().negate()
      down.copy(f).addScaledVector(z,-f.dot(z)).normalize().negate()
      turn(side+'Palm',hinge.crossVectors(down,z),down,z,weight)
    },
    fist(on){for(const m of hands){const i=m.morphTargetDictionary?.Handle;if(i!==undefined)m.morphTargetInfluences[i]=on}}}
}
