import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createProgress,localDay} from '../../src/gameplay/progression/progress.js'
import {dailyBoard} from '../../src/gameplay/today/daily.js'
import {tasksFor,pools} from '../../src/gameplay/today/daily-data.js'
import {storyRow,characterRows,currentSpots,actions,encounterTarget} from '../../src/gameplay/today/agenda.js'
import {wallet} from '../../src/gameplay/economy/commerce-wallet.js'
import {memories} from '../../src/narrative/memories/encounters.js'
import {accessible,routeBetween} from '../../src/world/map/routes.js'

function fixture(clock=new Date(2026,11,30,23,59),memory=new Map()){
  const state={memory,hour:11,weather:0,mode:'walk',crowdDensity:1,pos:{x:6,z:25}},now=()=>clock
  state.progress=createProgress({memory,state,now})
  let coins=0,fail=false,current=null
  const account={earn(label,amount){if(fail)return false;coins+=amount;return true}}
  const calls=[],kit={state,account,mission:()=>current,rules:{},available:()=>!current,
    phone:{close:()=>calls.push('close')},story:{status:()=>({index:0,entry:{title:'红书签'},hint:'再完成 1 单配送。',action:'查看普通订单'}),
      journal:()=>calls.push('journal'),start:()=>calls.push('story')},ui:{shortcut:k=>calls.push(k)}}
  const board=dailyBoard(kit,{now})
  return {state,memory,kit,now,board,clock,calls,get coins(){return coins},set fail(v){fail=v},set current(v){current=v}}
}
const finish=(f,task)=>{
  for(let i=0;i<task.goal;i++)f.state.progress.award(task.source,{stars:5,won:true})
}
test('three distinct, deterministic and repeatable daily tasks, using local calendar dates',()=>{
  const seen=new Set()
  for(let i=0;i<370;i++){
    const a=localDay(new Date(2026,0,1+i,0,0)),b=localDay(new Date(2026,0,1+i,23,59))
    const tasks=tasksFor(a)
    assert.deepEqual(tasks,tasksFor(b));assert.equal(tasks.length,3)
    assert.equal(new Set(tasks.map(t=>t.source)).size,3)
    for(const task of tasks){seen.add(task.id);assert(task.coins>0&&task.xp>0&&task.goal>0)}
  }
  assert.equal(seen.size,pools.flat().length)
})
test('positive settlements only, exact XP and coins once; no bonus feedback, wager or cross-source progress',()=>{
  for(let i=1;i<=12;i++){
    const f=fixture(new Date(2026,0,i)),{board,state,memory}=f
    const tasks=board.rows();assert.equal(memory.size,0)
    state.progress.award('daily',{xp:5,id:'unrelated'});state.progress.award('race',{won:true,wager:50})
    state.progress.award('party',{wager:true});state.progress.award('street',{won:false});state.progress.refresh()
    if(tasks[0].stars)state.progress.award('delivery',{stars:3})
    assert(board.rows().every(r=>r.count===0));assert.equal(f.coins,0)
    for(const task of tasks){
      assert(!board.claim(task.id,task.day).ok);finish(f,task)
      assert(board.rows().find(t=>t.id===task.id).ready)
      const before=state.progress.xp,money=f.coins
      assert(board.claim(task.id,task.day).ok);assert(!board.claim(task.id,task.day).ok)
      assert.equal(state.progress.xp,before+task.xp);assert.equal(f.coins,money+task.coins)
    }
    assert(board.rows().every(r=>r.claimed));assert.equal(state.progress.refresh().stats.dailyDays,1)
    board.dispose();assert(fixture(f.clock,memory).board.rows().every(t=>t.claimed))
  }
})
test('reload unfinished progress, midnight and year boundary, stale buttons, game time and date rollback',()=>{
  const f=fixture(new Date(2026,11,31,23,59)),{clock,board,state,memory}=f
  const old=board.rows()[0];finish(f,old);assert(board.rows()[0].ready)
  state.hour=0;memory.set('days',750);assert(board.rows()[0].ready)
  board.dispose();const loaded=fixture(clock,memory)
  assert(loaded.board.rows()[0].ready);clock.setMinutes(60)
  assert.equal(loaded.board.claim(old.id,old.day).reason,'stale')
  assert(loaded.board.rows().every(t=>t.day===20270101&&!t.claimed&&!t.count))
  const fresh=loaded.board.rows()[0];finish(loaded,fresh);assert(loaded.board.claim(fresh.id,fresh.day).ok)
  clock.setDate(clock.getDate()-12);assert(!loaded.board.claim(fresh.id,fresh.day).ok)
  assert(loaded.board.rows()[0].blocked)
})
test('a rejected wallet credits only the missing leg on retry, even after reloading',()=>{
  const f=fixture(),task=f.board.rows()[0];finish(f,task);f.fail=true
  const before=f.state.progress.xp
  assert.equal(f.board.claim(task.id,task.day).reason,'wallet');assert.equal(f.coins,0)
  assert.equal(f.state.progress.xp,before+task.xp);f.board.dispose()
  const copy=fixture(f.clock,f.memory)
  assert(copy.board.rows()[0].pending);assert(copy.board.claim(task.id,task.day).ok)
  assert.equal(copy.coins,task.coins);assert.equal(copy.state.progress.xp,before+task.xp)
  assert(!copy.board.claim(task.id,task.day).ok)
})
test('the real wallet and memories survive reload; subscription stops cleanly; no new storage namespaces',()=>{
  const saved=new Map()
  globalThis.localStorage={getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)}
  try{
    const f=fixture(new Date(2026,6,2),memories());f.board.dispose()
    const first=f.board.rows()[0];finish(f,first);assert(!f.board.rows()[0].count)
    const w=wallet(),start=w.total(),board=dailyBoard({...f.kit,account:w},{now:f.now})
    finish(f,first);assert(board.claim(first.id,first.day).ok);board.dispose()
    const after=fixture(f.clock,memories());assert(after.board.rows()[0].claimed)
    assert.equal(wallet().total(),start+first.coins);assert.equal(wallet().data.history.length,1)
    assert.deepEqual([...saved.keys()].sort(),['smu:commerce:v1','smu:encounters:v2'])
    for(const [k,v] of JSON.parse(saved.get('smu:encounters:v2')))if(k.startsWith('today:'))assert(Number.isSafeInteger(v))
  }finally{delete globalThis.localStorage}
})
test('empty book, waiting and active mission never bypass gates, guest clock, custom destination or indoor rules',()=>{
  const f=fixture(),{kit,state,calls}=f,go=actions(kit),ctx={open:id=>calls.push(id)}
  assert.equal(storyRow(kit).action,'orders');go.main(ctx);assert.deepEqual(calls,['orders'])
  const manual=state.waypoint={target:{x:25,z:51,label:'原目的地'}}
  f.current={id:'race'};assert(go.main(ctx));assert(go.spot('club'));assert(go.daily({source:'delivery'},ctx))
  assert.equal(state.waypoint,manual);assert.equal(calls.length,1)
  f.current=null;state.inside={site:{id:1},room:'自习室'};assert(go.spot('club'));assert.equal(state.waypoint,manual)
  state.inside=null;kit.story.status=()=>({index:0,entry:{title:'红书签'},order:{},wait:true,action:'等到 16:00'})
  go.main(ctx);assert.equal(calls.at(-1),'journal');assert.equal(state.hour,11);assert.equal(state.waypoint,manual)
  assert(!go.spot('club'));assert.equal(state.waypoint.target.label,'光影社')
  f.current={id:'delivery',order:{story:true},goalLabel:'取餐'};kit.story.status=()=>({index:0,entry:{title:'红书签'},order:{}})
  go.main(ctx);assert.equal(state.waypoint,null)
})
test('near-unlock ranking and weather-aware schedules; room coordinates never become an outdoor waypoint',()=>{
  const {kit,state}=fixture()
  const row=(id,gap)=>({id,name:id,affinity:40-gap,level:2,done:1,episode:{requires:{affinity:40,level:2}}})
  kit.chains={states:()=>[row('zhou-yuan',14),row('su-qing',1),row('liang-jiawen',7)]}
  assert.equal(characterRows(kit)[0].id,'su-qing');state.hour=15
  assert.equal(encounterTarget(row('su-qing',1),state).stop.site,undefined)
  state.raining=true
  const wet=encounterTarget(row('su-qing',1),state)
  assert.equal(wet.stop.site,19);assert.notEqual(wet.target.x,wet.stop.x)
  assert.equal(actions(kit).character('su-qing'),'');assert.equal(state.waypoint.target.x,wet.target.x)
})
test('real stand windows, positions, bad weather, quiet campus and pursuit',()=>{
  const {kit,state}=fixture()
  for(const [id,from,to] of [['books',9,18.5],['club',9.5,19.5],['sweets',17,21.5]]){
    state.hour=from;const item=currentSpots(kit).find(s=>s.id===id),{x,z}=item.target
    assert(accessible(x,z)&&routeBetween([6,25],[x,z]).length>1,id)
    state.hour=to;assert(!currentSpots(kit).some(s=>s.id===id))
  }
  state.hour=17.5;assert.equal(currentSpots(kit).length,3)
  for(const key of ['quiet','activity']){state[key]=true;assert.equal(currentSpots(kit).length,0);state[key]=false}
  for(const weather of [4,5]){state.weather=weather;assert.equal(currentSpots(kit).length,0)}
  state.weather=0;kit.rules.wanted=true;assert.equal(currentSpots(kit).length,0)
})
test('a reduced sixth settlement counts exactly once; a reentrant award cannot pay twice',()=>{
  const {board,state,kit}=fixture(new Date(2026,11,31)),item=board.rows()[0]
  assert.equal(item.stars,4)
  for(let i=0;i<5;i++)state.progress.award('delivery',{stars:3})
  assert.equal(board.rows()[0].count,0)
  assert.equal(state.progress.award('delivery',{stars:5}),6.25)
  let calls=0
  const off=state.progress.subscribe(e=>{if(e.source==='daily'){calls++;assert(!board.claim(item.id,item.day).ok)}})
  const paid=[];kit.account.earn=(label,amount)=>{paid.push(amount);return true}
  assert(board.claim(item.id,item.day).ok);assert.equal(calls,1);assert.deepEqual(paid,[item.coins]);off()
})
test('only a Today detour is dropped when switching to the order or race lists; the closest locked chain remains visible',()=>{
  const {kit,state,calls}=fixture(),go=actions(kit),ctx={open:id=>calls.push(id)}
  go.spot('club');go.main(ctx);assert.equal(state.waypoint,null);assert.equal(calls.at(-1),'orders')
  go.spot('club');const manual=state.waypoint={target:{x:6,z:25,label:'手动标记'}}
  go.daily({source:'race'},ctx);assert.equal(state.waypoint,manual);assert.equal(calls.at(-1),'races')
  const row=(id,available,hours)=>({id,name:id,available,affinity:2,level:1,done:0,episode:{requires:{hours}}})
  kit.chains={states:()=>[row('zhou-yuan',true,[7,21]),row('su-qing',true,[7,21]),row('afei',false,[19,1]),row('xiaoqiu',false,[12,15])]}
  assert.deepEqual(characterRows(kit).map(r=>r.id),['zhou-yuan','xiaoqiu'])
})
