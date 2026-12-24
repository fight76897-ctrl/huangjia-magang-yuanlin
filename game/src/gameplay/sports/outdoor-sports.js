import * as T from 'three'
import {createElement,Flag,Ship,LogOut,Play,RotateCcw,Footprints} from 'lucide'
import {kit} from '../../shared/utils/draw.js'
import {dragonBoat} from '../../vehicles/boat/dragon-boat.js'
import {stadium,trackPoint,waterLevel} from '../../world/map/layout.js'
import {student} from '../../actors/player/people.js'
import {upper,fore} from '../../actors/avatar/avatar-student.js'
import {solveLeg,soleOffset} from '../../vehicles/bicycle/cycling.js'
import {noteLane} from './note-lane.js'
import {seeded} from '../../shared/utils/random.js'
import {sanitize} from '../../actors/wardrobe/character-editor.js'
import {makeTextSprite} from '../multiplayer/remote-players.js'
import './outdoor-sports.css'

const {clamp}=T.MathUtils
const beats=16,period=.78,dash=.6,windowSize=.155,lane=-40.77
// Seconds between footfalls that keep a sprinter at full stretch: long strides
// out of the blocks, quick ones at the line.
const cadence=distance=>distance<12?.25:distance<40?.2:.18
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

// Friends in a contest run the lanes on either side, the computer's otherwise.
function contender(group,rival){
  let person
  if(rival.look){
    person=student(group,0xfffbef,0x22475b,true)
    const data=person.root.getObjectByName('Portrait').userData,female=!!rival.look.female
    data.setGender(female);Object.assign(data,sanitize(rival.look,female))
  }else person=student(group,rival.color??0xfa8151,0x673647,false,rival.variant??2)
  const tag=makeTextSprite(rival.name,'#0b2529d9','#fff',26,16,8)
  tag.position.y=2.02;tag.renderOrder=10;person.root.add(tag)
  return {person,tag}
}

function sprintCourse(scene,hero,camera,versus){
  const group=new T.Group();group.name='Sprint60';scene.add(group)
  const rivals=[8.05,7.6]
  const covered=(speed,time)=>speed*(time-.58*(1-Math.exp(-time/.58)))
  // Each runner: who, how many lanes from the player, and how far by now.
  const computer=(person,offset,pace)=>({person,offset,at:time=>({distance:Math.min(60,covered(pace,time)),speed:pace*(1-Math.exp(-time/.58))})})
  const friends=versus?versus.rivals().slice(0,4):[],tags=[]
  const runners=versus?friends.map((rival,i)=>{
    const {person,tag}=contender(group,rival);tags.push(tag)
    return {person,offset:[-1,1,-2,2][i],at:(time,list)=>list?.find(r=>r.id===rival.id)??{distance:0,speed:0}}
  }):[computer(student(group,0xfa8151,0x673647,false,2),-1,rivals[0]),computer(student(group,0x53bcd4,0x22475b,false,1),1,rivals[1])]
  const geometry=new T.BoxGeometry(3.66,.008,.115),paint=new T.MeshBasicMaterial({color:0xfff7df})
  for(const z of [-30,30]){
    const line=new T.Mesh(geometry,paint),[x,v]=trackPoint(lane,z)
    line.position.set(x,-.029,v);line.rotation.y=-stadium.yaw;group.add(line)
  }
  const place=(person,offset,distance)=>{
    const [x,z]=trackPoint(lane+offset*1.22,30-distance)
    person.root.position.set(x,-.039,z);person.root.rotation.y=-stadium.yaw
  }
  return {
    rank(time){return 1+rivals.filter(speed=>covered(speed,time)>=60).length},
    draw(t,distance,time,speed,done){
      const v=30-distance
      place(hero,0,distance);hero.animate(t,distance*2.36,distance>=60||done?0:speed,false,0)
      const list=versus?versus.rivals():null
      for(const {person,offset,at} of runners){
        const state=at(time,list),d=Math.max(0,Math.min(60,state.distance))
        place(person,offset,d);person.animate(t,d*2.36,d>=60?0:state.speed,false,0)
      }
      const narrow=clamp(1.35-camera.aspect,0,1),[cx,cz]=trackPoint(lane+1.46-narrow*1.4,v+5.15+3.4*narrow)
      camera.position.set(cx,1.82+narrow,cz)
      const [x,z]=trackPoint(lane,v-.48)
      camera.lookAt(x,.85,z)
    },
    dispose(){
      group.removeFromParent();geometry.dispose();paint.dispose()
      for(const tag of tags){tag.material.map.dispose();tag.material.dispose()}
    }
  }
}

// Which side each drum beat calls: together to find the beat, then by sides,
// with a quicker drum for the last four strokes.
function drumCalls(rand){
  let at=0
  return Array.from({length:beats},(_,i)=>{
    at+=i<12?period:dash
    const dir=i<4||i%4===3?0:rand()<.5?-1:1
    return {id:i+1,at,dir,text:['左','齐','右'][dir+1],tone:['left','','right'][dir+1],state:''}
  })
}

export function sportSession({state,hero,camera,chime,finish,kind,scene,versus}){
  const dragon=kind==='dragon',visible=hero.root.visible
  const course=dragon?dragonCourse(scene,hero,camera):sprintCourse(scene,hero,camera,versus)
  const hud=document.createElement('section')
  hud.id='outdoorSport';hud.dataset.sport=dragon?'dragon':'sprint'
  hud.innerHTML=`<header><h2>${dragon?'景湖 · 龙舟赛':'田径场 · 60 米'}</h2>
    <button type="button" class="os-exit">退出</button></header>
    <div class="os-score"><b></b><span></span></div>
    <div class="os-controls"><strong role="status"></strong>
    <div class="os-meter" aria-hidden="true"><i></i></div>
    <div class="os-feet"><button type="button" class="os-action"></button></div></div>`
  const find=selector=>hud.querySelector(selector),action=find('.os-action'),exit=find('.os-exit')
  const score=find('b'),stat=find('span'),feedback=find('strong'),meter=find('.os-meter'),bar=find('.os-meter i')
  find('h2').prepend(createElement(dragon?Ship:Flag));exit.prepend(createElement(LogOut))
  // The dragon boat shows its drum beats coming; the sprint shows its rhythm.
  const track=dragon?noteLane(meter.parentElement,{before:meter}):null
  if(track)meter.remove()
  const rand=versus?seeded(versus.seed):Math.random
  let calls=dragon?drumCalls(rand):[]
  // A second foot, or the two sides of the boat, join in once the race is on.
  const extra=()=>{const b=document.createElement('button');b.type='button';b.className='os-action';b.hidden=true;return b}
  const pads=dragon?[extra(),action,extra()]:[action,extra()]
  if(dragon){action.before(pads[0]);action.after(pads[2])}else action.after(pads[1])
  const dirs=dragon?[-1,0,1]:[-1,1]
  document.body.append(hud);hero.root.visible=true
  let mode='ready',elapsed=0,lastTime=0,hits=0,perfect=0,lastPress=-1,rhythm=0,distance=0,speed=0,disposed=false
  let cooldown=0,runout=0,foot=0,penalty=0,drum=0,noted=-1,reported=0

  function complete(value){
    mode='done';state.memory.set(kind,value)
    cooldown=.8;action.disabled=true;showPads(false)
    feedback.textContent=dragon?`抵达终点 · 合拍 ${hits} / ${beats}`
      :`${versus?'':`第 ${course.rank(value)} 名 · `}${value.toFixed(2)} 秒${penalty?`（含抢跑 ${penalty.toFixed(1)} 秒）`:''}`
    action.replaceChildren(createElement(RotateCcw),versus?'返回':'再赛一次')
    versus?.report({score:dragon?hits*100+perfect*20:Math.round(10000-value*100),text:dragon?`合拍 ${hits}`:`${value.toFixed(2)} 秒`,done:true,distance:60,speed:0})
    chime?.(660,.36,.1,1320)
  }

  const label=(button,icon,text,keys)=>{
    const hint=document.createElement('kbd');hint.textContent=keys
    button.replaceChildren(createElement(icon),text,hint)
  }
  function showPads(on){
    for(const b of pads)if(b!==action)b.hidden=!on
    hud.toggleAttribute('data-feet',on)
    if(!on)return
    if(dragon){label(pads[0],Ship,'左舷','A / ←');label(action,Ship,'齐桨','空格');label(pads[2],Ship,'右舷','D / →')}
    else{label(pads[0],Footprints,'左脚','A / ←');label(pads[1],Footprints,'右脚','D / →')}
  }
  function start(){
    mode='count';elapsed=-3;lastPress=noted=-1;hits=perfect=rhythm=distance=speed=runout=foot=penalty=drum=reported=0
    if(dragon){track.clear();calls=drumCalls(rand)}
    showPads(true);for(const b of pads){b.classList.remove('os-next','os-now');b.style.removeProperty('--spread')}
    feedback.textContent='3';chime?.(390,.12,.08)
  }
  function say(text){noted=elapsed;feedback.textContent=text}
  // side is -1 or 1 for a named foot or gunwale, 0 for both sides together.
  // A sprinter without a named foot simply alternates.
  function press(side=0){
    if(disposed||state.paused||cooldown>0||versus&&!versus.go())return
    if(mode==='ready'||mode==='done'){
      if(side)return
      if(mode==='done'&&versus)return finish()
      return start()
    }
    if(mode==='count'){
      // Off before the gun costs half a second, up to three times.
      if(side&&!dragon&&elapsed>-2.8){penalty=Math.min(1.5,penalty+.5);say('抢跑！成绩 +0.5 秒');chime?.(180,.18,.1,90)}
      return
    }
    if(dragon)return stroke(side)
    if(!side)return say('用 A / D 左右交替迈步')
    const first=lastPress<0,gap=first?0:elapsed-lastPress,ideal=cadence(distance)
    if(!first&&gap<.08)return
    let value
    if(side===foot){value=.1;speed*=.82;say('左右交替！')}
    else if(first){value=elapsed<.3?.9:.6;say(elapsed<.3?'起跑漂亮！':'起跑慢了')}
    else if(Math.abs(gap-ideal)<=.035){value=1;say('节奏正好')}
    else if(Math.abs(gap-ideal)<=.07){value=.72;say(gap<ideal?'稍快':'稍慢')}
    else if(gap<ideal){value=.2;speed*=.9;say('太急了，步子乱了')}
    else{value=.4;say('慢了')}
    foot=side;lastPress=elapsed;rhythm=first?value:rhythm+(value-rhythm)*.45
    chime?.(150+110*value,.06,.035,value>.5?110:70)
    for(const [i,button] of pads.entries()){button.classList.toggle('os-next',dirs[i]!==foot);button.classList.remove('os-now')}
  }
  function stroke(side){
    const call=calls.find(c=>!c.state&&Math.abs(elapsed-c.at)<=windowSize)
    lastPress=elapsed
    if(!call){
      const near=calls.find(c=>!c.state)
      say(near&&elapsed<near.at?'早了':'晚了');return
    }
    if(side!==call.dir){call.state='miss';say('划错边了');chime?.(196,.12,.08,98);return}
    const exact=Math.abs(elapsed-call.at)<.065
    call.state='hit';hits++;perfect+=exact;say(exact?'正中鼓点':'合拍');chime?.(540,.13,.09,850)
    versus?.report({score:hits*100+perfect*20,text:`合拍 ${hits}`,done:false})
  }
  // How many beats have gone by, counting the part of the next one.
  function beatPhase(time){
    let i=0;while(i<beats&&time>=calls[i].at)i++
    if(i===beats)return beats
    const from=i?calls[i-1].at:0
    return i+(time-from)/(calls[i].at-from)
  }

  function update(t,dt){
    if(disposed||state.paused)return
    lastTime=t
    // Everyone in a contest leaves on the same signal.
    if(versus&&mode==='ready'&&versus.go())start()
    if(mode==='done')runout+=dt
    if(cooldown>0){
      cooldown=Math.max(0,cooldown-dt)
      if(!cooldown)action.disabled=false
    }
    const old=elapsed
    if(mode==='count'||mode==='go')elapsed+=dt
    if(mode==='count'&&Math.floor(elapsed)!==Math.floor(old)){
      if(elapsed>=0){
        mode='go';say(dragon?'跟上鼓点':'跑！');chime?.(830,.24,.09)
      }else{feedback.textContent=String(Math.ceil(-elapsed));chime?.(390,.12,.08)}
    }
    const time=Math.max(0,elapsed)
    if(mode==='go'){
      const fresh=elapsed-noted<.45
      if(dragon){
        while(drum<beats&&time>=calls[drum].at){drum++;chime?.(165,.18,.19,57)}
        if(!fresh){const next=calls.find(c=>!c.state);feedback.textContent=next?`第 ${next.id} 拍 · ${['左舷','齐桨','右舷'][next.dir+1]}`:'冲线！'}
        if(time>=calls.at(-1).at+windowSize)complete(hits)
      }else{
        const step=time-Math.max(0,old),previous=speed,ideal=cadence(distance)
        // Standing still loses the rhythm.
        if(lastPress>=0&&elapsed-lastPress>ideal*2.2)rhythm=Math.max(0,rhythm-step*1.6)
        speed=T.MathUtils.damp(speed,rhythm>.01?3.2+5.8*rhythm:2.4,2.7,step)
        const advance=(speed+previous)*.5*step
        distance+=advance
        if(distance>=60){
          elapsed-=step*(distance-60)/advance;distance=60
          complete(Number((elapsed+penalty).toFixed(2)))
        }else{
          if(!fresh)feedback.textContent=distance>=50?'最后 10 米，步子再快点':rhythm>.85?'全速冲刺':'按节奏左右交替'
          // A ring closes on the next foot; it lights up when it is time.
          const due=lastPress<0?1:(elapsed-lastPress)/ideal
          for(const button of pads){
            const next=button.classList.contains('os-next')
            button.style.setProperty('--spread',`${next?Math.round(16*Math.max(0,1-due)):0}px`)
            button.classList.toggle('os-now',next&&Math.abs(due-1)*ideal<=.045)
          }
          if(elapsed>reported){reported=elapsed+.25;versus?.report({score:Math.round(distance*10),text:`${Math.round(distance)} 米`,done:false,distance,speed})}
        }
      }
    }
    const fov=dragon?clamp(48+(.8-camera.aspect)*18+Math.max(0,.44-camera.aspect)*100,48,78):camera.aspect<.8?59:45
    if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
    meter.hidden=mode!=='go'
    if(dragon){
      const progress=Math.min(1,time/calls.at(-1).at)
      score.textContent=`${hits} / ${beats} 拍`;stat.textContent=`${Math.round(41*progress)} 米`
      track.element.hidden=mode!=='count'&&mode!=='go'
      for(const call of calls)if(!call.state&&elapsed>call.at+windowSize)call.state='miss'
      if(!track.element.hidden)track.draw(elapsed,calls)
      course.draw(t,progress,beatPhase(time)*Math.PI*2)
    }else{
      score.textContent=`${distance.toFixed(1)} / 60 米`;stat.textContent=`${Math.max(0,elapsed).toFixed(2)} 秒`
      bar.style.width=`${rhythm*100}%`
      course.draw(t,distance,Math.max(0,elapsed)+runout,speed,mode==='done')
    }
  }

  function key(event){
    const side=(dragon?{KeyA:-1,ArrowLeft:-1,KeyD:1,ArrowRight:1,KeyW:0,ArrowUp:0}:{KeyA:-1,ArrowLeft:-1,KeyD:1,ArrowRight:1})[event.code]
    if(side===undefined||event.altKey||event.ctrlKey||event.metaKey||event.isComposing)return
    event.preventDefault()
    if(!event.repeat)press(side)
  }
  function dispose(){
    if(disposed)return
    disposed=true;exit.onclick=null;window.removeEventListener('keydown',key);hud.remove();course.dispose()
    for(const button of pads)button.onpointerdown=button.onclick=null
    hero.animate(lastTime,0,0,false,0);hero.root.visible=visible
  }
  window.addEventListener('keydown',key)
  // The strike counts as the finger lands; clicks without a pointer still work.
  for(const [i,button] of pads.entries()){
    const side=()=>mode==='go'||mode==='count'?dirs[i]:0
    button.onpointerdown=e=>{if(e.button===0&&e.isPrimary&&(mode==='go'||mode==='count'))press(side())}
    button.onclick=e=>{if(e.detail===0||mode!=='go'&&mode!=='count')press(side())}
  }
  exit.onclick=()=>finish()
  action.replaceChildren(createElement(Play),dragon?'开始划桨':'开始比赛')
  feedback.textContent=dragon?'看口令分左右舷 · 16 拍':'左右脚踩准节奏 · 60 米'
  update(0,0)
  return {update,press,dispose,get mode(){return mode},get calls(){return calls},get time(){return elapsed}}
}
