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
import './session.css'

const rounds=[
  {name:'坦克炮',power:1,speed:69,wait:.92,color:0xffad36},
  {name:'火箭弹',power:2,speed:45,wait:1.65,color:0xff6236},
  {name:'速射炮',power:1,speed:96,wait:.48,color:0x83f6ff}
]
const {clamp,damp}=T.MathUtils
const text=(node,s)=>{if(node.textContent!==s)node.textContent=s}

export function demolition({state,hero,camera,scene,world,finish},{trees,pursuit,small,actors}){
  const parked=actors.filter(a=>a.root?.visible&&!pursuit.guards.includes(a))
  for(const a of parked)a.root.visible=false
  const group=new T.Group();group.name='DemolitionRound';scene.add(group)
  const tank=campusTank(group),effects=debris(group,small),map=structures(scene,world,effects)
  const start=state.pos.clone(),initial=state.yaw,pos=state.pos,velocity=new T.Vector3(),hull=vehicleHull()
  const canvas=document.querySelector('#scene'),events=new AbortController(),keys=new Set()
  const on=(target,event,fn)=>target.addEventListener(event,fn,{signal:events.signal})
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
  document.querySelector('#courtPad').classList.add('demolition')
  const shellGeometry=new T.SphereGeometry(.19,10,7),trailGeometry=new T.CylinderGeometry(.07,.15,1,7).rotateX(Math.PI/2)
  const shots=Array.from({length:8},()=>{
    const body=new T.Mesh(shellGeometry,new T.MeshBasicMaterial()),trail=new T.Mesh(trailGeometry,new T.MeshBasicMaterial({transparent:true,opacity:.73,depthWrite:false}))
    group.add(body,trail);body.visible=trail.visible=false
    return {body,trail,origin:new T.Vector3(),line:new T.Vector3(),end:new T.Vector3()}
  })
  const ray=new T.Ray(),viewRay=new T.Raycaster(),probe=new T.Vector3(),target=new T.Vector3(),projected=new T.Vector3()
  const obstacle=new Capsule(new T.Vector3(),new T.Vector3(),1.1),treeBox=new T.Box3(),treeBall=new T.Sphere()
  let yaw=initial,elevation=.1,heading=yaw,distance=0,mode=0,time=0,reload=0,recoil=0,damage=0,alertAt=Infinity,drag=null
  let report='',expires=0,over=false,disposed=false,pending=false
  const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches
  const shotPoint=new T.Vector3()
  function note(message,seconds=2){report=message;expires=time+seconds}
  function select(i){mode=i;text(el('.dm-charge b'),rounds[i].name)}
  function score(){return `受损 ${map.damage.size}　倒塌 ${map.fallen.size-map.timber.size}　倒树 ${map.timber.size}`}
  function stop(reason){
    if(over)return
    over=true;keys.clear();drag=null;pad.show(false);end.hidden=false
    text(el('h2'),reason);text(el('.dm-end p'),score());retry.focus({preventScroll:true})
  }
  function restart(){
    map.reset();effects.reset();pursuit.reset();keys.clear();drag=null
    for(const s of shots)s.body.visible=s.trail.visible=false
    pos.copy(start);velocity.setScalar(0);yaw=heading=state.yaw=initial;elevation=.1
    time=reload=recoil=distance=damage=expires=0;over=pending=false;alertAt=Infinity
    hero.root.visible=false;end.hidden=true;pad.show(true);select(0);hull.clear();tank.stop()
    tank.place(pos,heading);document.activeElement?.blur()
  }
  again.onclick=retry.onclick=restart;back.onclick=exit.onclick=finish
  pad.listen(id=>{
    if(over)return
    if(id==='swap')select((mode+1)%rounds.length)
    else if(!reload)pending=true
  },()=>{})
  on(window,'keydown',e=>{
    if(over||e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return
    keys.add(e.code)
    if(/^Digit[123]$/.test(e.code))select(Number(e.code.at(-1))-1)
  })
  on(window,'keyup',e=>keys.delete(e.code))
  on(window,'blur',()=>{keys.clear();drag=null;pending=false})
  on(canvas,'pointerdown',e=>{
    if(over||drag||e.button===1)return
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,travel:0}
    try{canvas.setPointerCapture(e.pointerId)}catch{}
  })
  on(canvas,'pointermove',e=>{
    if(drag?.id!==e.pointerId)return
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y,k=e.pointerType==='mouse'?.0045:.006
    drag.travel+=Math.hypot(dx,dy);drag.x=e.clientX;drag.y=e.clientY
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
      pending=true
    }
    drag=null
  })
  for(const event of ['pointercancel','lostpointercapture'])on(canvas,event,()=>{drag=null})

  // The swept shot is independent of render cadence. Leaves are a soft target,
  // so only test their canopy for firing, not for every camera update.
  function trace(line,foliage){
    const hit=map.collision.rayIntersect(line)
    let length=hit?Math.min(210,hit.distance):210,id=hit&&hit.distance<=210?hit.triangle.structure:null,land=false
    if(line.direction.y<.08)for(let d=.45;d<length;d+=1){
      line.at(d,probe)
      if(probe.y>map.surface(probe.x,probe.z))continue
      length=d;id=map.bridgeAt(probe.x,probe.z);land=true;break
    }
    if(foliage)for(const tree of trees){
      const [x,z,h]=tree
      if(h<2||map.fallen.has(tree)||Math.abs(x-line.origin.x)>length+6||Math.abs(z-line.origin.z)>length+6)continue
      treeBox.min.set(x-.38,0,z-.38);treeBox.max.set(x+.38,h*.66,z+.38)
      treeBall.center.set(x,h*.72,z);treeBall.radius=h*.225
      if(line.intersectBox(treeBox,probe)||line.intersectSphere(treeBall,probe)){
        const l=probe.distanceTo(line.origin)
        if(l<length){length=l;id=tree;land=false}
      }
    }
    const point=line.at(length,shotPoint)
    if(land)point.y=map.surface(point.x,point.z)
    return {point,id,land,length}
  }
  function aim(){
    ray.origin.set(pos.x,pos.y+1.62,pos.z)
    ray.direction.set(Math.sin(yaw)*Math.cos(elevation),Math.sin(elevation),-Math.cos(yaw)*Math.cos(elevation))
  }
  function fire(){
    const s=shots.find(s=>!s.body.visible)
    if(!s)return
    const hit=trace(ray,true),weapon=rounds[mode]
    tank.muzzle.getWorldPosition(s.origin)
    if(hit.length<3.2)s.origin.copy(ray.origin)
    s.end.copy(hit.point);s.line.subVectors(s.end,s.origin);s.time=0;s.duration=Math.max(.07,s.line.length()/weapon.speed)
    s.id=hit.id;s.land=hit.land;s.power=weapon.power;s.hit=hit.length<210
    s.body.visible=s.trail.visible=true;s.body.material.color.setHex(weapon.color);s.trail.material.color.copy(s.body.material.color)
    s.body.scale.setScalar(mode===1?1.55:mode===2?.75:1);reload=weapon.wait;charge.max=reload;recoil=.24
  }
  function detonate(s){
    const p=s.end,water=s.land&&wet(p.x,p.z)&&s.id==null
    let wood=false
    if(!water){
      for(const tree of trees){
        if(tree[2]<2||p.y>tree[2]+1)continue
        if(tree!==s.id&&(Math.abs(tree[0]-p.x)>3||Math.hypot(tree[0]-p.x,tree[1]-p.z)>1.9+s.power*.45))continue
        if(map.fell(tree,s.line))wood=true
      }
    }
    const b=map.strike(s.id,p,s.power)
    effects.impact(p,{wood,road:s.land&&s.id==null,water,power:s.power,id:s.id})
    if(b)note(b.hits>=map.maxHits?'结构倒塌':`结构受损 ${b.hits*25}%`)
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
    const hit=trace(ray,false)
    projected.copy(hit.point).project(camera)
    sight.style.left=`${clamp((1+projected.x)*50,3,97)}%`;sight.style.top=`${clamp((1-projected.y)*50,8,90)}%`
    sight.classList.toggle('locked',hit.id!=null)
    const structure=map.damage.get(hit.id)
    const caption=structure?`受损 ${structure.hits*25}%`:hit.id!=null?'已锁定':hit.land?'地面':''
    text(el('.dm-charge span'),time<expires?report:caption)
    charge.value=Math.max(0,charge.max-reload)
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
    if(!reload&&(pending||pad.held('fire')))fire()
    pending=false
    for(const s of shots)if(s.body.visible){
      const f=Math.min(1,(s.time+=dt)/s.duration)
      s.body.position.lerpVectors(s.origin,s.end,f)
      s.trail.position.copy(s.body.position).addScaledVector(s.line,-.5*Math.min(.12,f))
      s.trail.scale.z=Math.min(.12,f)*s.line.length();s.trail.lookAt(s.end)
      if(f>=1){s.body.visible=s.trail.visible=false;if(s.hit)detonate(s)}
    }
    map.update(dt);view();effects.update(dt,camera)
    if(time>=alertAt){
      const chase=pursuit.update(t,dt,{pos,yaw,hull,mode:'car',hour:state.hour},Math.min(3,1+Math.floor(damage/8)))
      if(chase.caught)stop('已被保安拦下')
    }
  }
  function dispose(){
    disposed=true;events.abort();pad.dispose();panel.remove();pursuit.reset();map.reset();effects.dispose()
    tank.dispose();group.removeFromParent();hero.root.visible=true
    for(const a of parked)a.root.visible=true
    shellGeometry.dispose();trailGeometry.dispose()
    for(const s of shots){s.body.material.dispose();s.trail.material.dispose()}
  }
  restart();aim();view()
  return {own:true,stage:{map,effects,tank,get phase(){return over?'over':'play'}},update,dispose}
}
