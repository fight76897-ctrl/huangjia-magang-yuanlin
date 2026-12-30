// From game/: node tests/gameplay/party-tour.mjs
import assert from 'node:assert/strict'
import {seeded} from '../../src/shared/utils/random.js'
import {botDriver,tableAI,contestAI,roadDecisions,levels,journal,eligible,cupGames,validCup,startCup,sameCup,scoreCup} from '../../src/gameplay/party/tour.js'
import uno from '../../src/gameplay/party/tables/uno.js'
import landlord from '../../src/gameplay/party/tables/landlord.js'
import gomoku from '../../src/gameplay/party/tables/gomoku.js'
import rps from '../../src/gameplay/party/tables/rps.js'
import {contests} from '../../src/gameplay/party/games/contests.js'
import {races,computerField} from '../../src/gameplay/missions/race.js'
import {raceGames} from '../../src/gameplay/party/games/races.js'

const store=new Map(),book=journal(store)
for(const id of ['shootout','special','__proto__','unknown']){
  assert(!eligible(id));book.start(id);book.favorite(id);book.teach(id);book.finish(id,1,4,true)
}
assert.equal(store.size,0)
book.favorite('bomb');book.start('bomb');book.start('hex');book.teach('bomb')
assert.deepEqual(book.recent(),['hex','bomb'])
assert.equal(book.finish('bomb',3,1,false).best,3)
assert.deepEqual(book.finish('bomb',1,4,true),{best:1,high:4,record:true})
assert.equal(book.finish('bomb',2,3,false).high,4)
assert.equal(book.read('bomb','wins'),1)
for(const [k,v] of store)assert(/^party:[a-z-]+:[A-Za-z]+$/.test(k)&&Number.isFinite(v))
let cups=0
for(const size of [3,5])for(let n=2;n<=8;n++)for(let seed=1;seed<=50;seed++){
  const players=Array.from({length:n},(_,i)=>({id:'p'+i,name:'same'})),rank=players.map(p=>p.id)
  let cup=startCup(seed,size,n)
  assert(sameCup(cup,startCup(seed,size,n)));assert.equal(new Set(cup.order).size,size)
  assert(cup.order.every(id=>cupGames.includes(id)&&eligible(id)))
  assert(!validCup(cup,cup.order[0],{seats:n,stake:50}))
  assert(!validCup({...cup,order:Array(size).fill('shootout')},'shootout',{seats:n}))
  assert(!validCup({...cup,points:Array(n).fill(1)},cup.order[0],{seats:n}))
  assert.throws(()=>scoreCup(cup,players,rank.slice(1)))
  for(let i=0;i<size;i++){
    assert(validCup(cup,cup.order[i],{seats:n}))
    const old=structuredClone(cup)
    const {next,final,standings}=scoreCup(cup,players,rank,i===1?['p0','p1']:undefined,i===2)
    assert.deepEqual(old,cup);assert.equal(final,i===size-1);assert.equal(standings[0].id,'p0')
    if(i===1)assert.deepEqual(next.points.slice(0,2),[20,18])
    if(i===2)assert.deepEqual(next.points.slice(0,2),[25,23])
    assert(!sameCup(cup,next));cup=next
  }
  cups++
}
const counts=[]
for(const [key] of levels){
  const driver=botDriver(71,key),a=Object.freeze({index:1,speed:4.8,skill:1}),out=[]
  let calls=0
  for(let i=0;i<300;i++){
    const cmd=driver(a,.016,()=>{calls++;return {x:.8,z:.6,punch:true,jump:true}})
    assert(Math.hypot(cmd.x,cmd.z)<=1+1e-9)
    out.push(cmd)
  }
  assert(out.filter(i=>i.punch).length<=calls);counts.push(calls)
}
assert(counts[0]<counts[1]&&counts[1]<counts[2])
const laneCounts=levels.map(([level])=>{
  const mayChange=roadDecisions(91,level),replay=roadDecisions(91,level)
  let changes=0
  for(let frame=0;frame<600;frame++){
    const value=mayChange(2,frame)
    assert.equal(value,replay(2,frame));changes+=Number(value)
  }
  return changes
})
assert(laneCounts[0]<laneCounts[1]&&laneCounts[1]<laneCounts[2])

function play(game,n,level,seed){
  const seats=Array.from({length:n},(_,index)=>({index,bot:true,id:'p'+index}))
  const ai=tableAI(seed,level),random=seeded(seed)
  const logic=game.host({seats,config:{seed,options:{level}},say(){},name:String,random})
  let moves=0,time=0
  for(let tick=0;tick<20000&&!logic.over();tick++){
    if(logic.tick?.(.1)){time+=.1;continue}
    const i=logic.pending()[0]
    if(i==null){time+=.1;continue}
    time+=ai.delay(logic,i)
    assert(logic.act(i,ai.move(logic,i))||logic.act(i,logic.auto(i)),game.id+' illegal move')
    moves++
  }
  assert(logic.over(),`${game.id} stalled: ${n} ${level} ${seed}`)
  const rank=logic.over().rank
  assert.deepEqual([...rank].sort((a,b)=>a-b),seats.map(s=>s.index))
  return {rank,moves,time}
}
let tables=0,events=0
for(const [level] of levels){
  for(const game of [uno,landlord,gomoku,rps])for(const n of [2,4,8])for(const seed of [13,71,901]){
    const first=play(game,n,level,seed)
    assert.deepEqual(first,play(game,n,level,seed));tables++
  }
  for(const game of contests)for(const seed of [13,71,901]){
    const plan=contestAI(game,seed,1,level),again=contestAI(game,seed,1,level)
    let last=0,done=false
    for(let t=0;t<=game.limit;t+=.2){
      const state=plan(t);assert.deepEqual(state,again(t))
      assert(Number.isFinite(state.score)&&state.score>=last,game.id);last=state.score
      if(state.done){done=true;break}
    }
    assert(done,game.id);events++
  }
}
let roads=0
for(const game of raceGames)for(const [level] of levels){
  const race=races.find(r=>r.id===game.race)
  const field=computerField(race,Array.from({length:6},(_,id)=>({id,bot:true})),37,0,roadDecisions(37,level))
  field.advance(1200)
  assert(field.drivers.length===6&&field.drivers.every(d=>Number.isFinite(d.done)&&d.done>0),game.id+' '+level)
  roads++
}
assert.equal(roads,9)
console.log({cups,tables,events,roads,decisionsPer300Ticks:counts,laneCounts,numericSaveKeys:store.size})
