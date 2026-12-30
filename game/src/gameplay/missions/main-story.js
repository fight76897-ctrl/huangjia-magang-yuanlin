import {chapters,heard} from '../../narrative/events/unsigned-orders.js'
import {clues,orderCheckpoint,outcome} from '../../narrative/events/order-book.js'
import {orderTrails} from './order-trails.js'
import {orderCamera} from './order-camera.js'

const get=id=>document.getElementById(id)
const clock=h=>`${String(Math.floor(h)).padStart(2,'0')}:${String(Math.round(h%1*60)).padStart(2,'0')}`

export function mainStory(kit){
  const {memory,state,ui,delivery,mission}=kit,job=delivery.job,trails=orderTrails(kit),film=orderCamera(kit)
  function status(){
    const index=job.data.chapter,order=delivery.story(),entry=trails.info(index),current=mission()
    const phase=orderCheckpoint(memory,index).phase()
    if(index>=chapters.length)return {index,ending:outcome(memory),action:heard(memory,'gift')?'':'去取保温袋',
      hint:heard(memory,'gift')?'保温袋已收好。':'陶然轩门口还留着一只写有你名字的袋子。'}
    if(!order)return {index,entry,hint:`再完成 ${chapters[index].after-job.data.done} 单配送，就能收到下一张小票。`,action:'查看普通订单'}
    const night=entry.nightOnly&&!phase,wait=phase!==3&&(night?state.hour>=6&&state.hour<19:!order.ready)
    const next=night?19.1:order.nextHour
    const hint=current?.id==='order-trail'||current?.order?.story?current.goalLabel:
      phase===3?`餐已送达，${order.name}还在等你回答。`:wait?night?entry.hint:`${order.name}现在不便收餐，${order.when}。`:
      phase===2?`把${order.dish}送给${order.name}，去${order.stop.label}。`:
      entry.done?`去陶然轩取${order.dish}，送给${order.name}。`:entry.hint
    const action=phase===3?'继续交谈':wait?`等到 ${clock(next)}`:phase===2?'继续配送':phase===1?'继续取餐':entry.done?'开始配送':entry.step?'继续插曲':'开始插曲'
    return {index,order,entry,phase,hint,action,wait,next}
  }
  function start(){
    const {index,order,entry,phase,wait,next}=status()
    if(wait&&state.blockGuestClock?.())return
    if(wait&&mission()?.order?.story){
      state.syncClock=false;state.hour=next;ui.close();return
    }
    if(mission()||film.playing)return
    if(index>=chapters.length){ui.close();kit.phone.close();return delivery.gift()}
    if(!order){ui.close();return kit.phone.open('orders')}
    if(!kit.available('主线'))return
    kit.phone.close()
    if(phase===3)return delivery.resumeReply(order)
    if(wait){
      state.syncClock=false;state.hour=next
      return journal()
    }
    ui.close()
    function deliver(){
      const fresh=delivery.story()
      if(!fresh?.ready){journal();return false}
      return delivery.accept(fresh)
    }
    if(phase===1||phase===2)return deliver()
    const begin=()=>trails.begin(index,deliver)
    const key=`trail:${index}:intro`
    if(memory.get(key))return begin()
    film.play(`没有署名的订单　/　第 ${index+1} 章`,entry.title,false,()=>{memory.set(key,true);begin()})
  }
  function finish(index,follow){
    const ending=index===chapters.length-1&&outcome(memory)
    film.play(`第 ${index+1} 章　/　${trails.info(index).title}`,ending?ending[0]:'已送达 · '+chapters[index].dish,true,()=>{
      follow();if(ending)journal()
    })
  }
  function journal(back){
    const {index,entry,order,ending,hint,action,wait}=status(),current=mission()
    const items=clues(memory,index)
    for(let i=1;i<=Math.min(index,5);i++){
      const clue=trails.info(i).clue
      if(clue)items.push(clue)
    }
    const title=ending?`结局 · ${ending[0]}`:entry?`第 ${index+1} 章 · ${entry.title}`:'六章已送达'
    const text=ending?ending[1]:order?`${order.dish} · ${order.name}　${order.note}`:'陶然轩 · 马岗外卖'
    ui.panel('mainStory','BookOpen','没有署名的订单',`<section id="orderJournal">
      <div class="order-progress">${chapters.map((_,i)=>`<i class="${i<index?'done':i===index?'now':''}"></i>`).join('')}</div>
      <h3>${title}</h3><p class="note mi-slip">${text}</p>
      <div class="order-step"><p id="storyHint"></p>${action&&(!current||wait&&current.order?.story)?ui.cmd('storyNext','Footprints',action,true):''}</div>
      <h3>已知线索</h3>${items.length?`<ol>${items.map(s=>`<li>${s}</li>`).join('')}</ol>`:`<p class="note">${order?'小票上没写下单人的名字。':'还没有新线索。'}</p>`}
      <div class="foot"><button class="cmd" id="storyDinner">饭局相册</button><button class="cmd" id="storyClubs">社团与活动</button><button class="cmd" id="storyCats">校猫观察</button></div></section>`,back??ui.journal)
    get('storyHint').textContent=current?`进行中：${current.title} · ${current.goalLabel||hint}`:hint
    if(get('storyNext'))get('storyNext').onclick=start
    get('storyDinner').onclick=ui.dinner.overview;get('storyClubs').onclick=ui.activities
    get('storyCats').onclick=()=>{
      ui.panel('catNotes','BookOpen','校猫观察册',`<div class="grid">${state.fieldCats.map((c,i)=>ui.cmd('storyCat'+i,'MapPin',c.name+' · '+c.place)).join('')}</div>`,()=>journal())
      state.fieldCats.forEach((c,i)=>{get('storyCat'+i).onclick=()=>{ui.close();kit.api.openStop('cat'+i)}})
    }
  }
  return {start,status,journal,finish,film,trails}
}
