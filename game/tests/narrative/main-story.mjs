import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {chapters,nextChapter,heard} from '../../src/narrative/events/unsigned-orders.js'
import {chooseReply,clues,endings,orderCheckpoint,outcome,resumeBook} from '../../src/narrative/events/order-book.js'
import {memories} from '../../src/narrative/memories/encounters.js'
import {courier} from '../../src/gameplay/missions/orders.js'

function journal(entries=[],data={}){
  const storage=new Map([['smu:encounters:v2',JSON.stringify(entries)],['smu:delivery:1',JSON.stringify(data)]])
  globalThis.localStorage={getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)}
  return ()=>{
    const memory=memories(),job=courier()
    resumeBook(job,memory)
    return {memory,job,entries:JSON.parse(storage.get('smu:encounters:v2'))}
  }
}

test('each chapter has all six outline fields, both original choices and the original threshold',()=>{
  const outline=readFileSync(new URL('../../docs/narrative/main-story.md',import.meta.url),'utf8')
  const parts=outline.split(/^### 第/m).slice(1)
  assert.equal(parts.length,6)
  for(const [i,c] of chapters.entries()){
    for(const heading of ['触发条件','地点','玩法','对话要点','分支','失败与重来'])assert(parts[i].includes(`**${heading}**`))
    assert.equal(c.after,i*2+1);assert.equal(nextChapter(i,c.after-1),null)
    assert.equal(nextChapter(i,c.after).index,i)
    for(const choice of c.choices)assert(parts[i].includes(choice.label)&&parts[i].includes('`'+choice.flag+'`'))
  }
})

test('all 64 delivery histories survive reload and end exactly once',()=>{
  const tally=[0,0,0]
  for(let path=0;path<64;path++){
    const reload=journal([['named:wang:affinity',47],['dinner:kept',true]])
    let found=0
    for(const [i,c] of chapters.entries()){
      const {memory,job}=reload(),choice=c.choices[(path>>i)&1]
      assert.equal(outcome(memory),null);assert.equal(job.data.chapter,i)
      job.record({stars:5,total:30})
      assert.equal(nextChapter(job.data.chapter,job.data.done).to,c.to)
      orderCheckpoint(memory,i).save(3);job.record({stars:4,total:22})
      const after=reload()
      assert.equal(orderCheckpoint(after.memory,i).phase(),3)
      assert(!chooseReply(after.job,after.memory,i,chapters[(i+1)%6].choices[0]))
      assert(chooseReply(after.job,after.memory,i,choice))
      assert(!chooseReply(after.job,after.memory,i,choice))
      const next=reload()
      assert.equal(next.job.data.earned,52*(i+1));assert.equal(next.memory.get('unsigned:chapter'),i+1)
      assert(heard(next.memory,choice.flag));assert.equal(clues(next.memory).length,i+1)
      assert(clues(next.memory).every(Boolean));assert.equal(orderCheckpoint(next.memory,i).phase(),0)
      assert(next.entries.every(([,v])=>typeof v==='boolean'||Number.isFinite(v)))
      assert.equal(next.memory.get('named:wang:affinity'),47);assert.equal(next.memory.get('dinner:kept'),true)
      if(choice.flag.startsWith('clue'))found++
    }
    const result=outcome(reload().memory),expected=path&32?0:found>=3?1:2
    assert.equal(result,endings[expected]);tally[expected]++
  }
  assert.deepEqual(tally,[32,16,16])
})

test('safe driving keeps the shared favor but cannot invent an order reply',()=>{
  const reload=journal([['unsigned:favor',true],['calm:done',1],['unsigned:chapter',1],['unsigned:keep',true]],{chapter:1,done:3})
  const {memory,job}=reload()
  assert.equal(clues(memory).length,1);assert(!clues(memory).join('').includes('热汤'))
  assert(chooseReply(job,memory,1,chapters[1].choices[0]))
  const after=reload().memory
  assert.equal(clues(after).length,2);assert.match(clues(after)[1],/节目/)
  assert(heard(after,'favor'));assert.equal(after.get('calm:done'),1)
  const old=journal([['unsigned:favor',true]],{chapter:2,done:4})()
  assert.match(clues(old.memory,old.job.data.chapter)[0],/热汤/)
})

test('old progress wins over a stale copy, checkpoints do not cross chapters',()=>{
  for(const [log,book,want] of [[3,1,3],[1,4,4],[true,0,0],[7,2,2]]){
    const reload=journal([['unsigned:chapter',log],['unsigned:keep',true]],{chapter:book,done:9})
    const {memory,job}=reload();assert.equal(job.data.chapter,want);assert.equal(reload().job.data.chapter,want)
    const check=orderCheckpoint(memory,want);check.save(1);assert.equal(check.carry(),null)
    check.save(2,{seconds:28,food:61,motor:1,pay:46,limit:98,skip:Infinity})
    const after=reload()
    assert.deepEqual(orderCheckpoint(after.memory,want).carry(),{seconds:28,food:61,motor:true,pay:46,limit:98})
    assert.equal(orderCheckpoint(after.memory,want+1).phase(),0)
    assert.equal(after.memory.get('order:skip'),undefined);assert(heard(after.memory,'keep'))
  }
})
