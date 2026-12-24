import * as T from 'three'
import {createElement,Dumbbell,LogOut,RotateCcw,Play} from 'lucide'
import {holdable} from '../../shared/utils/hold.js'
import {speech,lines} from '../../shared/utils/speech.js'
import {curlCheers} from './cheers.js'
import './fitness.css'

// Hold to curl, let go at the top. Each set the arm comes up a little faster.
const sets=3,reps=5,lowerTime=.5
const riseTime=set=>1.15-.1*set,clean=[.68,.93],bull=[.76,.86]
const {smoothstep}=T.MathUtils

function weights(hero){
  const geometry=new T.CylinderGeometry(1,1,1,12).rotateZ(Math.PI/2)
  const material=new T.MeshLambertMaterial()
  const parts=[[0,.021,.32,0xbac9ce]]
  for(const s of [-1,1])parts.push([s*.123,.096,.09,0x182c34],[s*.123,.098,.021,0xffae48],
    [s*.17,.064,.01,0x385359],[s*.177,.026,.008,0xffae48])
  // Borrow the avatar's closed grip. Normal animation restores its relaxed forearm.
  hero.animate(0,0,0,false,0,false,false,true)
  const arms=['Left','Right'].map((prefix,i)=>{
    const hand=hero.root.getObjectByName(prefix+'Hand'),elbow=hand.parent
    const sleeve=elbow.children.find(o=>o.isMesh),palm=hand.children.find(o=>o.isMesh)
    const weight=new T.InstancedMesh(geometry,material,parts.length)
    weight.name='Dumbbell';weight.castShadow=true
    parts.forEach(([x,r,length,color],j)=>{
      weight.setMatrixAt(j,new T.Matrix4().makeScale(length,r,r).setPosition(x,0,0))
      weight.setColorAt(j,new T.Color(color))
    })
    hand.add(weight)
    return {hand,elbow,sleeve,palm,grip:sleeve.geometry,weight,side:i*2-1}
  })
  return {
    pose(t,bend){
      hero.animate(t,0,0,false,0)
      for(const {hand,elbow,sleeve,palm,grip,side} of arms){
        sleeve.geometry=grip;palm.visible=true
        elbow.parent.rotation.set(-.06+.21*bend,0,side*.19)
        elbow.rotation.x=.29+2.03*bend
        hand.rotation.set(.14,-side*.28*(1-bend),0)
      }
    },
    dispose(){
      for(const {weight} of arms){weight.removeFromParent();weight.dispose()}
      geometry.dispose();material.dispose()
    }
  }
}

export function fitnessSession({state,hero,camera,finish,chime}){
  const game=document.createElement('section')
  game.id='fitnessGame'
  game.innerHTML=`<h2>哑铃弯举</h2><button type="button" class="fit-exit">退出</button>
    <div class="fit-panel">
      <div class="fit-stats"><b></b><span></span><strong></strong></div>
      <div class="fit-meter"><i></i></div>
      <div class="fit-feedback" role="status"></div>
      <button type="button" class="fit-action"></button>
    </div>`
  const find=selector=>game.querySelector(selector)
  const exit=find('.fit-exit'),action=find('.fit-action'),feedback=find('.fit-feedback')
  const meter=find('.fit-meter'),pointer=find('i'),panel=find('.fit-panel')
  exit.prepend(createElement(LogOut));find('h2').prepend(createElement(Dumbbell))
  document.body.append(game)

  const {root}=hero,visible=root.visible,fov=camera.fov
  const dumbbells=weights(hero),talk=speech(game),pick=lines(),head=root.getObjectByName('Head')
  const cheer=list=>talk.say(pick(list))
  root.visible=true;root.position.set(0,.018,3.5);root.rotation.y=Math.PI-.52
  let set=1,count=0,score=0,perfect=0,fill=0,from=0,elapsed=0,lastTime=0
  let mode='ready',disposed=false

  function frame(){
    const rect=panel.getBoundingClientRect(),side=rect.left>innerWidth/2
    const height=side?innerHeight:rect.top
    const span=Math.max(2.16*innerHeight/Math.max(1,height-42),1.38/camera.aspect)
    const x=side?span*camera.aspect*(.5-rect.left/innerWidth/2):0
    camera.position.set(x,innerWidth<600&&!side?1.83:1.37,6.65)
    camera.lookAt(x,.98-span*(1-height/innerHeight)/2,3.5)
    camera.fov=T.MathUtils.radToDeg(2*Math.atan(span/6.3));camera.updateProjectionMatrix()
  }

  function stats(){
    find('b').textContent=`第 ${set} / ${sets} 组`
    find('.fit-stats span').textContent=`${count} / ${reps} 次`
    find('strong').textContent=`${score} 分`
  }
  function startSet(){
    mode='ready';count=fill=from=elapsed=0
    meter.hidden=false;pointer.style.left='0%'
    feedback.textContent='按住举起，到绿区松手'
    action.replaceChildren(createElement(Dumbbell),'按住弯举')
    stats()
  }
  function endSet(){
    state.memory?.set('trained')
    const done=set===sets
    mode=done?'done':'rest';meter.hidden=true
    feedback.textContent=done?`训练完成 · ${sets*reps} 次 · 完美 ${perfect} 次`:`第 ${set} 组完成 · 休息一下`
    cheer(done?curlCheers.done:curlCheers.set)
    action.replaceChildren(createElement(done?RotateCcw:Play),done?'再练一次':'下一组')
    chime?.(660,.32,.09,done?1320:880)
  }
  function press(){
    if(disposed||state.paused)return
    if(mode==='rest'||mode==='done'){
      if(mode==='done'){set=1;score=perfect=0}else set++
      startSet();return
    }
    if(mode!=='ready')return
    mode='lift';elapsed=fill=0
    feedback.textContent='稳住……';action.replaceChildren(createElement(Dumbbell),'松手')
  }
  // The weight goes back down from wherever it got to.
  function lower(good){
    mode=good?'lower':'miss';from=fill;elapsed=0
    action.replaceChildren(createElement(Dumbbell),'按住弯举')
  }
  function release(){
    if(mode!=='lift')return
    if(fill<clean[0]||fill>clean[1]){
      feedback.textContent=fill<clean[0]?'没举到顶':'甩过头了'
      // A brief tap is a slip of the finger rather than a lazy curl.
      if(fill>.25)cheer(fill<clean[0]?curlCheers.low:curlCheers.swing)
      chime?.(220,.11,.05,120);return lower(false)
    }
    const bullseye=fill>=bull[0]&&fill<=bull[1]
    count++;score+=bullseye?100:60
    if(bullseye)perfect++
    feedback.textContent=bullseye?'完美 +100':'不错 +60'
    // Every other good rep is worth a word; a perfect one always is.
    if(bullseye||count%2)cheer(bullseye?curlCheers.great:curlCheers.good)
    lower(true);stats();chime?.(bullseye?880:550,.16,.085)
  }
  function update(t,dt){
    if(disposed||state.paused)return
    lastTime=t;elapsed+=dt
    if(mode==='lift'){
      fill=elapsed/riseTime(set)
      if(fill>=1.2){fill=1;feedback.textContent='手酸了，放下重来';cheer(curlCheers.tired);chime?.(220,.11,.05,120);lower(false)}
    }else if((mode==='lower'||mode==='miss')&&elapsed>=lowerTime){
      fill=0
      if(count===reps)endSet()
      else {mode='ready';feedback.textContent='按住举起，到绿区松手'}
    }
    const height=mode==='lift'?fill:mode==='lower'||mode==='miss'?from*(1-smoothstep(elapsed,0,lowerTime)):0
    pointer.style.left=Math.min(1,height)*100+'%'
    // The arm is fully curled when the pointer reaches the green; past it, it shakes.
    const shake=mode==='lift'&&fill>clean[1]?.04*Math.sin(t*60):0
    dumbbells.pose(t,smoothstep(Math.min(1,height/.8),0,1)+shake)
    talk.follow(dt,camera,head)
  }
  function dispose(){
    if(disposed)return
    disposed=true
    window.removeEventListener('resize',frame);unhold()
    game.remove();dumbbells.dispose();hero.animate(lastTime,0,0,false,0)
    root.visible=visible;camera.fov=fov;camera.updateProjectionMatrix()
  }
  const unhold=holdable(action,press,release)
  exit.onclick=()=>finish()
  window.addEventListener('resize',frame)
  startSet();frame();dumbbells.pose(0,0)
  return {update,press,release,dispose}
}
