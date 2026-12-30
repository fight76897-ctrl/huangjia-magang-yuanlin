import assert from 'node:assert/strict'
import {profiles} from '../../src/narrative/characters/named-profiles.js'
import {memories} from '../../src/narrative/memories/encounters.js'
import {dialogues,conversation,allowed} from '../../src/narrative/dialogue/dialogue.js'
import {affinity,changeAffinity,friendship,recordAction} from '../../src/gameplay/social/affinity.js'

const values=new Map(),key='smu:encounters:v2',id='wang',score=`named:${id}:affinity`
globalThis.localStorage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)}
values.set(key,JSON.stringify([['named:wang:hello',2],['named:wang:chat',3],['named:wang:walk',1],
  ['named:wang:photo',1],['unsigned:favor',true],['security:caught',2],['incident',false]]))
let memory=memories()
assert.equal(affinity(memory,id),26)
recordAction(memory,id,'chat');assert.equal(memory.get('named:wang:chat'),4)
assert.equal(affinity(memories(),id),29)
const first='lin-zhixia'
recordAction(memory,first,'photo');assert.equal(affinity(memory,first),8)
assert.equal(changeAffinity(memory,id,-500),-29);assert.equal(affinity(memories(),id),0)
assert.equal(changeAffinity(memory,id,1e5),100);assert.equal(affinity(memories(),id),100)
assert.equal(changeAffinity(memory,id,NaN),0)
assert.deepEqual([0,9,10,39,40,79,80,100].map(friendship),['陌生','陌生','认识','认识','朋友','朋友','死党','死党'])
for(const [k,v] of [['unsigned:favor',true],['security:caught',2],['incident',false]])assert.equal(memories().get(k),v)
for(const person of profiles){
  const m=new Map();assert.equal(affinity(m,person.id),0)
  for(const event of ['hello','chat','walk','photo'])recordAction(m,person.id,event)
  assert.equal(affinity(m,person.id),18)
}
assert.deepEqual([...dialogues.keys()],['lin-zhixia','chen-yuhang','wang'])
assert.equal(conversation('prof-bi',{memory}),null)
assert.equal(allowed({hours:[19,6]},{hour:19}),true)
assert.equal(allowed({hours:[19,6]},{hour:5.99}),true)
assert.equal(allowed({hours:[19,6]},{hour:6}),false)
let visited=0
for(const [name,story] of dialogues){
  assert.equal(story.id,name);assert(profiles.some(p=>p.id===name))
  const seen=new Set(),flags=new Set(),effects=new Set()
  function walk(at,ancestors){
    const node=story.nodes[at]
    assert(node?.text?.trim()&&!ancestors.includes(at),`${name}: missing node or endless loop at ${at}`)
    seen.add(at)
    if(node.end){assert(!node.choices?.length);return}
    assert(node.choices?.length&&node.choices.some(c=>!c.when),`${name}: conditional dead end at ${at}`)
    assert.equal(new Set(node.choices.map(c=>c.label)).size,node.choices.length)
    for(const c of node.choices){
      assert(c.label.trim()&&Object.hasOwn(story.nodes,c.to))
      if(c.when?.flag)flags.add(c.when.flag)
      if(c.effect){
        effects.add(c.effect.flag??c.to)
        assert(Number.isSafeInteger(c.effect.affinity))
        if(c.effect.coins)assert(Number.isSafeInteger(c.effect.coins)&&c.effect.coins>0&&c.effect.flag)
      }
      walk(c.to,[...ancestors,at])
    }
  }
  walk(story.start,[])
  for(const recall of story.recall)assert(effects.has(recall.flag)&&recall.text.trim())
  assert.deepEqual(seen,new Set(Object.keys(story.nodes)))
  const reached=new Set()
  for(const hour of [2,9,12,17,20])for(const weather of [0,4])for(const friend of [0,39,40,100])for(const known of [true,false]){
    function explore(path=[]){
      const memory=new Map([...flags].map(f=>[f,known]));memory.set(`named:${name}:affinity`,friend)
      const state={hour,weather,raining:weather===4,memory},chat=conversation(name,state,()=>true)
      for(const c of path){const result=chat.select(c);assert(result&&!result.error)}
      reached.add(path.at(-1)?.to??story.start)
      for(const f of flags)assert.equal(memory.get(f),known)
      if(chat.node().end){assert.deepEqual(chat.choices(),[]);return}
      const choices=chat.choices()
      assert(choices.length>0)
      if(!path.length){
        assert(choices.length>=3)
        assert.equal(choices.some(c=>c.when?.affinity!=null),friend>=40)
      }
      for(const c of choices)explore([...path,c])
    }
    explore()
  }
  assert.deepEqual(reached,seen,`${name}: conditions hide a node`);visited+=reached.size
  values.clear();memory=memories();memory.set(`named:${name}:affinity`,40)
  let paid=0,canPay=false
  const state={hour:10,weather:0,memory},earn=(_,n)=>{if(canPay)paid+=n;return canPay}
  const chat=conversation(name,state,earn),event=chat.choices().find(c=>c.when?.affinity)
  assert(chat.select(event));assert.equal(chat.select(event),null)
  const award=chat.choices().find(c=>c.effect?.coins)
  assert(chat.select(award).error);assert.equal(affinity(memory,name),40);assert.equal(paid,0)
  canPay=true;assert.equal(chat.select(award).coins,paid);assert(paid>0)
  assert.equal(chat.select(award),null);assert.equal(paid,award.effect.coins)
  const restored=memories(),again=conversation(name,{...state,memory:restored},earn)
  assert(!again.choices().includes(event))
  assert.equal(again.text(),story.recall.find(r=>r.flag===award.effect.flag).text)
  assert.notEqual(again.text(),story.nodes[story.start].text)
  assert.equal(affinity(restored,name),48)
  assert(JSON.parse(values.get(key)).every(([,v])=>typeof v==='boolean'||Number.isFinite(v)))
}
console.log(`${profiles.length} identities, ${visited} reachable nodes, legacy migration, conditions, one-time rewards and reload passed`)
