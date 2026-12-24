import {createElement,Menu,Backpack,Orbit,Settings2,EyeOff,ChevronLeft,X} from 'lucide'
import {transportWheel} from './hud-transport.js'
import './hud.css'

const get=id=>document.getElementById(id)
const prefsKey='smu:hud:1'
const defaults={showSpeed:false,shoulder:false,cameraMotion:true,autoQuality:true,showClock:true,nameTags:true,hudScale:100,hudOpacity:100}

function preferences(state){
  let saved
  try{saved=JSON.parse(localStorage.getItem(prefsKey))}catch{}
  // Every switch was saved together, so an old "off" was rarely a choice.
  if(saved&&!(saved.version>=2))delete saved.autoQuality
  const fields=Object.keys(defaults)
  function apply(){
    get('game').style.setProperty('--hud-scale',state.hudScale/100)
    get('game').style.setProperty('--hud-opacity',state.hudOpacity/100)
    get('time').hidden=!state.showClock
    for(const key of ['hudScale','hudOpacity'])get(key).nextElementSibling.value=state[key]+'%'
  }
  for(const key of fields){
    const input=get(key),value=saved?.[key]??state[key],fallback=defaults[key]
    const checked=input.type==='checkbox'
    input[checked?'checked':'value']=typeof value===typeof fallback?value:fallback
    const read=()=>state[key]=checked?input.checked:input.valueAsNumber
    read()
    input.oninput=()=>{
      read();apply()
      try{localStorage.setItem(prefsKey,JSON.stringify({version:2,...Object.fromEntries(fields.map(k=>[k,state[k]]))}))}catch{}
    }
  }
  apply()
}

// UI integration: call hud({state,api,actions}) once after wiring the existing buttons.
// #bag and #overview are in index.html. #college remains your personal settings entry.
// HUD owns B, #transport and the popup. No update loop required. Return value has
// openTransport() for shortcut fallback, close() to cancel menus before travel.
// Main reads state.wheelOpen for slow motion and supplies state.canSail (boolean).
// api.clear(), api.changeMode(id), api.sail(). UI owns #speed.hidden and #overlay.
// Persisted booleans: showSpeed=false, shoulder=false, cameraMotion=true, autoQuality=true.
// Test helper: import {revealHud} from './hud-helper.mjs'; await revealHud(page,'#directory').
export function hud({state,api,actions}){
  state.wheelOpen=false
  const body=document.body,menu=get('hudMenu'),popup=get('hudPopup'),shortcuts=get('hudShortcuts')
  const icon=glyph=>createElement(glyph,{'aria-hidden':'true'})
  for(const [id,glyph] of Object.entries({hudMenu:Menu,bag:Backpack,overview:Orbit,hudSettings:Settings2,hudHide:EyeOff,hudBack:ChevronLeft})){
    get(id).prepend(icon(glyph))
  }
  for(const id of ['overview','bag']){
    if(!get(id).onclick&&actions[id])get(id).onclick=()=>actions[id]()
    get(id).hidden=!get(id).onclick
  }
  preferences(state)

  let idle,toast,last=0
  function wake(){
    const now=performance.now()
    if(now-last<250&&last)return
    last=now;body.classList.remove('hud-idle');clearTimeout(idle)
    idle=setTimeout(()=>body.classList.add('hud-idle'),4200)
  }
  function notice(text){
    const output=get('hudNotice');output.textContent=text;output.hidden=false
    clearTimeout(toast);toast=setTimeout(()=>output.hidden=true,2600)
  }
  function settings(enabled){
    shortcuts.hidden=get('hudFooter').hidden=enabled
    get('hudPreferences').hidden=!enabled;popup.scrollTop=0
  }
  function closeMenu(){
    if(popup.hidden)return
    popup.hidden=true;menu.setAttribute('aria-expanded','false');menu.replaceChildren(icon(Menu))
    wake()
  }
  const wheel=transportWheel({state,api,actions,closeMenu,notice})
  function close(){wheel.close();closeMenu()}
  function hide(enabled){
    close();body.classList.toggle('hud-hidden',enabled);wake()
  }
  menu.onclick=()=>{
    if(!popup.hidden)return closeMenu()
    api.clear();settings(false);popup.hidden=false
    menu.setAttribute('aria-expanded','true');menu.replaceChildren(icon(X))
  }
  get('hudSettings').onclick=()=>settings(true)
  get('hudBack').onclick=()=>settings(false)
  get('hudHide').onclick=()=>hide(true)
  shortcuts.addEventListener('click',e=>{if(e.target.closest('button'))closeMenu()})

  // Move the actual button so the UI's click handler and run status survive a device change.
  const coarse=matchMedia('(pointer:coarse)')
  function touchControls(touch){
    if(body.classList.contains('hud-touch')===touch&&get('run').parentElement===(touch?get('actions'):shortcuts))return
    body.classList.toggle('hud-touch',touch)
    if(touch)get('actions').prepend(get('run'))
    else shortcuts.append(get('run'))
  }
  const touchDevice=()=>coarse.matches||navigator.maxTouchPoints>1
  touchControls(touchDevice())
  coarse.addEventListener('change',()=>touchControls(touchDevice()))
  window.addEventListener('pointerdown',e=>{
    wake()
    if(e.pointerType==='touch')touchControls(true)
    if(body.classList.contains('hud-hidden')&&e.target===get('scene')){
      hide(false);e.preventDefault();e.stopPropagation();return
    }
    if(!popup.contains(e.target)&&!menu.contains(e.target))closeMenu()
  },true)
  window.addEventListener('keydown',e=>{
    wake()
    if(e.isComposing||e.altKey||e.ctrlKey||e.metaKey||state.paused||state.activity||state.seat||state.aerial||
      document.querySelector('dialog[open]')||body.matches('.playing,.photographing'))return
    if(e.code==='F2'){
      e.preventDefault();e.stopPropagation();if(!e.repeat)hide(!body.classList.contains('hud-hidden'));return
    }
    if(e.code==='Escape'&&!popup.hidden){
      e.preventDefault();e.stopPropagation()
      if(shortcuts.hidden)settings(false)
      else{closeMenu();menu.focus()}
      return
    }
    if(e.target.closest('input,textarea,select,[contenteditable]'))return
    if(['KeyW','KeyA','KeyS','KeyD'].includes(e.code))touchControls(false)
    if(!popup.hidden&&!['Enter','Space','Tab','ShiftLeft','ShiftRight'].includes(e.code))closeMenu()
  },true)
  window.addEventListener('pointermove',wake,{passive:true})
  window.addEventListener('blur',closeMenu)
  window.addEventListener('hashchange',()=>hide(false))
  document.addEventListener('focusin',e=>{
    if(!popup.contains(e.target)&&!menu.contains(e.target))closeMenu()
  })
  const modalObserver=new MutationObserver(()=>{
    if(get('overlay').open||body.matches('.playing,.photographing,.studying,.aerial'))close()
  })
  modalObserver.observe(get('overlay'),{attributes:true,attributeFilter:['open']})
  modalObserver.observe(body,{attributes:true,attributeFilter:['class']})
  // Sample brightness without a second render loop.
  const night=()=>body.classList.toggle('hud-night',state.night>.5)
  setInterval(night,1500);night();wake();body.classList.add('hud-ready')
  return {openTransport:wheel.open,close}
}
