import assert from 'node:assert/strict'
import * as T from 'three'
import {Capsule} from 'three/addons/math/Capsule.js'
import {kit} from '../../src/shared/utils/draw.js'
import {buildBanks} from '../../src/world/water/waterfront.js'
import {lakeRailings,railObstacle} from '../../src/world/water/lake-railings.js'
import {buildBridges} from '../../src/world/buildings/blocks.js'
import {water,lakeSteps,wet,waterLevel,ground,canStep,walkable,onLakeSteps,canRow,mooring,
  bridges,hong,spans,mixPoint,berthedBoats,footprints,insideBlock} from '../../src/world/map/layout.js'
import {bridgeVault,canSwim,lakeJump,lakeWade,lakeExit,lakeReturn} from '../../src/physics/movement/lake-entry.js'

// Use the in-game collision builders. Only the decorative canvas paint is stubbed.
const scene=new T.Scene(),k=kit(scene),stone=new T.MeshBasicMaterial()
const ctx=new Proxy({createImageData:(w,h)=>({data:new Uint8Array(w*h*4)}),
  createLinearGradient:()=>({addColorStop(){}})},{get:(o,key)=>o[key]??(()=>{})})
globalThis.document={createElement:()=>({getContext:()=>ctx})}
try{
  lakeRailings(k);buildBanks(k);buildBridges(k,{lotus:stone,slate:stone})
}finally{delete globalThis.document}
const world=k.finish(),body=new Capsule(new T.Vector3(),new T.Vector3(),.335)
function clear({x,y,z}){
  body.start.set(x,y+.346,z);body.end.set(x,y+1.42,z)
  return !world.capsuleIntersect(body)
}
function landing(point){
  assert(point&&walkable(point.x,point.z)&&clear(point))
  assert.equal(point.y,ground(point.x,point.z))
  assert(!footprints.some(b=>insideBlock(b,point.x,point.z)))
  assert(!wet(point.x,point.z)||onLakeSteps(point.x,point.z))
}
function inspect(jump){
  const {from,to,at,duration}=jump
  assert(duration>.5&&duration<1.5)
  assert(canSwim(to.x,to.z)&&wet(to.x,to.z))
  assert.equal(to.y,waterLevel)
  assert.deepEqual(lakeReturn(from,world),from)
  const exit=lakeExit(to,world)
  landing(exit)
  const x=exit.x+.35*Math.sin(exit.yaw),z=exit.z-.35*Math.cos(exit.yaw)
  assert(canStep(exit.x,exit.z,x,z)&&canStep(x,z,exit.x,exit.z))
  for(let i=0;i<=160;i++){
    const p=at(i/160)
    assert(clear(p),`Arc struck geometry ${JSON.stringify(p)}`)
    if(railObstacle(p.x,p.z,.334))assert(p.y>=1.39,'Below a stone cap')
    if(i===0||i===160){
      const end=i?to:from
      assert(Math.hypot(p.x-end.x,p.z-end.z,p.y-end.y)<1e-6)
    }
  }
}

for(const stair of lakeSteps){
  const {sign,at}=stair,yaw=sign*Math.PI/2
  const [x,z]=at(5.8,sign>0?2:1),from={x,y:ground(x,z),z}
  const jump=lakeJump(from,yaw,world)
  assert(jump,`No channel from ${x},${z}`);inspect(jump)
  const edge={x:at(stair.length-.01)[0],z:jump.to.z,y:stair.levels.at(-1).top}
  const wade=lakeWade(edge,edge.x+sign*.02,edge.z,world)
  assert(wade?.wading&&wade.at(.5).y===waterLevel)
  assert(canSwim(wade.at(1).x,wade.at(1).z));landing(lakeExit(wade.at(1),world))
  assert(!lakeWade(edge,edge.x-sign*.02,edge.z,world))
  assert(!lakeWade({...edge,y:edge.y+1},edge.x+sign*.02,edge.z,world))
  assert(!lakeWade({...edge,z:stair.z-7},edge.x+sign*.02,stair.z-7,world))
  assert(!lakeJump(from,-yaw,world),'Jump directed back onto the steps')
  assert(!lakeJump({...from,y:4},yaw,world),'Airborne launch')
  // Reproduce the former 12 cm dead strip immediately outside the dragon boat.
  // Cover both directions, at a finer interval than any normal game update.
  for(let i=0;i<=1600;i++){
    const d=8-Math.abs(i-800)/100
    const u=jump.to.x+sign*d,v=jump.to.z
    assert(canSwim(u,v),`Blocked ${d} m from splash at ${u}, ${v}`)
    for(const {point:[a,b],length} of berthedBoats){
      assert(Math.abs(u-a)>1.85||Math.abs(v-b)>=length/2+.48,'Berth clearance')
    }
    if(i===800)assert.equal(lakeExit({x:u,z:v},world),null,'Exit too far inland')
  }
  const ashore=lakeExit(jump.to,world)
  for(let i=0;i<=60;i++){
    const x=ashore.x-i*.1*sign
    assert(clear({x,z:ashore.z,y:ground(x,ashore.z)}))
    assert(canStep(x,ashore.z,x-.1*sign,ashore.z))
  }
  let count=0
  for(const d of [4.5,5,5.5,5.8,6,6.4,6.48]){
    let n=0
    for(let v=-18;v<=18;v+=.5)for(const delta of [-.6,-.3,0,.3,.6]){
      const [x,z]=at(d,v),path=lakeJump({x,z,y:ground(x,z)},yaw+delta,world)
      if(!path)continue
      assert(canSwim(path.to.x,path.to.z))
      for(const {point:[a,b],length} of berthedBoats)for(let j=0;j<=24;j++){
        const p=path.at(j/24)
        assert(Math.abs(p.x-a)>=1.85||Math.abs(p.z-b)>=length/2+.48,'Jump crossed a boat')
      }
      n++
    }
    if(d<6.48)assert(n>=30,`Too few launches from stair depth ${d}: ${n}`)
    count+=n
  }
  console.log('Stair',sign,{from,to:jump.to,ashore,launches:count,roundTripMetres:16})
}
assert(canSwim(...mooring)&&canRow(...mooring))
assert(!canRow(54.1,-459.3)&&canSwim(54.1,-459.3),'Swimming must not use boat clearance')
// Exact resting positions after walking up to both railings in the browser.
for(const [x,z] of [[75.06852308279394,-379.97076214475067],[-79.68750979081958,-385.0361733705892]]){
  const sign=Math.sign(x),yaw=sign*Math.PI/2,origin={x,y:ground(x,z),z}
  assert(railObstacle(x,z,.336)&&!railObstacle(x,z,.334))
  const path=lakeJump(origin,yaw,world)
  assert(path&&canSwim(path.to.x,path.to.z),'Tangent contact must allow a jump')
  assert(!lakeJump({...origin,x:x+.002*sign},yaw,world),'Launch inside railing')
  assert(!lakeJump(origin,yaw,{capsuleIntersect:()=>({depth:.0001})}),'Actual obstacle')
  landing(lakeExit(path.to,world))
}
for(const boat of berthedBoats){
  const [x,z]=boat.point
  for(let i=-10;i<=10;i++)assert(!canSwim(x,z+boat.length*i/20))
}

// One normal approach per surveyed edge, at both capsule stop and run-up distances.
for(const {ring} of water.slice(0,2)){
  let checked=0,jumps=0,touching=0
  const bank=([x,z])=>Math.abs(x)<270&&z>=-621&&z<=-345
  for(const [i,a] of ring.entries()){
    const b=ring[(i+1)%ring.length]
    if(!bank(a)||!bank(b))continue
    const [x,z]=mixPoint(a,b,.5),theta=Math.atan2(b[1]-a[1],b[0]-a[0])
    const yaw=wet(x+Math.sin(theta),z-Math.cos(theta))?theta:theta+Math.PI
    const start=d=>({x:x-d*Math.sin(yaw),z:z+d*Math.cos(yaw)})
    checked++
    if(lakeJump(start(.5),yaw,world))touching++
    const jump=lakeJump(start(1),yaw,world)
    if(!jump)continue
    inspect(jump);jumps++
  }
  console.log('Surveyed shoreline',{checked,jumps,touching})
  assert(jumps>checked*.78&&touching>checked*.75)
}

for(const bridge of bridges)for(let i=1;i<bridge.points.length;i++)for(let j=0;j<=16;j++){
  const [x,z]=mixPoint(bridge.points[i-1],bridge.points[i],j/16)
  for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2])assert(!lakeJump({x,z},yaw,world),'Bridge launch')
  assert(!lakeExit({x,z},world))
  if(bridge!==hong)assert(!canSwim(x,z),'Swimmer under a protected deck')
}
for(let i=1;i<spans;i++)assert(!canSwim(...mixPoint(...hong.points,i/spans)),'Bridge pier')
const [a,b]=hong.points,angle=Math.atan2(b[1]-a[1],b[0]-a[0]),[x,z]=mixPoint(a,b,.5)
for(const side of [-1,1]){
  let successful=0
  for(let k=2;k<=14;k++){
    const [cx,cz]=mixPoint(a,b,(k+.5)/spans),yaw=angle+(side<0?Math.PI:0)
    const xx=cx+Math.sin(yaw)*3.12,zz=cz-Math.cos(yaw)*3.12
    const start={x:xx,y:ground(xx,zz),z:zz}
    assert(!bridgeVault(start,yaw+Math.PI,world))
    assert(!bridgeVault({...start,y:start.y+.6},yaw,world))
    const path=lakeJump(start,yaw,world)
    if(!path)continue
    assert(path.vault&&path.side===side&&canSwim(path.to.x,path.to.z))
    const landing=lakeReturn(path.from,world)
    assert(landing&&clear(landing))
    for(let j=0;j<=100;j++){
      const p=path.at(j/100)
      assert(clear(p),'Hongqiao vault touched the railing')
    }
    successful++
  }
  assert(successful>=10,`Missing bridge launches, side ${side}: ${successful}`)
  console.log('Hongqiao',side,successful,'clear vaults')
}
for(let i=-80;i<=80;i++)assert(canSwim(x-.1*i*Math.sin(angle),z+.1*i*Math.cos(angle)),'Central arch')
for(const [x,z] of [[-65,-628],[-240,-344],[-120,-814],[0,-460],[0,0],[NaN,1]]){
  assert(!canSwim(x,z));assert(!lakeJump({x,z},0,world));assert(!lakeExit({x,z},world))
}
const wall=kit(new T.Scene())
wall.wall(42,-433,.48,2,3)
const blocked=wall.finish(),origin={x:42,y:0,z:-433,yaw:Math.PI/2}
assert(!lakeJump(origin,origin.yaw,blocked))
const safe=lakeReturn(origin,blocked)
assert(safe&&safe.x<origin.x-.5);landing(safe)
assert.deepEqual(lakeReturn(origin,world),origin)
assert(Math.abs(safe.x-40.9)<1e-6&&clear(safe))
for(const [name,from,yaw] of [['bank',{x:42,y:0,z:-433},Math.PI/2],['bank',{x:-43.5,y:0,z:-437},-Math.PI/2],
  ['stairs',{x:48.88,y:-1.8,z:-460},Math.PI/2],['stairs',{x:-50.56,y:-1.8,z:-459},-Math.PI/2]]){
  const jump=lakeJump(from,yaw,world)
  assert(jump);inspect(jump)
  const distance=Math.hypot(jump.to.x-from.x,jump.to.z-from.z)
  let peak=-Infinity,clearance=Infinity
  for(let j=0;j<=500;j++){
    const p=jump.at(j/500)
    peak=Math.max(peak,p.y)
    if(railObstacle(p.x,p.z,.334))clearance=Math.min(clearance,p.y-1.373)
  }
  if(name==='bank')assert(clearance>.01)
  console.log(name,{x:from.x,z:from.z,duration:jump.duration,distance,rise:peak-from.y,drop:from.y-jump.to.y,
    railClearance:Number.isFinite(clearance)?clearance:null})
}
assert(!lakeReturn(null,world)&&!lakeReturn({x:0,z:-460,yaw:0},world))
console.log('Jinghu banks, canal limits, moorings, bridges, return and 8 m continuous swims verified')
