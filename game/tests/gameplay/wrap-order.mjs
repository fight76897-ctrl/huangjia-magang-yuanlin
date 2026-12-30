import assert from 'node:assert/strict'
import {Scene,Group,Vector3} from 'three'
import {gearStore} from '../../src/gameplay/missions/props.js'
import {createDurability} from '../../src/vehicles/driving/durability.js'
import {canService,wrapOrder} from '../../src/gameplay/shopping/wrap-order.js'
import {buildWrapBay,wrapBay} from '../../src/world/roads/wrap-bay.js'
import {buildParking} from '../../src/world/roads/north-parking.js'
import {kit} from '../../src/shared/utils/draw.js'
import {fleetContacts} from '../../src/physics/collision/fleet-contacts.js'
import {carModels} from '../../src/vehicles/car/car-models.js'

const scene=new Scene(),k=kit(scene)
buildParking(k);buildWrapBay(k)
const world=k.finish(),contacts=fleetContacts(world),pos=new Vector3(wrapBay.x,0,wrapBay.z)
const shop=scene.children.filter(m=>m.userData.zone==='WrapShop')
assert(shop.length<=3&&shop.filter(m=>m.isInstancedMesh).length===2)
for(const {id,size:[length,width,height]} of carModels){
  for(let i=0;i<=59;i++)assert(contacts.freeAt(236+i*.1,pos.z,wrapBay.yaw,{length,width,height}),id+' entrance '+i)
  assert(!contacts.freeAt(243.9,pos.z,wrapBay.yaw,{length,width,height}),id+' back wall')
  assert(contacts.exit({x:pos.x,y:0,z:pos.z,length,width,height},pos,wrapBay.yaw))
}
contacts.dispose()
let cash=10,blocked=false,applied=0,spends=0
const state={pos,mode:'car',speed:0,memory:new Map(),progress:{level:1}},storage=new Map()
const gear=gearStore({getItem:k=>storage.get(k)??null,setItem(k,v){if(blocked)throw Error();storage.set(k,v)}},()=>applied++)
const garage={active:{id:'car',mode:'car'},fitsBody:()=>true}
const account={total:()=>cash,spend(label,n){if(n>cash)return false;cash-=n;spends++;return true},earn(label,n){cash+=n;return true}}
const store={state,gear,garage,account,hero:{root:new Group()},rules:{wanted:false}}
state.condition=createDurability({state,garage})
const order=wrapOrder(store,()=>12),bill=()=>order.review({color:'#145a92',finish:'chrome',rim:'star'})
assert(canService(store,12))
for(const key of ['specialRound','racing','inside','tank','ride','grabbed','phoneOpen','hold','air','activity']){
  state[key]=true;assert(!canService(store,12),key);state[key]=false
}
assert.equal(order.pay(bill()).reason,'locked');state.progress.level=20
assert.equal(order.pay(bill()).reason,'funds');assert(!applied&&!spends&&!storage.size)
cash=5000;const cancelled=bill();order.cancel();assert.equal(order.pay(cancelled).reason,'stale')
const moved=bill();pos.x=236;assert.equal(order.pay(moved).reason,'busy');pos.x=wrapBay.x
garage.fitsBody=()=>false;assert.equal(order.pay(order.review({body:'suv'})).reason,'space')
assert(!applied&&!spends&&!storage.size)
const failed=account.spend;account.spend=()=>false;assert.equal(order.pay(bill()).reason,'funds');assert(!applied);account.spend=failed
blocked=true;assert.equal(order.pay(bill()).reason,'wallet');assert.equal(cash,5000);assert(!applied);blocked=false
const ticket=bill();assert(order.pay(ticket).ok);assert.equal(applied,1);assert.equal(cash,5000-ticket.price)
assert.equal(order.pay(ticket).reason,'stale');assert.equal(applied,1)
const restored=gearStore({getItem:k=>storage.get(k)})
assert.equal(restored.data.style.rim,'star');assert.equal(restored.data.style.color,'#145a92')
state.progress.level=1;assert.equal(bill().price,0);assert.equal(bill().locked,false)
state.condition.hit('wall',10,1);const repair=state.condition.quote();assert(repair.cost>0)
cash=0;assert.equal(order.repair(repair).reason,'funds');assert.equal(state.condition.durability,repair.durability)
cash=1000;assert(order.repair(repair).ok);assert.equal(cash,1000-repair.cost);assert.equal(state.condition.durability,100)
assert.equal(order.repair(repair).reason,'stale');assert.equal(cash,1000-repair.cost)
garage.active={mode:'car',id:'west-1'};assert(!order.active());assert.equal(wrapOrder(store,()=>12).pay(ticket).reason,'stale')
console.log('Wrap shop passed: 3 batches, 300 drive-in checks, eligibility, reputation, insufficient funds, rollback, ownership, repair and stale quotes')
