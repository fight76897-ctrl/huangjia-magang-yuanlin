import './environment.css'
import {createElement,Sun,Cloud,CloudDrizzle,CloudFog,CloudRain,CloudLightning,SlidersHorizontal,Volume2,CloudSun,CloudRainWind,Rainbow} from 'lucide'
import {weatherPresets,rainAmount} from '../lighting/sky.js'
export {soundscape} from '../audio/soundscape.js'
import {volumeDefaults as defaults} from '../audio/soundscape.js'

const weatherIcons=[Sun,Cloud,CloudDrizzle,CloudFog,CloudRainWind,CloudLightning,CloudSun,CloudRain,Rainbow]
const seasons=['春季','夏季','秋季','冬季']
const moments=[['日出',6.25],['正午',12],['黄昏',17.75],['蓝调时刻',18.65],['深夜',23.5]]
const rates=[0,1,5,15],qualities=['低','中','高','极高']
const channels={ambient:'环境音',footsteps:'脚步声',motor:'交通工具',rain:'雨声与雷声',music:'背景音乐',radio:'车载电台',effects:'交互音效'}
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
