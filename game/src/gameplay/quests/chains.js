import {Vector3} from 'three'
import {ground,entrance} from '../../world/map/layout.js'
import {stops} from '../../narrative/characters/named-profiles.js'
import {affinity,changeAffinity} from '../social/affinity.js'
import {cards} from '../study/medical-cards.js'
import {startRound,answerOptions} from '../study/medical-bank.js'
import {bridgeInFrame,trailEvidence} from '../missions/order-trails.js'
import {races} from '../missions/race.js'
import {wraps} from '../missions/props.js'
import {wrapColor} from '../../vehicles/car/wrap-style.js'
import {chains,hoursText,inHours,shots} from './catalog.js'
import {questJournal} from './journal.js'

const byId=new Map(chains.map(q=>[q.id,q]))
const raceById=new Map(races.map(r=>[r.id,r]))
const questions=new Map(cards.map(c=>[c.id,c]))
const locations={...stops,bridgeHead:{x:238.6,z:-344.1,label:'得月桥 · 清辉路桥头'}}
const icons={find:'PackageOpen',photo:'Camera',ball:'Trophy',race:'Flag',quiz:'BookOpen',delivery:'Soup'}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const number=(value,max)=>Number.isInteger(value)&&value>=0&&value<=max?value:0
const color=gift=>parseInt(gift.color.slice(1),16)
const activeKey='cq:active'
const wrapKey=mode=>'cq:wrap:'+mode

// The shop owns gear.saveStyle and all purchase records. Only override the colour handed to the renderer.
export function questStyle(memory,style){
  const tint=memory.get(wrapKey('car'))
  if(!tint)return style
  const q=chains.find(q=>color(q.gift)===tint&&memory.get(`cq:${q.id}:done`)===3)
  if(!q||memory.get('cq:base:car')!==wrapColor(style)){
    memory.set(wrapKey('car'),0);return style
  }
  return {...style,color:q.gift.color}
}
const atDoor=id=>{
  const {point:[x,z],yaw}=entrance(id)
  return {x:x-3*Math.sin(yaw),z:z+3*Math.cos(yaw)}
}
const arena=atDoor(7)

function label(s){
  if(s.kind==='delivery')return `送${s.dish}给${s.recipient}`
  if(s.kind==='photo')return `${locations[s.at].label} · 拍${shots[s.subject].name}`
  if(s.kind==='race')return `${locations[s.at].label} · 完赛${raceById.get(s.race).name}`
  if(s.kind==='ball')return `综合馆主球场 · 五投命中 ${s.hits} 球`
  if(s.kind==='quiz')return `${locations[s.at].label} · 答一道${questions.get(s.question).subject}题`
  return `${locations[s.at].label} · 找${s.item}`
}

export function framed(s,camera,pos){
  if(!camera?.isPerspectiveCamera||!pos||s.kind!=='photo')return false
  if(s.subject==='bridge')return bridgeInFrame(camera,pos)
  const at=locations[s.at]
  if(distance(pos,at)>5.5||Math.abs(pos.y-ground(pos.x,pos.z))>1.2)return false
  camera.updateWorldMatrix(true,false)
  const eye=camera.getWorldPosition(new Vector3()),height=eye.y-ground(eye.x,eye.z)
  if(distance(eye,at)>11||height<.35||height>7)return false
  const door=s.subject==='libraryDoor',target=door?atDoor(1):stops.track
  const aim=new Vector3(target.x,ground(target.x,target.z)+(door?3:.6),target.z)
  if(camera.getWorldDirection(new Vector3()).dot(aim.clone().sub(eye).normalize())<.86)return false
  aim.project(camera)
  return Math.abs(aim.x)<.92&&Math.abs(aim.y)<.9&&Math.abs(aim.z)<=1
}

export function characterQuests(kit){
  const {memory,state,ui,api,garage,gear}=kit
  // Reading the Today page must not initialise every NPC's affinity.
  const reader={get:key=>memory.get(key),set(){}}
  const slot=id=>chains.findIndex(q=>q.id===id)+1
  const complete=id=>number(memory.get(`cq:${id}:done`),3)
  const savedId=()=>chains[number(memory.get(activeKey),chains.length)-1]?.id
  const readyPlayer=()=>!state.activity&&!state.ride&&!state.air&&!state.boat&&!state.swim&&!state.fall&&
    !state.deck&&!state.lookout&&!state.seat&&!state.rest&&!state.aerial&&!state.grabbed&&!state.hold&&!state.emote
  let pending=false,sequence=0

  function info(id){
    const chain=byId.get(id)
    if(!chain)return null
    const done=complete(id),finished=done===3,episode=chain.episodes[done],prefix=`cq:${id}:${done}:`
    const step=number(memory.get(prefix+'step'),episode?.steps.length??0)
    const resumable=!finished&&memory.get(prefix+'started')===1
    const active=!finished&&kit.mission()?.questId===id
    const ready=resumable&&step===episode.steps.length
    const value=affinity(reader,id),level=state.progress?.level??1,requires=episode?.requires
    const reason=finished?'已完成':active?'':kit.mission()?'请先结束当前任务。':
      savedId()&&savedId()!==id?'请先结束正在追踪的角色委托。':resumable?'':
      value<requires.affinity?`好感 ${value} / ${requires.affinity}`:
      level<requires.level?`声望达到 Lv.${requires.level} 后开放`:
      !inHours(state.hour,requires.hours)?`接取时段：${hoursText(requires.hours)}`:''
    return {id,name:chain.name,title:episode?.title??chain.title,chain,episode,done,stage:Math.min(done+1,3),step,
      finished,active,resumable,ready,available:!finished&&!active&&!reason,reason,affinity:value,level,
      labels:episode?.steps.map(label)??[],goal:episode?.steps[step]?label(episode.steps[step]):'',prefix}
  }
  const states=()=>chains.map(q=>info(q.id))
  function equip(id,mode){
    const gift=byId.get(id)?.gift
    if(!gift||complete(id)!==3)return false
    if(mode==='wear'){
      if(!gift.outfit||!api.applyLook||!api.look)return false
      api.applyLook({...api.look(),layer:gift.outfit.layer,tint:parseInt(gift.outfit.tint.slice(1),16),outer:0,design:0})
    }else{
      if(mode!=='car'&&mode!=='scooter')return false
      if(mode==='car'){
        garage.setStyle({...gear.data.style,color:gift.color},state.quality,gear.has('glow'))
        memory.set('cq:base:car',wrapColor(gear.data.style))
      }else garage.repaint('scooter',color(gift))
      memory.set(wrapKey(mode),color(gift))
    }
    return true
  }
  function reset(id){
    const q=byId.get(id)
    if(!q||complete(id)!==3)return false
    for(const mode of ['car','scooter'])if(memory.get(wrapKey(mode))===color(q.gift)){
      if(mode==='car')garage.setStyle(gear.data.style,state.quality,gear.has('glow'))
      else garage.repaint(mode,wraps[gear.data.wrap[mode]]?.[1]??null)
      clearWrap(mode)
    }
    return true
  }
  function clearWrap(mode){if(memory.get(wrapKey(mode)))memory.set(wrapKey(mode),0)}
  function restoreWraps(){
    const tint=memory.get(wrapKey('scooter'))
    if(tint&&chains.some(q=>color(q.gift)===tint&&complete(q.id)===3))garage.repaint('scooter',tint)
  }
  function cancel(id){
    const current=kit.mission()
    if(current?.questId===id)current.cancel()
    else if(savedId()===id)release(id)
  }
  function release(id){
    if(savedId()!==id)return
    sequence++;pending=false;memory.set(activeKey,0)
  }
  function claim(id,index){
    const row=info(id),m=kit.mission()
    if(!row?.ready||!row.active||row.done!==index||m.kind!=='report'||savedId()!==id)return false
    const {reward}=row.episode
    if(!kit.account.earn('角色委托 · '+row.title,reward.coins)){ui.notice('钱包暂时无法收款，稍后再试。');return false}
    memory.set(`cq:${id}:done`,index+1);release(id);kit.clear(m)
    changeAffinity(memory,id,reward.affinity,state.progress)
    state.progress?.refresh?.();ui.sound?.('reward')
    kit.call(row.title+' · 已完成',reward.gift?'获得 '+row.chain.gift.name+' 改色膜':`校园币 +${reward.coins}`)
    return true
  }
  const journal=questJournal({ui,info,begin,equip,reset,claim,cancel})
  function invitation(person){
    const q=byId.get(person?.id)
    if(!q)return null
    return ['quest',complete(q.id)===3?'专属纪念品':q.title,()=>journal.open(q.id)]
  }
  function begin(id){
    const row=info(id)
    if(!row?.available||!readyPlayer()||!kit.available('角色委托'))return false
    ui.close();kit.phone?.close()
    memory.set(row.prefix+'started',1);memory.set(activeKey,slot(id))
    return track(id)
  }
  function track(id){
    const row=info(id)
    if(!row?.resumable||kit.mission()||savedId()!==id)return false
    const {episode,done,step,prefix}=row,s=episode.steps[step],kind=s?.kind??'report'
    const token=++sequence,valid=()=>sequence===token&&savedId()===id&&complete(id)===done
    const active=()=>valid()&&kit.mission()===mission
    const title=`${row.name} · ${episode.title}`
    function advance(){
      if(!valid())return false
      memory.set(prefix+'step',step+1);sequence++;pending=true
      if(kit.mission()===mission)kit.clear(mission)
      return true
    }
    const interrupted=()=>{if(valid())release(id)}
    const hooks={id,title,finish:advance,cancel:interrupted,tap:()=>{if(valid()&&!state.paused)journal.open(id)}}
    let prop,shot=false,autoReport=false
    const near=(at,radius=2.5)=>at&&readyPlayer()&&state.mode==='walk'&&distance(state.pos,at)<=radius&&
      (state.inside||Math.abs(state.pos.y-ground(state.pos.x,state.pos.z))<1.15)
    function goal(){
      if(kind==='report')return null
      if(kind==='ball')return state.inside?(state.inside.site.id===7&&state.inside.room===stops.arena.room?stops.arena:null):arena
      if(state.inside)return null
      return kind==='delivery'?atDoor(s.kitchen):locations[s.at]
    }
    const canAct=()=>active()&&!state.paused&&!state.crowdFocus&&!state.phoneOpen&&!kit.rules?.wanted&&
      (kind==='report'?readyPlayer():near(goal(),kind==='photo'?5.5:kind==='ball'?5:3))
    function quiz(){
      const card=questions.get(s.question)
      journal.quiz({title,card,options:answerOptions(card),active,answer(choice){
        if(!active()||!near(goal()))return false
        const round=startRound([card],memory,{mode:'mixed'})
        return round.answer(choice)===true&&advance()
      }})
    }
    function delivery(){
      const key=prefix+'order:'+step+':'
      const carry=memory.get(key+'food'),seconds=memory.get(key+'seconds')
      if(Number.isFinite(carry)&&carry>0&&carry<=100&&Number.isFinite(seconds)&&seconds>=0){
        hooks.carried={food:carry,seconds,motor:memory.get(key+'motor')===1}
      }
      hooks.save=(food,elapsed,motor)=>{
        if(!valid())return
        memory.set(key+'seconds',Math.ceil(elapsed));memory.set(key+'motor',+motor);memory.set(key+'food',food)
      }
      hooks.cancel=()=>{if(valid()){memory.set(key+'food',0);interrupted()}}
      return kit.delivery.errand(s,hooks)
    }
    function handoff(){
      if(!active())return false
      kit.clear(mission)
      const ok=kind==='delivery'?delivery():kit.race.begin(raceById.get(s.race),null,{quest:hooks})
      if(!ok&&valid())interrupted()
      return !!ok
    }
    function act(){
      if(!canAct())return
      if(kind==='report')return journal.open(id)
      if(kind==='find')return advance()
      if(kind==='quiz')return quiz()
      if(kind==='photo')return api.photo()
      if(kind==='race'||kind==='delivery')return handoff()
      if(!state.inside)return api.questCourt()
      api.questBall(score=>{
        if(!active())return
        if(score>=s.hits)advance()
        else ui.notice(`这次命中 ${score} 球，再来一局吧。`)
      })
    }
    function prompt(){
      if(!canAct())return null
      const text=kind==='report'?'听听'+row.name+'的回复':kind==='find'?'拾起'+s.item:kind==='quiz'?'打开练习卡':
        kind==='photo'?'拍下'+shots[s.subject].name:kind==='race'?'参加'+raceById.get(s.race).name:
        kind==='ball'?(state.inside?'开始罚球':'进入综合馆主球场'):'接取专送订单'
      return {label:text,icon:icons[kind]??'Gift',act}
    }
    function stop(){
      if(!active())return
      release(id);kit.clear(mission);ui.notice('委托已放下，已完成的步骤会保留。')
    }
    const mission={id:'character-quest',questId:id,kind,title,color:color(row.chain.gift),icon:kind==='ball'||kind==='race'?'Trophy':'Gift',
      get goal(){return goal()},get goalLabel(){return kind==='report'?'领取委托奖励':state.inside&&!goal()?'先到室外 · '+row.goal:row.goal},
      get bar(){return {text:true,label:`第 ${done+1} 段 · ${step} / ${episode.steps.length} 步`}},
      prompt,tap:()=>{if(active()&&!state.paused&&!state.activity)journal.open(id)},cancel:stop,caught:stop,
      dispose(){prop?.removeFromParent()},
      photo(camera){
        if(!active()||kind!=='photo'||shot||state.inside||!readyPlayer()||state.mode!=='walk')return false
        if(!framed(s,camera,state.pos)){ui.notice('回到标记处，把'+shots[s.subject].name+'拍进画面中央。');return false}
        shot=true;ui.notice('拍到了，退出相机后继续。');return advance()
      },
      update(){
        if(!active())return
        if(prop)prop.visible=!state.inside&&distance(state.pos,prop.position)<65
        if(kind==='report'&&!autoReport&&canAct()){
          autoReport=true;journal.open(id)
        }
      }}
    if(kind==='find'){
      prop=trailEvidence(kit.scene,1,s.shape==='paper'?0:1,locations[s.at])
      prop.name='CharacterEvidence_'+id;prop.visible=!state.inside&&distance(state.pos,prop.position)<65
    }
    kit.begin(mission);pending=false
    if(kind==='delivery'&&memory.get(prefix+'order:'+step+':food')>0)return handoff()
    return true
  }
  function update(){
    if(!pending||kit.mission()||!readyPlayer()||state.paused||state.phoneOpen||state.crowdFocus||kit.rules?.wanted)return
    if(globalThis.document?.querySelector('dialog[open],body.photographing'))return
    const id=savedId()
    if(!id||!info(id)?.resumable){pending=false;memory.set(activeKey,0);return}
    track(id)
  }
  pending=!!savedId()
  return {states,begin,invitation,open:journal.open,update,restoreWraps,clearWrap,equip,reset,cancel}
}
