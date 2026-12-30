import * as T from 'three'
import {geometry,part} from '../../actors/avatar/avatar-mesh.js'
import {bodyStyle,roadster,carModel} from '../car/car-models.js'
import {normalizeStyle,wrapColor} from '../car/wrap-style.js'
import {clearFinish,fitFinish,setWrapNight} from '../car/wrap-finish.js'

const names={car:'PlayerCar',bike:'Bicycle',board:'Skateboard',scooter:'CampusScooter'}
const finishes={car:0x25b8a0,bike:0xf3aa26,board:0x13998a,scooter:0x13998a}
const rubber=0x202832,alloy=0xbecace,bronze=0xc89048
const sides=[-1,1]

function equipment(root){
  const bike=root.getObjectByName('Bicycle'),scooter=root.getObjectByName('CampusScooter'),car=root.getObjectByName('PlayerCar')
  // Riders are dressed more than once, so each fitting is added only the first time.
  if(bike&&!bike.getObjectByName('CityBasket')){
    const basket=part(bike,'fleet:basket',({line,block})=>{
      block(rubber,0,.774,-.618,.34,.018,.288)
      for(const s of sides){
        line(rubber,[s*.138,.78,-.49],[s*.145,1.018,-.487],.013)
        line(alloy,[s*.164,.772,-.53],[s*.062,.341,-.56],.009)
        for(let i=-3;i<=3;i++){
          line(alloy,[s*.157,.78,-.62+i*.043],[s*.19,1.02,-.62+i*.052],.005)
          line(alloy,[i*.049,.78,-.62+s*.132],[i*.058,1.02,-.62+s*.161],.005)
        }
        line(rubber,[s*.19,1.02,-.781],[s*.19,1.02,-.459],.012)
        line(rubber,[-.19,1.02,-.62+s*.161],[.19,1.02,-.62+s*.161],.012)
      }
      block(bronze,0,.918,-.786,.143,.099,.021,.009)
    })
    basket.name='CityBasket';basket.visible=false
    part(bike,'fleet:bell',({egg,line,block})=>{
      egg(alloy,-.17,1.178,-.367,.034,.026,.035)
      line(rubber,[0,.935,-.434],[0,.935,-.506],.051,.045,18)
      block(0xfff0be,0,.935,-.511,.071,.057,.013,.008)
      for(const s of sides)line(alloy,[s*.064,.337,.56],[s*.11,.746,.63],.009)
      block(rubber,0,.748,.594,.224,.022,.423)
    }).name='CycleRack'
  }
  if(scooter&&!scooter.getObjectByName('TouringCase')){
    const trunk=part(scooter,'fleet:topcase',({block,line})=>{
      for(const s of sides)line(alloy,[s*.13,.69,.56],[s*.16,.813,.82],.016)
      block(rubber,0,.907,.78,.464,.227,.369,.052)
      block(0x13998a,0,1.027,.78,.468,.079,.376,.03)
      block(0xd13c37,0,.966,.963,.395,.043,.018,.008)
      block(alloy,0,.912,.969,.048,.042,.019)
    })
    trunk.name='TouringCase';trunk.visible=false
  }
  if(car&&!car.getObjectByName('RoofRails')){
    const roof=part(car,'fleet:roof',({block,line})=>{
      for(const s of sides){
        for(const z of [-.192,.922])block(rubber,s*.465,1.594,z,.063,.164,.1,.025)
        line(alloy,[s*.465,1.673,-.243],[s*.465,1.673,.97],.026)
      }
    })
    roof.name='RoofRails';roof.visible=false
    const sunroof=part(car,'fleet:sunroof',({loft})=>{
      loft(0x223544,[[1.594,.51,.655,.347],[1.632,.432,.568,.347]],28,.44)
    })
    sunroof.name='PanoramicRoof';sunroof.visible=false
    const spoiler=part(car,'fleet:lip',({block})=>{
      for(const s of sides)block(rubber,s*.419,1.491,1.291,.046,.152,.071)
      block(0x25b8a0,0,1.564,1.307,1.259,.041,.19,.016)
    })
    spoiler.name='SportLip';spoiler.visible=false
  }
}

function dress(node,v){
  node.userData.vehicleId=v.id
  node.userData.finish=v.color
  node.userData.style=v.style??v.model??'personal'
  if(v.mode==='car'){
    node.scale.set(v.width/1.66,Math.max(.973,v.height/1.63),v.length/3.36)
    node.userData.radius=v.radius??.296
    node.getObjectByName('RoofRails').visible=v.model===2||v.model===4
    node.getObjectByName('PanoramicRoof').visible=!!v.glass&&v.model!==roadster
    node.getObjectByName('SportLip').visible=v.model===3
    bodyStyle(node,v.model)
  }else if(v.mode==='bike'){
    node.getObjectByName('CityBasket').visible=v.style==='basket'
    node.getObjectByName('CycleRack').visible=v.style!=='sport'
    node.scale.z=v.style==='compact'?.896:1
  }else if(v.mode==='scooter')node.getObjectByName('TouringCase').visible=v.style==='touring'
}

// The five parking styles share the driver's cabin. Pull the rear glass and
// roof forward for saloons and fastbacks, keeping the bumper and axle fixed.
const profiles=[.38,.092,0,.33,.035]
function rearGlass(y,z,profile){
  return z-profile*T.MathUtils.clamp((z-.65)/.68,0,1)*T.MathUtils.smoothstep(y,.905,1.51)
}

// Split painted triangles from trim once, so instance colours don't tint glass,
// tyres, lamps, saddle or upholstery. Use the same source meshes when riding.
function packed(node,mode){
  node.updateMatrixWorld(true)
  const profile=mode==='car'?profiles[node.userData.style]:0
  const positions=[],normals=[],colors=[],groups=[[],[],[]],point=new T.Vector3(),normal=new T.Matrix3()
  const paint=new T.Color(finishes[mode]),c=new T.Color()
  node.traverseVisible(m=>{
    if(!m.isMesh)return
    const {position:p,normal:n,color}=m.geometry.attributes,offset=positions.length/3,painted=[]
    normal.getNormalMatrix(m.matrixWorld)
    for(let i=0;i<p.count;i++){
      point.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld)
      if(profile)point.z=node.scale.z*rearGlass(point.y/node.scale.y,point.z/node.scale.z,profile)
      positions.push(point.x,point.y,point.z)
      point.fromBufferAttribute(n,i).applyNormalMatrix(normal);normals.push(point.x,point.y,point.z)
      if(color)c.fromBufferAttribute(color,i);else c.copy(m.material.color)
      painted.push(Math.abs(c.r-paint.r)+Math.abs(c.g-paint.g)+Math.abs(c.b-paint.b)<1e-5)
      colors.push(c.r,c.g,c.b)
    }
    const ix=m.geometry.index.array
    for(let i=0;i<ix.length;i+=3){
      const g=m.material.transparent?2:painted[ix[i]]?1:0
      groups[g].push(offset+ix[i],offset+ix[i+1],offset+ix[i+2])
    }
  })
  const p=new T.Float32BufferAttribute(positions,3),n=new T.Float32BufferAttribute(normals,3),c0=new T.Float32BufferAttribute(colors,3)
  return groups.map((index,i)=>{
    if(!index.length)return null
    const g=new T.BufferGeometry()
    g.setAttribute('position',p);g.setAttribute('normal',n);g.setIndex(index)
    if(i!==1)g.setAttribute('color',c0)
    return g
  })
}

function distanceModel(mode,open=false){
  const node=new T.Mesh(geometry('fleet:distant:'+mode+(open?':open':''),({loft,block,line,add})=>{
    const paint=finishes[mode]
    if(mode==='car'){
      loft(paint,[[.185,.754,1.573],[.333,.826,1.67],[.805,.793,1.598],[.913,.744,1.304,.19]],16,.29)
      if(open){
        loft(rubber,[[.91,.66,.6,-.05],[.93,.66,.58,-.05]],12,.41)
        block(0x9ccdd9,0,1.18,-.5,1.3,.54,.035,0,[.65,0,0])
        for(const s of sides)block(paint,s*.344,1.02,.93,.34,.2,.55,.08)
        block(paint,0,1.098,1.41,1.48,.05,.21)
      }else{
        loft(0x384e5b,[[.91,.744,1.213,.231],[1.503,.64,.884,.337]],12,.41)
        loft(0xe3e2d8,[[1.5,.653,.914,.341],[1.617,.553,.771,.35]],12,.48)
      }
      for(const s of sides){
        for(const z of [-1.045,1.045])line(rubber,[s*.635,.296,z],[s*.84,.296,z],.296,.296,12)
        block(0xd13328,s*.56,.6,1.653,.21,.132,.051);block(0xffedcc,s*.52,.61,-1.648,.24,.164,.066)
      }
    }else{
      const bike=mode==='bike',r=bike?.337:.213
      for(const s of sides)add(rubber,new T.TorusGeometry(r-.029,.029,5,14),new T.Vector3(0,r,s*.54),[0,Math.PI/2,0])
      line(paint,[0,r,.54],[0,.823,.15],.043);line(paint,[0,.793,.19],[0,.25,0],.044)
      line(paint,[0,r,-.54],[0,1.123,-.37],.042);line(paint,[0,.25,0],[0,.69,-.449],.04)
      line(rubber,[-.31,1.12,-.37],[.31,1.12,-.37],.034)
      block(rubber,0,.83,.201,.241,.081,.31)
      if(!bike){block(paint,0,.476,.318,.349,.467,.65);block(paint,0,.58,-.443,.321,.667,.155)}
    }
  }),new T.MeshLambertMaterial({vertexColors:true}))
  return packed(node,mode)
}

// Fit and repaint one model in place. The original geometry is kept in "skins"
// so that a later colour or body style starts from the factory shape.
const carSkins=new WeakMap()
function paintRide(model,v,skins){
  if(v.mode==='car'){
    clearFinish(model)
    if(!carSkins.has(model))carSkins.set(model,new Map())
    skins=carSkins.get(model)
  }
  dress(model,v)
  const paint=new T.Color(finishes[v.mode]),target=new T.Color(v.wrap?.color??v.color),c=new T.Color()
  model.traverse(m=>{
    if(!m.isMesh||!m.geometry.attributes.color)return
    if(!skins.has(m)){
      const attr=m.geometry.attributes.color,indices=[]
      for(let i=0;i<attr.count;i++){
        c.fromBufferAttribute(attr,i)
        if(Math.abs(paint.r-c.r)+Math.abs(paint.g-c.g)+Math.abs(paint.b-c.b)<1e-5)indices.push(i)
      }
      const rear=[]
      if(v.mode==='car'&&(m.parent===model||m.parent?.name==='CoupeTop')){
        const p=m.geometry.attributes.position
        for(let i=0;i<p.count;i++)if(p.getZ(i)>.65&&p.getY(i)>.905)rear.push(i)
      }
      skins.set(m,{original:m.geometry,indices,rear})
      if(indices.length||rear.length)m.geometry=m.geometry.clone()
    }
    const {indices,rear,original}=skins.get(m)
    if(rear.length){
      const p=m.geometry.attributes.position,base=original.attributes.position
      for(const i of rear)p.setZ(i,rearGlass(base.getY(i),base.getZ(i),profiles[v.model]??0))
      p.needsUpdate=true;m.geometry.computeVertexNormals();m.geometry.boundingSphere=null
    }
    if(!indices.length)return
    const attr=m.geometry.attributes.color
    for(const i of indices)attr.setXYZ(i,target.r,target.g,target.b)
    attr.needsUpdate=true
  })
  if(v.mode==='car'&&v.wrap)fitFinish(model,v.wrap,v.quality??2,skins)
}

// Use an unfitted clone for the preview; it never mounts a ride or touches storage.
export function applyWrap(carRoot,style,quality=2){
  const car=carRoot.getObjectByName('PlayerCar')
  if(!car)throw new TypeError('Expected PlayerCar')
  const wrap=normalizeStyle(style),{model,size:[length,width,height],radius}=carModel(wrap.body)
  equipment(car)
  paintRide(car,{mode:'car',id:'car',color:wrapColor(wrap),model,length,width,height,radius,wrap,quality})
  alignAxles(car,radius)
  return car
}
function alignAxles(car,r){
  for(const wheel of car.children.filter(o=>o.name.endsWith('Axle'))){
    wheel.position.y=r/car.scale.y;wheel.scale.set(1,r/.296/car.scale.y,r/.296/car.scale.z)
  }
}
export function disposeWrap(carRoot){
  const car=carRoot?.getObjectByName('PlayerCar')
  if(!car)return
  clearFinish(car)
  for(const [m,{original}] of carSkins.get(car)??[])if(m.geometry!==original){m.geometry.dispose();m.geometry=original}
  carSkins.delete(car)
}

// The same fittings and paint for a rider who is not in the parking lot.
export function rideDresser(root){
  const skins=new Map()
  return v=>{
    equipment(root)
    const model=root.getObjectByName(names[v.mode])
    if(model)paintRide(model,v,skins)
  }
}

export function fleetVisuals(scene,root){
  equipment(root)
  const parked=new Map(),models=new Map(),batches=new Map(),sources=new Map(),skins=new Map()
  const materials=[new T.MeshLambertMaterial({vertexColors:true}),new T.MeshPhongMaterial({shininess:42}),
    new T.MeshPhongMaterial({vertexColors:true,transparent:true,opacity:.37,depthWrite:false,side:T.DoubleSide})]
  const nose=new T.Vector3(0,0,1),lay=new T.Quaternion()
  const matrix=new T.Matrix4(),q=new T.Quaternion(),scale=new T.Vector3(),color=new T.Color(),eye=new T.Vector3(Infinity,0,0)
  const pixels=new Uint8Array(32*32*4).fill(255)
  for(let i=0;i<1024;i++){
    const x=(i%32-15.5)/16,z=(Math.floor(i/32)-15.5)/16
    pixels[4*i+3]=112*Math.max(0,1-Math.sqrt(x**4+z**4))**2
  }
  const map=new T.DataTexture(pixels,32,32)
  map.magFilter=map.minFilter=T.LinearFilter;map.needsUpdate=true
  const shadows=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({color:0x121927,map,transparent:true,depthWrite:false}),112)
  shadows.name='Vehicle contact shadows';shadows.count=0;scene.add(shadows)
  for(const [mode,name] of Object.entries(names)){
    const model=root.getObjectByName(name)
    if(model){const base=model.clone();base.visible=true;sources.set(mode,base)}
  }
  function mount(v){
    const model=root.getObjectByName(names[v.mode])
    if(model)paintRide(model,v,skins)
  }
  const previewCar=()=>sources.get('car')?.clone()
  let detailed=null,lastWrap=null,lastModel,night=0
  const personal=root.getObjectByName('PlayerCar')
  function lighting(value){
    night=value;setWrapNight(personal,value);setWrapNight(detailed,value)
  }
  function showPersonal(v){
    if(!detailed){detailed=previewCar();scene.add(detailed)}
    if(lastWrap!==v.wrap||lastModel!==v.model){
      paintRide(detailed,v);alignAxles(detailed,v.radius??.296)
      lastWrap=v.wrap;lastModel=v.model
    }
    detailed.visible=true;detailed.position.set(v.x,v.y,v.z);detailed.rotation.y=-v.yaw
    setWrapNight(detailed,night)
  }
  function template(v,far){
    const open=v.mode==='car'&&v.model===roadster
    const key=far?v.mode+(open?':open':'')+':far':`${v.mode}:${v.style??v.model??'personal'}:${!!v.glass}`
    if(!models.has(key)){
      if(far)models.set(key,distanceModel(v.mode,open))
      else{
        const model=sources.get(v.mode).clone();dress(model,v)
        if(v.mode==='car')alignAxles(model,v.radius??.296)
        models.set(key,packed(model,v.mode))
      }
    }
    return [key,models.get(key)]
  }
  let dirty=true,hidden=null
  function update(pos){
    if(!dirty&&eye.distanceToSquared(pos)<9)return
    dirty=false;eye.copy(pos)
    if(detailed)detailed.visible=false
    shadows.count=0
    for(const batch of batches.values())for(const m of batch)m.count=0
    for(const v of parked.values()){
      if(hidden?.has(v.id))continue
      if(!sources.has(v.mode))continue
      const far=v.mode!=='board'&&Math.hypot(v.x-pos.x,v.z-pos.z)>(v.mode==='car'?22:32)
      if(!far&&v.id==='car'&&v.wrap)showPersonal(v)
      else batchRide(v,far)
      scale.set((v.width+(v.tilt?.45*Math.abs(v.tilt):0))*1.52,1,v.length*1.26)
      q.setFromAxisAngle(T.Object3D.DEFAULT_UP,-v.yaw)
      matrix.compose(v,q,scale);matrix.elements[13]+=.018
      shadows.setMatrixAt(shadows.count++,matrix)
    }
    shadows.instanceMatrix.needsUpdate=true;shadows.boundingSphere=null
    for(const batch of batches.values())for(const m of batch){
      m.visible=m.count>0;m.instanceMatrix.needsUpdate=true
      if(m.instanceColor)m.instanceColor.needsUpdate=true
      m.boundingSphere=null
    }
  }
  function batchRide(v,far){
    const [key,parts]=template(v,far)
    if(!batches.has(key)){
      const batch=[]
      for(const [i,g] of parts.entries())if(g){
        const m=new T.InstancedMesh(g,materials[i],64);m.count=0
        m.name='Fleet_'+key+'_'+i;m.castShadow=!far&&i!==2;m.receiveShadow=true
        m.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(m);batch.push(m)
      }
      batches.set(key,batch)
    }
    scale.set(1,1,1)
    if(far&&v.mode==='car')scale.set(v.width/1.66,v.height/1.63,v.length/3.36)
    q.setFromAxisAngle(T.Object3D.DEFAULT_UP,-v.yaw)
    // A ride that was knocked over rests on its handlebar and pedal.
    if(v.tilt)q.multiply(lay.setFromAxisAngle(nose,-v.tilt))
    matrix.compose(v,q,scale);color.set(v.wrap?.color??v.color)
    if(v.tilt)matrix.elements[13]+=.17*Math.sin(Math.abs(v.tilt))
    for(const m of batches.get(key)){
      m.setMatrixAt(m.count,matrix)
      if(m.material===materials[1])m.setColorAt(m.count,color)
      m.count++
    }
  }
  function dispose(){
    disposeWrap(personal);disposeWrap(detailed);detailed?.removeFromParent()
    shadows.removeFromParent();shadows.dispose();shadows.geometry.dispose();shadows.material.dispose();map.dispose()
    for(const batch of batches.values())for(const m of batch){m.removeFromParent();m.dispose();m.geometry.dispose()}
    for(const m of materials)m.dispose()
    for(const [m,{original}] of skins)if(m.geometry!==original){m.geometry.dispose();m.geometry=original}
  }
  function mask(ids,pos){hidden=ids;dirty=true;update(pos)}
  return {mount,update,dispose,mask,lighting,previewCar,park(v){parked.set(v.id,v);dirty=true},remove(v){parked.delete(v.id);dirty=true}}
}
