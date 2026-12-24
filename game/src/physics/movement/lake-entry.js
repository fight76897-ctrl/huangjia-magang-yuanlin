// lakeJump(pos, yaw, world) -> {from, to, duration (seconds), at(u)} or null.
// at(0..1) returns world {x,y,z} at the feet, ending at waterLevel. Keep from
// for lakeReturn(from, world). lakeExit(pos, world) finds a nearby landing.
// Both land helpers return {x,y,z,yaw} or null. Use canSwim(x,z) for each swim
// substep; keep canRow for boats. Yaw is the game's (sin(yaw), -cos(yaw)).
import {MathUtils,Ray,Vector3} from 'three'
import {Capsule} from 'three/addons/math/Capsule.js'
import {water,waterLevel,wet,walkable,ground,bridges,hong,nearPath,contains,onPath,segmentDistance,
  lakeSteps,onLakeSteps,lakeChannelZ,berthedBoats,canRow,footprints,insideBlock,civicObstacle} from '../../world/map/layout.js'
import {railObstacle} from '../../world/water/lake-railings.js'

const {hypot,sin,cos,atan2,abs}=Math
const {clamp,smoothstep}=MathUtils
const radius=.335,probe=new Capsule(new Vector3(),new Vector3(),radius)
const overhead=new Ray(new Vector3(),new Vector3(0,-1,0))
// Use the same last surveyed bends as lake-railings. Each filtered outline
// closes across the mouths of its canals. Those chords are never landings.
const lakeVertex=([x,z])=>abs(x)<270&&z>=-621&&z<=-345
const basins=lakeSteps.map((stair,index)=>{
  const ring=water[index].ring,outline=ring.filter(lakeVertex),edges=[],cuts=[]
  for(let i=0;i<outline.length;i++){
    const a=outline[i],b=outline[(i+1)%outline.length]
    if(ring[(ring.indexOf(a)+1)%ring.length]!==b)cuts.push([a,b])
    else if(a[0]!==stair.x||b[0]!==stair.x)edges.push([a,b])
  }
  return {ring,outline,edges,cuts,stair,channel:lakeChannelZ(stair)}
})
const valid=p=>Number.isFinite(p?.x)&&Number.isFinite(p.z)
const basin=x=>basins[x>0?0:1]
const byBridge=(x,z,pad)=>bridges.some(b=>nearPath(b,x,z,pad))
// Cover the hulls and tie lines over their entire length, with clearance for
// a swimmer at the two narrow ends. Never switch margins mid-channel.
const byHull=(x,z)=>berthedBoats.some(({point:[u,v],length})=>abs(x-u)<1.85&&abs(z-v)<length/2+.48)
function building(x,z){
  return footprints.some(b=>{
    const box=b.box
    if(x<box.left-radius||x>box.right+radius||z<box.top-radius||z>box.bottom+radius)return false
    return insideBlock(b,x,z)||b.ring.some((a,i)=>segmentDistance(x,z,a,b.ring[(i+1)%b.ring.length])<radius)
  })
}
function blocked(world,x,y,z){
  probe.start.set(x,y+.346,z);probe.end.set(x,y+1.42,z)
  // Walking resolves against the railing at tangency, where the octree still returns a hit.
  const hit=world?.capsuleIntersect(probe)
  return !!hit&&hit.depth>1e-6
}

export function canSwim(x,z){
  if(!(abs(x)<270&&abs(x)>40&&z>=-621&&z<=-345))return false
  const {outline,cuts,ring}=basin(x)
  if(!contains(outline,x,z)||cuts.some(([a,b])=>segmentDistance(x,z,a,b)<.9))return false
  // Only the Hongqiao arches share the boat's pier and soffit tests.
  if(nearPath(hong,x,z,1.8))return canRow(x,z)
  if(!contains(ring,x,z)||onLakeSteps(x,z,1.9)||byHull(x,z)||byBridge(x,z,.53))return false
  return !outline.some((a,i)=>segmentDistance(x,z,a,outline[(i+1)%outline.length])<.9)
}

function standing(x,z,yaw,world){
  if(!walkable(x,z)||byBridge(x,z,.75)||building(x,z)||civicObstacle(x,z,radius)||railObstacle(x,z,.334))return null
  const stair=onLakeSteps(x,z)
  if(stair){
    if(abs(z-stair.z)>stair.width/2-.55)return null
  }else if(wet(x,z))return null
  const y=ground(x,z)
  if(y>0.12||blocked(world,x,y,z))return null
  // Octree triangles are one-sided. If a wall now surrounds the old return
  // point, a capsule starting inside it can miss every face. Probe from above.
  overhead.origin.set(x,y+12,z)
  const top=world?.rayIntersect?.(overhead)
  if(top&&top.distance<11.99)return null
  return {x,y,z,yaw}
}

function arc(from,to,world,guide=false){
  const dx=to.x-from.x,dz=to.z-from.z,dy=to.y-from.y
  // Raise the feet clear of the 1.37 m stone caps before advancing over the
  // rail. The lower treads have no railing and require a much smaller hop.
  const stairs=!!onLakeSteps(from.x,from.z),lift=stairs?1:2.69
  const duration=Math.sqrt(8*lift/13.55)
  function at(progress){
    const u=clamp(progress,0,1),f=guide?smoothstep(u,.23,1):stairs?u:smoothstep(u,.235,.81)
    return {x:from.x+dx*f,y:from.y+dy*u+4*lift*u*(1-u),z:from.z+dz*(guide?smoothstep(u,0,.4):f)}
  }
  const n=Math.ceil(Math.max(64,hypot(dx,dz)*25))
  let crossed=false
  for(let i=0;i<=n;i++){
    const {x,y,z}=at(i/n)
    if(byBridge(x,z,.6)||building(x,z)||byHull(x,z)||blocked(world,x,y,z))return null
    const waterHere=wet(x,z)&&!onLakeSteps(x,z)
    if(waterHere)crossed=true
    else if(crossed)return null
    if(railObstacle(x,z,.334)&&y<1.39)return null
    if(!waterHere&&y<ground(x,z)-.015)return null
  }
  return {from,to,duration,at}
}

// Cross the shallow strip between the final tread and the open-water mask.
// The swimmer follows the clear channel, never crossing a hull or a railing.
export function lakeWade(pos,nextX,nextZ,world){
  const stair=onLakeSteps(pos.x,pos.z)
  if(!stair||stair.sign*(nextX-stair.x)<stair.length||stair.sign*(nextX-pos.x)<=0)return null
  const yaw=atan2(nextX-pos.x,pos.z-nextZ),from=standing(pos.x,pos.z,yaw,world)
  if(!from||abs(pos.y-from.y)>.08||abs(nextZ-stair.z)>stair.width/2-.55)return null
  const x=stair.at(stair.length+2.1)[0],z=lakeChannelZ(stair)
  if(abs(nextZ-z)>1.1||!canSwim(x,z))return null
  const at=u=>({x:from.x+(x-from.x)*u,z:from.z+(z-from.z)*smoothstep(u,0,.52),y:waterLevel})
  for(let i=0;i<=24;i++){
    const p=at(i/24)
    if(byHull(p.x,p.z)||byBridge(p.x,p.z,.6)||blocked(world,p.x,p.y,p.z))return null
  }
  return {from,at,duration:.84,wading:true}
}

// Hongqiao is a raised deck over navigable water. Only the outer strips of
// the deck allow a vault, and a normal jump must be directed out over the rail.
export function bridgeVault(pos,yaw,world){
  if(!valid(pos)||!Number.isFinite(pos.y)||!nearPath(hong,pos.x,pos.z))return null
  const [a,b]=hong.points,t=onPath([pos.x,pos.z],a,b)
  if(t<.09||t>.91)return null
  const nx=(b[1]-a[1])/hong.length,nz=(a[0]-b[0])/hong.length
  const across=(pos.x-a[0])*nx+(pos.z-a[1])*nz,side=Math.sign(across)
  const gap=hong.width/2-.09-abs(across),dx=nx*side,dz=nz*side
  if(gap<.395||gap>1.36||abs(pos.y-ground(pos.x,pos.z))>.14)return null
  if(yaw!=null&&(!Number.isFinite(yaw)||sin(yaw)*dx-cos(yaw)*dz<.48))return null
  if(blocked(world,pos.x,pos.y,pos.z))return null
  const out=atan2(dx,-dz),from={x:pos.x,y:pos.y,z:pos.z,yaw:out,vault:true}
  const span=gap+3.8,to={x:pos.x+dx*span,y:waterLevel,z:pos.z+dz*span,yaw:out}
  if(!canSwim(to.x,to.z)||byHull(to.x,to.z)||building(to.x,to.z))return null
  const peak=1.7,drop=from.y+peak-waterLevel,duration=.76+Math.sqrt(2*drop/13.55)
  function at(progress){
    const u=clamp(progress,0,1),push=smoothstep(u,.19,.46)
    const distance=(gap-.47)*smoothstep(u,0,.19)+.47*smoothstep(u,.35,.5)+3.8*((Math.max(0,u-.4)/.6)**1.25)
    const y=from.y+peak*push-drop*(Math.max(0,u-.48)/.52)**2
    return {x:from.x+dx*distance,y,z:from.z+dz*distance}
  }
  for(let i=1;i<=64;i++){
    const p=at(i/64)
    if(blocked(world,p.x,p.y,p.z)||byHull(p.x,p.z))return null
  }
  return {from,to,duration,at,vault:true,side}
}

export function lakeJump(pos,yaw,world){
  if(!valid(pos)||!Number.isFinite(yaw)||abs(pos.x)>274||pos.z< -625||pos.z> -341)return null
  if(nearPath(hong,pos.x,pos.z))return bridgeVault(pos,yaw,world)
  const from=standing(pos.x,pos.z,yaw,world)
  if(!from||pos.y!=null&&(!Number.isFinite(pos.y)||abs(pos.y-from.y)>.22))return null
  const dx=sin(yaw),dz=-cos(yaw)
  const {stair,channel}=basin(from.x)
  if(onLakeSteps(from.x,from.z)){
    const depth=(from.x-stair.x)*stair.sign
    if(dx*stair.sign<.65||depth<stair.length-2||abs(from.z-channel)>2.95)return null
    const x=stair.at(stair.length+2.32)[0]
    if(abs(from.z+dz*(x-from.x)/dx-channel)>3||!canSwim(x,channel))return null
    return arc(from,{x,y:waterLevel,z:channel,yaw},world,true)
  }
  let edge=0
  for(let i=1;i<=44;i++){
    const d=i*.1,x=from.x+dx*d,z=from.z+dz*d
    if(!edge&&wet(x,z)&&!onLakeSteps(x,z))edge=d
    if(!edge&&d>2.15)return null
    if(!edge||d<edge+2.05||!canSwim(x,z))continue
    return arc(from,{x,y:waterLevel,z,yaw},world)
  }
  return null
}

export function lakeExit(pos,world){
  if(!valid(pos)||!canSwim(pos.x,pos.z)||byBridge(pos.x,pos.z,.65))return null
  const {x,z}=pos,{edges,stair}=basin(x)
  const depth=(x-stair.x)*stair.sign
  function land(u,v){
    const yaw=atan2(u-x,z-v),point=standing(u,v,yaw,world)
    if(!point||!arc(point,{x,y:waterLevel,z},world))return null
    const back=standing(u+sin(yaw)*.48,v-cos(yaw)*.48,yaw,world)
    return back&&abs(point.y-back.y)<.31?point:null
  }
  if(depth>stair.length&&depth<stair.length+3.55&&abs(z-stair.z)<stair.width/2-.55){
    const point=land(...stair.at(stair.length-1.45,z-stair.z))
    if(point)return point
  }
  let best=null,nearest=3.15
  for(const [a,b] of edges){
    const f=onPath([x,z],a,b),dx=a[0]+(b[0]-a[0])*f-x,dz=a[1]+(b[1]-a[1])*f-z
    const d=hypot(dx,dz)
    if(d<.1||d>=nearest)continue
    const point=land(x+dx*(1+.95/d),z+dz*(1+.95/d))
    if(point){best=point;nearest=d}
  }
  return best
}

export function lakeReturn(origin,world){
  if(!valid(origin)||!Number.isFinite(origin.yaw))return null
  const {x,z,yaw}=origin,{edges,stair}=basin(x)
  if(origin.vault&&nearPath(hong,x,z)){
    for(const d of [.55,1.1,1.6]){
      const u=x-d*sin(yaw),v=z+d*cos(yaw),y=ground(u,v)
      if(nearPath(hong,u,v,-.5)&&!blocked(world,u,y,v))return {x:u,z:v,y,yaw:yaw+Math.PI}
    }
    return null
  }
  if(onLakeSteps(x,z)!==stair&&!edges.some(([a,b])=>segmentDistance(x,z,a,b)<2.3))return null
  // An obstacle may have moved into the original spot during the swim.
  for(const d of [0,.55,1.1,1.65]){
    const point=standing(x-d*sin(yaw),z+d*cos(yaw),yaw,world)
    if(point)return point
  }
  return null
}
