// Run from game/. The gallery loads the runtime models through Vite, without a game build.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {PNG} from 'pngjs'

const out='local/test-output/weapon-showcase'
mkdirSync(out,{recursive:true})
const sources=['gameplay/demolition/handheld','gameplay/demolition/jet','gameplay/demolition/session','gameplay/demolition/projectiles','vehicles/car/campus-tank']
const hashes=()=>Object.fromEntries(sources.map(file=>[file,createHash('sha256').update(readFileSync(`src/${file}.js`)).digest('hex')]))
const report={modules:hashes(),errors:[]}
const entry=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="data:,"><style>body{margin:0;background:#f3f4f1}canvas{display:block;width:100%;height:auto}</style>
<body><canvas id="atlas" aria-label="特殊模式装备图鉴"></canvas><script type="module" src="/weapon-gallery.js"></script></body></html>`
const moduleCode=`
import * as T from 'three'
import {handheld,tankTrim} from '/src/gameplay/demolition/handheld.js'
import {createJet} from '/src/gameplay/demolition/jet.js'
import {campusTank} from '/src/vehicles/car/campus-tank.js'
import {rounds} from '/src/gameplay/demolition/session.js'
import {projectiles} from '/src/gameplay/demolition/projectiles.js'
import {prepareAvatar,student} from '/src/actors/player/people.js'
await prepareAvatar()
window.models={T,handheld,tankTrim,createJet,campusTank,rounds,student,projectiles}`

function showcase(){
  const {T,handheld,tankTrim,createJet,campusTank,rounds,student,projectiles}=window.models
  const check=(condition,reason)=>{if(!condition)throw Error(reason)}
  const V=(...xyz)=>new T.Vector3(...xyz),point=o=>o.getWorldPosition(V()),round=n=>+n.toFixed(4)
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
  renderer.setClearColor(0,0);renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
  const gl=renderer.getContext(),debug=gl.getExtension('WEBGL_debug_renderer_info')
  const data={renderer:gl.getParameter(debug?debug.UNMASKED_RENDERER_WEBGL:gl.RENDERER),models:[],released:[],warnings:[]}
  const scene=new T.Scene(),group=new T.Group(),studio=new T.HemisphereLight(0xf5f8fc,0xf1ebe2,1.48)
  scene.add(group,studio)
  function light(color,intensity,x,y,z){
    const lamp=new T.DirectionalLight(color,intensity);lamp.position.set(x,y,z);scene.add(lamp);return lamp
  }
  const key=light(0xfff8ef,2.15,3,6,-3)
  key.castShadow=true;key.shadow.mapSize.set(2048,2048);key.shadow.radius=3
  scene.add(key.target)
  const fill=light(0xeff3fc,.92,4,.8,3),rim=light(0xe9f2ff,1.7,-4,3,1)
  const images=[],details={},pending=new Set()
  function watch(resource,label){
    pending.add(label)
    resource.addEventListener('dispose',()=>{pending.delete(label);data.released.push(label)})
  }
  // Finish swatches come from the painted meshes, independently of the effect colors.
  const finishes={rocket:0x646348,dart:0x444e57,bounce:0x87684a,pulse:0x414957,split:0x655c51}
  const hex=value=>'#'+value.toString(16).padStart(6,'0')
  function paint(mesh,...expected){
    const colors=new Set(),rgb=new T.Color(),attr=mesh.geometry.attributes.color
    for(let i=0;i<attr.count;i++)colors.add(rgb.fromBufferAttribute(attr,i).getHex())
    for(const swatch of expected)check(colors.has(swatch),`${mesh.name} missing finish ${hex(swatch)}`)
    return [...colors].map(hex)
  }
  const testRange=new T.Group(),shotRay=new T.Ray(V(0,25,0),V(0,0,-1)),marker=new T.Object3D()
  marker.position.copy(shotRay.origin)
  const flight=projectiles(testRange,{fallen:new Set(),falling:new Set(),collision:{getBoxTriangles(){},getRayTriangles(){}}},[],()=>{})
  data.projectiles=rounds.map(weapon=>{
    flight.reset();check(flight.launch(shotRay,marker,weapon),'launch '+weapon.name);flight.update(1/60)
    const shots=flight.shots.filter(s=>s.body.visible)
    check(shots.length===(weapon.kind==='split'?3:1)&&shots.every(s=>s.trail.visible&&
      s.body.material.color.getHex()===weapon.color&&s.trail.material.color.getHex()===weapon.color),'projectile and trail '+weapon.name)
    return {kind:weapon.kind,color:hex(weapon.color),count:shots.length}
  })
  flight.dispose();check(!testRange.children.length,'projectile disposal')
  // Ignore hidden variants, particle pools and empty instances when measuring a selected item.
  function bounds(root,frame,skip){
    root.updateWorldMatrix(true,true)
    const rect=new T.Box3(),m=new T.Matrix4(),inst=new T.Matrix4(),v=V()
    let triangles=0
    root.traverseVisible(mesh=>{
      if(!mesh.isMesh||skip?.has(mesh))return
      const geo=mesh.geometry,p=geo.attributes.position
      for(let n=0;n<(mesh.isInstancedMesh?mesh.count:1);n++){
        m.multiplyMatrices(frame,mesh.matrixWorld)
        if(mesh.isInstancedMesh){mesh.getMatrixAt(n,inst);m.multiply(inst)}
        for(let i=0;i<p.count;i++)rect.expandByPoint(v.fromBufferAttribute(p,i).applyMatrix4(m))
        triangles+=(geo.index?.count??p.count)/3
      }
    })
    const size=rect.getSize(V())
    check(size.toArray().every(v=>Number.isFinite(v)&&v>0)&&triangles>500,root.name+' geometry')
    return {rect,size,triangles}
  }
  function measure(root,skip){
    root.updateWorldMatrix(true,true)
    return bounds(root,root.matrixWorld.clone().invert(),skip)
  }
  const viewport=(width,height)=>{const c=document.createElement('canvas');c.width=width;c.height=height;return c}
  function contact(ctx,camera,w,h){
    // Project the track footprints onto the floor so the contact stays under the treads.
    ctx.save();ctx.globalCompositeOperation='destination-over'
    for(const [left,right,length,blur,opacity] of [[-1.18,1.18,1.64,32,.26],[-1.03,1.03,1.48,12,.36],
      [-1.21,-.75,1.435,4,.63],[.75,1.21,1.435,4,.63]]){
      ctx.filter=`blur(${blur*w/1490}px)`;ctx.fillStyle=`rgba(30,24,19,${opacity})`;ctx.beginPath()
      for(const [x,z] of [[left,-length],[left,length],[right,length],[right,-length]]){
        const q=V(x,0,z).project(camera);ctx.lineTo((1+q.x)*w,(1-q.y)*h)
      }
      ctx.closePath();ctx.fill()
    }
    ctx.restore()
  }
  function capture(root,info,axis,roll=0,detail=false){
    const tank=info.kind==='tank',vehicle=tank||info.kind==='helicopter',w=detail?1490:vehicle?670:640,h=detail?878:vehicle?479:290
    const camera=vehicle?new T.PerspectiveCamera(38,w/h,.01,100):new T.OrthographicCamera(-1,1,1,-1,.01,100)
    const centre=bounds(root,new T.Matrix4()).rect.getCenter(V())
    const distance=tank?8.6:vehicle?(detail?22:16.5):25
    camera.position.copy(centre).addScaledVector(V(...axis).normalize(),distance)
    camera.lookAt(centre);camera.rotateZ(roll);camera.updateMatrixWorld()
    const {rect,size}=bounds(root,camera.matrixWorldInverse),mid=rect.getCenter(V())
    const project=()=>bounds(root,new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    if(vehicle){
      // Fit actual projected vertices. Keep the low viewpoint unchanged when centring a long barrel or rotor.
      const box=project(),offset=box.rect.getCenter(V())
      camera.zoom=1.86/Math.max(box.size.x,box.size.y)
      camera.setViewOffset(w,h,offset.x*w*camera.zoom/2,-offset.y*h*camera.zoom/2,w,h)
      studio.intensity=tank?1.28:1.86
      key.intensity=tank?2.02:2.91
      fill.position.set(tank?3:-2,tank?.35:-1.25,4);fill.intensity=tank?.72:1.27
      rim.position.set(tank?-4:4,3,2);rim.intensity=tank?1.5:1.94
    }else{
      const pixel=Math.max(size.x/w,size.y/h)*1.075
      Object.assign(camera,{left:mid.x-w*pixel/2,right:mid.x+w*pixel/2,top:mid.y+h*pixel/2,bottom:mid.y-h*pixel/2})
    }
    camera.near=-rect.max.z-.01;camera.far=-rect.min.z+.01
    camera.updateProjectionMatrix()
    const frame=project().rect
    const margins=[1+frame.min.x,1-frame.max.x,1-frame.max.y,1+frame.min.y].map(v=>round(v/2))
    check(margins.every(v=>v>.03)&&frame.min.z>=-1&&frame.max.z<=1,`${info.name} outside frame ${margins}`)
    const span=Math.max(size.x,size.y,size.z)*.8
    key.target.position.copy(centre);key.position.set(vehicle?(tank?5:-4):3,vehicle?5:6,-3).normalize().multiplyScalar(span*4).add(centre)
    Object.assign(key.shadow.camera,{left:-span,right:span,top:span,bottom:-span,near:.01,far:span*8})
    key.shadow.camera.updateProjectionMatrix();key.shadow.normalBias=.0018*span;key.shadow.bias=-.00018
    renderer.setSize(w*3,h*3,false);renderer.render(scene,camera)
    const image=viewport(w*2,h*2),ctx=image.getContext('2d')
    ctx.imageSmoothingQuality='high';ctx.drawImage(renderer.domElement,0,0,image.width,image.height)
    const pixels=ctx.getImageData(0,0,image.width,image.height).data,colors=new Set()
    let opaque=0,edge=0,vivid=0
    for(let y=0;y<image.height;y+=2)for(let x=0;x<image.width;x+=2){
      const index=4*(x+y*image.width)
      if(pixels[index+3]<128)continue
      const r=pixels[index],g=pixels[index+1],b=pixels[index+2]
      opaque++;colors.add((r<<16)+(g<<8)+b)
      if(Math.max(r,g,b)>235&&Math.max(r,g,b)-Math.min(r,g,b)>100)vivid++
      if(x<6||y<6||x>image.width-7||y>image.height-7)edge++
    }
    check(opaque>w*h*.1&&colors.size>100&&!edge,`${info.name}: ${opaque} solid, ${colors.size} colors, ${edge} cropped`)
    check(gl.getError()===gl.NO_ERROR,info.name+' GL error')
    check(vivid/opaque<.01,`${info.name}: excessive bright saturated pixels (${vivid}/${opaque})`)
    const stats={coverage:round(opaque/(w*h)),colors:colors.size,draws:renderer.info.render.calls,vividPixels:vivid,opaquePixels:opaque,margins}
    if(tank)contact(ctx,camera,w,h)
    if(detail){
      details[info.kind]=image
      info.closeup={...stats,axis,modelPixels:[image.width,image.height],edge,verticalFov:round(camera.getEffectiveFOV())}
      const pick=new T.Raycaster()
      function visibleHub(world,mesh,id){
        const q=world.project(camera),x=Math.round((1+q.x)*w),y=Math.round((1-q.y)*h)
        pick.setFromCamera(q,camera)
        const hit=pick.intersectObject(root,true).find(h=>h.object.visible)
        check(pixels[4*(x+y*image.width)+3]===255&&hit?.object===mesh&&hit.instanceId===id,
          `${info.kind} hub ${id??''} at ${x},${y} obscured by ${hit?.object.name} ${hit?.instanceId??''}`)
        return [x,y]
      }
      if(tank){
        const centers=wheels.flatMap((hub,i)=>hub.position.x>0?[visibleHub(hub.localToWorld(V(.178,0,0)),rims,i)]:[])
        check(centers.length===7&&centers.every(([x],i)=>!i||Math.abs(x-centers[i-1][0])>30),'missing near-side wheel')
        info.closeup.hubs=centers
      }else{
        info.closeup.hubs=info.gear.map(({centre,radius})=>{
          const p=V(...centre);p.x-=.29*radius
          return visibleHub(gear.localToWorld(p),gear)
        })
      }
      return
    }
    Object.assign(info,stats)
    images.push(image);data.models.push(info)
  }
  function metric(name,root,muzzle){
    const {size,triangles,rect}=measure(root),local=root.worldToLocal(point(muzzle))
    const gap=rect.min.z-local.z
    check(Math.abs(local.x)<.001&&gap>-.025&&gap<.13,`${name}: misplaced muzzle ${gap}`)
    return {name,width:round(size.x),height:round(size.y),length:round(size.z),triangles,muzzle:local.toArray().map(round),tipGap:round(gap)}
  }
  const hero=student(new T.Group(),0xffffff,0x244357,true),palm=hero.avatar.model.getObjectByName('RPalm')
  const hand=handheld(group,hero,rounds),coils=hand.root.getObjectByName('Charge rings'),flare=hand.muzzle.children[0]
  check(rounds.length===6&&palm.isBone,'missing weapon or palm')
  for(const [n,r] of [['rings',coils],['flare',flare]]){
    watch(r.geometry,n+' geometry');watch(r.material,n+' material')
  }
  watch(coils,'ring instances')
  for(let i=1;i<rounds.length;i++){
    const {name,kind,color,kick}=rounds[i],mesh=hand.root.getObjectByName(name)
    hand.equip(i);hero.animate(1,0,0,false,0);hand.pose(0,0,0,0,0)
    check(hand.root.visible&&mesh.visible&&hand.root.children.filter(c=>c.isMesh&&c.visible).length===1,'variant selection '+name)
    const rotor=mesh.children[0],light=mesh.children[1],initial=rotor.rotation.z
    const finish=finishes[kind],palette=paint(mesh,0x202327,0x575b60,finish)
    check(mesh.material.isMeshPhongMaterial&&rotor.material===mesh.material&&mesh.material.shininess>0,'black steel '+name)
    check(!palette.includes(hex(color))&&finish!==color,'effect color used as paint '+name)
    watch(light.material,kind+' insert')
    check(!flare.visible&&coils.count===0&&light.material.color.getHex()===color,'idle '+name)
    hero.animate(1.1,.3,1.8,false,0);hand.pose(.42,.19,kick,1.1,0)
    const grip=hand.root.localToWorld(V(0,-.083,-kick*.19)),error=grip.distanceTo(point(palm))
    const axis=V(0,0,-1).applyQuaternion(hand.root.quaternion)
    const alignment=point(hand.muzzle).sub(point(hand.root)).normalize().dot(axis)
    check(error<1e-4&&alignment>.9999&&flare.visible&&rotor.position.z>0&&Math.abs(rotor.rotation.z-initial)>.01,'recoil '+name)
    check(light.material.color.getHex()!==color&&flare.material.color.getHex()===color,'flash '+name)
    const rotation=rotor.rotation.z,travel=rotor.position.z
    if(kind==='pulse'){
      hand.pose(0,0,0,1.5,.5);check(coils.count===3,'half charge')
    }
    hand.pose(0,0,0,1.85,kind==='pulse'?1:0)
    check(!flare.visible&&rotor.position.z===0&&coils.count===(kind==='pulse'?6:0),'recovery '+name)
    const info={...metric(name,hand.root,hand.muzzle),kind,color,finish:hex(finish),palette,indicator:hex(color),gripError:round(error),alignment:round(alignment),
      rotation:round(rotation),recoil:round(travel),rings:coils.count}
    check(info.length>.8&&info.length<1.5&&info.width>.15&&info.width<.6&&info.height>.2&&info.height<.6,name+' size')
    const oblique=kind==='dart'||kind==='split'
    capture(hand.root,info,[1,kind==='bounce'?.24:.33,oblique?-.55:kind==='bounce'?-.27:-.42],-.255)
  }
  hand.equip(0);check(!hand.root.visible,'unequip');hand.dispose()
  check(!hand.root.parent&&!pending.size,'hand disposal')

  const tank=campusTank(group),trim=tankTrim(tank),turret=tank.root.getObjectByName('Turret')
  const cannon=tank.root.getObjectByName('TankCannon'),sleeve=cannon.children.at(-1),salute=group.getObjectByName('TankSalute')
  const wheels=tank.root.children.filter(c=>c.name==='TrackWheel'),rims=tank.root.getObjectByName('Road wheel assemblies')
  check(rims?.isInstancedMesh&&rims.count===14&&wheels.length===14&&rims.visible,'missing road wheel assembly')
  watch(rims,'road wheel instances')
  function verifyWheels(distance){
    const m=new T.Matrix4()
    wheels.forEach((wheel,i)=>{
      rims.getMatrixAt(i,m);wheel.updateMatrix()
      check(Math.abs(wheel.rotation.x+distance/.225)<1e-6&&m.elements.every((v,k)=>Math.abs(v-wheel.matrix.elements[k])<1e-6),
        `wheel ${i} at ${distance} m`)
    })
  }
  watch(salute.children[0].material,'salute material')
  salute.children.forEach((mesh,i)=>{watch(mesh,'batch '+i);watch(mesh.geometry,'paper '+i)})
  tank.place(V(),0);tank.animate(0);verifyWheels(0)
  const armor={...metric('履带坦克',tank.root,tank.muzzle),kind:'tank',code:'PANZER',color:rounds[0].color,wheels:wheels.length}
  const hull=tank.root.children.find(o=>o.isMesh&&o.visible&&!o.isInstancedMesh),footprint=measure(hull).size
  armor.finish=hex(0xc9a46d);armor.palette=paint(hull,0xc9a46d,0x937044,0xe0bf87,0x30302d)
  // Small fittings can share the right swatches while whole armour panels are black.
  function largePanels(mesh){
    const geometry=mesh.geometry,{position,color}=geometry.attributes,tri=new T.Triangle(),tone=new T.Color(),palette=new Set()
    let area=0
    for(let i=0;i<(geometry.index?.count??position.count);i+=3){
      const index=k=>geometry.index?geometry.index.getX(i+k):i+k
      tri.a.fromBufferAttribute(position,index(0));tri.b.fromBufferAttribute(position,index(1));tri.c.fromBufferAttribute(position,index(2))
      const a=tri.getArea()
      if(a<.17||mesh===hull&&Math.max(Math.abs(tri.a.x),Math.abs(tri.b.x),Math.abs(tri.c.x))>.88)continue
      area+=a
      for(let j=0;j<3;j++){
        tone.fromBufferAttribute(color,index(j))
        check(tone.r>tone.g&&tone.g>tone.b&&tone.r>.075,`unpainted ${mesh.name} panel ${i/3}: ${hex(tone.getHex())}`)
        palette.add(hex(tone.getHex()))
      }
    }
    check(area>1&&palette.has('#c9a46d')&&palette.has('#b48e58'),mesh.name+' broad armour faces')
    return {area:round(area),palette:[...palette]}
  }
  armor.panels=[largePanels(hull),largePanels(turret.getObjectByName('Wedge turret'))]
  armor.footprint=[round(footprint.x),round(footprint.z)]
  check(Math.abs(footprint.x-2.46)<.08&&Math.abs(footprint.z-4.22)<.1&&armor.width>2.4&&armor.width<2.6&&
    Math.abs(armor.length-5.8)<.15&&Math.abs(armor.height-2.7)<.18,'tank size '+JSON.stringify(armor))
  check(tank.muzzle.name==='Muzzle'&&tank.muzzle.parent.parent===cannon&&cannon.parent===turret&&armor.muzzle[2]<-3.55,'long barrel')
  const at=point(tank.muzzle),lamps=tank.root.children.find(o=>o.isMesh&&!o.visible)
  const left=wheels.filter(o=>o.position.x<0),right=wheels.filter(o=>o.position.x>0)
  check(armor.triangles>20000&&left.length===7&&right.length===7&&left.every(w=>right.some(other=>
    w.position.clone().setX(-w.position.x).distanceTo(other.position)<1e-5)),'layered armour or paired wheels missing')
  rims.geometry.computeBoundingBox()
  armor.wheelRadius=round(rims.geometry.boundingBox.getSize(V()).y/2)
  check(Math.abs(armor.wheelRadius-.225)<.001,'wheel radius')
  tank.place(V(),.1,.3,.45,true,.18);tank.animate(.04);verifyWheels(.3)
  check(turret.rotation.y===-.45&&cannon.rotation.x===.18&&point(tank.muzzle).distanceTo(at)>.7,'turret')
  check(Math.abs(tank.root.rotation.x)>.0001,'suspension')
  armor.motion={pitch:round(tank.root.rotation.x),roll:round(tank.root.rotation.z),wheelRadians:round(wheels[0].rotation.x)}
  check(lamps?.visible&&Math.abs(armor.motion.roll)>.0001,'driving pose')
  tank.place(V(),.1,-.2,.45,false,.18);tank.animate(.08);verifyWheels(-.2)
  armor.motion.reverseRadians=round(wheels[0].rotation.x)
  check(!lamps.visible&&wheels.every(w=>w.rotation.x>0),'reverse wheels and lights')
  check(tank.salute(.1)&&!tank.salute(.12)&&salute.visible,'salute timing')
  tank.animate(.16);trim(tank.muzzle.parent.position.z);armor.recoil=round(sleeve.position.z)
  check(armor.recoil>.1&&sleeve!==tank.muzzle.parent&&sleeve.position.z===tank.muzzle.parent.position.z&&salute.children.every(m=>m.instanceMatrix.version>0),'tank recoil')
  tank.animate(3);trim(0);tank.stop();tank.place(V(),0,0,-.13,false,.196);verifyWheels(0)
  check(tank.ready(3)&&!salute.visible&&!tank.muzzle.parent.position.z&&!sleeve.position.z,'tank recovery')
  capture(tank.root,armor,[1,.075,-1.08])
  tank.place(V(),0,0,-.13,false,.24)
  capture(tank.root,armor,[1,-.157,-1.125],0,true);tank.dispose()
  check(!tank.root.parent&&!salute.parent&&!pending.size,'tank disposal')

  const eye=new T.PerspectiveCamera(59,1.7,.075,330),map={fallen:new Set(),collision:{getBoxTriangles(){}}}
  const heli=createJet({group,map,camera:eye,small:false}),root=group.getObjectByName('JumpJet'),ray=new T.Ray()
  const body=root.getObjectByName('JetBank'),main=root.getObjectByName('Main rotor'),tail=root.getObjectByName('Tail rotor')
  const chin=root.getObjectByName('Chin turret'),canopy=root.getObjectByName('Tandem canopy'),gear=body.getObjectByName('Landing gear')
  check(main?.isGroup&&tail?.isGroup&&main.parent===body&&tail.parent===body&&main.visible&&tail.visible,'missing helicopter rotors')
  check(gear?.isMesh&&gear.visible&&gear.parent===body,'missing landing gear')
  // The three tyres share a mesh. Measure the rubber alone to exclude struts, axle ends and tread blocks.
  const tires=[new T.Box3(),new T.Box3(),new T.Box3()],rubber=new T.Color(),v=V()
  const attrs=gear.geometry.attributes
  for(let i=0;i<attrs.position.count;i++)if(rubber.fromBufferAttribute(attrs.color,i).getHex()===0x20211f){
    v.fromBufferAttribute(attrs.position,i);tires[v.z>2?2:v.x<0?0:1].expandByPoint(v)
  }
  const landing=tires.map((tire,i)=>{
    const centre=tire.getCenter(V()),size=tire.getSize(V()),radius=i===2?.198:.343
    const expected=i===2?V(0,-.442,4.866):V(i?1.14:-1.14,-1.31,-1.54)
    check(centre.distanceTo(expected)<.005&&Math.abs(size.y/2-radius)<.001&&Math.abs(size.z/2-radius)<.001&&
      size.x>.45*radius&&size.x<.6*radius,'landing gear wheel '+i)
    return {centre:centre.toArray().map(round),radius:round(size.y/2)}
  })
  check(canopy?.isMesh&&canopy.visible&&canopy.material.isMeshBasicMaterial,'missing tandem canopy')
  watch(canopy.material,'tandem canopy')
  check(heli.muzzle?.isObject3D&&heli.rocketMuzzle?.isObject3D,'missing cannon or rocket hardpoint')
  check(heli.launch(V(),0)&&heli.active&&root.visible,'helicopter launch')
  // A rotor can extend past the cannon. Measure the fixed airframe separately from the moving blades.
  const blades=new Set()
  function radius(rotor,axis){
    let r=0
    const v=V(),inverse=rotor.matrixWorld.clone().invert()
    rotor.traverseVisible(mesh=>{
      if(!mesh.isMesh)return
      blades.add(mesh)
      const vertices=mesh.geometry.attributes.position
      for(let i=0;i<vertices.count;i++){
        v.fromBufferAttribute(vertices,i).applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse)
        v[axis]=0;r=Math.max(r,v.length())
      }
    })
    return r
  }
  const full=measure(root),mainRadius=radius(main,'y'),tailRadius=radius(tail,'x')
  // Isolate the blade end and the tip by radial position. Check the paint separately
  // so adjacent trim cannot mask a gap in the two geometry bands.
  const tipGaps={},bladeColor=new T.Color(),localVertex=V(),mainInverse=main.matrixWorld.clone().invert()
  for(const [axis,sign] of [['x',1],['x',-1],['z',1],['z',-1]]){
    const blade=new T.Box3(),end=new T.Box3()
    main.traverseVisible(mesh=>{
      if(!mesh.isMesh)return
      const {position,color}=mesh.geometry.attributes
      for(let i=0;i<position.count;i++){
        localVertex.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld).applyMatrix4(mainInverse)
        const d=localVertex[axis]*sign
        if(d>mainRadius-.24&&d<mainRadius-.15)blade.expandByPoint(localVertex)
        if(d>mainRadius-.06){
          check(bladeColor.fromBufferAttribute(color,i).getHex()===0x393a34,'main rotor tip paint')
          end.expandByPoint(localVertex)
        }
      }
    })
    const label=(sign>0?'+':'-')+axis.toUpperCase()
    check(!blade.isEmpty()&&!end.isEmpty(),`missing main rotor tip ${label}`)
    tipGaps[label]=round(Math.max(0,blade.min.y-end.max.y,end.min.y-blade.max.y))
    if(tipGaps[label]>.001)data.warnings.push(`Main rotor ${label}: tip separated by at least ${tipGaps[label]} m`)
  }
  const {size,rect}=measure(root,blades),gun=root.worldToLocal(point(heli.muzzle)),firstPod=heli.rocketMuzzle
  const tailTip=root.worldToLocal(point(tail)).z+tailRadius
  heli.cyclePod();const secondPod=heli.rocketMuzzle;heli.cyclePod()
  const pods=[firstPod,secondPod].map(mount=>root.worldToLocal(point(mount)))
  check(heli.rocketMuzzle===firstPod&&firstPod!==secondPod&&pods[0].x*pods[1].x<0,'pod alternation')
  check(pods[0].clone().setX(-pods[0].x).distanceTo(pods[1])<1e-5,'asymmetric rocket mounts')
  const tip=chin.worldToLocal(point(heli.muzzle)),tube=chin.children.find(o=>o.isMesh)
  tube.geometry.computeBoundingBox()
  const tipGap=tube.geometry.boundingBox.min.z-tip.z
  check(heli.muzzle.parent===chin&&Math.abs(tip.x)+Math.abs(tip.y)<.001&&tipGap>=0&&tipGap<.08,'chin gun muzzle')
  const air={name:'武装直升机',kind:'helicopter',code:'JUMPJET',finish:hex(0x51503c),triangles:full.triangles,gear:landing,
    palette:paint(root.getObjectByName('Armoured fuselage and rocket pods'),0x51503c,0x66644c,0x1c2020),
    canopy:paint(canopy,0x29373a,0x435456,0x536669,0x899692),tipColor:hex(0x393a34),
    length:round(size.z),width:round(full.size.x),fixedWidth:round(size.x),height:round(full.size.y),
    lengthWithTailRotor:round(tailTip-rect.min.z),tipGaps,
    mainDiameter:round(2*mainRadius),tailDiameter:round(2*tailRadius),tipGap:round(tipGap),
    muzzle:gun.toArray().map(round),rocketMuzzles:pods.map(p=>p.toArray().map(round)),aim:[]}
  check(size.z>9.5&&size.z<10.6&&size.y>3&&size.x>5.9&&full.size.x>11.5&&full.size.x<12,'helicopter dimensions')
  check(mainRadius>5.7&&mainRadius<6&&tailRadius>.9&&tailRadius<1.2&&point(main).distanceTo(point(tail))>5,'rotor dimensions')
  check(gun.z< -4.2&&gun.z> -4.5&&full.rect.min.z<gun.z&&pods.every(p=>
    V(Math.abs(p.x),p.y,p.z).distanceTo(V(2.42,-.466,-1.31))<1e-5),'cannon and rocket hardpoints')
  for(const mount of [heli.muzzle,firstPod,secondPod])check(root.getObjectById(mount.id)===mount,'detached hardpoint')
  // The sight follows the camera centre, independently of the offset of each weapon mount.
  function sight(phase){
    heli.aim(ray)
    const forward=eye.getWorldDirection(V()),depth=V().subVectors(heli.position,eye.position).dot(forward)
    const error=ray.origin.distanceTo(eye.position.clone().addScaledVector(forward,depth))
    const ndc=ray.at(30,V()).project(eye)
    check(depth>0&&error<1e-5&&ray.direction.distanceTo(forward)<1e-6&&Math.hypot(ndc.x,ndc.y)<1e-5,phase+' reticle')
    air.aim.push({phase,depth:round(depth),originError:error,screenError:Math.hypot(ndc.x,ndc.y)})
  }
  sight('hover')
  const initialPitch=chin.rotation.x
  const mainQ=main.quaternion.clone(),tailQ=tail.quaternion.clone(),start=heli.position.clone()
  let spin=0,tailSpin=0
  for(let i=0;i<24;i++){
    heli.update(1/60,{x:.5,z:-1},.9,.35,true,.5)
    spin+=mainQ.angleTo(main.quaternion);tailSpin+=tailQ.angleTo(tail.quaternion)
    mainQ.copy(main.quaternion);tailQ.copy(tail.quaternion)
  }
  heli.view();sight('bank');air.mainTravel=round(spin);air.tailTravel=round(tailSpin);air.bank=round(body.rotation.z)
  check(spin>5&&tailSpin>spin&&heli.position.y>start.y&&heli.position.distanceTo(start)>1,'rotor animation or climb')
  check(Math.abs(air.bank)>.1&&Math.abs(chin.rotation.x-initialPitch)>.1,'bank and gun elevation')
  heli.cyclePod();check(heli.rocketMuzzle===secondPod,'rocket mount after turn')
  eye.aspect=390/844;eye.updateProjectionMatrix()
  for(let i=0;i<30;i++)heli.update(1/60,{x:0,z:0},.9,-.73)
  heli.view();sight('portrait downward view');eye.aspect=1.7
  heli.reset();check(!heli.active&&!root.visible&&eye.position.length()<1e-5&&eye.fov===59,'camera restore')
  check(heli.launch(V(),0)&&heli.rocketMuzzle===firstPod,'helicopter relaunch')
  // Freeze an actual hover pose. A shallow front quarter view leaves the pods and chin gun in view.
  for(let i=0;i<26;i++)heli.update(1/60,{x:0,z:0},0,.14)
  heli.view();capture(root,air,[-1,-.19,-.85],.02)
  for(let i=0;i<27;i++)heli.update(1/60,{x:0,z:0},0,-.083)
  heli.view();capture(root,air,[-1,-.29,-1.215],.018,true);heli.dispose()
  check(!root.parent&&!group.children.length&&!pending.size&&!heli.active&&!heli.launch(V(),0),'helicopter disposal')
  key.shadow.dispose();renderer.dispose()
  window.gallery={images,details,items:data.models}
  return data
}

function compose(kind){
  const {images,items}=window.gallery
  const sheet=document.querySelector('#atlas'),ctx=sheet.getContext('2d'),width=kind?1600:2048,height=kind?1080:1320
  sheet.width=width*2;sheet.height=height*2;ctx.scale(2,2);ctx.imageSmoothingQuality='high'
  const ink='#23292b',muted='#515b5e',accent='#826642'
  const font='"Noto Sans SC", "Microsoft YaHei", sans-serif',latin='Bahnschrift, "Segoe UI", sans-serif'
  const labels=[]
  function rect(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
  function text(str,x,y,sz,weight,color,face=font,align='left'){
    ctx.fillStyle=color;ctx.font=`${weight} ${sz}px ${face}`;ctx.textAlign=align
    const m=ctx.measureText(str),l=x-m.actualBoundingBoxLeft,r=x+m.actualBoundingBoxRight,t=y-m.actualBoundingBoxAscent,b=y+m.actualBoundingBoxDescent
    if(l<0||r>width||t<0||b>height)throw Error(`Label outside sheet: ${str}`)
    const overlap=labels.find(o=>l<o.r&&r>o.l&&t<o.b&&b>o.t)
    if(overlap)throw Error(`Labels overlap: ${str} / ${overlap.str}`)
    labels.push({str,l,r,t,b});ctx.fillText(str,x,y)
  }
  function field(x,y,w,h,a,b){
    const g=ctx.createLinearGradient(x,y,x+w*.16,y+h);g.addColorStop(0,a);g.addColorStop(1,b);rect(x,y,w,h,g)
  }
  function stripe(x,y,w,h,color){
    ctx.save();ctx.translate(x,y);ctx.transform(1,0,-.29,1,0,0);rect(0,0,w,h,color);ctx.restore()
  }
  function model(index,x,y,w,h){
    const image=images[index]
    if(index===5){ctx.drawImage(image,x,y,w,h);return}
    ctx.save();ctx.shadowColor='#161d2238';ctx.shadowOffsetX=3;ctx.shadowOffsetY=21;ctx.shadowBlur=30
    ctx.drawImage(image,x,y,w,h);ctx.restore()
  }
  if(kind){
    const tank=kind==='tank',item=items.find(v=>v.kind===kind),image=window.gallery.details[kind]
    const color=item.finish,rule=tank?'#bdbbb5':'#b6c0c1'
    field(0,0,width,height,tank?'#faf9f6':'#f5f7f8',tank?'#d6d5d0':'#cbd4d6')
    rect(68,48,7,48,color)
    text(tank?'06':'07',93,87,40,650,tank?accent:color,latin);text(item.name,164,89,44,800,ink)
    text('特殊模式装备图鉴',1532,58,19,600,muted,font,'right')
    text(item.code,1532,94,31,650,ink,latin,'right')
    rect(68,119,1464,1,rule)
    ctx.save()
    if(!tank){ctx.shadowColor='#21353e20';ctx.shadowOffsetY=34;ctx.shadowBlur=54}
    ctx.drawImage(image,55,119,1490,878);ctx.restore()
    rect(68,1000,1464,1,rule)
    text(tank?'沙漠黄装甲   /   长身管主炮   /   七对负重轮':'军绿机身   /   串列座舱   /   三轮起落架   /   机炮与火箭巢',68,1047,22,600,ink)
    const dimensions=tank?`全长  ${item.length.toFixed(2)} m     车宽  ${item.width.toFixed(2)} m`:
      `主旋翼直径  ${item.mainDiameter.toFixed(2)} m     尾桨直径  ${item.tailDiameter.toFixed(2)} m`
    text(dimensions,1532,1047,21,550,muted,font,'right')
    return {width:sheet.width,height:sheet.height}
  }
  const left=1320,side=width-left
  field(0,0,left,height,'#fafaf8','#e6e8e8')
  field(left,0,side,660,'#f0efeb','#d2cfc9')
  field(left,660,side,660,'#e9edee','#c8d3d6')
  rect(0,440,left,1,'#bec3c3');rect(0,880,left,1,'#bec3c3');rect(660,0,1,height,'#bec3c3')
  rect(left,0,1,height,'#b4b9b9');rect(left,660,side,1,'#adb5b5')
  for(const y of [440,880]){rect(652,y,17,1,muted);rect(660,y-8,1,17,muted)}
  // Cover block, followed by five handheld plates and two larger vehicle studies.
  rect(0,0,660,440,'#f0f0eb')
  for(let i=0;i<3;i++)stripe(59+i*14,48,9,24,accent)
  text('皇家马岗园林',113,69,20,650,ink)
  text('SHUNDE EXPLORER',604,69,19,600,muted,latin,'right')
  rect(52,94,552,1,'#bcc9c9')
  text('特殊模式',47,205,83,850,ink);text('装备图鉴',47,306,83,850,ink)
  text('05',453,193,47,650,ink,latin);text('手持武器',518,190,20,550,muted)
  text('02',453,273,47,650,ink,latin);text('载具',518,270,20,550,muted)
  rect(454,218,150,1,'#bcc9c9')
  text('EQUIPMENT  /  FIELD GUIDE',54,390,20,650,muted,latin)
  for(let i=0;i<5;i++)stripe(488+i*24,371,18,18,items[i].finish)
  const details=['尾部扩口  /  四翼护环','五管转轮  /  黑钢机匣','球形核心  /  交错护圈','六段蓄力环  /  三向导轨','三联管  /  环形护甲','沙漠黄装甲  /  七对负重轮','军绿机身  /  串列座舱  /  火箭巢']
  for(const [i,item] of items.entries()){
    const vehicle=i>=5,x=vehicle?left:((i+1)%2)*660,y=vehicle?(i-5)*660:Math.floor((i+1)/2)*440
    const edge=vehicle?side:660,sub=i===5?'#624c35':i===6?'#414536':muted
    const number=String(i+1).padStart(2,'0')
    rect(x+42,y+38,6,35,item.finish)
    text(number,x+62,y+68,31,650,sub,latin)
    text(item.name,x+117,y+69,32,780,ink)
    text(vehicle?(i===5?'PANZER':item.code):item.kind.toUpperCase(),x+edge-42,y+65,20,650,sub,latin,'right')
    if(vehicle)model(i,x+24,y+94,680,479*680/670)
    else model(i,x+17,y+86,626,290*626/640)
    const base=y+(vehicle?616:402)
    text(details[i],x+44,base,18,520,sub)
    const dimension=i===6?'主旋翼直径':i===5?'全长':'模型长'
    const value=i===6?item.mainDiameter:item.length
    text(`${dimension}  ${value.toFixed(2)} m`,x+edge-42,base,18,550,sub,font,'right')
  }
  return {width:sheet.width,height:sheet.height}
}

const vite=await createServer({configFile:false,logLevel:'error',publicDir:false,cacheDir:out+'/vite',
  plugins:[{name:'weapon-gallery',resolveId:id=>id==='/weapon-gallery.js'?id:null,load:id=>id==='/weapon-gallery.js'?moduleCode:null,
    configureServer(server){server.middlewares.use('/weapon-gallery.html',(_req,res)=>{
      res.setHeader('Content-Type','text/html;charset=utf-8');res.end(entry)
    })}}],
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null,forwardConsole:false},
  optimizeDeps:{entries:['src/gameplay/demolition/session.js','src/actors/player/people.js']}})
let browser
try{
  await vite.listen()
  const url=vite.resolvedUrls.local[0]+'weapon-gallery.html'
  browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader','--mute-audio']})
  const page=await browser.newPage({viewport:{width:2048,height:1320},deviceScaleFactor:2})
  page.on('pageerror',e=>{report.errors.push(e.message);console.error(e.message)})
  page.on('console',msg=>{if(msg.type()==='error'){report.errors.push(msg.text().slice(0,512));console.error(msg.text().slice(0,512))}})
  await page.goto(url);await page.waitForFunction(()=>!!window.models,null,{timeout:45000})
  Object.assign(report,await page.evaluate(showcase))
  report.image=await page.evaluate(compose)
  const png=await page.locator('#atlas').screenshot({path:`${out}/weapon-showcase.png`,timeout:45000})
  const {width,height,data}=PNG.sync.read(png)
  assert.deepEqual({width,height},report.image);assert.equal(report.models.length,7)
  const colors=new Set()
  for(let i=0;i<data.length;i+=256)colors.add(data.readUInt32BE(i))
  assert(colors.size>1500,`Gallery: ${colors.size} colors`)
  report.colors=colors.size
  await page.setViewportSize({width:1280,height:825})
  await page.locator('#atlas').screenshot({path:`${out}/preview.png`,scale:'css'})
  await page.setViewportSize({width:390,height:844})
  const mobile=await page.locator('#atlas').screenshot({path:`${out}/mobile.png`,scale:'css'})
  assert.equal(PNG.sync.read(mobile).width,390)
  report.closeups={}
  for(const kind of ['tank','helicopter']){
    await page.setViewportSize({width:1600,height:1080})
    const expected=await page.evaluate(compose,kind)
    const bytes=await page.locator('#atlas').screenshot({path:`${out}/${kind}.png`,timeout:45000})
    const {width,height}=PNG.sync.read(bytes)
    assert.deepEqual({width,height},expected)
    report.closeups[kind]={width,height,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')}
    await page.setViewportSize({width:1000,height:675})
    await page.locator('#atlas').screenshot({path:`${out}/${kind}-preview.png`,scale:'css'})
  }
  assert.deepEqual(report.errors,[]);assert.deepEqual(hashes(),report.modules,'model sources changed during capture')
  assert.deepEqual(report.warnings,[])
  console.table(report.models.map(({name,length,width,height,triangles,coverage,tipGap})=>({name,length,width,height,triangles,coverage,tipGap})))
  console.log(report.renderer,report.image,report.released.length,'resources released',out)
}catch(error){report.failure=error.message;throw error}
finally{writeFileSync(`${out}/report.json`,JSON.stringify(report,null,2)+'\n');await browser?.close();await vite.close()}
