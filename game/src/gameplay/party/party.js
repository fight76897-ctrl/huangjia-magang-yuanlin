// The party launcher: picking a game, inviting the friends in the room, and
// keeping the two ends of a round talking to each other. Computer players take
// whatever seats are left, so every game also works alone.
import './party.css'
import './stakes.css'
import {createElement,UsersRound} from 'lucide'
import {createStakes,stakeOption,terms} from './stakes.js'
import {createStage,colors} from './stage.js'
import {createTable} from './table.js'
import {createContest} from './contest.js'
import {games,partyGames,tableGames,contests,raceGames} from './games/index.js'
import {racePreview} from './race-preview.js'
import {eligible,cupGames,journal,startCup,validCup,sameCup} from './tour.js'
import {tourLobby,roundUI,roadTour} from './tour-ui.js'

const botNames=['小马','阿岗','陈同学','李学长','王学姐','张胖子','林小花','黄大强','周学霸','吴小满']
const uid=()=>Math.random().toString(36).slice(2,10)
const WAIT=20

// launch(make) starts make(kit) as the running session, or returns null.
// compete(sport,versus) goes to where a sport is held and starts it there.
// drive(game,config,net,done) takes the player to a start line; without a
// config it is the ordinary race against computer drivers.
export function createParty({mp,account,progress,memory=progress?.memory,onInvite,notice,chime,launch,compete,drive,finish,look,name,ready}){
  const book=journal(memory)
  let current=null,waiting=null,offer=null,joined=null,tickTimer=0
  const choices=new Map()
  const friends=()=>mp?.active?mp.friends():[]
  const selfId=()=>mp?.room.selfId||'me'
  const send=(data,to)=>mp?.send('party',data,to)
  const stakes=createStakes({account,notice,send,friends,selfId})

  // ---------------------------------------------------------------- the panel
  const dialog=document.createElement('dialog');dialog.id='partyLobby'
  dialog.innerHTML=`<header><h2>派对游戏</h2><p></p><button type="button" class="pl-close">关闭</button></header><div class="pl-body"></div>`
  document.body.append(dialog)
  const body=dialog.querySelector('.pl-body'),sub=dialog.querySelector('header p')
  // Typing in the panel must not walk the player about.
  dialog.addEventListener('keydown',e=>e.stopPropagation())
  dialog.querySelector('.pl-close').onclick=()=>dialog.close()
  dialog.addEventListener('close',()=>{if(waiting)cancel();stakes.dismiss();for(const o of choices.values())o.stake=0})
  const node=(tag,props={},...children)=>{const e=Object.assign(document.createElement(tag),props);e.append(...children);return e}
  const roomButton=node('button',{type:'button',className:'pl-room',title:'联机房间',onclick:()=>{
    dialog.close();mp.open()
  }},createElement(UsersRound,{'aria-hidden':'true'}),'联机房间')
  if(mp?.open)sub.after(roomButton)
  const sections=[['闯关',partyGames],['赛车',raceGames],['运动',contests],['牌桌',tableGames]]
  const nav=node('nav',{className:'pl-nav'})
  nav.setAttribute('aria-label','游戏分类')
  body.before(nav)
  const headings=sections.map(([label,items])=>{
    const heading=node('h4',{textContent:`${label} · ${items.length}`})
    const button=node('button',{type:'button',textContent:label,onclick:()=>{
      heading.scrollIntoView({block:'start'});button.blur()
    }})
    nav.append(button)
    return heading
  })
  function highlight(){
    if(nav.hidden||!dialog.open)return
    const top=body.getBoundingClientRect().top+24
    let active=headings.length-1
    if(body.scrollTop+body.clientHeight<body.scrollHeight-2){
      while(active>0&&headings[active].getBoundingClientRect().top>top)active--
    }
    for(const [i,button] of [...nav.children].entries())button.setAttribute('aria-current',String(i===active))
  }
  body.addEventListener('scroll',highlight,{passive:true})
  const canHost=()=>!mp?.active||mp.room.role!=='guest'
  const ownsCup=from=>mp?.room?.peers?.some(p=>p.host&&p.id===from)===true
  const tour=tourLobby({body,nav,games,book,canHost,refresh:list,available:g=>!current&&!waiting&&ready(g),
    play(game,options){
      if(!game||current||waiting||!ready(game)||options?.cup&&!canHost())return
      const opts=options??{...settings(game),stake:0}
      const ids=friends().map(p=>p.id)
      if(ids.length)ask(game,opts,ids)
      else if(options?.cup)deal(uid(),game,opts,[])
      else solo(game)
    }})

  function sizeOf(game,options){
    if(options.seats)return options.seats
    const n=friends().length
    if((game.race||game.contest)&&n)return Math.min(n+1,8)
    return game.players??4
  }
  function settings(game){
    const options=optionsOf(game)
    return {...options,seats:sizeOf(game,options),...(eligible(game.id)&&{level:tour.level})}
  }
  const isTeam=(game,options)=>!!(game.teams||game.teamsFor?.(options))
  function optionsOf(game){
    let o=choices.get(game.id)
    if(!o){
      o=Object.fromEntries((game.options??[]).map(x=>[x.id,x.values[0][0]]))
      o.side='against'
      choices.set(game.id,o)
    }
    return o
  }
  function select(game,option){
    const o=optionsOf(game),seats=option.id==='seats',selected=seats?sizeOf(game,o):o[option.id]
    const s=node('select',{name:option.id,onchange:()=>{
      o[option.id]=seats||option.id==='stake'?Number(s.value):s.value
      if(game.id==='shootout'){
        if(seats&&o.mode!=='ffa')o.mode=o.seats%2?'ffa':`${o.seats/2}v${o.seats/2}`
        if(option.id==='mode'&&o.mode!=='ffa')o.seats=Number(o.mode[0])*2
      }
      const old=s.closest('.pl-card'),next=card(game)
      old.replaceWith(next)
      next.querySelector(`select[name="${option.id}"]`)?.focus({preventScroll:true})
    }})
    s.setAttribute('aria-label',`${game.name} ${option.label}`)
    for(const [value,label] of option.values)s.append(node('option',{value,textContent:label,selected:selected===value}))
    return node('label',{className:'pl-option'},option.label+' ',s)
  }
  function card(game){
    const o=optionsOf(game),n=friends().length
    const sizes=Array.from({length:7},(_,i)=>{
      const count=i+2,teams=game.id==='carball'||game.id==='gomoku'
      return [count,teams?`${count} 人 · ${Math.ceil(count/2)} 对 ${Math.floor(count/2)}`:`${count} 人`]
    })
    const options=[select(game,{id:'seats',label:'人数',values:sizes}),...(game.options??[]).map(x=>select(game,x))]
    if(account&&n&&sizeOf(game,o)===2){o.stake??=0;options.push(select(game,stakeOption))}
    else o.stake=0
    if(n&&isTeam(game,o)&&sizeOf(game,o)>2)options.push(select(game,{id:'side',label:'好友',values:[['against','对抗'],['with','和我同队']]}))
    const buttons=node('div')
    if(n){
      buttons.append(node('button',{type:'button',textContent:game.race?'邀请好友赛车':game.contest?'邀请好友 PK':'邀请好友一起',onclick:()=>invite(game)}))
      buttons.append(node('button',{type:'button',className:'alt',textContent:game.race?'单人跑（对手是 AI）':'只和 AI 玩',onclick:()=>solo(game)}))
    }else buttons.append(node('button',{type:'button',textContent:game.race?'单人跑（对手是 AI）':game.contest?'挑战 AI':'开始',onclick:()=>solo(game)}))
    const item=node('div',{className:'pl-card'},node('h3',{textContent:game.name}),
      node('p',{textContent:game.brief}),node('div',{className:'pl-options'},...options),buttons)
    item.dataset.game=game.id
    if(game.race)item.querySelector('h3').after(racePreview(game))
    tour.decorate(item,game)
    return item
  }
  function list(){
    if(waiting)return lobby()
    const n=friends().length
    nav.hidden=roomButton.hidden=false
    sub.textContent=n?`${n} 位好友在线 · 空位由 AI 补齐`:'2 至 8 人 · AI 补位'
    const scroll=body.scrollTop
    tour.draw(()=>sections.flatMap(([,items],i)=>[headings[i],...items.map(card)]),card)
    body.scrollTop=scroll
    highlight()
  }
  // A contest that is over, seen from outside its event, is out of the way.
  function tidy(){
    const stage=(current?.game.contest||current?.game.race)&&current.session.stage
    if(stage&&stage.phase==='over'&&stage.watching)stage.close()
  }
  function open(gameId){
    tidy()
    if(current){notice('这局还没结束。');return}
    tour.reset()
    list()
    if(!dialog.open)dialog.showModal()
    document.activeElement?.blur()
    if(gameId){
      const target=[...body.querySelectorAll('[data-game]')].find(el=>el.dataset.game===gameId)
      target?.scrollIntoView({block:'start'})
      target?.querySelector('select')?.focus({preventScroll:true})
    }
    highlight()
  }
  // Straight from an event already under way to a contest in it.
  function challenge(sport){
    const game=contests.find(g=>g.sport===sport)
    tidy()
    if(!game||current)return
    open(game.id)
  }

  // ---------------------------------------------------------------- hosting
  function invite(game){
    const ids=friends().map(f=>f.id)
    if(!ids.length)return solo(game)
    const options=settings(game)
    if(options.stake){
      stakes.confirm(game,options,peer=>{
        if(dialog.open&&!waiting&&!current&&ready(game))ask(game,options,[peer])
      })
      return
    }
    ask(game,options,ids)
  }
  function ask(game,options,ids){
    cancel()
    const sid=uid()
    waiting={sid,game,options,invited:new Map(ids.map(id=>[id,'wait'])),looks:new Map(),until:Date.now()+WAIT*1000}
    if(options.stake)optionsOf(game).stake=0
    for(const id of ids)send({t:'invite',sid,game:game.id,options},id)
    tick()
    lobby()
  }
  const states={wait:'等待中…',yes:'已加入 ✓',no:'不参加',busy:'在忙'}
  function lobby(){
    if(!waiting)return
    tour.hide()
    nav.hidden=roomButton.hidden=true
    const left=Math.max(0,Math.ceil((waiting.until-Date.now())/1000))
    sub.textContent=waiting.options.cup?`派对杯 · ${waiting.options.cup.order.length} 站`:`邀请好友玩「${waiting.game.name}」`
    const listing=node('ul',{},...[...waiting.invited].map(([id,state])=>node('li',{textContent:`${mp.name(id)}　${states[state]}`})))
    body.replaceChildren(node('div',{className:'pl-wait'},
      node('h3',{textContent:`${waiting.game.name} · ${left} 秒后${waiting.options.stake?'邀请失效':'自动开始'}`}),listing,
      node('p',{textContent:waiting.options.stake?terms(waiting.options.stake):`${waiting.options.seats} 人局 · 空位由电脑补齐`}),
      ...(waiting.options.stake?[]:[node('button',{type:'button',textContent:'现在开始',onclick:begin})]),
      node('button',{type:'button',className:'alt',textContent:'取消',onclick:()=>{cancel();list()}})))
  }
  function tick(){
    clearTimeout(tickTimer)
    if(!waiting)return
    if(waiting.looks.size>=waiting.options.seats-1||Date.now()>=waiting.until||[...waiting.invited.values()].every(s=>s!=='wait'))return begin()
    lobby()
    tickTimer=setTimeout(tick,500)
  }
  function cancel(){
    clearTimeout(tickTimer)
    if(!waiting)return
    for(const [id,state] of waiting.invited)if(state==='yes'||state==='wait')send({t:'cancel',sid:waiting.sid},id)
    waiting=null
  }
  function roster(game,options,humans){
    const size=sizeOf(game,options),own={id:selfId(),name:name(),bot:false,look:look()}
    const players=[own,...humans.slice(0,size-1)]
    // A computer never borrows the name of somebody who is playing.
    const taken=new Set(players.map(p=>p.name))
    const pool=botNames.filter(n=>!taken.has(n)).sort(()=>Math.random()-.5)
    while(players.length<size)players.push({id:'bot'+players.length,name:pool[players.length%pool.length],bot:true,variant:Math.floor(Math.random()*12)})
    players.forEach((p,i)=>p.color=colors[i%colors.length])
    if(isTeam(game,options)){
      // Friends stand with the host or against, as chosen; computers even the sides.
      const capacity=[Math.ceil(size/2),Math.floor(size/2)],count=[1,0]
      players[0].team=0
      const want=options.side==='with'&&size>2?0:1
      for(const p of players.slice(1)){
        const preferred=p.bot?Number(count[0]>count[1]):want
        p.team=count[preferred]<capacity[preferred]?preferred:1-preferred
        count[p.team]++
      }
      // Team games expect the sides to alternate in the list.
      const sides=[players.filter(p=>p.team===0),players.filter(p=>p.team===1)]
      return Array.from({length:size},(_,i)=>sides[i%2][Math.floor(i/2)])
    }
    return players
  }
  function begin(){
    if(!waiting)return
    const {sid,game,options,invited,looks,agreement}=waiting
    if(options.stake&&(!agreement||!looks.has(agreement.peer)||!stakes.available(agreement.peer,options))){
      cancel();list();notice('友谊彩头未获双方确认或余额不足，本局已取消，未扣游戏币。');return
    }
    clearTimeout(tickTimer);waiting=null
    const yes=[...invited].filter(([,s])=>s==='yes').map(([id])=>id)
    for(const [id,s] of invited)if(s==='wait')send({t:'cancel',sid},id)
    const humans=yes.slice(0,sizeOf(game,options)-1).map(id=>({id,name:mp.name(id),bot:false,look:looks.get(id)}))
    for(const id of yes.slice(humans.length))send({t:'full',sid},id)
    deal(sid,game,options,humans,null,agreement)
  }
  function deal(sid,game,options,humans,again,agreement){
    const config={sid,game:game.id,seed:Math.floor(Math.random()*2**31),players:roster(game,options,humans),authority:selfId(),options,ticket:agreement?.ticket}
    for(const p of humans)send({t:'start',sid,config,again},p.id)
    if(!run(config,agreement))for(const p of humans)send({t:'abort',sid},p.id)
  }
  function solo(game){
    cancel()
    const options={...settings(game),stake:0}
    if(dialog.open)dialog.close()
    if(game.race){
      tidy()
      if(!current&&ready(game)){
        const next=()=>{
          document.getElementById('overlay')?.close()
          const pool=tableGames.filter(g=>ready(g))
          if(pool.length)solo(pool[Math.floor(Math.random()*pool.length)])
        }
        options.road=roadTour(game,book,options.level,next)
        drive(game,null,null,null,options);book.start(game.id)
      }
      return
    }
    deal(uid(),game,options,[])
  }

  // ---------------------------------------------------------------- the round
  function run(config,agreement){
    const game=games.find(g=>g.id===config.game)
    if(!game||config.players.length<2||config.players.length>8||config.players.some(p=>!p?.id)||!config.players.some(p=>p.id===selfId()))return false
    const local={...config,selfId:selfId()}
    if(local.options?.cup&&(!validCup(local.options.cup,game.id,local.options)||config.players.length!==local.options.seats||
      new Set(config.players.map(p=>p.id)).size!==config.players.length||
      (local.selfId===local.authority?!canHost():!ownsCup(local.authority))))return false
    const people=config.players.filter(p=>!p.bot&&p.id!==local.selfId).map(p=>p.id)
    const net={
      send:(data,id)=>send(data,id),
      // Where a friend's own game says their character is.
      position(id){
        const a=mp?.remotes.get(id)
        return a?.ready?{x:a.target.x,y:a.target.y,z:a.target.z,yaw:a.ry,v:a.speed}:null
      },
      slow:()=>people.some(id=>mp?.room.peers.find(p=>p.id===id)?.via==='relay')
    }
    const stake=stakes.open(game,local,agreement)
    if(stake===false){notice('彩头确认或对局名单不符，本局取消，未扣游戏币。');return false}
    const round={config:local,game,people,left:new Set(),session:null,stake}
    const receipt=stake?node('p',{className:'pl-receipt',role:'status'}):null
    stake?.onChange(text=>{receipt.textContent=text})
    const done={
      receipt,
      result(win,completed=true){
        if(completed&&game.id!=='shootout'&&round.xp===undefined){
          round.xp=progress?.award(game.race?'race':'party',{id:game.id,won:win>0,wager:!!stake})??0
        }
        return stake?.result(win)??''
      },
      get xp(){return round.xp??0},
      again:()=>rematch(round),
      closed:()=>{stake?.cancel();if(current===round){current=null;mp?.remotes.setHidden([])}}
    }
    if(eligible(game.id))roundUI(round,book,done,changeGame)
    if(game.race)done.road=roadTour(game,book,local.options.level,()=>changeGame(round),{online:true,host:local.authority===local.selfId})
    if(dialog.open)dialog.close()
    dismiss()
    // A board still up from the last contest or race gives way to this round.
    if(current?.game.contest||current?.game.race)current.session.stage.close()
    if(game.race){
      const stage=drive(game,local,net,done)
      if(!stage)return false
      current=round;round.session={stage}
    }else if(game.contest){
      const contest=createContest({game,config:local,net,done,chime,finish})
      const session=compete(game.sport,contest.versus)
      if(!session)return false
      current=round;round.session={stage:contest}
      mp?.remotes.setHidden(people)
      contest.attach(session)
    }else{
      const session=launch(kit=>game.table?createTable(kit,game,local,net,done):createStage(kit,game,local,net,done))
      if(!session)return false
      round.session=session;current=round
      mp?.remotes.setHidden(people)
    }
    if(eligible(game.id))book.start(game.id)
    return true
  }
  function advance(round,game,options){
    if(current!==round||round.config.selfId!==round.config.authority||round.session.stage.phase!=='over')return
    const {config,left}=round,here=new Set(friends().map(p=>p.id))
    const players=config.players.map((p,i)=>{
      const lost=!p.bot&&p.id!==config.selfId&&(!here.has(p.id)||left.has(p.id))
      const next={...p,bot:p.bot||lost}
      if(lost){next.name=p.name+'（AI）';delete next.look}
      if(isTeam(game,options))next.team=i%2
      else delete next.team
      return next
    })
    const sid=uid(),next={sid,options,game:game.id,authority:config.selfId,players,seed:Math.floor(Math.random()*2**31)}
    if(round.game.race||round.game.contest)round.session.stage.close()
    if(!round.game.race)finish()
    if(!run(next)){notice('暂时无法开始下一局。');return}
    for(const p of players)if(!p.bot&&p.id!==config.selfId)send({t:'start',sid,config:next,again:config.sid,switchGame:true},p.id)
  }
  function changeGame(round){
    if(round.config.options.cup||!eligible(round.game.id))return
    const pool=games.filter(g=>eligible(g.id)&&g.id!==round.game.id&&!g.race&&!g.contest)
    const game=pool[Math.floor(Math.random()*pool.length)]
    advance(round,game,{...settings(game),level:round.config.options.level,stake:0,seats:round.config.players.length})
  }
  function rematch(round){
    if(current!==round||round.config.authority!==round.config.selfId)return
    const {config,game,left}=round
    if(config.options.cup){
      if(!canHost()||!round.cupResult)return
      const {next,final}=round.cupResult
      const cup=final?startCup(Math.floor(Math.random()*2**31),next.order.length,config.players.length):next
      const target=games.find(g=>g.id===cup.order[cup.index])
      advance(round,target,{cup,seats:config.players.length,level:config.options.level,stake:0,side:'against'})
      return
    }
    const here=new Set(friends().map(f=>f.id))
    const humans=config.players.filter(p=>!p.bot&&p.id!==config.selfId&&here.has(p.id)&&!left.has(p.id))
      .map(p=>({id:p.id,name:p.name,bot:false,look:p.look}))
    round.stake?.cancel()
    finish()
    deal(uid(),game,{...config.options,stake:0},humans,config.sid)
    if(round.stake)notice('重赛不带彩头，重新邀请才可设置。')
  }

  // ---------------------------------------------------------------- invited
  function dismiss(){
    offer?.box.remove();clearTimeout(offer?.timer);offer=null
    joined?.box.remove();clearTimeout(joined?.timer);joined=null
    onInvite?.(null)
  }
  function toast(title,note,buttons){
    const box=node('div',{id:'partyInvite'},node('div',{},node('b',{textContent:title}),node('span',{textContent:note})),
      ...buttons.map(([label,run,alt])=>node('button',{type:'button',textContent:label,className:alt?'alt':'',onclick:run})))
    document.body.append(box)
    return box
  }
  function invited(from,d){
    const game=games.find(g=>g.id===d.game)
    if(!game)return
    tidy()
    if(current||offer||joined||waiting||stakes.confirming||!ready(game)){send({t:'reply',sid:d.sid,ok:false,busy:true},from);return}
    const offered={...d.options},amount=offered.stake??0
    if(offered.cup&&(!ownsCup(from)||offered.cup.index!==0||!validCup(offered.cup,game.id,offered))){
      send({t:'reply',sid:d.sid,ok:false},from);return
    }
    if(amount!==0&&!stakes.available(from,offered)){
      send({t:'reply',sid:d.sid,ok:false},from);notice('无法参加这场彩头约战，请检查校园钱包余额。');return
    }
    if(amount&&dialog.open)dialog.close()
    const refuse=()=>{send({t:'reply',sid:d.sid,ok:false},from);dismiss()}
    const accept=()=>{
      if(!offer||offer.sid!==d.sid||offer.from!==from)return
      const agreement=amount?stakes.agree(from,d.sid,game,offered,uid()):null
      if(amount&&!agreement){refuse();notice('彩头未确认，未扣游戏币。');return}
      dismiss()
      joined={sid:d.sid,from,game:game.id,agreement,box:toast(`已加入「${game.name}」`,amount?`已同意 ${amount} 游戏币，等待开局`:'等房主开始…',[['取消',refuse,true]]),timer:setTimeout(refuse,45000)}
      joined.cup=offered.cup
      onInvite?.(joined.box)
      send({t:'reply',sid:d.sid,ok:true,look:look(),stake:amount,ticket:agreement?.ticket},from)
    }
    const venue=offered.cup?`派对杯 ${offered.cup.order.length} 站：${offered.cup.order.map(id=>games.find(g=>g.id===id).name).join('、')}`:game.venue?.(offered)
    const note=(venue?venue+' · ':'')+(amount?terms(amount):offered.seats?`${offered.seats} 人局 · ${game.brief}`:game.brief)
    offer={sid:d.sid,from,box:toast(`${mp.name(from)} 邀请你玩「${game.name}」`,note,[[amount?`同意 ${amount} 游戏币并加入`:'加入',accept],['不了',refuse,true]]),timer:setTimeout(refuse,(WAIT-2)*1000)}
    if(amount)offer.box.classList.add('with-stake')
    onInvite?.(offer.box)
    chime?.(880,.2,.12,1175)
  }

  function receive({from,kind,data}){
    if(kind!=='party')return false
    if(!data||typeof data!=='object')return true
    const d=data
    if(d.t==='invite')invited(from,d)
    else if(d.t==='reply'){
      if(waiting?.sid===d.sid&&waiting.invited.has(from)){
        const {options,sid,game}=waiting
        if(options.stake&&d.ok===true&&d.stake===options.stake)waiting.agreement=stakes.agree(from,sid,game,options,d.ticket)
        const yes=d.ok===true&&(!options.stake||!!waiting.agreement)
        if(d.ok&&!yes)send({t:'cancel',sid},from)
        waiting.invited.set(from,yes?'yes':d.busy?'busy':'no')
        if(yes)waiting.looks.set(from,d.look)
        else waiting.looks.delete(from)
        tick()
      }else if(d.ok)send({t:'full',sid:d.sid},from)
    }else if(d.t==='cancel'||d.t==='full'){
      if(offer?.sid===d.sid&&offer.from===from||joined?.sid===d.sid&&joined.from===from){
        dismiss()
        notice(d.t==='full'?'这局人满了，下次再来。':'房主取消了邀请。')
      }
    }else if(d.t==='start'){
      const config=d.config
      if(!config||config.sid!==d.sid||!Array.isArray(config.players)||config.authority!==from)return true
      if(current?.config.sid===d.sid)return true
      const linked=d.again&&current?.config.sid===d.again&&current.config.authority===from
      const cup=config.options?.cup,prior=linked&&current.config.options.cup
      if(cup||prior||joined?.cup){
        const advance=linked&&prior&&current.cupResult
        const match=linked?advance&&(advance.final?cup?.index===0&&cup?.order?.length===prior.order.length:sameCup(cup,advance.next)):
          joined?.sid===d.sid&&joined.from===from&&sameCup(cup,joined.cup)
        if(!match||!ownsCup(from)||!validCup(cup,config.game,config.options)||config.players.length!==config.options.seats||
          linked&&(current.config.players.some((p,i)=>config.players[i]?.id!==p.id)||current.config.options.level!==config.options.level))return true
      }
      const switched=linked&&d.switchGame===true&&current.session.stage.phase==='over'&&eligible(current.game.id)&&
        games.some(g=>g.id===config.game&&eligible(g.id)&&!g.race&&!g.contest)&&!config.options?.stake
      const next=linked&&(switched||current.game.id===config.game&&(!prior||cupGames.includes(config.game)))
      const freeRematch=next&&!!current.stake
      const agreement=next?null:joined?.agreement
      if(next&&!config.options?.stake){
        current.stake?.cancel()
        const road=current.game.race
        if(road||current.game.contest)current.session.stage.close()
        if(!road)finish()
      }else if(next||!(joined?.sid===d.sid&&joined.from===from&&joined.game===config.game)){send({t:'leave',sid:d.sid},from);return true}
      dismiss()
      if(!run(config,agreement))send({t:'leave',sid:d.sid},from)
      else if(freeRematch)notice('重赛不带彩头。')
    }else if(current&&d.sid===current.config.sid){
      if(!current.people.includes(from))return true
      if(d.t==='stake'){current.stake?.receive(from,d);return true}
      if(d.t==='leave'||d.t==='abort')current.stake?.cancel()
      if(d.t==='leave')current.left.add(from)
      current.session.stage.receive(from,d)
    }
    return true
  }

  mp?.handle(receive)
  mp?.on('gone',({id})=>{
    if(current&&current.people.includes(id)){
      current.stake?.cancel()
      current.left.add(id)
      // A contest carries on without whoever opened it; a game cannot.
      if(id===current.config.authority&&!current.game.contest&&!current.game.race){
        if(current.session.stage.phase!=='over'){notice('房主离开了房间，这局结束。');finish()}
      }else current.session.stage.drop(id)
    }
    if(waiting?.invited.has(id)){waiting.invited.set(id,'no');waiting.looks.delete(id);tick()}
    if(offer?.from===id||joined?.from===id)dismiss()
    if(dialog.open)list()
  })
  mp?.on('reset',()=>{
    current?.stake?.cancel();stakes.dismiss()
    cancel();dismiss()
    if(current&&current.people.length){
      if(current.config.authority!==current.config.selfId&&!current.game.contest&&!current.game.race){if(current.session.stage.phase!=='over')finish()}
      else for(const id of current.people){current.left.add(id);current.session.stage.drop(id)}
    }
    if(dialog.open)list()
  })
  mp?.on('join',()=>{if(dialog.open&&!waiting)list()})

  return {open,challenge,solo:id=>solo(games.find(g=>g.id===id)),has:sport=>contests.some(g=>g.sport===sport),get current(){return current},
    // Friends playing the same game right now, races aside: those are out on the roads.
    get together(){return current&&!current.game.race?current.people.filter(id=>!current.left.has(id)):[]},dialog}
}
