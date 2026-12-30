import assert from 'node:assert/strict'
import {Group,PerspectiveCamera,Vector3} from 'three'
import {kit} from '../../src/shared/utils/draw.js'
import {bridges,gateway,ground,nearPath,wet} from '../../src/world/map/layout.js'
import {createJet} from '../../src/gameplay/demolition/jet.js'
import {bridgeRecovery} from '../../src/gameplay/demolition/bridge-recovery.js'

const group=new Group(),k=kit(group),camera=new PerspectiveCamera(60,1,.075,330)
k.wall(0,-38,12,12,32);k.wall(40,-40,.4,5,.34)
const map={collision:k.finish(),fallen:new Set()},fleet=new Map()
const jet=createJet({group,map,camera,garage:{fleet}}),idle={x:0,z:0}
const origin=new Vector3(gateway.x,0,46),at=origin.clone()
for(const dt of [1/120,1/60,1/30,.08]){
  function run(seconds,vertical=0,stick=idle){
    for(let i=0;i<Math.ceil(seconds/dt);i++){
      const y=jet.position.y
      jet.update(dt,stick,0,0,false,vertical);jet.view()
      assert(Math.abs(jet.position.y-y)<=24*dt+.0001,'Altitude jumped')
    }
  }
  assert(jet.launch(at.copy(origin),0));run(.6,0,{x:0,z:-1});run(1)
  assert(!jet.dismount(at)&&at.equals(origin));assert(jet.land());run(.7)
  assert(!jet.land());const altitude=jet.altitude;run(.4);assert.equal(jet.altitude,altitude)
  run(3,-1);assert(jet.landed&&!jet.landing&&jet.altitude===0)
  const parked=jet.position.clone();run(1,0,{x:1,z:0});assert(parked.equals(jet.position))
  const gear=group.getObjectByName('Landing gear'),p=new Vector3(),low=[Infinity,Infinity]
  group.updateMatrixWorld(true)
  for(let i=0;i<gear.geometry.attributes.position.count;i++){
    p.fromBufferAttribute(gear.geometry.attributes.position,i).applyMatrix4(gear.matrixWorld)
    const index=Number(p.z>jet.position.z);low[index]=Math.min(low[index],p.y-ground(p.x,p.z))
  }
  assert(low.every(h=>Math.abs(h)<.004),JSON.stringify(low))
  assert(jet.dismount(at)&&jet.parked&&!jet.active&&jet.near(at))
  assert(at.distanceTo(origin)>8&&at.distanceTo(parked)<5&&!jet.blocks(at.x,at.z))
  assert(jet.blocks(parked.x,parked.z)&&!jet.board(origin)&&jet.board(at))
  assert(jet.landed);run(1,1);assert(!jet.landed&&jet.altitude>10)
  assert(jet.land());run(3);assert(jet.landed&&jet.dismount(at))
  jet.reset();assert(!jet.parked&&!jet.active&&!jet.landed&&!jet.near(at))
  fleet.set('parked',{x:24,z:20,width:2,length:4,id:'parked'})
  for(const [x,z] of [[0,-38],[40,-40],[70,-460],[24,20]]){
    const start=new Vector3(x,0,z);assert(jet.launch(start,0));jet.land();run(4,-1)
    assert(jet.blocked&&!jet.landed&&!jet.dismount(start)&&jet.position.y>=10,`${x},${z}`)
    jet.reset()
  }
  console.log('Landing, hold, cancel, wheel clearance, park, reboard, blocked sites',dt,low)
}
jet.dispose()

let checked=0
for(const span of bridges){
  const id='bridge:'+span.id
  map.flooded=(x,z)=>map.fallen.has(id)&&wet(x,z)&&nearPath(span,x,z,.4)
  const [x,z]=span.points[0],[u,v]=span.points[1]
  const pos=new Vector3((x+u)/2,0,(z+v)/2)
  if(!wet(pos.x,pos.z))continue
  for(const tank of [false,true]){
    const point=pos.clone(),shore=bridgeRecovery(map,point.clone())
    assert(!shore.recover(point,tank));map.fallen.add(id)
    assert(shore.recover(point,tank));assert(!wet(point.x,point.z)&&point.y===ground(point.x,point.z))
    assert(!shore.recover(point,tank)&&map.fallen.has(id));map.fallen.clear();checked++
  }
}
assert(checked>=30);console.log('Bridge returns',checked)
