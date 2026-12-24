import {MathUtils,Vector3} from 'three'
import {ground,guixin,locationOf,pavilion} from '../../world/map/layout.js'
import {joint} from '../avatar/avatar-mesh.js'
import {gaitPhase} from '../animation/avatar-gait.js'
import {beat,drink,phone,reach,studyPose} from '../animation/social-poses.js'
import {ambientPerson} from './named-actors.js'
import {routes} from './crowds-routes.js'
import {standTall} from '../wardrobe/stature.js'

const {sin,cos,atan2,hypot,PI}=Math,{smoothstep}=MathUtils
const shirts=[0x4d8c96,0xe1a456,0xa9686e,0x6884ac,0x3e7860,0xd2e3ed]
const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z)
// One group at a time, with unoccupied hours between study sessions.
export function pavilionShift(hour){
  if(hour<6||hour>=21.5)return null
  if(hour<8.75||hour>=11.75&&hour<13||hour>=18.75&&hour<20.5)return 'couple'
  return [9,10.5,14,16.5].findIndex(start=>hour>=start&&hour<start+.75)
}
function student(group,id){
  return ambientPerson(group,'Classmate_'+id,id,shirts[id%shirts.length])
}

// Two classmates meet a third coming the other way. The pause is shared,
// so neither character waves or talks to an empty stretch of path.
function commute(parent,path,id){
  const group=joint(parent,'Classmates_'+id),people=[],{cx,cz,dx,dz}=path
  const spot={x:cx,z:cz},last=new Vector3()
  let phase='away',greeted=false,previous=-1
  function update(t,dt,eye,state){
    const hour=state.hour??12,range=distance(spot,eye)
    const change=hour>=7&&hour<12.5||hour>=13.4&&hour<18.5
    group.visible=range<34&&change&&!state.raining
    if(!group.visible){greeted=false;phase='away';previous=-1;return}
    if(!people.length)for(let i=0;i<3;i++){
      const p=student(group,id*3+60+i)
      standTall(p.root,id*3+60+i,p.profile.appearance.female);people.push(p)
    }
    const clock=(t+id*11)%48,back=clock>=24,u=clock%24,sign=back?-1:1
    const d=u<8?-9+9*smoothstep(u,0,8):9.98*smoothstep(u,16,24)
    const reverse=smoothstep(u,22.7,24),meeting=beat(u,6.7,16.9,1.36)
    const hello=beat(u,6,8.65,.63),talk=beat(u,8.5,15.6,.85)
    const sharing=beat(u,10,15.2,1.07)
    phase=sharing>.5?'phone':talk?'chat':hello?'greeting':back?'return':'class'
    const wave=hello>0&&!greeted
    greeted=hello>0
    for(const [i,p] of people.entries()){
      const {root}=p,alone=i===2,s=alone?-1:1
      const lane=(i===0?-.94:i===1?-.12:.94)+(i===0?.16:i===1?-.1:0)*sharing
      const along=s*sign*(d-.49)-(i===0?.26:0)
      const x=cx+dx*along-dz*lane,z=cz+dz*along+dx*lane
      last.copy(root.position);root.position.set(x,ground(x,z),z)
      const stride=previous<0||t-previous>.25?0:Math.min(.22,last.distanceTo(root.position))
      p.speed=stride/Math.max(.001,dt);p.phase+=gaitPhase(stride,p.speed)
      const yaw=atan2(-dx*s*sign,-dz*s*sign)+reverse*PI
      const face=atan2(x-cx,z-cz)
      root.rotation.y=yaw+atan2(sin(face-yaw),cos(face-yaw))*meeting*(1-sharing*(alone?0:1))
      if(wave&&i!==0)p.greet=true
      p.talking=talk>.2&&sharing<.25&&i===Math.floor(u/1.55)%3
      p.pose(t,'friends',range)
      const skin=p.model?.skin
      if(!skin)continue
      const head=skin.getObjectByName('Skull'),chest=skin.getObjectByName('Chest')
      head.rotateX(-hello*.25*(.5+.5*cos(u*7))-.48*sharing)
      head.rotateY(s*sign*(i===0?1:-1)*(.25+.16*sin(t*1.6))*(1-meeting))
      if(alone)continue
      const inward=i===0?sign:-sign
      head.rotateY(-inward*.46*sharing);chest.rotateZ(-inward*.19*sharing)
      if(i===1){
        const item=p.phone??=phone(root)
        item.position.set(inward*.274,1.245,-.34);item.rotation.set(-.55,inward*.24,0)
        item.visible=sharing>.02;item.scale.setScalar(sharing)
        reach(root,inward,inward*.284,1.202,-.33,0,1,-.25,sharing)
      }else reach(root,inward,inward*.195,1.232,-.302,inward,-.15,-.55,sharing*beat(u,11.3,13.8))
      skin.userData.correctClothing?.()
    }
    previous=t
  }
  return {group,people,spot,update,get phase(){return phase}}
}

function studyBench(parent,bench,id,study){
  const group=joint(parent,study?'PavilionStudy_'+id:'BenchFriends_'+id),people=[]
  const {x,z,yaw}=bench,c=cos(yaw),s=sin(yaw)
  let phase='away'
  bench.socialReserved=true;group.visible=false
  function onSit(seat){
    if(!group.visible||!seat||distance(seat,bench)>bench.length*.5+.01)return seat
    return {...seat,x:x+.66*c,z:z+.66*s,yaw}
  }
  function update(t,dt,eye,state){
    const range=distance(eye,bench),hour=state.hour??12
    group.visible=range<28&&hour>=7&&hour<21.5&&(study?pavilionShift(hour)===id:!state.raining)
    if(!group.visible){phase='away';return}
    if(!people.length)people.push(student(group,80+2*id),student(group,81+2*id))
    const u=(t+id*4.3)%21,discuss=beat(u,8,16,.8),photo=beat(u,6,12,1.35),sip=beat(u,13,17,1.52)
    phase=study?(discuss?'discussion':'reading'):photo?'photo':sip?'drink':'chat'
    for(const [i,p] of people.entries()){
      const {root}=p,side=i?-1:1,offset=i?.021:-.609
      root.position.set(x+offset*c+.09*s,bench.y-.48,z+offset*s-.09*c);root.rotation.y=-yaw
      p.seated=true;p.talking=(study?discuss>.25:!photo&&!sip)&&Math.floor(u/2.28)%2===i
      p.pose(t,'friends',range)
      const skin=p.model?.skin
      if(!skin)continue
      if(study){studyPose(p,t+id*3,i,discuss,false);continue}
      skin.getObjectByName('Skull').rotateY(-side*(.59-.23*photo)+.1*sin(t))
      skin.getObjectByName('Chest').rotateZ(-side*photo*.14)
      if(!i){
        const item=p.phone??=phone(root)
        item.position.set(.26,.69+.68*photo,-.26-.27*photo);item.rotation.set(-1.4+1.32*photo,.15*photo,0)
        reach(root,1,item.position.x,item.position.y-.026,item.position.z+.02,0,photo,-1+photo)
      }else{
        const cup=p.cup??=drink(root)
        cup.position.set(.21-.2*sip,.76+.34*sip,-.31+.09*sip)
        cup.rotation.x=.28*sip
        reach(root,1,cup.position.x+.026,cup.position.y,cup.position.z,0,.54,-1)
        reach(root,-1,-.26,1.33,-.19,-.32,1,0,photo)
        skin.getObjectByName('Skull').rotateX(.12*sip)
      }
      skin.userData.correctClothing?.()
    }
  }
  return {group,people,bench,onSit,update,get phase(){return phase}}
}

export function studyFriends(parent,benches){
  const paths=[[60,-256.35],[143.49,-311],[-324,-322.5]]
  const lanes=paths.map(([x,z])=>routes.find(r=>r.foot&&hypot(r.cx-x,r.cz-z)<.02)).filter(Boolean)
  const classes=lanes.map((path,i)=>commute(parent,path,i))
  const groups=[],places=[pavilion,guixin,locationOf('芙蓉亭'),locationOf('荷亭'),[14.5,-141],[-14.5,-97]]
  for(const [i,[x,z]] of places.entries()){
    const seats=benches.filter(b=>!b.socialReserved&&b.length>=2.1&&hypot(b.x-x,b.z-z)<3.22)
    if(i<4)for(const seat of seats)seat.socialReserved=true
    const bench=seats.sort((a,b)=>a.z-b.z)[0]
    if(bench)groups.push(studyBench(parent,bench,i,i<4))
  }
  const all=[...classes,...groups]
  return {classes,groups,onSit:seat=>groups.reduce((s,g)=>g.onSit(s),seat),
    update(t,dt,eye,player,state){for(const g of all)g.update(t,dt,eye,state)}}
}
