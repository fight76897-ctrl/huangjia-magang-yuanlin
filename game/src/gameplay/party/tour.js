import {seeded} from '../../shared/utils/random.js'

// Only games with an explicit entry participate. In particular, the rifle and special modes never opt in.
const entries={
  territory:['圈地最多','90 秒',2],crown:['持冠最久','75 秒',2],colors:['站到目标格','约 1 分钟',3],
  flag:['夺旗回营','100 秒',2],zone:['守住得分区','96 秒',2],red:['绿行红停','105 秒',3],
  bomb:['传出炸弹','约 1 分钟',2],prop:['限时搜寻或躲藏','约 2 分钟',2],carball:['把球撞进对方门','2–3 分钟',1],
  hex:['留在地板上','约 1 分钟',2],spinner:['跳低杆避高杆','约 1 分钟',2],chairs:['停乐抢座','约 1 分钟',3],brawl:['守住浮台','约 1 分钟',2],
  uno:['先出完手牌','约 3 分钟',3],landlord:['叫分后出完牌','约 4 分钟',2],gomoku:['先连五子','约 3 分钟',2],rps:['赢下对拳','约 1 分钟',3],
  'pk-curl':['跟口令弯举','约 1 分钟',3],'pk-pull':['完成更多引体','45 秒',3],'pk-throw':['五球比准度','约 1 分钟',3],
  'pk-sprint':['跑完 60 米','约 15 秒',3],'pk-dragon':['合拍划桨','约 20 秒',3],
  'pk-swim':['游完 40 米','约 40 秒',2],'pk-dance':['跟拍得分','约 1 分钟',2],
  'race-avenue':['依次通过检查点','约 3 分钟',2],'race-ring':['依次通过检查点','约 3 分钟',2],
  'race-dorms':['依次通过检查点','约 4 分钟',2]
}
export const cupGames=['territory','crown','colors','flag','zone','red','bomb','prop','carball','hex','spinner','chairs','brawl']
export const eligible=id=>Object.hasOwn(entries,id)
export function details(id){
  if(!eligible(id))return null
  const [goal,time,touch]=entries[id]
  return {goal,time,touch:['','触控进阶','触控适中','触控友好'][touch]}
}
export const levels=[['easy','简单'],['normal','普通'],['hard','困难']]
const profiles={
  easy:{reaction:.22,error:.23,drift:.29,wait:1.4},normal:{reaction:.105,error:.09,drift:.105,wait:1},
  hard:{reaction:.045,error:.02,drift:.025,wait:.72}
}
export const difficulty=key=>Object.hasOwn(profiles,key)?profiles[key]:profiles.normal

// Sample only an existing controller's decisions. No position, visibility, speed, skill or cooldown writes.
// Between decisions, hold analog input but never replay one-shot actions.
export function botDriver(seed,key){
  const p=difficulty(key),states=new WeakMap()
  return (actor,dt,decide)=>{
    let state=states.get(actor)
    if(!state){
      const random=seeded(seed^Math.imul(actor.index+1,0x45d9f3b))
      state={random,due:p.reaction*(.6+random()*.4),elapsed:0,held:{x:0,z:0}}
      states.set(actor,state)
    }
    state.elapsed+=dt
    if(state.elapsed+1e-8<state.due)return {...state.held}
    const {random,elapsed}=state
    state.elapsed=0;state.due=p.reaction*(.8+random()*.4)
    const missed=random()<p.error
    const cmd={...decide(actor,elapsed)}
    const angle=(random()*2-1)*p.drift*(missed?3:1),c=Math.cos(angle),s=Math.sin(angle)
    const x=cmd.x||0,z=cmd.z||0
    cmd.x=x*c-z*s;cmd.z=x*s+z*c
    if(cmd.steer!=null)cmd.steer=Math.max(-1,Math.min(1,cmd.steer+angle))
    if(missed){cmd.punch=cmd.jump=cmd.special=cmd.boost=false;delete cmd.dash}
    const {steer,throttle,boost,drift}=cmd
    state.held={x:cmd.x,z:cmd.z,steer,throttle,boost,drift}
    return cmd
  }
}

export function tableAI(seed,key){
  const p=difficulty(key),rng=seeded(seed^0x3b872ec1)
  return {
    delay:(logic,i)=>p.wait*(logic.delay?.(i)??.7+rng()*.9),
    move:(logic,i)=>rng()<p.error?logic.auto(i):logic.bot(i)
  }
}

// A mistake consumes thinking time, never changing an event's existing action speed or score formula.
export function contestAI(game,seed,index,key){
  const rnd=seeded(seed^Math.imul(index+1,0x74eb1)),plan=game.bot(rnd),p=difficulty(key)
  const delay=p.reaction*(1+rnd())+(rnd()<p.error?1.2:0)
  const missed=Array.from({length:6},()=>rnd()<p.error)
  const timed=game.sport==='race'||game.sport==='clubSwim'
  const actual=plan.secs+delay+missed.filter(Boolean).length*.5
  return elapsed=>{
    let t=Math.max(0,(timed?elapsed:Math.min(elapsed,plan.secs))-delay),stalled=false
    for(let i=0;i<missed.length;i++)if(missed[i]){
      const lapse=Math.min(.5,Math.max(0,t-plan.secs*(i+1)/7))
      if(lapse>0&&lapse<.5)stalled=true
      t-=lapse
    }
    const fraction=Math.min(1,t/plan.secs)
    // A timed race includes lost time. A fixed set of reps cannot recover missed actions after the buzzer.
    const done=timed?elapsed>=actual:elapsed>=plan.secs
    const next=plan.at(timed&&done?1:fraction)
    if(timed&&done){
      const sprint=game.sport==='race'
      next.text=actual.toFixed(sprint?2:1)+' 秒'
      next.score=Math.round((sprint?10000:100000)-actual*100)
    }
    if(stalled||elapsed<=delay)next.speed=0
    return {...next,done}
  }
}

// Optional 60 Hz road-race decisions. No velocity, position, speed cap or knowledge of other cars.
export function roadDecisions(seed,key){
  const p=difficulty(key),period=Math.max(1,Math.ceil(p.reaction*60))
  return (slot,frame)=>{
    if(!Number.isInteger(slot)||!Number.isInteger(frame)||frame<period||frame%period)return false
    return seeded(seed^Math.imul(slot+1,0x45d9f3b)^frame)()>=p.error
  }
}

export function journal(memory){
  const store=memory??new Map()
  const read=(id,field)=>{
    if(!eligible(id))return 0
    const n=store.get(`party:${id}:${field}`)
    return Number.isFinite(n)?n:0
  }
  const write=(id,field,value)=>{
    if(eligible(id)&&Number.isFinite(value))store.set(`party:${id}:${field}`,value)
  }
  const recent=()=>Object.keys(entries).filter(id=>read(id,'recent')).sort((a,b)=>read(b,'recent')-read(a,'recent')).slice(0,6)
  return {
    read,recent,
    start(id){write(id,'recent',Math.max(Date.now(),read(recent()[0],'recent')+1))},
    favorite(id){write(id,'favorite',1-Number(!!read(id,'favorite')))},
    teach(id){write(id,'tutorial',1)},
    finish(id,place,score,won){
      if(!eligible(id)||!Number.isInteger(place)||place<1||place>8)return
      const old=read(id,'bestPlace'),high=read(id,'bestScore')
      write(id,'played',read(id,'played')+1)
      if(won)write(id,'wins',read(id,'wins')+1)
      if(!old||old>place)write(id,'bestPlace',place)
      if(!old||score>high)write(id,'bestScore',score)
      return {best:read(id,'bestPlace'),high:read(id,'bestScore'),record:!!old&&(old>place||score>high)}
    }
  }
}

export function schedule(seed,size){
  if(![3,5].includes(size))throw Error('Invalid cup length')
  const random=seeded(seed),order=[...cupGames]
  for(let i=0;i<size;i++){
    const pick=i+Math.floor(random()*(order.length-i))
    ;[order[i],order[pick]]=[order[pick],order[i]]
  }
  return order.slice(0,size)
}
export function startCup(seed,size,seats){
  return {seed,order:schedule(seed,size),index:0,points:Array(seats).fill(0),wins:Array(seats).fill(0)}
}
export function validCup(cup,id,options){
  const seats=options?.seats
  if(!cup||options?.stake||!Number.isInteger(seats)||seats<2||seats>8||!Number.isInteger(cup.seed)||
    !Array.isArray(cup.order)||![3,5].includes(cup.order.length)||!Number.isInteger(cup.index)||cup.index<0||
    cup.index>=cup.order.length||cup.order[cup.index]!==id||!schedule(cup.seed,cup.order.length).every((v,i)=>v===cup.order[i]))return false
  return ['points','wins'].every(k=>Array.isArray(cup[k])&&cup[k].length===seats&&
    cup[k].every(n=>Number.isInteger(n)&&n>=0&&n<=cup.index*(k==='points'?10:1)))
}
export function sameCup(a,b){
  return !!a&&!!b&&a.seed===b.seed&&a.index===b.index&&['order','points','wins'].every(k=>
    Array.isArray(a[k])&&Array.isArray(b[k])&&a[k].length===b[k].length&&a[k].every((v,i)=>v===b[k][i]))
}

const awards=[10,8,6,5,4,3,2,1]
// Totals are aligned to immutable participant slots, not to changing finish order or display names.
export function scoreCup(cup,players,rank,winners,draw){
  if(!cup||cup.index>=cup.order.length||players.length!==cup.points.length||rank.length!==players.length||
    new Set(rank).size!==players.length||!players.every(a=>rank.includes(a.id)))throw Error('Incomplete cup finish')
  const won=a=>!draw&&(winners?.length?winners.includes(a.id):a.id===rank[0])
  const gain=players.map(a=>draw?5:winners?.length>1?(won(a)?10:4):awards[rank.indexOf(a.id)])
  const next={...cup,index:cup.index+1,points:cup.points.map((n,i)=>n+gain[i]),wins:cup.wins.map((n,i)=>n+Number(won(players[i])))}
  const standings=players.map((p,i)=>({id:p.id,name:p.name,slot:i,gain:gain[i],points:next.points[i],wins:next.wins[i]}))
    .sort((a,b)=>b.points-a.points||b.wins-a.wins||a.slot-b.slot)
  return {next,standings,final:next.index===next.order.length}
}
