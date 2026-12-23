import assert from 'node:assert/strict'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {archiveName,gameName,repoRoot,validateOfflineHtml} from '../../tools/build/offline-game.mjs'
import {readGameFromZip} from '../../tools/build/offline-zip.mjs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import * as T from 'three'
import {hairId,migrateHair,closetKey} from '../../src/actors/wardrobe/hair-styles.js'
import {fields,outfit} from '../../src/actors/wardrobe/character-look.js'
import {prepareAvatar,crowdStudent} from '../../src/actors/avatar/avatar-runtime.js'

const html=readFileSync(process.env.OFFLINE_HTML||'dist/index.html')
const delivery=validateOfflineHtml(html)
// A candidate can legitimately be newer than the last accepted release.
if(process.argv.includes('--published')){
  assert(html.equals(readFileSync(join(repoRoot,gameName))),'Published HTML differs from the tested build')
  assert(html.equals(readGameFromZip(join(repoRoot,archiveName))),'Published ZIP differs from the tested build')
}
const buf=readFileSync('src/actors/assets/hero-toon.glb'),loader=new GLTFLoader()
loader.register(()=>({name:'GeometryOnly',loadTexture:()=>Promise.resolve(new T.Texture())}))
const {scene,animations}=await loader.parseAsync(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length),'')
assert.equal(new Set(animations.map(c=>c.name)).size,45)
const semester=JSON.parse(readFileSync('tools/animation/semester-takes.json','utf8'))
for(const name of ['Wave','Tread','Swim',...Object.keys(semester)])assert.equal(animations.filter(c=>c.name===name).length,1)
const part=name=>scene.getObjectByName(name),skeleton=part('FaceF').skeleton
let vertices=0,weightError=0,meshes=0
scene.traverse(mesh=>{
  if(!mesh.isSkinnedMesh)return
  meshes++
  const {skinWeight,skinIndex}=mesh.geometry.attributes
  assert.deepEqual(mesh.skeleton.bones.map(b=>b.name),skeleton.bones.map(b=>b.name))
  for(const [i,m] of mesh.skeleton.boneInverses.entries())assert(m.equals(skeleton.boneInverses[i]))
  for(let i=0;i<skinWeight.count;i++){
    let sum=0
    for(let j=0;j<4;j++){
      const weight=skinWeight.getComponent(i,j)
      assert(weight>=0&&weight<=1&&skinIndex.getComponent(i,j)<skeleton.bones.length)
      sum+=weight
    }
    weightError=Math.max(weightError,Math.abs(1-sum));vertices++
  }
})
assert(weightError<1e-5)
for(const name of ['JawControl','EyeL','EyeR'])assert.equal(part(name).parent.name,'Skull')
const wear=outfit(scene)
await prepareAvatar()
const npc=crowdStudent(),other=crowdStudent()
assert.notEqual(npc.root.getObjectByName('EyeL'),other.root.getObjectByName('EyeL'))
const map=[[0,0,2,4,4,3,2,1,0,5],[0,1,2,3,3,4,5,5,0,3,5,1]]
for(const female of [false,true]){
  for(const [old,expected] of map[+female].entries()){
    const look={...fields,hair:old,hairTint:2,bag:3,outer:4}
    const memory=new Map([['hair',old],['female',female],['school',8]])
    const store=new Map([[closetKey,JSON.stringify([null,look])]])
    const storage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}
    for(let i=0;i<2;i++){
      migrateHair(memory,storage);assert.equal(memory.get('hair'),expected);assert.equal(memory.get('school'),8)
      assert.deepEqual(JSON.parse(storage.getItem(closetKey)),[null,{...look,hair:expected}])
    }
  }
  for(let hair=0;hair<6;hair++){
    const id=hairId(hair,female),mesh=part('Hair'+id)
    for(const mode of ['normal','cap','helmet','normal']){
      wear.apply({...fields,hair,access:mode==='cap'?8:0},female,false,false,mode==='helmet',0xfffbef)
      wear.animate(1,.05,2);wear.correct()
      assert(mesh.visible);assert.equal(mesh.morphTargetInfluences[mesh.morphTargetDictionary.UnderCap],Number(mode!=='normal'))
      assert.equal(scene.getObjectsByProperty('visible',true).filter(o=>o.isSkinnedMesh&&o.name.startsWith('Hair')).length,1)
    }
    for(const detail of [0,1,0]){
      npc.update({id,appearance:{female,hair},style:hair*2+Number(female),look:0,speed:0,posePhase:0,range:detail?13:2,carry:-1},hair+detail*.05,0xfffbef,detail)
      assert(npc.root.getObjectByName('Cut'+id).visible)
      assert.equal(npc.root.getObjectByName('Features'+id[0]).visible,!!detail)
    }
  }
  const face=part('Face'+(female?'F':'M')),dict=face.morphTargetDictionary
  const jaw=part('JawControl'),eye=part('EyeL')
  for(const key of ['Talk','Smile','Yawn','Pant','Open','Down','Brow','Squint','Startle','Blink']){
    face.morphTargetInfluences.fill(0);wear.animate(0,0,0);wear.correct()
    const rest=jaw.quaternion.clone(),ahead=eye.quaternion.clone()
    face.morphTargetInfluences[dict[key]]=1;wear.correct()
    if(['Talk','Yawn','Pant','Open','Startle'].includes(key))assert(jaw.quaternion.angleTo(rest)>.03)
    if(key==='Down')assert(eye.quaternion.angleTo(ahead)>.1)
    const pose=jaw.quaternion.clone();wear.correct();assert(jaw.quaternion.angleTo(pose)<1e-6)
    face.morphTargetInfluences.fill(0);wear.correct();assert(jaw.quaternion.angleTo(rest)<1e-6)
  }
}
const report={...delivery,bones:skeleton.bones.length,clips:animations.length,meshes,vertices,weightError}
const out='local/test-output/character-delivery'
mkdirSync(out,{recursive:true});writeFileSync(join(out,'release.json'),JSON.stringify(report,null,2));console.log(report)
