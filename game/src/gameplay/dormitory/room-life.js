import {sites} from '../../world/map/places.js'
import {roomNames} from '../../world/interiors/rooms/profile.js'

const get=id=>document.getElementById(id)
export function roomLife({state,api,panel,cmd,close,notice,back,decorate,wardrobe,audio,order,dinner,study,notes,bones}){
  const {memory}=state
  function rest(){
    const h=state.inside,bed=h.locations.find(p=>p.kind==='bed')
    if(!bed||h.site.type!=='dorm')return
    if(state.blockGuestClock?.())return
    close();state.syncClock=false;state.hour=(state.hour+1)%24
    memory.set('base:site',h.site.id);memory.set('base:floor',h.floor)
    memory.set('base:room',parseInt(h.room,10));memory.set('base:hour',state.hour)
    api.rest(bed)
    let saved=false
    try{
      const log=new Map(JSON.parse(localStorage.getItem('smu:encounters:v2')))
      saved=['site','floor','room','hour'].every(k=>log.get('base:'+k)===memory.get('base:'+k))
    }catch{}
    notice(saved?'睡了一个小时。已存档，可从校园日记回到宿舍。':'睡了一个小时。浏览器未保存进度。')
  }
  function resume(){
    const site=sites[memory.get('base:site')],floor=memory.get('base:floor'),room=memory.get('base:room')+' 宿舍',hour=memory.get('base:hour')
    if(site?.type!=='dorm'||!Number.isInteger(floor)||floor<1||floor>site.block.levels||!roomNames(site,floor).includes(room)||!Number.isFinite(hour)||hour<0||hour>=24)return
    get('mySchool').insertAdjacentHTML('afterend',cmd('resumeDorm','DoorOpen','回到'+site.name+' '+room))
    get('resumeDorm').onclick=()=>{
      if(state.blockGuestClock?.())return
      if(api.task()||state.activity||state.ride||state.memory.get('security:wanted'))return notice('先结束当前任务、同行或追捕。')
      close();state.syncClock=false;state.hour=hour;api.enter(site,room,floor,null,true)
    }
  }
  function tasks(){
    const task=api.task(),title=task?.title??'暂无进行中的任务'
    panel('roomTask','NotebookPen','任务便签','<section id="taskOverview" class="news"><b></b><p></p></section>',back)
    get('taskOverview').firstChild.textContent=title
    get('taskOverview').lastChild.textContent=task?.goalLabel||'今天的安排写在校园日记里。'
  }
  function read(p,text){
    audio.event('page')
    panel('roomNote',p.icon,p.label,`<p class="speech" id="lifeText"></p>`,back)
    get('lifeText').textContent=text
  }
  const actions={rest,tasks,outfit:wardrobe,study,dinner,notes,bones,review:notes,
    menu(p){
      const stalls=state.inside.locations.filter(q=>q.kind==='food')
      read(p,stalls.map(q=>q.label).join(' · '))
      get('lifeText').insertAdjacentHTML('afterend',`<div class="grid">${stalls.map((s,i)=>cmd('stall'+i,'Soup',s.label)).join('')}</div>`)
      decorate();stalls.forEach((s,i)=>get('stall'+i).onclick=()=>order(s))
    },
    drink:()=>order(state.inside.locations.find(q=>q.kind==='food'&&q.label==='柠檬茶')),
    bookmark:p=>read(p,'红色书签背面写着：“先留着这个问题。明天再看一遍，还不会就来窗边找我。”　落款是一个小小的“夏”字。'),
    atlas:p=>read(p,'蓝色签条夹着骨骼图，红色签条指向心脏模型。页边有两行小字：“观察时先辨左右，画图时别把自己的左右画上去。”')}
  function interact(p){
    if(!state.inside?.interactions.includes(p))return
    actions[p.id](p)
  }
  function menu(){
    const entries=state.inside?.interactions
    if(!entries?.length)return
    const host=get('classroom')??get('environment')
    host.insertAdjacentHTML('beforebegin',`<div class="grid" id="roomLife">${entries.map(p=>cmd('life-'+p.id,p.icon,p.label)).join('')}</div>`)
    decorate()
    for(const p of entries)get('life-'+p.id).onclick=()=>interact(p)
  }
  function offer(add){
    for(const p of state.inside?.interactions??[])add(p,1.35,p.label,()=>interact(p))
  }
  return {menu,offer,resume}
}
