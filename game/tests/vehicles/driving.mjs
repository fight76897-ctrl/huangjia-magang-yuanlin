import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {Vector3} from 'three'
import {wallet} from '../../src/gameplay/economy/commerce-wallet.js'
import {controller as original} from '../../src/physics/movement/motion.js'
import {createDurability} from '../../src/vehicles/driving/durability.js'
import {createChase,walkScale,kmh,warningLead} from '../../src/vehicles/driving/handling.js'
import {controller,speeds} from '../../src/physics/movement/motion.js'
function setup(){
  const state={memory:new Map(),mode:'car',speed:19,yaw:0,cameraMotion:true}
  const garage={active:{id:'car',mode:'car'}}
  return {state,garage,c:createDurability({state,garage})}
}
test('only wall, vehicle and scrape can debit the active motor vehicle; no extra contact effects',()=>{
  const {state,garage,c}=setup()
  for(const key of ['person','fall','student','horn','constructor'])assert.equal(c.hit(key,24,0),0)
  for(const key of ['ride','racing','activity','tank','specialRound','paused']){
    state[key]=key==='activity'?'party':true;assert.equal(c.hit('wall',22,1),0);state[key]=false
  }
  assert.equal(c.hit('wall',Infinity,1),0);assert.equal(c.hit('wall',2.2,1),0);assert.equal(state.memory.size,0)
  for(const [i,kind] of ['wall','vehicle','scrape'].entries())assert(c.hit(kind,12,i)>0)
  assert.equal(c.hit('wall',20,2.15),0)
  const left=c.durability;garage.active.id='lot-12';assert.equal(c.durability,100)
  garage.active.id='car';assert.equal(createDurability({state,garage}).durability,left)
  for(let t=3;t<30;t++)c.hit('wall',30,t)
  assert.equal(c.durability,0);assert.equal(c.hit('vehicle',9,31),0)
  garage.active.id='panzer';assert.equal(c.hit('vehicle',10,32),0)
  assert.equal(state.memory.size,1)
  const main=readFileSync('src/core/main.js','utf8')
  assert.doesNotMatch(main.slice(main.indexOf('function struck(hit)'),main.indexOf('function fallOver(')),/condition\.hit|driveEffects\./)
  assert.deepEqual([...main.matchAll(/condition\.hit\('([a-z]+)'/g)].map(m=>m[1]),['vehicle','scrape','wall','wall'])
})
test('strict smoke and limp boundaries, active ID, dismount, and no parking save writes',()=>{
  const {state,garage,c}=setup()
  for(const n of [100,40,39,15,14,0]){
    state.memory.set('vehicle:durability:car',n)
    assert.equal(c.smoking,n<40);assert.equal(c.topScale,n<15?.7:1)
  }
  state.mode='walk';garage.active=null
  assert(!c.smoking);assert.equal(c.topScale,1);assert.equal(c.quote(),null)
  assert.equal(c.quote('car').missing,100);assert.equal(c.hit('wall',18),0)
  assert.deepEqual([...state.memory.keys()],['vehicle:durability:car'])
})
test('shop: immutable per-car quote, insufficient funds, changed condition, single spend, actual wallet',()=>{
  const {c,state,garage}=setup(),store=new Map()
  globalThis.localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}
  try{
    const account=wallet(),balance=account.total()
    assert.equal(c.repair(c.quote(),account).reason,'full')
    c.hit('wall',12,0);const stale=c.quote();c.hit('scrape',8,1)
    assert.equal(c.repair(stale,account).reason,'stale')
    const ticket=c.quote();assert(Object.isFrozen(ticket));assert(ticket.cost>0)
    assert.equal(c.repair({...ticket,cost:0},account).reason,'stale')
    assert.equal(c.repair(ticket,{spend:()=>false}).reason,'funds')
    assert.equal(c.repair(ticket,{persisted:false,spend:()=>true}).reason,'wallet')
    state.activity='party';assert(!c.repair(ticket,account).ok);state.activity=null
    state.mode='walk';garage.active=null
    assert(c.repair(ticket,account).ok);assert(!c.repair(ticket,account).ok)
    assert.equal(account.total(),balance-ticket.cost);assert.equal(wallet().total(),account.total())
    assert.equal(wallet().data.history.length,1);assert.equal(c.read('car'),100)
  }finally{delete globalThis.localStorage}
})
test('camera: 12 degree bound, elastic follow, C and motion opt-outs, shortest signed arc',()=>{
  for(const fps of [30,60,120]){
    const {state}=setup(),cam=createChase(),dt=1/fps
    state.speed=0;assert.equal(cam.sample(state,dt).fov,0)
    state.speed=90;let view
    for(let n=0;n<fps*3;n++){
      view=cam.sample(state,dt);assert(view.fov<=12&&view.fov>0)
    }
    assert(Math.abs(view.fov-12)<1e-5)
    state.yaw=.12;view=cam.sample(state,dt);assert(view.yaw>0&&view.yaw<state.yaw)
    assert.equal(cam.sample(state,dt,{drag:true}).yaw,.12)
    assert.equal(cam.sample(state,dt,{rear:true,heading:.25}).yaw,Math.PI+.25)
    assert.equal(cam.sample(state,dt,{reduced:true}).fov,0)
    state.cameraMotion=false;assert.equal(cam.sample(state,dt).extra,0)
    state.cameraMotion=true;state.yaw=Math.PI-.01;cam.sample(state,dt)
    state.yaw=-Math.PI+.01;assert(Math.abs(cam.sample(state,dt).yaw-state.yaw)<.03)
    state.first=true;assert.equal(cam.sample(state,dt).extra,0)
  }
  assert.equal(kmh(-10),'36.0');assert.equal(kmh(NaN),'0.0')
})
test('controller: same acceleration, exactly 70% motor cap, ordinary walking only',()=>{
  function run(make,mode,topScale,input={},seconds=7){
    const move=make(new Vector3());let v
    for(let i=0;i<seconds*120;i++)v=move.advance({mode,x:0,z:-1,yaw:0,heading:0,boost:true,topScale,...input},1/120).speed
    return v
  }
  for(const mode of ['car','scooter']){
    assert.equal(run(controller,mode,.7,{},.4),run(original,mode,1,{},.4))
    assert.equal(run(controller,mode,.7),speeds[mode].max*.7)
    assert.equal(run(controller,mode,1),run(original,mode,1))
  }
  const state={mode:'walk',walkPace:.9}
  for(const [brisk,boost] of [[true,false],[false,true],[false,false]]){
    const scale=walkScale(state,brisk,boost),reference=run(original,'walk',1,{brisk,boost})
    assert.equal(run(controller,'walk',scale,{brisk,boost}),reference*(brisk||boost?1:.9))
  }
  assert.equal(walkScale({mode:'walk'},false,false),1)
  const car={active:true,kind:'car',speed:5}
  assert(warningLead(car,.1)<warningLead({...car,speed:18},.1));assert.equal(warningLead(car,0),0)
})
