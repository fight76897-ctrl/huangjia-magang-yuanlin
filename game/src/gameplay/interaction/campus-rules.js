import {lanes,nearPath} from '../../world/map/layout.js'

const footpaths=lanes.filter(l=>l.foot&&l.width<=4)
const onSidePath=state=>state.mode==='walk'&&state.speed>1&&!state.air&&!state.ride&&!state.fall&&
  !state.deck&&!state.swim&&!state.boat&&footpaths.some(path=>nearPath(path,state.pos.x,state.pos.z))
const garmentKeys=['layer','outer','lower','tint','pantsTint','design']
const warningAt=10,pursuitAt=15,backupEvery=2,maxOfficers=5
const staffing=count=>count<pursuitAt?0:Math.min(maxOfficers,1+Math.floor((count-pursuitAt)/backupEvery))
// Fists warn a punch sooner, and bring a squad that can close a ring.
const brawlWarningAt=9,brawlSquad=3

// Only the lead-up uses a rolling window. Once dispatched, officers stay on
// the case until the whole team loses the player or makes a capture.
export function campusRules(memory,pursuit,notice){
  const incidents=new Map()
  let wanted=!!memory.get('security:wanted'),far=0,ban=memory.get('security:ban')||0
  let nearest=Infinity,hidden=0,sidePath=0,entry=null
  function resetEscape(){far=hidden=sidePath=0}
  // Only the outdoor threshold has campus coordinates. Rooms share this decision.
  function enterBuilding(state){
    if(!wanted||state.inside)return
    const {x,y,z}=state.pos,distance=pursuit.distanceTo(state.pos)
    entry={door:{x,y,z},canHide:Number.isFinite(distance)&&distance>15}
    resetEscape()
  }
  // Whether the case is about a fight; one chance per chase to wriggle free.
  let fist=!!memory.get('security:fist'),holding=false,struggled=false,grace=0
  const squad=()=>{const n=staffing(count);return fist&&n?Math.max(brawlSquad,n):n}
  let count=wanted?Math.max(pursuitAt,memory.get('security:count')||0):0
  function expire(t){
    if(wanted)return
    for(const [person,at] of incidents)if(t-at>=90)incidents.delete(person)
    count=incidents.size
  }
  function report(person,t){
    if(ban)return
    expire(t)
    const repeat=incidents.has(person)
    incidents.set(person,t)
    resetEscape()
    if(repeat)return
    fist=false
    count++
    if(count===warningAt)notice('请立即减速！再撞飞 5 名同学将触发追捕。')
    if(count<pursuitAt)return
    memory.set('security:count',count)
    if(!wanted){
      wanted=true;memory.set('security:wanted',true)
      notice('校卫出动！请靠边停车。')
    }else if(staffing(count)>staffing(count-1))notice(`增援赶到，已有 ${staffing(count)} 名保安参与追捕。`)
  }
  // Unlike a bumper, a fist counts every time, on the same classmate too.
  function brawl(weight,t){
    expire(t)
    const before=count,squadBefore=squad()
    for(let i=0;i<weight;i++)incidents.set({},t)
    count=wanted?count+weight:incidents.size
    resetEscape();fist=true;memory.set('security:fist',true)
    if(count<pursuitAt){
      if(before<brawlWarningAt&&count>=brawlWarningAt)notice('再动手就要叫保安了！')
      return
    }
    memory.set('security:count',count)
    if(!wanted){
      wanted=true;memory.set('security:wanted',true)
      notice('打架被看见了，保安出动！快跑！')
    }else if(squad()>squadBefore)notice(`增援赶到，已有 ${squad()} 名保安在围堵。`)
  }
  function settle(caught){
    incidents.clear();wanted=false;count=0;resetEscape();nearest=Infinity;grace=0;entry=null
    holding=struggled=false
    const fought=fist
    fist=false;memory.set('security:fist',false)
    memory.set('security:wanted',false);memory.set('security:count',0)
    if(caught){
      // Save the penalty immediately. The cutscene owns the actors and pauses
      // the simulation clock for the ban until control returns at the post.
      // Uncle Wang signs a friend out in half the time.
      // A fight costs a fine instead of the right to drive.
      if(!fought){
        ban=memory.get('unsigned:favor')?15:30;memory.set('security:ban',ban)
        memory.set('security:caught',(memory.get('security:caught')||0)+1)
      }else memory.set('security:fought',(memory.get('security:fought')||0)+1)
    }else{
      pursuit.reset();notice('已脱离追捕。经过人群时请慢行。')
    }
  }
  function update(t,dt,state){
    expire(t)
    if(ban>0){
      ban=Math.max(0,ban-dt);memory.set('security:ban',Math.ceil(ban))
      if(!ban)notice('禁驾结束，可以使用载具了。')
    }
    if(!wanted){
      if(fist&&count>=brawlWarningAt)return {label:'校卫警告 · 打架被盯上了',warning:true}
      if(count>=warningAt)return {label:`校卫警告 · 已撞飞 ${count}/${pursuitAt} 人`,warning:true}
      return {label:ban?`暂时禁驾 · ${Math.ceil(ban)} 秒`:''}
    }
    if(!state.inside)entry=null
    const officers=squad(),guarding=state.inside&&!entry?.canHide
    const {caught,distance,officer,grabbing=0}=pursuit.update(t,dt,state,officers,guarding?entry?.door:null)
    nearest=distance
    if(holding)return {label:'被保安抓住了！',warning:true}
    if(caught&&t>=grace&&!state.air&&!state.fall&&!state.ride){
      if(!struggled&&state.mode==='walk'){
        struggled=holding=true
        return {grab:true,officer,label:'被保安抓住了！',warning:true}
      }
      return arrest(officer)
    }
    const outdoors=!state.inside&&Number.isFinite(distance)
    far=outdoors&&distance>28?far+dt:0
    hidden=entry?.canHide&&!state.inside.stairTo?hidden+dt:0
    sidePath=outdoors&&distance>16&&onSidePath(state)?sidePath+dt:0
    if(far>=8||hidden>=6||sidePath>=4){settle(false);return {label:''}}
    if(grabbing>.1)return {label:`${officers} 名保安追捕 · 已到车旁，即将拦下`,warning:true}
    const detail=guarding?'保安守在门口':hidden?`室内躲避 ${Math.ceil(6-hidden)} 秒`:sidePath&&4-sidePath<=8-far?`小路脱身 ${Math.ceil(4-sidePath)} 秒`:
      far?`脱离还需 ${Math.ceil(8-far)} 秒`:Number.isFinite(distance)?`最近 ${Math.ceil(distance)} 米`:'正在搜寻'
    return {label:`${officers} 名保安追捕 · ${detail}`}
  }
  function arrest(officer){
    const result={caught:true,officer,count,officers:squad(),fist,label:''}
    settle(true);return result
  }
  // Out of the officer's grip: a moment's head start, and no second chance.
  function breakFree(t){holding=false;grace=t+2.5;resetEscape()}
  function changeOutfit(inside,before,after){
    if(!wanted||holding||inside?.site?.type!=='dorm'||!inside.room?.endsWith(' 宿舍'))return false
    if(!garmentKeys.some(key=>before[key]!==after[key]))return false
    settle(false);return true
  }
  // A disguise only works when nobody stands close enough to look under it.
  function slip(){
    if(!wanted)return 'none'
    if(nearest<10)return 'near'
    settle(false);return 'gone'
  }
  return {report,brawl,update,enterBuilding,slip,changeOutfit,arrest,breakFree,get banned(){return Math.ceil(ban)},get wanted(){return wanted},get count(){return count},get officers(){return squad()}}
}

export const specialCode='unaaaaaax'

// U opens the phone normally. Only the rest of a deliberate sequence is
// consumed, so a single U never has to wait for a timeout.
export function specialSequence(warn){
  let index=0,last=0
  function reset(){index=0}
  function start(now){index=1;last=now}
  function press(code,now){
    if(!index||now-last>1550||code!=='Key'+specialCode[index].toUpperCase()){
      reset();return false
    }
    last=now
    if(++index===specialCode.length){reset();warn()}
    return true
  }
  return {start,press,reset}
}

// P doubles as the camera key. Hold that shortcut briefly until a second letter disambiguates it.
export function secretSequence(photo,summon){
  let prefix='',timer
  function reset(){clearTimeout(timer);prefix=''}
  function press(code){
    const letter=code.startsWith('Key')?code.slice(3).toLowerCase():''
    if(!letter||!'panzer'.startsWith(prefix+letter)){
      const pending=prefix==='p'
      reset()
      if(pending){photo();return true}
      if(letter!=='p')return false
    }
    clearTimeout(timer);prefix+=letter
    if(prefix==='panzer'){reset();summon()}
    else timer=setTimeout(()=>{const pending=prefix==='p';reset();if(pending)photo()},prefix==='p'?500:1300)
    return true
  }
  return {press,reset}
}
