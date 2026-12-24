import {Quaternion,Vector3} from 'three'

const {asin,sin,cos}=Math
const collar=.18746
// Height of the shoulder joint over the root of the collarbone, in metres. The
// takes come from different performers: standing had the shoulders level, the
// walk carried them 6 cm lower, so they fell with the first step. A relaxed
// person has a soft slope from the neck, a little above that of the walk.
export const shoulderDrop=-.038
const line=asin(shoulderDrop/collar)
export const shoulderRest={x:collar*cos(line),y:.377+shoulderDrop}

// How much of the recorded rise and fall about that line is kept.
const upright={
  Idle:.45,Talk:.7,'Seated Idle':1,'Seated Talk':.7,Sit:.6,Wave:.7,
  'Slow Walk':1,Walk:1,'Fast Walk':1,Jog:.9,Run:.8,Sprint:.7,Backward:.9,'Strafe Left':.7,'Strafe Right':.7,
  'Stairs Up':1,'Stairs Down':1,'Stairs Run':.8,'Run Stop':.5,'Hard Stop':.5,'Sprint Start':.5,'Turn Around L':.5,'Turn Around R':.5,
  'Walk Start':1,'Walk Stop':1,'Turn Left':1,'Turn Right':1,Turn:1,Jump:.8,Land:.8,
  Crouch:1,Drive:1,Ride:1,Mount:1,Dismount:1,Lie:1
}
// These begin on the ground and end in the standing pose.
const rising=['Get Up','Rise Prone']

const up=new Vector3(0,1,0),dir=new Vector3(),axis=new Vector3(),collarbone=new Quaternion(),turn=new Quaternion(),inverse=new Quaternion()
const height=q=>asin(Math.max(-1,Math.min(1,dir.copy(up).applyQuaternion(q).normalize().y)))
// Lift the collarbone in its own vertical plane. The arm keeps its direction.
function lift(q,angle){
  dir.copy(up).applyQuaternion(q);axis.crossVectors(dir,up).normalize()
  return turn.setFromAxisAngle(axis,angle)
}

export function levelShoulders(scene,clips){
  for(const side of ['L','R']){
    const bone=scene.getObjectByName(side+'Clavicle'),arm=scene.getObjectByName(side+'Arm')
    for(const clip of clips){
      const a=clip.tracks.find(t=>t.name===side+'Clavicle.quaternion'),b=clip.tracks.find(t=>t.name===side+'Arm.quaternion')
      const keep=upright[clip.name],end=rising.includes(clip.name)
      if(!a||!b||keep===undefined&&!end)continue
      const heights=Array.from(a.times,(_,i)=>height(collarbone.fromArray(a.values,i*4)))
      const mean=heights.reduce((s,h)=>s+h,0)/heights.length,last=heights.at(-1)
      const change=(h,u)=>end?(line-last)*u*u*(3-2*u):line+(h-mean)*keep-h
      const sampler=a.createInterpolant(),q=new Quaternion()
      // Arms first: they need the collarbone as it was recorded.
      for(let i=0;i<b.times.length;i++){
        collarbone.fromArray(sampler.evaluate(b.times[i])).normalize()
        lift(collarbone,change(height(collarbone),b.times[i]/clip.duration))
        inverse.copy(collarbone).invert()
        q.fromArray(b.values,i*4).premultiply(collarbone).premultiply(turn.invert()).premultiply(inverse).normalize().toArray(b.values,i*4)
      }
      for(let i=0;i<a.times.length;i++){
        collarbone.fromArray(a.values,i*4)
        lift(collarbone,change(heights[i],a.times[i]/clip.duration))
        collarbone.premultiply(turn).normalize().toArray(a.values,i*4)
      }
    }
    // Same line at rest, for the poses that are solved instead of recorded.
    collarbone.copy(bone.quaternion);lift(collarbone,line-height(collarbone))
    bone.quaternion.premultiply(turn)
    arm.quaternion.premultiply(collarbone).premultiply(turn.invert()).premultiply(collarbone.invert())
  }
}
