import './overview.css'
import * as T from 'three'
import {Capsule} from 'three/addons/math/Capsule.js'
import {createElement,Layers,Tags,CloudSun,X,Plus,Minus,Focus,LocateFixed,Navigation,MapPin,MapPinCheck,
  Drone,Orbit,Footprints,ChevronRight,Building2,Scan,EyeOff,Search} from 'lucide'
import {boundary,limits,ground,walkable,wet,civicObstacle,footprints,insideBlock,tower,scenicPoints,canStep,stairApproach} from '../../world/map/layout.js'
import {polygonShape} from '../../world/buildings/blocks.js'
import {buildingLabels,buildingMatch,searchable} from '../ui/building-labels.js'
import {guide} from '../../world/map/guide.js'
import {measureLabels,labelLayout,paintLabel} from '../../world/map/landmark-layout.js'
import {weatherPresets} from '../lighting/sky.js'
import {setWeather} from '../weather/environment.js'

const {clamp,lerp,damp,smoothstep}=T.MathUtils
const rad=Math.PI/180,tau=Math.PI*2
const usage={office:'行政办公',library:'图书阅览与自习',class:'教学与研讨',lab:'实验教学',gym:'体育活动',
  dorm:'学生住宿',staff:'教职工住宿',food:'校园餐饮',shop:'购物与餐饮',clinic:'医疗服务',tower:'校史与观景',hall:'会议与报告',rotunda:'会议与展览'}
const points=[...buildingLabels.map(({name,site,anchor,terms})=>({name,site,anchor,terms,...sitePoint(site)})),
  ...guide.filter(p=>p.site===null&&p.number!==17).map(p=>({...p,site:null,name:p.short+(p.part||'')})),
  ...scenicPoints.filter(p=>['deyue','hongqiao','mudan','westSteps'].includes(p.key)).map(p=>({...p,x:p.point[0],z:p.point[1]})),
  {key:'lake',name:'景湖',anchor:[91,1,-464],x:44,z:-464}]
function sitePoint(site){
  const {x,z}=stairApproach(site.id)||site
  return {key:`site-${site.id}`,x,z,yaw:site.yaw}
}
const priority=['site-1','site-22','01','site-0','30','site-24','site-7','site-2','site-3','lake','site-9','16e','site-40','site-23','site-14','deyue','site-12','site-41']
points.sort((a,b)=>(priority.indexOf(a.key)+1||100)-(priority.indexOf(b.key)+1||100))

// The camera tracks ground coordinates, height, depression angle and heading.
const view=(x,z,h,tilt=55,yaw=0)=>({x,z,h,tilt,yaw})

// Reuse the playable terrain and collision octree. A footprint also excludes hollow
// shells whose perimeter walls alone would otherwise allow a landing inside.
function landingCheck(world){
  const body=new Capsule(new T.Vector3(),new T.Vector3(),.38)
  const offsets=Array.from({length:8},(_,i)=>[Math.cos(i*tau/8),Math.sin(i*tau/8)])
  function safe(x,z){
    if(!Number.isFinite(x+z)||!walkable(x,z)||wet(x,z)||civicObstacle(x,z,.4)||Math.hypot(x-tower[0],z-tower[1])<9)return false
    if(footprints.some(b=>insideBlock(b,x,z)))return false
    const y=ground(x,z)
    if(!Number.isFinite(y))return false
    for(const [dx,dz] of offsets){
      const a=x+.55*dx,b=z+.55*dz
      if(wet(a,b)||!canStep(x,z,a,b)||Math.abs(ground(a,b)-y)>.19)return false
    }
    body.start.set(x,y+.4,z);body.end.set(x,y+1.47,z)
    return !world.capsuleIntersect(body)
  }
  function nearby(x,z){
    if(safe(x,z))return {x,z}
    for(let radius=1;radius<=14;radius++)for(let i=0;i<radius*6;i++){
      const a=i*tau/(radius*6),u=x+radius*Math.cos(a),v=z+radius*Math.sin(a)
      if(safe(u,v))return {x:u,z:v}
    }
  }
  return {safe,nearby}
}

function interfaceLayer(){
  const root=document.createElement('section'),$=id=>root.querySelector('#ov-'+id)
  root.id='ov-stage';root.setAttribute('aria-label','上帝视角')
  const btn=(id,title,text='')=>`<button id="ov-${id}" type="button" aria-label="${title}" title="${title}">${text}</button>`
  root.innerHTML=`<div id="ov-labels"></div><div id="ov-marker" hidden></div>
    <div class="ov-top">
      <div class="ov-bar ov-brand">${btn('home','全校总览')}<div><strong>顺德校区</strong><output id="ov-meters"></output></div>${btn('search','查找建筑与地标')}</div>
      <div class="ov-bar ov-tools">${btn('drone','无人机自由飞行','<span>无人机</span>')}${btn('tags','建筑与地标')}${btn('light','时间与天气')}</div>
      ${btn('close','返回漫游')}</div>
    <section id="ov-panel" hidden><div class="ov-line"><strong id="ov-title"></strong>${btn('dismiss','收起')}</div>
      <div id="ov-directory"><input type="search" id="ov-query" placeholder="建筑、地标" aria-label="搜索建筑与地标"><div id="ov-results"></div></div>
      <div id="ov-info"><p id="ov-meta"></p><details id="ov-rooms"><summary></summary><ul></ul></details>
        <div class="ov-line">${btn('fly','飞向此处','飞近')}${btn('orbit','环绕观看','环绕')}${btn('arrive','选择附近落点','落地')}</div></div>
      <div id="ov-atmosphere"><label>时间 <output id="ov-clock"></output><input id="ov-hour" type="range" min="0" max="1439"></label>
        <label>天气<select id="ov-weather">${weatherPresets.map(({label},i)=>`<option value="${i}">${label}</option>`).join('')}</select></label></div>
      <div id="ov-confirm"><p id="ov-message" role="status"></p>${btn('land','确认降落','确认降落')}</div>
    </section>
    <div class="ov-bar ov-zoom">${btn('in','放大')}${btn('out','缩小')}${btn('angle','垂直俯视或鸟瞰','<span></span>')}<input id="ov-tilt" type="range" min="30" max="90" aria-label="俯视角度"></div>
    <div class="ov-bottom"><div class="ov-bar ov-position">${btn('north','正北朝上')}${btn('me','定位人物')}${btn('ground','选择中心落点')}</div>
      <div id="ov-scale"></div></div>`
  const icon=type=>createElement(type,{'aria-hidden':'true'})
  for(const [id,type] of Object.entries({home:Layers,search:Search,drone:Drone,tags:Tags,light:CloudSun,close:X,dismiss:X,
    fly:Focus,orbit:Orbit,arrive:Footprints,land:MapPinCheck,in:Plus,out:Minus,angle:Scan,north:Navigation,me:LocateFixed,
    ground:MapPin}))$(id).prepend(icon(type))
  return {root,$,icon}
}

export function overview({state,renderer,scene,camera,hero,world,clear,travel,sites,launch}){
  const {root,$,icon}=interfaceLayer(),canvas=renderer.domElement,landing=landingCheck(world)
  const keys=new Set(),pointers=new Map(),ray=new T.Raycaster(),ndc=new T.Vector2(),v=new T.Vector3()
  const now=view(0,0,1),goal={...now},velocity=new T.Vector2(),angles=new T.Euler(0,0,0,'YXZ')
  const fields=Object.keys(now),labels=[],proxies=[],fine=[],floor=new T.Plane(new T.Vector3(0,1,0),0)
  const marker=$('marker'),panel=$('panel')
  let session,start,selected,spot,transition,dirty=true,showTags=true,lastTap,pane,fit=false
  const altitude=()=>{
    const portrait=camera.aspect<.85
    return Math.max((portrait?limits.d:limits.w)/camera.aspect,portrait?limits.w:limits.d)*.59/Math.tan(25*rad)
  }
  const home=()=>camera.aspect<.85?view(limits.x,limits.z,altitude(),82,Math.PI/2):view(limits.x,limits.z+25,altitude(),77)
  const shortest=a=>Math.atan2(Math.sin(a),Math.cos(a))
  const pinMaterial=new T.MeshBasicMaterial({color:0xffcd61,transparent:true,opacity:.3,depthWrite:false,side:T.DoubleSide})
  const backdrop=new T.Mesh(new T.PlaneGeometry(36000,36000).rotateX(-Math.PI/2),new T.ShaderMaterial({
    uniforms:{tint:{value:new T.Color()},dusk:{value:0}},
    vertexShader:`varying vec3 p;
      void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader:`varying vec3 p;
      uniform vec3 tint;uniform float dusk;
      void main(){
        vec2 cell=p.xz/100.;
        vec2 edge=abs(fract(cell-.5)-.5)/fwidth(cell);
        float grid=1.-smoothstep(.0,.9,min(edge.x,edge.y));
        float depth=clamp(1.-cameraPosition.y/length(p-cameraPosition),0.,1.);
        vec3 sky=mix(tint,vec3(1.,.49,.19),dusk*depth);
        gl_FragColor=vec4(sky*(.84+depth*.78)+grid*.023,1.);
        #include <colorspace_fragment>
      }`
  }))
  backdrop.position.y=-4.05
  const border=new T.LineLoop(new T.BufferGeometry().setFromPoints(boundary.map(([x,z])=>new T.Vector3(x,.22,z))),new T.LineBasicMaterial({color:0xeafacb,transparent:true,opacity:.7}))
  const overlay=new T.Group()
  overlay.add(backdrop,border)

  function build(){
    for(const p of points){
      const btn=document.createElement('button')
      btn.textContent=p.name;btn.className='ov-pin';btn.dataset.key=p.key;btn.hidden=true
      btn.onclick=()=>select(p);$('labels').append(btn)
      labels.push({btn,p,anchor:new T.Vector3(...p.anchor)})
      if(!p.site)continue
      const site=sites[p.site.id]
      btn.dataset.site=site.id
      // Low-cost pick volumes retain courtyard holes and remain pickable with labels off.
      let geometry
      if(site.id===22)geometry=new T.CylinderGeometry(4,10,46,12).translate(tower[0],23,tower[1])
      else if(site.id===44)geometry=new T.BoxGeometry(22,10,14).translate(p.anchor[0],5,p.anchor[2])
      else geometry=new T.ExtrudeGeometry(polygonShape(site.block),{depth:Math.max(p.anchor[1],site.block.levels*3.4),bevelEnabled:false}).rotateX(-Math.PI/2)
      const mesh=new T.Mesh(geometry,pinMaterial)
      mesh.userData.point=p;mesh.visible=false;proxies.push(mesh);overlay.add(mesh)
    }
    for(const m of scene.children){
      if(!m.isMesh||m.isInstancedMesh||!m.visible||!m.matrixAutoUpdate||m.isReflector)continue
      if(!m.geometry.boundingSphere)m.geometry.computeBoundingSphere()
      const size=m.geometry.boundingSphere.radius*m.scale.length()
      if(size>0&&size<3&&m.material?.isMeshLambertMaterial)fine.push({m,size})
    }
  }

  function show(id,title){
    pane=id;panel.hidden=!id;root.dataset.panel=id||'';dirty=true
    for(const section of ['directory','info','atmosphere','confirm'])$(section).hidden=id!==section
    for(const [btn,name] of [['search','directory'],['light','atmosphere']])$(btn).setAttribute('aria-expanded',id===name)
    for(const mesh of proxies)mesh.visible=id==='info'&&mesh.userData.point===selected
    marker.hidden=true
    if(id){$('title').textContent=title;panel.scrollTop=0}
  }
  $('dismiss').onclick=()=>show(null)
  $('close').onclick=close
  $('drone').onclick=()=>{close();launch()}
  $('search').onclick=()=>{
    if(pane==='directory')return show(null)
    show('directory','校园地点');$('query').value='';search();$('query').focus()
  }
  function search(){
    const text=searchable($('query').value),list=$('results')
    list.replaceChildren()
    for(const p of points){
      if(text&&!(p.site?buildingMatch(p,text):searchable(p.name+(p.aliases||'')).includes(text)))continue
      const row=document.createElement('button')
      row.append(icon(p.site?Building2:MapPin),p.name,icon(ChevronRight));list.append(row)
      row.onclick=()=>{select(p);fly()}
    }
    if(!list.childElementCount)list.textContent='没有匹配的地点'
  }
  $('query').oninput=search
  $('tags').onclick=()=>{
    showTags=!showTags;$('tags').setAttribute('aria-pressed',showTags);$('tags').replaceChildren(icon(showTags?Tags:EyeOff));dirty=true
  }
  $('light').onclick=()=>show(pane==='atmosphere'?null:'atmosphere','时间与天气')
  $('hour').oninput=()=>{
    if(state.blockGuestClock?.()){
      $('hour').value=Math.floor(state.hour*60);return
    }
    state.syncClock=false;state.timeScale=0;state.hour=$('hour').value/60
  }
  $('weather').onchange=()=>setWeather(state,+$('weather').value)

  function select(p){
    selected=p;show('info',p.name)
    const site=p.site,rooms=$('rooms')
    $('meta').textContent=site?`${usage[site.type]} · ${site.block?.levels??10} 层`:p.category||'校园景观'
    rooms.hidden=!site?.rooms?.length;rooms.open=false
    if(!rooms.hidden){
      rooms.querySelector('summary').textContent=`可进入房间（${site.rooms.length}）`
      rooms.querySelector('ul').replaceChildren(...site.rooms.map(name=>{
        const li=document.createElement('li');li.textContent=name;return li
      }))
    }
    for(const item of labels)item.btn.classList.toggle('ov-selected',item.p===p)
  }
  function framing(){
    const [x,y,z]=selected.anchor,box=selected.site?.block?.box
    const h=box?Math.max(68,box.w*.82,box.d*.88):Math.max(58,y*1.9)
    return view(x,z,h/Math.min(1,camera.aspect*1.45),51,selected.yaw||0)
  }
  function fly(){moveTo(framing())}
  $('fly').onclick=fly
  $('orbit').onclick=()=>{close();launch(selected.anchor)}
  $('arrive').onclick=()=>choose(selected.x,selected.z,selected)
  $('ground').onclick=()=>choose(now.x,now.z)
  function choose(x,z,p){
    show('confirm',p?.name||'选择落点')
    const candidate=p?landing.nearby(x,z):landing.safe(x,z)?{x,z}:null
    spot=candidate&&{...candidate,yaw:p?.yaw??now.yaw,name:p?.name||'自选落点'}
    $('land').hidden=!spot
    $('message').textContent=spot?'落点安全，确认后将人物移至标记处。':'这里无法安全降落，请选择开阔的地面。'
    if(spot){
      marker.replaceChildren(icon(MapPinCheck));marker.hidden=false
      moveTo(view(spot.x,spot.z,Math.min(100,Math.max(45,now.h)),67,now.yaw))
    }
  }
  $('land').onclick=()=>{
    if(!spot||!landing.safe(spot.x,spot.z)){
      $('message').textContent='落点已被占用，请重新选择。';$('land').hidden=true;return
    }
    const destination=spot
    close();travel(destination)
  }

  function moveTo(destination,full=false){
    fit=full;velocity.set(0,0)
    const distance=Math.hypot(destination.x-now.x,destination.z-now.z,destination.h-now.h)
    transition={from:{...now},time:0,duration:clamp(.65+distance/710,.8,2.2)}
    Object.assign(goal,destination,{yaw:now.yaw+shortest(destination.yaw-now.yaw)})
  }
  $('home').onclick=()=>{show(null);moveTo(home(),true)}
  $('me').onclick=()=>{
    show(null)
    const {x,z}=state.inside?.site||state.pos
    moveTo(view(x,z,86,65,state.yaw))
  }
  function manual(){
    fit=false
    if(transition){transition=null;Object.assign(goal,now)}
  }
  function zoom(factor){
    manual();goal.h=clamp(goal.h*factor,3,Math.max(2200,altitude()*1.16))
  }
  $('in').onclick=()=>zoom(.68);$('out').onclick=()=>zoom(1/.68)
  $('angle').onclick=()=>{manual();goal.tilt=goal.tilt<89?90:45}
  $('tilt').oninput=e=>{manual();goal.tilt=+e.target.value}
  $('north').onclick=()=>{manual();goal.yaw+=shortest(Math.PI-goal.yaw)}

  function pick(x,y,double){
    ndc.set(x/innerWidth*2-1,1-y/innerHeight*2);ray.setFromCamera(ndc,camera)
    const hit=ray.intersectObjects(proxies,false)[0]
    if(hit)return select(hit.object.userData.point)
    if(!double){show(null);return}
    if(!ray.ray.intersectPlane(floor,v))return
    const obstacle=world.rayIntersect(ray.ray)
    if(obstacle&&obstacle.position.y>.7&&obstacle.distance<camera.position.distanceTo(v)-.4){
      show('confirm','选择落点');$('land').hidden=true;$('message').textContent='此处有遮挡，请选择开阔地面。';return
    }
    choose(v.x,v.z)
  }
  function pan(dx,dy){
    const step=2*now.h*Math.tan(camera.fov*rad/2)/(innerHeight*Math.sin(now.tilt*rad))
    const c=Math.cos(now.yaw),s=Math.sin(now.yaw),z=dy/Math.sin(now.tilt*rad)
    goal.x-=step*(c*dx-s*z);goal.z-=step*(s*dx+c*z)
  }
  function gesture(){
    const [a,b]=pointers.values()
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),angle:Math.atan2(a.y-b.y,a.x-b.x)}
  }
  function pointer(e){
    e.stopImmediatePropagation()
    const id=e.pointerId,x=e.clientX,y=e.clientY,p=pointers.get(id)
    if(e.type==='pointerdown'){
      if(pointers.size>=2)return
      document.activeElement?.blur();canvas.setPointerCapture(id)
      if(pointers.size)for(const other of pointers.values())other.tap=false
      pointers.set(id,{x,y,button:e.button,tap:!pointers.size&&!e.button,dist:0})
    }else if(p&&e.type==='pointermove'){
      const dx=x-p.x,dy=y-p.y,before=pointers.size===2&&gesture()
      p.dist+=Math.hypot(dx,dy);p.x=x;p.y=y
      if(!before&&p.dist<4)return
      p.tap=false;manual()
      if(before){
        const after=gesture()
        zoom(before.d/after.d);goal.yaw-=shortest(after.angle-before.angle)
        pan(after.x-before.x,after.y-before.y)
      }else if(p.button===2){
        goal.yaw-=dx*.006;goal.tilt=clamp(goal.tilt+dy*.21,30,90)
      }else pan(dx,dy)
    }else if(p){
      pointers.delete(id)
      if(p.tap&&e.type==='pointerup'){
        const double=lastTap&&e.timeStamp-lastTap.time<420&&Math.hypot(x-lastTap.x,y-lastTap.y)<20
        lastTap=double?null:{x,y,time:e.timeStamp};pick(x,y,double)
      }
    }
  }
  function keyboard(e){
    if(e.type==='keyup'){keys.delete(e.code);return}
    if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return
    e.stopImmediatePropagation()
    if(e.code==='Escape'||e.code==='KeyH'&&e.target!==$('query')){
      e.preventDefault();if(!e.repeat)close();return
    }
    if(e.target===$('query')||e.target.matches?.('select,input')&&e.code.startsWith('Arrow'))return
    if(['KeyA','KeyD','KeyS','KeyW','KeyE','KeyQ','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight'].includes(e.code)){
      e.preventDefault();keys.add(e.code)
    }
  }
  function reset(){keys.clear();pointers.clear();velocity.set(0,0);lastTap=null}
  function resize(){
    measureLabels(labels);dirty=true
    if(fit)moveTo(home(),true)
  }
  function open(){
    if(session)return true
    if(!labels.length)build()
    clear();reset();session=new AbortController()
    const environment={}
    for(const key of ['hour','timeScale','syncClock','weather','wind','rain','fog','night'])environment[key]=state[key]
    start={pos:camera.position.clone(),rotation:camera.quaternion.clone(),order:camera.rotation.order,visible:hero.root.visible,
      fov:camera.fov,near:camera.near,far:camera.far,environment}
    state.aerial=true;scene.add(overlay)
    $('drone').disabled=$('orbit').disabled=!!state.inside||!launch
    document.body.classList.add('ov-active');document.body.append(root)
    $('tags').setAttribute('aria-pressed',showTags)
    selected=null;spot=null;fit=false;show(null);resize()
    for(const item of labels)item.btn.classList.remove('ov-selected')
    const origin=state.inside?.site||state.pos
    Object.assign(now,view(origin.x,origin.z,Math.max(3,state.inside?72:camera.position.y),47,state.inside?0:state.yaw))
    moveTo(home(),true);transition.intro=true;transition.duration=1.85
    const options={signal:session.signal,capture:true}
    for(const type of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,pointer,options)
    canvas.addEventListener('contextmenu',e=>e.preventDefault(),options)
    canvas.addEventListener('wheel',e=>{
      e.preventDefault();e.stopImmediatePropagation();zoom(Math.exp(clamp(e.deltaY*(e.deltaMode?18:1),-380,380)*.00165))
    },{...options,passive:false})
    window.addEventListener('keydown',keyboard,options);window.addEventListener('keyup',keyboard,options)
    window.addEventListener('blur',reset,{signal:session.signal});window.addEventListener('resize',resize,{signal:session.signal})
    return true
  }
  function close(){
    if(!session)return
    session.abort();session=null;reset();clear();transition=null
    // Host updates received during the flight supersede the entry snapshot.
    if(state.isClockGuest?.())for(const key of ['hour','timeScale','syncClock','night'])delete start.environment[key]
    state.aerial=false;Object.assign(state,start.environment)
    camera.position.copy(start.pos);camera.rotation.order=start.order;camera.quaternion.copy(start.rotation)
    camera.fov=start.fov;camera.near=start.near;camera.far=start.far;camera.updateProjectionMatrix();camera.updateMatrixWorld()
    hero.root.visible=start.visible;overlay.removeFromParent();root.remove();document.body.classList.remove('ov-active')
  }

  const key=code=>Number(keys.has(code))
  function advance(dt){
    const x=key('KeyD')-key('KeyA'),z=key('KeyS')-key('KeyW'),up=key('KeyE')-key('KeyQ')
    const rotate=key('ArrowRight')-key('ArrowLeft'),tilt=key('ArrowUp')-key('ArrowDown')
    if(x||z||rotate||tilt)manual()
    const speed=key('ShiftLeft')||key('ShiftRight')?214:now.h<15?8:now.h<65?20:now.h<210?50:128
    if(up)zoom(Math.exp(up*dt*clamp(speed/now.h,.52,2.4)))
    const c=Math.cos(now.yaw),s=Math.sin(now.yaw),rate=speed/Math.max(1,Math.hypot(x,z))
    velocity.x=damp(velocity.x,(x*c-z*s)*rate,10,dt);velocity.y=damp(velocity.y,(x*s+z*c)*rate,10,dt)
    goal.x+=velocity.x*dt;goal.z+=velocity.y*dt;goal.yaw+=rotate*dt*1.55;goal.tilt=clamp(goal.tilt+tilt*dt*42,30,90)
    goal.x=clamp(goal.x,limits.left,limits.right);goal.z=clamp(goal.z,limits.top,limits.bottom)
    if(transition){
      transition.time+=dt
      const k=smoothstep(transition.time,0,transition.duration)
      for(const field of fields)now[field]=lerp(transition.from[field],goal[field],k)
      if(k===1)transition=null
      return
    }
    for(const field of fields){
      now[field]=damp(now[field],goal[field],13,dt)
      if(Math.abs(now[field]-goal[field])<.00001)now[field]=goal[field]
    }
  }

  const lastView=new T.Matrix4(),blocked=root.querySelectorAll('.ov-bar,#ov-close,#ov-panel,#ov-scale')
  const altitudeText=$('meters'),angleText=$('angle').querySelector('span'),needle=$('north').firstChild
  const scale=$('scale'),slider=$('tilt')
  function paint(){
    if(pane==='atmosphere'){
      const minutes=Math.floor(state.hour*60)
      $('hour').value=minutes;$('weather').value=state.weather
      $('clock').value=[Math.floor(minutes/60),minutes%60].map(n=>String(n).padStart(2,'0')).join(':')
    }
    if(!dirty&&lastView.equals(camera.matrixWorld))return
    lastView.copy(camera.matrixWorld);dirty=false
    const w=innerWidth,h=innerHeight
    altitudeText.value=`${Math.round(camera.position.y)} m`
    angleText.textContent=Math.round(now.tilt)+'°';slider.value=now.tilt
    // North (+Z) sits at 180° minus the heading, clockwise; the icon already points at 45°.
    needle.style.transform=`rotate(${135-now.yaw/rad}deg)`
    const meters=2*now.h*Math.tan(camera.fov*rad/2)/(h*Math.sin(now.tilt*rad))
    const unit=10**Math.floor(Math.log10(95*meters)),length=[5,2,1].find(n=>unit*n<=95*meters)*unit
    scale.textContent=length+' m';scale.style.width=length/meters+'px'
    if(!marker.hidden){
      v.set(spot.x,ground(spot.x,spot.z),spot.z).project(camera)
      marker.style.transform=`translate(${(1+v.x)*w/2}px,${(1-v.y)*h/2}px) translate(-50%,-100%)`
    }
    const obstacles=Array.from(blocked,b=>b.getBoundingClientRect()).filter(r=>r.width)
    const place=labelLayout(w,h,obstacles,[],w<600?42:65)
    const limit=showTags&&!transition?.intro?clamp(Math.floor(w*h/52500),5,18):0
    let count=0
    function project(item){
      if(count>=limit||!marker.hidden)return null
      v.copy(item.anchor).project(camera)
      if(v.z< -1||v.z>1||Math.abs(v.x)>1||Math.abs(v.y)>1)return null
      const pos=place((v.x+1)*w/2,(1-v.y)*h/2,item.w,item.h)
      if(pos)count++
      return pos
    }
    const focus=pane==='info'&&labels.find(item=>item.p===selected)
    if(focus)paintLabel(focus,project(focus))
    for(const item of labels)if(item!==focus)paintLabel(item,project(item))
  }
  $('rooms').ontoggle=()=>{dirty=true}
  const hidden=[],day=new T.Color(0x395764),late=new T.Color(0x573e51),night=new T.Color(0x142d3a)
  function render(dt){
    if(!session)return
    advance(clamp(dt,0,.12))
    const tilt=now.tilt*rad,d=now.h/Math.tan(tilt)
    const x=now.x-d*Math.sin(now.yaw),z=now.z+d*Math.cos(now.yaw)
    const height=Math.max(now.h,ground(x,z)+2.4)
    camera.position.set(x,height,z)
    camera.quaternion.setFromEuler(angles.set(-tilt,-now.yaw,0))
    let k=1
    if(transition?.intro&&!state.inside){
      k=smoothstep(transition.time,0,transition.duration*.65)
      camera.position.lerp(start.pos,1-k);camera.quaternion.slerp(start.rotation,1-k)
    }
    camera.fov=lerp(start.fov,50,k);camera.near=Math.max(.075,camera.position.y*.021)
    camera.far=Math.max(2500,now.h*6);camera.updateProjectionMatrix();camera.updateMatrixWorld()
    const wide=smoothstep(camera.position.y,155,450)
    border.visible=backdrop.visible=wide>0
    border.material.opacity=wide*.73
    const dusk=smoothstep(Math.abs(state.hour-12),4,6),uniforms=backdrop.material.uniforms
    uniforms.dusk.value=dusk*(1-(state.night||0))
    uniforms.tint.value.copy(day).lerp(late,dusk).lerp(night,state.night||0)
    const saved=scene.background
    scene.background=uniforms.tint.value
    hero.root.visible=!state.tank&&!state.lookout&&(!transition?.intro||k>.1||start.visible)
    // The tree batches already use Three.LOD. Skip subpixel standalone trim only.
    const cutoff=wide*now.h/innerHeight
    if(cutoff)for(const {m,size} of fine)if(m.visible&&size<cutoff){hidden.push(m);m.visible=false}
    try{renderer.render(scene,camera)}finally{
      scene.background=saved;hero.root.visible=start.visible
      for(const m of hidden)m.visible=true
      hidden.length=0
    }
    paint()
  }
  return {open,close,render,get active(){return !!session}}
}
