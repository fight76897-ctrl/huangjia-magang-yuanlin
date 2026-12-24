// Something said out loud, floating over a head for a moment.
import * as T from 'three'
import './speech.css'

const at=new T.Vector3()

export function speech(parent){
  const box=document.createElement('div')
  box.className='speech-bubble';box.setAttribute('role','status')
  parent.append(box)
  let left=0,x=NaN,y=NaN,half=0,height=62,dirty=true
  const onResize=()=>{dirty=true}
  window.addEventListener('resize',onResize)
  return {
    say(text,seconds=1.8){
      box.textContent=text;left=seconds;x=NaN
      box.classList.remove('show')
      // Restart the pop even when the last line is still up.
      half=box.offsetWidth/2+8;height=box.offsetHeight+62;dirty=false
      box.classList.add('show')
    },
    // Keeps the bubble over the head, inside the window.
    follow(dt,camera,head,lift=.32){
      if(left<=0)return
      if((left-=dt)<=0){box.classList.remove('show');return}
      if(dirty){half=box.offsetWidth/2+8;height=box.offsetHeight+62;dirty=false}
      head.getWorldPosition(at).y+=lift
      camera.updateMatrixWorld();at.project(camera)
      const nx=Math.round(Math.max(half,Math.min(innerWidth-half,(1+at.x)*innerWidth/2)))
      const ny=Math.round(Math.max(height,Math.min(innerHeight*.7,(1-at.y)*innerHeight/2)))
      if(nx!==x||ny!==y){x=nx;y=ny;box.style.left=x+'px';box.style.top=y+'px'}
    },
    dispose(){window.removeEventListener('resize',onResize);box.remove()}
  }
}

// Picks a line, never the same one twice running.
export function lines(){
  const last=new Map()
  return list=>{
    let i=Math.floor(Math.random()*list.length)
    if(list.length>1&&i===last.get(list))i=(i+1)%list.length
    last.set(list,i)
    return list[i]
  }
}
