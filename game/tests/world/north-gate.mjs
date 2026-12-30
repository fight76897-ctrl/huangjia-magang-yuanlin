import assert from 'node:assert/strict'
import {Scene,Vector3} from 'three'
import {gateway,gateIsland,gatePlaza,gateRails,entryCrossing,lanes,pathTo,ground,walkable,screenWall,mixPoint} from '../../src/world/map/layout.js'
import {routeBetween,accessible,navigator} from '../../src/world/map/routes.js'
import {gateCheckpoint,gateController,checkpointClear} from '../../src/world/buildings/gate-checkpoint.js'
import {kit} from '../../src/shared/utils/draw.js'
import {bodies} from '../../src/physics/collision/vehicle-hull.js'
import {fleetContacts} from '../../src/physics/collision/fleet-contacts.js'
import {surfaceAt} from '../../src/vehicles/traffic/rides.js'
import {traffic} from '../../src/vehicles/traffic/traffic.js'
import detail from '../../src/world/buildings/north-gate-detail.json' with {type:'json'}

const road=pathTo(441600829),{x,near,far,width}=gatePlaza
assert.deepEqual(road.points[0],entryCrossing)
assert.equal(road.points.at(-1)[1],0)
assert.equal(near,gateway.z);assert.equal(x,gateway.x)
assert.equal(lanes.filter(r=>r.forecourt&&r.foot&&r.width===15).length,1)
const surface=(u,z)=>surfaceAt({pos:{x:u,z}},[])
assert.equal(surface(x,-8),'asphalt');assert.equal(surface(x,.2),'stone')
let samples=0
for(let u=x-width/2+.25;u<x+width/2;u+=.5)for(let z=near;z<far;z+=.5){
  assert.equal(surface(u,z),'stone');assert.equal(ground(u,z),0);samples++
}
assert(walkable(x,far-.3)&&!walkable(x,far+3))
for(const dx of [-20.06,-6.3,-3.6,3.6,6.3,20.06])assert(accessible(x+dx,near))
assert(!accessible(x,near)&&!accessible(x,gateIsland.z))
for(const r of gateRails)assert(!accessible(r.x,r.z))
assert(accessible(1.7,13.6),'lost card at the gate')
function clear(a,b){
  for(let i=0;i<=60;i++)assert(accessible(...mixPoint(a,b,i/60)),`blocked segment ${a} to ${b}`)
}
for(const dx of [0,-3.6,3.6])for(const outbound of [false,true]){
  const stops=[[x+dx,46],[screenWall.x+dx,screenWall.z+12]]
  if(outbound)stops.reverse()
  const path=routeBetween(...stops),guide=navigator(),goal={x:stops[1][0],z:stops[1][1]}
  assert(path.length>1)
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i]
    clear(a,b)
    const step=guide({x:a[0],z:a[1]},goal)
    assert(step);clear(a,step.next)
  }
}

const scene=new Scene(),k=kit(scene)
gateCheckpoint(k)
const contacts=fleetContacts(k.finish())
// Two grazing poses where the bumper used to enter a motor cabinet while sliding around the kerb.
for(const [dx,dz,yaw] of [[.468,3.2673,.75],[-.479,-3.2682,Math.PI+.75]]){
  assert(!contacts.freeAt(x+dx,gateIsland.z+dz,yaw,bodies.car))
  assert(!checkpointClear(x+dx,gateIsland.z+dz,yaw,bodies.car))
}
assert(!checkpointClear(x+3.784,5.876,.7375,bodies.car))
assert(!checkpointClear(x-3.623,3.512,Math.PI+.9375,bodies.car))
for(const dx of [-3.6,3.6])for(const yaw of [0,Math.PI])for(let z=-4;z<13;z+=.2){
  assert(contacts.freeAt(x+dx,z,yaw,bodies.car),`car blocked at ${dx},${z}`)
  assert(checkpointClear(x+dx,z,yaw,bodies.car))
}
contacts.dispose()

// Closed at rest, independent pivots, clearance before contact, delayed return after both players leave.
const tick=gateController(scene),east=scene.getObjectByName('NorthGate_Barrier_East'),west=scene.getObjectByName('NorthGate_Barrier_West')
const player={pos:new Vector3(x,0,46),speed:0},friend={root:{position:new Vector3(x-3.6,0,4),visible:true},speed:0}
const remotes={count:1,values:()=>[friend]}
const advance=(n,others)=>{for(let i=0;i<n;i++)tick(1/60,player,others)}
advance(90);assert.equal(Math.abs(east.rotation.z),0);assert.equal(Math.abs(west.rotation.z),0)
player.pos.set(x+3.6,0,10);advance(12);assert(west.rotation.z>0&&west.rotation.z<1.4&&east.rotation.z===0)
advance(40,remotes);assert(west.rotation.z>1.46&&east.rotation.z< -1.46)
player.pos.set(x+6.3,0,6);friend.root.visible=false
advance(24,remotes);assert(west.rotation.z>1.46&&east.rotation.z< -1.46)
advance(110,remotes);assert(west.rotation.z===0&&east.rotation.z===0)
player.inside=true;player.pos.set(x-3.6,0,3);advance(90);assert(east.rotation.z===0)
player.inside=false;player.speed=24
for(let i=0;i<53;i++){
  player.pos.set(x-3.6,0,-20+i*.4);tick(1/60,player)
}
assert(east.rotation.z< -1.46&&west.rotation.z===0)

// The first moped must still turn around twice, but never come out into the square.
const {people,update}=traffic(new Scene()),state={pos:new Vector3(x,5,-10),quality:2,trafficDensity:1,hour:10}
let lo=Infinity,hi=-Infinity
for(let i=0;i<1800;i++){
  update(i/30,1/30,state)
  const z=people[0].root.position.z
  lo=Math.min(lo,z);hi=Math.max(hi,z)
  assert(z<0&&z>entryCrossing[1])
}
assert(hi-lo>20)

// Reject truncated Blender exports before they reach WebGL.
let triangles=0
for(const [color,v,indices] of detail.layers){
  assert(Number.isInteger(color)&&color>=0&&color<=0xffffff)
  assert(v.length>0&&v.length%3===0&&v.every(Number.isFinite))
  assert(indices.length%3===0&&indices.every(n=>Number.isInteger(n)&&n>=0&&n<v.length/3))
  triangles+=indices.length/3
}
assert(triangles>0&&triangles<6000)
console.log({samples,approach:road.points,turns:[lo,hi],trianglesPerPier:triangles})
