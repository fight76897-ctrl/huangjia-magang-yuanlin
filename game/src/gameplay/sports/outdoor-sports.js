import * as T from 'three'
import {createElement,Flag,Ship,LogOut,Play,RotateCcw,Footprints} from 'lucide'
import {kit} from '../../shared/utils/draw.js'
import {dragonBoat} from '../../vehicles/boat/dragon-boat.js'
import {stadium,trackPoint,waterLevel} from '../../world/map/layout.js'
import {student} from '../../actors/player/people.js'
import {upper,fore} from '../../actors/avatar/avatar-student.js'
import {solveLeg,soleOffset} from '../../vehicles/bicycle/cycling.js'
import {noteLane} from './note-lane.js'
import './outdoor-sports.css'

const {clamp}=T.MathUtils
const beats=16,period=.78,windowSize=.155,lane=-40.77
const up=new T.Vector3(0,1,0),axis=new T.Vector3(),toward=new T.Vector3(),pole=new T.Vector3()
const basis=new T.Matrix4(),inverse=new T.Quaternion()
const acos=v=>Math.acos(clamp(v,-1,1))

// Solve both arms against the same paddle in the student's local coordinates.
function reach(body,{arm,elbow,hand,side},target,paddle){
  toward.copy(target).sub(body.position).applyQuaternion(inverse.copy(body.quaternion).invert()).sub(arm.position).negate()
  const d=toward.length()
  toward.normalize();pole.set(side*.83,-.4,1)
  axis.crossVectors(toward,pole).normalize();pole.crossVectors(axis,toward)
  arm.quaternion.setFromRotationMatrix(basis.makeBasis(axis,toward,pole))
  arm.rotateX(-acos((d*d+upper*upper-fore*fore)/(2*d*upper)))
  elbow.rotation.x=acos((d*d-upper*upper-fore*fore)/(2*upper*fore))
  hand.quaternion.copy(body.quaternion).multiply(arm.quaternion).multiply(elbow.quaternion).invert().multiply(paddle.quaternion)
  hand.rotateZ(Math.PI/2)
}

function paddler(group,person,side,seat,paddle){
  const {root}=person,at=name=>root.getObjectByName(name),body=at('Torso'),head=at('Head'),frame=at('RiderFrame')
  const limbs=['Left','Right'].map((name,i)=>({side:i*2-1,arm:at(name+'Shoulder'),elbow:at(name+'Elbow'),
    hand:at(name+'Hand'),leg:at(name+'Hip'),knee:at(name+'Knee'),foot:at(name+'Foot')}))
  const top=new T.Vector3(),lower=new T.Vector3(),angles={}
  paddle.name='DragonPaddle';paddle.castShadow=true;group.add(paddle)
  solveLeg(.38-.078-soleOffset,.609,0,angles)
  return (t,phase)=>{
    const stroke=Math.cos(phase),lift=Math.sin(phase)
    root.position.set(group.position.x+seat,group.position.y,group.position.z+side*.292)
    root.rotation.y=-Math.PI/2
    person.animate(t,phase,0,false,0,true)
    frame.rotation.set(0,0,0)
    body.position.set(0,.37,0);body.rotation.set(-.27-.22*stroke,-side*.19*stroke,-side*.08)
    head.rotation.set(-body.rotation.x*.78,-body.rotation.y,.04*side)
    top.set(side*.035,1.01-.15*lift,-.394-.126*stroke)
    lower.set(side*.392,.592-.14*lift,-.302-.195*stroke)
    paddle.quaternion.setFromUnitVectors(up,axis.subVectors(top,lower).normalize())
    for(const limb of limbs){
      limb.leg.position.y=.38;limb.leg.position.z=0
      limb.leg.rotation.x=angles.hip;limb.knee.rotation.x=angles.knee;limb.foot.rotation.x=angles.ankle
      reach(body,limb,limb.side===side?lower:top,paddle)
    }
    // Boat +Z faces world +X, whereas the avatar looks down its own -Z.
    paddle.position.set(-top.x-side*.292,top.y,seat-top.z)
    paddle.quaternion.premultiply(inverse.setFromAxisAngle(up,Math.PI))
  }
}

export function dragonCourse(scene,hero,camera){
  const boat=new T.Group(),k=kit(boat)
  boat.name='DragonRace';scene.add(boat)
  dragonBoat(k,0,0,0,0);k.finish();boat.rotation.y=Math.PI/2
  const geometry=new T.CylinderGeometry(.019,.019,1.14,9).translate(0,-.52,0)
  const wood=new T.MeshLambertMaterial({color:0xffbf68}),jade=new T.MeshLambertMaterial({color:0x13877a})
  const blade=new T.BoxGeometry(.038,.39,.172).translate(0,-1.225,0)
  const crew=[],team=new T.Group();scene.add(team)
  for(const row of [-4.5,-2.5,-.5,1.5,3.5])for(const side of [-1,1]){
    const person=row===1.5&&side===1?hero:student(team,side===1?0xe2543b:0xf4aa35,0x194450,false,crew.length%6)
    const paddle=new T.Mesh(geometry,wood)
    paddle.add(new T.Mesh(blade,jade))
    crew.push(paddler(boat,person,side,row*.86,paddle))
  }
  return {
    draw(t,progress,phase){
      const x=65+41*progress+.1*(1-Math.cos(phase)),y=waterLevel+.014*Math.sin(t*2.3)
      boat.position.set(x,y,-467)
      for(const row of crew)row(t,phase)
      const narrow=clamp((1.65-camera.aspect)/1.18,0,1)
      camera.position.set(x+9.1+4.8*narrow,y+3.7+1.65*narrow,-459.4-4.1*narrow)
      camera.lookAt(x+2.25+1.05*narrow,y+.49,-467)
    },
    dispose(){
      boat.removeFromParent();team.removeFromParent()
      const resources=new Set()
      boat.traverse(o=>{if(o.isMesh){resources.add(o.geometry);resources.add(o.material);if(o.isInstancedMesh)o.dispose()}})
      for(const resource of resources)resource.dispose()
    }
  }
}

function sprintCourse(scene,hero,camera){
  const group=new T.Group();group.name='Sprint60';scene.add(group)
  const runners=[student(group,0xfa8151,0x673647,false,2),hero,student(group,0x53bcd4,0x22475b,false,1)]
  const geometry=new T.BoxGeometry(3.66,.008,.115),paint=new T.MeshBasicMaterial({color:0xfff7df})
  for(const z of [-30,30]){
    const line=new T.Mesh(geometry,paint),[x,v]=trackPoint(lane,z)
    line.position.set(x,-.029,v);line.rotation.y=-stadium.yaw;group.add(line)
  }
  const rivals=[7.5,7.05]
  const covered=(speed,time)=>speed*(time-.58*(1-Math.exp(-time/.58)))
  return {
    rank(time){return 1+rivals.filter(speed=>covered(speed,time)>=60).length},
    draw(t,distance,time,speed,done){
      const v=30-distance
      runners.forEach((runner,i)=>{
        const pace=i===0?rivals[0]:rivals[1],d=i===1?distance:Math.min(60,covered(pace,time))
        const [x,z]=trackPoint(lane+(i-1)*1.22,30-d)
        runner.root.position.set(x,-.039,z);runner.root.rotation.y=-stadium.yaw
        const velocity=i===1?speed:pace*(1-Math.exp(-time/.58))
        runner.animate(t,d*2.36,d>=60||i===1&&done?0:velocity,false,0)
      })
      const narrow=clamp(1.35-camera.aspect,0,1),[cx,cz]=trackPoint(lane+1.46-narrow*1.4,v+5.15+3.4*narrow)
      camera.position.set(cx,1.82+narrow,cz)
      const [x,z]=trackPoint(lane,v-.48)
      camera.lookAt(x,.85,z)
    },
    dispose(){group.removeFromParent();geometry.dispose();paint.dispose()}
  }
}

export function sportSession({state,hero,camera,chime,finish,kind,scene}){
  const dragon=kind==='dragon',visible=hero.root.visible
  const course=dragon?dragonCourse(scene,hero,camera):sprintCourse(scene,hero,camera)
  const hud=document.createElement('section')
  hud.id='outdoorSport'
  hud.innerHTML=`<header><h2>${dragon?'景湖 · 龙舟赛':'田径场 · 60 米'}</h2>
    <button type="button" class="os-exit">退出</button></header>
    <div class="os-score"><b></b><span></span></div>
    <div class="os-controls"><strong role="status"></strong>
    <div class="os-meter" aria-hidden="true"><i></i></div>
    <div class="os-feet"><button type="button" class="os-action"></button></div></div>`
  const find=selector=>hud.querySelector(selector),action=find('.os-action'),exit=find('.os-exit')
  const score=find('b'),stat=find('span'),feedback=find('strong'),meter=find('.os-meter'),bar=find('.os-meter i')
  find('h2').prepend(createElement(dragon?Ship:Flag));exit.prepend(createElement(LogOut))
  // The dragon boat shows its drum beats coming; the sprint shows its speed.
  const lane=dragon?noteLane(meter.parentElement,{before:meter}):null
  const calls=Array.from({length:beats},(_,i)=>({id:i+1,at:(i+1)*period,text:'划',state:''}))
  if(lane)meter.remove()
  // Sprinting takes both feet: the second button joins in once the race is on.
  const feet=dragon?[]:[action,document.createElement('button')]
  if(feet.length){
    feet[1].type='button';feet[1].className='os-action';feet[1].hidden=true;action.after(feet[1])
  }
  document.body.append(hud);hero.root.visible=true
  let mode='ready',elapsed=0,lastTime=0,hits=0,lastHit=0,lastPress=-1,boost=0,distance=0,speed=0,disposed=false
  let cooldown=0,runout=0,foot=0,stumbled=-1

  function complete(value){
    mode='done';state.memory.set(kind,value)
    cooldown=.8;action.disabled=true;showFeet(false)
    feedback.textContent=dragon?`抵达终点 · 合拍 ${hits} / ${beats}`:`第 ${course.rank(elapsed)} 名 · ${value.toFixed(2)} 秒`
    action.replaceChildren(createElement(RotateCcw),'再赛一次')
    chime?.(660,.36,.1,1320)
  }

  const label=(button,icon,text,keys)=>{
    const hint=document.createElement('kbd');hint.textContent=keys
    button.replaceChildren(createElement(icon),text,hint)
  }
  function showFeet(on){
    if(!feet.length)return
    feet[1].hidden=!on;hud.toggleAttribute('data-feet',on)
    if(on){label(feet[0],Footprints,'左脚','A / ←');label(feet[1],Footprints,'右脚','D / →')}
  }
  // side is -1 or 1 for a named foot; without one the runner simply alternates.
  function press(side=0){
    if(disposed||state.paused||cooldown>0)return
    if(mode==='ready'||mode==='done'){
      if(side)return
      mode='count';elapsed=-3;lastPress=-1;hits=lastHit=boost=distance=speed=runout=foot=0;stumbled=-1
      lane?.clear();for(const call of calls)call.state=''
      if(dragon)action.replaceChildren(createElement(Ship),'划桨')
      else showFeet(true)
      feedback.textContent='3';chime?.(390,.12,.08)
      return
    }
    if(mode!=='go'||elapsed-lastPress<(dragon?.25:.105))return
    lastPress=elapsed
    if(dragon){
      const beat=Math.max(1,Math.round(elapsed/period)),error=elapsed-beat*period
      if(beat===lastHit)return
      if(beat>=1&&beat<=beats&&Math.abs(error)<=windowSize){
        lastHit=beat;hits++;feedback.textContent=Math.abs(error)<.065?'正中鼓点':'合拍'
        calls[beat-1].state='hit'
        chime?.(540,.13,.09,850)
      }else feedback.textContent=error<0?'早了':'晚了'
    }else{
      const step=side||(foot<0?1:-1),stumble=step===foot
      foot=step
      if(stumble)stumbled=elapsed
      boost=Math.min(1,boost+(stumble?.12:.39));chime?.(165+90*boost,.06,.035,stumble?70:110)
      for(const [i,button] of feet.entries())button.classList.toggle('os-next',(i?1:-1)!==foot)
    }
  }

  function update(t,dt){
    if(disposed||state.paused)return
    lastTime=t
    if(mode==='done')runout+=dt
    if(cooldown>0){
      cooldown=Math.max(0,cooldown-dt)
      if(!cooldown)action.disabled=false
    }
    const old=elapsed
    if(mode==='count'||mode==='go')elapsed+=dt
    if(mode==='count'&&Math.floor(elapsed)!==Math.floor(old)){
      if(elapsed>=0){
        mode='go';feedback.textContent=dragon?'跟上鼓点':'跑！';chime?.(830,.24,.09)
      }else{feedback.textContent=String(Math.ceil(-elapsed));chime?.(390,.12,.08)}
    }
    const time=Math.max(0,elapsed),tick=time/period
    if(mode==='go'){
      if(dragon){
        if(Math.floor(tick)>Math.floor(Math.max(old,0)/period))chime?.(165,.18,.19,57)
        if(elapsed-lastPress>.42)feedback.textContent=`第 ${clamp(Math.floor((time-windowSize)/period)+1,1,beats)} 拍`
        if(time>=beats*period+windowSize)complete(hits)
      }else{
        const step=time-Math.max(0,old),previous=speed
        boost=Math.max(0,boost-step*1.18)
        speed=T.MathUtils.damp(speed,5.55+3.32*boost,2.7,step)
        const advance=(speed+previous)*.5*step
        distance+=advance
        if(distance>=60){
          elapsed-=step*(distance-60)/advance;distance=60
          complete(Number(elapsed.toFixed(2)))
        }else feedback.textContent=elapsed-stumbled<.5?'左右交替！':distance>=50?'最后 10 米':boost>.68?'全速冲刺':'左右交替'
      }
    }
    const fov=dragon?clamp(48+(.8-camera.aspect)*18+Math.max(0,.44-camera.aspect)*100,48,78):camera.aspect<.8?59:45
    if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
    meter.hidden=mode!=='go'
    if(dragon){
      const progress=Math.min(1,tick/beats)
      score.textContent=`${hits} / ${beats} 拍`;stat.textContent=`${Math.round(41*progress)} 米`
      lane.element.hidden=mode!=='count'&&mode!=='go'
      for(const call of calls)if(!call.state&&elapsed>call.at+windowSize)call.state='miss'
      if(!lane.element.hidden)lane.draw(elapsed,calls)
      course.draw(t,progress,progress*beats*Math.PI*2)
    }else{
      score.textContent=`${distance.toFixed(1)} / 60 米`;stat.textContent=`${Math.max(0,elapsed).toFixed(2)} 秒`
      bar.style.width=`${boost*100}%`
      course.draw(t,distance,Math.max(0,elapsed)+runout,speed,mode==='done')
    }
  }

  function key(event){
    const side={KeyA:-1,ArrowLeft:-1,KeyD:1,ArrowRight:1}[event.code]
    if(!side||event.altKey||event.ctrlKey||event.metaKey||event.isComposing)return
    event.preventDefault()
    if(!event.repeat)press(side)
  }
  function dispose(){
    if(disposed)return
    disposed=true;exit.onclick=null;window.removeEventListener('keydown',key);hud.remove();course.dispose()
    for(const button of [action,...feet])button.onpointerdown=button.onclick=null
    hero.animate(lastTime,0,0,false,0);hero.root.visible=visible
  }
  if(!dragon)window.addEventListener('keydown',key)
  // The strike counts as the finger lands; clicks without a pointer still work.
  for(const [i,button] of (dragon?[action]:feet).entries()){
    const side=()=>mode==='go'&&!dragon?i?1:-1:0
    button.onpointerdown=e=>{if(e.button===0&&e.isPrimary&&(mode==='go'||mode==='count'))press(side())}
    button.onclick=e=>{if(e.detail===0||mode!=='go'&&mode!=='count')press(side())}
  }
  exit.onclick=()=>finish()
  action.replaceChildren(createElement(Play),dragon?'开始划桨':'开始比赛')
  feedback.textContent=dragon?'鼓点合拍 · 16 拍':'三人短跑 · 60 米'
  update(0,0)
  return {update,press,dispose,get mode(){return mode}}
}
