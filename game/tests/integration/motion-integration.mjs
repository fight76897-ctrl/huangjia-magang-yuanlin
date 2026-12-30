import * as T from 'three'
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gaitPhase,prepareAvatar} from '../../src/actors/player/people.js'
import {npcStudent} from '../../src/actors/animation/npc-motion.js'
import {bicycleFeedback} from '../../src/vehicles/traffic/vehicle-transit.js'
import {playerCar} from '../../src/vehicles/car/player-car.js'
import {boardScooter} from '../../src/vehicles/scooter/board-scooter.js'
import {performer,takes} from '../actors/motion-scenes.mjs'

const out=process.env.MOTION_OUT||'local/test-output/motion-qa'
const sha256=createHash('sha256').update(readFileSync('src/actors/assets/hero-toon.glb')).digest('hex')
const report={sha256,repeatedFrames:0,maxMatrixDelta:0,maxMorphDelta:0,pivotFrames:0,maxPivotDelta:0,scaled:[],lod:[]}
await prepareAvatar()

function repeat(root,model,label){
  const joints=[],shapes=[]
  model.traverseVisible(o=>{
    if(o.isBone)joints.push([o,o.matrixWorld.clone()])
    if(o.morphTargetInfluences?.length)shapes.push([o,o.morphTargetInfluences.slice()])
  })
  assert(joints.length>30&&shapes.length>0,label+' incomplete visible model')
  for(const force of [true,false]){
    root.updateMatrixWorld(force)
    for(const [bone,first] of joints){
      const now=bone.matrixWorld.elements
      for(let i=0;i<16;i++){
        const delta=Math.abs(now[i]-first.elements[i])
        if(!(delta<1e-7))assert.fail(`${label} ${bone.name} changed by ${delta} on repeat`)
        report.maxMatrixDelta=Math.max(report.maxMatrixDelta,delta)
      }
    }
    for(const [mesh,first] of shapes)for(let i=0;i<first.length;i++){
      const delta=Math.abs(mesh.morphTargetInfluences[i]-first[i])
      if(!(delta<1e-7))assert.fail(`${label} ${mesh.name} morph ${i} changed by ${delta}`)
      report.maxMorphDelta=Math.max(report.maxMorphDelta,delta)
    }
  }
  report.repeatedFrames++
}

function checkLod(model,sex,detailed){
  const visible=new Set()
  model.traverseVisible(o=>{if(o.isMesh)visible.add(o.name)})
  for(const name of ['Face','Soles','Gaze','Lids','Brow','Lips'])assert.equal(visible.has(name+sex),detailed,name+sex)
  for(const name of ['CampusLOD1','Profile','Features'])assert.equal(visible.has(name+sex),!detailed,name+sex)
  assert(![...visible].some(n=>n.endsWith(sex==='F'?'M':'F')),'Previous owner remained visible')
}

for(const id of ['A','B','NPC']){
  const p=performer(id)
  for(const [name,len] of takes){
    p.begin(name)
    for(let i=0;i<Math.round(len*60);i++){
      p.step(i,60);repeat(p.root,p.model,`${id} ${name} ${i}`)
    }
  }
  p.begin('cycle')
  for(let i=0;i<140;i++)p.step(i,60)
  const feedback=bicycleFeedback(p.root),input={speed:3,distance:11,braking:true,throttle:0}
  feedback.update(p.t,input);p.root.updateMatrixWorld(true)
  const torso=p.at('Torso'),before=torso.rotation.x,elbow=p.at('RForearm').matrixWorld.clone()
  feedback.update(p.t,input);p.root.updateMatrixWorld(true)
  assert.equal(torso.rotation.x,before,'Repeated braking changed lean')
  assert(elbow.equals(p.at('RForearm').matrixWorld),'Repeated braking changed arm solve')
  if(id!=='NPC'){
    const car=playerCar(p.actor),ride=boardScooter(p.actor)
    for(const mode of ['car','board','scooter']){
      const frame=p.at('RiderFrame')
      p.actor.animate(205,0,5,false,0,false,false,mode==='car')
      const offset=frame.position.clone(),lean=torso.quaternion.clone()
      for(let i=0;i<2;i++){
        if(mode==='car')car.update(205,5,12,.45)
        else ride.update(mode,205,5,12,.45)
        p.root.updateMatrixWorld(true)
        repeat(p.root,p.model,mode+' duplicate update')
      }
      if(mode==='car')car.hide();else ride.hide()
      assert(frame.position.distanceTo(offset)<1e-8&&torso.quaternion.angleTo(lean)<1e-7,mode+' saved its own overlay')
    }
  }
  if(id!=='NPC')continue
  for(const [distance,visible,detail] of [[3,true,true],[8.5,true,true],[9.1,true,false],[8.5,true,false],
    [7.9,true,true],[20.5,true,false],[21.1,false],[19.5,false],[18.9,true,false],[4,true,true]]){
    p.actor.detail(p.t,distance,false,true,p.phase);p.root.updateMatrixWorld(true)
    assert.equal(p.model.visible,visible)
    assert.equal(p.at('Torso').children.find(o=>o.isMesh).layers.mask!==0,!visible)
    if(visible){checkLod(p.model,'F',detail);repeat(p.root,p.model,'rider LOD '+distance)}
    report.lod.push({distance,visible,detail})
  }
}

// Named actors scale a separate parent. Crowd slots scale the skin itself.
// Observe a bottom tread vertex only while it stays flush with the surface.
for(const parented of [false,true])for(const fps of [30,60,120]){
  const actor=npcStudent(),model=actor.root,anchor=parented?new T.Group():model
  if(parented)anchor.add(model)
  let t=0
  for(const [style,sx,sy] of [[5,.85,1.04],[6,1.14,.95]]){
    const sex=style===5?'F':'M',p={id:style,style,speed:1.55,carry:-1,look:0,range:3,posePhase:0}
    anchor.scale.set(sx,sy,sx);anchor.position.set(0,0,0)
    const mesh=model.getObjectByName('Soles'+sex),attr=mesh.geometry.attributes.position
    const floor=(x,z)=>.03*x-.12*z,vertex=new T.Vector3(),prev=new T.Vector3()
    let index=0
    for(let i=1;i<attr.count;i++)if(attr.getY(i)<attr.getY(index))index=i
    let drift=0,contacts=0,prior=false
    for(let i=0;i<2*fps;i++){
      t+=1/fps;anchor.position.z-=p.speed/fps;anchor.position.y=floor(0,anchor.position.z)
      p.posePhase+=gaitPhase(p.speed/fps,p.speed)/sy
      actor.update(p,t,0x226644,0,anchor,floor);anchor.updateMatrixWorld(true)
      if(!i)checkLod(model,sex,true)
      mesh.getVertexPosition(index,vertex).applyMatrix4(mesh.matrixWorld)
      const support=Math.abs(vertex.y-floor(vertex.x,vertex.z))<1e-6
      if(support&&prior){contacts++;drift=Math.max(drift,vertex.distanceTo(prev)*1000)}
      prev.copy(vertex);prior=support
    }
    report.scaled.push({parented,fps,sx,sy,contacts,driftMm:drift})
    assert(contacts>5&&drift<.1,JSON.stringify(report.scaled.at(-1)))
    p.speed=0
    const joints=['Pelvis','Chest','LAnkle','RAnkle'].map(name=>model.getObjectByName(name))
    // Include multiple 152 ms foot exchanges, even at 120 Hz.
    for(let i=0;i<fps/2;i++){
      t+=1/fps;anchor.rotation.y+=.04
      const update=()=>{actor.update(p,t,0x226644,0,anchor,floor);anchor.updateMatrixWorld(true)}
      update()
      const first=joints.map(joint=>joint.matrixWorld.clone())
      update()
      for(const [k,joint] of joints.entries()){
        const delta=Math.max(...joint.matrixWorld.elements.map((n,j)=>Math.abs(n-first[k].elements[j])))
        assert(delta<1e-7,`Same-time pivot advanced twice: ${sex}/${fps}/${i} ${joint.name} ${delta}`)
        report.maxPivotDelta=Math.max(report.maxPivotDelta,delta)
      }
      report.pivotFrames++
    }
    anchor.rotation.y=0
    p.range=12;actor.update(p,t,0x226644,1,anchor,floor);anchor.updateMatrixWorld(true)
    checkLod(model,sex,false);repeat(anchor,model,'pooled '+sex)
  }
}
mkdirSync(out,{recursive:true});writeFileSync(out+'/integration.json',JSON.stringify(report,null,2))
console.log(report)
