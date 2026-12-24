import {MathUtils} from 'three'
import {crowdStudent} from '../avatar/avatar-runtime.js'
import {footwork} from './avatar-gait.js'

const {smoothstep}=MathUtils

// A person on the ground rests on the back or on the pack, not inside the paving.
const restHeight=.128,packHeight=.292

export function expression(face,name,value){
  const i=face?.morphTargetDictionary?.[name]
  if(i!==undefined)face.morphTargetInfluences[i]=value
}

// Capture the neutral feet before parenting the rig under a rotated scene node.
// The pose sampler works in model space. Foot locks use the actor's world anchor.
export function npcStudent(){
  const skin=crowdStudent()
  if(!skin)return null
  const {root}=skin,at=name=>root.getObjectByName(name)
  const frame={getObjectByName:at},feet=footwork(frame,at,skin.player),head=at('Skull'),chest=at('Chest')
  const faces=[at('FaceM'),at('FaceF')]
  const pelvis=at('Pelvis'),arms=['L','R'].map((k,i)=>({s:i?1:-1,upper:at(k+'Arm'),lower:at(k+'Forearm')}))
  let last=-Infinity,owner,previousYaw=0,turn=0,seed=0
  function update(p,t,tint,detail,anchor=root,floor){
    const dt=t-last,fresh=owner!==p.id||dt<0||dt>.25
    if(fresh){
      seed=(p.appearance?.face??p.style)*.819+p.style*.163
      owner=p.id;previousYaw=anchor.rotation.y;turn=0;feet.reset()
    }else if(dt>0){
      const yaw=anchor.rotation.y-previousYaw
      turn=MathUtils.clamp(Math.atan2(Math.sin(yaw),Math.cos(yaw))/Math.max(dt,.016),-4,4)
      previousYaw=anchor.rotation.y
    }
    last=t
    if(p.down&&p.flight&&!fresh)p.flight.capture(root)
    skin.update(p,t,tint,detail)
    if(p.down&&p.flight){
      feet.reset();p.flight.apply(root)
      expression(faces[Number(p.appearance?.female??!!(p.style%2))],'Startle',1-smoothstep(p.flight.elapsed,.1,.68))
      if(!detail)root.userData.correctClothing?.()
      return
    }
    if(p.down)pelvis.position.y=Math.max(p.appearance?.bag?packHeight:restHeight,pelvis.position.y)
    // A near miss: hands fly up and the shoulders turn while the legs get clear.
    const fright=p.down||p.riding||p.seat?0:smoothstep(p.alarm??0,.05,.8)
    if(fright){
      for(const {s,upper,lower} of arms){
        upper.rotateX(fright*(.62+.10*s));upper.rotateZ(fright*s*.30);lower.rotateX(fright*(.88-.12*s))
      }
      chest.rotateX(-.10*fright)
    }
    if(detail){feet.reset();return}
    const face=faces[Number(p.appearance?.female??!!(p.style%2))]
    const k=t+seed
    const idle=1-smoothstep(p.speed,.04,1.1),beat=Math.sin(k*1.31)
    expression(face,'Brow',.07+.05*beat+(p.chat?.22:0))
    expression(face,'Pant',smoothstep(p.speed,2.3,4.2)*(.35+.14*beat))
    expression(face,'Startle',p.down?1-smoothstep(t-p.fell,.1,.68):.9*fright)
    head.rotateY(.055*turn+.082*idle*Math.sin(k*.81))
    chest.rotateZ(.018*turn+.012*idle*beat)
    if(!p.seat&&!p.riding&&!p.down){
      // The solver only reads position and yaw. A named resident has a separate parent.
      frame.position=anchor.position;frame.rotation=anchor.rotation
      feet.update(p.posePhase,p.speed,anchor.scale.y,smoothstep(p.speed,.04,.78),floor,false,1,0,fresh?0:dt,p.air||0)
    }else feet.reset()
    root.userData.correctClothing?.()
  }
  return {root,update}
}
