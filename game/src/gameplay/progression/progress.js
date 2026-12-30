import {achievements,chapterCount,friendshipThresholds,fullAwards,legacyPeople,levels,rank,repeatRate,sources} from './data.js'
import {announce,openJournal} from './journal.js'

const count=value=>Number.isSafeInteger(value)&&value>0?value:0
const points=value=>Number.isFinite(value)&&value>0&&value<=Number.MAX_SAFE_INTEGER/4?value:0
const marked=value=>value===true||value===1
const names=Object.keys(sources)
const token=id=>Number.isSafeInteger(id)&&id>=0?String(id):typeof id==='string'&&id.length<=96?id.trim():''

export function localDay(value){
  const date=value instanceof Date?value:new Date(value)
  if(!Number.isFinite(date.getTime()))throw new RangeError('Invalid progression date')
  return date.getFullYear()*10000+(date.getMonth()+1)*100+date.getDate()
}

function relationship(memory,id){
  const get=field=>memory.get(`named:${id}:${field}`)
  const saved=get('affinity')
  if(Number.isFinite(saved))return Math.max(0,Math.min(100,Math.trunc(saved)))
  return Math.min(100,count(get('hello'))*2+count(get('chat'))*3+count(get('walk'))*5+count(get('photo'))*8)
}
function history(memory){
  const get=key=>count(memory.get(key)),chapter=get('unsigned:chapter')
  const race=get('race:runs'),raceWins=get('race:wins'),trailWins=get('clubTrailWins')
  const trail=Math.max(get('clubTrailPlays'),trailWins+get('clubTrailLosses'))
  const scores=legacyPeople.map(id=>relationship(memory,id))
  const [known,friends,close]=friendshipThresholds.map(n=>scores.filter(value=>value>=n).length)
  return {delivery:get('delivery:done'),race:Math.max(race,raceWins),raceWins,trail,trailWins,
    chapter:chapter<=chapterCount?chapter:0,affinity:known+friends+close,known,friends,close,
    garden:get('garden:count'),capsules:get('capsules'),safe:get('calm:done'),
    study:+marked(memory.get('study')),lesson:+marked(memory.get('med:anatomy-pass')),
    photos:Array.from({length:6},(_,i)=>+marked(memory.get('dinner:photo'+i))).reduce((a,b)=>a+b,0)}
}

function reward(source,{stars,won,xp,wager}){
  if(!Object.hasOwn(sources,source)||wager)return 0
  if(source==='daily')return points(xp)
  const rule=sources[source]
  if(source==='delivery'&&stars!==undefined){
    if(!Number.isInteger(stars)||stars<1||stars>5)return 0
    return rule.base+(stars===5?rule.perfect:0)
  }
  if(source==='street'&&won===false)return 0
  return rule.base+(won===true?rule.win??0:0)
}

export function createProgress({state,memory=state?.memory,notice,sound,now=Date.now}={}){
  const listeners=new Set()
  const get=key=>(key==='xp'?points:count)(memory.get('rep:'+key))
  const put=(key,value)=>{
    if((key==='xp'?points:count)(value)!==value)throw new RangeError('Invalid progress counter: '+key)
    if(memory.get('rep:'+key)!==value)memory.set('rep:'+key,value)
  }
  const today=()=>localDay(now())
  const uses=(source,date)=>get('date:'+source)>=date?get('uses:'+source):0
  let snapshot,view

  // Historical totals only establish achievement progress, never XP or daily uses.
  const initial=history(memory)
  const totalFor=key=>Math.max(count(initial[key]),get('total:'+key))
  function refresh(event){
    const date=event?.date??today(),xp=get('xp'),current=rank(xp),next=levels[current.level]
    const stats=history(memory),todayCounts={}
    for(const source of names){
      stats[source]=Math.max(count(stats[source]),get('total:'+source))
      todayCounts[source]=uses(source,date)
    }
    for(const key of ['raceWins','trailWins','partyWins','perfect','dailyDays']){
      stats[key]=Math.max(count(stats[key]),get('total:'+key))
    }
    stats.level=current.level
    const previous=snapshot,unlocked=[]
    const badges=achievements.map(item=>{
      const key='ach:'+item.id,value=Math.min(item.target,stats[item.metric]??0)
      const saved=memory.get(key)
      let earned=saved===true?1:count(saved)
      if(!earned&&value===item.target){earned=previous?date:1;memory.set(key,earned);unlocked.push(item.id)}
      return Object.freeze({...item,value:earned?item.target:value,earned})
    })
    snapshot=Object.freeze({xp,level:current.level,title:current.title,min:current.xp,next:next?.xp??null,
      nextTitle:next?.title??'',date,stats:Object.freeze(stats),today:Object.freeze(todayCounts),badges:Object.freeze(badges)})
    if(!previous)return snapshot
    if(!event&&!unlocked.length&&previous.date===date&&previous.xp===xp&&
        Object.keys(stats).every(key=>previous.stats[key]===stats[key]))return snapshot
    const change=Object.freeze({...snapshot,...event,previousLevel:previous.level,unlocked:Object.freeze(unlocked)})
    if(view&&!view.update(snapshot))view=null
    announce(change,notice,sound)
    for(const fn of [...listeners])fn(change)
    return snapshot
  }
  function award(source,options={}){
    if(typeof source!=='string'||!options||typeof options!=='object')return 0
    const base=reward(source,options)
    if(!base)return 0
    const date=today(),n=uses(source,date),id=token(options.id)
    const daily=source==='daily',chapter=source==='chapter'
    if(options.id!=null&&!id)return 0
    if(daily&&id&&get('daily:'+id)>=date)return 0
    const total=totalFor(source)
    if(chapter){
      // Chapter numbers in the completed book are 1-based and cannot skip a reply.
      if(total>=chapterCount||id&&id!==String(total+1))return 0
    }
    const added=!daily&&n>=fullAwards?base*repeatRate:base
    const xp=get('xp')+added
    if(!points(xp)||!Number.isSafeInteger(total+1))return 0
    const increment=key=>put('total:'+key,totalFor(key)+1)
    if(daily){
      if(id)put('daily:'+id,date)
      if(!n)increment('dailyDays')
    }
    if(source==='delivery'&&options.stars===5)increment('perfect')
    if((sources[source].win||source==='party')&&options.won===true)increment(source+'Wins')
    put('date:'+source,Math.max(date,get('date:'+source)))
    put('uses:'+source,n+1);put('total:'+source,total+1);put('xp',xp)
    refresh({date,source,id:options.id,stars:options.stars,won:options.won,wager:options.wager,added})
    return added
  }
  function subscribe(fn){
    if(typeof fn!=='function')throw new TypeError('Progress subscriber must be a function')
    listeners.add(fn);return ()=>listeners.delete(fn)
  }
  function journal(ui){
    const data=refresh()
    view=openJournal(data,ui)
    return data
  }
  refresh()
  return {award,journal,refresh:()=>refresh(),subscribe,
    get level(){return rank(get('xp')).level},get xp(){return get('xp')},get title(){return rank(get('xp')).title}}
}
