const warningAt=10,pursuitAt=15,backupEvery=2,maxOfficers=5
const staffing=count=>count<pursuitAt?0:Math.min(maxOfficers,1+Math.floor((count-pursuitAt)/backupEvery))

// Only the lead-up uses a rolling window. Once dispatched, officers stay on
// the case until the whole team loses the player or makes a capture.
export function campusRules(memory,pursuit,notice){
  const incidents=new Map()
  let wanted=!!memory.get('security:wanted'),far=0,ban=memory.get('security:ban')||0
  let nearest=Infinity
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
    far=0
    if(repeat)return
    count++
    if(count===warningAt)notice('请立即减速！再撞飞 5 名同学将触发追捕。')
    if(count<pursuitAt)return
    memory.set('security:count',count)
    if(!wanted){
      wanted=true;memory.set('security:wanted',true)
      notice('校卫出动！请靠边停车。')
    }else if(staffing(count)>staffing(count-1))notice(`增援赶到，已有 ${staffing(count)} 名保安参与追捕。`)
  }
  function settle(caught){
    incidents.clear();wanted=false;far=count=0
    memory.set('security:wanted',false);memory.set('security:count',0)
    if(caught){
      // Save the penalty immediately. The cutscene owns the actors and pauses
      // the simulation clock for the ban until control returns at the post.
      // Uncle Wang signs a friend out in half the time.
      ban=memory.get('unsigned:favor')?15:30;memory.set('security:ban',ban)
      memory.set('security:caught',(memory.get('security:caught')||0)+1)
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
      if(count>=warningAt)return {label:`校卫警告 · 已撞飞 ${count}/${pursuitAt} 人`,warning:true}
      return {label:ban?`暂时禁驾 · ${Math.ceil(ban)} 秒`:''}
    }
    const officers=staffing(count)
    const {caught,distance,officer,grabbing=0}=pursuit.update(t,dt,state,officers)
    nearest=distance
    if(caught&&!state.air&&!state.fall&&!state.ride){
      const result={caught:true,officer,count,officers,label:''}
      settle(true);return result
    }
    far=Number.isFinite(distance)&&distance>28?far+dt:0
    if(far>=8){settle(false);return {label:''}}
    if(grabbing>.1)return {label:`${officers} 名保安追捕 · 已到车旁，即将拦下`,warning:true}
    const detail=far?`脱离还需 ${Math.ceil(8-far)} 秒`:Number.isFinite(distance)?`最近 ${Math.ceil(distance)} 米`:'正在搜寻'
    return {label:`${officers} 名保安追捕 · ${detail}`}
  }
  // A disguise only works when nobody stands close enough to look under it.
  function slip(){
    if(!wanted)return 'none'
    if(nearest<10)return 'near'
    settle(false);return 'gone'
  }
  return {report,update,slip,get banned(){return Math.ceil(ban)},get wanted(){return wanted},get count(){return count},get officers(){return staffing(count)}}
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
