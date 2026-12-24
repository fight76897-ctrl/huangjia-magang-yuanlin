// Card and board tables without a page, and the dance floor's rules: computer
// players must finish every game by legal moves, and a chart must be playable.
import assert from 'node:assert/strict'
import uno from '../../src/gameplay/party/tables/uno.js'
import landlord from '../../src/gameplay/party/tables/landlord.js'
import rps from '../../src/gameplay/party/tables/rps.js'
import gomoku from '../../src/gameplay/party/tables/gomoku.js'
import {seeded} from '../../src/gameplay/party/arena.js'
import {LENGTHS,WINDOWS,beatAt,createPlay,grade,judge,makeChart,wanted} from '../../src/gameplay/sports/rhythm.js'

function play(game,config,seed){
  const random=seeded(seed)
  const seats=Array.from({length:config.seats??game.players},(_,index)=>({index,id:'s'+index,name:'玩家'+index,bot:true}))
  const logic=game.host({seats,config,say(){},name:i=>seats[i].name,random})
  let moves=0,idle=0
  while(!logic.over()){
    assert(++moves<3000,`${game.id} seed ${seed} never ends`)
    // Time passes for games that wait between rounds or watch for a slip.
    if(logic.tick?.(.5)){idle=0;continue}
    const pending=logic.pending()
    if(!pending.length){assert(++idle<60,`${game.id} seed ${seed} stalls`);continue}
    idle=0
    for(const seat of pending){
      if(logic.over())break
      if(!logic.pending().includes(seat))continue
      const action=logic.bot(seat)
      assert(action&&(logic.act(seat,action)||logic.act(seat,logic.auto(seat))),`${game.id} seed ${seed} illegal ${JSON.stringify(action)}`)
    }
    for(const s of seats)JSON.stringify(logic.view(s.index))
  }
  const {rank}=logic.over()
  assert.deepEqual([...rank].sort((a,b)=>a-b),seats.map(s=>s.index),`${game.id} ranking`)
  return moves
}

for(const [game,configs] of [[uno,[{},{seats:2}]],[landlord,[{}]],[rps,[{seats:2},{seats:8}]],[gomoku,[{}]]]){
  for(const config of configs){
    let most=0
    for(let seed=1;seed<=(game.id==='gomoku'?12:60);seed++)most=Math.max(most,play(game,{...config},seed))
    console.log(game.id,JSON.stringify(config),'finishes, longest',most,'turns')
  }
}

for(const game of [uno,landlord,rps,gomoku]){
  for(let seats=2;seats<=8;seats++){
    for(let seed=1;seed<=5;seed++)play(game,{seats},seed)
  }
  console.log(game.id,'2 through 8 seats completed with full rankings')
}

// Seven players still alternate black and white, rotating within each side.
{
  const seats=Array.from({length:7},(_,index)=>({index}))
  const rules=gomoku.host({seats,say(){},name:String,random:()=>0})
  for(const [i,seat] of [0,1,2,3,4,5,6,1,0].entries()){
    assert.deepEqual(rules.pending(),[seat])
    assert(rules.act(seat,{k:'put',i:15*(i%2)+Math.floor(i/2)}))
  }
  assert.deepEqual(rules.over().winners,[0,2,4,6])
}

// The dance floor.
for(let seed=1;seed<=50;seed++){
  const chart=makeChart(seeded(seed))
  assert.equal(chart.rounds.length,LENGTHS.length)
  for(const [i,r] of chart.rounds.entries()){
    assert.equal(r.arrows.length,LENGTHS[i])
    assert.equal(r.arrows.filter(a=>a.rev).length,i<8?0:i<12?1:2)
    assert(Math.abs(beatAt(chart,r.hit)-(i*4+3))<1e-9,'mark on the fourth beat')
    if(i)assert(r.bar>chart.rounds[i-1].hit+WINDOWS.bad,'bars do not overlap')
  }
  const perfect=createPlay(chart),idle=createPlay(chart)
  for(const r of chart.rounds){
    for(const a of r.arrows)perfect.input(wanted(a))
    assert.equal(perfect.beat(r.hit+.01).kind,'perfect')
  }
  assert.equal(grade(perfect.stats,chart.rounds.length),'S');assert.equal(perfect.stats.hits,16)
  idle.advance(chart.end+1);assert.equal(idle.stats.miss,16);assert.equal(idle.stats.score,0);assert(idle.done)
}
{
  const chart=makeChart(seeded(7)),p=createPlay(chart),r=chart.rounds[0],first=wanted(r.arrows[0])
  p.input(first);assert.equal(p.input(['left','down','up','right'].find(d=>d!==wanted(r.arrows[1]))),'wrong');assert.equal(p.progress,0)
  assert.equal(p.beat(r.hit-1),'early');assert.equal(p.index,0)
  assert.equal(p.beat(r.hit).kind,'miss','an unfinished row misses')
}
assert.equal(judge(0),'perfect');assert.equal(judge(-.1),'great');assert.equal(judge(.17),'good');assert.equal(judge(.25),'bad');assert.equal(judge(.3),null)
console.log('Table and dance rules hold')
