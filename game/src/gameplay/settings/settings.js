export const controlsKey='smu:controls:1'
export const defaultSettings=Object.freeze({mouse:100,touch:100,invertY:false})
export const sensitivityRange=Object.freeze({min:25,max:250,step:5})
export function validSettings(v){
  return !!v&&['mouse','touch'].every(k=>Number.isInteger(v[k])&&v[k]>=25&&v[k]<=250)&&typeof v.invertY==='boolean'
}
export function loadSettings(storage){
  try{
    const v=JSON.parse((storage??localStorage).getItem(controlsKey))
    if(validSettings(v))return {mouse:v.mouse,touch:v.touch,invertY:v.invertY}
  }catch{}
  return {...defaultSettings}
}
export function saveSettings(v,storage){
  if(!validSettings(v))return false
  const raw=JSON.stringify({mouse:v.mouse,touch:v.touch,invertY:v.invertY})
  try{storage??=localStorage;storage.setItem(controlsKey,raw);return storage.getItem(controlsKey)===raw}catch{return false}
}
// Rates are radians per pixel. Relative aiming can supply an already scaled delta.
export function lookDelta(settings,type,dx,dy,rate=type==='touch'?.0072:.0051,vertical=.75){
  const s=settings??defaultSettings,gain=(type==='touch'?s.touch:s.mouse)/100
  return {x:dx*rate*gain,y:dy*rate*vertical*gain*(s.invertY?-1:1)}
}
