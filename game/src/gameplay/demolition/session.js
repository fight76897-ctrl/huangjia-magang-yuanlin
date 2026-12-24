// A single-player overlay on the existing campus. No garage, wallet, quest or
// multiplayer state is used for this vehicle or its simulated damage.
import * as T from 'three'
import {Capsule} from 'three/addons/math/Capsule.js'
import {createElement,RotateCcw,LogOut,ShieldAlert} from 'lucide'
import {campusTank} from '../../vehicles/car/campus-tank.js'
import {vehicleHull} from '../../physics/collision/vehicle-hull.js'
import {canStep,ground,wet} from '../../world/map/layout.js'
import {courtPad} from '../sports/court/court-pad.js'
import {structures} from './structures.js'
import {debris} from './effects.js'
import {projectiles} from './projectiles.js'
import './session.css'

export const rounds=[
  {name:'坦克炮',kind:'shell',power:1,speed:69,wait:.92,color:0xffad36,kick:.24,tail:3.4,width:1.15},
  {name:'火箭弹',kind:'rocket',power:2,speed:45,wait:1.65,color:0xff6236,kick:.3,tail:5.6,width:1.6},
  {name:'速射炮',kind:'dart',power:1,speed:96,wait:.48,color:0x83f6ff,kick:.12,tail:4.5,width:.68},
  {name:'弹跳球炮',kind:'bounce',power:1,speed:42,wait:1.05,color:0x7dff69,kick:.17,tail:1.9,width:1.15},
  {name:'脉冲炮',kind:'pulse',power:3,speed:84,wait:1.28,color:0xc79aff,kick:.28,tail:2.8,width:1.55,charge:.9},
  {name:'分裂弹',kind:'split',power:1,speed:56,wait:1.55,color:0xff65a6,kick:.22,tail:2.6,width:.92}
]
const {clamp,damp}=T.MathUtils
const text=(node,s)=>{if(node.textContent!==s)node.textContent=s}
const percent=b=>Math.min(100,Math.round(100*b.hits/b.limit))

export function demolition({state,hero,camera,scene,world,finish,sound,bystanders},{trees,pursuit,small,actors}){
  const parked=actors.filter(a=>a.root?.visible&&!pursuit.guards.includes(a))
  for(const a of parked)a.root.visible=false
  const group=new T.Group();group.name='DemolitionRound';scene.add(group)
  const tank=campusTank(group),effects=debris(group,small),map=structures(scene,world,effects,sound)
  const start=state.pos.clone(),initial=state.yaw,pos=state.pos,velocity=new T.Vector3(),hull=vehicleHull()
  const canvas=document.querySelector('#scene'),events=new AbortController(),keys=new Set()
  const on=(target,event,fn,capture=false)=>target.addEventListener(event,fn,{signal:events.signal,capture})
  const panel=document.createElement('section');panel.id='demolitionHud'
  panel.innerHTML=`<header><div><b>特殊模式</b><span>虚拟模拟</span></div><output></output><small></small></header>
    <nav><button title='重新开始' aria-label='重新开始'></button><button title='退出特殊模式' aria-label='退出特殊模式'></button></nav>
    <div class='dm-sight'><i></i><i></i><i></i><i></i></div>
    <div class='dm-charge'><b></b><progress max='1' value='1'></progress><span></span></div>
    <div class='dm-end' hidden><section><h2></h2><p></p><button>重新开始</button><button>返回校园</button></section></div>`
  document.body.append(panel)
  const el=s=>panel.querySelector(s),end=el('.dm-end'),sight=el('.dm-sight'),charge=el('progress')
  const [again,exit,retry,back]=panel.querySelectorAll('button')
  again.append(createElement(RotateCcw));exit.append(createElement(LogOut));el('header b').prepend(createElement(ShieldAlert))
  const pad=courtPad([{id:'fire',name:'开炮',key:'X',code:['KeyX','Space'],main:true},
    {id:'swap',name:'切换',key:'R',code:['KeyR']}],{hint:{keys:'',touch:''}})
  const controls=document.querySelector('#courtPad')
  controls.classList.add('demolition')
  const flight=projectiles(group,map,trees,detonate,bystanders?.contact),{trace}=flight
  const ray=new T.Ray(),viewRay=new T.Raycaster(),target=new T.Vector3(),projected=new T.Vector3()
  const obstacle=new Capsule(new T.Vector3(),new T.Vector3(),1.1)
  const guide={ray:new T.Ray(),point:new T.Vector3(),revision:-1}
  let yaw=initial,elevation=.1,heading=yaw,distance=0,mode=0,time=0,reload=0,recoil=0,damage=0,alertAt=Infinity,drag=null
  let report='',expires=0,over=false,disposed=false,pending=false
  const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches
  let charging=null,energy=0,blockHeld=false
  const chargeLevel=()=>charging==null?0:clamp((time-charging)/rounds[mode].charge,0,1)
  function cancelFire(){pending=false;charging=null;energy=0}
  function releasePulse(){
    if(charging==null||over)return
    energy=chargeLevel();charging=null;pending=true
  }
  function note(message,seconds=2){report=message;expires=time+seconds}
  function select(i){
    if(over||!Number.isInteger(i)||i<0||i>=rounds.length)return
    cancelFire();blockHeld=pad.held('fire');drag=null
    mode=i;panel.dataset.weapon=String(i);text(el('.dm-charge b'),rounds[i].name)
  }
  on(panel,'dm-select',e=>select(e.detail))
  function score(){return `受损 ${map.damage.size}　倒塌 ${map.fallen.size-map.timber.size}　倒树 ${map.timber.size}`}
  function stop(reason){
    if(over)return
    over=true;keys.clear();drag=null;cancelFire();pad.show(false);end.hidden=false
    text(el('h2'),reason);text(el('.dm-end p'),score());retry.focus({preventScroll:true})
  }
  function restart(){
    map.reset();effects.reset();pursuit.reset();bystanders?.reset();keys.clear();drag=null
    flight.reset();guide.revision=-1;pad.show(false)
    pos.copy(start);velocity.setScalar(0);yaw=heading=state.yaw=initial;elevation=.1
    time=reload=recoil=distance=damage=expires=0;over=pending=false;alertAt=Infinity
    hero.root.visible=false;end.hidden=true;pad.show(true);select(0);hull.clear();tank.stop()
    tank.place(pos,heading);document.activeElement?.blur()
  }
  again.onclick=retry.onclick=restart;back.onclick=exit.onclick=finish
  pad.listen(id=>{
    if(over)return
    if(id==='swap')select((mode+1)%rounds.length)
    else if(!reload&&!drag?.pulse){if(rounds[mode].charge)charging=time;else pending=true}
  },id=>{if(id==='fire'){blockHeld=false;if(!drag?.pulse)releasePulse()}})
  // courtPad treats a cancelled pointer as a release. Discard the pending shot first.
  for(const event of ['pointercancel','lostpointercapture'])on(controls.querySelector('button.main'),event,()=>{
    if(pad.held('fire')&&!drag?.pulse)cancelFire()
  },true)
  on(window,'keydown',e=>{
    if(over||e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return
    keys.add(e.code)
    if(!e.repeat&&/^Digit[1-6]$/.test(e.code))select(Number(e.code.at(-1))-1)
  })
  on(window,'keyup',e=>keys.delete(e.code))
  on(window,'blur',()=>{keys.clear();drag=null;cancelFire()})
  on(canvas,'pointerdown',e=>{
    if(over||drag||e.button===1)return
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,travel:0}
    if(e.button===0&&rounds[mode].charge&&!reload&&charging==null){drag.pulse=true;charging=time}
    try{canvas.setPointerCapture(e.pointerId)}catch{}
  })
  on(canvas,'pointermove',e=>{
    if(drag?.id!==e.pointerId)return
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y,k=e.pointerType==='mouse'?.0045:.006
    drag.travel+=Math.hypot(dx,dy);drag.x=e.clientX;drag.y=e.clientY
    if(drag.pulse&&drag.travel>=6){drag.pulse=false;cancelFire()}
    yaw+=dx*k;elevation=clamp(elevation-dy*k*.68,-.35,.78)
  })
  on(canvas,'pointerup',e=>{
    if(drag?.id!==e.pointerId)return
    if(drag.travel<6&&e.button===0&&!reload&&!over){
      const rect=canvas.getBoundingClientRect()
      viewRay.setFromCamera({x:(e.clientX-rect.left)/rect.width*2-1,y:1-(e.clientY-rect.top)/rect.height*2},camera)
      const q=trace(viewRay.ray,true).point
      const x=q.x-pos.x,z=q.z-pos.z
      yaw=Math.atan2(x,-z);elevation=clamp(Math.atan2(q.y-pos.y-1.62,Math.hypot(x,z)),-.35,.78)
      if(drag.pulse)releasePulse()
      else if(!rounds[mode].charge)pending=true
    }
    drag=null
  })
  for(const event of ['pointercancel','lostpointercapture'])on(canvas,event,()=>{if(drag?.pulse)cancelFire();drag=null})
  function aim(){
    ray.origin.set(pos.x,pos.y+1.62,pos.z)
    ray.direction.set(Math.sin(yaw)*Math.cos(elevation),Math.sin(elevation),-Math.cos(yaw)*Math.cos(elevation))
  }
  function fire(){
    const weapon=rounds[mode]
    if(!flight.launch(ray,tank.muzzle,weapon,energy))return
    reload=weapon.wait;charge.max=reload;recoil=weapon.kick*(weapon.charge ? .6+.4*energy : 1)
    sound?.('fire',mode)
    bystanders?.alarm(pos)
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
    const b=map.strike(s.id,p,s.power)
    effects.impact(p,{wood,road:s.land&&s.id==null,water,power:s.power,id:s.id})
    sound?.(water?'water':wood?'wood':'impact',s.power,p)
    if(!water)bystanders?.impact(p,s.power)
    if(b)note(b.hits>=b.limit?'结构倒塌':`结构受损 ${percent(b)}%`)
    else if(wood)note('树木倒下')
    else if(s.land&&!water)note('地面破损')
    if(!water&&++damage>=3&&alertAt===Infinity)alertAt=time+12
  }
  function drive(dt){
    const stick=pad.stick,c=Math.cos(yaw),s=Math.sin(yaw)
    const slow=effects.pits.some(p=>Math.hypot(p.x-pos.x,p.z-pos.z)<p.r)
    const speed=slow?4.7:keys.has('ShiftLeft')||keys.has('ShiftRight')?15:10
    velocity.x=damp(velocity.x,(c*stick.x-s*stick.z)*speed,7,dt)
    velocity.z=damp(velocity.z,(s*stick.x+c*stick.z)*speed,7,dt)
    const v=velocity.length()
    if(v>.15){
      const turn=Math.atan2(velocity.x,-velocity.z)-heading
      heading+=clamp(Math.atan2(Math.sin(turn),Math.cos(turn)),-3.6*dt,3.6*dt)
    }
    const n=Math.max(1,Math.ceil(v*dt/.32)),ox=pos.x,oz=pos.z
    for(let i=0;i<n;i++){
      let x=pos.x+velocity.x*dt/n,z=pos.z+velocity.z*dt/n
      if(!canStep(pos.x,pos.z,x,z))break
      const y=ground(x,z)+1.14,dx=Math.sin(heading)*.92,dz=-Math.cos(heading)*.92
      obstacle.start.set(x-dx,y,z-dz);obstacle.end.set(x+dx,y,z+dz)
      const hit=map.collision.capsuleIntersect(obstacle)
      if(hit){x+=hit.normal.x*hit.depth;z+=hit.normal.z*hit.depth}
      if(!canStep(pos.x,pos.z,x,z))break
      pos.set(x,ground(x,z),z)
    }
    if(map.flooded(pos.x,pos.z)){stop('桥面坍塌，本局结束');return}
    distance+=Math.hypot(pos.x-ox,pos.z-oz)
    tank.place(pos,heading,distance,yaw-heading,false,elevation)
    tank.muzzle.parent.position.z=recoil
    hull.set('tank',pos,heading,velocity)
  }
  function view(){
    const portrait=camera.aspect<.83,d=portrait?11.6:10.1,zoom=portrait?69:59
    if(camera.fov!==zoom){camera.fov=zoom;camera.updateProjectionMatrix()}
    const pitch=.11-elevation*.5
    viewRay.ray.origin.set(pos.x,pos.y+2.15,pos.z)
    viewRay.ray.direction.set(-Math.sin(yaw),Math.max(.09,.25+pitch),Math.cos(yaw)).normalize()
    const back=map.collision.rayIntersect(viewRay.ray)
    viewRay.ray.at(back?Math.max(.5,Math.min(d,back.distance-.3)):d,camera.position)
    ray.at(29,target);target.y-=1.75;camera.lookAt(target)
    if(!reduced)camera.rotateX(recoil*.034)
    camera.updateMatrixWorld()
    if(guide.revision!==map.fallen.size||map.falling.size||!guide.ray.equals(ray)){
      const hit=trace(ray,true)
      guide.ray.copy(ray);guide.point.copy(hit.point);guide.id=hit.id;guide.land=hit.land;guide.revision=map.fallen.size
    }
    projected.copy(guide.point).project(camera)
    sight.style.left=`${clamp((1+projected.x)*50,3,97)}%`;sight.style.top=`${clamp((1-projected.y)*50,8,90)}%`
    // The ball's sight is a direction. Its first bounce can redirect it before this wall.
    const direct=rounds[mode].kind!=='bounce',locked=direct&&guide.id!=null
    sight.classList.toggle('locked',locked)
    const structure=locked&&map.damage.get(guide.id)
    const caption=structure?`受损 ${percent(structure)}%`:locked?'已锁定':direct&&guide.land?'地面':''
    text(el('.dm-charge span'),charging!=null?`蓄力 ${Math.round(chargeLevel()*100)}%`:time<expires?report:caption)
    charge.value=charging!=null?charge.max*chargeLevel():Math.max(0,charge.max-reload)
    text(el('output'),score())
    text(el('header small'),alertAt===Infinity?'模拟中':time<alertAt?`保安将在 ${Math.ceil(alertAt-time)} 秒后出动`:'保安追捕中')
  }
  function update(t,elapsed){
    if(over||disposed)return
    const dt=Math.min(.08,elapsed);time+=dt;reload=Math.max(0,reload-dt);recoil=Math.max(0,recoil-dt)
    yaw+=(+keys.has('KeyE')-+keys.has('KeyQ'))*dt*1.9
    elevation=clamp(elevation+(+keys.has('PageUp')-+keys.has('PageDown'))*dt*.75,-.35,.78)
    state.yaw=yaw;drive(dt);if(over)return
    tank.animate(time);aim()
    map.update(dt);flight.update(dt)
    if(!reload){
      const held=!blockHeld&&pad.held('fire')
      if(pending||held&&!rounds[mode].charge)fire()
      else if(held&&charging==null)charging=time
    }
    pending=false;energy=0
    bystanders?.update(t,dt);view();effects.update(dt,camera)
    if(time>=alertAt){
      const chase=pursuit.update(t,dt,{pos,yaw,hull,mode:'car',hour:state.hour},Math.min(3,1+Math.floor(damage/8)))
      if(chase.caught)stop('已被保安拦下')
    }
  }
  function dispose(){
    if(disposed)return
    disposed=true;events.abort();pad.dispose();panel.remove();pursuit.reset();bystanders?.dispose();map.reset();effects.dispose()
    tank.dispose();group.removeFromParent();hero.root.visible=true
    for(const a of parked)a.root.visible=true
    flight.dispose()
  }
  restart();aim();view()
  return {own:true,stage:{map,effects,tank,rounds,get phase(){return over?'over':'play'}},update,dispose}
}
