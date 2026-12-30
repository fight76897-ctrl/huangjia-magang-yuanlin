import {profiles,routine} from '../../narrative/characters/named-profiles.js'
import {entrance,stairApproach} from '../../world/map/layout.js'

// Interaction-side approach points from campus-rhythm; the counter itself is not a destination.
const stands=[
  {id:'books',name:'旧书交换角',place:'图书馆前廊',from:9,to:18.5,x:13,z:-490.38},
  {id:'club',name:'光影社',place:'春华堂一栋',from:9.5,to:19.5,x:52.5,z:-265.38},
  {id:'sweets',name:'榕下糖水',place:'如意坊南门',from:17,to:21.5,x:449.5,z:-425.42}
]
const profileById=new Map(profiles.map(p=>[p.id,p]))
const hourText=h=>[Math.floor(h),Math.round(h%1*60)].map(v=>String(v).padStart(2,'0')).join(':')
const target=(p,label)=>({x:p.x,z:p.z,label})
const nearby=(p,s)=>Math.hypot(p.x-s.x,p.z-s.z)
const match=(room,s)=>s?.site!=null&&room?.site?.id===s.site&&room.room===s.room

export function currentSpots(kit){
  const {state:s}=kit
  if(s.quiet||s.crowdDensity===0||s.activity||kit.rules?.wanted||s.memory?.get('security:wanted')===true)return []
  const list=kit.todaySpots?.()??([4,5].includes(s.weather)?[]:stands.filter(a=>s.hour>=a.from&&s.hour<a.to))
  return list.filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.z)).map(p=>({
    id:p.id,name:p.name??p.title,place:p.place??p.label??'',until:p.to==null?'':hourText(p.to),
    target:target(p,p.name??p.title),distance:s.pos&&!s.inside?nearby(s.pos,p):null
  })).sort((a,b)=>(a.distance??0)-(b.distance??0))
}

// Scheduled room coordinates are local. Only the exterior door belongs on the campus map.
export function encounterTarget(row,state){
  const profile=profileById.get(row.id)
  if(!profile)return null
  const {hour,raining}=state
  let current=routine(profile,hour,raining),later=''
  if(!current){
    const slot=profile.day.find(([h,id])=>id&&h>hour)??profile.day.find(([,id])=>id)
    if(!slot)return null
    current=routine(profile,slot[0],raining);later=(slot[0]<=hour?'明天 ':'')+hourText(slot[0])+' '
  }
  const stop=current.stop,room=stop.site!=null
  const destination=room?stairApproach(stop.site)??entrance(stop.site):stop
  return {target:target(destination,row.name+' · '+stop.label),location:later+stop.label,stop,here:match(state.inside,stop),later}
}

export function characterRows(kit){
  const {state}=kit,rows=kit.chains?.states()??[]
  const list=rows.filter(r=>!r.finished).map(row=>{
    const aim=encounterTarget(row,state),need=row.episode?.requires??{}
    const gap=Math.max(0,(need.affinity??0)-row.affinity),levels=Math.max(0,(need.level??1)-row.level)
    const priority=row.active?0:row.resumable?1:row.available?2:3
    const [from,to]=need.hours??[0,24],h=state.hour
    const open=from<to?h>=from&&h<to:h>=from||h<to
    const ranking=gap+levels*40+(open?0:(from-h+24)%24)
    return {...row,aim,priority,ranking}
  }).sort((a,b)=>a.priority-b.priority||a.ranking-b.ranking||b.done-a.done||b.affinity-a.affinity)
  // Show an actionable chain and the closest locked milestone, rather than two unrelated first steps.
  const first=list[0],second=list.slice(1).find(r=>r.priority===3)??list[1]
  return [first,second].filter(Boolean)
}

export function storyRow(kit){
  const current=kit.mission(),s=kit.story.status()
  const tracked=current&&(current.id==='order-trail'||current.order?.story||current.id==='gift'||
    current.id==='delivery'&&!current.questId&&!s.order&&s.entry)
  const title=s.entry?`第 ${s.index+1} 章 · ${s.entry.title}`:s.ending?.[0]??'六章已送达'
  if(tracked)return {title,detail:current.goalLabel||s.hint,action:s.wait&&current.order?.story?'journal':'track'}
  if(!s.order&&s.entry)return {title,detail:s.hint,action:'orders'}
  if(!s.action||s.wait)return {title,detail:s.hint,action:'journal'}
  return {title,detail:s.hint,action:'start'}
}

const busy='请先完成或放弃当前任务。'
export function actions(kit){
  const {state,ui}=kit
  let own
  function close(){kit.phone.close()}
  function clearDetour(){
    // Preserve a hand-picked map destination. Clear only a previous Today detour.
    if(own&&state.waypoint===own)state.waypoint=null
    own=null
  }
  function follow(){clearDetour();close();return ''}
  function list(ctx,app){clearDetour();ctx.open(app);return ''}
  function route(to){
    if(kit.mission())return busy
    if(state.inside)return '请先走出当前建筑，再设置校园目的地。'
    if(!to||!Number.isFinite(to.x)||!Number.isFinite(to.z))return '暂时没有可用的目的地。'
    state.waypoint=own={target:{...to}};close();return ''
  }
  function allowed(){
    if(kit.mission())return busy
    if(state.activity||state.specialRound||state.ride||state.fall||state.air||state.aerial||state.swim||state.boat||state.grabbed||state.hold||state.emote||
      state.deck||state.seat||state.rest||state.meal||state.eating||state.lookout||state.photo||state.crowdFocus||state.wheelOpen)return '请先结束当前活动。'
    if(kit.rules?.wanted)return '请先脱离追捕。'
    return ''
  }
  function main(ctx){
    const row=storyRow(kit)
    if(row.action==='track')return follow()
    if(row.action==='journal'&&(!kit.mission()||kit.mission()?.order?.story)){
      close();kit.story.journal();return ''
    }
    const reason=allowed()
    if(reason)return reason
    if(row.action==='orders')return list(ctx,'orders')
    if(!kit.available('主线',false))return '当前状态无法继续主线。'
    follow();kit.story.start();return ''
  }
  function character(id){
    const row=kit.chains?.states().find(r=>r.id===id)
    if(!row||row.finished)return '这条委托已经完成。'
    if(row.active)return follow()
    const reason=allowed()
    if(reason)return reason
    if(row.available){
      if(!kit.chains.begin(id))return '当前状态无法接取委托。'
      return follow()
    }
    const aim=encounterTarget(row,state)
    if(state.quiet||state.crowdDensity===0)return '安静校园中没有可交谈的同学。'
    if(aim?.here){close();return ''}
    return route(aim?.target)
  }
  function spot(id){
    const item=currentSpots(kit).find(s=>s.id===id)
    if(!item)return '这个聚点已经收摊。'
    return allowed()||route(item.target)
  }
  function daily(task,ctx){
    const current=kit.mission(),source=task.source
    if(current&&(current.id===source||source==='trail'&&current.id==='orient'||source==='street'&&current.streetId))return follow()
    const reason=allowed()
    if(reason)return reason
    if(source==='delivery')return list(ctx,'orders')
    if(source==='party'){close();ui.shortcut('party');return ''}
    if(state.inside)return '请先走出当前建筑。'
    if(source==='trail'){
      const course=kit.orient.courses.find(c=>c.id==='east'&&kit.orient.open(c))
      if(!course||!kit.available('定向越野'))return '暂时不能参加定向越野。'
      follow();kit.orient.begin(course);return ''
    }
    if(source==='race'){
      if(kit.rules?.banned)return '禁驾期间不能参赛。'
      return list(ctx,'races')
    }
    if(source==='street'){
      if(state.mode!=='walk'||state.quiet||state.crowdDensity===0||kit.named?.companion)return '请在有行人的室外步道上独自行走。'
      if(!kit.street)return '暂时没有可接取的街头互助。'
      if(kit.street.active)return follow()
      if(state.near)return '请先离开当前互动点。'
      close()
      // Street invitations are generated at the player, not at a fabricated fixed pin.
      for(const id of ['bike','misdelivery','exam','cat'])if(kit.street.offer(id)){clearDetour();return ''}
      kit.phone.open('today');return '附近没有合适的路线，换一段步道再试。'
    }
    return '暂时无法前往。'
  }
  return {main,character,spot,daily}
}
