// The party launcher: picking a game, inviting the friends in the room, and
// keeping the two ends of a round talking to each other. Computer players take
// whatever seats are left, so every game also works alone.
import './party.css'
import {createStage,colors} from './stage.js'
import {createTable} from './table.js'
import {createContest} from './contest.js'
import {games,partyGames,tableGames,contests,raceGames} from './games/index.js'

const botNames=['小马','阿岗','陈同学','李学长','王学姐','张胖子','林小花','黄大强','周学霸','吴小满']
const uid=()=>Math.random().toString(36).slice(2,10)
const WAIT=20

// launch(make) starts make(kit) as the running session, or returns null.
// compete(sport,versus) goes to where a sport is held and starts it there.
// drive(game,config,net,done) takes the player to a start line; without a
// config it is the ordinary race against computer drivers.
export function createParty({mp,notice,chime,launch,compete,drive,finish,look,name,ready}){
  let current=null,waiting=null,offer=null,joined=null,tickTimer=0
  const choices=new Map()
  const friends=()=>mp?.active?mp.friends():[]
  const selfId=()=>mp?.room.selfId||'me'
  const send=(data,to)=>mp?.send('party',data,to)

  // ---------------------------------------------------------------- the panel
  const dialog=document.createElement('dialog');dialog.id='partyLobby'
  dialog.innerHTML=`<header><h2>派对游戏</h2><p></p><button type="button" class="pl-close">关闭</button></header><div class="pl-body"></div>`
  document.body.append(dialog)
  const body=dialog.querySelector('.pl-body'),sub=dialog.querySelector('header p')
  // Typing in the panel must not walk the player about.
  dialog.addEventListener('keydown',e=>e.stopPropagation())
  dialog.querySelector('.pl-close').onclick=()=>dialog.close()
  dialog.addEventListener('close',()=>{if(waiting)cancel()})
  const node=(tag,props={},...children)=>{const e=Object.assign(document.createElement(tag),props);e.append(...children);return e}

  // A contest takes as many as the room holds.
  function sizeOf(game,options){return game.contest||game.race?8:game.size?.(options)??(+options?.size||game.players)}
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
    const o=optionsOf(game),s=node('select',{onchange:()=>{o[option.id]=s.value;list()}})
    for(const [value,label] of option.values)s.append(node('option',{value,textContent:label,selected:o[option.id]===value}))
    return node('label',{className:'pl-option'},option.label+' ',s)
  }
  function card(game){
    const o=optionsOf(game),n=friends().length
    const options=(game.options??[]).map(x=>select(game,x))
    if(n&&isTeam(game,o)&&sizeOf(game,o)>2)options.push(select(game,{id:'side',label:'好友',values:[['against','对抗'],['with','和我同队']]}))
    const buttons=node('div')
    if(n){
      buttons.append(node('button',{type:'button',textContent:game.race?'邀请好友赛车':game.contest?'邀请好友 PK':'邀请好友一起',onclick:()=>invite(game)}))
      buttons.append(node('button',{type:'button',className:'alt',textContent:game.race?'单人跑（对手是 AI）':'只和 AI 玩',onclick:()=>solo(game)}))
    }else buttons.append(node('button',{type:'button',textContent:game.race?'单人跑（对手是 AI）':game.contest?'挑战 AI':'开始',onclick:()=>solo(game)}))
    return node('div',{className:'pl-card'},
      node('h3',{textContent:game.name}),node('small',{textContent:game.contest||game.race?`${game.ref} · 2–8 人`:`参考 ${game.ref} · ${sizeOf(game,o)} 人`}),
      node('p',{textContent:game.brief}),...(options.length?[node('div',{className:'pl-options'},...options)]:[]),buttons)
  }
  function list(){
    if(waiting)return lobby()
    const n=friends().length
    sub.textContent=n?`房间里有 ${n} 位好友，邀请他们一起玩；空位由 AI 补上`:'想和朋友一起玩？先在“联机房间”里创建或加入房间'
    const scroll=body.scrollTop
    body.replaceChildren(node('h4',{textContent:'好友赛车 · 开车上路'}),...raceGames.map(card),node('h4',{textContent:'派对闯关 · 开放世界'}),...partyGames.map(card),node('h4',{textContent:'运动对决 · 同场比成绩'}),...contests.map(card),node('h4',{textContent:'牌桌 · 打牌下棋'}),...tableGames.map(card))
    body.scrollTop=scroll
  }
  // A contest that is over, seen from outside its event, is out of the way.
  function tidy(){
    const stage=(current?.game.contest||current?.game.race)&&current.session.stage
    if(stage&&stage.phase==='over'&&stage.watching)stage.close()
  }
  function open(){
    tidy()
    if(current){notice('这局还没结束。');return}
    list()
    if(!dialog.open)dialog.showModal()
    document.activeElement?.blur()
  }
  // Straight from an event already under way to a contest in it.
  function challenge(sport){
    const game=contests.find(g=>g.sport===sport)
    tidy()
    if(!game||current)return
    open()
    invite(game)
  }

  // ---------------------------------------------------------------- hosting
  function invite(game){
    const ids=friends().map(f=>f.id)
    if(!ids.length)return solo(game)
    cancel()
    waiting={sid:uid(),game,options:{...optionsOf(game)},invited:new Map(ids.map(id=>[id,'wait'])),looks:new Map(),until:Date.now()+WAIT*1000}
    for(const id of ids)send({t:'invite',sid:waiting.sid,game:game.id,options:waiting.options},id)
    tick()
    lobby()
  }
  const states={wait:'等待中…',yes:'已加入 ✓',no:'不参加',busy:'在忙'}
  function lobby(){
    if(!waiting)return
    const left=Math.max(0,Math.ceil((waiting.until-Date.now())/1000))
    sub.textContent=`邀请好友玩「${waiting.game.name}」`
    const listing=node('ul',{},...[...waiting.invited].map(([id,state])=>node('li',{textContent:`${mp.name(id)}　${states[state]}`})))
    body.replaceChildren(node('div',{className:'pl-wait'},
      node('h3',{textContent:`${waiting.game.name} · ${left} 秒后自动开始`}),listing,
      node('p',{textContent:waiting.game.race?'只算真人，没加入的不上场。':'没加入的位置由 AI 补上。'}),
      node('button',{type:'button',textContent:'现在开始',onclick:begin}),
      node('button',{type:'button',className:'alt',textContent:'取消',onclick:()=>{cancel();list()}})))
  }
  function tick(){
    clearTimeout(tickTimer)
    if(!waiting)return
    if(Date.now()>=waiting.until||[...waiting.invited.values()].every(s=>s!=='wait'))return begin()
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
    // A contest needs one rival; a computer is it only when nobody else comes.
    // Road races have no computer seats: their rivals only exist alone.
    const size=game.race?Math.min(8,humans.length+1):game.contest?Math.max(2,Math.min(8,humans.length+1)):sizeOf(game,options),own={id:selfId(),name:name(),bot:false,look:look()}
    const players=[own,...humans.slice(0,size-1)]
    // A computer never borrows the name of somebody who is playing.
    const taken=new Set(players.map(p=>p.name))
    const pool=botNames.filter(n=>!taken.has(n)).sort(()=>Math.random()-.5)
    while(players.length<size)players.push({id:'bot'+players.length,name:pool[players.length%pool.length],bot:true,variant:Math.floor(Math.random()*12)})
    players.forEach((p,i)=>p.color=colors[i%colors.length])
    if(isTeam(game,options)){
      // Friends stand with the host or against, as chosen; computers even the sides.
      const half=size/2,count=[1,0]
      players[0].team=0
      const want=options.side==='with'&&size>2?0:1
      for(const p of players.slice(1).filter(p=>!p.bot)){p.team=count[want]<half?want:1-want;count[p.team]++}
      for(const p of players.filter(p=>p.bot)){p.team=count[0]<=count[1]&&count[0]<half?0:1;count[p.team]++}
      // Team games expect the sides to alternate in the list.
      const sides=[players.filter(p=>p.team===0),players.filter(p=>p.team===1)]
      return Array.from({length:size},(_,i)=>sides[i%2][Math.floor(i/2)]??sides[1-i%2][Math.floor(i/2)+1]).filter(Boolean)
    }
    return players
  }
  function begin(){
    if(!waiting)return
    const {sid,game,options,invited,looks}=waiting
    clearTimeout(tickTimer);waiting=null
    const yes=[...invited].filter(([,s])=>s==='yes').map(([id])=>id)
    for(const [id,s] of invited)if(s==='wait')send({t:'cancel',sid},id)
    const humans=yes.slice(0,sizeOf(game,options)-1).map(id=>({id,name:mp.name(id),bot:false,look:looks.get(id)}))
    for(const id of yes.slice(humans.length))send({t:'full',sid},id)
    deal(sid,game,options,humans)
  }
  function deal(sid,game,options,humans,again){
    const config={sid,game:game.id,seed:Math.floor(Math.random()*2**31),players:roster(game,options,humans),authority:selfId(),options}
    for(const p of humans)send({t:'start',sid,config,again},p.id)
    if(!run(config))for(const p of humans)send({t:'abort',sid},p.id)
  }
  function solo(game){
    cancel()
    const options={...optionsOf(game)}
    if(dialog.open)dialog.close()
    if(game.race){tidy();if(!current)drive(game);return}
    deal(uid(),game,options,[])
  }

  // ---------------------------------------------------------------- the round
  function run(config){
    const game=games.find(g=>g.id===config.game)
    if(!game)return false
    const local={...config,selfId:selfId()}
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
    const round={config:local,game,people,left:new Set(),session:null}
    const done={
      again:()=>rematch(round),
      closed:()=>{if(current===round){current=null;mp?.remotes.setHidden([])}}
    }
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
    return true
  }
  function rematch(round){
    if(current!==round||round.config.authority!==round.config.selfId)return
    const {config,game,left}=round
    const here=new Set(friends().map(f=>f.id))
    const humans=config.players.filter(p=>!p.bot&&p.id!==config.selfId&&here.has(p.id)&&!left.has(p.id))
      .map(p=>({id:p.id,name:p.name,bot:false,look:p.look}))
    finish()
    deal(uid(),game,config.options,humans,config.sid)
  }

  // ---------------------------------------------------------------- invited
  function dismiss(){
    offer?.box.remove();clearTimeout(offer?.timer);offer=null
    joined?.box.remove();clearTimeout(joined?.timer);joined=null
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
    if(current||offer||joined||waiting||!ready(game)){send({t:'reply',sid:d.sid,ok:false,busy:true},from);return}
    const refuse=()=>{send({t:'reply',sid:d.sid,ok:false},from);dismiss()}
    const accept=()=>{
      send({t:'reply',sid:d.sid,ok:true,look:look()},from)
      dismiss()
      joined={sid:d.sid,from,box:toast(`已加入「${game.name}」`,'等房主开始…',[['取消',refuse,true]]),timer:setTimeout(dismiss,45000)}
    }
    offer={sid:d.sid,from,box:toast(`${mp.name(from)} 邀请你玩「${game.name}」`,game.brief,[['加入',accept],['不了',refuse,true]]),timer:setTimeout(refuse,(WAIT-2)*1000)}
    chime?.(880,.2,.12,1175)
  }

  function receive({from,kind,data}){
    if(kind!=='party')return false
    if(!data||typeof data!=='object')return true
    const d=data
    if(d.t==='invite')invited(from,d)
    else if(d.t==='reply'){
      if(waiting?.sid===d.sid&&waiting.invited.has(from)){
        waiting.invited.set(from,d.ok?'yes':d.busy?'busy':'no')
        if(d.ok)waiting.looks.set(from,d.look)
        tick()
      }else if(d.ok)send({t:'full',sid:d.sid},from)
    }else if(d.t==='cancel'||d.t==='full'){
      if(offer?.sid===d.sid&&offer.from===from||joined?.sid===d.sid&&joined.from===from){
        dismiss()
        notice(d.t==='full'?'这局人满了，下次再来。':'房主取消了邀请。')
      }
    }else if(d.t==='start'){
      const config=d.config
      if(!config||!Array.isArray(config.players)||config.authority!==from)return true
      const next=d.again&&current?.config.sid===d.again&&current.config.authority===from
      if(next)finish()
      else if(!(joined?.sid===d.sid&&joined.from===from)){send({t:'leave',sid:d.sid},from);return true}
      dismiss()
      if(!run(config))send({t:'leave',sid:d.sid},from)
    }else if(current&&d.sid===current.config.sid){
      if(d.t==='leave')current.left.add(from)
      current.session.stage.receive(from,d)
    }
    return true
  }

  mp?.handle(receive)
  mp?.on('gone',({id})=>{
    if(current&&current.people.includes(id)){
      current.left.add(id)
      // A contest carries on without whoever opened it; a game cannot.
      if(id===current.config.authority&&!current.game.contest&&!current.game.race){
        if(current.session.stage.phase!=='over'){notice('房主离开了房间，这局结束。');finish()}
      }else current.session.stage.drop(id)
    }
    if(waiting?.invited.has(id)){waiting.invited.set(id,'no');tick()}
    if(offer?.from===id||joined?.from===id)dismiss()
    if(dialog.open)list()
  })
  mp?.on('reset',()=>{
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
