import * as T from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { kit } from '../../src/shared/utils/draw.js'
import { architecture } from '../../src/world/buildings/architecture.js'
import { garden } from '../../src/world/vegetation/garden.js'
import { polygonShape } from '../../src/world/buildings/blocks.js'
import { water, waterLevel, footprints, gateway } from '../../src/world/map/layout.js'
import {gateParking} from '../../src/world/roads/north-parking.js'
import {guardPosts,posts} from '../../src/actors/npc/patrol.js'
import { rowingBoat } from '../../src/vehicles/boat/boat.js'
import { student,prepareAvatar } from '../../src/actors/player/people.js'
import { crankAngle,gearRatio,wheelRadius,pedalHalf,soleOffset } from '../../src/vehicles/bicycle/cycling.js'

import {bake} from '../../src/shared/utils/static-mesh.js'
import {interior} from '../../src/world/interiors/interior.js'
import {sites} from '../../src/world/map/places.js'
import {shopKeeper} from '../../src/gameplay/shopping/convenience.js'

function download(data,name){
  const link=document.createElement('a');link.download=name
  link.href=URL.createObjectURL(new Blob([data],{type:'model/gltf-binary'}));link.click()
}

// Retain the campus coordinate system so the gate can also be appended to the full Blender file.
export async function northGateAsset(){
  const source=new T.Scene(),k=kit(source),scene=new T.Scene()
  await architecture(k);gateParking(k);guardPosts(k);k.finish()
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.81}),bounds=new T.Box3()
  for(const item of [...source.children]){
    const {zone=''}=item.userData
    if(!/^(NorthGate_|Zhaobi|GuardPost)/.test(zone))continue
    if(zone==='GuardPost'&&bounds.setFromObject(item).min.x>posts[0].x+5)continue
    const piece=item.isInstancedMesh?bake(item,mat):item
    if(piece.material.isMeshLambertMaterial){
      const m=piece.material
      piece.material=new T.MeshStandardMaterial({color:m.color,map:m.map,roughness:.85,side:m.side,vertexColors:m.vertexColors})
    }
    if(!piece.name)piece.name=zone+'_Detail'
    scene.add(piece)
  }
  const parts=['NorthGate_Arch','NorthGate_CarvedPiers','NorthGate_Square','NorthGate_Address','NorthGate_Calligraphy','Zhaobi_Calligraphy',
    'NorthGate_CenterBooth','NorthGate_Barrier_East','NorthGate_Barrier_West']
  const data=await new GLTFExporter().parseAsync(scene,{binary:true,maxTextureSize:1024})
  const result=await new GLTFLoader().parseAsync(data,'')
  for(const name of parts)if(!result.scene.getObjectByName(name))throw Error(`Missing gate part: ${name}`)
  download(data,'NorthGate.glb')
  return {objects:scene.children.length,bytes:data.byteLength,origin:[gateway.x,gateway.z]}
}

export async function rooms(){
  const scene=new T.Scene()
  const matte=new T.MeshStandardMaterial({vertexColors:true,roughness:.74})
  const light=new T.MeshStandardMaterial({color:0xbce6eb,emissive:0xc4eaff,emissiveIntensity:1.85,roughness:.26})
  const models=[['09 Dorm 303','303 宿舍',3],['10 Third floor','',3],['11 Student kitchen','学生厨房',1],['12 Reading room','书院阅览室',1],
    ['32 Library lobby','',2,1],['33 Study hall','自习室',2,1],['36 Electronic reading','二楼电子阅览区',2,1],
    ['37 Study pods','单人学习舱',2,1],['38 Seminar','研讨室 1',2,1],['39 Donations','四楼赠书专区',4,1],
    ['40 Shop','一楼 7-Eleven',1,24],['41 Chunlin dorm','303 宿舍',3,11],['42 Arena','主球场',1,7],
    ['43 Social sciences','三楼中文社科书库',3,1],['44 Seminar lobby','研讨室',2,1],
    ['61 Chunhua 4102','4102 教室',1,17],['62 Computing','2F 计算机实验室',2,3],
    ['63 Teaching lab','1F 物理实验室',1,4],['64 Anatomy gallery','2F 局解实验室',2,20],
    ['65 Dance studio','一楼舞房',1,3]]
  for(const [i,[name,room,floor,site=9]] of models.entries()){
    const model=interior(sites[site],room,floor),group=new T.Group()
    group.name=name;group.position.x=32*i;scene.add(group)
    if(model.shop){
      await prepareAvatar()
      const keeper=shopKeeper(group)
      keeper.root.position.set(model.guidePos[0],0,model.guidePos[1]);keeper.root.rotation.y=Math.PI
      keeper.animate(.3)
    }
    for(const item of [...model.scene.children]){
      if(!item.isMesh)continue
      const piece=item.isInstancedMesh?bake(item,matte):item
      if(model.windows.includes(piece.material))piece.material=light
      else if(piece.material.isMeshLambertMaterial)piece.material=new T.MeshStandardMaterial({map:piece.material.map,roughness:.71})
      piece.userData.room=name;group.add(piece)
    }
  }
  const data=await new GLTFExporter().parseAsync(scene,{binary:true})
  const check=await new GLTFLoader().parseAsync(data,'')
  for(const [name] of models){
    const g=check.scene.children.find(o=>o.userData.name===name||o.name===name.replaceAll(' ','_'))
    if(!g||g.children.length<4)throw Error('Missing room '+name)
  }
  download(data,'Chunfeng-Rooms.glb');return {sets:models.length,bytes:data.byteLength}
}

export async function rider(){
  const scene=new T.Scene(),hero=student(scene,0xfffbef,0x22475b,true),npc=student(scene,0x99c3d1,0x213036,false,2,true)
  const times=[],motion=[],frames=48
  hero.root.name='Student';npc.root.visible=false
  hero.root.traverse(o=>{
    if(!o.name)o.name='CyclePart_'+o.id
    if(o.isGroup)motion.push({o,positions:[],rotations:[]})
    if(o.isMesh&&o.material.transparent)o.visible=false
  })
  let maxGap=0,tests=0
  for(let frame=0;frame<=frames;frame++){
    const time=frame/24,distance=time*2*Math.PI*gearRatio*wheelRadius
    times.push(time)
    for(const person of [hero,npc]){
      const phase=crankAngle(distance)
      person.animate(time,phase,7.8,true,0);person.root.updateMatrixWorld(true)
      for(const [side,sign] of [['Right',1],['Left',-1]]){
        const foot=person.root.getObjectByName(side+'Foot'),pedal=person.root.getObjectByName(side+'Pedal')
        const sole=foot.localToWorld(new T.Vector3(0,-soleOffset,-.055))
        const top=pedal.localToWorld(new T.Vector3(0,pedalHalf,0))
        if(Math.abs(top.z+sign*.17*Math.sin(time*2*Math.PI))>1e-6)throw Error('Wrong pedal direction')
        maxGap=Math.max(maxGap,sole.distanceTo(top));tests++
      }
      if(Math.abs(person.root.getObjectByName('FrontWheel').rotation.x+distance/wheelRadius)>1e-6)throw Error('Wheel slip')
    }
    for(const {o,positions,rotations} of motion){positions.push(...o.position.toArray());rotations.push(...o.quaternion.toArray())}
  }
  if(maxGap>.0001)throw Error('Shoe/pedal mismatch '+maxGap)
  const tracks=motion.flatMap(({o,positions,rotations})=>[
    new T.VectorKeyframeTrack(o.name+'.position',times,positions),new T.QuaternionKeyframeTrack(o.name+'.quaternion',times,rotations)
  ])
  npc.root.removeFromParent()
  const data=await new GLTFExporter().parseAsync(scene,{binary:true,animations:[new T.AnimationClip('ForwardCycling',2,tracks)]})
  const glb=await new GLTFLoader().parseAsync(data,'')
  if(glb.animations.length!==1)throw Error('Missing motion')
  download(data,'Rider.glb');return {frames,tests,maxGap,tracks:glb.animations[0].tracks.length}
}

export async function save(){
  const scene=new T.Scene();scene.name='SMU Shunde'
  scene.userData={credit:'© OpenStreetMap contributors, https://www.openstreetmap.org/copyright (ODbL)',
    references:'SMU Shunde master plan, local DJI aerial images and 720yun Welcome Season, 邑视界 / 区靖蔚. Estimated photo-based reconstruction.',
    originWGS84:[113.2237155,22.793],axes:'X west, Y up, Z north, metres',geometry:'Footprints from open map data. Heights and facades approximate.'}
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.84})
  for(const [name,create] of [['Architecture and bridges',architecture],['Campus grounds',garden]]){
    const group=new T.Group();group.name=name;scene.add(group)
    const k=kit(group);await create(k)
    if(create===garden)rowingBoat(group,k)({boat:false},0,0,0)
    k.finish()
    for(const m of [...group.children]){
      if(m.name==='Surroundings')group.remove(m)
      if(m.isInstancedMesh){group.add(bake(m,mat));group.remove(m)}
    }
  }
  const lake=new T.Mesh(new T.ShapeGeometry(water.map(polygonShape)).rotateX(-Math.PI/2),new T.MeshStandardMaterial({color:0x31695e,roughness:.35}))
  lake.position.y=waterLevel;lake.name='Water_22069852_1580069573';scene.add(lake)
  const cache=new Map()
  scene.traverse(m=>{
    if(!m.material?.isMeshLambertMaterial)return
    const old=m.material
    if(!cache.has(old))cache.set(old,new T.MeshStandardMaterial({color:old.color,map:old.map,roughness:.9,side:old.side,alphaTest:old.alphaTest,vertexColors:old.vertexColors}))
    m.material=cache.get(old)
  })
  const data=await new GLTFExporter().parseAsync(scene,{binary:true,maxTextureSize:1024})
  const result=await new GLTFLoader().parseAsync(data,'')
  let confirmed=0
  result.scene.traverse(m=>{
    const identity=m.userData.osmId??m.userData.modelId
    if(!identity)return
    const b=footprints.find(b=>b.id===identity),box=new T.Box3().setFromObject(m)
    if(!b||Math.max(Math.abs(box.min.x-b.box.left),Math.abs(box.max.x-b.box.right),Math.abs(box.min.z-b.box.top),Math.abs(box.max.z-b.box.bottom))>.001)throw Error(`Bad bounds: ${m.name}`)
    confirmed++
  })
  if(confirmed!==footprints.length)throw Error(`Only ${confirmed} building meshes reloaded`)
  download(data,'Shunde-Campus.glb')
  return {confirmed,bytes:data.byteLength}
}
