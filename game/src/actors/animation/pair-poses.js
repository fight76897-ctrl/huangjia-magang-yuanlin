// Things two people do together. Arms and legs are aimed from the way each body
// faces, so they sit on top of whatever clip is playing. Role "a" asked, role
// "b" agreed; in a princess carry "a" does the carrying.
import * as T from 'three'
import {aimArm,aimBone,tilt} from './upper-body.js'

const {smoothstep}=T.MathUtils
// time: how long it lasts (0: until someone ends it). gap: how far apart they stand.
export const pairActs={
  shake:{label:'握手',time:2.6,gap:.88},
  hug:{label:'拥抱',time:3.4,gap:.34},
  carry:{label:'公主抱',time:0,gap:.7},
  kiss:{label:'亲亲',time:3,gap:.38}
}

export function pairPose(model,root,act,role,age){
  const spec=pairActs[act]
  if(!model||!spec)return
  const end=spec.time||Infinity,w=smoothstep(age,0,.35)*(1-smoothstep(age,end-.35,end))
  if(w<=0)return
  if(act==='shake'){
    const pump=age>.45&&age<end-.45?.18*Math.sin(age*15):0
    tilt(model,root,'Chest',.07,0,w)
    aimArm(model,root,'R',[.55,-.12,-.83],[.85,-.55,.02+pump],w)
  }else if(act==='hug'){
    // One goes over the shoulders and one round the waist, so arms do not cross.
    const high=role==='a'
    tilt(model,root,'Chest',.13,0,w);tilt(model,root,'Skull',.06,.3,w)
    for(const side of ['L','R'])aimArm(model,root,side,[.78,.46,high?-.2:-.62],[.55,-.85,high?-.12:.04],w)
  }else if(act==='kiss'){
    const near=smoothstep(age,.4,.95)*(1-smoothstep(age,end-.8,end-.25))
    tilt(model,root,'Chest',.2*near,0,w);tilt(model,root,'Skull',.1*near,.24*near,w)
    for(const side of ['L','R']){
      if(role==='a')aimArm(model,root,side,[.75,.14,-.62],[.75,-.3,.5],w)
      else aimArm(model,root,side,[.55,.24,-.8],[.9,-.4,-.05],w)
    }
  }else if(act==='carry'&&role==='a'){
    tilt(model,root,'Chest',-.07,0,w)
    for(const side of ['L','R'])aimArm(model,root,side,[.3,.3,-.9],[.97,-.1,.18],w)
  }
}

const X=new T.Vector3(),Y=new T.Vector3(),Z=new T.Vector3(),M=new T.Matrix4()
// The hips rest just in front of the carrier's chest, the head end a little higher.
const rise=.22,hips=1.04,legs=.9
export const cradleHeight=hips-legs*rise
// Lay a body across the carrier's arms: face up, head to the carrier's right.
export function lieInArms(root,at,ry){
  const fx=-Math.sin(ry),fz=-Math.cos(ry),rx=Math.cos(ry),rz=-Math.sin(ry)
  Y.set(rx,0,rz).multiplyScalar(Math.sqrt(1-rise*rise)).setY(rise)
  Z.set(0,-1,0).addScaledVector(Y,Y.y).normalize();X.crossVectors(Y,Z)
  root.quaternion.setFromRotationMatrix(M.makeBasis(X,Y,Z))
  root.position.set(at.x+fx*.34-rx*.1,at.y+hips,at.z+fz*.34-rz*.1).addScaledVector(Y,-legs)
}
// Head up, knees over one arm, an arm round the carrier's neck. Call after animate().
export function carriedPose(model,ry){
  if(!model)return
  const fx=-Math.sin(ry),fz=-Math.cos(ry),rx=Math.cos(ry),rz=-Math.sin(ry)
  // forward and right of the carrier, and up
  const aim=(name,child,f,r,u)=>aimBone(model,name,child,fx*f+rx*r,u,fz*f+rz*r)
  aim('Spine','Chest',0,.8,.6);aim('Chest','Neck',0,.72,.7);aim('Neck','Skull',-.2,.45,.87)
  aim('LArm','LForearm',-.55,-.5,.65);aim('LForearm','LPalm',-.45,-.85,.2)
  aim('RArm','RForearm',.35,-.75,-.3);aim('RForearm','RPalm',-.5,-.65,.1)
  for(const k of ['L','R']){
    aim(k+'Thigh',k+'Shin',0,-.85,.5)
    aim(k+'Shin',k+'Ankle',.1,-.35,-.9)
  }
}
