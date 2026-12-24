import * as T from 'three'
import {ledCattle} from '../animals/wetland-herd.js'
import {joint,part} from '../avatar/avatar-mesh.js'
import {npcStudent} from '../animation/npc-motion.js'
import {gaitPhase} from '../animation/avatar-gait.js'
import {ground,roads} from '../../world/map/layout.js'

const {sin,cos,hypot}=Math
const hand=new T.Vector3(),halter=new T.Vector3(),v=new T.Vector3(),up=new T.Vector3(0,1,0)

function leadRope(group){
  const cord=part(group,'HerdLead',({line})=>line(0x8a522c,[0,0,0],[0,1,0],.009))
  cord.name='HerdLead'
  return (start,end)=>{
    cord.position.copy(start);v.subVectors(end,start)
    cord.scale.y=v.length();cord.quaternion.setFromUnitVectors(up,v.normalize())
  }
}

export function roadsideFarmer(parent){
  const group=joint(parent,'RoadsideFarmer'),animals=[],ropes=[]
  group.visible=false
  const [a,b]=roads.find(r=>r.id==='athletics-link').points
  const length=hypot(b[0]-a[0],b[1]-a[1]),dx=(b[0]-a[0])/length,dz=(b[1]-a[1])/length
  const actor={id:821,style:18,look:0,carry:-1,posePhase:0,speed:.66,
    appearance:{female:false,hair:2,face:13,layer:2,lower:1,design:9,accent:0xe8dcc0,bag:null,skin:0xcf9a74,age:56,build:1.08,accessories:[]}}
  let farmer,palm
  function init(){
    const pair=ledCattle(group)
    if(!pair)return false
    animals.push(...pair)
    farmer=npcStudent();group.add(farmer.root);farmer.root.name='CattleKeeper'
    palm=farmer.root.getObjectByName('RPalm')
    part(farmer.root.getObjectByName('Skull'),'RiceHat',({loft})=>{
      loft(0xc99148,[[.176,.272,.272],[.194,.279,.279],[.217,.194,.194],[.265,.091,.091],[.284,.021,.021]],28)
      loft(0x84572f,[[.202,.253,.253],[.209,.229,.229]],28)
    })
    for(const animal of animals){
      animal.root.name='LedYellowCattle';animal.head=animal.skin.skeleton.getBoneByName('Head')
      part(animal.head,'Halter',({add})=>add(0x9c4227,new T.TorusGeometry(.107,.009,6,24),new T.Vector3(0,.202,.006),[Math.PI/2,0,0]))
      ropes.push(leadRope(group))
    }
    return true
  }
  function update(t,dt,eye,player,state){
    // The grassy verge runs between the basketball fence and the two-lane road.
    const time=T.MathUtils.euclideanModulo(t+43,210),travel=time*actor.speed
    const d=124+travel,x=a[0]+dx*d+dz*8.6,z=a[1]+dz*d-dx*8.6
    const hour=state.hour??12,range=actor.range=hypot(eye.x-x,eye.z-z)
    group.visible=time<117&&hour>=6&&hour<19&&!state.raining&&range<63
    if(!group.visible||(!farmer&&!init()))return
    const yaw=Math.atan2(-dx,-dz)
    farmer.root.position.set(x,ground(x,z)-.075,z);farmer.root.rotation.y=yaw
    actor.posePhase=gaitPhase(travel,actor.speed)
    farmer.update(actor,t,0x687d69,range>15?1:0,farmer.root,ground)
    farmer.root.getObjectByName('RForearm').rotation.x=.64
    palm.getWorldPosition(hand);group.worldToLocal(hand)
    for(const [i,animal] of animals.entries()){
      const side=(i?1:-1)*.73+.09*sin(.87*t+i),back=2.14+i*.64
      const px=x-back*dx+side*dz,pz=z-back*dz-side*dx
      animal.root.position.set(px,ground(px,pz)-.075,pz);animal.root.rotation.y=yaw+Math.PI
      animal.lead(travel,t)
      animal.head.localToWorld(halter.set(0,.202,.113));group.worldToLocal(halter)
      ropes[i](hand,halter)
    }
  }
  return {group,animals,update,get person(){return farmer}}
}
