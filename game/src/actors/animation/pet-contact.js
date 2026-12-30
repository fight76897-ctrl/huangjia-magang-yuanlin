import {MathUtils,Matrix4,Quaternion,Vector3} from 'three'
import {solveLeg,soleOffset} from '../../vehicles/bicycle/cycling.js'
import {reach} from './social-poses.js'

const {sin,cos,PI}=Math,{smoothstep,lerp}=MathUtils
const rigs=new WeakMap(),idle={forward:0,lateral:0}
const x=new Vector3(),y=new Vector3(),z=new Vector3(),point=new Vector3(),rest=new Vector3()
const hand=new Quaternion(),base=new Quaternion(),twist=new Quaternion(),basis=new Matrix4()
const pulse=(u,a,b,c,d)=>smoothstep(u,a,b)*(1-smoothstep(u,c,d))

function rigFor(model){
  if(!rigs.has(model)){
    const at=name=>model.getObjectByName(name)
    const legs=['L','R'].map(key=>({side:key==='L'?-1:1,thigh:at(key+'Thigh'),shin:at(key+'Shin'),ankle:at(key+'Ankle')}))
    rigs.set(model,{legs,angles:{},pelvis:at('Pelvis'),spine:at('Spine'),chest:at('Chest'),head:at('Skull'),
      armsF:at('ArmsF'),handsF:at('HandsF'),
      lastPoint:new Vector3(),lastHand:new Quaternion(),fromPoint:new Vector3(),fromHand:new Quaternion()})
  }
  return rigs.get(model)
}

// Sample the authored squat before lowering the reaching shoulder. Re-solve
// the knees to keep both soles planted at the cat's paving height.
function crouch(hero,rig,t,low,look,paw){
  const {player,mixer}=hero.avatar
  hero.animate(t,0,0,false,0,false,false,false,null,idle)
  if(!player.clip)hero.avatar.update(t,0,0,0,null,idle)
  player.begin();player.sample('Crouch',1,.5);mixer.update(0)
  const {legs,angles,pelvis,spine,chest,head}=rig
  pelvis.position.set(0,.423-.064*low-.045*paw+.003*sin(2.6*t),.085)
  solveLeg(pelvis.position.y-soleOffset,pelvis.position.z,0,angles)
  for(const leg of legs){
    leg.thigh.rotation.set(angles.hip-PI,-leg.side*.86,0,'YXZ')
    leg.shin.rotation.x=angles.knee
    leg.ankle.rotation.x=angles.ankle+Math.atan2(soleOffset,.062)
  }
  spine.rotation.set(-.49-.32*low-.08*paw,0,-.028-.21*low-.21*paw,'ZXY')
  chest.rotation.set(-.35-.25*low,-.06,-.05*low)
  head.rotation.set(.14+.25*low-.085*look,-.19+.034*sin(3*t),.075*low)
}

// Palm +Y follows the fingers, -X is the right palm's contact surface.
function orient(){
  y.normalize();z.crossVectors(x,y).normalize();x.crossVectors(y,z)
  hand.setFromRotationMatrix(basis.makeBasis(x,y,z))
}

function place(model,side,curl,back=-.26){
  y.set(0,1,0).applyQuaternion(hand)
  const palm=reach(model,side,point.x,point.y,point.z,y.x,y.y,y.z,1,back)
  base.identity()
  for(let b=palm.parent;b!==model;b=b.parent)base.premultiply(b.quaternion)
  palm.quaternion.copy(base.invert().multiply(hand))
  // Distribute pronation through the forearm, leaving flexion to the wrist.
  twist.set(0,palm.quaternion.y,0,palm.quaternion.w).normalize()
  palm.parent.quaternion.multiply(twist);palm.quaternion.premultiply(twist.invert())
  for(const digit of palm.children)if(digit.isBone){
    digit.rotation.set(0,0,side*(digit.name.endsWith('Digit4')?curl*.64:curl))
  }
}

// Called after the feline mixer. The anchor is in world metres, while head,
// forepaw and prop sockets inherit the individual cat's scale and animation.
export function petContact(hero,cat,t){
  if(!hero.avatar||!cat.pose)return
  const {root}=cat,{model}=hero.avatar,rig=rigFor(model),size=root.scale.x
  const landing=cat.flight||cat.jump,anchor=landing?cat.home:cat.anchor,angle=landing?-PI/2:root.rotation.y
  const offset=.185+.206*size,u=t-cat.start,action=landing?null:cat.action
  hero.root.position.set(anchor.x+.573*cos(angle)+offset*sin(angle),anchor.y,anchor.z+offset*cos(angle)-.573*sin(angle))
  hero.root.rotation.y=angle+PI/2
  const paw=action==='paw'?pulse(u,.38,1,2.22,2.86):0
  const feed=action==='feed'?pulse(u,0,.32,.98,1.54):0
  const pet=action==='pet'?pulse(u,0,.56,3.02,3.6):0
  const play=action==='play'?pulse(u,0,.34,3.85,4.2):0
  const call=action==='call'?pulse(u,0,.45,2.24,2.8):0
  // A second tap can interrupt any gesture. Start the new reach at the last
  // displayed pose without retaining that pose across visits or cat changes.
  if(rig.cat!==cat||t<rig.time||t-rig.time>.25)rig.blendAt=null
  else if(rig.start!==cat.start||rig.action!==action){
    rig.fromPoint.copy(rig.lastPoint);rig.fromHand.copy(rig.lastHand)
    rig.fromLow=rig.low;rig.fromCurl=rig.curl;rig.fromBack=rig.back;rig.fromPaw=rig.paw;rig.blendAt=t
  }
  const mix=rig.blendAt==null?1:smoothstep(t-rig.blendAt,0,.24)
  let low=.35*pet+.88*paw+feed*(.45+.55*smoothstep(u,.2,.82)),back=-.26-.38*feed+.31*paw
  if(mix<1)low=lerp(rig.fromLow,low,mix)
  // Lower the shoulder and keep the elbow back so the palm can support
  // the paw without bending sharply away from the descending forearm.
  rig.paw=mix<1?lerp(rig.fromPaw,paw,mix):paw
  crouch(hero,rig,t,low,call,rig.paw)
  point.set(-.235,.44-.05*low,-.342)
  x.set(0,-1,0);y.set(.32,-.18,-1);orient();place(model,-1,.15)

  rest.set(.266,.46-.045*low,-.343)
  point.copy(rest);x.set(0,1,0);y.set(-.36,-.23,-1);orient()
  const weight=pet+paw+play+feed+call
  let curl=.15
  if(weight){
    const neutral=base.copy(hand)
    if(pet){
      // The head's local +Z is the crown. Roll each stroke around it and
      // tilt the thumb away from the brow as the cat nuzzles sideways.
      const stroke=.34*sin(5.2*u)-.1
      cat.head.updateWorldMatrix(true,false)
      model.updateWorldMatrix(true,false)
      basis.copy(model.matrixWorld).invert().multiply(cat.head.matrixWorld)
      point.set(.022,-.014,.006).applyMatrix4(basis)
      z.set(0,sin(stroke),cos(stroke)).transformDirection(basis)
      // The smaller template has a thinner palm as well as a shorter reach.
      const pad=(rig.armsF.visible||rig.handsF.visible)?.011:.018
      point.addScaledVector(z,.083*size/model.scale.x+pad)
      x.set(0,sin(stroke+.55),cos(stroke+.55)).transformDirection(basis)
      y.set(-1,0,0).transformDirection(basis);curl=.055
    }else if(paw){
      const foot=cat.legs.find(leg=>leg.front&&leg.s>0).paw
      model.worldToLocal(foot.localToWorld(point.set(0,-.015,-.03)))
      point.y-=.023+.035*(size-.74)
      x.set(0,-1,0);y.set(-.84,-.34,-1);curl=.105
    }else if(play){
      const grip=root.getObjectByName('Handle')
      model.worldToLocal(grip.getWorldPosition(point))
      z.set(0,1,0).applyQuaternion(grip.quaternion).transformDirection(root.matrixWorld)
        .transformDirection(basis.copy(model.matrixWorld).invert())
      y.set(-.86,-.4,-.65);x.crossVectors(y,z).normalize();y.crossVectors(z,x)
      point.addScaledVector(x,.055).addScaledVector(y,.025);curl=.84
    }else if(feed){
      const bowl=root.getObjectByName('Bowl')
      model.worldToLocal(bowl.localToWorld(point.set(.103,.055,.006)))
      point.y+=.043*model.scale.x;point.z+=.064*model.scale.x
      x.set(0,1,0);y.set(-.54,-.46,-1);curl=.27
    }else{
      const beckon=.5+.5*sin(8.5*u)
      point.set(.246+.06*sin(6*u),.562+.113*beckon,-.482+.101*beckon)
      x.set(.46,-1,0);y.set(-.44,.1+.83*beckon,-1);curl=.1+.62*beckon
    }
    orient();hand.slerp(neutral,1-weight)
    point.lerp(rest,1-weight);curl=lerp(.15,curl,weight)
  }
  if(mix<1){
    point.lerp(rig.fromPoint,1-mix);hand.slerp(rig.fromHand,1-mix)
    curl=lerp(rig.fromCurl,curl,mix);back=lerp(rig.fromBack,back,mix)
  }
  rig.lastPoint.copy(point);rig.lastHand.copy(hand)
  rig.cat=cat;rig.time=t;rig.action=action;rig.start=cat.start
  rig.low=low;rig.curl=curl;rig.back=back
  place(model,1,curl,back)
  model.userData.correctClothing?.()
}
