import * as T from 'three'
import {student,prepareAvatar,gaitPhase} from '../../src/actors/player/people.js'
import {bodyScale} from '../../src/actors/wardrobe/character-look.js'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const clips=await prepareAvatar(),bytes=readFileSync('src/actors/assets/hero-toon.glb')
const gltf=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)))
for(const mesh of gltf.meshes)assert(!mesh.weights?.some(Boolean),'Non-neutral exported morph for '+mesh.name)
const report={sha256:createHash('sha256').update(bytes).digest('hex'),clips,skinCount:gltf.skins.length,stages:[],turns:[],standing:[]}
const scene=new T.Scene(),hero=student(scene,0xfffbef,0x22475b,true),model=hero.avatar.model,root=hero.root
const portrait=root.getObjectByName('Portrait').userData,bone=name=>model.getObjectByName(name)
const skeleton=bone('StudentM').skeleton,at=n=>bone(n).getWorldPosition(new T.Vector3())
assert(gltf.skins.every(s=>s.joints.length===skeleton.bones.length&&s.joints.every((j,i)=>gltf.nodes[j].name===skeleton.bones[i].name)))
const unit=new T.Matrix4(),heightGap=key=>Math.abs(at('L'+key).y-at('R'+key).y)*1000
for(const f of [false,true]){
  const sex=f?'F':'M';portrait.setGender(f);hero.avatar.reset();root.rotation.set(0,0,0);root.position.setScalar(0)
  hero.animate(0,0,0,false,0,false,false,false,null,{})
  skeleton.pose();root.updateMatrixWorld(true)
  let error=0
  for(const [i,b] of skeleton.bones.entries()){
    const world=model.matrixWorld.clone().invert().multiply(b.matrixWorld).multiply(skeleton.boneInverses[i])
    error=Math.max(error,...world.elements.map((v,j)=>Math.abs(v-unit.elements[j])))
  }
  assert(error<.0001)
  const sample=(step,pose)=>{
    root.updateMatrixWorld(true)
    report.stages.push({sex,step,shoulderDifferenceMm:heightGap('Arm'),ankleDifferenceMm:heightGap('Ankle'),pelvisTilt:bone('Pelvis').rotation.z,pose})
  }
  sample('bind',false)
  for(const [step,ik,corrections] of [['animation',false,false],['animation+ik',true,false],['animation+corrections',false,true],['full',true,true]]){
    hero.avatar.reset()
    for(let i=0;i<61;i++)hero.animate(i/60,0,0,false,0,false,false,false,()=>0,{ik,corrections})
    sample(step,true)
  }
  const bbox=new T.Box3(),head=new T.Box3();let triangles=0
  model.traverseVisible(o=>{
    if(!o.isSkinnedMesh)return
    assert(o.skeleton===skeleton&&o.receiveShadow&&o.castShadow)
    const box=new T.Box3().setFromObject(o,true);bbox.union(box)
    if(o.name.startsWith('Face')||o.name.startsWith('Hair'))head.union(box)
    triangles+=o.geometry.index.count/3
  })
  const faceBounds=new T.Box3().setFromObject(bone('Face'+sex),true)
  // Proportions in the bind pose. The neck belongs to the head mesh, so look
  // for the chin on the front of the face.
  const bind=bone('Face'+sex).geometry.attributes.position;let chin=Infinity,crown=-Infinity,ground=Infinity
  for(let i=0;i<bind.count;i++)if(Math.abs(bind.getX(i))<.012&&bind.getZ(i)<-.075)chin=Math.min(chin,bind.getY(i))
  model.traverseVisible(o=>{
    if(!o.isSkinnedMesh)return
    const {position}=o.geometry.attributes
    for(let i=0;i<position.count;i++){crown=Math.max(crown,position.getY(i));ground=Math.min(ground,position.getY(i))}
  })
  report.standing.push({sex,triangles,height:bbox.max.y-bbox.min.y,headRatio:(crown-ground)/(crown-chin),hairAboveScalp:head.max.y-faceBounds.max.y,soleHeight:bbox.min.y,bindError:error,bones:skeleton.bones.length})
  // The recorded idle rests on one leg: a relaxed shoulder line, both shoes on the ground.
  assert(heightGap('Arm')<25&&heightGap('Ankle')<1&&Math.abs(bbox.min.y)<.001)
  assert(report.standing.at(-1).headRatio>6.8&&report.standing.at(-1).headRatio<7.2,JSON.stringify(report.standing.at(-1)))
  const target=(part,name)=>part.morphTargetInfluences[part.morphTargetDictionary[name]]
  for(const [i,layer] of [0,5,2,0].entries()){
    portrait.layer=layer
    hero.animate(1.2+i*.1,.7*i,i===3?0:3,i===0,0,false,false,false,null,{})
    root.updateMatrixWorld(true)
    const face=bone('Face'+sex)
    assert.equal(target(face,'Jaw'),0);assert.equal(target(face,'Cheeks'),0)
    if(i===3)assert.equal(target(bone('Arms'+sex),'Handle'),0)
  }
  for(const angle of [90,-90,180,-180]){
    let maxRoll=0;const used=new Set();hero.avatar.reset()
    for(let i=0;i<115;i++){
      root.rotation.y=angle*Math.PI/180*T.MathUtils.smoothstep(i,3,42)
      hero.animate(3+i/60,0,0,false,0,false,false,false,null,{});root.updateMatrixWorld(true)
      for(const clip of model.animations.filter(c=>c.name.startsWith('Turn')))if(hero.avatar.mixer.existingAction(clip)?.enabled)used.add(clip.name)
      maxRoll=Math.max(maxRoll,Math.abs(bone('Chest').rotation.z))
    }
    assert(used.has(angle>0?'Turn Left':'Turn Right'));assert(!used.has(angle>0?'Turn Right':'Turn Left'))
    if(Math.abs(angle)===180)assert(used.has(angle>0?'Turn Around L':'Turn Around R'))
    assert(heightGap('Arm')<25)
    report.turns.push({sex,angle,used:[...used],maxRoll,settledDifferenceMm:heightGap('Arm')})
  }
}
mkdirSync('local/renders/toon',{recursive:true})
writeFileSync('local/renders/toon/rig.json',JSON.stringify(report,null,2));console.log(report.standing,report.turns.slice(0,4))
