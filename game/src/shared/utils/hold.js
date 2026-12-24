// A control that is held down: it starts as the finger or key goes down and ends
// as it comes up. The game host already passes Space and E on to press(), so
// only the other keys are pressed from here; every key is let go from here.
const usual={keys:['Space','KeyE','KeyJ','Enter','NumpadEnter'],own:['KeyJ','Enter','NumpadEnter']}

export function holdable(button,press,release,{keys,own}=usual){
  const held=on=>button.classList.toggle('held',on),up=()=>{held(false);release()}
  button.classList.add('holdable')
  button.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary)return
    e.preventDefault()
    // A finger that slides off the button still lets go on it.
    try{button.setPointerCapture(e.pointerId)}catch{}
    held(true);press()
  }
  button.onpointerup=button.onpointercancel=button.onlostpointercapture=up
  // Assistive technology clicks without a pointer: one short touch.
  button.onclick=e=>{if(e.detail===0){press();release()}}
  const keydown=e=>{
    if(!keys.includes(e.code)||e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return
    held(true)
    if(!own.includes(e.code))return
    e.preventDefault()
    if(!e.repeat)press()
  }
  const keyup=e=>{if(keys.includes(e.code)){e.preventDefault();up()}}
  window.addEventListener('keydown',keydown)
  window.addEventListener('keyup',keyup)
  window.addEventListener('blur',up)
  return ()=>{
    window.removeEventListener('keydown',keydown)
    window.removeEventListener('keyup',keyup)
    window.removeEventListener('blur',up)
    button.classList.remove('holdable','held')
    button.onpointerdown=button.onpointerup=button.onpointercancel=button.onlostpointercapture=button.onclick=null
  }
}
