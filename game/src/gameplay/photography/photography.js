import './photography.css'
import {savePhoto} from './album.js'
import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import {ground,wet,waterLevel,limits} from '../../world/map/layout.js'
import {createElement,Camera,Drone,Orbit,EyeOff,SlidersHorizontal,X,ArrowUp,ArrowDown,ChevronsUp,RotateCcw,Download,Square,ScanFace,Users,Focus,Images} from 'lucide'

const {clamp}=T.MathUtils
const defaults={exposure:0,temperature:5500,blur:0,focus:5,filter:0,timer:0,resolution:1920,player:true,npc:true,grid:false}
const flightKeys={up:['Space','KeyE'],down:['ShiftLeft','ShiftRight','KeyQ'],boost:['KeyB']}
const photoKeys={up:['KeyE'],down:['KeyQ'],boost:['ShiftLeft','ShiftRight']}
const flightCodes=new Set(Object.values(flightKeys).flat())

// The live view and the full-resolution exposure share a depth buffer and grade.
function darkroom(renderer){
  const size=new T.Vector2()
  const target=new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1)})
  const uniforms={image:{value:target.texture},depthMap:{value:target.depthTexture},
    clip:{value:new T.Vector2()},radius:{value:new T.Vector2()},focus:{value:5},
    gain:{value:new T.Vector3()},film:{value:0}}
  const quad=new FullScreenQuad(new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 vUv;
      void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 vUv;
      uniform sampler2D image,depthMap;
      uniform vec2 clip,radius;
      uniform vec3 gain;
      uniform float focus;
      uniform int film;
      vec3 sampleScene(vec2 uv,float depth){
        vec3 c=texture2D(image,uv).rgb;
        // The campus sky writes display-space color without writing depth.
        return depth==1. ? sRGBTransferEOTF(vec4(c,1.)).rgb : c;
      }
      void main(){
        float depth=texture2D(depthMap,vUv).r;
        float distanceToLens=clip.x*clip.y/mix(clip.y,clip.x,depth);
        float coc=clamp(abs(1.-focus/distanceToLens),0.,1.);
        vec3 c=sampleScene(vUv,depth);
        if(radius.y>0. && coc>.025){
          float total=1.;
          vec2 dir=vec2(1.,0.);
          for(int i=1;i<=16;i++){
            dir=mat2(-.7374,.6755,-.6755,-.7374)*dir;
            vec2 uv=vUv+dir*sqrt(float(i)/16.)*radius*coc;
            float d=texture2D(depthMap,uv).r;
            float w=d<depth-.001 ? .08 : 1.;
            c+=sampleScene(uv,d)*w;
            total+=w;
          }
          c/=total;
        }
        c=linearToOutputTexel(vec4(c*gain,1.)).rgb;
        float l=dot(c,vec3(.2126,.7152,.0722));
        if(film==1){
          float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
          c=mix(vec3(l),c,.82)*vec3(.99,.95,.87)+vec3(.04,.045,.07)+grain*.047;
        }else if(film==2){
          c=mix(c,vec3(1.14,1.,.76)*l,.61)*.9+vec3(.085,.046,.026);
        }else if(film==3){
          c=mix(vec3(l),c,.76)*vec3(.94,1.,1.025)+vec3(.085,.093,.085);
        }else if(film==4){
          c=(c-.5)*1.14+.5+mix(vec3(-.048,.037,.063),vec3(.067,.015,-.04),l);
          c*=1.-.42*dot(vUv-.5,vUv-.5);
        }
        gl_FragColor=vec4(c,1.);
      }`
  }))
  function draw(scene,camera,s){
    renderer.getDrawingBufferSize(size)
    target.setSize(size.x,size.y)
    uniforms.clip.value.set(camera.near,camera.far)
    uniforms.focus.value=s.focus
    uniforms.radius.value.set(1/camera.aspect,1).multiplyScalar(s.blur*.00013)
    uniforms.film.value=s.filter
    const warm=(s.temperature-5500)/4000
    uniforms.gain.value.set(1+.4*warm,1,1-.46*warm).multiplyScalar(2**s.exposure)
    const previous=renderer.getRenderTarget()
    try{renderer.setRenderTarget(target);renderer.render(scene,camera)}
    finally{renderer.setRenderTarget(previous)}
    quad.render(renderer)
  }
  return {draw,dispose(){target.dispose();quad.material.dispose();quad.dispose()}}
}

function controls(poses){
  const root=document.createElement('section')
  root.id='photography';root.setAttribute('aria-label','校园摄影')
  const $=id=>root.querySelector('#ph-'+id)
  const button=(id,title,text='')=>`<button type="button" id="ph-${id}" title="${title}" aria-label="${title}">${text}</button>`
  const range=(id,label,min,max,step=1)=>`<label>${label}<input id="ph-${id}" type="range" min="${min}" max="${max}" step="${step}"><output id="ph-${id}-out"></output></label>`
  const select=(id,label,options)=>`<label>${label}<select id="ph-${id}">${options.map(([v,t])=>`<option value="${v}">${t}</option>`).join('')}</select></label>`
  root.innerHTML=`<div class="ph-top">
    <div class="ph-modes">${button('flight','无人机自由飞行','无人机')}${button('photo','自由摄影','摄影')}</div>
    ${button('settings','摄影设置')}${button('hide','隐藏界面 · H')}<button id="close" title="返回漫游 · Esc" aria-label="返回漫游"></button>
  </div>
  <a id="save" hidden title="下载进入摄影时的快照" aria-label="下载进入摄影时的快照"></a>
  <div id="ph-grid" hidden></div>
  <div class="ph-flightbar">${button('orbit','环绕取景中心 · R','环绕')}<output id="ph-height"></output></div>
  <div id="ph-aim" aria-hidden="true"></div>
  <div id="ph-panel" hidden>
    <div class="ph-presets">${button('wide','广角','广角')}${button('tele','长焦','长焦')}${button('aerial','无人机起飞','起飞')}${button('reset','重置设置')}</div>
    ${range('focal','焦距',4,250,.1)}${range('fov','视野',8,110,.1)}
    ${range('blur','景深虚化',0,100)}${range('focus','对焦距离',.2,150,.1)}
    ${range('exposure','曝光',-2,2,.1)}${range('temperature','色温',2500,9500,100)}
    ${select('filter','滤镜',[[0,'原色'],[1,'底片'],[2,'复古'],[3,'日系'],[4,'电影感']])}
    ${select('pose','人物姿势',[])}
    ${select('timer','定时拍摄',[[0,'关闭'],[3,'3 秒'],[5,'5 秒'],[10,'10 秒']])}
    ${select('resolution','照片长边',[[1920,'高清 · 1920 px'],[2560,'超清 · 2560 px']])}
    <div class="ph-toggles"><label><input id="ph-player" type="checkbox">人物</label><label><input id="ph-npc" type="checkbox">NPC</label><label><input id="ph-gridOn" type="checkbox">网格</label></div>
  </div>
  <div class="ph-bottom">
    <div id="ph-stick" aria-label="移动"><span></span></div>
    <div class="ph-actions">
      <div class="ph-frames">${button('home','原始机位')}${button('selfie','自拍')}${button('group','合照')}</div>
      ${button('shutter','拍照 · P')}
    </div>
    <div class="ph-altitude">${button('boost','加速')}${button('up','上升')}${button('down','下降')}</div>
  </div>
  <output id="ph-status" role="status"></output>
  <div id="ph-review" hidden><img alt="校园留影"><output id="ph-albumStatus" role="status"></output>
    <div>${button('back','返回取景','返回取景')}${button('album','存入本机相册','存入相册')}<a id="ph-save">下载照片</a></div></div>`
  $('album').prepend(createElement(Images,{'aria-hidden':'true'}))
  root.querySelector('#close').append(createElement(X,{'aria-hidden':'true'}))
  root.querySelector('#save').append(createElement(Download,{'aria-hidden':'true'}))
  for(const [id,icon] of Object.entries({flight:Drone,orbit:Orbit,photo:Camera,settings:SlidersHorizontal,hide:EyeOff,home:Focus,selfie:ScanFace,group:Users,reset:RotateCcw,up:ArrowUp,down:ArrowDown,boost:ChevronsUp,save:Download})){
    $(id).prepend(createElement(icon,{'aria-hidden':'true'}))
  }
  $('pose').add(new Option('站立',''))
  for(const pose of poses){
    const [id,label]=Array.isArray(pose)?pose:[pose.id,pose.label]
    if(id)$('pose').add(new Option(label,id))
  }
  $('pose').parentElement.hidden=!poses.length
  return {root,$}
}

export function photography({renderer,camera,scene,state,hero,world,clear,npcs=()=>[],poses=[],getPose,setPose,onCapture}){
  const {root,$}=controls(setPose&&getPose?poses:[])
  const quick=root.querySelector('#save')
  const canvas=renderer.domElement,player=hero.root,head=player.getObjectByName('Head')
  const keys=new Set(),pointers=new Map(),holds=new Map(),stick=$('stick')
  const velocity=new T.Vector3(),wish=new T.Vector3(),joy=new T.Vector2(),portraitHead=new T.Vector3()
  const s={...defaults}
  let start,mode,lens,session,room,stickId,deadline=0,busy=false,url,poseChanged=false,portrait=false
  const pivot=new T.Vector3(),ray=new T.Ray(),vertical=new T.Vector3(0,1,0)
  let orbit=false,radius=0,azimuth=0
  function setOrbit(active,focus){
    orbit=active;velocity.setScalar(0)
    $('orbit').setAttribute('aria-pressed',String(active))
    if(!active)return
    const at=camera.position
    if(focus)pivot.copy(focus)
    else{
      ray.origin.copy(at);camera.getWorldDirection(ray.direction)
      const hit=world?.rayIntersect(ray)
      const distance=hit?.distance??(ray.direction.y<-.04?at.y/-ray.direction.y:65)
      ray.at(clamp(distance,3,450),pivot)
    }
    radius=Math.max(1.5,Math.hypot(at.x-pivot.x,at.z-pivot.z))
    azimuth=Math.atan2(at.x-pivot.x,at.z-pivot.z)
  }
  $('orbit').onclick=()=>setOrbit(!orbit)
  const reviewing=()=>!$('review').hidden
  function projection(fov){
    lens=clamp(fov,8,110)
    camera.fov=lens;camera.updateProjectionMatrix()
    const focal=$('focal'),half=camera.getFilmHeight()/2
    focal.min=half/Math.tan(55*Math.PI/180);focal.max=half/Math.tan(4*Math.PI/180)
    focal.value=camera.getFocalLength();$('fov').value=lens
    $('focal-out').value=camera.getFocalLength().toFixed(1)+' mm'
    $('fov-out').value=lens.toFixed(1)+'°'
  }
  $('fov').oninput=e=>projection(+e.target.value)
  $('focal').oninput=e=>{camera.setFocalLength(+e.target.value);projection(camera.fov)}
  const units={exposure:' EV',temperature:' K',blur:'%',focus:' m'}
  function sync(){
    for(const [key,value] of Object.entries(s)){
      const field=$(key==='grid'?'gridOn':key)
      if(typeof value==='boolean')field.checked=value
      else field.value=value
      if(key in units)$(key+'-out').value=value+units[key]
    }
    $('grid').hidden=!s.grid
    $('pose').disabled=!s.player||state.mode!=='walk'||!!state.boat||!!state.lookout
  }
  for(const key in s){
    const field=$(key==='grid'?'gridOn':key)
    field.oninput=()=>{s[key]=field.type==='checkbox'?field.checked:+field.value;sync()}
  }
  $('pose').onchange=e=>{
    const id=e.target.value||null
    if(setPose(id)===false)e.target.value=getPose()??''
    else poseChanged=true
  }
  function panel(open){
    $('panel').hidden=!open;$('settings').setAttribute('aria-expanded',open)
    root.classList.toggle('ph-edit',open)
  }
  const held=id=>holds.get(id).size>0||(mode==='flight'?flightKeys:photoKeys)[id].some(code=>keys.has(code))
  function showHolds(){
    for(const id of holds.keys())$(id).classList.toggle('ph-held',held(id))
  }
  function resetInput(){
    keys.clear();pointers.clear();stickId=null;joy.set(0,0);velocity.setScalar(0)
    stick.firstElementChild.style.transform=''
    for(const ids of holds.values())ids.clear()
    showHolds()
  }
  function frame(kind,anchor){
    resetInput();setOrbit(false)
    if(kind==='selfie'||kind==='group')open('photo')
    const target=player.getWorldPosition(new T.Vector3()),at=camera.position
    portrait=kind==='selfie'||kind==='group'
    if(kind==='home'){
      at.copy(start.pos);camera.quaternion.copy(start.rotation);projection(start.fov)
    }else if(kind==='aerial'){
      if(anchor)target.fromArray(anchor)
      else target.y+=1.4
      const range=anchor?Math.max(55,target.y*2.2):72
      at.set(0,range*.78,range).applyQuaternion(player.quaternion).add(target)
      camera.lookAt(target);projection(65);s.focus=Math.round(at.distanceTo(target))
      if(anchor)setOrbit(true,target)
    }else{
      const selfie=kind==='selfie'
      if(head)target.copy(head.getWorldPosition(portraitHead))
      else target.y+=1.56
      target.y-=selfie?.11:.56
      const d=(selfie?.89:3.65)*Math.max(1,(selfie?.66:.98)/camera.aspect)
      const offset=new T.Vector3(selfie?.1:0,selfie?.19:.48,-d).applyQuaternion(player.quaternion)
      let fov=selfie?55:52
      const world=state.inside?.world
      if(world){
        // Try nearby angles before shortening a portrait shot against a wall.
        const axis=new T.Vector3(0,1,0),ray=new T.Ray(target),ideal=offset.length()
        let best=0
        for(const angle of [0,.42,-.42,.84,-.84]){
          ray.direction.copy(offset).normalize().applyAxisAngle(axis,angle)
          const hit=world.rayIntersect(ray)
          const reach=hit?Math.min(ideal,hit.distance-.14):ideal
          if(reach>best){best=reach;at.copy(target).addScaledVector(ray.direction,best)}
          if(best===ideal)break
        }
        if(!best)at.copy(target).add(offset)
        else fov=Math.min(95,2*T.MathUtils.radToDeg(Math.atan(Math.tan(T.MathUtils.degToRad(fov/2))*ideal/best)))
      }else at.copy(target).add(offset)
      camera.lookAt(target);projection(fov)
      s.player=true;s.focus=Math.round(at.distanceTo(target)*10)/10
      if(!selfie)s.npc=true
    }
    sync();panel(false)
  }
  for(const id of ['selfie','group','home'])$(id).onclick=()=>frame(id)
  $('aerial').onclick=()=>launch()
  function launch(anchor){
    if(state.inside||!open('flight'))return false
    frame('aerial',anchor);return true
  }
  $('wide').onclick=()=>projection(86);$('tele').onclick=()=>projection(18)
  $('reset').onclick=()=>{Object.assign(s,defaults);projection(start.fov);sync()}
  $('settings').onclick=()=>panel($('panel').hidden)
  $('hide').onclick=()=>{resetInput();panel(false);root.hidden=true}
  root.querySelector('#close').onclick=close
  $('flight').onclick=()=>open('flight');$('photo').onclick=()=>open('photo')

  function cancelTimer(){
    deadline=0;$('status').value='';$('shutter').replaceChildren()
    $('shutter').title='拍照 · P';$('shutter').setAttribute('aria-label','拍照')
  }
  function shutter(){
    if(busy||reviewing())return
    if(deadline){cancelTimer();return}
    panel(false)
    deadline=performance.now()+s.timer*1000
    $('shutter').replaceChildren(createElement(Square,{'aria-hidden':'true'}))
    $('shutter').title='取消定时';$('shutter').setAttribute('aria-label','取消定时')
  }
  $('shutter').onclick=shutter
  function back(){
    $('album').onclick=null
    $('review').hidden=true;root.classList.remove('ph-reviewing')
    $('review').querySelector('img').removeAttribute('src');$('save').removeAttribute('href')
    if(url)URL.revokeObjectURL(url)
    url=null
  }
  $('back').onclick=back
  // Preserve the original instant snapshot alongside the separately staged HD shot.
  function quickShot(){
    const current=session
    canvas.toBlob(blob=>{
      if(!blob||current!==session)return
      const img=new Image()
      img.className='capture';img.alt='校园快照'
      quick.href=img.src=URL.createObjectURL(blob)
      quick.download=`南医-${Date.now()}.jpg`
      quick.prepend(img);quick.hidden=false
    },'image/jpeg',.94)
  }
  function draw(){
    const current=state.inside?.scene||scene
    const hidden=[],wasVisible=player.visible,wasHead=head?.visible
    try{
      player.visible=!state.tank&&s.player&&camera.position.distanceToSquared(head?head.getWorldPosition(wish):player.position)>.09
      if(head)head.visible=true
      if(!s.npc)for(const person of npcs()){
        const node=person?.root||person
        if(node?.visible&&node!==player){hidden.push(node);node.visible=false}
      }
      if(s.blur||s.filter||s.temperature!==5500||s.exposure){
        room??=darkroom(renderer);room.draw(current,camera,s)
      }else renderer.render(current,camera)
    }finally{
      player.visible=wasVisible
      if(head)head.visible=wasHead
      for(const node of hidden)node.visible=true
    }
  }
  function capture(){
    cancelTimer();busy=true;resetInput();$('status').value='正在生成照片'
    const current=session,size=renderer.getSize(new T.Vector2()),ratio=renderer.getPixelRatio()
    const exposure=onCapture&&camera.clone()
    const long=Math.min(s.resolution,renderer.capabilities.maxTextureSize)
    const w=Math.round(long*Math.min(camera.aspect,1)),h=Math.round(long/Math.max(camera.aspect,1))
    function complete(blob){
      if(current!==session)return
      busy=false;root.hidden=false
      $('status').value=blob?'':'拍摄失败，请降低照片分辨率后重试'
      if(!blob)return
      resetInput();panel(false)
      url=URL.createObjectURL(blob)
      $('review').querySelector('img').src=url
      const taken=Date.now(),preview=url,album=$('album'),status=$('albumStatus')
      $('save').href=url;$('save').download=`南医-${taken}.jpg`
      album.disabled=false;status.value=''
      album.onclick=async()=>{
        album.disabled=true;status.value='正在保存…'
        try{
          await savePhoto(blob,taken)
          if(url===preview)status.value='已存入本机相册'
        }catch(error){
          if(url!==preview)return
          album.disabled=false
          status.value=error?.name==='QuotaExceededError'?'存储空间不足，请下载照片。':'本机相册不可用，请下载照片。'
        }
      }
      $('review').hidden=false;root.classList.add('ph-reviewing');$('save').focus()
      onCapture?.(exposure)
    }
    // toBlob snapshots the GPU canvas synchronously. Restore before the next paint.
    try{
      renderer.setDrawingBufferSize(w,h,1);draw();canvas.toBlob(complete,'image/jpeg',.96)
    }catch{complete(null)}
    finally{renderer.setDrawingBufferSize(size.x,size.y,ratio)}
  }

  function turn(x,y){
    if(orbit){
      azimuth-=x
      camera.position.y+=y*radius
      return
    }
    camera.rotation.set(clamp(camera.rotation.x-y,-1.565,1.565),camera.rotation.y-x,0,'YXZ')
  }
  function distance(){
    const [a,b]=pointers.values()
    return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))
  }
  function pointer(e){
    e.stopImmediatePropagation()
    if(reviewing())return
    const id=e.pointerId,x=e.clientX,y=e.clientY,p=pointers.get(id)
    if(e.type==='pointerdown'){
      if(pointers.size>=2)return
      document.activeElement?.blur();canvas.setPointerCapture(id)
      if(pointers.size)for(const other of pointers.values())other.tap=false
      pointers.set(id,{x,y,tap:!pointers.size,travel:0})
    }else if(p&&e.type==='pointermove'){
      const dx=x-p.x,dy=y-p.y,span=pointers.size===2?distance():0
      p.x=x;p.y=y;p.travel+=Math.hypot(dx,dy)
      if(span)projection(lens*span/distance())
      else{
        const rate=(e.pointerType==='touch'?.006:.004)*lens/55
        turn(dx*rate,dy*rate)
      }
    }else if(p){
      pointers.delete(id)
      if(e.type==='pointerup'&&p.tap&&p.travel<6){root.hidden=false;panel(false)}
    }
  }
  function moveStick(e){
    if(stickId!==e.pointerId)return
    const box=stick.getBoundingClientRect(),radius=box.width*.31
    joy.set(e.clientX-box.left-box.width/2,e.clientY-box.top-box.height/2).divideScalar(radius).clampLength(0,1)
    stick.firstElementChild.style.transform=`translate(${joy.x*radius}px,${joy.y*radius}px)`
  }
  stick.onpointerdown=e=>{
    if(stickId!=null||e.button!==0)return
    stickId=e.pointerId;stick.setPointerCapture(stickId);moveStick(e)
  }
  stick.onpointermove=moveStick
  stick.onpointerup=stick.onpointercancel=stick.onlostpointercapture=e=>{
    if(stickId!==e.pointerId)return
    stickId=null;joy.set(0,0);stick.firstElementChild.style.transform=''
  }
  for(const id of ['up','down','boost']){
    const btn=$(id),ids=new Set()
    holds.set(id,ids)
    btn.onpointerdown=e=>{
      if(e.button!==0)return
      btn.setPointerCapture(e.pointerId);ids.add(e.pointerId);showHolds()
    }
    btn.onpointerup=btn.onpointercancel=btn.onlostpointercapture=e=>{
      if(ids.delete(e.pointerId))showHolds()
    }
  }
  function keyboard(e){
    const code=e.code
    if(e.type==='keyup'){
      if(keys.delete(code)&&flightCodes.has(code))showHolds()
      if(mode==='flight'&&code==='Space'){e.stopImmediatePropagation();e.preventDefault()}
      return
    }
    if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return
    if(code==='KeyV'&&!reviewing()){close();return}
    e.stopImmediatePropagation()
    if(code==='Escape'){
      e.preventDefault()
      if(e.repeat)return
      if(reviewing())back()
      else if(deadline)cancelTimer()
      else if(root.hidden)root.hidden=false
      else if(!$('panel').hidden)panel(false)
      else close()
      return
    }
    // Space must not activate a focused shutter (or any other button) in flight.
    if(mode==='flight'&&flightCodes.has(code)){
      e.preventDefault()
      if(!reviewing()&&!e.repeat){keys.add(code);showHolds()}
      return
    }
    if(code==='Space'&&e.repeat){e.preventDefault();return}
    if(reviewing())return
    if(e.target.matches?.('input,select')&&!code.startsWith('Key'))return
    if(code==='KeyR'&&mode==='flight'&&!state.inside){
      if(!e.repeat)setOrbit(!orbit)
      return
    }
    if(code==='KeyZ'||code==='KeyF'){
      if(!e.repeat)open(mode==='flight'?'photo':'flight')
      return
    }
    if(code==='KeyH'||code==='KeyP'||code==='Space'&&!e.target.matches?.('button')){
      e.preventDefault()
      if(e.repeat)return
      if(code==='KeyH'){
        if(root.hidden)root.hidden=false
        else $('hide').click()
      }else shutter()
    }else{
      if(code.startsWith('Arrow'))e.preventDefault()
      // A held key cannot re-enter after blur, a preset or a mode change.
      if(!e.repeat){keys.add(code);if(flightCodes.has(code))showHolds()}
    }
  }
  function open(next='photo'){
    if(!session){
      if(state.activity||state.seat||state.fall||state.aerial||document.querySelector('dialog[open]'))return false
      clear?.();resetInput()
      session=new AbortController()
      start={pos:camera.position.clone(),rotation:camera.quaternion.clone(),order:camera.rotation.order,
        fov:camera.fov,far:camera.far,pose:getPose?.(),inside:state.inside}
      camera.rotation.reorder('YXZ');camera.far=Math.max(650,start.far);projection(start.fov)
      $('pose').value=start.pose??'';poseChanged=false;portrait=false
      $('aerial').disabled=!!state.inside
      s.player=!state.lookout;s.npc=true;sync();panel(false)
      document.body.append(root);document.body.classList.add('photographing')
      const opts={signal:session.signal,capture:true}
      for(const type of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,pointer,opts)
      canvas.addEventListener('wheel',e=>{
        e.stopImmediatePropagation();e.preventDefault()
        projection(lens*Math.exp(clamp(e.deltaY,-250,250)*.0016))
      },{...opts,passive:false})
      window.addEventListener('keydown',keyboard,opts);window.addEventListener('keyup',keyboard,opts)
      window.addEventListener('blur',resetInput,opts)
      document.addEventListener('visibilitychange',()=>{if(document.hidden)resetInput()},opts)
      window.addEventListener('resize',()=>{camera.far=Math.max(650,start.far);projection(lens)},{signal:session.signal})
      start.quick=next!=='flight'
    }
    const requested=next==='flight'?'flight':'photo'
    if(mode!==requested)resetInput()
    mode=requested
    if(mode!=='flight')setOrbit(false)
    const hints=mode==='flight'?{up:'上升 · 空格 / E',down:'下降 · Shift / Q',boost:'加速 · B'}:
      {up:'上升 · E',down:'下降 · Q',boost:'加速 · Shift'}
    for(const [id,label] of Object.entries(hints)){
      $(id).title=label;$(id).setAttribute('aria-label',label)
    }
    $('orbit').disabled=!!state.inside
    root.dataset.mode=mode;root.hidden=false
    for(const id of ['flight','photo'])$(id).setAttribute('aria-pressed',id===mode)
    return true
  }
  function close(){
    if(!session)return
    session.abort();session=null;busy=false;setOrbit(false)
    cancelTimer();back();resetInput();clear?.()
    if(!quick.hidden){
      URL.revokeObjectURL(quick.href);quick.removeAttribute('href');quick.querySelector('img').remove();quick.hidden=true
    }
    document.body.classList.remove('photographing');root.remove()
    room?.dispose();room=null
    camera.position.copy(start.pos);camera.rotation.order=start.order;camera.quaternion.copy(start.rotation)
    camera.fov=start.fov;camera.far=start.far;camera.updateProjectionMatrix()
    if(poseChanged)setPose(start.pose)
  }
  const key=code=>Number(keys.has(code))
  function render(dt){
    if(!session)return
    if(state.inside!==start.inside){close();return}
    if(reviewing())return
    dt=clamp(dt,0,.1)
    if(camera.fov!==lens)projection(lens)
    const drone=mode==='flight'&&!state.inside
    const speed=state.inside?2:drone?clamp(camera.position.y*.48,14,42):3.2
    const boost=held('boost')
    const turnRate=dt*lens*.022
    turn((key('ArrowRight')-key('ArrowLeft'))*turnRate,(key('ArrowDown')-key('ArrowUp'))*turnRate)
    wish.set(key('KeyD')-key('KeyA')+joy.x,0,key('KeyS')-key('KeyW')+joy.y)
    if(!orbit){
      if(drone)wish.applyAxisAngle(vertical,camera.rotation.y)
      else wish.applyQuaternion(camera.quaternion)
    }
    wish.y+=Number(held('up'))-Number(held('down'))
    if(wish.lengthSq()>0)portrait=false
    // Keep a seated or crouching subject in frame until the photographer flies away.
    if(portrait&&head&&s.player){
      const previous=portraitHead.y
      head.getWorldPosition(portraitHead)
      camera.position.y+=portraitHead.y-previous
    }
    wish.clampLength(0,1).multiplyScalar(speed*(boost?3:1))
    velocity.lerp(wish,1-Math.exp(-12*dt))
    if(orbit){
      radius=clamp(radius+velocity.z*dt,1.5,450)
      const auto=wish.x||pointers.size?0:.19
      azimuth+=dt*(auto+clamp(velocity.x/radius,-1.6,1.6))
      camera.position.set(pivot.x+radius*Math.sin(azimuth),camera.position.y+velocity.y*dt,pivot.z+radius*Math.cos(azimuth))
    }else camera.position.addScaledVector(velocity,dt)
    if(drone&&!orbit){
      camera.position.x=clamp(camera.position.x,limits.left-100,limits.right+100)
      camera.position.z=clamp(camera.position.z,limits.top-100,limits.bottom+100)
    }
    const {x,y,z}=camera.position
    const floor=state.inside?0:wet(x,z)?waterLevel:ground(x,z)
    camera.position.y=clamp(y,floor+.15,250)
    if(orbit)camera.lookAt(pivot)
    if(mode==='flight'){
      const text=`${Math.round(camera.position.y-floor)} m`+(orbit?` · R ${Math.round(radius)} m`:'')
      if($('height').value!==text)$('height').value=text
    }
    if(deadline){
      const seconds=Math.ceil((deadline-performance.now())/1000)
      if(seconds<=0)capture()
      else $('status').value=seconds
    }
    draw()
    if(start.quick){start.quick=false;quickShot()}
  }
  return {open,launch,close,render,get active(){return !!session},get mode(){return session?mode:null}}
}
