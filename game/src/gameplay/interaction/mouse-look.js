// One stream of relative mouse movement. Touch controls keep their own
// pointer IDs. An unlocked canvas still works in embedded/offline browsers.
export function mouseLook(canvas,turn,{enabled=()=>true,release=()=>{}}={}){
  const events=new AbortController(),options={signal:events.signal}
  const locked=()=>document.pointerLockElement===canvas
  let wanted=false,active=false,fresh=true,disposed=false
  const enter=()=>{fresh=true}
  function move(e){
    if(e.sourceCapabilities?.firesTouchEvents||document.hidden||!enabled())return
    if(!locked()&&(document.pointerLockElement||e.target!==canvas)){fresh=true;return}
    const x=e.movementX,y=e.movementY
    if(!Number.isFinite(x)||!Number.isFinite(y)||(!x&&!y))return
    // Crossing a monitor or restoring focus may report a single cursor warp.
    const warp=fresh&&Math.max(Math.abs(x),Math.abs(y))>140
    fresh=false
    if(!warp)turn(x,y)
  }
  function lock(){
    if(disposed||locked()||document.pointerLockElement||!enabled()||!canvas.requestPointerLock)return
    wanted=true
    try{
      canvas.requestPointerLock()?.then?.(()=>{
        if((disposed||!wanted)&&locked())document.exitPointerLock?.()
      }).catch(()=>{})
    }catch{/* A platform without pointer lock keeps hover aiming. */}
  }
  function changed(){
    fresh=true
    if(locked()){
      if(!wanted||!enabled()){document.exitPointerLock?.();return}
      active=true
    }else if(active){active=wanted=false;release()}
  }
  function unlock(){
    fresh=true;wanted=active=false
    if(locked())document.exitPointerLock?.()
    release()
  }
  canvas.classList.add('mouse-aim')
  canvas.addEventListener('mouseenter',enter,options)
  document.addEventListener('mousemove',move,options)
  document.addEventListener('pointerlockchange',changed,options)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)unlock()},options)
  window.addEventListener('blur',unlock,options)
  function dispose(){
    if(disposed)return
    disposed=true;events.abort();unlock();canvas.classList.remove('mouse-aim')
  }
  return {lock,unlock,dispose,get locked(){return locked()}}
}
