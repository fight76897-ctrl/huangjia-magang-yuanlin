import './environment.css'
import {createElement,Sun,Cloud,CloudDrizzle,CloudFog,CloudRain,CloudLightning,SlidersHorizontal,Volume2,CloudSun,CloudRainWind,Rainbow} from 'lucide'
import {weatherPresets,rainAmount,stormPhase,nearestShore,campusEmitters} from '../lighting/sky.js'
import {entrance,stadium} from '../../world/map/layout.js'

const weatherIcons=[Sun,Cloud,CloudDrizzle,CloudFog,CloudRainWind,CloudLightning,CloudSun,CloudRain,Rainbow]
const seasons=['春季','夏季','秋季','冬季']
const moments=[['日出',6.25],['正午',12],['黄昏',17.75],['蓝调时刻',18.65],['深夜',23.5]]
const rates=[0,1,5,15],qualities=['低','中','高','极高']
const channels={ambient:'环境音',footsteps:'脚步声',motor:'交通工具',rain:'雨声与雷声',music:'背景音乐',effects:'交互音效'}
const defaults={ambient:.58,footsteps:.72,motor:.54,rain:.62,music:.24,effects:.7}
const prefsKey='smu:environment:1'
const densityLevels=[0,.15,.48,1,1.35,1.8]
const unit=(value,fallback)=>Number.isFinite(value)?Math.min(1,Math.max(0,value)):fallback
const validQuality=q=>Number.isInteger(q)&&q>=0&&q<qualities.length

export function initEnvironment(state,small=false){
  let prefs
  try{prefs=JSON.parse(localStorage.getItem(prefsKey))}catch{}
  if(!validQuality(state.quality))state.quality=validQuality(prefs?.quality)?prefs.quality:small?1:2
  // What the player asked for. Automatic adjustment moves below it, never above.
  state.chosenQuality=state.quality
  if(!Number.isInteger(state.season)||!seasons[state.season])state.season=1
  if(!Number.isFinite(state.hour)||state.hour<0||state.hour>=24)state.hour=10.5
  if(!rates.includes(state.timeScale))state.timeScale=1
  state.syncClock=state.syncClock===true
  if(state.syncClock)advanceTime(state,0)
  if(!Number.isInteger(state.weather)||!weatherPresets[state.weather])state.weather=0
  for(const key of ['wind','rain','fog'])state[key]=unit(state[key],weatherPresets[state.weather][key])
  const crowd=state.crowdDensity??prefs?.crowdDensity
  state.crowdDensity=Number.isFinite(crowd)?Math.max(0,Math.min(1.8,crowd)):1
  state.trafficDensity=unit(state.trafficDensity,1)
  state.quiet=state.quiet===true
  const volumes={}
  for(const key of Object.keys(channels))volumes[key]=unit(state.volumes?.[key],unit(prefs?.volumes?.[key],defaults[key]))
  state.volumes=volumes
  return state
}
function save({quality,chosenQuality,volumes,crowdDensity}){
  try{localStorage.setItem(prefsKey,JSON.stringify({quality:chosenQuality??quality,volumes,crowdDensity}))}catch{}
}
export function advanceTime(state,dt){
  // Guests receive the room clock in onWorld, never the local timezone or speed.
  if(state.isClockGuest?.())return state.hour
  if(state.syncClock){
    const now=new Date()
    state.hour=now.getHours()+now.getMinutes()/60+(now.getSeconds()+now.getMilliseconds()/1000)/3600
  }else if(!state.paused&&dt>0&&Number.isFinite(dt))state.hour=(state.hour+dt*(state.timeScale??1)/60)%24
  return state.hour
}
export function setWeather(state,index){
  if(!Number.isInteger(index)||!weatherPresets[index])return
  const {wind,rain,fog}=weatherPresets[index]
  Object.assign(state,{weather:index,wind,rain,fog})
}
export const isRaining=state=>rainAmount(state)>0

const clockText=m=>[Math.floor(m/60),m%60].map(n=>String(n).padStart(2,'0')).join(':')
export function environmentPanel({state,panel,cmd,close,audio,onChange}){
  const tabs=['时间与天气','校园与画质','声音']
  const buttons=(id,labels)=>`<div class="envChoices" id="${id}Choices">${labels.map((text,i)=>cmd(id+i,null,text)).join('')}</div>`
  const slider=(id,text,max=100)=>`<label class="envRange" for="env-${id}"><span>${text}</span><input type="range" id="env-${id}" min="0" max="${max}" step="1"><output for="env-${id}"></output></label>`
  const toggle=(id,text)=>`<label class="envSwitch">${text}<input type="checkbox" id="env-${id}" role="switch"></label>`
  panel('weather','CloudSun','自由探索设置',`<div id="environment">
    ${buttons('envTab',tabs)}
    <section>
      <div class="envCalendar">${toggle('syncClock','同步设备本地时间')}
        <label>季节<select id="env-season">${seasons.map((text,i)=>`<option value="${i}">${text}</option>`).join('')}</select></label>
      </div>
      ${slider('hour','时间',1439)}
      ${buttons('envMoment',moments.map(m=>m[0]))}
      ${buttons('envRate',['暂停','正常','5 倍','15 倍'])}
      <h3>天气</h3>${buttons('sky',weatherPresets.map(w=>w.label))}
      ${slider('wind','风速')}${slider('rain','雨量')}${slider('fog','雾气浓度')}
    </section>
    <section hidden>
      ${toggle('quiet','安静校园（无人无车）')}
      <label class="actorStyle">人流密度<select id="env-crowdDensity">${['无人校园','极少','较少','自然','热闹','高峰'].map((name,i)=>`<option value="${densityLevels[i]}">${name}</option>`).join('')}</select></label>
      ${slider('trafficDensity','车流密度')}
      <h3>画质</h3>${buttons('envQuality',qualities)}
    </section>
    <section hidden>
      ${toggle('sound','开启声音')}
      ${Object.entries(channels).map(([key,label])=>slider('volume-'+key,label)).join('')}
    </section>
    <div class="foot">${cmd('envDone','Check','完成',true)}</div>
  </div>`)
  const root=document.querySelector('#environment'),get=id=>root.querySelector('#'+id)
  const sections=root.querySelectorAll('section')
  function choices(id,select,icons){
    const items=get(id+'Choices').querySelectorAll('button')
    items.forEach((b,i)=>{
      if(icons)b.prepend(createElement(icons[i],{'aria-hidden':'true'}))
      b.onclick=()=>select(i)
    })
    return index=>items.forEach((b,i)=>{
      b.classList.toggle('primary',i===index);b.setAttribute('aria-pressed',i===index)
    })
  }
  const tab=choices('envTab',i=>{
    tab(i);sections.forEach((section,n)=>section.hidden=n!==i)
  },[CloudSun,SlidersHorizontal,Volume2])
  tab(0)
  function changed(key){
    if(key==='hour'||key==='timeScale')state.syncClock=false
    if(key==='quality'||key==='volumes'||key==='crowdDensity')save(state)
    if(key==='weather'||key==='rain'){
      const button=document.querySelector('#weather')
      if(button){
        button.replaceChildren(createElement(state.weather?weatherIcons[state.weather]:CloudSun,{'aria-hidden':'true'}))
        button.title='自由探索设置 · '+weatherPresets[state.weather].label
        button.setAttribute('aria-label',button.title)
      }
    }
    if(['hour','syncClock','weather','wind','rain','quiet','crowdDensity','trafficDensity','volumes'].includes(key))audio.refresh()
    refresh();onChange?.(state,key)
  }
  function changeClock(key,value){
    if(state.blockGuestClock?.())return refresh()
    state[key]=value;changed(key)
  }
  const moment=choices('envMoment',i=>changeClock('hour',moments[i][1]))
  const rate=choices('envRate',i=>changeClock('timeScale',rates[i]))
  const quality=choices('envQuality',i=>{state.quality=state.chosenQuality=i;changed('quality')})
  const weather=choices('sky',i=>{setWeather(state,i);changed('weather');close()},weatherIcons)
  const quiet=get('env-quiet'),sound=get('env-sound'),sync=get('env-syncClock')
  const season=get('env-season')
  const density=get('env-crowdDensity')
  density.onchange=()=>{state.crowdDensity=Number(density.value);changed('crowdDensity')}
  season.value=state.season
  season.onchange=()=>{state.season=Number(season.value);changed('season')}
  sync.onchange=()=>changeClock('syncClock',sync.checked)
  quiet.onchange=()=>{state.quiet=quiet.checked;changed('quiet')}
  sound.onchange=()=>{audio.toggle(sound.checked);changed('sound')}
  const inputs=root.querySelectorAll('input[type=range]')
  for(const input of inputs){
    const id=input.id.slice(4)
    input.oninput=()=>{
      const v=input.valueAsNumber
      if(id==='hour')return changeClock('hour',v/60)
      if(id.startsWith('volume-')){
        state.volumes[id.slice(7)]=v/100;changed('volumes');return
      }
      if(id==='rain'){
        if(!v)state.weather=1
        else if(state.weather!==5)state.weather=v>69?4:v>40?7:2
      }
      state[id]=v/100;changed(id)
    }
  }
  // The game loop pauses while the dialog is open. Update its clock at minute boundaries.
  let clockTimer
  root.closest('dialog')?.addEventListener('close',()=>clearTimeout(clockTimer),{once:true})
  function refresh(){
    density.disabled=state.quiet
    density.value=String(densityLevels.reduce((a,b)=>Math.abs(b-state.crowdDensity)<Math.abs(a-state.crowdDensity)?b:a))
    clearTimeout(clockTimer)
    sync.checked=state.syncClock
    if(state.syncClock&&!state.isClockGuest?.()){
      advanceTime(state,0)
      clockTimer=setTimeout(()=>{if(root.isConnected&&state.syncClock)refresh()},60000-Date.now()%60000)
    }
    const minutes=Math.floor(state.hour*60+1e-7)%1440
    moment(state.syncClock?-1:moments.findIndex(([,h])=>Math.round(h*60)===minutes))
    rate(state.syncClock?-1:rates.indexOf(state.timeScale))
    weather(state.weather);quality(state.quality);quiet.checked=state.quiet;sound.checked=audio.enabled
    for(const input of inputs){
      const id=input.id.slice(4),volume=id.startsWith('volume-')
      input.disabled=state.quiet&&(id==='trafficDensity'||id==='crowdDensity')
      const value=input.disabled?0:volume?state.volumes[id.slice(7)]:state[id]
      input.value=id==='hour'?minutes:Math.round(value*100)
      const text=id==='hour'?clockText(minutes):input.value+'%'
      input.nextElementSibling.value=text;input.setAttribute('aria-valuetext',text)
    }
  }
  get('envDone').onclick=close;refresh()
}

// Low impact tone, noise centre, decay and texture level for each contact.
const surfaces={grass:[78,3400,.18,.13],stone:[172,2500,.084,.087],asphalt:[96,1300,.12,.17],wood:[214,740,.17,.076],water:[84,1850,.27,.24]}
const melody=[64,67,71,74,71,67,62,0,60,64,67,71,69,67,64,0,57,60,64,69,71,69,64,0,59,62,67,69,67,62,59,0]
const dining=[entrance(14),entrance(41)],bells=[2,3,5,16,21].map(id=>entrance(id))
const courts=[{x:-320,z:-549},{x:621,z:-180},{x:619,z:-249}]
function closest(pos,points,range){
  let picked=null,best=range*range
  for(const node of points){
    if(node.visible===false)continue
    const point=node.position??node,d=(pos.x-point.x)**2+(pos.z-point.z)**2
    if(d<best){best=d;picked=point}
  }
  return picked
}
function distanceGain(distance,range){
  return Math.max(0,1-distance/range)**2
}
function direction(pos,source,yaw){
  const dx=source.x-pos.x,dz=source.z-pos.z
  return Math.max(-1,Math.min(1,(dx*Math.cos(yaw)+dz*Math.sin(yaw))/Math.max(1,Math.hypot(dx,dz))))
}
export function soundscape(state={},createScore){
  let score,track=null
  let ctx,master,buffer,wind,rain,motor,harmonic,echo,waterBed,passing,skid,enabled=false
  let lastStep=-1,lastMode='',nextNature=0,nextCampus=0,nextNote=0,note=0,thunder=-1
  let nextDrip=0,nextCat=0,nextBike=0,nextRustle=0,shoreDistance=Infinity,lastBell=-1
  const bank={x:0,z:0},grove={x:0,z:0}
  const buses={},keys=Object.keys(channels)
  function gain(out,value=0){
    const g=ctx.createGain();g.gain.value=value;g.connect(out);return g
  }
  function noise(out,hz,loop=false){
    const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter()
    src.buffer=buffer;src.loop=loop;filter.type='bandpass';filter.frequency.value=hz
    src.connect(filter).connect(out)
    return {src,filter}
  }
  function bed(bus,hz,spatial=false){
    const pan=spatial?ctx.createStereoPanner():null
    if(pan)pan.connect(buses[bus])
    const level=gain(pan??buses[bus]),{src,filter}=noise(level,hz,true)
    src.start();return {level:level.gain,frequency:filter.frequency,pan:pan?.pan}
  }
  function engine(type){
    const oscillator=ctx.createOscillator(),level=gain(buses.motor)
    oscillator.type=type;oscillator.connect(level);oscillator.start()
    return {level:level.gain,frequency:oscillator.frequency}
  }
  function start(){
    const Audio=globalThis.AudioContext||globalThis.webkitAudioContext
    if(!Audio)return false
    try{ctx=new Audio()}catch{return false}
    master=gain(ctx.destination)
    for(const key of keys)buses[key]=gain(master)
    score=createScore?.(ctx,buses)
    buffer=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate)
    const samples=buffer.getChannelData(0)
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
    wind=bed('ambient',310);rain=bed('rain',2200)
    waterBed=bed('ambient',580,true);passing=bed('motor',246,true)
    motor=engine('triangle');harmonic=engine('sine')
    // Only reflected sounds pass through this tap. Their own volume still applies.
    const delay=ctx.createDelay(.2);delay.delayTime.value=.068
    echo=gain(master);delay.connect(echo)
    buses.footsteps.connect(delay);buses.effects.connect(delay)
    document.addEventListener('visibilitychange',visibility)
    return true
  }
  function visibility(){
    if(!enabled)return
    if(document.hidden)ctx.suspend().catch(()=>{})
    else ctx.resume().catch(()=>{})
  }
  function refresh(){
    if(!ctx)return
    score?.select(enabled&&state.volumes?.music!==0?track:null)
    const now=ctx.currentTime,room=state.inside?.site?.type,inside=!!state.inside
    const still=room==='library'||room==='dorm',breeze=state.wind??.23
    for(const key of keys)buses[key].gain.setTargetAtTime(unit(state.volumes?.[key],defaults[key]),now,.018)
    const controls=state.inside?.controls??[]
    const fan=controls.some(c=>c.id==='fan'&&c.active),ac=controls.some(c=>c.id==='ac'&&c.active)
    wind.frequency.setTargetAtTime(inside?fan?431:ac?185:125:220+490*breeze,now,.22)
    wind.level.setTargetAtTime(inside?(still?.009:.017)+(ac?.038:0)+(fan?.054:0):.037+breeze*.15,now,.2)
    rain.frequency.setTargetAtTime(inside?780:2300,now,.12)
    rain.level.setTargetAtTime(Math.sqrt(rainAmount(state))*(inside?.072:state.deck?.11:.155),now,.13)
    echo.gain.setTargetAtTime(inside?still?.08:room==='arena'?.36:.2:0,now,.035)
    const p=state.pos,yaw=state.yaw??0
    shoreDistance=p&&!inside?nearestShore(p,bank):Infinity
    const waterLevel=state.boat&&!inside?.069:.076*distanceGain(shoreDistance,37)
    waterBed.level.setTargetAtTime(waterLevel*(1+.26*Math.sin(now*1.76)),now,.23)
    waterBed.pan.setTargetAtTime(!inside&&p?direction(p,bank,yaw)*.73:0,now,.14)
    const vehicle=p&&!inside&&!state.quiet&&state.trafficDensity!==0?closest(p,campusEmitters.get(state)?.motors??[],28):null
    const distance=vehicle?Math.hypot(vehicle.x-p.x,vehicle.z-p.z):Infinity
    passing.frequency.setTargetAtTime(220+145*distanceGain(distance,28),now,.1)
    passing.pan.setTargetAtTime(vehicle?direction(p,vehicle,yaw):0,now,.09)
    passing.level.setTargetAtTime(.14*distanceGain(distance,28),now,.09)
  }
  function toggle(on){
    if(on&&!ctx&&!start())return false
    enabled=!!on
    if(ctx){
      master.gain.setTargetAtTime(enabled?1:0,ctx.currentTime,.012)
      if(enabled){visibility();refresh();chime(740)}
      else score?.silence()
    }
    return enabled
  }
  function envelope(src,level,vol,len,delay,attack,offset=0){
    const t=ctx.currentTime+delay
    level.gain.setValueAtTime(0,t);level.gain.linearRampToValueAtTime(vol,t+attack)
    level.gain.exponentialRampToValueAtTime(.00001,t+len)
    src.start(t,offset);src.stop(t+len)
  }
  function spatial(bus,source,range){
    const p=state.pos
    if(!source||!p)return null
    const weight=distanceGain(Math.hypot(source.x-p.x,source.z-p.z),range)
    if(!weight)return null
    const stereo=ctx.createStereoPanner()
    stereo.pan.value=direction(p,source,state.yaw??0);stereo.connect(buses[bus])
    return gain(stereo,weight)
  }
  function tone(bus,hz,len,vol,end=hz,delay=0,attack=.006){
    if(!bus)return
    const src=ctx.createOscillator(),level=gain(buses[bus]??bus),t=ctx.currentTime+delay
    src.frequency.setValueAtTime(hz,t);src.frequency.exponentialRampToValueAtTime(end,t+len)
    src.connect(level);envelope(src,level,vol,len,delay,attack)
  }
  function rustle(bus,hz,len,vol,delay=0,attack=.008,end=hz){
    if(!bus)return
    const level=gain(buses[bus]??bus),{src,filter}=noise(level,hz)
    filter.frequency.setValueAtTime(hz,ctx.currentTime+delay)
    filter.frequency.exponentialRampToValueAtTime(end,ctx.currentTime+delay+len)
    envelope(src,level,vol,len,delay,attack,Math.random()*(buffer.duration-len))
  }
  function chime(hz=600,len=.16,vol=.09,end=hz){
    if(enabled)tone('effects',hz,len,vol,end)
  }
  function event(name,point){
    if(!enabled)return
    if(name==='door'){
      rustle('effects',1800,.063,.12);tone('effects',415,.16,.023,230,.04)
      rustle('effects',210,.12,.15,.21);tone('effects',125,.09,.063,54,.22)
    }else if(name==='whistle'){
      tone('effects',1720,.16,.056,2100);tone('effects',1960,.29,.048,1730,.21)
    }else if(name==='radio'){
      rustle('effects',3400,.24,.09);tone('effects',980,.09,.047,980,.04);tone('effects',740,.12,.044,740,.15)
    }else if(name==='page'){
      rustle('effects',3600,.21,.14,0,.048,950)
      rustle('effects',1400,.17,.13,.095,.018,4600)
    }else if(name==='bikeBell'){
      const bell=spatial('motor',point,25)
      tone(bell,1580,.7,.052);tone(bell,2362,.42,.026);tone(bell,1580,.56,.038,1580,.17)
    }else if(name==='thud'){
      tone('effects',118,.2,.2,52);rustle('effects',420,.13,.17,0,.004,190)
    }else if(name==='crash'){
      tone('effects',86,.34,.24,41);rustle('effects',1900,.3,.15,0,.004,640);rustle('effects',3100,.2,.06,.07,.006,1500)
    }else if(name==='scrape'){
      rustle('effects',2300,.36,.1,0,.02,1500);tone('effects',94,.16,.08,60)
    }else if(name==='horn'){
      for(const hz of [392,494])tone('motor',hz,.34,.07,hz,0,.02)
    }else if(name==='purr'){
      for(let i=0;i<7;i++)tone('effects',76,.27,.034,59,i*.23,.07)
    }else if(name==='rattle'){
      for(let i=0;i<4;i++)tone('effects',1230+i%2*330,.13,.034,1530,i*.35)
    }else if(name==='crunch'){
      for(let i=0;i<5;i++)rustle('effects',1370,.13,.074,i*.36,.018,510)
    }else if(name==='cat'){
      const voice=spatial('ambient',point,17)
      tone(voice,561,.29,.047,864,0,.09);tone(voice,785,.42,.042,372,.144,.062)
      tone(voice,1570,.33,.011,744,.144,.046)
    }
  }
  function campus(t,amount,night){
    const p=state.pos,entities=campusEmitters.get(state)
    if(!p)return
    if(t>=nextDrip&&(amount||state.weather===8)){
      nextDrip=t+.4+Math.random()*1.6
      if(state.inside||state.deck||state.weather===8){
        const drip=spatial('rain',{x:p.x+Math.random()*4-2,z:p.z-1},8)
        tone(drip,840,.126,.047,1360);rustle(drip,2680,.085,.056)
      }
    }
    if(!state.inside){
      if(t>=nextRustle){
        nextRustle=t+1.6+Math.random()*2.2
        grove.x=16*Math.round((p.x-7)/16)+7;grove.z=17*Math.round((p.z-4)/17)+4
        rustle(spatial('ambient',grove,25),2100,2.6,.085*(state.wind??.23),0,.7,1000)
        if(shoreDistance<24||state.boat)rustle(spatial('ambient',bank,36),720,2,.18,0,.34,1420)
      }
      if(entities&&t>=nextCat){
        const cat=closest(p,entities.cats,13)
        nextCat=t+(cat?9+Math.random()*13:1.1)
        if(cat)event('cat',cat)
      }
      if(!state.quiet&&state.trafficDensity!==0&&entities&&t>=nextBike){
        const bike=closest(p,entities.bikes,16)
        nextBike=t+(bike?7.5:.65)
        if(bike)event('bikeBell',bike)
      }
    }
    if(state.quiet||!state.crowdDensity||night||t<nextCampus)return
    nextCampus=t+2.7+Math.random()*3.1
    const people=Math.min(1,state.crowdDensity)
    const diningRoom=state.inside?.site?.type==='food'
    const hall=diningRoom?'ambient':state.inside?null:spatial('ambient',closest(p,dining,65),65)
    if(hall){
      const peak=state.hour>=11.5&&state.hour<13||state.hour>=17&&state.hour<19
      for(let i=0;i<7;i++)rustle(hall,310+Math.random()*410,1.7,(peak?.11:.034)*people,i*.36,.37,550)
    }
    if(state.inside)return
    const court=spatial('ambient',closest(p,courts,87),87)
    if(court&&amount<.7)for(const delay of [0,.53,.94])tone(court,146,.27,.096*people,64,delay)
    const field=spatial('ambient',stadium,142)
    if(field&&amount<.7){
      rustle(field,562,1.9,.19*people,0,.38,850)
      tone(field,1840,.32,.025*people,1950,.7,.06)
    }
    const hour=Math.floor(state.hour)
    if(hour>=8&&hour<18&&state.hour%1<.12&&lastBell!==hour){
      const bell=spatial('ambient',closest(p,bells,126),126)
      if(bell){lastBell=hour;tone(bell,930,1,.034*people);tone(bell,698,1.38,.036*people,698,.4)}
    }
  }
  let nextRoom=0
  function ambience(t){
    const amount=rainAmount(state),night=state.hour<6||state.hour>=19
    campus(t,amount,night)
    if(state.inside?.interactions?.length&&!state.quiet&&t>nextRoom){
      nextRoom=t+4+Math.random()*4
      const room=state.inside.room
      if(room==='二楼小吃街'){
        rustle('ambient',2600,1.2,.065,0,.17,1100);tone('ambient',1850,.18,.015,1530,.11)
      }else if(room==='2F 局解实验室'){
        for(const d of [0,.28])tone('ambient',1360,.12,.014,1120,d)
        rustle('ambient',1100,.44,.028,.5)
      }else if(room==='自习室'){
        rustle('ambient',3400,.32,.045,0,.04,1000);rustle('ambient',2250,.13,.032,.27)
      }else for(const d of [0,.11,.17,.4,.53])rustle('ambient',940,.05,.056,d)
    }
    if(state.weather===5&&amount&&stormPhase(t)<.6)thunder=t-stormPhase(t)+1.1
    if(thunder>=0&&t>=thunder){
      if(state.weather===5&&amount&&t-thunder<.45){
        const v=amount*(state.inside?.34:.83)
        rustle('rain',190,2.4,v,0,.06,64);rustle('rain',90,3,v*.7,.36,.28,45)
      }
      thunder=-1
    }
    if(t>=nextNature&&!state.inside&&amount<.6){
      nextNature=t+3+Math.random()*6
      const nature=state.pos?spatial('ambient',night?bank:grove,night?58:28):'ambient'
      if(night){
        tone(nature,370,.26,.046,228);tone(nature,325,.22,.029,212,.3)
      }else if(state.season===1&&state.hour>=11&&state.hour<17){
        for(let i=0;i<6;i++)rustle(nature,5600,.29,.031,i*.13,.061,4900)
      }else{
        const hz=1300+Math.random()*620
        tone(nature,hz,.18,.029,hz*1.6);tone(nature,hz*1.35,.23,.026,hz*.87,.16)
      }
    }
    if(!score&&t>=nextNote){
      nextNote=t+(night?1.05:.8)
      const midi=melody[note++%melody.length]
      if(midi&&state.volumes?.music!==0){
        const hz=440*2**((midi-69)/12)
        tone('music',hz,2.65,.064,hz,0,.045);tone('music',hz/2,2.9,.036,hz/2,0,.09)
      }
    }
  }
  function drive(mode,speed){
    const now=ctx.currentTime,car=mode==='car',rpm=car?42+speed*6:146+speed*36
    for(const voice of [motor,harmonic]){
      const high=voice===harmonic
      voice.frequency.setTargetAtTime(rpm*(high?car?2:1.5:1),now,.083)
      // Fade automatically when the HUD stops ticking in a modal or activity.
      voice.level.cancelScheduledValues(now)
      voice.level.setTargetAtTime(Math.min(1,speed/3)*(car?.09:.045)*(high?.36:1),now,.046)
      voice.level.setTargetAtTime(0,now+.22,.065)
    }
  }
  // Tyres on the edge of grip, fed every frame of a slide and fading on its own.
  function squeal(amount){
    if(!enabled||!ctx)return
    if(!skid){
      const level=gain(buses.motor),{src,filter}=noise(level,1850,true)
      filter.Q.value=8;src.start();skid={level:level.gain,frequency:filter.frequency}
    }
    const now=ctx.currentTime
    skid.level.cancelScheduledValues(now)
    skid.level.setTargetAtTime(Math.min(1,amount)*.22,now,.04)
    skid.level.setTargetAtTime(0,now+.14,.06)
    skid.frequency.setTargetAtTime(1600+amount*550,now,.1)
  }
  let lastMix=-1,lastInside,lastWeather
  function step(t,speed=state.speed??0,bike=false){
    if(!enabled||document.hidden)return
    if(t-lastMix>.32||lastInside!==state.inside||lastWeather!==state.weather){
      refresh();lastMix=t;lastInside=state.inside;lastWeather=state.weather
    }
    if(state.paused||state.aerial)return
    ambience(t)
    const mode=state.boat?'boat':state.mode??(bike?'bike':'walk')
    speed=Math.abs(speed)
    const powered=mode==='car'||mode==='scooter'
    if(powered||lastMode==='car'||lastMode==='scooter')drive(mode,powered?speed:0)
    lastMode=mode
    if(powered||state.air||state.airborne||state.fall||speed<.24)return
    if(mode!=='walk'){
      if(t-lastStep<(mode==='boat'?.82:Math.max(.19,1.05/speed)))return
      if(mode==='boat')rustle('motor',1600,.64,.19,0,.09,510)
      else rustle('motor',mode==='board'?860:3400,.11,mode==='board'?.12:.037)
    }else{
      if(state.footContact===false||state.footContact==null&&t-lastStep<Math.max(.225,.62/(speed**.62)))return
      if(state.footContact)state.footContact=false
      const [hz,noiseHz,len,v]=surfaces[state.surface]??surfaces.stone
      const force=Math.min(1.35,.58+speed*.18),pitch=.94+Math.random()*.12
      tone('footsteps',hz*pitch,len,.089*force,hz*.46)
      rustle('footsteps',noiseHz*pitch,len*1.4,v*force,.009,.008,noiseHz*.6)
      if(!state.inside&&state.surface!=='water'&&isRaining(state))rustle('footsteps',2900,.19,.096*rainAmount(state),.045)
    }
    lastStep=t
  }
  function dispose(){
    enabled=false
    if(!ctx)return
    document.removeEventListener('visibilitychange',visibility)
    score?.dispose();score=null
    ctx.close().catch(()=>{});ctx=null
  }
  function select(index){
    track=index
    if(enabled)score?.select(state.volumes?.music===0?null:track)
  }
  function cue(id,edit){if(enabled&&!document.hidden&&state.volumes?.effects!==0)score?.cue(id,edit)}
  return {toggle,chime,step,event,squeal,refresh,dispose,select,cue,get enabled(){return enabled}}
}
