import assert from 'node:assert/strict'
import {Group,Scene,Vector3} from 'three'
import {createNpcReactions} from '../../src/gameplay/social/npc-reactions.js'
import {lines,outdoorNames,passerbyLine} from '../../src/narrative/dialogue/passers.js'
import {crowds} from '../../src/actors/npc/crowds.js'
import {ground} from '../../src/world/map/layout.js'
import {contactImpact} from '../../src/physics/collision/life.js'

assert.equal(outdoorNames.length,11)
for(const [name,row] of Object.entries(lines)){
  assert(new Set(row).size>=8&&row.every(line=>line.trim()&&!/[<>]/.test(line)),name)
  const contexts=[{hour:8},{hour:12},{hour:15},{hour:23},{raining:true},{riding:true},{recent:true},{wanted:true}]
  assert.deepEqual(contexts.map(c=>passerbyLine(name,'原句',c)),row)
  assert.equal(passerbyLine(name,'原句',{repeat:true,hour:11}),'原句')
}
let t=0,wanted=false
const state={pos:new Vector3(),hour:9,quality:2,weather:0,mode:'walk',crowdDensity:1},messages=[]
const reactions=state.npcReactions=createNpcReactions({state,now:()=>t,wanted:()=>wanted,notice:s=>messages.push(s)})
const person=x=>{const root=new Group();root.position.x=x;return {root,previous:root.position.clone(),role:0}}
const a=person(.6),b=person(.6),name=outdoorNames[0]
const from=new Vector3(),to=new Vector3(.1,0,0)
const strike=contactImpact(a,from,to,.02,'walk',null,null,true)
assert(strike.other&&reactions.hit(a,strike));assert(!reactions.hit(a,strike))
assert(!contactImpact(a,from,to,.02,'walk',null,null,true))
assert.equal(messages.length,1);assert.match(reactions.line(name,'原句',a),/撞到我的/)
assert.equal(reactions.line(name,'原句',b),lines[name][6]);assert(!reactions.remembers(b))
assert(!reactions.hit(b,{...strike,other:false}));assert(!reactions.hit(b,{...strike,punch:true}))
for(const key of ['down','seat','flight','alarm','riding','leaving']){
  a[key]=true;assert.equal(reactions.retreat(a,.05),null,key);delete a[key]
}
const away=reactions.retreat(a,.05);assert(away.x>.6&&away.x<.7)
t=13;assert(reactions.remembers(a));assert.notEqual(reactions.line(name,'原句',b),lines[name][6])
t=24;assert(!reactions.remembers(a));assert.equal(reactions.retreat(a,.05),null)
const student={id:0},slot=person(1);slot.student=student
assert(reactions.hit(slot,strike));slot.student={id:1};assert(!reactions.remembers(slot))
assert(reactions.remembers({student}));assert(!reactions.remembers({student:true}))
state.inside={site:{id:1},room:'大厅',floor:1}
const host=person(1),named=person(1);named.root.userData.namedId='wang'
reactions.hit(host,strike);reactions.hit(named,strike);assert(reactions.remembers(host))
state.inside={site:{id:7},room:'大厅',floor:1}
assert(!reactions.remembers(host));assert(reactions.remembers(named));state.inside=null
t=40;state.mode='bike';state.speed=3
const prior=messages.length;reactions.rideBy([a]);reactions.rideBy([a]);assert.equal(messages.length,prior+1)
assert(messages.at(-1).includes(lines[name][5]));state.mode='walk'
const onlookers=Array.from({length:8},(_,i)=>person(5+i))
assert(!onlookers.some(reactions.watch));wanted=true
for(const flag of ['pursuer','queue','seat','flight','down','riding','alarm','leaving','returning'])assert(!reactions.watch({...person(6),[flag]:true}))
assert.equal(onlookers.filter(reactions.watch).length,4)
t+=2.5;assert(!reactions.watch(onlookers[0]));assert(reactions.watch(onlookers[6]))
wanted=false;assert(!onlookers.some(reactions.watch))

// Use actual route geometry, identity reuse, rearward space checks and render proxies.
const api=crowds(new Scene(),{capsuleIntersect:()=>false})
const tick=()=>api.update(t+=.05,.05,state)
state.pos.set(60,ground(60,-239),-239);tick();tick()
const ready=()=>api.people.filter(p=>p.root.visible&&!p.seat&&!p.leaving&&!p.leader&&!p.queue&&!p.chat)
const p=ready().find(p=>p.u>1&&p.u<p.path.length-2)
assert(p);const v=p.root.position,path=p.path
state.pos.set(v.x-path.dx*1.22,v.y,v.z-path.dz*1.22)
const start=v.distanceTo(state.pos);assert(reactions.hit(p,strike));tick()
assert(v.distanceTo(state.pos)>start+.02&&v.distanceTo(p.previous)<.1)
assert.equal(v.y,ground(v.x,v.z));assert.equal(path,p.path)
// Place the observer ring around an actual free walker, not an empty patch of road.
const witness=ready().find(q=>q!==p&&!q.entering)
assert(witness);state.pos.copy(witness.root.position);state.pos.x+=7
wanted=true;tick()
const targets=ready().filter(q=>q.speed===0&&q.nextPose===t&&q.nextProbe===t&&reactions.watch(q))
assert(targets.length>0&&targets.length<=4)
for(const q of targets)assert(q.speed===0&&q.root.position.equals(q.previous))
wanted=false
for(const q of targets)q.wait=0
for(let i=0;i<6;i++)tick()
assert(targets.some(q=>q.speed>0))
state.quiet=true;tick();assert(!api.group.visible)
console.log(`${Object.keys(lines).length} roles, contextual lines, real contact, cooldown, pooled identity, retreat and chase passed`)
