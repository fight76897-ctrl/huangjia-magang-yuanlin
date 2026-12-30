import {score,trackFor} from './score.js'
import {rainAmount,stormPhase,nearestShore,campusEmitters} from '../lighting/sky.js'
import {entrance,stadium} from '../../world/map/layout.js'

export const volumeDefaults={ambient:.5,footsteps:.53,motor:.54,rain:.54,music:.28,effects:.58}
const defaults=volumeDefaults
const dining=[14,24,41].map(id=>entrance(id)),bells=[2,3,5,16,21].map(id=>entrance(id))
const courts=[{x:-320,z:-549},{x:621,z:-180},{x:619,z:-249}]
const steps={grass:'stepGrass',tile:'stepTile',wood:'stepWood',stair:'stepStair',stairs:'stepStair',water:'stepWater'}
const aliases={thud:'crash',purr:'cat',rattle:'chain',crunch:'meal',spray:'stepWater'}
const ranges={bikeBell:25,horn:65,crash:42,scrape:26,cat:17,bounce:87,schoolBell:126,whistle:50}
const clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v))
const hidden=()=>!!globalThis.document?.hidden
function closest(p,nodes,range){
  if(!p)return null
  let best=null,distance=range
  for(const node of nodes??[]){
    if(node.visible===false)continue
    const s=node.position??node,d=Math.hypot(s.x-p.x,s.z-p.z)
    if(d<distance){distance=d;best=s}
  }
  return best
}
function spatial(state,point,range,volume=1){
  const p=state.pos,source=point?.position??point
  if(!p||!source)return {volume,pan:0}
  const x=source.x-p.x,z=source.z-p.z,d=Math.hypot(x,z),yaw=state.yaw??0
  if(!Number.isFinite(d))return {volume:0,pan:0}
  return {volume:volume*clamp(1-d/range)**2,pan:clamp((x*Math.cos(yaw)+z*Math.sin(yaw))/Math.max(1,d),-1,1)}
}

export function soundscape(state={},createScore=score){
  let ctx,master,mixer,observer,enabled=false,selected,disposed=false,dialogOpen=false
  let lastStep=-Infinity,lastMix=-Infinity,lastWeather,lastRoom,lastMode,skidTimer,thunder=-1,lastBell=-1
  const buses={},echoes=[],bank={x:0,z:0},due={}
  const volume=key=>Number.isFinite(state.volumes?.[key])?clamp(state.volumes[key]):defaults[key]
  function gain(out,value){
    const node=ctx.createGain();node.gain.value=value;node.connect(out);return node
  }
  function start(){
    const Audio=globalThis.AudioContext||globalThis.webkitAudioContext
    if(!Audio)return false
    try{
      ctx=new Audio();master=gain(ctx.destination,1)
      for(const key of Object.keys(defaults))buses[key]=gain(master,volume(key))
      // Short room reflections after the bus faders, never around the mute controls.
      if(ctx.createDelay)for(const seconds of [.037,.083]){
        const tap=ctx.createDelay(.1),wet=gain(master,0)
        tap.delayTime.value=seconds;tap.connect(wet);echoes.push(wet)
        for(const key of ['footsteps','effects','ambient'])buses[key].connect(tap)
      }
      mixer=createScore(ctx,buses)
      // An offline consumer can start rendering immediately after step(), before MP3 decoding finishes.
      const Offline=globalThis.OfflineAudioContext
      if(Offline&&ctx instanceof Offline){
        const render=ctx,player=mixer
        render.suspend(0).then(async()=>{
          await player.ready?.();await Offline.prototype.resume.call(render)
        }).catch(()=>{})
      }
      // Named dialogue and order shots can pause the frame loop without calling select().
      if(globalThis.MutationObserver&&globalThis.document?.body){
        const sync=()=>{
          dialogOpen=!!document.querySelector('#orderShot[open],dialog.named-dialog[open],#overlay[open] .speech')
          dialogue()
          if(state.paused)stopTravel()
        }
        observer=new MutationObserver(sync)
        observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']})
        const modal=document.getElementById('modal')
        if(modal)observer.observe(modal,{childList:true})
        sync()
      }
      globalThis.document?.addEventListener('visibilitychange',visibility)
      return true
    }catch{ctx?.close?.().catch(()=>{});ctx=null;return false}
  }
  function dialogue(){
    mixer.dialogue?.(!!(dialogOpen||state.dialogue||state.cutscene||state.activity==='detention'))
  }
  function visibility(){
    if(!enabled||!ctx||ctx.startRendering)return
    if(hidden())ctx.suspend().catch(()=>{})
    else ctx.resume().catch(()=>{})
  }
  function toggle(on){
    if(disposed||on&&!ctx&&!start())return false
    enabled=!!on
    if(!ctx)return false
    master.gain.setTargetAtTime(enabled?1:0,ctx.currentTime,.012)
    if(enabled){visibility();refresh()}
    else {clearTimeout(skidTimer);mixer.silence();lastMix=-Infinity;thunder=-1}
    return enabled
  }
  function music(){
    if(selected===undefined&&lastMix===-Infinity)return
    const index=selected===undefined?trackFor(state):selected
    dialogue()
    return mixer.select(volume('music')?index:null,state)
  }
  function select(index){
    selected=index
    if(!enabled)return
    if(state.paused||state.aerial)stopTravel()
    return music()
  }
  function layer(key,id,settings){
    if(!mixer.layer)return
    return mixer.layer(key,id,settings)
  }
  function cue(id,edit={}){
    if(!enabled||hidden()||!volume(edit.bus??'effects'))return
    return mixer.cue(state.specialRound&&edit.signal?'round:'+id:id,edit)
  }
  function sound(name,point,options={}){
    if(!enabled||hidden())return
    if(point&&!Number.isFinite(point.x)&&!point.position){options=point;point=options.at??options.point}
    const id=name==='door'?(state.inside?'doorClose':'doorOpen'):aliases[name]??name
    const edit={...options}
    if(point){
      const mix=spatial(state,point,edit.range??ranges[id]??32,edit.volume)
      edit.volume=mix.volume;edit.pan??=mix.pan
    }
    if(edit.bus&&!volume(edit.bus))edit.volume=0
    return mixer.sound?mixer.sound(id,edit):mixer.cue(id,edit)
  }
  // Translate the old feedback parameters to a recorded cue, not a new tone.
  function chime(hz=600,len=.16,vol=.09,end=hz){
    if(!enabled||!volume('effects')||vol<=0||len<=0)return
    const id=hz<350||end<hz*.65?'error':end>=1300||hz>=1300?'level':hz>=1000?'reward':hz>=800?'notify':'confirm'
    return cue(id,{volume:clamp(vol/.12),length:Math.max(.08,len),bus:'effects'})
  }
  function refresh(){
    if(!enabled)return
    music()
    const now=ctx.currentTime,room=state.inside?.site?.type,p=state.pos,indoor=!!state.inside
    for(const key of Object.keys(buses))buses[key].gain.setTargetAtTime(volume(key),now,.018)
    const reflect=!indoor?0:room==='arena'?.25:room==='library'||room==='dorm'?.055:.14
    echoes.forEach((node,i)=>node.gain.setTargetAtTime(reflect/(i+1),now,.04))
    const amount=rainAmount(state),breeze=state.wind??.23
    const fan=state.inside?.controls?.some(c=>c.active&&(c.id==='fan'||c.id==='ac'))
    layer('wind','wind',{volume:indoor?(fan?.14:.035):.1+breeze*.46,rate:.9+breeze*.23})
    layer('rain',amount>=.7?'downpour':'rain',{volume:Math.sqrt(amount)*(indoor?.19:state.deck?.36:.63)})
    const distance=p&&!indoor?nearestShore(p,bank):Infinity
    const water=distance<42?spatial(state,bank,42,.52):{volume:0}
    if(state.boat&&!indoor)water.volume=Math.max(.34,water.volume)
    layer('shore','lake',water)
    const traffic=!indoor&&!state.quiet&&state.trafficDensity!==0
    const passing=traffic&&closest(p,campusEmitters.get(state)?.motors,28)
    layer('passing','slow',passing?spatial(state,passing,28,.36):{volume:0})
    const people=state.quiet?0:clamp(state.crowdDensity??1),h=state.hour??12
    const peak=h>=11.5&&h<13||h>=17&&h<19
    const hall=!indoor&&h>=6&&h<22&&closest(p,dining,65)
    const crowd=people*(peak?.48:.21)
    layer('dining','canteen',hall?spatial(state,hall,65,crowd):{volume:room==='food'||/小吃街/.test(state.inside?.room)?crowd:0})
    const reading=room==='library'||/自习|阅览/.test(state.inside?.room)
    layer('study','library',{volume:reading?.23*people:0})
    if(state.paused||state.aerial)stopTravel()
  }
  function ambience(t){
    const amount=rainAmount(state),phase=stormPhase(t),outdoor=!state.inside
    if(state.weather===5&&amount&&phase<.6)thunder=t-phase+1.1
    if(thunder>=0&&t>=thunder){
      if(state.weather===5&&amount&&t-thunder<.45)cue('thunder',{bus:'rain',volume:amount*(outdoor?.87:.32)})
      thunder=-1
    }
    if(!outdoor)return
    const p=state.pos,h=state.hour??12,night=h<6||h>=19,entities=campusEmitters.get(state)
    if(amount<.6&&t>=(due.nature??0)){
      due.nature=t+4+Math.random()*6
      const id=night?'insect':state.season===1&&h>=11&&h<17?'cicada':'bird'
      const grove=p&&{x:16*Math.round((p.x-7)/16)+7,z:17*Math.round((p.z-4)/17)+4}
      cue(id,{...spatial(state,grove,28,.35),bus:'ambient'})
    }
    if(!p)return
    if(t>=(due.cat??0)){
      const cat=closest(p,entities?.cats,13);due.cat=t+(cat?12:1.1)
      if(cat)sound('cat',cat)
    }
    if(state.quiet)return
    if(state.trafficDensity!==0&&t>=(due.bike??0)){
      const bike=closest(p,entities?.bikes,16);due.bike=t+(bike?7.5:.7)
      if(bike)sound('bikeBell',bike)
    }
    if(night||state.crowdDensity===0||t<(due.campus??0))return
    due.campus=t+2.7+Math.random()*3
    const hour=Math.floor(h),bell=hour>=8&&hour<18&&h%1<.12&&lastBell!==hour&&closest(p,bells,126)
    if(bell){lastBell=hour;sound('schoolBell',bell)}
    if(amount>=.7)return
    const court=closest(p,courts,87)
    if(court)sound('bounce',court,{bus:'ambient',volume:.46})
    else if(t>=(due.field??0)){
      due.field=t+14;sound('whistle',stadium,{bus:'ambient',range:142,volume:.14})
    }
  }
  function stopTravel(){
    if(!lastMode&&!skidTimer)return
    for(const key of ['idle','slow','fast','scooter','chain','skid'])layer(key,null)
    clearTimeout(skidTimer);skidTimer=null;lastMode=null
  }
  function drive(mode,speed){
    if(mode!==lastMode)stopTravel()
    lastMode=mode
    if(mode==='car'){
      const running=speed>.05||state.hull?.kind==='car'||state.engineOn
      const slow=clamp(speed/3),fast=clamp((speed-7)/7)
      layer('idle','idle',{volume:running?.48*(1-slow):0,rate:.9+.12*slow})
      layer('slow','slow',{volume:.56*slow*(1-fast),rate:.78+clamp(speed/11)*.53})
      layer('fast','fast',{volume:.63*fast,rate:.87+clamp((speed-8)/23)*.54})
    }else if(mode==='scooter'){
      layer('scooter','scooter',{volume:clamp(speed/2)*.48,rate:.82+clamp(speed/10)*.53})
    }else if(mode==='bike'||mode==='board'){
      layer('chain','chain',{volume:clamp(speed/2)*(mode==='bike'?.32:.17),rate:.72+clamp(speed/7)*.78})
    }
  }
  function squeal(amount){
    if(!enabled||hidden()||state.paused||state.aerial)return
    clearTimeout(skidTimer)
    layer('skid','skid',{volume:clamp(amount)*.6,rate:.9+clamp(amount)*.2})
    skidTimer=setTimeout(()=>{layer('skid',null);skidTimer=null},150)
  }
  function step(t,speed=state.speed??0,bike=false){
    if(!enabled||hidden())return
    const mode=state.boat?'boat':state.mode??(bike?'bike':'walk')
    const moving=Math.abs(speed),air=state.air||state.airborne||state.fall
    if(t-lastMix>.15||t<lastMix||lastRoom!==state.inside||lastWeather!==state.weather||mode!==lastMode){
      lastMix=t;lastRoom=state.inside;lastWeather=state.weather;refresh()
    }
    if(state.paused||state.aerial){stopTravel();return}
    ambience(t)
    if(air){stopTravel();return}
    drive(mode,moving)
    if(moving<.24)return
    if(mode==='boat'){
      if(t-lastStep>=.82){lastStep=t;cue('oar',{bus:'motor',volume:.59})}
      return
    }
    if(mode!=='walk'||state.footContact===false)return
    if(state.footContact==null&&t-lastStep<Math.max(.225,.62/(moving**.62)))return
    if(state.footContact)state.footContact=false
    const surface=state.swim?'water':state.inside?.stairTo?'stair':state.inside&&state.surface==='stone'?'tile':state.surface
    const id=steps[surface]??'stepStone'
    cue(id,{bus:'footsteps',rate:.96+Math.random()*.08,volume:clamp(.47+moving*.12)})
    if(!state.inside&&surface!=='water'&&rainAmount(state)>0)cue('stepWater',{bus:'footsteps',volume:.23*rainAmount(state),delay:.035})
    lastStep=t
  }
  function dispose(){
    if(disposed)return
    disposed=true;enabled=false;clearTimeout(skidTimer)
    observer?.disconnect()
    globalThis.document?.removeEventListener('visibilitychange',visibility)
    mixer?.dispose();master?.disconnect();ctx?.close?.().catch(()=>{});ctx=null
  }
  return {toggle,chime,step,event:sound,sound,squeal,refresh,dispose,select,cue,ready:()=>mixer?.ready?.(),get enabled(){return enabled}}
}
