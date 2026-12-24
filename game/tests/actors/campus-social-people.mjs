import {benchCouple,castOf,seatRemarks,stareRemarks} from '../../src/actors/npc/campus-couples.js'
import assert from 'node:assert/strict'
import * as T from 'three'
import {Capsule} from 'three/addons/math/Capsule.js'
import {PNG} from 'pngjs'
import {campusSocial} from '../../src/actors/npc/campus-social.js'
import {prepareAvatar} from '../../src/actors/avatar/avatar-runtime.js'
import {prepareHerd} from '../../src/actors/animals/wetland-herd.js'
import {kit} from '../../src/shared/utils/draw.js'
import {pavilions} from '../../src/world/props/landmarks.js'
import {pavilion,roads,segmentDistance,walkable,wet} from '../../src/world/map/layout.js'
import {courtFencing} from '../../src/world/props/court-fencing.js'

await prepareAvatar()
globalThis.self=globalThis
globalThis.createImageBitmap=async blob=>PNG.sync.read(Buffer.from(await blob.arrayBuffer()))
await prepareHerd()
const scene=new T.Scene(),k=kit(scene)
// Build the real octagonal pavilion and court collision shapes. No raster canvas is needed here.
const ctx=new Proxy({createImageData:(w,h)=>({data:new Uint8Array(w*h*4)}),
  createLinearGradient:()=>({addColorStop(){}})},{get:(o,key)=>o[key]??(()=>{})})
globalThis.document={createElement:()=>({getContext:()=>ctx})}
try{pavilions(k,new T.MeshBasicMaterial())}finally{delete globalThis.document}
courtFencing(k)
// Couples are drawn at random. The first draw of every list gives a man and a
// woman in short sleeves, whose hands this test can follow.
Math.random=()=>0
const world=k.finish(),social=campusSocial(scene,world,k.benches)
const {walking,seated,farmer}=social,state={hour:12,pos:new T.Vector3(91,0,-346)}
const bodies=new Capsule(new T.Vector3(),new T.Vector3(),.335)
function clearance(p){
  assert(walkable(p.x,p.z)&&!wet(p.x,p.z))
  bodies.start.set(p.x,p.y+.346,p.z);bodies.end.set(p.x,p.y+1.42,p.z)
  assert(!world.capsuleIntersect(bodies),`Blocked at ${p.toArray()}`)
}
function skinPoints(member,meshName,center){
  const mesh=member.root.getObjectByName(meshName),v=new T.Vector3(),points=[]
  assert(mesh.visible)
  for(let i=0;i<mesh.geometry.attributes.position.count;i++){
    mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld)
    if(v.distanceToSquared(center)<.0025)points.push(v.clone())
  }
  return points
}
let maxHand=0,maxSkin=0,minX=Infinity,maxX=-Infinity
for(let i=0;i<1800;i++){
  // Track the pair with the photo camera to sample the full skinned hands through both turns.
  if(i)state.crowdFocus=walking.people[0].root.position.clone()
  social.update(i*.05,.05,state)
  assert(walking.group.visible)
  // They let go of each other's hand to stop for a hug or a kiss.
  if(walking.phase!=='walk')continue
  const [a,b]=walking.people,p=a.root.position
  minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x)
  const left=a.palm.localToWorld(new T.Vector3(0,.079,0)),right=b.palm.localToWorld(new T.Vector3(0,.079,0))
  maxHand=Math.max(maxHand,left.distanceTo(right))
  if(i%120===0){
    scene.updateMatrixWorld(true)
    const l=skinPoints(a,'ArmsM',left),r=skinPoints(b,'ArmsF',right)
    let gap=Infinity
    for(const v of l)for(const w of r)gap=Math.min(gap,v.distanceToSquared(w))
    maxSkin=Math.max(maxSkin,Math.sqrt(gap))
  }
}
// Palm bones of two flat hands lie two half palms apart: closer would mean one hand inside the other.
assert(maxX-minX>38&&maxHand>.03&&maxHand<.046&&maxSkin<.005,JSON.stringify({maxX,minX,maxHand,maxSkin}))
// A player crossing between the partners interrupts the grip once. Stay apart
// while the player is in the gap, then meet again before resuming the route.
for(const mode of ['walk','bike','scooter','car']){
  const pair=campusSocial(new T.Scene(),world).walking,eye=new T.Vector3(91,0,-346),player=eye.clone()
  const dt=1/60,step=i=>pair.update(i*dt,dt,eye,player,{hour:12})
  step(0)
  const [l,r]=pair.people,center=l.root.position.clone().lerp(r.root.position,.5)
  const forward=new T.Vector3(0,0,-1).applyQuaternion(l.root.quaternion)
  const from=center.clone().addScaledVector(forward,mode==='car'?1.65:mode==='walk'?.45:.85)
  const hit=from.clone().addScaledVector(forward,mode==='walk'?-.084:mode==='car'?-.31:-.22)
  assert.equal(pair.bump(0,from,from,dt,mode),undefined)
  assert.equal(pair.bump(0,from,from.clone().add(forward),dt,mode),undefined)
  assert.equal(pair.bump(0,from,hit.clone().setY(3),dt,mode),undefined)
  assert.equal(pair.bump(0,eye,center,dt,mode),undefined)
  const line=pair.bump(0,from,hit,dt,mode)
  assert.match(line,/路这么宽|异地恋|学分/)
  player.copy(center)
  const palm=p=>p.palm.localToWorld(new T.Vector3(0,.079,0))
  for(let i=1;i<=340;i++){
    step(i)
    assert.equal(pair.phase,'apart')
    assert.equal(pair.bump(i*dt,from,hit,dt,mode),undefined)
    for(const member of pair.people)clearance(member.root.position)
  }
  assert(palm(l).distanceTo(palm(r))>.65,mode+' hands still touching')
  player.copy(eye)
  for(let i=341;i<=405;i++)step(i)
  assert.equal(pair.phase,'walk');assert(palm(l).distanceTo(palm(r))<.046)
}
state.crowdFocus=null
state.pos.set(pavilion[0],0,pavilion[1])
social.update(90,.05,state)
assert.equal(seated.phase,'seated');assert(seated.bench.socialReserved)
const remote=k.benches.at(-1)
assert.equal(social.onSit(remote,90),remote);assert.equal(seated.phase,'seated')
const seat=social.onSit(seated.bench,90)
assert(hypotSeat(seat,seated.bench)>.6)
function hypotSeat(a,b){return Math.hypot(a.x-b.x,a.z-b.z)}
const phases=new Set(),initial=seated.people[0].root.position.clone()
let maxStep=0,last=initial.clone()
for(let i=0;i<560;i++){
  social.update(90+i*.05,.05,state)
  phases.add(seated.phase)
  if(i===18)assert(seated.bubble.visible)
  if(seated.group.visible){
    for(const p of seated.people){clearance(p.root.position);assert(hypotSeat(p.root.position,seat)>.5)}
    maxStep=Math.max(maxStep,seated.people[0].root.position.distanceTo(last))
    last.copy(seated.people[0].root.position)
  }
}
assert.deepEqual([...phases],['glance','rising','leaving','away'])
assert(last.distanceTo(initial)>20&&maxStep<.25&&!seated.group.visible)
state.pos.set(494,0,-249);social.update(146,.05,state)
assert.equal(seated.phase,'seated');assert(!farmer.group.visible)
const road=roads.find(r=>r.id==='athletics-link')
for(let i=0;i<1170;i++){
  social.update(167+i*.1,.1,state)
  assert(farmer.group.visible);assert.equal(farmer.animals.length,2)
  const p=farmer.person.root.position
  clearance(p)
  for(const a of farmer.animals){
    const q=a.root.position
    assert(a.skin.isSkinnedMesh&&a.skin.material.name==='YellowCattle')
    assert(segmentDistance(q.x,q.z,...road.points)>road.width/2+1)
    assert(q.distanceTo(p)>1.8&&q.distanceTo(p)<3.5);clearance(q)
  }
  assert(farmer.animals[0].root.position.distanceTo(farmer.animals[1].root.position)>1.24)
}
for(const [key,value] of [['raining',true],['hour',23],['quiet',true],['inside',true],['crowdDensity',0]]){
  social.update(285,.05,{...state,[key]:value})
  assert(!social.group.visible||!farmer.group.visible)
}
state.pos.set(pavilion[0],0,pavilion[1]);social.update(287,.05,state)
assert(seated.group.visible&&!seated.bubble.visible&&seated.people[0].root.position.distanceTo(initial)<.001)
console.log('Couples and roadside herd verified',{maxHand,maxSkin,maxStep,phases:[...phases]})
// Eight couples in ten are a man and a woman, 15% two women, 5% two men.
{
  const count={mixed:0,women:0,men:0},n=2000
  for(let i=0;i<n;i++){const [a,b]=castOf((i+.5)/n);count[a!==b?'mixed':a?'women':'men']++}
  assert.deepEqual(count,{mixed:1600,women:300,men:100})
  assert.equal(new Set([...seatRemarks,...stareRemarks]).size,seatRemarks.length+stareRemarks.length)
}
// A third person on the bench: one remark, then they get up and walk off.
{
  const said=[],group=new T.Group(),bench={x:91,y:.48,z:-346,length:2.6,yaw:0},couple=benchCouple(group,[bench],null,{say:text=>said.push(text),make:(parent,id,female)=>{
    const root=new T.Group();parent.add(root);const bone=()=>new T.Object3D();const parts=Object.fromEntries(['LArm','RArm','LForearm','RForearm','LPalm','RPalm'].map(name=>[name,Object.assign(bone(),{name})]))
    for(const name of ['Chest','Spine','Skull','LThigh','RThigh','LShin','RShin'])root.add(Object.assign(bone(),{name}))
    for(const s of 'LR'){root.add(parts[s+'Arm']);parts[s+'Arm'].position.set(s==='L'?-.18:.18,1.4,0);parts[s+'Arm'].add(parts[s+'Forearm']);parts[s+'Forearm'].position.y=.3;parts[s+'Forearm'].add(parts[s+'Palm']);parts[s+'Palm'].position.y=.27}
    return {root,pose(){},female,p:{posePhase:0},fore:parts.LForearm,palm:parts.LPalm,arm:parts.LArm,head:bone(),chest:bone(),spine:bone(),face:{morphTargetDictionary:{},morphTargetInfluences:[]}}
  }})
  const player={x:91,z:-342};couple.place(bench)
  for(let i=0;i<40;i++)couple.update(i*.05,.05,player,player,{hour:12,weather:0})
  assert.equal(couple.phase,'seated');assert(couple.group.visible)
  const seat=couple.onSit({x:91.4,z:-346,yaw:0},2);assert.equal(couple.phase,'glance');assert.equal(said.length,1);assert(seat.x>91.5)
  for(let i=0;i<400&&couple.phase!=='gone';i++)couple.update(2+i*.05,.05,player,player,{hour:12,weather:0,seat})
  assert.notEqual(couple.phase,'seated');assert.equal(said.length,1)
}
