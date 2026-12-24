import * as T from 'three'
import {bounds,fields,ground} from '../../world/map/layout.js'
import {basketball,basketballRadius as radius} from '../../shared/utils/basketball.js'
import {npcStudent} from '../animation/npc-motion.js'
import {gaitPhase} from '../animation/avatar-gait.js'
import {fingerPose} from '../rig/fingers.js'

const {clamp,smoothstep,lerp}=T.MathUtils
const court=bounds(fields.find(f=>f.id===1580045778).ring)
// Leave the default basketball viewpoint's centre line clear for the player.
const x=court.x+1.48,z=court.top+4.5,half=2.24,passTime=.64,loop=13
const vec=()=>new T.Vector3(),up=new T.Vector3(0,1,0)
const shoulder=vec(),elbow=vec(),axis=vec(),pole=vec(),target=vec(),direction=vec()
const rotation=new T.Quaternion(),parent=new T.Quaternion(),world=new T.Quaternion()

function aim(bone,from,to,weight){
  bone.getWorldQuaternion(world)
  direction.copy(up).applyQuaternion(world)
  rotation.setFromUnitVectors(direction,axis.subVectors(to,from).normalize()).multiply(world)
  bone.parent.getWorldQuaternion(parent).invert()
  bone.quaternion.slerp(rotation.premultiply(parent),weight)
}

// Solve to the wrist, leaving the palm pad between the wrist and contact point.
function reach(hand,dir,weight,orientation){
  if(!weight)return
  const {arm,fore,palm,side}=hand
  arm.getWorldPosition(shoulder)
  axis.subVectors(target,shoulder)
  const a=fore.position.length(),b=palm.position.length(),d=clamp(axis.length(),.05,a+b-.0001)
  const along=(a*a+d*d-b*b)/(2*d)
  axis.normalize();pole.set(-dir*.2,-1,side*dir*.56)
  pole.addScaledVector(axis,-pole.dot(axis)).normalize()
  elbow.copy(shoulder).addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)))
  aim(arm,shoulder,elbow,weight);aim(fore,elbow,target,weight)
  fore.getWorldQuaternion(parent).invert()
  palm.quaternion.slerp(parent.multiply(orientation),weight)
  for(const digit of palm.children)if(digit.isBone)digit.quaternion.slerp(hand.open,weight)
}

function teammate(group,index){
  const skin=npcStudent(),root=skin.root,at=name=>root.getObjectByName(name)
  const dir=index===0?1:-1,rest=index===2,id=920+index
  const p={id,style:id,carry:-1,speed:0,look:0,posePhase:0,seat:rest,
    appearance:{female:index===1,hair:index+1,layer:4,lower:2,bag:null,face:id%21,accessories:[]}}
  root.name=rest?'CourtSpectator':`CourtPasser_${index}`
  group.add(root);root.rotation.y=-dir*Math.PI/2
  const hands=['L','R'].map((key,i)=>({arm:at(key+'Arm'),fore:at(key+'Forearm'),palm:at(key+'Palm'),
    side:i?1:-1,open:new T.Quaternion()}))
  const fingers=fingerPose(root),head=at('Skull')
  const grip=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(
    new T.Vector3(0,0,dir),new T.Vector3(dir,0,0),up))
  // Fan the thumbs out and tip the fingertips back from the contact plane.
  const slap=new T.Quaternion().setFromEuler(new T.Euler(0,Math.PI+dir*.56,-dir*.15,'YXZ'))
  const shirt=[0x21797c,0xed7848,0x4760a2][index]
  function pose(t,range,px,pz,velocity){
    const pos=root.position
    if(p.range!=null)p.posePhase+=Math.sign(velocity)*gaitPhase(Math.min(.2,Math.abs(px-pos.x)),Math.abs(velocity))
    pos.set(px,ground(px,pz),pz)
    p.speed=Math.abs(velocity);p.range=range
    skin.update(p,t,shirt,range>16?1:0,root,ground)
    if(rest){head.rotateY(.21+.14*Math.sin(t*1.57));head.rotateX(.09+.044*Math.sin(t*2.7))}
  }
  function play(hold,high,meet,tuck,anchor){
    for(const hand of hands){
      const free=hand.side===dir
      const weight=hold*(free?1-tuck:1)
      // Her hands are slimmer than his, so the palms start closer to the ball.
      // Support the rear hemisphere so an ascending pass clears both thumbs.
      target.copy(anchor);target.x-=dir*.138;target.z+=hand.side*dir*(radius+(index===1?.0376:.0465))
      if(free)target.z+=.12*Math.sin(Math.PI*tuck)
      reach(hand,dir,weight,grip)
      if(free&&high){
        target.set(root.position.x+dir*lerp(.239,.4538,meet),1.56+.046*meet,z+.18)
        reach(hand,dir,high,slap)
      }
    }
    fingers();root.userData.correctClothing?.()
  }
  return {root,pose,play,hands,dir}
}

function sideline(group){
  const box=new T.BoxGeometry(),seat=new T.MeshStandardMaterial({color:0x30756c,roughness:.84})
  for(const side of [-1,1]){
    const plank=new T.Mesh(box,seat),support=new T.Mesh(box,seat)
    plank.scale.set(.18,.055,1.86);support.scale.set(.32,.42,.075)
    plank.position.set(court.right+.58+side*.099,.44,z+.94)
    support.position.set(court.right+.58,.21,z+.94+side*.69)
    group.add(plank,support)
  }
}

// Construct after prepareAvatar(). The full cast is allocated on the first nearby visit.
export function courtFriends(scene){
  const group=new T.Group(),people=[],anchors=[vec(),vec()]
  group.name='CourtFriends';group.visible=false;scene.add(group)
  let ball,started,phase='off',owner=null
  function update(t,dt,state){
    const eye=state.crowdFocus??state.pos,hour=state.hour??10.5
    const range=Math.hypot(eye.x-x,eye.z-z)
    const rain=state.raining??[2,4,5,7].includes(state.weather)
    const open=hour>=6.5&&hour<12||hour>=15.5&&hour<21
    group.visible=open&&!rain&&!state.inside&&!state.quiet&&state.crowdDensity!==0&&state.quality!==0&&
      range<(state.quality===1?27:43)+(group.visible?3:0)
    if(!group.visible){phase='off';started=undefined;owner=null;return}
    if(state.paused)return
    if(!ball){
      ball=basketball();ball.name='CourtPracticeBall';group.add(ball)
      sideline(group)
      for(let i=0;i<3;i++)people.push(teammate(group,i))
    }
    started??=t
    const u=T.MathUtils.euclideanModulo(t-started,loop)
    const approach=smoothstep(u,8.18,9.98)-smoothstep(u,10.69,12.64)
    const tuck=smoothstep(u,8,8.44)-smoothstep(u,12.46,13)
    // Raise before stepping in and step apart before lowering the arms.
    const high=smoothstep(u,9.08,9.65)-smoothstep(u,11.01,11.58)
    const meet=smoothstep(u,10,10.19)-smoothstep(u,10.34,10.52)
    const span=lerp(half,.474,approach)
    const slot=Math.floor(u/2),beat=u<8?u%2:0,from=u<8?slot%2:0,to=1-from
    const f=clamp((beat-.68)/passTime,0,1)
    const extend=smoothstep(beat,.4,.68)-smoothstep(beat,1.32,1.62)
    owner=f===0?from:f===1?to:null
    phase=meet===1?'highFive':high?'raise':approach?'walk':owner==null?'pass':'hold'
    for(let i=0;i<2;i++){
      const person=people[i],dir=person.dir,px=x-dir*span
      const velocity=dt>0&&approach>0&&approach<1?clamp(dir*(px-person.root.position.x)/dt,-1.65,1.65):0
      person.pose(t,range,px,z,velocity)
      anchors[i].set(px+dir*(.34+.15*extend-.09*tuck),1.19+.094*extend-.11*tuck,z-.29*tuck)
      const hold=i===from?1-smoothstep(beat,.84,1.32):smoothstep(beat,.64,1.22)
      person.play(hold,high,meet,tuck,anchors[i])
    }
    ball.position.lerpVectors(anchors[from],anchors[to],f)
    ball.position.y+=.5*9.81*passTime*passTime*f*(1-f)
    ball.rotation.z=(from?1:-1)*Math.PI*2*f
    people[2].pose(t,range,court.right+.58,z+.94,0)
  }
  return {group,people,update,get ball(){return ball},get phase(){return phase},get owner(){return owner}}
}
