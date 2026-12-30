import {BookOpen,Check,Flag,Gift,MapPin,Navigation,Users} from 'lucide'
import {el,glyph} from './phone.js'
import {dailyBoard} from '../../gameplay/today/daily.js'
import {actions,characterRows,currentSpots,storyRow} from '../../gameplay/today/agenda.js'
import './today.css'

const text=(tag,value,cls)=>el(tag,{text:value,class:cls})
const heading=(icon,title,extra='')=>el('h3',{},glyph(icon),title,extra?text('small',extra):null)
const section=(id,title,body)=>el('section',{'data-section':id},title,body)
const dateLabel=day=>`${Math.floor(day/100)%100}月${day%100}日`
const rewardErrors={wallet:'钱包暂时不可用，恢复后可再领。',duplicate:'今日奖励已处理。',stale:'日期已变更，今日任务已更新。',unavailable:'任务尚未完成或已领取。'}

export function today(kit,{now=Date.now}={}){
  const go=actions(kit),{state}=kit
  let root,context,midnight,timer,dirty=true,disposed=false,signature=''
  const board=dailyBoard(kit,{now,changed:()=>{dirty=true}})
  function visible(){return !disposed&&root?.isConnected&&kit.phone.shown}
  function say(value){
    if(!value||!root?.isConnected)return
    const note=root.querySelector('[role=status]')
    note.textContent=value;note.scrollIntoView({block:'nearest'})
  }
  function schedule(){
    clearTimeout(timer)
    const time=new Date(now())
    midnight=new Date(time.getFullYear(),time.getMonth(),time.getDate()+1).getTime()
    // The game loop stops while the handset is open, but the local date does not.
    timer=setTimeout(()=>{timer=null;if(visible())tick()},Math.max(50,midnight-time.getTime()+30))
  }
  function row(id,title,detail,run,extra){
    const action=el('button',{type:'button',class:'td-route','data-go':id,title:'带我去 · '+title,
      'aria-label':'带我去 · '+title,onclick:()=>{if(action.isConnected&&!disposed)say(run())}},glyph(Navigation),'带我去')
    return el('div',{class:'td-row'},el('div',{},text('b',title),text('p',detail),extra),action)
  }
  function build(ctx){
    const daily=board.rows(),story=storyRow(kit),characters=characterRows(kit),spots=currentSpots(kit)
    const rep=state.progress,done=daily.filter(r=>r.claimed).length
    const main=section('story',heading(BookOpen,'主线'),row('main',story.title,story.detail,()=>go.main(ctx)))
    const people=section('people',heading(Users,'角色委托'),characters.length?characters.map(person=>{
      const where=person.aim?.location
      const note=person.active?'追踪中':person.resumable?'可以继续':person.available?'可接取':person.reason
      const detail=person.active||person.available||person.resumable?person.goal||'等待回复':where
      return row('person-'+person.id,person.name+' · '+person.title,[note,detail].filter(Boolean).join('　'),()=>go.character(person.id))
    }):text('p',kit.chains?'所有角色委托已完成。':'暂无角色委托。','td-empty'))
    const meet=section('spots',heading(MapPin,'当前聚点'),spots.length?spots.map(spot=>{
      const hint=[spot.place,spot.until&&spot.until+' 结束',spot.distance!=null&&Math.round(spot.distance)+' 米'].filter(Boolean)
      return row('spot-'+spot.id,spot.name,hint.join(' · '),()=>go.spot(spot.id))
    }):text('p','当前没有开放的聚点。','td-empty'))
    const tasks=section('daily',heading(Flag,'每日任务',`${done} / ${daily.length} 已领取`),daily.map(task=>{
      const status=task.claimed?el('span',{class:'td-paid'},glyph(Check),'已领取'):task.blocked?text('span','日期待更新'):
        task.ready?el('button',{type:'button',class:'td-claim','data-claim':task.id,onclick:()=>{
          const result=board.claim(task.id,task.day)
          if(result.ok)kit.ui.sound?.('reward')
          update();if(!result.ok)say(rewardErrors[result.reason])
        }},glyph(Gift),task.pending?'补领校园币':'领取奖励'):el('progress',{max:task.goal,value:task.count,'aria-label':task.title})
      return row('daily-'+task.id,task.title,`${task.count}/${task.goal}　+${task.xp} XP · +${task.coins} 校园币`,()=>{
        if(board.sync()||task.day!==board.date){update();return rewardErrors.stale}
        return go.daily(task,ctx)
      },status)
    }))
    return [el('div',{class:'td-date'},text('b',dateLabel(board.date)),text('span',`Lv.${rep.level} · ${rep.title}`)),
      el('p',{role:'status','aria-live':'polite'}),main,people,meet,tasks]
  }
  function key(){
    return [board.date,Math.floor(state.hour*60),state.weather,state.raining,state.crowdDensity,state.quiet,state.inside?.room,
      state.progress.level,kit.mission()?.id,kit.rules?.wanted].join('|')
  }
  function update(){
    if(!root?.isConnected||disposed)return
    const container=root.parentElement,scroll=container.scrollTop
    const focused=document.activeElement?.dataset?.go
    root.replaceChildren(...build(context));dirty=false;signature=key()
    if(focused)Array.from(root.querySelectorAll('[data-go]')).find(n=>n.dataset.go===focused)?.focus({preventScroll:true})
    container.scrollTop=scroll
  }
  function tick(){
    if(disposed)return
    if(!visible()){
      if(timer){clearTimeout(timer);timer=null}
      return
    }
    const rollover=board.sync()
    if(rollover||dirty||signature!==key())update()
    if(rollover||!timer)schedule()
  }
  function render(ctx){
    if(disposed)return
    context=ctx;root=el('div',{id:'phone-today'},build(ctx))
    ctx.page('今天',root);signature=key();dirty=false;schedule()
  }
  function dispose(){disposed=true;clearTimeout(timer);board.dispose();root=context=null}
  return {render,tick,dispose,tasks:board.rows,claim:board.claim,
    badge:()=>board.rows().filter(t=>t.ready).length,
    states:()=>({story:storyRow(kit),people:characterRows(kit),spots:currentSpots(kit),daily:board.rows()})}
}
