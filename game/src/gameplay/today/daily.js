import {localDay} from '../progression/progress.js'
import {tasksFor} from './daily-data.js'

const number=n=>Number.isSafeInteger(n)&&n>0?n:0
const key=(task,field)=>`today:${task.id}:${field}`

export function dailyBoard({state,memory=state.memory,account},{now=Date.now,changed=()=>{}}={}){
  let day,items,disposed=false,paying=false
  const progress=state.progress
  const read=(task,field)=>number(memory.get(key(task,field)))
  const write=(task,field,value)=>memory.set(key(task,field),value)
  function sync(){
    const date=localDay(now())
    if(day===date)return false
    day=date;items=tasksFor(day);return true
  }
  function status(task){
    const packed=read(task,'progress'),paid=read(task,'paid'),pending=read(task,'pending')===day
    const count=Math.floor(packed/100)===day?Math.min(task.goal,packed%100):0
    const claimed=paid===day,blocked=paid>day||Math.floor(packed/100)>day||read(task,'pending')>day
    return {...task,day,count,claimed,blocked,pending,ready:!blocked&&!claimed&&count===task.goal}
  }
  function rows(){sync();return items.map(status)}
  function record({source,added,stars,won,wager,date}){
    if(disposed||source==='daily'||!Number.isFinite(added)||added<=0||wager)return
    sync()
    if(date!=null&&date!==day)return
    const task=items.find(t=>t.source===source)
    if(!task||source==='street'&&won===false||task.stars&&!(stars>=task.stars))return
    const row=status(task)
    if(row.blocked||row.claimed||row.ready)return
    // One finite integer per counter, not one new key per day.
    write(task,'progress',day*100+row.count+1);changed()
  }
  function claim(id,expectedDay){
    sync()
    if(disposed||paying||expectedDay!==day)return {ok:false,reason:'stale'}
    const task=items.find(t=>t.id===id)
    if(!task||!status(task).ready)return {ok:false,reason:'unavailable'}
    if(!progress||!account?.earn||account.persisted===false)return {ok:false,reason:'wallet'}
    paying=true
    try{
      // Award through the shared daily stamp first. A rejected wallet can retry only the coins.
      if(read(task,'pending')!==day){
        const received=progress.award('daily',{xp:task.xp,id:task.id})
        if(received!==task.xp)return {ok:false,reason:'duplicate'}
        write(task,'pending',day)
      }
      if(!account.earn('每日任务 · '+task.title,task.coins))return {ok:false,reason:'wallet'}
      write(task,'paid',day);write(task,'pending',0)
      return {ok:true,xp:task.xp,coins:task.coins}
    }finally{paying=false;changed()}
  }
  const off=progress?.subscribe(record)
  sync()
  return {rows,claim,sync,get date(){return day},dispose(){disposed=true;off?.()}}
}
