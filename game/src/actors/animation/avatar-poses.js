import {MathUtils,Quaternion} from 'three'
import {part} from '../avatar/avatar-mesh.js'

const {sin,cos}=Math,{clamp,smoothstep}=MathUtils
const tracks=new WeakMap(),rotation=new Quaternion()

// Sample only the authored joint involved. A full mixer pass would overwrite
// the contact solution and the handoff between the two vehicle poses.
export function poseRotation(model,name,joint,u){
  if(!model?.animations?.length)return null
  let cache=tracks.get(model)
  if(!cache){cache=new Map();tracks.set(model,cache)}
  const key=name+'/'+joint
  if(!cache.has(key)){
    const clip=model.animations.find(c=>c.name===name)
    const track=clip?.tracks.find(t=>t.name===joint+'.quaternion')
    cache.set(key,track?{sample:track.createInterpolant(),duration:clip.duration}:null)
  }
  const item=cache.get(key)
  if(!item)return null
  return rotation.fromArray(item.sample.evaluate(item.duration*clamp(u,0,1))).normalize()
}
// Height of the hips over the ground in a take, in model metres.
export function poseHeight(model,name,u){
  const track=model?.animations?.find(c=>c.name===name)?.tracks.find(t=>t.name==='Pelvis.position')
  if(!track)return null
  const {times,values}=track,at=clamp(u,0,1)*times.at(-1)
  let i=0
  while(i<times.length-2&&times[i+1]<at)i++
  return MathUtils.lerp(values[3*i+1],values[3*i+4],clamp((at-times[i])/(times[i+1]-times[i]||1),0,1))
}
const drawings={
  Phone({block}){
    block(0x162730,0,0,0,.079,.157,.014,.006)
    block(0x8dd7d1,0,0,.008,.069,.138,.002)
    block(0x36506b,0,.044,.01,.058,.034,.002)
    for(let i=0;i<3;i++)block(0xfff9eb,0,.009-.012*i,.01,.054,.006,.002)
    block(0x617882,-.022,.061,-.008,.019,.02,.004,.003)
  },
  Book({block}){
    for(const s of [-1,1]){
      block(0x226763,s*.084,0,0,.175,.226,.018,.004,[0,-s*.18,0])
      block(0xffefcc,s*.084,0,.014,.165,.215,.019,0,[0,-s*.18,0])
      for(let i=0;i<8;i++)block(0x778b8a,s*.084,.072-i*.02,.025,.124,.003,.002,0,[0,-s*.18,0])
    }
  },
  Bottle({loft}){
    loft(0x69b3ba,[[-.125,.029,.029],[-.119,.035,.035],[-.075,.035,.035,0,0,0xe9f8ed],
      [-.039,.035,.035,0,0,0xe9f8ed],[.042,.035,.035],[.073,.014,.014],[.095,.014,.014]],12)
  }
}

export function poseArms(body){
  const props={},model=body.parent?.parent?.getObjectByName('CampusAvatar')
  const contact={item:null,id:null,weight:0}
  let visible,lastWeight=0,releasing=false
  function hide(){if(visible)visible.visible=false;contact.item=null}
  function apply(limb,id,t,w,support,target,reach){
    const {arm,elbow,side:s,hand}=limb,right=s>0,beat=sin(5.7*t)
    const scale=model?.scale.x??1
    // Wrist targets and carried objects use torso coordinates, so they breathe together.
    function wrist(x,y,z,grip=true){
      target.set(x,y,z).applyQuaternion(body.quaternion).add(body.position)
      reach(limb,target,1.36)
      return grip
    }
    function show(name,x,y,z,rx,ry=0){
      visible=props[name]??=part(body,'Pose'+name,drawings[name])
      // A two-handed prop must vacate the left hand immediately for a basket.
      const twoHands=id==='read'||id==='phone'
      if(w!==lastWeight)releasing=w<lastWeight
      lastWeight=w
      visible.name='Pose'+name;visible.visible=!(twoHands&&releasing)
      visible.scale.setScalar(twoHands?smoothstep(w,.75,1):smoothstep(w,.48,.94))
      if(!twoHands){y-=.25*(1-w);z-=.13*(1-w)}
      visible.position.set(x,y,z);visible.rotation.set(rx,ry,0)
      if(model){contact.item=visible;contact.id=id;contact.weight=w}
    }
    switch(id){
      case 'sit':return wrist(.18*s,.014,-.38,false)
      case 'crouch':return wrist(.18*s,.24,-.46,false)
      case 'stroke':
        if(!right)return wrist(-.295,.29,-.35,false)
        target.set(.185,.444*(support?.size??1)+.009*sin(t*5),-.525+.036*cos(t*5))
        reach(limb,target,1.25)
        return false
      case 'lie':arm.rotation.set(-.065,0,s*.39);elbow.rotation.x=.12;break
      case 'stretch':arm.rotation.set(.18,0,s*(2.8+.08*sin(t*2)));elbow.rotation.x=.22;break
      case 'yawn':if(right)return wrist(.028,.632,-.17);break
      case 'pockets':return wrist(.167,.015,-.076)
      case 'wall':return wrist(-.11*s,.28+(right?.055:0),-.167)
      case 'rail':{
        const y=clamp(support?.height??1.04,.88,1.27),z=-clamp(support?.distance??.51,.32,.63)
        target.set(s*.23,y+.025,z);reach(limb,target,1.46);return true
      }
      case 'wave':
        if(right){
          arm.rotation.set(.23,0,1.92+.18*beat)
          elbow.rotation.x=1.21+.14*cos(t*5.7)
          arm.rotateY(-1.17)
        }
        break
      case 'chat':
        arm.rotation.set(.12+.16*beat*s,0,s*(.17+.05*cos(t*4)))
        elbow.rotation.x=.81+.32*sin(t*3.6+s)
        break
      case 'peace':
        if(right){
          // Keep the elbow below the cheek so the sleeve stays against the torso.
          arm.rotation.set(1.179,.394,.039);elbow.rotation.x=2.292
          hand.quaternion.copy(body.quaternion).multiply(arm.quaternion).multiply(elbow.quaternion).invert()
          hand.rotateZ(-.19);return 'peace'
        }
        break
      case 'smile':arm.rotation.z=s*.16;break
      case 'photo':
        if(!right)return wrist(-.17,.09,-.056)
        arm.rotation.set(.36,0,2.25);elbow.rotation.x=.19;break
      case 'call':
        if(right){
          show('Phone',.105,1.59*scale-body.position.y,-.035,0,-1.54)
          if(model)break
          const x=.246+.025*(1-scale)
          wrist(x,.579,-.115,false)
          // Rotate the elbow around the shoulder-to-wrist axis, keeping the
          // forearm on the outside of the cheek as the palm faces the ear.
          target.set(x,.579,-.115).sub(arm.position).normalize()
          arm.quaternion.premultiply(rotation.setFromAxisAngle(target,2.28))
          hand.quaternion.copy(arm.quaternion).multiply(elbow.quaternion).invert()
          hand.rotateX(-2.57)
        }
        break
      case 'phone':
        if(right)show('Phone',0,.4+.003*sin(t*2.2),-.397,-.46)
        if(model)break
        return wrist(s*.057,.331+(right?.006*sin(t*7):0),-.509,false)
      case 'read':
        if(right)show('Book',0,.336,-.35,-.73)
        if(model)break
        return wrist(.192*s,.32,-.27,false)
      case 'backpack':return wrist(.135*s,.358,-.138)
      case 'drink':
        if(right){
          // Pivot around the lips, accounting for the two face profiles.
          const mouth=-.099*scale
          const tilt=1.46+.17*sin(t*2.41),y=1.568*scale-body.position.y-.095*cos(tilt),z=mouth-.095*sin(tilt)
          show('Bottle',.005,y,z,tilt)
          if(model)break
          return wrist(.038+.135*scale,y,z-.065)
        }
        break
      case 'dance':
        arm.rotation.set(.26+.44*s*beat,.26*s,s*(1.14+.84*s*beat))
        elbow.rotation.x=.81+.53*s*cos(t*5.7);break
    }
    return false
  }
  return {apply,hide,contact}
}
