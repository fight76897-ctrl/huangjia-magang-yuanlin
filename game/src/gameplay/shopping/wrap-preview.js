import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {applyWrap,disposeWrap} from '../../vehicles/traffic/fleet-models.js'
import {carModel} from '../../vehicles/car/car-models.js'

export function wrapPreview(host,garage,quality){
  const car=garage.previewCar(),scene=new T.Scene(),camera=new T.PerspectiveCamera(32,1,.08,65)
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
  renderer.setPixelRatio(Math.min(1.75,devicePixelRatio));renderer.setClearColor(0,0)
  const canvas=renderer.domElement;host.prepend(canvas);canvas.tabIndex=0;canvas.setAttribute('aria-label','车身预览')
  const controls=new OrbitControls(camera,canvas)
  controls.enablePan=false;controls.enableZoom=false;controls.enableDamping=false
  controls.minPolarAngle=.55;controls.maxPolarAngle=1.47;controls.target.set(0,.75,0)
  const key=new T.DirectionalLight(0xfff6d9,2.2),side=new T.DirectionalLight(0xd7faff,1.55)
  key.position.set(-3.1,7,-3.8);side.position.set(3.5,3,1.3)
  scene.add(car,key,side,new T.HemisphereLight(0xf1ffff,0xdbe7f5,1.62))
  const stage=new T.Group();scene.add(stage)
  const mesh=(g,c,y)=>{
    const obj=new T.Mesh(g,new T.MeshBasicMaterial({color:c,side:T.DoubleSide}))
    obj.position.y=y;obj.rotation.x=-Math.PI/2;stage.add(obj);return obj
  }
  mesh(new T.CircleGeometry(3.2,96),0xb9c9c7,-.039)
  mesh(new T.CircleGeometry(3.06,96),0xd5dfdb,-.027)
  mesh(new T.RingGeometry(2.93,2.956,96),0xf8fff8,-.023)
  for(const a of [0,Math.PI])mesh(new T.RingGeometry(3.08,3.18,36,1,a+.21,.74),0x13816b,-.021)
  const shade=mesh(new T.PlaneGeometry(2.65,4.85),0x122e34,-.015)
  const pixels=new Uint8Array(64*64*4).fill(255)
  for(let i=0;i<4096;i++){
    const u=(i%64-31.5)/32,v=(Math.floor(i/64)-31.5)/32
    pixels[4*i+3]=Math.round(167*Math.max(0,1-u**4-v**4)**3)
  }
  const alpha=new T.DataTexture(pixels,64,64);alpha.magFilter=T.LinearFilter;alpha.needsUpdate=true
  Object.assign(shade.material,{map:alpha,transparent:true,depthWrite:false})
  let size=4,frame=0,dead=false
  const direction=new T.Vector3(-5,2.57,-4.45).normalize()
  function draw(){if(!frame&&!dead)frame=requestAnimationFrame(()=>{frame=0;renderer.render(scene,camera)})}
  function fit(reset=false){
    const {clientWidth:w,clientHeight:h}=host
    if(!w||!h||dead)return
    renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()
    const distance=Math.max(6.35,(size+.93)/(.48*camera.aspect))
    if(!reset)direction.copy(camera.position).sub(controls.target).normalize()
    else direction.set(-5,2.57,-4.45).normalize()
    camera.position.copy(controls.target).addScaledVector(direction,distance)
    controls.update();draw()
  }
  function orbit(angle){
    camera.position.sub(controls.target).applyAxisAngle(T.Object3D.DEFAULT_UP,angle).add(controls.target)
    controls.update();draw()
  }
  canvas.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight'].includes(e.key))return
    e.preventDefault();e.stopPropagation();orbit(e.key==='ArrowLeft'?-.26:.26)
  }
  controls.addEventListener('change',draw)
  const resize=new ResizeObserver(()=>fit());resize.observe(host);fit(true)
  return {orbit,reset:()=>fit(true),show(style){
    applyWrap(car,style,quality);size=carModel(style.body).size[0];shade.scale.y=size/3.36
    fit()
  },dispose(){
    if(dead)return
    dead=true;cancelAnimationFrame(frame);resize.disconnect();controls.dispose();disposeWrap(car)
    stage.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose()}});alpha.dispose()
    renderer.dispose();renderer.forceContextLoss();canvas.remove()
  }}
}
