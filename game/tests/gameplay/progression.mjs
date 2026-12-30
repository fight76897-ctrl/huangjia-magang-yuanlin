import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createProgress,localDay} from '../../src/gameplay/progression/progress.js'
import {achievements,levels,rank,sources,legacyPeople,upgradeXP} from '../../src/gameplay/progression/data.js'
import {memories} from '../../src/narrative/memories/encounters.js'
import {profiles} from '../../src/narrative/characters/named-profiles.js'

function setup(memory=new Map(),clock=new Date(2026,11,30,23,59)){
  const notices=[],sounds=[],changes=[],state={memory,hour:23.9}
  const p=createProgress({state,memory,now:()=>clock,notice:s=>notices.push(s),sound:id=>sounds.push(id)})
  const off=p.subscribe(e=>changes.push(e))
  return {p,memory,notices,sounds,changes,clock,state,off}
}
test('new diary is read-only; tables are complete and every threshold is exact',()=>{
  const {p,memory}=setup()
  assert.deepEqual([p.xp,p.level,p.title],[0,1,levels[0].title])
  assert.equal(new Set(achievements.map(a=>a.id)).size,30)
  assert.deepEqual(legacyPeople,profiles.map(p=>p.id))
  for(const a of achievements)assert(Object.hasOwn(p.refresh().stats,a.metric),a.id)
  for(const row of levels){
    assert.equal(rank(row.xp).level,row.level)
    if(row.xp)assert.equal(rank(row.xp-1).level,row.level-1)
  }
  let panel
  const back=()=>{}
  p.journal({panel:(...args)=>panel=args,cmd:id=>id,back})
  assert.equal(panel[4],back);assert.equal(panel[3].match(/data-badge=/g).length,30);assert.equal(memory.size,0)
})
test('20 ranks, five titles, exact cumulative requirements and cap',()=>{
  const {p}=setup()
  assert.equal(levels.length,20)
  for(let lv=1;lv<=20;lv++){
    assert.equal(p.level,lv);assert.equal(p.title,['新生','熟面孔','社团常客','马岗通','校园传说'][Math.floor((lv-1)/4)])
    if(lv===20)break
    const need=100+40*(lv-1)
    assert.equal(upgradeXP(lv),need);assert.equal(p.refresh().next-p.xp,need)
    p.award('daily',{xp:need-.25});assert.equal(p.level,lv);p.award('daily',{xp:.25})
  }
  assert.equal(p.xp,8740);p.award('daily',{xp:50});assert.equal(p.level,20);assert.equal(p.refresh().next,null)
})
test('exact award table, sixth award at 25 percent, no wager XP or quota usage',()=>{
  for(const [source,options,full] of [
    ...[1,2,3,4,5].map(stars=>['delivery',{stars},stars===5?25:20]),
    ['race',{},30],['race',{won:true},45],['trail',{},30],['trail',{won:true},45],
    ['chapter',{},80],['affinity',{},40],['street',{},15],['party',{},15],['party',{won:true},15]
  ]){
    const {p,memory}=setup()
    assert.equal(p.award('party',{wager:50,won:true}),0);assert.equal(p.award('party',{wager:true}),0)
    assert.equal(memory.size,0)
    for(let i=0;i<5;i++)assert.equal(p.award(source,options),full,source)
    assert.equal(p.award(source,options),full/4,source)
    assert.equal(p.xp,full*5.25);assert.equal(memory.get('rep:xp'),full*5.25)
    assert.equal(setup(memory).p.xp,p.xp)
  }
})
test('five full awards per source, sixth reduced, reload and game clock do not reset it',()=>{
  const {p,memory,state,clock}=setup()
  for(let n=0;n<5;n++)assert.equal(p.award('delivery',{stars:5}),25)
  state.hour=0;memory.set('days',100)
  assert.equal(p.award('delivery',{stars:5}),6.25);assert.equal(p.award('race',{won:true}),45)
  const restored=setup(memory,clock).p
  assert.equal(restored.award('delivery',{stars:5}),6.25)
  clock.setMinutes(61);assert.equal(localDay(clock),20261231)
  assert.equal(restored.award('delivery',{stars:5}),25)
  assert.equal(restored.refresh().today.race,0)
})
test('local date, not UTC; daily tasks credit the given XP once per supplied daily id',()=>{
  const {p,clock,memory}=setup(new Map(),new Date(2026,11,31,23,58))
  assert.equal(localDay(clock.getTime()),20261231)
  for(let i=0;i<9;i++)assert.equal(p.award('daily',{id:i,xp:19}),19)
  assert.equal(p.xp,171);assert.equal(p.refresh().stats.dailyDays,1)
  assert.equal(setup(memory,clock).p.award('daily',{id:0,xp:5000}),0)
  clock.setMinutes(60);assert.equal(localDay(clock),20270101)
  assert.equal(p.award('daily',{id:0,xp:19}),19);assert.equal(p.refresh().stats.dailyDays,2)
  clock.setDate(0);assert.equal(p.award('daily',{id:0,xp:19}),0)
})
test('old records unlock achievements only, never XP or quota, including after reload',()=>{
  const old=[['delivery:done',6],['race:runs',5],['race:wins',2],['clubTrailPlays',3],['clubTrailWins',1],
    ['clubTrailLosses',2],['unsigned:chapter',2],['order:phase',3],['named:wang:affinity',80],
    ['named:jie:chat',6],['named:ouyang:affinity',0],['named:ouyang:photo',20],['met:arm',5],['dinner:photo0',true]]
  const memory=new Map(old),{p,notices,sounds}=setup(memory)
  const xp=0
  assert.equal(p.xp,xp);assert.equal(p.refresh().stats.known,2);assert.equal(p.refresh().stats.street,0)
  assert.equal(p.refresh().badges.find(b=>b.id==='bookmark').earned,1)
  assert.deepEqual([notices,sounds],[[],[]]);assert(!memory.has('named:jie:affinity'))
  assert.equal(memory.get('ach:bookmark'),1);assert(!memory.has('rep:xp'))
  for(const [id,value] of [...memory].slice(old.length))assert(id.startsWith('ach:')&&value===1,id)
  const saved=[...memory]
  for(let n=0;n<6;n++)assert.equal(setup(memory).p.refresh().xp,xp)
  assert.deepEqual([...memory],saved);assert.equal(p.award('chapter',{id:2}),0)
  assert.equal(p.award('chapter',{id:3}),80);assert.equal(p.award('chapter',{id:3}),0)
  memory.set('delivery:done',7);p.refresh();assert.equal(p.award('delivery',{stars:4}),20)
  assert.equal(setup(memory).p.xp,100);assert.equal(p.refresh().stats.delivery,7)
  memory.set('rep:xp',123.75);assert.equal(setup(memory).p.xp,123.75)
})
test('malformed saves and invalid inputs cannot grant XP or corrupt other keys',()=>{
  const seed=[['race:runs',Infinity],['unsigned:chapter',7],['delivery:done',-4],['other',true]]
  const {p,memory}=setup(new Map(seed))
  for(const invalid of [0,-1,NaN,Infinity,'10',true,Number.MAX_SAFE_INTEGER+1]){
    assert.equal(p.award('daily',{xp:invalid}),0);assert.equal(p.award('delivery',{stars:invalid}),0)
  }
  for(const source of ['__proto__','toString','invalid'])assert.equal(p.award(source),0)
  assert.equal(p.award('street',{won:false}),0);assert.equal(p.award('daily',{xp:20,id:{}}),0)
  assert.deepEqual([...memory],seed)
  assert.equal(p.award('party',{won:true,wager:100,xp:9999}),0)
  assert.equal(p.award('party',{won:true,wager:false,xp:9999}),15);assert.equal(p.refresh().stats.partyWins,1)
})
test('one combined level-up, change payload, unsubscribe, no XP from checking a badge',()=>{
  const {p,memory,notices,sounds,changes,off}=setup()
  p.award('daily',{xp:500,id:'today'})
  assert.equal(p.level,4);assert.equal(notices.length,1);assert.match(notices[0],/声望升级.*Lv\.4/)
  assert.deepEqual(sounds,['level']);assert.equal(changes.length,1)
  assert.deepEqual([changes[0].source,changes[0].added,changes[0].level],['daily',500,4])
  memory.set('garden:count',1);p.refresh();p.refresh()
  assert.deepEqual(changes[1].unlocked,['garden']);assert.equal(changes.length,2);assert.equal(p.xp,500)
  off();p.award('street');assert.equal(changes.length,2)
})
test('all 30 achievements attainable, permanent and individually dated',()=>{
  const {p,memory,clock}=setup()
  for(const [source,n] of Object.entries({delivery:28,race:5,trail:5,chapter:6,street:5,party:3,affinity:1})){
    for(let i=0;i<n;i++)assert(p.award(source,{stars:5,won:true})>0,source)
  }
  for(let n=0;n<7;n++){p.award('daily',{xp:1250,id:'route'});clock.setDate(clock.getDate()+1)}
  for(const id of legacyPeople.slice(0,3))memory.set(`named:${id}:affinity`,80)
  for(let i=0;i<6;i++)memory.set('dinner:photo'+i,true)
  for(const key of ['garden:count','calm:done','study','med:anatomy-pass'])memory.set(key,1)
  memory.set('capsules',8)
  const {badges,next}=p.refresh();assert.equal(next,null);assert.equal(p.level,levels.length)
  assert.equal(badges.length,30);assert(badges.every(b=>b.earned>=20261230&&b.value===b.target))
  memory.set('named:lin-zhixia:affinity',0);assert.deepEqual(setup(memory,clock).p.refresh().badges,badges)
})
test('production memories adapter only persists finite integers under its original log',()=>{
  const saved=new Map(),key='smu:encounters:v2'
  globalThis.localStorage={getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)}
  try{
    const {p}=setup(memories())
    for(const source of Object.keys(sources))p.award(source,{stars:4,won:true,xp:17})
    assert.deepEqual([...saved.keys()],[key]);assert.equal(setup(memories()).p.xp,p.xp)
    for(const [id,value] of JSON.parse(saved.get(key)))assert(/^(rep:|ach:)/.test(id)&&!id.startsWith('rep:badge:')&&Number.isFinite(value),id)
  }finally{delete globalThis.localStorage}
})
