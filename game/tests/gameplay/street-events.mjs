import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Scene,Group} from 'three'
import {prepareAvatar} from '../../src/actors/avatar/avatar-runtime.js'
import {prepareCats} from '../../src/actors/animals/feline-runtime.js'
import {stops} from '../../src/narrative/characters/named-profiles.js'
import {streetEvents,streetIds} from '../../src/gameplay/missions/street-events.js'
import {streetRoute,point,gap} from '../../src/gameplay/missions/street-event-rules.js'

await Promise.all([prepareAvatar(),prepareCats()])
const prior=[['unsigned:chapter',3],['trust2',4],['met:feed',8],['delivery:done',9],['security:count',2]]
function fixture(){
  const scene=new Scene(),hero={root:new Group()},memory=new Map(prior)
  const state={memory,pos:hero.root.position,hour:10,yaw:0,mode:'walk',raining:true,crowdDensity:1,near:null}
  state.pos.copy(point(27,-120))
  const rules={wanted:false,banned:0},phone={shown:false},logs=[]
  const originalVehicle=Object.freeze({id:'bike-18',x:4,z:5}),garage={active:null,parked:new Map([['bike',originalVehicle]])}
  let current=null,blocked=false,occupied=false,time=0,starts=0,clears=0
  const kit={scene,hero,state,memory,garage,phone,rules,world:{capsuleIntersect:()=>false},mission:()=>current,
    api:{streetSeatFree:()=>!occupied},available(name,silent){assert.equal(name,'街头事件');assert.equal(silent,true);return !blocked&&!current},
    ui:{panel(){assert.fail('street events must not open a panel')},notice:s=>logs.push(s),chime(){}},
    begin(m){assert(!current);current=m;starts++},clear(m){assert.equal(m,current);current=null;clears++}}
  const street=streetEvents(kit)
  function tick(dt=.05,speed=0){
    time+=dt;street.update(time,dt);current?.update?.(time,dt,speed)
  }
  function walk(to,speed=3){
    const from=state.pos.clone(),n=Math.max(1,Math.ceil(gap(from,to)/(speed*.05)))
    for(let i=1;i<=n;i++){state.pos.lerpVectors(from,to,i/n);tick(.05,speed)}
  }
  function accept(id){
    assert(street.offer(id));assert(street.active);assert(!current);tick()
    const p=street.prompt();assert(p?.label);state.near=p;p.act();p.act()
    assert.equal(current.streetId,id);assert(!street.prompt());assert(current.goal&&current.goalLabel&&current.bar.label)
    return current
  }
  function clean(){
    assert(!street.active&&!current&&!scene.children.length)
    assert.deepEqual([...memory],prior);assert.equal(garage.parked.size,1);assert.equal(garage.parked.get('bike'),originalVehicle)
    assert.equal(hero.root.children.length,0);assert(!state.ride&&!state.paused)
  }
  return {kit,state,street,accept,tick,walk,scene,garage,rules,phone,clean,logs,
    set blocked(v){blocked=v},set occupied(v){occupied=v},set current(m){current=m},get m(){return current},
    get starts(){return starts},get clears(){return clears}}
}

test('five optional offers; no interruption, forced panel, stale acceptance or simultaneous job',()=>{
  const f=fixture(),{street,state}=f
  assert.deepEqual(streetIds,['bike','exam','umbrella','cat','misdelivery']);assert(!street.offer('feed'))
  for(const k of ['inside','activity','fall','air','ride','seat','hold','rest','swim','boat','quiet','deck','lookout','crowdFocus','near','paused','aerial','wheelOpen','emote','eating','grabbed']){
    state[k]=true;assert(!street.offer('bike'),k);state[k]=false
  }
  f.phone.shown=true;assert(!street.offer('cat'));f.phone.shown=false
  f.blocked=true;assert(!street.offer('exam'));f.blocked=false
  f.rules.wanted=true;assert(!street.offer('misdelivery'));f.rules.wanted=false
  f.current={id:'delivery'};assert(!street.offer('bike'));f.current=null
  state.raining=false;assert(!street.offer('umbrella'));state.raining=true
  f.occupied=true;assert(!street.offer('exam'));f.occupied=false
  assert(street.offer('cat'));const p=street.prompt();assert(!street.offer('bike'))
  state.near={label:'原有交谈'};assert(!street.prompt());p.act();assert(!f.m);state.near=null
  f.blocked=true;p.act();f.tick();p.act();f.clean();f.blocked=false
  assert(street.offer('bike'));const first=street.prompt();f.tick(22.1);first.act();f.clean()
  assert(street.offer('exam'));state.pos.x+=20;f.tick();f.clean()
  assert.equal(f.starts,0);assert.equal(f.logs.length,0)
})

test('cancellation, capture, external cleanup, actor reuse and invalid terrain',()=>{
  const f=fixture();f.kit.world.capsuleIntersect=()=>true
  for(const id of streetIds)assert(!f.street.offer(id))
  f.kit.world.capsuleIntersect=()=>false
  for(const id of streetIds){
    const m=f.accept(id);assert(!f.street.offer('cat'));m.cancel();m.cancel();f.clean()
    f.accept(id).caught();f.clean()
    const old=f.accept(id);f.kit.clear(old);f.tick();f.clean();old.cancel();assert(!f.street.active)
  }
  assert.equal(f.starts,15);assert.equal(f.clears,15)
})

test('active pursuit, other current mission and paused invitations do not seize control',()=>{
  const f=fixture()
  f.accept('bike');f.rules.wanted=true;f.tick();f.clean();assert.deepEqual(f.logs,[])
  f.rules.wanted=false;const old=f.accept('exam'),other={id:'delivery'}
  f.current=other;f.tick();old.cancel();assert.equal(f.m,other);assert(!f.street.active);assert(!f.scene.children.length)
  f.current=null;assert(f.street.offer('cat'));const offer=f.street.prompt()
  f.state.paused=true;offer.act();f.tick();assert(!f.street.active);assert(!f.m)
  f.state.paused=false;f.clean()
})

test('chase and return an independent moving bicycle; missed timing and interrupted trip',()=>{
  const f=fixture(),m=f.accept('bike'),bike=f.scene.getObjectByName('StreetBorrowedBike')
  assert(bike&&bike.getObjectByName('Lean'));const a=bike.position.clone()
  for(let n=0;n<8;n++)f.tick();assert(gap(a,bike.position)>1)
  while(!m.prompt()&&f.m){f.state.pos.z-=.3;f.tick(.05,6)}
  assert(f.m);m.prompt().act();assert.match(m.goalLabel,/车/)
  f.walk(m.goal);for(let j=0;j<110&&!m.prompt();j++)f.tick()
  const action=m.prompt();assert(action);action.act();action.act();f.clean();assert.match(f.logs.at(-1),/原来的单车/)
  f.accept('bike');f.tick(25);f.clean();assert.match(f.logs.at(-1),/没能/)
})

test('exam passenger requires a slow, free seat and a real arrival without taking ownership',()=>{
  for(const mode of ['scooter','car']){
    const f=fixture(),m=f.accept('exam'),guest=f.scene.getObjectByName('StreetExamGuest')
    assert(guest);f.state.mode=mode
    const dimensions=mode==='scooter'?{length:1.49,width:.62,height:1.35}:{length:3.36,width:1.66,height:1.63}
    const v=f.garage.active=Object.freeze({id:'own',mode,...dimensions})
    f.tick(.05,4);assert.match(m.goalLabel,/停车/);f.tick();assert.match(m.bar.label,/已上车/)
    assert.equal(guest.userData.helmet,mode==='scooter');assert(guest.userData.stow)
    const offset=guest.position.clone().sub(f.state.pos);assert(Math.abs(offset.z-(mode==='car'?.112:.47))<1e-6)
    f.walk(m.goal,8);assert(f.m);f.tick();f.clean();assert.equal(f.garage.active,v);assert.equal(f.state.mode,mode)
    assert.match(f.logs.at(-1),/赶上了/)
  }
  const f=fixture();f.accept('exam');f.state.mode='scooter';f.tick();f.occupied=true;f.tick();f.clean()
  assert.match(f.logs.at(-1),/同行/);assert.equal(f.state.mode,'scooter')
})

test('walking together under one umbrella, separation, clearing weather and teleport rejection',()=>{
  const f=fixture(),m=f.accept('umbrella');for(let j=0;j<22;j++)f.tick()
  const guest=f.scene.getObjectByName('StreetHost_umbrella')
  assert(gap(guest.position,f.state.pos)<1.08);assert(!guest.getObjectByName('Umbrella')?.visible)
  f.walk(m.goal,2);f.clean();assert.match(f.logs.at(-1),/一页也没湿/)
  const g=fixture();g.accept('umbrella');g.state.raining=false;g.tick();g.clean();assert.match(g.logs.at(-1),/雨停/)
  const h=fixture();h.accept('umbrella');h.state.pos.copy(h.m.goal);h.tick();h.clean();assert.match(h.logs.at(-1),/离开/)
})

test('cat follows a leaf only when given space; no care or pet flag writes',()=>{
  const f=fixture(),m=f.accept('cat'),cat=f.scene.getObjectByName('StreetCat'),start=cat.position.clone()
  assert(cat.getObjectByName('Mantle'));f.walk(m.goal);m.prompt().act()
  for(let i=0;i<15;i++)f.tick();assert(start.equals(cat.position));assert(f.scene.getObjectByName('StreetLeaf'))
  f.walk(point(27,-120));for(let i=0;i<80&&f.m;i++)f.tick()
  assert(gap(cat.position,start)>3);f.clean();assert.match(f.logs.at(-1),/让出来/)
})

test('verify both bag colors and return the right bag to its owner; other orders remain unchanged',()=>{
  for(const roll of [.1,.9]){
    const f=fixture(),random=Math.random
    try{Math.random=()=>roll;f.accept('misdelivery')}finally{Math.random=random}
    const red=f.scene.getObjectByName('StreetRedBag'),blue=f.scene.getObjectByName('StreetBlueBag')
    for(const item of [red,blue])for(const s of Object.values(stops))if(s.site==null)assert(gap(item.position,s)>1.2)
    f.walk(red.position,8);const wrong=f.m.prompt();assert.match(wrong.label,/橙/);wrong.act();assert(red.parent)
    f.walk(blue.position,8);const ok=f.m.prompt();assert.match(ok.label,/蓝/);ok.act();assert(!blue.parent)
    assert.equal(f.m.prompt(),null);f.walk(f.m.goal,8);f.m.prompt().act();f.clean();assert.match(f.logs.at(-1),/小禾/)
  }
  assert(streetRoute('exam',{pos:point(27,-120),yaw:0},null).seconds>40)
})
