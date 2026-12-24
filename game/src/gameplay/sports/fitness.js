import * as T from 'three'
import {createElement,Dumbbell,LogOut,RotateCcw,Play} from 'lucide'
import {holdable} from '../../shared/utils/hold.js'
import {speech,lines} from '../../shared/utils/speech.js'
import {seeded} from '../../shared/utils/random.js'
import {curlCheers} from './cheers.js'
import './fitness.css'

// Hold to curl, let go in the green. Every rep calls a side and moves the green;
// later sets add red calls that mean the other side. A set forgives three slips.
const sets=3,reps=5,lives=4,lowerTime=.5
// Each set: seconds to the top, half width of the green and of its core, red calls.
const rounds=[{rise:1.1,half:.11,core:.04,red:0},{rise:.95,half:.09,core:.035,red:1},{rise:.85,half:.075,core:.03,red:2}]
// Sides as they appear on screen.
const sides={left:'← 左边',right:'右边 →',both:'↑ 两边'},other={left:'right',right:'left',both:'both'}
const keys={
  left:{keys:['KeyA','ArrowLeft'],own:['KeyA','ArrowLeft']},
  right:{keys:['KeyD','ArrowRight'],own:['KeyD','ArrowRight']},
  both:{keys:['Space','KeyE','KeyJ','Enter','NumpadEnter','KeyW','ArrowUp'],own:['KeyJ','Enter','NumpadEnter','KeyW','ArrowUp']}
}
const {smoothstep,clamp}=T.MathUtils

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
    // Bend of the arm on the left and on the right of the screen.
    pose(t,left,right){
      hero.animate(t,0,0,false,0)
      for(const {hand,elbow,sleeve,palm,grip,side} of arms){
        const bend=side<0?right:left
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

export function fitnessSession({state,hero,camera,finish,chime,versus}){
  const game=document.createElement('section')
  game.id='fitnessGame'
  game.innerHTML=`<h2>哑铃弯举</h2><button type="button" class="fit-exit">退出</button>
    <div class="fit-panel">
      <div class="fit-stats"><b></b><span></span><strong></strong></div>
      <div class="fit-cue"><b class="fit-call" role="status"></b><span class="fit-lives" aria-label="剩余机会"></span></div>
      <div class="fit-meter"><i></i></div>
      <div class="fit-feedback" role="status"></div>
      <div class="fit-keys">
        <button type="button" class="fit-side fit-left">← 左<kbd>A</kbd></button>
        <button type="button" class="fit-action"></button>
        <button type="button" class="fit-side fit-right">右 →<kbd>D</kbd></button>
      </div>
    </div>`
  const find=selector=>game.querySelector(selector)
  const exit=find('.fit-exit'),action=find('.fit-action'),feedback=find('.fit-feedback')
  const meter=find('.fit-meter'),pointer=find('i'),panel=find('.fit-panel'),cue=find('.fit-cue'),callText=find('.fit-call')
  const buttons={left:find('.fit-left'),both:action,right:find('.fit-right')}
  exit.prepend(createElement(LogOut));find('h2').prepend(createElement(Dumbbell))
  document.body.append(game)

  const {root}=hero,visible=root.visible,fov=camera.fov
  const dumbbells=weights(hero),talk=speech(game),pick=lines(),head=root.getObjectByName('Head')
  const cheer=list=>talk.say(pick(list))
  root.visible=true;root.position.set(0,.018,3.5);root.rotation.y=Math.PI-.52
  const rand=versus?seeded(versus.seed):Math.random
  let set=1,count=0,score=0,perfect=0,combo=0,hearts=lives,done=0
  let call,red=new Set(),recent=[],again=false,arm='both',fill=0,from=0,elapsed=0,lastTime=0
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
    find('.fit-lives').textContent='♥'.repeat(hearts)+'♡'.repeat(lives-hearts)
  }
  // The next call: a side never three times running, a new place for the green.
  function deal(){
    const reversed=red.has(count),pool=reversed?['left','right']:['left','right','both']
    let hand
    do hand=pool[Math.floor(rand()*pool.length)]
    while(recent.length>1&&recent[0]===hand&&recent[1]===hand)
    recent=[hand,recent[0]]
    const {half,core}=rounds[set-1],at=.6+rand()*.25
    call={hand,reversed,need:reversed?other[hand]:hand,at,half,core}
    callText.textContent=(reversed?'反着来！':'')+sides[hand]
    callText.classList.toggle('red',reversed)
    for(const [name,value] of [['--lo',at-half],['--a',at-core],['--b',at+core],['--hi',at+half]])
      meter.style.setProperty(name,(value*100).toFixed(1)+'%')
  }
  function label(icon,text,key){
    const kbd=key?document.createElement('kbd'):''
    if(kbd)kbd.textContent=key
    action.replaceChildren(createElement(icon),text,kbd)
  }
  function ready(){
    mode='ready';fill=0;pointer.style.left='0%'
    if(!again)deal()
    again=false
    label(Dumbbell,'两边','空格')
  }
  function startSet(){
    count=0;hearts=lives;recent=[]
    const slots=rounds[set-1].red
    red=new Set();while(red.size<slots)red.add(1+Math.floor(rand()*(reps-1)))
    meter.hidden=cue.hidden=false;buttons.left.hidden=buttons.right.hidden=false
    feedback.textContent=slots?'红色口令要反着做':'按住对应的键，进绿区松手'
    ready();stats()
  }
  function report(over){versus?.report({score,text:`${done} 次`,done:over})}
  function close(text,cheers){
    mode=text?'done':'rest';meter.hidden=cue.hidden=true;buttons.left.hidden=buttons.right.hidden=true
    feedback.textContent=text||`第 ${set} 组完成 · 休息一下`
    cheer(cheers)
    if(mode==='done')label(versus?LogOut:RotateCcw,versus?'返回':'再练一次')
    else label(Play,'下一组')
    chime?.(660,.32,.09,mode==='done'?1320:880)
  }
  function endSet(){
    state.memory?.set('trained')
    if(set<sets)return close('',curlCheers.set)
    report(true);close(`训练完成 · ${done} 次 · 完美 ${perfect} 次`,curlCheers.done)
  }
  function exhaust(){
    report(true);close(`力竭了 · 做了 ${done} 次 · 完美 ${perfect} 次`,curlCheers.tired)
  }
  function press(side='both'){
    if(disposed||state.paused||versus&&!versus.go())return
    if(mode==='rest'||mode==='done'){
      if(side!=='both')return
      if(mode==='done'){
        if(versus)return finish()
        set=1;score=perfect=combo=done=0
      }else set++
      return startSet()
    }
    if(mode!=='ready')return
    arm=side;elapsed=fill=0
    if(side!==call.need){
      mistake(call.reversed?'红色要反着来！':'错边了！',curlCheers.wrong)
      from=.2;mode='miss';return
    }
    mode='lift'
    feedback.textContent='稳住……'
  }
  function mistake(text,list){
    hearts--;combo=0;feedback.textContent=text;cheer(list);chime?.(220,.11,.05,120);stats();report(false)
  }
  // The weight goes back down from wherever it got to.
  function lower(good){
    mode=good?'lower':'miss';from=Math.min(1,fill);elapsed=0
    label(Dumbbell,'两边','空格')
  }
  function release(side){
    if(mode!=='lift'||side&&side!==arm)return
    const {at,half,core}=call
    if(Math.abs(fill-at)>half){
      // A brush of the key is not a curl: the same call again.
      if(fill<=.2){again=true;feedback.textContent='按住别松手';return lower(false)}
      mistake(fill<at?'没举到顶':'甩过头了',fill<at?curlCheers.low:curlCheers.swing)
      return lower(false)
    }
    const bullseye=Math.abs(fill-at)<=core
    count++;done++;combo++
    const gain=(bullseye?100:60)+Math.min(combo-1,5)*10
    score+=gain;if(bullseye)perfect++
    feedback.textContent=`${bullseye?'完美':'不错'} +${gain}${combo>1?` · ${combo} 连击`:''}`
    // Every other good rep is worth a word; a perfect one always is.
    if(bullseye||count%2)cheer(bullseye?curlCheers.great:curlCheers.good)
    lower(true);stats();report(false);chime?.(bullseye?880:550,.16,.085)
  }
  function update(t,dt){
    if(disposed||state.paused)return
    lastTime=t;elapsed+=dt
    if(mode==='lift'){
      fill=elapsed/rounds[set-1].rise
      if(fill>=1.2){mistake('手酸了，放下重来',curlCheers.tired);lower(false)}
    }else if((mode==='lower'||mode==='miss')&&elapsed>=lowerTime){
      if(!hearts)exhaust()
      else if(count===reps)endSet()
      else ready()
    }
    const height=mode==='lift'?Math.min(1,fill):mode==='lower'||mode==='miss'?from*(1-smoothstep(elapsed,0,lowerTime)):0
    pointer.style.left=height*100+'%'
    // The arm is fully curled a little before the end; held past the green, it shakes.
    const shake=mode==='lift'&&fill>call.at+call.half?.04*Math.sin(t*60):0
    const bend=smoothstep(clamp(height/.8,0,1),0,1)+shake
    dumbbells.pose(t,arm==='right'?0:bend,arm==='left'?0:bend)
    talk.follow(dt,camera,head)
  }
  function dispose(){
    if(disposed)return
    disposed=true
    window.removeEventListener('resize',frame);for(const stop of holds)stop()
    game.remove();dumbbells.dispose();hero.animate(lastTime,0,0,false,0)
    root.visible=visible;camera.fov=fov;camera.updateProjectionMatrix()
  }
  const holds=Object.entries(buttons).map(([side,button])=>holdable(button,()=>press(side),()=>release(side),keys[side]))
  exit.onclick=()=>finish()
  window.addEventListener('resize',frame)
  startSet();frame();dumbbells.pose(0,0,0)
  // The host passes Space and E to press(); release() with no side lets go of either.
  return {update,press,release,dispose,get call(){return call},get mode(){return mode}}
}
