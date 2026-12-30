// Card and board games round a table. The inviter's screen keeps the whole
// state and sends each player only what that player may see; everybody else
// just draws it and sends back what they do.
import * as T from 'three'
import './table.css'
import {seeded} from './arena.js'
import {tableAI} from './tour.js'
import {guide,watchTools} from './tour-ui.js'

export const seatColors=['#ef5b5b','#4d8ef0','#f3b23c','#4fb46a','#a06be0','#27bcbc','#f07ab0','#97a355']
const REWARD=[120,60,30]

export function createTable(kit,game,config,net,done){
  const {chime}=kit
  const authority=config.authority===config.selfId
  const seats=config.players.map((p,index)=>({...p,index,bot:!!p.bot}))
  const me=Math.max(0,seats.findIndex(p=>p.id===config.selfId))
  const ai=tableAI(config.seed,config.options?.level),tour=done.tour
  let lesson,watch,fast=false,following=-1,turns=0
  const names=i=>i===me?'我':seats[i]?.name??'同学'

  const root=document.createElement('section');root.id='partyTable';root.dataset.game=game.id
  root.innerHTML=`<header><b></b><span class="tb-time"></span><p></p></header><button type="button" class="tb-exit">退出</button>
    <button type="button" class="tb-help">规则</button><ul class="tb-seats"></ul><div class="tb-center"></div>
    <div class="tb-actions"></div><div class="tb-hand"></div><div class="tb-shout" aria-live="polite"></div><div class="pt-card"></div>`
  document.body.append(root)
  const el=s=>root.querySelector(s)
  const card=el('.pt-card'),timeText=el('.tb-time'),status=el('header p'),seatList=el('.tb-seats'),shoutBox=el('.tb-shout')
  el('header b').textContent=game.name
  el('.tb-exit').onclick=()=>kit.finish()
  el('.tb-help').onclick=()=>rules(!card.dataset.show)
  if(tour){
    root.classList.add('tour-table')
    const tools=document.createElement('div');tools.className='tour-table-tools';root.append(tools)
    lesson=guide(root,game,tour,game.rules,tools,kit.finish)
    el('.tb-help').textContent=tour.online?'规则':'暂停'
    el('.tb-help').title=tour.online?'回顾规则':'暂停和回顾'
    el('.tb-help').onclick=()=>{if(!over)lesson.review()}
    watch=watchTools(tools,()=>{
      const live=last?.alive??[]
      following=live[(live.indexOf(following)+1)%live.length]??-1
      highlight()
    },()=>fast=canFast()&&!fast)
  }

  function rules(show){
    if(!show){delete card.dataset.show;return}
    card.innerHTML='<h3></h3><small></small><p></p><div><button type="button" class="main">知道了</button></div>'
    card.querySelector('h3').textContent=game.name
    card.querySelector('small').textContent='参考：'+game.ref
    card.querySelector('p').textContent=game.rules
    card.querySelector('button').onclick=()=>rules(false)
    card.dataset.show='rules'
  }

  let shoutTimer=0
  function shout(text,tone=''){
    shoutBox.textContent=text;shoutBox.dataset.tone=tone
    shoutBox.classList.remove('pop');void shoutBox.offsetWidth;shoutBox.classList.add('pop')
    clearTimeout(shoutTimer);shoutTimer=setTimeout(()=>shoutBox.classList.remove('pop'),1800)
  }

  const ui={
    me,seats,name:names,chime,shout,
    center:el('.tb-center'),hand:el('.tb-hand'),actions:el('.tb-actions'),
    color:i=>seatColors[i%seatColors.length],
    send(action){
      if(over||lesson?.paused)return
      if(lesson?.showing)lesson.hide()
      if(authority)play(me,action)
      else net.send({t:'act',action,sid:config.sid},config.authority)
    },
    button(label,run,{main,disabled,title}={}){
      const b=document.createElement('button');b.type='button';b.textContent=label
      if(main)b.className='main'
      if(title)b.title=title
      b.disabled=!!disabled;b.onclick=run
      return b
    },
    redraw(){if(last)draw(last)}
  }
  const screen=game.screen(ui)

  // ---------------------------------------------------------------- drawing
  let last=null,seen=0,deadline=0,over=false,leaving=false
  const canFast=()=>authority&&!over&&!!last?.seats?.[me]?.out&&seats.every((s,i)=>s.bot||last.seats[i]?.out)
  function highlight(){
    const watching=last?.seats?.[me]?.out&&!over
    if(watching&&!last.alive.includes(following))following=last.alive[0]??-1
    for(const [i,li] of [...seatList.children].entries())li.classList.toggle('tour-follow',!!watching&&i===following)
    if(watching)status.textContent='观战 '+names(following)+(fast?' · 4 倍':'')
    watch?.(watching&&last.alive.length>1,canFast())
  }
  function draw(v){
    last=v
    status.textContent=v.status??''
    for(const e of v.events??[])if(e.n>seen){
      seen=e.n
      if(!e.to||e.to===seats[me].id){
        shout(e.text,e.tone)
        if(e.beep)chime(...e.beep)
      }
    }
    deadline=v.left!=null?performance.now()+v.left*1000:0
    seatList.replaceChildren(...seats.map((s,i)=>{
      const info=v.seats?.[i]??{}
      const li=document.createElement('li')
      li.className=(info.turn?'turn':'')+(i===me?' me':'')+(info.out?' out':'')
      const dot=document.createElement('i');dot.style.background=ui.color(i)
      const name=document.createElement('b');name.textContent=names(i)+(s.bot?' · AI':'')
      const tag=document.createElement('span');tag.textContent=info.tag??''
      li.append(dot,name,tag)
      return li
    }))
    screen.render(v)
    if(tour){
      turns=v.actions??turns
      if(!canFast())fast=false
      highlight()
      if(!v.seats?.[me]?.out)status.textContent=tour.goal+' · '+(v.status??'')
    }
  }

  // ---------------------------------------------------------------- the authority
  let logic=null,clock=0,events=[],eventNo=0
  const timers=new Map()
  function say(text,tone='',{to,beep}={}){
    events.push({n:++eventNo,text,tone,to,beep})
    if(events.length>6)events.shift()
  }
  function arm(){
    const pending=logic.over()?[]:logic.pending()
    for(const seat of [...timers.keys()])if(!pending.includes(seat))timers.delete(seat)
    for(const seat of pending)if(!timers.has(seat))
      timers.set(seat,clock+(seats[seat].bot?ai.delay(logic,seat):logic.limit??30))
  }
  function sync(){
    arm()
    for(const s of seats){
      if(s.bot)continue
      const v=logic.view(s.index)
      v.actions=turns
      const human=[...timers].filter(([i])=>!seats[i].bot).map(([,at])=>at)
      const at=timers.get(s.index)??(human.length?Math.min(...human):null)
      v.left=at!=null&&[...timers.keys()].some(k=>!seats[k].bot)?Math.max(0,at-clock):undefined
      v.events=events
      if(s.index===me)draw(v)
      else net.send({t:'view',v,sid:config.sid},s.id)
    }
  }
  function settle(){
    sync()
    const result=logic.over()
    if(result&&!over)finish(result)
  }
  function play(seat,action){
    if(over||!action||!logic.act(seat,action))return false
    turns++
    timers.delete(seat)
    settle()
    return true
  }
  function finish(result){
    const data={t:'end',rank:result.rank,note:result.note??'',winners:result.winners,rewards:result.rewards,sid:config.sid}
    for(const s of seats)if(!s.bot&&s.index!==me)net.send(data,s.id)
    show(data)
  }

  // ---------------------------------------------------------------- the result
  function show({rank,note,winners,rewards}){
    if(over)return
    over=true;deadline=0;timeText.textContent=''
    const place=rank.indexOf(me),team=winners?.includes(me)
    const reward=rewards?.[me]??(winners?(team?100:20):(REWARD[place]??10))
    if(!config.options?.stake)kit.account.earn('派对游戏 · '+game.name,reward)
    const won=winners?team:place===0
    const draw=winners?.length===0||winners?.length===seats.length
    const settlement=done.result?.(draw?0:won?1:-1)
    lesson?.finish();watch?.(false,false)
    tour?.record(rank.map(i=>seats[i].id),last?.score?.[me]??rank.length-place,winners?.map(i=>seats[i].id),draw)
    shout(draw?'平局':won?'胜利！':winners?'惜败':`第 ${place+1} 名`,won?'good':'')
    chime(won?784:392,.3,.12,won?1568:220)
    // A short pause, so that the last card or move can be seen.
    setTimeout(()=>{
      if(leaving)return
      card.innerHTML=''
      const h=document.createElement('h3');h.textContent=(draw?'平局 · ':won?'胜利 · ':'结束 · ')+game.name
      const p=document.createElement('p');p.textContent=[note,!config.options?.stake&&`到账 ¥${reward}`,!done.receipt&&settlement].filter(Boolean).join('\n')
      const list=document.createElement('ol')
      for(const [i,seat] of rank.entries()){
        const li=document.createElement('li');li.className=seat===me?'me':''
        const dot=document.createElement('i');dot.style.background=ui.color(seat)
        const name=document.createElement('span');name.textContent=names(seat)
        const mark=document.createElement('em');mark.textContent=winners?(winners.includes(seat)?'胜':''):i<3?['冠军','亚军','季军'][i]:''
        li.append(dot,name,mark);list.append(li)
      }
      const row=document.createElement('div')
      const again=ui.button(authority?'再来一局':'等房主开下一局',()=>{again.disabled=true;done.again?.()},{main:true,disabled:!authority})
      row.append(again,ui.button('返回校园',()=>kit.finish()))
      card.append(h,p,done.receipt??'',list,row);card.dataset.show='result'
      if(tour){p.append(`\n共 ${turns} 手`);tour.result(card,row)}
    },1400)
  }

  // ---------------------------------------------------------------- the session
  const table={
    receive(from,d){
      if(authority){
        const seat=seats.findIndex(s=>s.id===from)
        if(seat<0||seats[seat].bot)return
        if(d.t==='leave')return table.drop(from)
        if(d.t==='act')play(seat,d.action)
        return
      }
      if(from!==config.authority)return
      if(d.t==='view')draw(d.v)
      else if(d.t==='end'){if(!over)show(d)}
      else if(d.t==='abort'){kit.notice('房主结束了这局游戏。');kit.finish()}
    },
    // A friend closed the game: a computer player takes over the seat.
    drop(id){
      const s=seats.find(s=>s.id===id)
      if(!s||s.bot||!authority)return
      s.bot=true;say(`${s.name} 离开了，AI 接手`)
      timers.delete(s.index);settle()
    },
    get phase(){return over?'over':'play'},
    config,seats,
    get logic(){return logic}
  }

  const scene=new T.Scene();scene.background=new T.Color(0x0b332d)
  if(authority){
    logic=game.host({seats,config,say,name:i=>seats[i].name,random:seeded(config.seed)})
    settle()
  }else status.textContent='发牌中…'

  function update(t,dt){
    if(leaving)return
    lesson?.tick(dt)
    if(lesson?.paused){if(deadline)deadline+=dt*1000;return}
    if(fast&&canFast())dt*=4
    if(deadline&&!over){
      const at=timers.get(me)??Math.min(...[...timers].filter(([i])=>!seats[i].bot).map(([,v])=>v))
      const left=Math.max(0,Math.ceil(authority&&Number.isFinite(at)?at-clock:(deadline-performance.now())/1000))
      timeText.dataset.urgent=String(left<=5)
      const text=`${left}s`
      if(timeText.textContent!==text){
        timeText.textContent=text
        if(left<=5&&left>0&&last?.seats?.[me]?.turn)chime(660,.06,.06)
      }
    }else if(timeText.textContent)timeText.textContent=''
    if(!authority||over)return
    clock+=dt
    if(logic.tick?.(dt))settle()
    if(over)return
    for(const [seat,at] of [...timers]){
      if(at>clock)continue
      timers.delete(seat)
      const bot=seats[seat].bot
      if(!play(seat,bot?ai.move(logic,seat):logic.auto(seat)))play(seat,logic.auto(seat))
      break
    }
  }

  function dispose(){
    if(leaving)return
    leaving=true
    const others=seats.filter(s=>!s.bot&&s.index!==me)
    if(!over){
      if(authority)for(const s of others)net.send({t:'abort',sid:config.sid},s.id)
      else net.send({t:'leave',sid:config.sid},config.authority)
    }
    clearTimeout(shoutTimer)
    screen.dispose?.()
    root.remove()
    done.closed?.()
  }

  return {own:true,table,stage:table,scene,update,press(){},dispose}
}
