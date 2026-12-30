import {createElement,SkipBack,SkipForward,Power,Radio} from 'lucide'
import {stations,tuning,announcement} from './radio-program.js'
import './radio.css'

const keys={BracketLeft:-1,BracketRight:1,Backslash:0}
export function createRadio(state){
  const tuner=tuning(state.memory),root=document.createElement('aside'),title=document.createElement('strong'),line=document.createElement('span')
  root.id='campusRadio';root.hidden=true;root.setAttribute('aria-label','车载电台')
  const head=document.createElement('div');head.append(createElement(Radio),title)
  function button(label,icon,direction){
    const b=document.createElement('button');b.title=label;b.setAttribute('aria-label',label);b.type='button'
    b.append(createElement(icon));b.onclick=()=>{change(direction);b.blur()};head.append(b);return b
  }
  button('上一台',SkipBack,-1);button('下一台',SkipForward,1)
  const power=button('电台开关',Power,0)
  root.append(head,line);document.getElementById('game').append(root)
  let next=0,hide=0,sequence=0,last=false
  function paint(){
    const [,style,name]=stations[tuner.index],on=tuner.id!=='off'
    title.textContent=on?`${name} · ${style}`:'电台已关闭';power.setAttribute('aria-pressed',String(on))
    state.radioStation=tuner.id;line.hidden=true;next=0
  }
  function driving(){return state.mode==='car'&&!state.tank&&!state.ride&&!state.racing&&!state.inside&&!state.activity&&!state.specialRound}
  function change(direction){if(driving()){tuner.change(direction);paint()}}
  function tick(t){
    const on=driving()
    if(last!==on){root.hidden=!on;last=on;if(on)paint()}
    if(!on||tuner.id==='off')return
    if(t>=next){line.textContent=announcement(state,tuner.index,sequence++);line.hidden=false;next=t+26;hide=t+6.5}
    else if(t>=hide&&!line.hidden)line.hidden=true
  }
  paint()
  return {tick,key(code){if(!Object.hasOwn(keys,code)||!driving())return false;change(keys[code]);return true}}
}
