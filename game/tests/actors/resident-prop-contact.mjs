import assert from 'node:assert/strict'
import {Box3,Group,Matrix4,Vector3} from 'three'
import {prepareAvatar} from '../../src/actors/avatar/avatar-runtime.js'
import {modelFor} from '../../src/actors/npc/named-actors.js'
import {gaitPhase} from '../../src/actors/animation/avatar-gait.js'
import {actorTiming} from '../../src/actors/animation/clip-player.js'
import {profiles} from '../../src/narrative/characters/named-profiles.js'

await prepareAvatar()
const {abs,min,max,hypot}=Math
const v=new Vector3(),point=new Vector3(),local=new Matrix4(),toProp=new Matrix4(),box=new Box3()
const axes=Array.from({length:7},(_,i)=>new Vector3(Math.cos(i*Math.PI/12),0,Math.sin(i*Math.PI/12)))

// Signed distance to the gripping surfaces in prop space, in metres.
function gripGap(prop,{x,y,z}){
  if(prop==='umbrella')return max(hypot(x,z)-.013,abs(y+.802)-.142)
  if(prop==='notes')return max(abs(x-.083)-.0935,abs(y-.09)-.1235,abs(z-.045)-.019)
  if(prop==='camera')return max(abs(x-.038)-.0725,abs(y-.073)-.0315,abs(z)-.047)
  if(prop==='tea')return max(hypot(x,y-.084)-.039,z-.072,-.068-z)
  return max(hypot(x,y-.09)-.012,z-.078,-.15-z)
}

function measure(skin,item,prop){
  local.copy(skin.matrixWorld).invert()
  toProp.copy(item.matrixWorld).invert()
  const body=axes.map(()=>Infinity),arm=axes.map(()=>-Infinity)
  const rain=prop==='umbrella',side=rain?'R':'L'
  let hand=Infinity,head=Infinity,shaft=Infinity
  box.makeEmpty()
  if(!rain)for(let i=0;i<item.geometry.attributes.position.count;i++){
    box.expandByPoint(item.getVertexPosition(i,v).applyMatrix4(item.matrixWorld).applyMatrix4(local))
  }
  skin.traverseVisible(mesh=>{
    if(!mesh.isSkinnedMesh||!/^(Student|Layer|CampusLOD1|Arms|Hands|Face|Profile|Glasses)/.test(mesh.name))return
    const face=/^(Face|Profile|Glasses)/.test(mesh.name)
    if(face&&box.max.y<1.46)return
    const {skinIndex}=mesh.geometry.attributes
    for(let i=0;i<skinIndex.count;i++){
      const bone=mesh.skeleton.bones[skinIndex.getX(i)].name
      const torso=/^(Chest|Spine|Pelvis)$/.test(bone),palm=bone[0]===side&&/(Palm|Digit)/.test(bone)
      if(!face&&!torso&&!palm&&bone!==side+'Forearm')continue
      mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld)
      if(palm)hand=min(hand,gripGap(prop,point.copy(v).applyMatrix4(toProp)))
      else if(rain){
        const {x,y,z}=point.copy(v).applyMatrix4(toProp)
        shaft=min(shaft,max(hypot(x,z)-.013,-.944-y,y-.283))
      }
      v.applyMatrix4(local)
      if(rain)v.x=-v.x
      if(face){head=min(head,v.z-box.max.z);continue}
      for(let j=0;j<axes.length;j++){
        const projection=v.dot(axes[j])
        if(torso)body[j]=min(body[j],projection)
        else arm[j]=max(arm[j],projection)
      }
    }
  })
  // A positive gap on any one axis separates the entire sampled forearm from the shirt.
  const sleeve=max(...body.map((edge,i)=>edge-arm[i]))
  if(rain)return {sleeve,hand,shaft}
  return {sleeve,hand,head,front:body.at(-1)-box.max.z}
}

const cases=[['lin-zhixia','read'],['zhou-yuan','notes'],['lu-jingming','check'],['prof-li','brief'],
  ['liang-jiawen','camera'],['fang-xiaotong','tea'],['jie','repair'],['tan-sui','camera']]
const rows=[]
for(const [id,activity] of cases){
  const index=profiles.findIndex(p=>p.id===id),profile=profiles[index],root=new Group()
  const scale=profile.height/1.76,width=scale*profile.appearance.build
  root.scale.set(width,scale,width);root.position.set(87,3,-172)
  const person={profile,root,seed:index*.819,phase:index*1.721},model=modelFor(person)
  const prop=['read','check','brief'].includes(activity)?'notes':activity
  const cadence=actorTiming(id,index).cadence,palm=model.skin.getObjectByName('LPalm')
  const chest=model.skin.getObjectByName('Chest')
  const row={activity,sleeve:Infinity,hand:Infinity,maxGap:-Infinity,head:Infinity,front:Infinity,step:0,rise:0}
  let last,item
  for(let frame=0;frame<600;frame++){
    const t=frame/60
    person.range=frame%150<90?2:13
    person.speed=t>=5.5&&t<8.5?profile.speed:0
    root.rotation.y=.6*Math.sin(t)
    root.translateZ(-person.speed/60)
    person.phase+=gaitPhase(person.speed/60/scale,person.speed)*cadence
    person.greet=frame===180
    model.update(t,activity,t>=6&&t<7);root.updateMatrixWorld(true)
    item??=palm.getObjectByName('ResidentProp_'+prop)
    assert(item?.visible&&item.parent===palm,id+' lost grip')
    const hand=model.skin.worldToLocal(palm.getWorldPosition(new Vector3()))
    row.rise=max(row.rise,hand.y)
    // Exclude whole-body foot planting and LOD height changes from the grip step.
    hand.sub(model.skin.worldToLocal(chest.getWorldPosition(v)))
    if(last)row.step=max(row.step,last.distanceTo(hand))
    last=hand
    if(frame%5)continue
    const gaps=measure(model.skin,item,prop)
    for(const key in gaps)row[key]=min(row[key],gaps[key])
    row.maxGap=max(row.maxGap,gaps.hand)
    assert(gaps.hand<.006,`${id} ${activity} at ${t}s, range ${person.range}: hand gap ${gaps.hand*1000} mm`)
    if(prop==='camera'||prop==='tea'){
      const dir=prop==='camera'?v.set(0,1,0):v.set(0,0,-1)
      dir.transformDirection(item.matrixWorld).transformDirection(local)
      assert(prop==='camera'?dir.z<-.95:dir.y>(person.speed&&t>6?.95:.68),`${activity} tilted at ${t}`)
    }
  }
  for(const change of [{seated:true},{seated:false,down:true,fell:10},{down:false,range:24},{range:2}]){
    Object.assign(person,change);model.update(10,activity,false)
    assert.equal(item.visible,!(person.seated||person.down||person.range>=24))
  }
  model.update(10.1,'portrait',false);assert(!item.visible)
  rows.push(row)
}
console.table(rows)
for(const row of rows){
  assert(Number.isFinite(row.sleeve)&&row.sleeve>.002&&row.front>.002&&row.hand>-.006,JSON.stringify(row))
  assert(row.step<.07,JSON.stringify(row))
  if(['camera','tea'].includes(row.activity)){
    assert(Number.isFinite(row.head)&&row.head>.002,JSON.stringify(row))
    assert(row.rise>(row.activity==='camera'?1.53:1.34),JSON.stringify(row))
  }
}

// The umbrella is a sibling of the rig. Check the final grip after greetings,
// torso gestures and LOD changes, both with and without an occupied left hand.
const rainCases=[['wang','guard'],['he-yutong','watch'],...cases]
const rainRows=[]
for(const [id,activity] of rainCases){
  const index=profiles.findIndex(p=>p.id===id),profile=profiles[index],root=new Group()
  const scale=profile.height/1.76,width=scale*profile.appearance.build
  root.scale.set(width,scale,width);root.position.set(-23,2,137)
  const person={root,profile,phase:index*1.721,seed:index*.819},model=modelFor(person)
  const palm=model.skin.getObjectByName('RPalm')
  const row={activity,minGrip:Infinity,maxGrip:-Infinity,sleeve:Infinity,shaft:Infinity,offset:0}
  let umbrella
  for(let frame=0;frame<240;frame++){
    const t=frame/60
    person.range=[2,13,29,2][Math.floor(frame/30)%4]
    person.greet=frame===5;person.talking=frame===130
    person.speed=frame<120?0:profile.speed
    person.phase+=gaitPhase(person.speed/60/scale,person.speed)
    root.rotation.y=t;root.translateZ(-person.speed/60)
    model.update(t,activity,true);root.updateMatrixWorld(true)
    umbrella??=root.getObjectByName('Umbrella')
    assert(umbrella?.visible,id+' missing umbrella')
    umbrella.worldToLocal(palm.localToWorld(v.set(0,.075,0)))
    row.offset=max(row.offset,hypot(v.x-.046,v.y+.802,v.z))
    if(frame%5)continue
    const {hand,sleeve,shaft}=measure(model.skin,umbrella,'umbrella')
    row.minGrip=min(row.minGrip,hand);row.maxGrip=max(row.maxGrip,hand)
    row.sleeve=min(row.sleeve,sleeve);row.shaft=min(row.shaft,shaft)
  }
  model.update(4,activity,false);assert(!umbrella.visible)
  person.down=true;person.fell=4
  model.update(4.1,activity,true);assert(!umbrella.visible)
  rainRows.push(row)
}
console.table(rainRows)
for(const r of rainRows){
  assert(r.offset<.0001&&r.minGrip>-.003&&r.maxGrip<.003,JSON.stringify(r))
  assert(Number.isFinite(r.sleeve)&&r.sleeve>.002&&r.shaft>.002,JSON.stringify(r))
}
