import {Quaternion,Vector3} from 'three'

const v=()=>new Vector3(),hip=v(),knee=v(),ankle=v(),thighTo=v(),shinTo=v(),reach=v(),bend=v(),next=v(),a=v(),b=v()
const pelvisQ=new Quaternion(),thighQ=new Quaternion(),shinQ=new Quaternion(),ankleQ=new Quaternion(),turn=new Quaternion()
const seated=.562

// A bench has one height, people do not. Keep the hips on the seat and the
// shoes on the ground for a body scaled by `k`: the knees open or close instead.
export function seatFit(root,k,amount=1){
  const at=n=>root.getObjectByName(n),pelvis=at('Pelvis'),lift=(1/k-1)*seated*amount
  if(Math.abs(lift)<.001)return
  pelvisQ.copy(pelvis.quaternion)
  for(const side of 'LR'){
    const thigh=at(side+'Thigh'),shin=at(side+'Shin'),foot=at(side+'Ankle')
    hip.copy(thigh.position).applyQuaternion(pelvisQ).add(pelvis.position)
    thighQ.copy(pelvisQ).multiply(thigh.quaternion);knee.copy(shin.position).applyQuaternion(thighQ).add(hip)
    shinQ.copy(thighQ).multiply(shin.quaternion);ankle.copy(foot.position).applyQuaternion(shinQ).add(knee)
    ankleQ.copy(shinQ).multiply(foot.quaternion)
    thighTo.subVectors(knee,hip);shinTo.subVectors(ankle,knee)
    const l=thighTo.length(),r=shinTo.length()
    hip.y+=lift;reach.subVectors(ankle,hip)
    const d=Math.min(l+r-.0005,Math.max(.05,reach.length()));reach.normalize()
    bend.subVectors(knee,hip);bend.addScaledVector(reach,-bend.dot(reach)).normalize()
    const along=(l*l+d*d-r*r)/(2*d)
    next.copy(hip).addScaledVector(reach,along).addScaledVector(bend,Math.sqrt(Math.max(0,l*l-along*along)))
    turn.setFromUnitVectors(a.copy(thighTo).normalize(),b.subVectors(next,hip).normalize());thighQ.premultiply(turn)
    turn.setFromUnitVectors(a.copy(shinTo).normalize(),b.copy(hip).addScaledVector(reach,d).sub(next).normalize());shinQ.premultiply(turn)
    thigh.quaternion.copy(pelvisQ).invert().multiply(thighQ)
    shin.quaternion.copy(thighQ).invert().multiply(shinQ)
    foot.quaternion.copy(shinQ).invert().multiply(ankleQ)
  }
  pelvis.position.y+=lift
}
