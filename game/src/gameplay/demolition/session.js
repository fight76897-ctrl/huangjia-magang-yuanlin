// Round-local vehicles, visual masks and damage never write to parked vehicles or the wallet.
import * as T from 'three'
import {Capsule} from 'three/addons/math/Capsule.js'
import {createElement,RotateCcw,LogOut,Pause,Keyboard,Smartphone,Footprints} from 'lucide'
import {gaitPhase} from '../../actors/animation/avatar-gait.js'
import {campusTank} from '../../vehicles/car/campus-tank.js'
import {vehicleHull} from '../../physics/collision/vehicle-hull.js'
import {canStep,ground,wet} from '../../world/map/layout.js'
import {courtPad} from '../sports/court/court-pad.js'
import {mouseLook} from '../interaction/mouse-look.js'
import {structures} from './structures.js'
import {debris} from './effects.js'
import {projectiles} from './projectiles.js'
import {scenery} from './scenery.js'
import {handheld,tankTrim} from './handheld.js'
import {createJet} from './jet.js'
import {roundConsole} from './console.js'
import {roundConfirm} from './round-confirm.js'
import {roundCases} from './round-cases.js'
import {bridgeRecovery} from './bridge-recovery.js'
import './session.css'
import './round-cases.css'

export const rounds=[
  {name:'坦克炮',kind:'shell',power:1,speed:69,wait:.92,color:0xe1b576,kick:.24,tail:3.4,width:1.15},
  {name:'火箭弹',kind:'rocket',power:2,speed:45,wait:1.65,color:0xd39764,kick:.3,tail:5.6,width:1.6},
  {name:'速射炮',kind:'dart',power:1,speed:96,wait:.48,color:0xb1c4c9,kick:.12,tail:4.5,width:.68},
  {name:'弹跳球炮',kind:'bounce',power:1,speed:42,wait:1.05,color:0xbcbea1,kick:.17,tail:1.9,width:1.15},
  {name:'脉冲炮',kind:'pulse',power:3,speed:84,wait:1.28,color:0x91aebf,kick:.28,tail:2.8,width:1.55,charge:.9},
  {name:'分裂弹',kind:'split',power:1,speed:56,wait:1.55,color:0xc59986,kick:.22,tail:2.6,width:.92}
]
const {clamp,damp}=T.MathUtils
const airWeapons={1:{...rounds[2],name:'机鼻机炮',kick:.055,wait:.19},2:{...rounds[1],name:'机载火箭',wait:.84}}
const text=(node,s)=>{if(node.textContent!==s)node.textContent=s}
const percent=b=>Math.min(100,Math.round(100*b.hits/b.limit))

export function demolition({state,hero,camera,scene,world,finish,sound,bystanders},{trees,pursuit,small,actors,garage,phone}){
  state.specialRound=true
  const parked=actors.filter(a=>a.root?.visible&&!pursuit.guards.includes(a))
  const parkedTank=garage?.parkedTank
  if(parkedTank?.root.visible)parked.push(parkedTank)
  for(const a of parked)a.root.visible=false
  const group=new T.Group();group.name='DemolitionRound';scene.add(group)
  const tank=campusTank(group),effects=debris(group,small),map=structures(scene,world,effects,structureSound)
  const cannonRecoil=tankTrim(tank)
  const props=scenery(scene,map,effects,garage,group),hand=handheld(group,hero,rounds),jet=createJet({group,map,camera,small,garage})
  // The parked one is still owned by free roam. Never count it as a wreck or move its saved position.
  if(parkedTank)map.collision.hiddenVehicles={has:id=>id==='panzer'||props.hidden.has(id)}
  state.brokenFixtures=map.fallen
  const start=state.pos.clone(),initial=state.yaw,pos=state.pos,velocity=new T.Vector3(),hull=vehicleHull()
  const shore=bridgeRecovery(map,start)
  const canvas=document.querySelector('#scene'),events=new AbortController(),keys=new Set()
  const on=(target,event,fn,capture=false)=>target.addEventListener(event,fn,{signal:events.signal,capture})
  const panel=document.createElement('section');panel.id='demolitionHud'
  panel.innerHTML=`<header><div><b>特殊模式</b><span>虚构模拟 · 请勿模仿</span></div><output></output><small></small></header>
    <nav><button title='重新开始' aria-label='重新开始'></button><button title='医学题库 (U)' aria-label='医学题库'></button>
      <button title='神秘代码 (Enter)' aria-label='神秘代码'></button><button id='dm-leave' title='返回步行 (F)' aria-label='返回步行' hidden></button>
      <button title='退出特殊模式' aria-label='退出特殊模式'></button></nav>
    <div class='dm-sight'><i></i><i></i><i></i><i></i></div>
    <div class='dm-hit' hidden></div><div class='dm-integrity' hidden><i></i></div>
    <div class='dm-charge'><b></b><progress max='1' value='1'></progress><span></span></div>
    <div class='dm-end' hidden><section><h2></h2><p></p><button>重新开始</button><button>返回校园</button></section></div>`
  document.body.append(panel)
  const el=s=>panel.querySelector(s),end=el('.dm-end'),sight=el('.dm-sight'),charge=el('progress')
  const [again,study,consoleButton,leave,exit,retry,back]=panel.querySelectorAll('button')
  study.append(createElement(Smartphone));consoleButton.append(createElement(Keyboard));leave.append(createElement(Footprints))
  study.hidden=!phone
  again.append(createElement(RotateCcw));exit.append(createElement(LogOut))
  const pauseButton=document.createElement('button')
  pauseButton.id='dm-open-pause';pauseButton.title='暂停 (Esc)';pauseButton.setAttribute('aria-label','暂停')
  pauseButton.append(createElement(Pause),'特殊模式');el('header b').replaceChildren(pauseButton)
  const fireKeys=['KeyX','Space']
  const pad=courtPad([{id:'fire',name:'发射',key:'X',code:fireKeys,main:true},
    {id:'swap',name:'切换',key:'R',code:['KeyR']},
    {id:'ascend',name:'上升',key:'Space',code:['Space']},
    {id:'descend',name:'下降',key:'Shift',code:['ShiftLeft','ShiftRight','KeyC']},
    {id:'boost',name:'加速',key:'B',code:['KeyB']}],{hint:{keys:'',touch:''}})
  const controls=document.querySelector('#courtPad')
  controls.classList.add('demolition')
  const flight=projectiles(group,map,trees,detonate,bystanders?.contact,props),{trace}=flight
  const ray=new T.Ray(),backRay=new T.Ray(),pivot=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3()
  const obstacle=new Capsule(new T.Vector3(),new T.Vector3(),1.1)
  const guide={ray:new T.Ray(),point:new T.Vector3(),revision:-1}
  let yaw=initial,elevation=.1,heading=yaw,distance=0,mode=2,time=0,reload=0,recoil=0,damage=0,alertAt=Infinity,drag=null
  let vehicle='foot',unlocked=false,lastHand=2,phase=0,suspended=false
  let report='',expires=0,over=false,disposed=false,pending=false
  let charging=null,energy=0,blockHeld=false,mouseHeld=false,focus=false,thumb=null
  const marker=el('.dm-hit'),integrity=el('.dm-integrity'),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  let shock=0,hitUntil=0,stagger=0,flashAt=-1,fireKind=0
  function shake(p,value){
    if(reduced||state.cameraMotion===false)return
    const distance=p.distanceTo(jet.active?jet.position:pos)
    shock=Math.min(1.15,Math.max(shock,value/(1+(distance/39)**1.6)))
  }
  function structureSound(kind,n,p){
    shake(p,kind==='settle'?1.15:kind==='collapse'?.86:.53)
    sound?.(kind,n,p)
  }
  const chargeLevel=()=>charging==null?0:clamp((time-charging)/rounds[mode].charge,0,1)
  function cancelFire(){pending=false;charging=null;energy=0}
  function releasePulse(){
    if(charging==null||over)return
    energy=chargeLevel();charging=null;pending=true
  }
  function note(message,seconds=2){report=message;expires=time+seconds}
  function select(i){
    if(over||!Number.isInteger(i)||i<0||i>=rounds.length||jet.active&&!airWeapons[i])return
    if(vehicle==='tank'?i!==0:i===0)return
    if(vehicle==='foot'&&!unlocked&&i!==2){note('尚未解锁');return}
    cancelFire();blockHeld=pad.held('fire')||mouseHeld;drag=null
    if(i&&!jet.active)lastHand=i
    hand.equip(jet.active?0:i)
    mode=i;panel.dataset.weapon=String(i);text(el('.dm-charge b'),jet.active?airWeapons[i].name:rounds[i].name)
  }
  on(panel,'dm-select',e=>{if(!suspended)select(e.detail)})
  function score(){
    const fallen=map.fallen.size-map.timber.size-props.broken.size
    return `受损 ${map.damage.size-fallen}　倒塌 ${fallen}　倒树 ${map.timber.size}　物件 ${props.broken.size+props.hidden.size}`
  }
  function clearInput(){keys.clear();drag=thumb=null;mouseHeld=focus=false;cancelFire();blockHeld=false;pad.show(false)}
  function access(){
    const label=jet.active?(jet.landed?'下机':jet.landing?'取消降落':'降落'):vehicle==='tank'?'返回步行':jet.near(pos)?'登机':''
    if(leave.dataset.action===label)return
    leave.dataset.action=label;leave.hidden=!label
    leave.title=label+' (F)';leave.setAttribute('aria-label',label)
    if(label==='返回步行')leave.replaceChildren(createElement(Footprints))
    else leave.textContent=label==='取消降落'?'取消':label
  }
  function change(next,board=false){
    if(next==='jet'){
      if(!(board?jet.board(pos):jet.launch(pos,yaw))){note('此处无法起飞');return false}
      yaw=state.yaw=jet.heading
    }else if(next!=='foot'||!jet.parked)jet.reset()
    vehicle=panel.dataset.mode=next
    if(jet.active)state.flightPosition=jet.position
    else delete state.flightPosition
    clearInput();pad.show(!suspended);velocity.setScalar(0);hull.clear();tank.stop();heading=yaw
    reload=recoil=shock=hitUntil=stagger=0;flashAt=-1;guide.revision=-1
    marker.hidden=integrity.hidden=true
    tank.root.visible=next==='tank';hero.root.visible=next==='foot'
    access();fireKeys.length=jet.active?1:2
    if(!jet.active)fireKeys[1]='Space'
    panel.dataset.unlocked=String(unlocked)
    const primary=next==='jet'?'开火':next==='tank'?'开炮':'发射',secondary='切换'
    pad.label('fire',primary);pad.label('swap',secondary)
    const [a,b,ascend,descend,boost]=controls.querySelectorAll('.cp-actions button')
    ascend.hidden=descend.hidden=boost.hidden=!jet.active;controls.classList.toggle('rotorcraft',jet.active)
    a.setAttribute('aria-label',primary);b.setAttribute('aria-label',secondary);b.hidden=next==='tank'
    if(next==='jet'){
      elevation=0;select(1)
    }else{
      tank.place(pos,heading);select(next==='foot'?lastHand:0)
      if(next==='foot')hand.pose(yaw,elevation,0)
    }
    document.activeElement?.blur();return true
  }
  function execute(code){
    if(code==='PANZER'){
      if(jet.active){note('请先降落并下机');return}
      if(change('tank'))note('坦克已就位')
    }else if(code==='JUMPJET'){
      if(!jet.active&&change('jet'))note('武装直升机已起飞')
    }else if(code==='THUGSTOOLS'){
      unlocked=true;panel.dataset.unlocked='true';note('手持武器已全部解锁')
    }else if(code==='LEAVEMEALONE'){
      alertAt=Infinity;damage=0;pursuit.reset();note('已消除通缉')
    }else if(code==='BIGBANG'){
      const centers=props.burst(jet.active?jet.position:pos)
      for(const end of centers)detonate({end,line:outward.subVectors(end,pos).normalize(),power:2,land:false})
      guide.revision=-1;note(centers.length?`引爆 ${centers.length} 辆汽车`:'附近没有汽车')
    }
  }
  const outward=new T.Vector3()
  function resume(){
    if(!suspended||disposed)return
    suspended=state.paused=false;pad.show(!over);document.activeElement?.blur()
  }
  function pause(){
    if(suspended||over||disposed)return false
    clearInput();suspended=state.paused=true;look.unlock();return true
  }
  const confirmation=roundConfirm(panel,{resume,finish,restart(){resume();restart()}})
  const cases=roundCases(panel,{pause,resume,launch:()=>jet.active||change('jet')})
  function request(action){if(pause())confirmation.open(action)}
  pauseButton.onclick=()=>request('pause')
  const showConsole=roundConsole(panel,execute,resume)
  function openMenu(medical){
    if(suspended||over||disposed||medical&&!phone)return
    clearInput();suspended=true;look.unlock()
    if(medical){
      document.querySelector('#handset').addEventListener('close',resume,{once:true,signal:events.signal})
      phone.open('medical')
    }else{state.paused=true;showConsole()}
  }
  consoleButton.onclick=()=>openMenu(false);study.onclick=()=>openMenu(true)
  leave.onclick=()=>{
    if(over||suspended||disposed)return
    if(jet.active){
      if(!jet.landed){note(jet.land()?'正在寻找落点':'已取消降落',.8);access();return}
      if(!jet.dismount(pos)){note('舱门外有障碍');return}
      yaw=state.yaw=Math.atan2(jet.position.x-pos.x,pos.z-jet.position.z)
      elevation=-.07;phase=0;change('foot');note('已下机');return
    }
    if(vehicle==='tank'){change('foot');note('已返回步行')}
    else if(jet.near(pos)&&change('jet',true))note('已登机')
  }
  function stop(reason){
    if(over)return
    over=true;clearInput();look.unlock();end.hidden=false
    text(el('.dm-end h2'),reason);text(el('.dm-end p'),score());retry.focus({preventScroll:true})
  }
  function restart(){
    sound?.stop?.();cases.reset();shore.reset();jet.reset()
    props.reset(start);map.reset();effects.reset();pursuit.reset();bystanders?.reset();keys.clear();drag=null
    flight.reset();guide.revision=-1;pad.show(false)
    pos.copy(start);velocity.setScalar(0);yaw=heading=state.yaw=initial;elevation=.1
    time=reload=recoil=distance=damage=expires=0;over=pending=false;alertAt=Infinity
    unlocked=false;lastHand=2;phase=0;end.hidden=true;change('foot')
  }
  again.onclick=()=>request('restart');exit.onclick=()=>request('exit')
  retry.onclick=restart;back.onclick=finish
  pad.listen(id=>{
    if(over||suspended||id==='ascend'||id==='descend'||id==='boost')return
    if(id==='swap'){
      if(jet.active)select(3-mode)
      if(vehicle==='foot'){if(unlocked)select(mode%5+1);else openMenu(false)}
    }
    else if(!reload&&!drag?.pulse){if(rounds[mode].charge)charging=time;else pending=true}
  },id=>{if(id==='fire'){blockHeld=false;if(!drag?.pulse)releasePulse()}})
  // courtPad treats a cancelled pointer as a release. Discard the pending shot first.
  for(const event of ['pointercancel','lostpointercapture'])on(controls.querySelector('button.main'),event,()=>{
    if(pad.held('fire')&&!drag?.pulse)cancelFire()
  },true)
  on(window,'keydown',e=>{
    if(over||suspended||e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return
    if(e.repeat)return
    keys.add(e.code)
    if(e.code==='Enter'||e.code==='Backquote'){e.preventDefault();openMenu(false)}
    else if(e.code==='KeyU')openMenu(true)
    else if(e.code==='KeyK'){e.preventDefault();cases.open()}
    else if(e.code==='KeyF')leave.onclick()
    else if(/^Digit[1-5]$/.test(e.code))select(Number(e.code.at(-1)))
  })
  on(window,'keyup',e=>keys.delete(e.code))
  function turn(dx,dy,touch=false){
    const k=touch?.0048:focus?.00135:.00235
    yaw+=dx*k;elevation=clamp(elevation-dy*k,-1.05,1.16)
  }
  const look=mouseLook(canvas,turn,{
    enabled:()=>!suspended&&!over&&!disposed,
    release(){keys.clear();drag=thumb=null;mouseHeld=focus=blockHeld=false;cancelFire()}
  })
  on(canvas,'mousedown',e=>{
    if(e.sourceCapabilities?.firesTouchEvents||suspended||over||e.button===1)return
    look.lock()
    if(e.button===2){focus=true;return}
    if(e.button!==0||mouseHeld)return
    mouseHeld=true
    if(!reload){if(rounds[mode].charge)charging=time;else pending=true}
  })
  on(window,'mouseup',e=>{
    if(e.button===2)focus=false
    if(e.button===0&&mouseHeld){mouseHeld=blockHeld=false;releasePulse()}
  })
  const trigger=controls.querySelector('button.main')
  on(trigger,'pointerdown',e=>{if(e.pointerType==='touch')thumb={id:e.pointerId,x:e.clientX,y:e.clientY}})
  on(trigger,'pointermove',e=>{
    if(thumb?.id!==e.pointerId)return
    turn(e.clientX-thumb.x,e.clientY-thumb.y,true);thumb.x=e.clientX;thumb.y=e.clientY
  })
  for(const type of ['pointerup','pointercancel','lostpointercapture'])on(trigger,type,()=>{thumb=null})
  on(canvas,'pointerdown',e=>{
    if(e.pointerType==='mouse'||over||suspended||drag||e.button===1)return
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,travel:0}
    if(!jet.active&&e.button===0&&rounds[mode].charge&&!reload&&charging==null){drag.pulse=true;charging=time}
    try{canvas.setPointerCapture(e.pointerId)}catch{}
  })
  on(canvas,'pointermove',e=>{
    if(drag?.id!==e.pointerId)return
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    drag.travel+=Math.hypot(dx,dy);drag.x=e.clientX;drag.y=e.clientY
    if(drag.pulse&&drag.travel>=6){drag.pulse=false;cancelFire()}
    turn(dx,dy,true)
  })
  on(canvas,'pointerup',e=>{
    if(drag?.id!==e.pointerId)return
    if(drag.travel<6&&e.button===0&&!reload&&!over){
      if(drag.pulse)releasePulse()
      else if(!rounds[mode].charge)pending=true
    }
    drag=null
  })
  for(const event of ['pointercancel','lostpointercapture'])on(canvas,event,()=>{if(drag?.pulse)cancelFire();drag=null})
  function aim(){
    const portrait=camera.aspect<.83,foot=vehicle==='foot'
    const distance=foot?(portrait?4.95:4.75):portrait?11.6:10.1
    const zoom=focus?(portrait?51:42):portrait?69:59
    if(camera.fov!==zoom){camera.fov=zoom;camera.updateProjectionMatrix()}
    const motion=!reduced&&state.cameraMotion!==false
    const kick=motion?recoil*(focus?.091:.155):0
    const rise=clamp(elevation+kick+shock*.007*Math.sin(time*63),-1.08,1.24)
    const c=Math.cos(yaw),s=Math.sin(yaw),ce=Math.cos(rise),se=Math.sin(rise)
    ray.direction.set(s*ce,se,-c*ce);right.set(c,0,s);up.set(-s*se,ce,c*se)
    pivot.set(pos.x,pos.y+1.62,pos.z)
    backRay.origin.copy(pivot)
    backRay.direction.copy(ray.direction).multiplyScalar(-distance-kick*6)
      .addScaledVector(right,(foot?(portrait?.55:.91):0)+shock*.041*Math.sin(time*76))
      .addScaledVector(up,(foot?.55:2.45)+shock*.065*Math.sin(time*49))
    const reach=backRay.direction.length();backRay.direction.normalize()
    const back=map.collision.rayIntersect(backRay)
    backRay.at(back?clamp(back.distance-.22,.08,reach):reach,camera.position)
    camera.position.y=Math.max(camera.position.y,map.surface(camera.position.x,camera.position.z)+.24)
    camera.rotation.set(rise,-yaw,shock*.006*Math.sin(time*56),'YXZ');camera.updateMatrixWorld()
    // Start the central ray at the player's depth. An obstruction behind the
    // player must not steal the shot when the shoulder camera is pushed in.
    const depth=ray.origin.subVectors(pivot,camera.position).dot(ray.direction)
    ray.origin.copy(camera.position).addScaledVector(ray.direction,Math.max(0,depth))
  }
  function fire(){
    const weapon=jet.active?airWeapons[mode]:rounds[mode]
    const muzzle=jet.active?(mode===2?jet.rocketMuzzle:jet.muzzle):vehicle==='tank'?tank.muzzle:hand.muzzle
    if(!flight.launch(ray,muzzle,weapon,energy,jet.active?jet.position:pivot))return
    if(jet.active&&mode===2)jet.cyclePod()
    reload=weapon.wait;charge.max=reload;stagger=weapon.kick*(weapon.charge ? .6+.4*energy : 1)
    flashAt=time;fireKind=jet.active?3-mode:mode
    sound?.('fire',fireKind)
    bystanders?.alarm(jet.active?jet.position:pos)
  }
  function detonate(s){
    const p=s.end,water=s.land&&wet(p.x,p.z)&&s.id==null
    let wood=false
    if(!water){
      const radius=1.9+s.power*.45
      if(Array.isArray(s.id))wood=map.fell(s.id,s.line)
      for(const tree of flight.nearby(p,p,radius)){
        if(tree[2]<2||p.y>tree[2]+1)continue
        if(tree===s.id||Math.hypot(tree[0]-p.x,tree[1]-p.z)>radius)continue
        if(map.fell(tree,s.line))wood=true
      }
    }
    const prop=props.breakAt(s.id,p,pos)
    if(!water)props.blast(p,s.power)
    if(prop)guide.revision=-1
    const b=map.strike(s.id,p,s.power)
    if(!water){
      const collapse=b&&b.hits===b.limit
      shake(p,(collapse?1.07:b ? .55 : .32)*(.88+s.power*.26))
      hitUntil=time+(collapse ? .37 : .18)
      marker.classList.toggle('heavy',!!b&&b.hits>=b.limit*.75)
    }
    effects.impact(p,{wood,road:s.land&&s.id==null,water,power:s.power,id:s.id})
    if(prop)effects.lower(s.id,Math.max(0,p.y-ground(p.x,p.z)-.16))
    sound?.(water?'water':wood?'wood':'impact',s.power,p)
    if(!water)bystanders?.impact(p,s.power,map.collision)
    if(b)note(b.hits>=b.limit?'结构倒塌':`结构受损 ${percent(b)}%`)
    else if(prop)note(s.id.startsWith('car:')?'车辆损毁':'物件破碎')
    else if(wood)note('树木倒下')
    else if(s.land&&!water)note('地面破损')
    if(!water&&++damage>=3&&alertAt===Infinity)alertAt=time+12
  }
  const running=()=>keys.has('ShiftLeft')||keys.has('ShiftRight')
  function drive(dt){
    const stick=pad.stick,c=Math.cos(yaw),s=Math.sin(yaw)
    const foot=vehicle==='foot'
    const slow=effects.pits.some(p=>Math.hypot(p.x-pos.x,p.z-pos.z)<p.r)
    const speed=foot?(slow?2.4:running()?7.6:4.1):slow?4.7:running()?15:10
    velocity.x=damp(velocity.x,(c*stick.x-s*stick.z)*speed,foot?15:7,dt)
    velocity.z=damp(velocity.z,(s*stick.x+c*stick.z)*speed,foot?15:7,dt)
    const v=velocity.length()
    if(!foot&&v>.15){
      const turn=Math.atan2(velocity.x,-velocity.z)-heading
      heading+=clamp(Math.atan2(Math.sin(turn),Math.cos(turn)),-3.6*dt,3.6*dt)
    }
    const n=Math.max(1,Math.ceil(v*dt/.32)),ox=pos.x,oz=pos.z
    obstacle.radius=foot?.335:1.1
    for(let i=0;i<n;i++){
      let x=pos.x+velocity.x*dt/n,z=pos.z+velocity.z*dt/n
      if(!canStep(pos.x,pos.z,x,z)||jet.blocks(x,z)||map.flooded(x,z))break
      const y=ground(x,z)
      if(foot){
        obstacle.start.set(x,y+.36,z);obstacle.end.set(x,y+1.38,z)
      }else{
        const dx=Math.sin(heading)*.92,dz=-Math.cos(heading)*.92
        obstacle.start.set(x-dx,y+1.14,z-dz);obstacle.end.set(x+dx,y+1.14,z+dz)
      }
      const hit=map.collision.capsuleIntersect(obstacle)
      if(hit){x+=hit.normal.x*hit.depth;z+=hit.normal.z*hit.depth}
      if(!canStep(pos.x,pos.z,x,z)||jet.blocks(x,z)||map.flooded(x,z))break
      pos.set(x,ground(x,z),z)
    }
    const moved=Math.hypot(pos.x-ox,pos.z-oz)
    if(foot){
      const speed=dt?moved/dt:0
      phase+=gaitPhase(moved,speed)
      hero.root.rotation.y=-yaw
      hero.animate?.(time,phase,speed,false,0,false,false,false,ground,{forward:-stick.z,lateral:stick.x})
      hand.pose(yaw,elevation,recoil,time,chargeLevel())
      return
    }
    distance+=moved
    tank.place(pos,heading,distance,yaw-heading,false,elevation)
    tank.muzzle.parent.position.z=recoil
    cannonRecoil(recoil)
    hull.set('tank',pos,heading,velocity)
  }
  function view(){
    access()
    text(el('output'),score())
    text(el('header small'),alertAt===Infinity?'模拟中':time<alertAt?`保安将在 ${Math.ceil(alertAt-time)} 秒后出动`:jet.active?'空中避险中':'保安追捕中')
    if(guide.revision!==map.fallen.size||map.falling.size||!guide.ray.equals(ray)){
      const hit=trace(ray,true)
      guide.ray.copy(ray);guide.point.copy(hit.point);guide.id=hit.id;guide.land=hit.land;guide.revision=map.fallen.size
    }
    // The ball's sight is a direction. Its first bounce can redirect it before this wall.
    const direct=rounds[mode].kind!=='bounce',locked=direct&&guide.id!=null
    sight.classList.toggle('locked',locked)
    const structure=locked&&map.damage.get(guide.id)
    marker.hidden=time>=hitUntil
    integrity.hidden=!structure||map.fallen.has(guide.id)
    if(!integrity.hidden){
      const damage=percent(structure)
      integrity.firstChild.style.width=damage+'%';integrity.classList.toggle('critical',damage>=75)
    }
    sight.style.scale=String(1+recoil*.88)
    const caption=jet.active?jet.landed?'已着陆':jet.blocked?'请移至空地':`${jet.landing?'降落中':'离地'} ${Math.ceil(jet.altitude)} m`:
      structure?`受损 ${percent(structure)}%`:locked?'已锁定':direct&&guide.land?'地面':''
    text(el('.dm-charge span'),charging!=null?`蓄力 ${Math.round(chargeLevel()*100)}%`:jet.active&&(jet.landed||jet.blocked)?caption:time<expires?report:caption)
    charge.value=charging!=null?charge.max*chargeLevel():Math.max(0,charge.max-reload)
  }
  function update(t,elapsed){
    if(over||disposed||suspended)return
    const dt=Math.min(.08,elapsed);time+=dt;reload=Math.max(0,reload-dt)
    const elapsedKick=time-flashAt,release=fireKind===0?.36:fireKind===2?.16:.29
    recoil=elapsedKick>=release?0:stagger*Math.min(1,elapsedKick/.033)*(1-elapsedKick/release)**1.55
    shock=shock<.009?0:shock*Math.exp(-dt*7.4)
    yaw+=(+keys.has('KeyE')-+keys.has('KeyQ'))*dt*1.9
    elevation=clamp(elevation+(+keys.has('PageUp')-+keys.has('PageDown'))*dt*.75,-1.05,1.16)
    state.yaw=yaw
    if(jet.active){
      const down=pad.held('descend')||running()||keys.has('KeyC')
      const approach=jet.landing
      jet.update(dt,pad.stick,yaw,elevation,pad.held('boost'),+pad.held('ascend')-Number(down))
      if(approach&&jet.blocked)note('无法降落，请移至空地')
      jet.view();jet.aim(ray)
    }
    else{
      if(shore.recover(pos,vehicle==='tank',heading)){
        velocity.setScalar(0);clearInput();pad.show(true);hull.clear();note('桥面中断，已返回岸边',3)
      }
      drive(dt);if(over)return
      if(vehicle==='tank')tank.animate(time)
      aim()
    }
    cases.update(dt,vehicle,jet.active?jet.position:pos,jet.active&&jet.landed,jet.active?jet.altitude:0)
    map.update(dt);flight.update(dt)
    if(!reload){
      const held=!blockHeld&&(mouseHeld||pad.held('fire'))
      if(pending||held&&!rounds[mode].charge)fire()
      else if(held&&charging==null)charging=time
    }
    pending=false;energy=0
    bystanders?.update(t,dt);view();effects.update(dt,camera)
    if(time>=alertAt){
      const chase=pursuit.update(t,dt,{pos,yaw,hull,mode:vehicle==='tank'?'car':'walk',hour:state.hour,
        flightPosition:state.flightPosition},Math.min(3,1+Math.floor(damage/8)))
      if(chase.caught)stop('已被保安拦下')
    }
  }
  function dispose(){
    if(disposed)return
    alertAt=Infinity;damage=0
    disposed=true;confirmation.dispose();cases.dispose();look.dispose();events.abort();pad.dispose();panel.remove();pursuit.reset();bystanders?.dispose()
    if(suspended){phone?.close();state.paused=false}
    delete state.specialRound;delete state.brokenFixtures;delete state.flightPosition
    props.dispose(start);map.reset();effects.dispose();jet.dispose();hand.dispose()
    tank.dispose();group.removeFromParent();hero.root.visible=true
    for(const a of parked)a.root.visible=true
    flight.dispose()
  }
  restart();aim();view()
  return {own:true,pause:()=>request('pause'),get skyPosition(){return jet.active?jet.position:pos},
    stage:{map,effects,tank,rounds,airWeapons,jet,hand,props,get phase(){return over?'over':'play'}},update,dispose}
}
