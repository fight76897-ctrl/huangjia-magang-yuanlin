import * as T from 'three'
import {createElement,View} from 'lucide'
import {driving} from './tuning.js'
import {kmh,motionAllowed,speedFraction} from './handling.js'

const {smoke,condition}=driving

// One reusable, non-colliding exhaust plume. Stored in world space so it trails the vehicle.
function createSmoke(scene){
  const positions=new T.BufferAttribute(new Float32Array(smoke.count*3),3).setUsage(T.DynamicDrawUsage)
  const ages=new T.BufferAttribute(new Float32Array(smoke.count).fill(1),1).setUsage(T.DynamicDrawUsage)
  const geometry=new T.BufferGeometry().setAttribute('position',positions).setAttribute('age',ages)
  const material=new T.ShaderMaterial({transparent:true,depthWrite:false,
    uniforms:{opacity:{value:smoke.opacity}},
    vertexShader:`attribute float age;varying float fade;
      void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;
        gl_PointSize=clamp((78.+age*210.)/max(1.,-p.z),1.,90.);fade=1.-age;}`,
    fragmentShader:`varying float fade;uniform float opacity;
      void main(){float r=length(gl_PointCoord-vec2(.5));
        gl_FragColor=vec4(vec3(.29,.31,.32),opacity*fade*(1.-smoothstep(.05,.5,r)));}`})
  const points=new T.Points(geometry,material)
  points.name='VehicleConditionSmoke';points.frustumCulled=false;scene.add(points)
  let phase=0,cursor=0
  function hide(){
    if(!points.visible)return
    points.visible=false;ages.array.fill(1);phase=0;cursor=0
  }
  function update(dt,pos,heading,mode,quality){
    const count=quality<=1?smoke.mobile:smoke.count
    if(geometry.drawRange.count!==count){geometry.setDrawRange(0,count);cursor=0;ages.array.fill(1)}
    points.visible=true
    for(let i=0;i<count;i++){
      if(ages.getX(i)>=1)continue
      const age=Math.min(1,ages.getX(i)+dt/smoke.life)
      ages.setX(i,age);positions.setY(i,positions.getY(i)+dt*smoke.rise)
      positions.setX(i,positions.getX(i)+Math.sin(i*5+age*3)*smoke.spread*dt)
    }
    phase+=dt*count/smoke.life
    while(phase>=1){
      const offset=mode==='car'?smoke.carFront:-smoke.scooterRear
      positions.setXYZ(cursor,pos.x+Math.sin(heading)*offset,pos.y+(mode==='car'?.92:.42),pos.z-Math.cos(heading)*offset)
      ages.setX(cursor,0);cursor=(cursor+1)%count;phase--
    }
    ages.needsUpdate=positions.needsUpdate=true
  }
  return {update,hide,dispose(){points.removeFromParent();geometry.dispose();material.dispose()}}
}

export function createDriveEffects({state,scene,condition:vehicle,speed=document.getElementById('speed')}){
  const media=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
  const meter=document.createElement('span'),bar=document.createElement('i')
  meter.className='drive-wear';bar.className='drive-rate';bar.setAttribute('aria-hidden','true')
  speed.append(meter,bar);meter.hidden=bar.hidden=true
  const rearButton=document.createElement('button')
  rearButton.id='drive-rear';rearButton.className='glass';rearButton.hidden=true
  rearButton.title='按住后视';rearButton.setAttribute('aria-label',rearButton.title)
  rearButton.append(createElement(View));document.getElementById('actions').prepend(rearButton)
  rearButton.onpointerdown=e=>{e.preventDefault();rearButton.setPointerCapture(e.pointerId);state.rearView=true}
  rearButton.onpointerup=rearButton.onpointercancel=rearButton.onlostpointercapture=()=>{state.rearView=false}
  rearButton.oncontextmenu=e=>e.preventDefault()
  let plume,lastId,lastText=''
  function update(dt,heading,photographing=false){
    const id=vehicle.id
    const visible=id&&!photographing&&!state.paused&&!state.aerial&&!state.inside&&!state.activity&&
      vehicle.smoking&&motionAllowed(state,media?.matches)
    if(!visible||id!==lastId)plume?.hide()
    lastId=id
    if(visible){
      plume??=createSmoke(scene);plume.update(Math.min(dt,driving.camera.maxFrame),state.pos,heading,state.mode,state.quality)
    }
  }
  function paint(rear){
    rearButton.hidden=!vehicle.id||!!state.activity
    if(rearButton.hidden)state.rearView=false
    const visible=!!vehicle.id&&state.showSpeed&&!speed.hidden
    meter.hidden=bar.hidden=!visible
    if(!visible)return
    const health=vehicle.durability,text=(rear?'后视 · ':'')+'耐久 '+health
    if(lastText!==text){
      lastText=text;meter.textContent=text
      meter.dataset.status=health<condition.slowBelow?'critical':health<condition.smokeBelow?'warn':'good'
    }
    const label=kmh(state.speed),value=speed.querySelector('b')
    if(value.textContent!==label)value.textContent=label
    bar.style.transform=`scaleX(${speedFraction(state.mode,state.speed)})`
  }
  return {update,paint,get reduced(){return !!media?.matches},dispose(){plume?.dispose();meter.remove();bar.remove();rearButton.remove()}}
}
