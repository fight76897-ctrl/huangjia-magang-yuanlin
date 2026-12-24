// Hold a racket: the handle lies in the palm, the fingers close around it, and
// the wrist looks for the angle that a real one would take.
import {MathUtils,Quaternion,Vector3} from 'three'
import {armHold,limbsOf} from './arm-hold.js'

const {clamp}=MathUtils,v=()=>new Vector3()
// From the wrist to the middle of the closed fist: along the hand and out of the palm.
const fist={along:.072,out:.025}
const p0=v(),p=v(),m=v(),best={m:v(),p:v()},fore=v(),a=v(),b=v(),shaft=v(),face=v(),side=v(),wrist=v()
const spin=new Quaternion(),still=new Quaternion()

export function racketGrip(model,k=()=>model.scale.y){
  const [,elbowBone,palmBone]=limbsOf(model)[1],held=v()
  let known=false
  // Handle in the hand, `tilt` out of square: how far the racket leans along the
  // fingers. Returns how well the hand continues the forearm, 1 is straight.
  function hand(normal){
    p0.crossVectors(normal,shaft)
    const tilt=clamp(Math.atan2(fore.dot(shaft),fore.dot(p0)),-.2,.82)
    p.copy(p0).multiplyScalar(Math.cos(tilt)).addScaledVector(shaft,Math.sin(tilt))
    return p.dot(fore)
  }
  function choose(strict,dt){
    // The strings face the net. The palm looks the same way in a forehand and the
    // other way in a backhand. Between strokes the hand may turn as it likes.
    side.copy(face).addScaledVector(shaft,-face.dot(shaft))
    const flat=side.length()
    if(known){held.addScaledVector(shaft,-held.dot(shaft));if(held.length()<.05)known=false;else held.normalize()}
    let top=-9
    if(flat>.05)side.divideScalar(flat);else side.copy(known?held:a.set(0,1,0).addScaledVector(shaft,-shaft.y).normalize())
    for(let i=-9;i<9;i++){
      const turn=i*Math.PI/9
      m.copy(side).applyQuaternion(spin.setFromAxisAngle(shaft,turn))
      const off=Math.min(Math.abs(turn),Math.PI-Math.abs(turn))
      const score=hand(m)-(strict*1.4+.06)*off*off*flat-(known?.10*(1-m.dot(held)):0)
      if(score>top){top=score;best.m.copy(m)}
    }
    if(!known||dt<=0){held.copy(best.m);known=true}
    else{
      const angle=Math.atan2(b.crossVectors(held,best.m).dot(shaft),held.dot(best.m))
      held.applyQuaternion(spin.setFromAxisAngle(shaft,angle*(1-Math.exp(-22*dt)))).normalize()
    }
    hand(held);best.p.copy(p)
  }
  return {
    // `at` is the middle of the hand, `direction` the way the racket points, `net`
    // where the strings look. `strict` runs from 0 to 1 towards the hit.
    solve(at,direction,net,bend,strict,dt){
      shaft.copy(direction).normalize();face.copy(net)
      const size=k()
      elbowBone.updateWorldMatrix(true,true)
      fore.subVectors(palmBone.getWorldPosition(a),elbowBone.getWorldPosition(b)).normalize()
      for(let i=0;i<3;i++){
        // The turn of the hand follows in time, the lean of the racket at once.
        if(i){hand(held);best.p.copy(p)}else choose(strict,dt)
        wrist.copy(at).addScaledVector(best.p,-fist.along*size).addScaledVector(held,-fist.out*size)
        armHold(model,1,{wrist,fingers:best.p,palm:held,bend},1,.3)
        elbowBone.updateWorldMatrix(true,true)
        fore.subVectors(palmBone.getWorldPosition(a),elbowBone.getWorldPosition(b)).normalize()
      }
      for(const digit of palmBone.children)if(digit.isBone)digit.quaternion.copy(still)
      palmBone.userData.handle=1
      // Where the fist really is, should the arm be too short.
      return palmBone.getWorldPosition(at).addScaledVector(best.p,fist.along*size).addScaledVector(held,fist.out*size)
    },
    release(){palmBone.userData.handle=0;known=false}
  }
}
