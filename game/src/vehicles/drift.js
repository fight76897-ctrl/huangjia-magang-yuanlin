// What a slide looks, sounds and pays like: tyre smoke, skid marks, a squeal, and
// a gauge that turns drifting into nitro. motion.js decides when the car drifts.
import * as T from 'three'
import {sparks} from '../gameplay/missions/mission-scene.js'
import './drift.css'

const FILL=2.6,HOLD=2,KICK_AFTER=.75,MARKS=900
const smokeColours=[0xf1f1f1,0xdcdcdc,0xc9c9c9]

export function createDrift({scene,state,hero,ui,flames}){
  const smoke=sparks(scene,260,1.05,false),marks=skidMarks(scene),body=new T.Vector3()
  let charge=0,stock=0,held=0,kick=0,emitAt=0,clock=0,shown='',wasDrifting=false

  const game=document.querySelector('#game'),gauge=document.createElement('div')
  gauge.id='nitroGauge';gauge.hidden=true
  gauge.innerHTML='<b>氮气</b><span class="nitro-bar"><i></i></span><span class="nitro-stock"><em></em><em></em></span><small></small>'
  game.append(gauge)
  const fill=gauge.querySelector('i'),pips=[...gauge.querySelectorAll('em')],hint=gauge.querySelector('small')

  // Rear wheels of a ride standing at "position" and facing "heading".
  function wheels(position,heading,mode,run){
    const back=mode==='car'?1.12:.62,side=mode==='car'?.7:0,s=Math.sin(heading),c=Math.cos(heading)
    for(const k of side?[1,-1]:[0]){
      body.set(position.x-s*back+c*side*k,position.y,position.z+c*back+s*side*k)
      run(body,k)
    }
  }
  function slide(key,position,heading,mode,puff){
    wheels(position,heading,mode,(at,k)=>{
      marks.lay(key,k,at,mode==='car'?.17:.1,clock)
      if(puff)smoke.emit(at.x+(Math.random()-.5)*.25,at.y+.14,at.z+(Math.random()-.5)*.25,
        (Math.random()-.5)*1.1,.35+Math.random()*.5,(Math.random()-.5)*1.1,smokeColours[Math.random()*3|0],.55+Math.random()*.45,-.5)
    })
  }
  function burn(position,heading,mode){
    const back=mode==='car'?1.8:.9
    flames.emit(position.x-Math.sin(heading)*back,position.y+.32,position.z+Math.cos(heading)*back,
      (Math.random()-.5)*2,Math.random()*1.4,(Math.random()-.5)*2,Math.random()<.5?0x66ccff:0xffb14d,.42,-1)
  }

  const riding=()=>(state.mode==='car'||state.mode==='scooter')&&!state.tank&&!state.ride
  const touch=()=>document.body.classList.contains('hud-touch')
  function paint(boost){
    const drive=state.racing&&riding()&&!state.inside
    const text=boost>0?'喷射中':stock?(touch()?'点闪电按钮喷射':'按 N 喷射'):charge>.02?'':
      touch()?'刹车加摇杆漂移':'按住空格加 A/D 漂移'
    const next=`${drive}|${stock}|${Math.round((boost>0?boost/3:charge)*50)}|${text}|${boost>0}`
    if(next===shown)return
    shown=next
    gauge.hidden=!drive
    fill.style.width=Math.min(100,(boost>0?boost/3:charge)*100)+'%'
    gauge.classList.toggle('burning',boost>0)
    pips.forEach((p,i)=>p.classList.toggle('full',i<stock))
    hint.textContent=text
  }

  function reset(){
    charge=stock=held=kick=0
    gauge.hidden=true;shown='';wasDrifting=false;marks.cut('self')
    fill.style.width='0%';hint.textContent='';gauge.classList.remove('burning')
    for(const pip of pips)pip.classList.remove('full')
  }
  return {
    reset,
    get stock(){return state.racing?stock:0},
    // A short push for a drift that was held long enough.
    get kicking(){return !!state.racing&&riding()&&kick>0},
    take(){
      if(!state.racing||!stock||!riding()||state.hold)return false
      stock--;return true
    },
    update(dt,speed,boost){
      clock+=dt
      const on=riding()&&!!state.drift?.on&&speed>2.5
      if(!state.racing&&(stock||kick||held||charge||!gauge.hidden))reset()
      if(on&&state.racing&&!state.hold){
        held+=dt
        charge+=dt*Math.min(1.25,Math.abs(state.drift.slip)/.42)*Math.min(1,speed/8)/FILL
        if(charge>=1){
          if(stock<HOLD){stock++;charge-=1;ui.chime(880,.2,.08,1320)}else charge=1
        }
      }
      if(on){
        emitAt-=dt
        const puff=emitAt<=0
        if(puff)emitAt=.035
        slide('self',hero.root.position,-hero.root.rotation.y,state.mode,puff)
        ui.audio.squeal?.(Math.min(1,Math.abs(state.drift.slip)*speed/5.5))
      }else{
        if(wasDrifting){
          if(state.racing&&held>=KICK_AFTER&&riding()&&speed>3){kick=.8;ui.chime(520,.22,.08,940)}
          held=0;marks.cut('self')
        }
      }
      wasDrifting=on
      if(kick>0){kick=Math.max(0,kick-dt);if(riding())burn(hero.root.position,-hero.root.rotation.y,state.mode)}
      smoke.update(dt)
      if(state.racing)paint(boost)
    },
    // Friends' rides, told by their own game that they are sliding or burning.
    effects:{
      drift(position,heading,mode){slide(position,position,heading,mode,Math.random()<.45)},
      nitro(position,heading,mode){burn(position,heading,mode)}
    }
  }
}

// Dark strips left on the road. One ring of quads, the oldest overwritten first.
function skidMarks(scene){
  const data=new Float32Array(MARKS*18),geometry=new T.BufferGeometry(),attribute=new T.BufferAttribute(data,3)
  geometry.setAttribute('position',attribute)
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({color:0x141414,transparent:true,opacity:.42,depthWrite:false,
    side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4}))
  mesh.name='SkidMarks';mesh.frustumCulled=false;scene.add(mesh)
  const trails=new Map()
  let next=0
  function cut(key){trails.delete(key)}
  function lay(key,wheel,at,width,now){
    let trail=trails.get(key)
    if(!trail){trail=new Map();trails.set(key,trail)}
    const last=trail.get(wheel)
    const dx=last?at.x-last.x:0,dz=last?at.z-last.z:0,length=Math.hypot(dx,dz)
    // Too short to draw yet; a long or late jump starts a fresh strip.
    if(last&&now-last.time<.3&&length<.16)return
    const y=at.y+.022
    if(last&&now-last.time<.3&&length<1.6){
      const nx=-dz/length*width/2,nz=dx/length*width/2,a=last,i=next*18
      next=(next+1)%MARKS
      data.set([a.x+nx,a.y,a.z+nz,a.x-nx,a.y,a.z-nz,at.x+nx,y,at.z+nz,
        a.x-nx,a.y,a.z-nz,at.x-nx,y,at.z-nz,at.x+nx,y,at.z+nz],i)
      attribute.needsUpdate=true
    }
    trail.set(wheel,{x:at.x,y,z:at.z,time:now})
    if(trails.size>24)trails.delete(trails.keys().next().value)
  }
  return {lay,cut}
}
