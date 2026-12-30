// UNO with the standard 108 cards: match the colour or the face, call UNO on
// your last card but one, and get caught if you forget.
import {shuffle} from '../arena.js'

const COLORS=['r','y','g','b']
const colorName={r:'红',y:'黄',g:'绿',b:'蓝'}
const dot={r:'#dd3b34',y:'#e5a912',g:'#2f9e4f',b:'#2b6fd0'}
const faces={S:'⊘',R:'⇄',D:'+2',W:'★',F:'+4'}
export const DECK=(()=>{
  const d=[]
  for(const c of COLORS){
    d.push([c,'0'])
    for(let k=0;k<2;k++)for(const v of ['1','2','3','4','5','6','7','8','9','S','R','D'])d.push([c,v])
  }
  for(let k=0;k<4;k++)d.push(['w','W'],['w','F'])
  return d
})()
const points=id=>{const v=DECK[id][1];return v==='W'||v==='F'?50:'SRD'.includes(v)?20:+v}
const order=id=>{const [c,v]=DECK[id];return (COLORS.indexOf(c)+5)%5*100+'0123456789SRDWF'.indexOf(v)}

function face(id,cls='',onclick){
  const [c,v]=DECK[id],e=document.createElement(onclick?'button':'div')
  if(onclick){e.type='button';e.onclick=onclick}
  e.className=`uno ${c} ${cls}`
  const main=document.createElement('span');main.textContent=faces[v]??v
  const corner=document.createElement('small');corner.textContent=faces[v]??v
  e.append(corner,main)
  e.setAttribute('aria-label',(colorName[c]??'变色')+(faces[v]??v))
  return e
}

function host({seats,say,name,random}){
  const n=seats.length
  let deck=shuffle([...DECK.keys()],random),pile=[]
  const hands=seats.map(()=>[])
  let turn=Math.floor(random()*n),dir=1,color,drawn=null,winner=null,catchable=null,catchIn=0
  const called=new Set()
  const take=k=>{
    const out=[]
    for(let i=0;i<k;i++){
      // An empty draw pile is refilled from the cards already played.
      if(!deck.length&&pile.length>1)deck=shuffle(pile.splice(0,pile.length-1),random)
      if(deck.length)out.push(deck.pop())
    }
    return out
  }
  const give=(seat,k)=>{hands[seat].push(...take(k));called.delete(seat)}
  for(const h of hands)h.push(...take(7))
  let first=deck.pop()
  while(!/\d/.test(DECK[first][1])){deck.unshift(first);first=deck.pop()}
  pile=[first];color=DECK[first][0]
  const top=()=>DECK[pile[pile.length-1]]
  const next=(from,steps=1)=>((from+dir*steps)%n+n)%n
  function playable(seat,id){
    const [c,v]=DECK[id]
    // Draw four only when nothing else of the colour is held.
    if(v==='F')return !hands[seat].some(x=>DECK[x][0]===color)
    return c==='w'||c===color||v===top()[1]
  }
  function act(seat,a){
    if(winner!=null)return false
    if(a.k==='uno'){
      if(called.has(seat)||!(hands[seat].length===2&&seat===turn||catchable===seat))return false
      called.add(seat);if(catchable===seat)catchable=null
      say(`${name(seat)}：UNO！`,'good',{beep:[880,.18,.1,1320]});return true
    }
    if(a.k==='catch'){
      if(catchable==null||catchable===seat)return false
      say(`${name(seat)} 抓到 ${name(catchable)} 没喊 UNO，罚 2 张`,'bad',{beep:[240,.3,.1,120]})
      give(catchable,2);catchable=null;return true
    }
    if(seat!==turn)return false
    if(a.k==='draw'){
      if(drawn!=null)return false
      catchable=null
      const [c]=take(1)
      if(c==null){turn=next(seat);return true}
      hands[seat].push(c);called.delete(seat)
      if(playable(seat,c))drawn=c
      else turn=next(seat)
      return true
    }
    if(a.k==='pass'){
      if(drawn==null)return false
      drawn=null;turn=next(seat);return true
    }
    if(a.k!=='play'||!hands[seat].includes(a.card)||drawn!=null&&a.card!==drawn||!playable(seat,a.card))return false
    const [c,v]=DECK[a.card]
    if(c==='w'&&!COLORS.includes(a.color))return false
    hands[seat].splice(hands[seat].indexOf(a.card),1);pile.push(a.card)
    color=c==='w'?a.color:c;drawn=null;catchable=null
    if(hands[seat].length===1&&!called.has(seat)){catchable=seat;catchIn=1.6+random()*1.4}
    if(!hands[seat].length){winner=seat;say(`${name(seat)} 出完了！`,'good');return true}
    let steps=1
    if(v==='S'){steps=2;say(`${name(next(seat))} 被跳过`,'',{beep:[300,.12,.08,200]})}
    else if(v==='R'){dir=-dir;if(n===2)steps=2;say('换方向','',{beep:[500,.12,.08,300]})}
    else if(v==='D'||v==='F'){
      const victim=next(seat),k=v==='D'?2:4
      give(victim,k);steps=2
      say(`${name(victim)} +${k}`,'bad',{beep:[200,.25,.1,90]})
    }
    if(c==='w')say(`${name(seat)} 指定${colorName[color]}色`)
    turn=next(seat,steps)
    return true
  }
  function bot(seat){
    const hand=hands[seat]
    if(catchable===seat&&random()<.85)return {k:'uno'}
    if(drawn!=null)return playable(seat,drawn)?{k:'play',card:drawn,color:pickColor(seat,drawn)}:{k:'pass'}
    if(hand.length===2&&!called.has(seat)&&hand.some(id=>playable(seat,id))&&random()<.85)return {k:'uno'}
    const options=hand.filter(id=>playable(seat,id))
    if(!options.length)return {k:'draw'}
    const threat=hands[next(seat)].length
    const count=c=>hand.filter(x=>DECK[x][0]===c).length
    const value=id=>{
      const [c,v]=DECK[id]
      if(c==='w')return hand.length<=2?30:v==='F'&&threat<=2?25:-10
      if('SRD'.includes(v))return 8+(threat<=3?20:0)+count(c)
      return 6+count(c)*1.5+(+v)*.1
    }
    options.sort((x,y)=>value(y)-value(x))
    return {k:'play',card:options[0],color:pickColor(seat,options[0])}
  }
  function pickColor(seat,leaving){
    const rest=hands[seat].filter(x=>x!==leaving)
    return [...COLORS].sort((x,y)=>rest.filter(i=>DECK[i][0]===y).length-rest.filter(i=>DECK[i][0]===x).length)[0]
  }
  return {
    limit:25,
    pending:()=>[turn],
    act,
    // Computer players watch for a forgotten UNO.
    tick(dt){
      if(catchable==null||winner!=null)return false
      if((catchIn-=dt)>0)return false
      const hunters=seats.filter(s=>s.bot&&s.index!==catchable)
      catchIn=99
      if(seats[catchable].bot&&random()<.6)return act(catchable,{k:'uno'})
      return hunters.length&&random()<.55?act(hunters[Math.floor(random()*hunters.length)].index,{k:'catch'}):false
    },
    view(seat){
      return {
        hand:[...hands[seat]].sort((a,b)=>order(a)-order(b)),top:pile[pile.length-1],color,dir,turn,
        drawn:seat===turn?drawn:null,catchable,deck:deck.length,called:called.has(seat),
        can:seat===turn?hands[seat].filter(id=>playable(seat,id)&&(drawn==null||id===drawn)):[],
        seats:hands.map((h,i)=>({tag:h.length+' 张'+(called.has(i)&&h.length<=2?' · UNO':''),turn:i===turn})),
        status:turn===seat?drawn!=null?'摸到的牌可以出，也可以不出':'轮到你了':`轮到 ${name(turn)}`
      }
    },
    bot,
    auto:seat=>drawn!=null?{k:'pass'}:{k:'draw'},
    over(){
      if(winner==null)return null
      const value=i=>hands[i].reduce((s,id)=>s+points(id),0)
      const rank=seats.map(s=>s.index).sort((a,b)=>(a===winner?-1:b===winner?1:0)||value(a)-value(b))
      return {rank,note:`${name(winner)} 出完了手牌`}
    }
  }
}

function screen(ui){
  let picking=null
  const pickBox=()=>{
    const box=document.createElement('div');box.className='tb-pick'
    for(const c of COLORS){
      const b=ui.button(colorName[c],()=>{const card=picking;picking=null;ui.send({k:'play',card,color:c})})
      b.style.background=dot[c];box.append(b)
    }
    return box
  }
  return {
    render(v){
      if(picking!=null&&!v.can.includes(picking))picking=null
      const mine=v.turn===ui.me
      const pile=document.createElement('div');pile.className='tb-pile'
      const draw=document.createElement('button');draw.type='button';draw.className='uno back'
      draw.innerHTML='<span>UNO</span>';draw.title='摸牌';draw.disabled=!(mine&&v.drawn==null)
      draw.onclick=()=>ui.send({k:'draw'})
      pile.append(draw,face(v.top))
      const info=document.createElement('div');info.className='tb-color'
      const swatch=document.createElement('i');swatch.style.background=dot[v.color]
      info.append('当前颜色',swatch,`${colorName[v.color]} · ${v.dir>0?'顺时针 ↻':'逆时针 ↺'} · 牌堆 ${v.deck}`)
      ui.center.replaceChildren(pile,info,...(picking!=null?[pickBox()]:[]))
      const actions=[]
      if(mine)actions.push(ui.button('提示',()=>{
        const card=ui.hand.querySelector('.uno.can')
        if(card){
          card.classList.add('tour-pick');card.scrollIntoView({block:'nearest',inline:'center'})
          ui.shout('可以出 '+card.getAttribute('aria-label'))
        }else ui.shout(v.drawn==null?'没有合适的牌，摸一张':'可以选择不出')
      }))
      if(mine&&v.drawn==null)actions.push(ui.button('摸牌',()=>ui.send({k:'draw'})))
      if(mine&&v.drawn!=null)actions.push(ui.button('不出',()=>ui.send({k:'pass'})))
      if(v.hand.length<=2&&!v.called&&(mine&&v.hand.length===2||v.catchable===ui.me))actions.push(ui.button('UNO！',()=>ui.send({k:'uno'}),{main:true}))
      if(v.catchable!=null&&v.catchable!==ui.me)actions.push(ui.button(`抓 ${ui.name(v.catchable)} 没喊 UNO`,()=>ui.send({k:'catch'}),{main:true}))
      ui.actions.replaceChildren(...actions)
      ui.hand.replaceChildren(...v.hand.map(id=>{
        const can=v.can.includes(id)
        return face(id,mine?can?'can':'cant':'',can?()=>{
          if(DECK[id][0]==='w'){picking=id;this.render(v)}
          else ui.send({k:'play',card:id})
        }:undefined)
      }))
    }
  }
}

export default {
  id:'uno',name:'UNO',ref:'UNO（育碧桌游版）',players:4,table:true,
  brief:'颜色或数字对上就出牌，跳过、反转、+2、+4 整朋友。',
  rules:'颜色或数字（图案）相同就能出；★ 变色随时能出，+4 只有手里没有当前颜色时才能出。\n手里剩两张、出牌前按“UNO！”；忘了喊被别人抓到罚 2 张。\n谁先出完谁赢。',
  host,screen
}
