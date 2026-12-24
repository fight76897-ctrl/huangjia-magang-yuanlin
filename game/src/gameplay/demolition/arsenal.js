import {createElement,Crosshair,Rocket,ChevronsRight,Orbit,RadioTower,Split} from 'lucide'

const icons=[Crosshair,Rocket,ChevronsRight,Orbit,RadioTower,Split]

// Use only short edits of the existing foley recordings. The shared effects
// volume, mute state, and the lifetime of the current round all apply.
export function soundForRound(audio,state){
  let controller=new AbortController(),lastImpact=-Infinity
  const variants=[.5,.38,1.36,.94,.62,.79]
  function sound(kind,value,point){
    if(!audio.enabled)return
    const offset=point?Math.hypot(point.x-state.pos.x,point.z-state.pos.z):0
    const attenuation=1/(1+offset/58)
    const play=(id,from,length,rate,volume)=>audio.cue(id,{offset:from,length,rate,volume:volume*attenuation,signal:controller.signal})
    if(kind==='fire'){
      play('seat',0,.3,variants[value]??.6,value===2?.55:.84)
      if(value===1||value===4)play('page',0,.4,value===4?.83:.56,.55)
    }else if(kind==='collapse')play('chairs',.13,1.38,.51,.81)
    else if(kind==='fracture')play('page',0,.4,.47+value*.09,.56)
    else if(kind==='settle')play('seat',0,.66,.34,.84)
    else{
      const now=performance.now()
      if(now-lastImpact<90)return
      lastImpact=now
      if(kind==='water')play('page',0,.45,.69,.58)
      else if(kind==='wood')play('chairs',.145,.42,.92,.78)
      else play('seat',0,.5,value>1?.32:.46,.9)
    }
  }
  sound.stop=()=>{controller.abort();controller=new AbortController();lastImpact=-Infinity}
  return sound
}

export function mountArsenal(session,sound){
  const panel=document.querySelector('#demolitionHud'),bar=document.createElement('div')
  bar.className='dm-arsenal';bar.setAttribute('role','group');bar.setAttribute('aria-label','切换武器')
  const buttons=session.stage.rounds.map(({name,color},i)=>{
    const button=document.createElement('button')
    button.type='button';button.title=`${i+1} · ${name}`;button.setAttribute('aria-label',name)
    button.style.setProperty('--ammo','#'+color.toString(16).padStart(6,'0'))
    button.append(createElement(icons[i],{'aria-hidden':'true'}))
    button.onclick=()=>{
      button.blur()
      if(session.stage.phase==='play')panel.dispatchEvent(new CustomEvent('dm-select',{detail:i}))
    }
    bar.append(button);return button
  })
  panel.querySelector('.dm-end').before(bar)
  const sync=()=>buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(String(i)===panel.dataset.weapon)))
  const observer=new MutationObserver(sync)
  observer.observe(panel,{attributes:true,attributeFilter:['data-weapon']});sync()
  panel.querySelector('nav button').addEventListener('click',sound.stop)
  panel.querySelector('.dm-end button').addEventListener('click',sound.stop)
  const dispose=session.dispose
  session.dispose=()=>{observer.disconnect();sound.stop();dispose()}
  return session
}
