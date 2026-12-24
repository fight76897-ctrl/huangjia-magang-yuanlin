import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {PNG} from 'pngjs'
import {Color,DataTexture,SRGBColorSpace,Triangle} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {matchSkinTone,skinBase} from '../../src/actors/wardrobe/skin-tone.js'
import {prepareAvatar,crowdStudent} from '../../src/actors/avatar/avatar-runtime.js'

const hash=data=>createHash('sha256').update(data).digest('hex')
const bytes=readFileSync('src/actors/assets/hero-toon.glb')
const offset=28+bytes.readUInt32LE(12)
const loader=new GLTFLoader().register(({json})=>({
  name:'PortraitPNG',
  async loadTexture(index){
    const image=json.images[json.textures[index].source],view=json.bufferViews[image.bufferView]
    const start=offset+view.byteOffset
    const {data,width,height}=PNG.sync.read(bytes.subarray(start,start+view.byteLength))
    const texture=new DataTexture(data,width,height)
    texture.colorSpace=SRGBColorSpace
    return texture
  }
}))
const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')

// Decode the runtime WebPs in memory. Without FFmpeg, only the measured mean
// for these exact assets is valid, and the output explicitly identifies it.
let sampling='UV'
function textile(name,digest,mean){
  const input=readFileSync(`src/actors/assets/textiles/${name}-base.webp`)
  const result=spawnSync('ffmpeg',['-v','error','-i','pipe:0','-f','image2pipe','-vcodec','png','pipe:1'],{input,maxBuffer:4e6})
  if(result.error?.code==='ENOENT'){
    assert.equal(hash(input),digest,`Install FFmpeg to measure the updated ${name} map`)
    sampling='pinned WebP means'
    return {width:1,height:1,data:mean}
  }
  assert.equal(result.status,0,result.stderr?.toString())
  return PNG.sync.read(result.stdout)
}
const skin=textile('skin','f57ec6bd6e32a6802b148f256e4ec975870efa80e8e35c848d5f0cc3d97594ea',[238,236,234])
const fabric=textile('fabric','f5ee9996a75df3f33b881e19093efc38a5b37b5b24c2e4a170418dca68b663ba',[238,237,234])
const parts=[]
scene.traverse(mesh=>{
  if(!mesh.isSkinnedMesh)return
  const {color}=mesh.geometry.attributes
  parts.push({mesh,before:color.clone(),material:mesh.material,map:mesh.material.map})
})
function geometryHash(){
  const digest=createHash('sha256')
  for(const {mesh} of parts){
    const {attributes,morphAttributes,index}=mesh.geometry
    if(index)digest.update(index.array)
    for(const [key,attr] of Object.entries(attributes))if(key!=='color')digest.update(attr.array)
    for(const attr of Object.values(morphAttributes).flat())digest.update(attr.array)
  }
  return digest.digest('hex')
}
const geometry=geometryHash()
matchSkinTone(scene)
assert.equal(geometryHash(),geometry,'Geometry, UV, skin weights or morph targets changed')

// LOD simplification changes vertex density, especially under the chin. Use
// incident triangle area so those extra vertices do not dominate the median.
function surfaceWeights({index,attributes:{position}}){
  const weights=new Float64Array(position.count),tri=new Triangle()
  for(let i=0;i<index.count;i+=3){
    const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2)
    const area=tri.setFromAttributeAndIndices(position,a,b,c).getArea()/3
    weights[a]+=area;weights[b]+=area;weights[c]+=area
  }
  return weights
}

const groups={M:{},F:{}},texel=new Color(),rgb=new Color()
function sample(attribute,i,material,uv,map){
  rgb.fromBufferAttribute(attribute,i).multiply(material.color)
  if(map){
    const pixel=(u,size)=>Math.floor((u-Math.floor(u))*size)
    const j=4*(pixel(uv.getY(i),map.height)*map.width+pixel(uv.getX(i),map.width))
    const d=map.data
    rgb.multiply(texel.setRGB(d[j]/255,d[j+1]/255,d[j+2]/255,SRGBColorSpace))
  }
  return rgb.convertLinearToSRGB().toArray().map(x=>Math.round(255*x))
}

let protectedVertices=0,changed=0
for(const {mesh,before,material,map} of parts){
  assert.equal(mesh.material,material)
  assert.equal(mesh.material.map,map)
  assert.equal(material.color.getHex(),0xffffff,mesh.name+' shared material tint')
  const {color,position,skinIndex,uv}=mesh.geometry.attributes
  const sex=mesh.name.slice(-1),name=mesh.name.slice(0,-1)
  // The throat of the sculpted heads is painted on the portrait atlas as well.
  const portrait=name==='Face'||name==='Profile'||material.name==='Portrait'+sex,lod=name.startsWith('CampusLOD')
  const legs=name==='Shorts'||name==='Pleats'
  const image=portrait?map.image:legs?fabric:lod?null:skin
  const weights=surfaceWeights(mesh.geometry)
  let edited=0
  for(let i=0;i<color.count;i++){
    const old=rgb.fromBufferAttribute(before,i).convertLinearToSRGB()
    // An independent sRGB mask on the original mixed meshes excludes all
    // cloth, trims, shoes and socks, including decimated colour transitions.
    const exposed=(legs||lod)&&(old.r-old.g)*255>35&&(old.g-old.b)*255>10
    if(legs||lod){
      const r=color.getX(i),g=color.getY(i),b=color.getZ(i)
      assert.equal(r>1.24*g&&g>1.1*b,exposed,`${mesh.name} mixed skin mask ${i}`)
    }
    const eligible=portrait||['Neckline','Arms','Hands'].includes(name)||exposed
    // Bright complexions are kept in float colours, so compare to rounding.
    const near=key=>Math.abs(before[key](i)-color[key](i))<1e-6
    const same=near('getX')&&near('getY')&&near('getZ')
    assert(near('getW'),mesh.name+' alpha')
    if(!eligible){
      assert(same,`${mesh.name} protected vertex ${i}`)
      protectedVertices++
      continue
    }
    if(!same)edited++
    if((name==='Face'||name==='Profile')&&position.getZ(i)>=-.06)continue
    const bone=mesh.skeleton.bones[skinIndex.getX(i)].name
    let region=name
    if(name==='Neckline')region=bone==='Skull'?'Ear':'Neck'
    if(lod)region+=bone==='Skull'?'Ear':['Chest','Neck'].includes(bone)?'Neck':'Arm'
    const group=groups[sex][region]??={before:[],after:[]}
    group.before.push({rgb:sample(before,i,material,uv,image),weight:weights[i]})
    group.after.push({rgb:sample(color,i,material,uv,image),weight:weights[i]})
  }
  if(legs)assert(edited>600,mesh.name+' bare leg count '+edited)
  changed+=edited
}

function quantile(pixels,q){
  const threshold=q*pixels.reduce((sum,p)=>sum+p.weight,0)
  return [0,1,2].map(k=>{
    let total=0
    const sorted=[...pixels].sort((a,b)=>a.rgb[k]-b.rgb[k])
    return sorted.find(p=>(total+=p.weight)>=threshold).rgb[k]
  })
}
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]))
const hex=rgb=>'#'+rgb.map(v=>v.toString(16).padStart(2,'0')).join('')
const report={}
for(const [sex,parts] of Object.entries(groups)){
  const swatches={},distances={before:[],after:[]}
  const face={before:quantile(parts.Face.before,.5),after:quantile(parts.Face.after,.5)}
  // The ears are sculpted into the face, no longer a part of the neckline.
  for(const key of ['Face','Profile','Neck','Hands','Arms','Shorts','Pleats',
    'CampusLOD0Arm','CampusLOD0Neck','CampusLOD1Arm','CampusLOD1Neck']){
    const region=parts[key]
    assert(region?.after.length>(key.startsWith('Campus')?40:100),`${sex} missing ${key} ${region?.after.length}`)
    swatches[key]=[]
    for(const stage of ['before','after']){
      const median=quantile(region[stage],.5)
      swatches[key].push(hex(median))
      if(key!=='Face')distances[stage].push(distance(median,face[stage]))
    }
    if(['Ear','Neck','Face','Profile'].includes(key)){
      const contrast=p=>distance(quantile(p,.1),quantile(p,.9))
      assert(contrast(region.after)>=.45*contrast(region.before),`${sex} flattened ${key} shading`)
    }
  }
  const maxGap=Object.values(distances).map(values=>+Math.max(...values).toFixed(2))
  report[sex]={swatches,maxGap}
  assert(maxGap[1]<9&&maxGap[1]<maxGap[0]*.35,JSON.stringify(report[sex]))
}
const versions=()=>parts.map(({mesh})=>[mesh.geometry.attributes.color.version,hash(mesh.geometry.attributes.color.array)])
const once=versions()
matchSkinTone(scene)
matchSkinTone(scene.clone())
assert.deepEqual(versions(),once,'Recolouring shared templates must be idempotent')

// Two pooled NPCs share the same vertex buffers and shirt, but their material
// variants must survive alternating IDs, short/long sleeves and detail changes.
await prepareAvatar()
const dark=crowdStudent(),light=crowdStudent(),dyes=[0xb97950,0xffd2ad]
const at=(actor,key)=>actor.root.getObjectByName(key)
const shared=new Map()
dark.root.traverse(o=>{
  if(!o.isMesh)return
  assert.equal(o.geometry,at(light,o.name).geometry,o.name+' must share geometry')
  const attr=o.geometry.getAttribute('color')
  shared.set(o.name,{geometry:o.geometry,attr,digest:hash(attr.array),version:attr.version})
})
const mixedGain=mesh=>{
  const shader={vertexShader:'#include <color_vertex>',fragmentShader:'#include <opaque_fragment>',uniforms:{}}
  mesh.material.onBeforeCompile(shader)
  assert.match(shader.vertexShader,/skinGain/)
  if(mesh.name.startsWith('CampusLOD')){
    assert.equal(shader.uniforms.campusTint.value.getHex(),0x529ed4)
    assert.match(shader.vertexShader,/campusTint/)
  }
  return shader.uniforms.skinGain.value
}
for(const [female,sex,base,lid] of [[false,'M',skinBase('M'),skinBase('M',true)],[true,'F',skinBase('F'),skinBase('F',true)]]){
  for(const [detail,layer,skirt] of [[0,1,2],[1,1,2],[0,2,3],[1,2,3],[0,1,2]]){
    // Skirts are only in the women's wardrobe.
    const lower=female?skirt:2
    const names=detail?['Profile','Features','CampusLOD1']:['Face','Lids','Neckline',layer===1?'Arms':'Hands',lower===2?'Shorts':'Pleats']
    const set=(actor,skin,id)=>actor.update({id,style:+female,speed:0,posePhase:0,range:detail?10:3,carry:-1,
      appearance:{female,skin,layer,lower,face:2,accessories:[]}},1.2,0x529ed4,detail)
    set(dark,dyes[0],1);set(light,dyes[1],2)
    const stock=names.map(part=>at(dark,part+sex).material)
    for(const [i,actor] of [dark,light].entries())for(const part of names){
      const mesh=at(actor,part+sex)
      assert(mesh.visible,mesh.name)
      const lids=part==='Lids'||part==='Features'
      const gain=lids||['Shorts','Pleats','CampusLOD1'].includes(part)?mixedGain(mesh):mesh.material.color
      // Shorts and skirts carry the dye of the cloth, which the legs must not take on.
      const dye=['Shorts','Pleats'].includes(part)?mesh.material.color:new Color(1,1,1)
      assert.equal(new Color(lids?lid:base).multiply(gain).multiply(dye).getHex(),dyes[i],mesh.name)
    }
    if(!detail)for(const part of ['Gaze','Lips','Brow'])assert.equal(at(dark,part+sex).material,at(light,part+sex).material)
    set(dark,dyes[1],3)
    for(const name of names)assert.equal(at(dark,name+sex).material,at(light,name+sex).material,name+' shared tint variant')
    set(dark,dyes[0],4)
    names.forEach((part,i)=>assert.equal(at(dark,part+sex).material,stock[i],part+' pooled material restore'))
  }
}
for(const [name,{geometry,attr,digest,version}] of shared){
  for(const actor of [dark,light])assert.equal(at(actor,name).userData.stockGeometry??at(actor,name).geometry,geometry,name)
  assert.equal(geometry.getAttribute('color'),attr,name)
  assert.equal(hash(attr.array),digest,name)
  assert.equal(attr.version,version,name)
}
console.log(JSON.stringify({sampling,changed,protectedVertices,sharedMeshes:shared.size,report},null,2))
