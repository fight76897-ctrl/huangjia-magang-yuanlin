import assert from 'node:assert/strict'
import {campusRules,secretSequence,specialSequence,specialCode} from '../../src/gameplay/interaction/campus-rules.js'
import {vegetableBeds} from '../../src/gameplay/interaction/kitchen-garden.js'
import {memories} from '../../src/narrative/memories/encounters.js'

const storage=new Map()
Object.defineProperty(globalThis,'localStorage',{value:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}})
let distance=30,caught=false,team=0,resets=0
const notices=[],officer={}
const pursuit={reset(){resets++},update(t,dt,state,count){team=count;return {distance,caught,officer}}}
const load=()=>campusRules(memories(),pursuit,text=>notices.push(text))
let rules=load()
rules.report('a',0);rules.report('b',1);rules.report('b',2);rules.report('c',90)
assert(!rules.wanted)
rules.report('d',91);assert.equal(rules.count,3)
for(let n=4;n<=9;n++)rules.report(n,91)
assert.equal(rules.update(91,0,{}).label,'');assert.deepEqual(notices,[])
rules.report(10,91);rules.report(10,91)
assert.equal(notices.length,1);assert(rules.update(91,0,{}).warning)
assert.equal(rules.update(92,0,{}).label,'');assert.equal(rules.count,9)
for(let n=11;n<=15;n++)rules.report(n,92)
assert.equal(rules.count,14);assert(!rules.wanted);assert.equal(team,0)
for(let n=15;n<=25;n++){
  rules.report('next'+n,92);rules.report('next'+n,92)
  rules.update(92,0,{})
  assert.equal(team,Math.min(5,1+Math.floor((n-15)/2)))
}
rules=load();assert(rules.wanted);assert.equal(rules.officers,5)
for(let i=0;i<7;i++)rules.update(92+i,1,{})
distance=28;rules.update(99,1,{})
distance=30
for(let i=0;i<7;i++)rules.update(100+i,1,{})
assert(rules.wanted);assert.equal(resets,0)
rules.update(107,1,{});assert(!rules.wanted&&!load().banned)
assert.equal(resets,1);assert.equal(rules.count,0)
for(let id=0;id<15;id++)rules.report(id,108)
caught=true;assert(!rules.update(108,.05,{fall:{}}).caught)
const result=rules.update(109,.05,{})
assert(result.caught);assert.equal(result.officer,officer);assert.equal(resets,1)
rules=load();assert(!rules.wanted);assert.equal(rules.banned,30)
rules.update(110,1,{})
assert.equal(load().banned,29);assert.equal(memories().get('security:caught'),1)
const legacy=memories();legacy.set('security:ban',0);legacy.set('security:wanted',true)
assert.equal(load().officers,1)

// A disguise works at a distance. Uncle Wang halves the ban for a friend.
storage.clear();caught=false;distance=30;rules=load()
assert.equal(rules.slip(),'none')
for(let id=0;id<15;id++)rules.report(id,200)
distance=9.9;rules.update(200,.05,{});assert.equal(rules.slip(),'near');assert(rules.wanted)
distance=10;rules.update(200.1,.05,{});assert.equal(rules.slip(),'gone');assert(!rules.wanted)
memories().set('unsigned:favor');rules=load();caught=true
for(let id=0;id<15;id++)rules.report(id,210)
assert(rules.update(210,.05,{}).caught);assert.equal(rules.banned,15)

let summons=0
const sequence=secretSequence(()=>assert.fail('Unexpected photo shortcut'),()=>summons++)
for(const letter of 'PANZEXPANZER')sequence.press('Key'+letter)
assert.equal(summons,1)
let warnings=0
const typed=specialSequence(()=>warnings++)
assert.equal(specialCode,'unaaaaaax')
for(const text of ['unaaaaax','unaaaaaaax','unaaaaaa','unaaaaaay',specialCode]){
  typed.start(0)
  for(const [i,ch] of [...text.slice(1)].entries()){
    assert.equal(warnings,0,'Unexpected early warning')
    typed.press('Key'+ch.toUpperCase(),(i+1)*210)
  }
  assert.equal(warnings,Number(text===specialCode))
}
typed.start(0);assert(!typed.press('KeyN',1600));assert.equal(warnings,1)
typed.start(0);typed.reset();assert(!typed.press('KeyN',10));assert.equal(warnings,1)
let beds=vegetableBeds()
assert(beds.plant(0,0,true));assert(!beds.water(0));assert(!beds.plant(0,1))
assert(beds.plant(1,1));assert(beds.water(1));assert(!beds.water(1))
assert(beds.plant(2,2));assert.equal(beds.harvest(2),null)
beds=vegetableBeds()
for(const [i,expected] of [27,48,120].entries()){
  const {at}=beds.inspect(i)
  assert.equal(beds.inspect(i,at).left,expected)
  assert.equal(beds.inspect(i,at+expected*1000-1).left,1)
  assert.equal(beds.inspect(i,at+expected*1000).stage,3)
}
console.log('Distinct incidents, expiry, escape, detention, reload, code entry and crop timing passed')
