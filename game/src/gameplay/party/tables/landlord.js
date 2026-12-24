// 斗地主: 54 cards, three players. Call for the landlord, then two farmers
// against one. Every usual combination is understood, bombs double the stake.
import {shuffle} from '../arena.js'

export const rank=id=>id<52?(id>>2)+3:id===52?16:17
const SUITS=['♠','♥','♣','♦']
const rankName=r=>({11:'J',12:'Q',13:'K',14:'A',15:'2',16:'小王',17:'大王'}[r]??String(r))
const order=(a,b)=>rank(b)-rank(a)||a-b

const consecutive=list=>list[list.length-1]<15&&list.every((v,i)=>!i||v===list[i-1]+1)
// What kind of play a set of cards is, or null if it is not one.
export function analyze(cards){
  const n=cards.length
  if(!n)return null
  const count=new Map()
  for(const id of cards)count.set(rank(id),(count.get(rank(id))??0)+1)
  const keys=[...count.keys()].sort((a,b)=>a-b),of=k=>count.get(k)
  const play=(type,main,len=1)=>({type,main,len,size:n})
  if(n===1)return play('single',keys[0])
  if(n===2&&keys.length===2)return keys[0]===16&&keys[1]===17?play('rocket',17):null
  if(keys.length===1)return n===2?play('pair',keys[0]):n===3?play('triple',keys[0]):n===4?play('bomb',keys[0]):null
  const triples=keys.filter(k=>of(k)>=3)
  if(n===4&&triples.length===1)return play('triple1',triples[0])
  if(n===5&&triples.length===1&&keys.length===2&&keys.some(k=>of(k)===2))return play('triple2',triples[0])
  if(n>=5&&keys.length===n&&consecutive(keys))return play('straight',keys[n-1],n)
  if(n>=6&&keys.length*2===n&&keys.every(k=>of(k)===2)&&consecutive(keys))return play('pairs',keys[keys.length-1],keys.length)
  // Aeroplanes: runs of triples, bare or with one single or one pair each.
  for(const [per,type] of [[3,'plane'],[4,'plane1'],[5,'plane2']]){
    const k=n/per
    if(!Number.isInteger(k)||k<2)continue
    const body=triples.filter(r=>r<15)
    for(let i=body.length-k;i>=0;i--){
      const run=body.slice(i,i+k)
      if(!consecutive(run))continue
      const rest=keys.map(r=>of(r)-(run.includes(r)?3:0)).filter(v=>v>0)
      if(per===3&&rest.length)continue
      if(per===5&&rest.some(v=>v%2))continue
      return play(type,run[k-1],k)
    }
  }
  const fours=keys.filter(k=>of(k)===4)
  if(fours.length){
    const main=fours[fours.length-1]
    if(n===6)return play('four2',main)
    if(n===8&&keys.every(k=>k===main||of(k)%2===0))return play('four2p',main)
  }
  return null
}
export function beats(a,b){
  if(a.type==='rocket')return true
  if(b.type==='rocket')return false
  if(a.type==='bomb'&&b.type!=='bomb')return true
  return a.type===b.type&&a.len===b.len&&a.size===b.size&&a.main>b.main
}
const labels={single:'单张',pair:'对子',triple:'三张',triple1:'三带一',triple2:'三带二',straight:'顺子',pairs:'连对',plane:'飞机',plane1:'飞机带翅膀',plane2:'飞机带对子',four2:'四带二',four2p:'四带两对',bomb:'炸弹！',rocket:'王炸！'}

function groups(hand){
  const g=new Map()
  for(const id of [...hand].sort((a,b)=>rank(a)-rank(b))){const r=rank(id);(g.get(r)??g.set(r,[]).get(r)).push(id)}
  return g
}
// How much it hurts to play these cards out of this hand.
function cost(hand,cards){
  const g=groups(hand),used=new Map()
  for(const id of cards)used.set(rank(id),(used.get(rank(id))??0)+1)
  let c=0
  for(const [r,k] of used){
    const have=g.get(r).length
    if(have===4&&k<4)c+=30
    else if(have===4)c+=40
    else if(k<have)c+=have===3?9:5
    if(r>=16)c+=g.has(16)&&g.has(17)?26:9
    else if(r===15)c+=6
    c+=r*.45*(k/cards.length)*2
  }
  return c
}
// k consecutive ranks holding at least "each" cards, ending above "above".
function runs(g,each,k,above){
  const out=[]
  for(let end=Math.max(above+1,3+k-1);end<15;end++){
    const run=Array.from({length:k},(_,i)=>end-k+1+i)
    if(run.every(r=>(g.get(r)?.length??0)>=each))out.push(run)
  }
  return out
}
// The smallest other cards to fly along as wings.
function wings(hand,taken,k,pair){
  const g=groups(hand.filter(id=>!taken.includes(id))),out=[]
  const prefer=[...g].sort((a,b)=>(a[1].length===(pair?2:1)?0:1)-(b[1].length===(pair?2:1)?0:1)||a[0]-b[0])
  for(const [,ids] of prefer){
    if(pair){if(ids.length>=2&&out.length<k*2)out.push(...ids.slice(0,2))}
    else for(const id of ids)if(out.length<k&&(ids.length<4))out.push(id)
    if(out.length>=(pair?k*2:k))break
  }
  return out.length===(pair?k*2:k)?out:null
}
// Every sensible way of beating "last", cheapest first.
export function answers(hand,last){
  const g=groups(hand),out=[]
  const add=cards=>{const a=cards&&analyze(cards);if(a&&beats(a,last))out.push(cards)}
  const {type,main,len}=last
  if(type!=='rocket'){
    const need={single:1,pair:2,triple:3,triple1:3,triple2:3}[type]
    if(need)for(const [r,ids] of g){
      if(r<=main||ids.length<need)continue
      const body=ids.slice(0,need)
      if(type==='triple1'){const w=wings(hand,ids,1);if(w)add([...body,...w])}
      else if(type==='triple2'){const w=wings(hand,ids,1,true);if(w)add([...body,...w])}
      else add(body)
    }
    if(type==='straight')for(const run of runs(g,1,len,main))add(run.map(r=>g.get(r)[0]))
    if(type==='pairs')for(const run of runs(g,2,len,main))add(run.flatMap(r=>g.get(r).slice(0,2)))
    if(type.startsWith('plane'))for(const run of runs(g,3,len,main)){
      const body=run.flatMap(r=>g.get(r).slice(0,3))
      if(type==='plane')add(body)
      else{const w=wings(hand,run.flatMap(r=>g.get(r)),len,type==='plane2');if(w)add([...body,...w])}
    }
    if(type==='four2'||type==='four2p')for(const [r,ids] of g)if(ids.length===4&&r>main){
      const w=wings(hand,ids,2,type==='four2p');if(w)add([...ids,...w])
    }
  }
  out.sort((a,b)=>cost(hand,a)-cost(hand,b))
  for(const [,ids] of g)if(ids.length===4)add(ids)
  if(g.has(16)&&g.has(17))add([g.get(16)[0],g.get(17)[0]])
  return out
}
// Opening a new round: shed long combinations and small cards first.
export function opening(hand,enemyLeft=99){
  if(analyze(hand))return [...hand]
  const g=groups(hand),options=[]
  const add=cards=>{if(cards&&analyze(cards))options.push(cards)}
  for(let len=12;len>=5;len--)for(const run of runs(g,1,len,0))add(run.map(r=>g.get(r)[0]))
  for(let len=8;len>=3;len--)for(const run of runs(g,2,len,0))add(run.flatMap(r=>g.get(r).slice(0,2)))
  for(let len=4;len>=2;len--)for(const run of runs(g,3,len,0)){
    const body=run.flatMap(r=>g.get(r).slice(0,3)),all=run.flatMap(r=>g.get(r))
    const w=wings(hand,all,len);if(w)add([...body,...w]);else add(body)
  }
  for(const [r,ids] of g){
    if(ids.length===3){
      const one=wings(hand,ids,1),two=wings(hand,ids,1,true)
      if(one&&rank(one[0])<14)add([...ids,...one]);else if(two&&rank(two[0])<12)add([...ids,...two]);else add(ids)
    }else if(ids.length===2){if(r<16)add(ids)}
    else if(ids.length===1)add(ids)
  }
  if(!options.length)return [...g.values()][0]
  const score=cards=>{
    const a=analyze(cards),low=Math.min(...cards.map(rank))
    let s=cards.length*4-low*1.6-cost(hand,cards)*.6
    // Do not feed somebody who is about to go out.
    if(enemyLeft===1&&a.type==='single')s-=40-a.main*2
    if(enemyLeft===2&&a.type==='pair')s-=30-a.main
    return s
  }
  return options.sort((a,b)=>score(b)-score(a))[0]
}
// How strong a fresh hand is, for calling the landlord.
function strength(hand){
  const g=groups(hand)
  let s=0
  if(g.has(16)&&g.has(17))s+=8
  else if(g.has(17))s+=4
  else if(g.has(16))s+=3
  s+=(g.get(15)?.length??0)*3+(g.get(14)?.length??0)*1.5+(g.get(13)?.length??0)*.5
  for(const [r,ids] of g)if(r<16&&ids.length===4)s+=6
  return s
}

function dealGame({count,say,name,random}){
  const roles=Array.from({length:count},(_,i)=>i)
  let hands,bottom,phase='bid',turn,landlord=null,highest=0,bidder=null,bidCount=0,last=null,passes=0,stake=1,winner=null,redeals=0
  let table=[null,null,null],played=[0,0,0]
  function deal(){
    const deck=shuffle(Array.from({length:54},(_,i)=>i),random)
    hands=roles.map(i=>deck.slice(i*17,i*17+17).sort(order));bottom=deck.slice(51)
    turn=Math.floor(random()*count);highest=0;bidder=null;bidCount=0;table=roles.map(()=>null)
  }
  deal()
  function crown(seat,bid){
    landlord=seat;stake=bid;hands[seat].push(...bottom);hands[seat].sort(order)
    phase='play';turn=seat;table=roles.map(()=>null)
    say(`${name(seat)} 当地主`,'good',{beep:[660,.25,.12,990]})
  }
  const next=s=>(s+1)%count
  function act(seat,a){
    if(winner!=null||seat!==turn)return false
    if(phase==='bid'){
      if(a.k!=='bid'||![0,1,2,3].includes(a.v)||a.v&&a.v<=highest)return false
      table[seat]=a.v?`叫 ${a.v} 分`:'不叫';bidCount++
      if(a.v){highest=a.v;bidder=seat}
      if(a.v===3)crown(seat,3)
      else if(bidCount>=count){
        if(bidder!=null)crown(bidder,highest)
        else if(++redeals<3){say('都不叫，重新发牌');deal()}
        else crown(turn,1)
      }else turn=next(seat)
      return true
    }
    if(a.k==='pass'){
      if(!last||last.seat===seat)return false
      table[seat]='不出';passes++
      turn=next(seat)
      if(passes>=count-1){last=null;passes=0;table=roles.map(()=>null)}
      else table[turn]=null
      return true
    }
    if(a.k!=='play'||!Array.isArray(a.cards)||new Set(a.cards).size!==a.cards.length||!a.cards.every(id=>hands[seat].includes(id)))return false
    const combo=analyze(a.cards)
    if(!combo||last&&last.seat!==seat&&!beats(combo,last.combo))return false
    hands[seat]=hands[seat].filter(id=>!a.cards.includes(id));played[seat]++
    table[seat]=[...a.cards].sort(order);last={seat,combo};passes=0
    if(combo.type==='bomb'||combo.type==='rocket'){stake*=2;say(labels[combo.type],'bad',{beep:[110,.5,.18,50]})}
    else if(['straight','pairs','plane','plane1','plane2'].includes(combo.type))say(labels[combo.type],'',{beep:[520,.2,.08,880]})
    if(!hands[seat].length){winner=seat;return true}
    if(hands[seat].length<=2)say(`${name(seat)} 只剩 ${hands[seat].length} 张`,'bad',{beep:[760,.15,.08,760]})
    turn=next(seat);table[turn]=null
    return true
  }
  function bot(seat){
    const hand=hands[seat]
    if(phase==='bid'){
      const s=strength(hand)+random()*2
      const want=s>=17?3:s>=13?2:s>=10?1:0
      return {k:'bid',v:want>highest?want:0}
    }
    const enemies=roles.filter(i=>i!==seat&&(seat===landlord||i===landlord))
    if(!last||last.seat===seat){
      const enemyLeft=Math.min(...enemies.map(i=>hands[i].length))
      // Hand the lead to a partner who is nearly out.
      const partner=seat!==landlord?roles.find(i=>i!==seat&&i!==landlord):null
      if(partner!=null&&hands[partner].length===1&&next(seat)===partner){
        const low=[...hand].sort((a,b)=>rank(a)-rank(b))[0]
        return {k:'play',cards:[low]}
      }
      return {k:'play',cards:opening(hand,enemyLeft)}
    }
    const options=answers(hand,last.combo)
    if(!options.length)return {k:'pass'}
    const best=options[0],combo=analyze(best)
    if(best.length===hand.length)return {k:'play',cards:best}
    const partner=seat!==landlord&&last.seat!==landlord
    if(partner){
      if(last.combo.main>=12||cost(hand,best)>9||hands[last.seat].length<=3||combo.type==='bomb'||combo.type==='rocket')return {k:'pass'}
    }else{
      const danger=hands[last.seat].length
      if((combo.type==='bomb'||combo.type==='rocket')&&danger>6&&hand.length>best.length+5&&random()>.18)return {k:'pass'}
      if(cost(hand,best)>18&&danger>7&&random()<.6)return {k:'pass'}
    }
    return {k:'play',cards:best}
  }
  return {
    limit:35,
    delay:()=>1+random()*1.1,
    pending:()=>[turn],
    act,
    view(seat){
      const mine=turn===seat
      return {
        phase,hand:hands[seat],landlord,bottom:landlord!=null?bottom:null,table,turn,highest,stake,
        last:last&&last.seat!==seat?last.combo:null,
        seats:hands.map((h,i)=>({tag:(i===landlord?'👑 ':'')+h.length+' 张',turn:i===turn})),
        status:(phase==='bid'?mine?'叫不叫地主？':`${name(turn)} 在考虑`:mine?last&&last.seat!==seat?'该你出了':'你先出':`轮到 ${name(turn)}`)+(landlord!=null?` · ${stake} 倍`:'')
      }
    },
    bot,
    auto(seat){
      if(phase==='bid')return {k:'bid',v:0}
      if(last&&last.seat!==seat)return {k:'pass'}
      return {k:'play',cards:opening(hands[seat])}
    },
    over(){
      if(winner==null)return null
      const lord=winner===landlord,winners=roles.filter(i=>lord?i===landlord:i!==landlord)
      // Spring: the other side never got a card down.
      const spring=lord?roles.every(i=>i===landlord||!played[i]):played[landlord]<=1
      const times=stake*(spring?2:1)
      const rewards=Object.fromEntries(roles.map(i=>[i,winners.includes(i)?Math.min(400,(i===landlord?60:30)*times+40):10]))
      return {rank:[winner,...winners.filter(i=>i!==winner),...roles.filter(i=>!winners.includes(i))],winners,rewards,
        note:`${lord?'地主':'农民'}胜 · ${times} 倍${spring?'（春天）':''}`}
    }
  }
}

// A two-player game leaves one hand undealt. In larger games, partners share
// one of the three hands and alternate on each successful bid, play or pass.
function host({seats,say,name,random}){
  const count=Math.min(3,seats.length)
  const groups=Array.from({length:count},(_,i)=>seats.filter(s=>s.index%count===i).map(s=>s.index))
  const active=i=>groups[i][0]
  const logic=dealGame({count,say,random,name:i=>name(active(i))})
  if(seats.length<=3)return logic
  return {
    ...logic,
    pending:()=>logic.pending().map(active),
    bot:i=>logic.bot(i%count),auto:i=>logic.auto(i%count),
    act(i,action){
      const role=i%count,team=groups[role]
      if(!team||active(role)!==i||!logic.act(role,action))return false
      if(!logic.over())team.push(team.shift())
      return true
    },
    view(i){
      const role=i%count,v=logic.view(role),turn=active(v.turn)
      return {...v,turn,role,players:groups.map(g=>g[0]),
        status:v.turn===role&&turn!==i?`队友 ${name(turn)} 出手`:v.status,
        seats:seats.map(({index:j})=>({tag:`${j%count+1} 组 · ${v.seats[j%count].tag}`,turn:turn===j}))}
    },
    over(){
      const result=logic.over()
      if(!result)return null
      return {...result,rank:result.rank.flatMap(i=>groups[i]),winners:result.winners.flatMap(i=>groups[i]),
        rewards:seats.map(s=>result.rewards[s.index%count])}
    }
  }
}

function pokerCard(id,cls='',onclick){
  const r=rank(id),e=document.createElement(onclick?'button':'div')
  if(onclick){e.type='button';e.onclick=onclick}
  const joker=r>=16,suit=joker?'':SUITS[id%4]
  e.className=`card ${cls}${joker?' joker':''}${(joker?r===17:id%2===1)?' red':''}`
  const put=(c,t)=>{const s=document.createElement('span');s.className=c;s.textContent=t;e.append(s)}
  put('rank',rankName(r));if(!joker){put('suit',suit);put('big',suit)}else put('big','🃏')
  e.setAttribute('aria-label',suit+rankName(r))
  return e
}

function screen(ui){
  const picked=new Set()
  let hint=0,hintFor=''
  return {
    render(v){
      for(const id of [...picked])if(!v.hand.includes(id))picked.delete(id)
      const mine=v.turn===ui.me
      const bottom=document.createElement('div');bottom.className='tb-bottom'
      bottom.append('底牌',...(v.bottom?v.bottom.map(id=>pokerCard(id)):[0,1,2].map(()=>{const e=document.createElement('div');e.className='card back';return e})))
      const plays=document.createElement('div');plays.className='tb-plays'
      const count=v.table.length
      for(let offset=1;offset<=count;offset++){
        const i=((v.role??ui.me)+offset)%count,seat=v.players?.[i]??i
        const row=document.createElement('div');row.className='tb-play'+(v.turn===seat?' now':'')
        const who=document.createElement('b');who.textContent=(v.landlord===i?'👑 ':'')+ui.name(seat)
        const cards=document.createElement('div');cards.className='cards'
        const t=v.table[i]
        if(Array.isArray(t))cards.append(...t.map(id=>pokerCard(id)))
        else{const em=document.createElement('em');em.textContent=t??(v.turn===i?'…':'');cards.append(em)}
        row.append(who,cards);plays.append(row)
      }
      ui.center.replaceChildren(bottom,plays)
      ui.hand.replaceChildren(...v.hand.map(id=>pokerCard(id,picked.has(id)?'sel':'',()=>{
        picked.has(id)?picked.delete(id):picked.add(id)
        this.render(v)
      })))
      const actions=[]
      if(mine&&v.phase==='bid'){
        actions.push(ui.button('不叫',()=>ui.send({k:'bid',v:0})))
        for(const n of [1,2,3])actions.push(ui.button(n+' 分',()=>ui.send({k:'bid',v:n}),{main:n===3,disabled:n<=v.highest}))
      }else if(mine){
        const cards=[...picked],combo=analyze(cards),ok=combo&&(!v.last||beats(combo,v.last))
        if(v.last)actions.push(ui.button('不出',()=>{picked.clear();ui.send({k:'pass'})}))
        actions.push(ui.button('提示',()=>{
          const key=v.hand.join()+'|'+JSON.stringify(v.last)
          if(key!==hintFor){hintFor=key;hint=0}
          const options=v.last?answers(v.hand,v.last):[opening(v.hand)]
          if(!options.length){ui.shout('没有能压的牌');return}
          picked.clear();for(const id of options[hint++%options.length])picked.add(id)
          this.render(v)
        }))
        actions.push(ui.button(combo&&ok?`出牌 · ${labels[combo.type].replace('！','')}`:'出牌',()=>{
          const out=[...picked];picked.clear();ui.send({k:'play',cards:out})
        },{main:true,disabled:!ok}))
      }else if(picked.size)actions.push(ui.button('重选',()=>{picked.clear();this.render(v)}))
      ui.actions.replaceChildren(...actions)
    }
  }
}

export default {
  id:'landlord',name:'斗地主',ref:'欢乐斗地主',players:3,table:true,
  brief:'双人单挑、三人经典、四人以上分三组接力出牌。',
  rules:'叫分最高的当地主，拿 3 张底牌，先出。双人局各发 17 张，另留一手不用。四人以上同组共享手牌，轮流操作。\n单张、对子、三带一、三带二、顺子、连对、飞机、四带二、炸弹、王炸。\n地主先出完地主赢，任一农民先出完农民赢。',
  host,screen
}
