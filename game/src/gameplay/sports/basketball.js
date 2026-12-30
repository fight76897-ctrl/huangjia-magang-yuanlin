import * as T from 'three'
import {createElement,X,Trophy,RotateCcw,Check} from 'lucide'
import {basketball,basketballRadius as radius} from '../../shared/utils/basketball.js'
import {solveLeg,soleOffset} from '../../vehicles/bicycle/cycling.js'
import {upper,fore} from '../../actors/avatar/avatar-student.js'
import {holdable} from '../../shared/utils/hold.js'
import {speech,lines} from '../../shared/utils/speech.js'
import {throwCheers} from './cheers.js'
import './basketball.css'

const {clamp,smoothstep,lerp}=T.MathUtils
const targets=[.64,.53,.72,.58,.68],release=.5,floor=.024,gravity=9.81
// The aim swings faster and forgives less with every ball.
const aimTime=i=>1.9-.15*i,aimSlack=i=>.18-.02*i
const recordKey='smu.freeThrows.best5'

export {basketball}

export function shootingPose(hero){
  const {root}=hero,get=name=>root.getObjectByName(name)
  const torso=get('Torso'),head=get('Head'),inverse=new T.Quaternion(),basis=new T.Matrix4()
  const x=new T.Vector3(),y=new T.Vector3(),pole=new T.Vector3(),grip=new T.Vector3(),center=new T.Vector3()
  const sides=['Left','Right'].map(prefix=>({
    arm:get(prefix+'Shoulder'),elbow:get(prefix+'Elbow'),hip:get(prefix+'Hip'),
    knee:get(prefix+'Knee'),foot:get(prefix+'Foot'),angles:{},side:prefix==='Right'?1:-1
  }))
  const acos=n=>Math.acos(clamp(n,-1,1))
  return (t,age,ball)=>{
    hero.animate(t,0,0,false,0)
    const relax=smoothstep(age,1.13,1.66)
    const dip=smoothstep(age,0,.19)*(1-smoothstep(age,.19,.48))
    const raise=smoothstep(age,.16,.46),extend=smoothstep(age,.35,release)
    const follow=smoothstep(age,release,.63),breath=.009*Math.sin(t*2.7)*(1-raise)
    const lift=extend*(1-smoothstep(age,.75,1.21))
    const height=.863-.135*dip+.081*lift+breath,back=.036+.086*dip-.05*lift
    const pitch=-.095-.21*dip+.126*raise*(1-relax),toe=-.24*lift
    torso.position.set(0,height-.01,back);torso.rotation.x=pitch
    head.rotation.set(.27-pitch+.16*smoothstep(age,.5,1.05)*(1-relax),0,0)
    inverse.copy(torso.quaternion).invert()
    center.set(.087+.033*raise,1.155+breath-.165*dip+.56*raise+.321*extend,-.48+.112*raise-.034*extend)
    for(const {arm,elbow,hip,knee,foot,side,angles} of sides){
      hip.position.set(hip.position.x,height,back)
      solveLeg(height-soleOffset*Math.cos(toe)+.198*Math.sin(toe),back+side*.065,toe,angles)
      hip.rotation.x=angles.hip;knee.rotation.x=angles.knee;foot.rotation.x=angles.ankle
      // Keep the guide hand on the side and drive the shooting palm up from below.
      const guide=side<0
      grip.set(side*(.159-(guide?.014:.10)*raise),-.066-(guide?0:.086)*raise,.048).add(center)
      grip.x+=side*.098*follow;grip.y-=(guide?.292:.041)*follow;grip.z-=(guide?.036:.077)*follow
      if(relax)grip.lerp(x.set(.26*side,.85,-.21),relax)
      // Solve in torso space, using an outward elbow pole like the riding pose.
      y.copy(grip).sub(torso.position).applyQuaternion(inverse).sub(arm.position).negate()
      const d=Math.max(.001,y.length());y.divideScalar(d)
      pole.set(side*(guide?.66:.36),-.6*raise,1)
      x.crossVectors(y,pole).normalize();pole.crossVectors(x,y)
      arm.quaternion.setFromRotationMatrix(basis.makeBasis(x,y,pole))
      arm.rotateX(-acos((d*d+upper*upper-fore*fore)/(2*d*upper)))
      elbow.rotation.x=acos((d*d-upper*upper-fore*fore)/(2*upper*fore))
    }
    if(age<=release)root.localToWorld(ball.copy(center))
  }
}

export function flight(scene,ball,chime){
  // sports.js rotates the 28 m court onto X. Use the actual positive-end basket.
  const basket=scene.children.find(o=>o.name==='Athletics_Hoop'&&o.position.x>0)
  const rim=basket.position,{radius:ring,tube}=basket.geometry.parameters
  const net=scene.children.find(o=>o.name==='Athletics_BasketNet'&&o.position.x>0)
  const home=net.position.clone(),scale=net.scale.clone()
  const board=new T.Box3(new T.Vector3(rim.x+.339,2.95,-.9),new T.Vector3(rim.x+.411,4,.9))
  const p=ball.position,velocity=new T.Vector3(),normal=new T.Vector3(),nearest=new T.Vector3()
  let contact,settled,elapsed
  // `side` turns part of a miss to the left or the right of the rim, and
  // `drift` is how far off line the shot was aimed.
  function launch(error,{time=1.12,side=.33,drift=0}={}){
    const miss=error*(.38+3.7*Math.abs(error))
    velocity.copy(rim).sub(p);velocity.x+=miss;velocity.z+=miss*side+drift
    velocity.divideScalar(time);velocity.y+=gravity*time/2
    contact=settled=false;elapsed=0
    chime(175,.09,.05,85)
  }
  function bounce(distance,elasticity){
    normal.subVectors(p,nearest)
    const gap=normal.length()
    if(gap>=distance)return
    normal.normalize();p.addScaledVector(normal,distance-gap)
    const speed=velocity.dot(normal)
    if(speed>=0)return
    velocity.addScaledVector(normal,-(1+elasticity)*speed)
    if(speed<-.45)chime(elasticity>.6?480:155,.13,.055,100)
    contact=true
  }
  function step(dt){
    elapsed+=dt
    const before=p.y
    p.addScaledVector(velocity,dt);p.y-=gravity*dt*dt/2;velocity.y-=gravity*dt
    ball.rotation.z+=dt*11
    if(!settled){
      board.clampPoint(p,nearest);bounce(radius,.56)
      nearest.subVectors(p,rim);nearest.y=0;nearest.setLength(ring).add(rim)
      bounce(radius+tube,.65)
      if(before>rim.y&&p.y<=rim.y&&Math.hypot(p.x-rim.x,p.z-rim.z)<=ring-radius-tube){
        settled=true;velocity.x*=.08;velocity.z*=.08;velocity.y*=.72
        return contact?'擦筐命中':'空心命中'
      }
      if((p.y<rim.y-.5&&velocity.y<0)||elapsed>2.3){settled=true;return '未中'}
    }
    if(p.y<floor+radius&&velocity.y<0){
      p.y=floor+radius;velocity.y*=-.54;velocity.x*=.54;velocity.z*=.54
      chime(128,.13,.08,48)
    }
  }
  function swish(age){
    const stretch=.24*Math.sin(Math.PI*clamp(age/.35,0,1))
    net.scale.y=scale.y*(1+stretch);net.position.y=home.y-.205*stretch
  }
  return {launch,step,swish,velocity,rim,net:()=>elapsed}
}

const icon=name=>createElement(name,{'aria-hidden':'true'})
function controls(){
  const panel=document.createElement('section')
  panel.id='basketballGame';panel.setAttribute('aria-label','南医罚球挑战')
  panel.innerHTML=`<div class="ft-score">
    <div><b>南医 · 罚球挑战</b><span class="ft-best"></span></div>
    <strong>0</strong><div class="ft-shots" aria-label="投篮记录"></div>
    </div>
    <button type="button" class="ft-exit" title="退出挑战" aria-label="退出挑战"></button>
    <div class="ft-bar">
      <div class="ft-info"><div><b role="status"></b><span></span></div>
        <div class="ft-aim" aria-label="方向"><small>左</small><div><i></i><em></em></div><small>右</small></div>
        <div class="ft-track"><i></i><em></em></div>
      </div>
      <button type="button" class="ft-action">按住投篮</button>
    </div>`
  const find=s=>panel.querySelector(s),exit=find('.ft-exit'),action=find('.ft-action')
  exit.append(icon(X));find('.ft-best').append(icon(Trophy))
  const best=document.createElement('span');find('.ft-best').append(best)
  const marks=targets.map(()=>find('.ft-shots').appendChild(document.createElement('i')))
  document.body.append(panel)
  return {panel,exit,action,best,marks,score:find('strong'),message:find('[role=status]'),
    value:find('.ft-info span'),track:find('.ft-track'),zone:find('.ft-track i'),needle:find('.ft-track em'),
    aim:find('.ft-aim'),aimZone:find('.ft-aim i'),arrow:find('.ft-aim em')}
}

export function basketballSession({state,hero,camera,finish,chime=()=>{},kind,versus,onQuestBasket}){
  const {scene}=state.inside,{root}=hero,ball=basketball(),pose=shootingPose(hero),shot=flight(scene,ball,chime)
  const visible=root.visible,yaw=root.rotation.y,fov=camera.fov,position=camera.position.clone(),rotation=camera.rotation.clone()
  const ui=controls(),talk=speech(ui.panel),pick=lines(),head=root.getObjectByName('Head')
  let mode,age,power,index,score,error,resultAt,made,lastTime=0,best=0,swayed=0,aim=0,drift=0,points=0
  try{best=clamp(parseInt(localStorage.getItem(recordKey),10)||0,0,targets.length)}catch{}
  scene.add(ball);root.visible=true;root.position.set(7.9,floor,0);root.rotation.y=-Math.PI/2

  function frame(){
    const narrow=1-smoothstep(camera.aspect,.45,1.18),low=innerHeight<480
    const follow=mode==='shooting'?smoothstep(age,.54,1.48)*(1-smoothstep(age-resultAt,.31,.95)):0
    camera.position.set(5.35-1.65*narrow+.15*follow,1.54+.05*follow,5-2.55*narrow)
    camera.lookAt(9.74+.32*follow,1.52+.07*follow,0)
    const angle=low?69:52+narrow*9
    if(camera.fov!==angle){camera.fov=angle;camera.updateProjectionMatrix()}
  }
  // The aim swings until the button goes down; power fills while it is held,
  // a little faster with every ball.
  function meter(){
    power=Math.min(1,mode==='charge'?age*(.7+index*.07):0)
    ui.needle.style.left=power*100+'%';ui.value.textContent=Math.round(power*100)+'%'
    if(mode==='ready')aim=Math.sin(swayed*Math.PI*2/aimTime(index))
    ui.arrow.style.left=50+aim*50+'%'
  }
  function ready(){
    mode='ready';age=0;resultAt=Infinity;made=false
    ui.action.disabled=false;ui.action.textContent='按住投篮';ui.track.hidden=ui.aim.hidden=false
    ui.message.textContent=`第 ${index+1} 球 · 瞄正了按住`
    ui.zone.style.left=targets[index]*100+'%';ui.aimZone.style.width=aimSlack(index)*100+'%'
    swayed=0
    ui.marks[index].className='current';ui.marks[index].ariaLabel='本球'
    ball.rotation.set(.23,.47,.31);ball.visible=true
    meter();pose(lastTime,0,ball.position);frame()
  }
  function restart(){
    index=score=points=0;ui.score.textContent='0';ui.best.textContent=`最佳 ${best}/5`
    for(const mark of ui.marks){mark.className='';mark.ariaLabel='待投';mark.replaceChildren()}
    ready()
  }
  function press(){
    if(versus&&!versus.go())return
    if(mode==='complete')return versus?finish():restart()
    if(mode!=='ready')return
    mode='charge';age=0
    ui.action.textContent='松手出手';ui.message.textContent=`第 ${index+1} 球 · 到绿区松手`
  }
  function letGo(){
    if(mode!=='charge')return
    // The shot goes up from the crouch already taken while charging.
    mode='shooting';error=power-targets[index];age=Math.min(.19,age*.45)
    const off=Math.max(0,Math.abs(aim)-aimSlack(index));drift=Math.sign(aim)*off*.55
    ui.action.disabled=true;ui.action.textContent='出手';ui.message.textContent=`第 ${index+1} 球 · 已出手`
  }
  function result(label){
    resultAt=age;made=label!=='未中'
    const mark=ui.marks[index]
    mark.className=made?'hit':'miss';mark.ariaLabel=label;mark.append(icon(made?Check:X))
    if(made){
      ui.score.textContent=++score;chime(659,.32,.09,988)
    }else chime(230,.24,.05,110)
    talk.say(pick(made?throwCheers.in:throwCheers.out),1.4)
    const tips=[Math.abs(error)>.08&&`力度${error>0?'偏大':'偏小'}`,drift&&`方向偏${drift>0?'右':'左'}`].filter(Boolean)
    ui.message.textContent=made?label:`未中 · ${tips.join('，')||'差一点'}`
    points+=(made?100:0)+Math.max(0,Math.round(50-Math.abs(error)*200-Math.abs(aim)*50))
    ui.action.textContent=made?'+1':'未中'
    versus?.report({score:points,text:`${score} 中`,done:false})
  }
  function next(){
    shot.swish(0)
    if(++index<targets.length)return ready()
    mode='complete';ball.visible=false;ui.track.hidden=true
    const record=score>best
    if(record){
      best=score;ui.best.textContent=`最佳 ${best}/5`
      try{localStorage.setItem(recordKey,String(best))}catch{}
    }
    ui.message.textContent=`${record?'新纪录':'本局'} · 5 投 ${score} 中`
    state.memory?.set(kind==='cup'?'cup':'basket',score)
    if(!versus&&kind==='basket')onQuestBasket?.(score)
    if(kind==='cup')ui.message.textContent=`${state.memory.school||'南医'} ${score} : 2 ${score>2?'胜出':score===2?'平局':'惜败'}`
    ui.value.textContent=`${score*20}%`;ui.action.disabled=false;ui.aim.hidden=true
    ui.action.replaceChildren(icon(RotateCcw),versus?'返回':'再来一局')
    versus?.report({score:points,text:`${score} 中`,done:true})
  }
  function update(t,dt){
    if(mode==='disposed')return
    lastTime=t
    const previous=age;age+=dt
    if(mode==='ready')swayed+=dt
    if(mode==='ready'||mode==='charge')meter()
    if(mode==='shooting'&&previous<release&&age>=release){
      pose(t,release,ball.position);shot.launch(error,{drift})
    }
    if(mode==='shooting'&&age>release){
      // Substep the ball independently of the render rate to catch thin rim contacts.
      for(let left=age-Math.max(release,previous);left>0;){
        const step=Math.min(left,1/240),label=shot.step(step)
        if(label)result(label)
        left-=step
      }
      if(made)shot.swish(age-resultAt)
      if(age-resultAt>=.96)next()
    }
    pose(t,mode==='ready'?0:mode==='charge'?Math.min(.19,age*.45):age,ball.position);frame()
    talk.follow(dt,camera,head)
  }
  function dispose(){
    if(mode==='disposed')return
    mode='disposed';unhold();ui.exit.onclick=null;ui.panel.remove()
    shot.swish(0);ball.removeFromParent();ball.geometry.dispose();ball.material.map.dispose();ball.material.dispose()
    root.visible=visible;root.rotation.y=yaw;hero.animate(lastTime,0,0,false,0)
    camera.position.copy(position);camera.rotation.copy(rotation);camera.fov=fov;camera.updateProjectionMatrix()
  }
  const unhold=holdable(ui.action,press,letGo)
  ui.exit.onclick=()=>{dispose();finish()}
  restart()
  return {update,press,release:letGo,dispose}
}
