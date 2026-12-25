import {createElement,Crosshair,Rocket,ChevronsRight,Orbit,RadioTower,Split,LockKeyhole} from 'lucide'

const icons=[Crosshair,Rocket,ChevronsRight,Orbit,RadioTower,Split]

// The shared effects volume, mute state and round lifetime apply to all layers.
export function soundForRound(audio,state){
  let controller=new AbortController(),lastImpact=-Infinity,lastFracture=-Infinity
  const variants=[.5,.38,1.36,.94,.62,.79]
  function sound(kind,value,point){
    if(!audio.enabled)return
    const listener=state.flightPosition??state.pos
    const x=point?point.x-listener.x:0,z=point?point.z-listener.z:0
    const offset=Math.hypot(x,z,point?point.y-listener.y:0),yaw=state.yaw??0
    const attenuation=1/(1+(offset/53)**1.4),pan=.78*(x*Math.cos(yaw)+z*Math.sin(yaw))/Math.max(3,offset)
    const now=performance.now()
    const play=(id,from,length,rate,volume,delay=0,duck=false)=>audio.cue(id,{offset:from,length,rate,pan,
      volume:volume*attenuation,delay:delay+Math.min(.22,offset/390),duck:duck&&offset<72,signal:controller.signal})
    if(kind==='fire'){
      play('seat',.01,value===2?.19:.38,variants[value]??.6,value===2?.49:.72,0,value===0||value===1)
      if(value===0)play('chairs',.13,.27,.48,.52,.06)
      else if(value===1||value===4)play('page',0,.4,value===4?.83:.56,.55,.034)
      else play('chairs',.158,.12,value===3?.75:1.35,.31,.045)
    }else if(kind==='collapse'){
      play('chairs',.13,1.38,.51,.74,0,true)
      play('seat',0,.61,.32,.5,.12)
    }else if(kind==='fracture'){
      if(now-lastFracture<85)return
      lastFracture=now;play('page',.01,.45,.47+value*.09,.49)
      play('chairs',.18+value*.28,.25,.65,.4,.035)
    }else if(kind==='settle'){
      play('seat',.01,.66,.34,.84,0,true);play('page',.13,.48,.51,.46,.12)
    }
    else{
      if(now-lastImpact<90)return
      lastImpact=now
      if(kind==='water')play('page',0,.45,.69,.58)
      else if(kind==='wood')play('chairs',.145,.42,.92,.78)
      else{
        play('seat',0,.41,value>1?.32:.46,.82,0,value>1)
        play('chairs',.16,.22,value>1?.51:.76,.44,.033)
        if(value>1)play('page',.06,.4,.59,.36,.09)
      }
    }
  }
  sound.stop=()=>{controller.abort();controller=new AbortController();lastImpact=lastFracture=-Infinity}
  return sound
}

export function mountArsenal(session,sound){
  const panel=document.querySelector('#demolitionHud'),bar=document.createElement('div')
  bar.className='dm-arsenal';bar.setAttribute('role','group');bar.setAttribute('aria-label','切换武器')
  const buttons=session.stage.rounds.map(({name,color},i)=>{
    const button=document.createElement('button')
    button.type='button';button.title=i?`${i} · ${name}`:name;button.setAttribute('aria-label',name)
    button.style.setProperty('--ammo','#'+color.toString(16).padStart(6,'0'))
    button.append(createElement(icons[i],{'aria-hidden':'true'}),createElement(LockKeyhole,{'aria-hidden':'true'}))
    button.onclick=()=>{
      button.blur()
      if(session.stage.phase==='play')panel.dispatchEvent(new CustomEvent('dm-select',{detail:i}))
    }
    bar.append(button);return button
  })
  panel.querySelector('.dm-end').before(bar)
  const sync=()=>buttons.forEach((button,i)=>{
    const foot=panel.dataset.mode==='foot',flying=panel.dataset.mode==='jet'
    const item=flying?session.stage.airWeapons[i]:session.stage.rounds[i]
    button.hidden=flying?!item:foot?i===0:i!==0
    button.disabled=foot&&i!==2&&panel.dataset.unlocked!=='true'
    if(item){
      button.setAttribute('aria-label',item.name)
      button.title=(i?`${i} · `:'')+item.name+(button.disabled?' · 未解锁':'')
      button.style.setProperty('--ammo','#'+item.color.toString(16).padStart(6,'0'))
      button.firstChild.replaceWith(createElement(icons[flying?3-i:i],{'aria-hidden':'true'}))
    }
    button.setAttribute('aria-pressed',String(String(i)===panel.dataset.weapon))
  })
  const observer=new MutationObserver(sync)
  observer.observe(panel,{attributes:true,attributeFilter:['data-weapon','data-mode','data-unlocked']});sync()
  panel.querySelector('nav button').addEventListener('click',sound.stop)
  panel.querySelector('.dm-end button').addEventListener('click',sound.stop)
  const dispose=session.dispose
  session.dispose=()=>{observer.disconnect();sound.stop();dispose()}
  return session
}
