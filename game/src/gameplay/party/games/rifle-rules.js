import {Box3,Euler,Ray,Vector3} from 'three'
import {Capsule} from 'three/addons/math/Capsule.js'
import {lanes,canStep,ground,entrance,tower,wet,stadium} from '../../../world/map/layout.js'
import {shootingMap} from './campus-maps.js'
import {accessible} from '../../../world/map/routes.js'

export const duration=180,respawnTime=3,protection=2
export const eyeHeight=1.55
export const weapons=[
  {name:'步枪',capacity:30,delay:.12,reload:1.55,damage:25,zoom:54,color:0x4cc8b0},
  {name:'狙击枪',capacity:5,delay:1.45,reload:2.4,damage:100,zoom:23,color:0xffae40}
]
const capsule=new Capsule(new Vector3(),new Vector3(),.34),ray=new Ray(),point=new Vector3(),box=new Box3()
const aimRotation=new Euler()
export function orient(rotation,yaw,pitch){return rotation.set(-pitch,yaw,0,'YXZ')}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const library=entrance(1)
function obstacle(world,x,z){
  const y=ground(x,z)
  capsule.start.set(x,y+.35,z);capsule.end.set(x,y+1.44,z)
  return world?.capsuleIntersect(capsule)
}
export function moveOnCampus(world,p,ox,oz){
  const n=Math.max(1,Math.ceil(Math.hypot(p.x-ox,p.z-oz)/.18)),dx=(p.x-ox)/n,dz=(p.z-oz)/n
  p.x=ox;p.z=oz
  for(let i=0;i<n;i++){
    if(canStep(p.x,p.z,p.x+dx,p.z))p.x+=dx
    if(canStep(p.x,p.z,p.x,p.z+dz))p.z+=dz
    const wall=obstacle(world,p.x,p.z)
    if(wall){
      const x=p.x+wall.normal.x*wall.depth,z=p.z+wall.normal.z*wall.depth
      if(canStep(p.x,p.z,x,z)){p.x=x;p.z=z}
      else{p.x=ox;p.z=oz;return}
    }
  }
}
// Use surveyed pedestrian routes for spawn candidates only. There is no arena fence.
export function spawnPool(world,id){
  const points=[]
  const map=id?shootingMap(id):null
  function add(x,z,gap){
    const p={x,z}
    if(map){
      if(!map.ends.some(([u,v])=>Math.hypot(u-x,v-z)<32))return
    }else if(Math.min(distance(p,library),Math.hypot(x-tower[0],z-tower[1]))>100)return
    if(distance(p,stadium)<130||Math.hypot(x-tower[0],z-tower[1])<16||wet(x,z)||!accessible(x,z)||obstacle(world,x,z)||points.some(b=>distance(p,b)<gap))return
    if(map&&world?.rayIntersect){
      const [u,v]=map.ends.reduce((a,b)=>Math.hypot(x-a[0],z-a[1])>Math.hypot(x-b[0],z-b[1])?a:b)
      ray.origin.set(x,ground(x,z)+eyeHeight,z);ray.direction.set(u-x,0,v-z).normalize()
      const wall=world.rayIntersect(ray)
      if(wall&&wall.distance<7)return
    }
    points.push({x,y:ground(x,z),z})
  }
  for(const lane of lanes)for(let i=1;i<lane.points.length;i++){
    const [x,z]=lane.points[i-1],[u,v]=lane.points[i],steps=Math.ceil(Math.hypot(u-x,v-z)/11)
    for(let k=0;k<steps;k++)add(x+(u-x)*k/steps,z+(v-z)*k/steps,6)
  }
  if(map)for(const [x,z] of map.ends){
    // Plazas and bridge landings have fewer lane samples than the avenues.
    for(let d=0;d<=28;d+=5.5)for(let j=0;j<(d?24:1);j++){
      const angle=j*Math.PI/12
      add(x+d*Math.cos(angle),z+d*Math.sin(angle),4.5)
    }
  }
  return points
}
export function teamSpawn(pool,map,side,others,rng,previous){
  const [x,z]=map.ends[side], [u,v]=map.ends[1-side]
  const own=pool.filter(p=>Math.hypot(p.x-x,p.z-z)<Math.hypot(p.x-u,p.z-v))
  const clear=own.filter(p=>!previous||distance(p,previous)>12)
  const source=clear.length?clear:own.length?own:pool
  const safe=source.filter(p=>others.every(a=>distance(p,a.pos)>(a.data?.team===side?5:12)))
  const choices=(safe.length?safe:source).sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z))
  const p=choices[Math.floor(rng()*Math.min(previous?16:6,choices.length))]
  return {...p,yaw:Math.atan2(p.x-u,p.z-v)}
}
export function spawnPoint(pool,others,rng,previous){
  const candidates=pool.filter(p=>(!previous||distance(p,previous)>12)&&others.every(a=>distance(p,a.pos)>12))
  const free=candidates.length?candidates:pool
  const nearby=free.filter(p=>others.some(a=>distance(p,a.pos)<58))
  const choices=nearby.length?nearby:free
  const p=choices[Math.floor(rng()*choices.length)]
  const target=others.reduce((q,a)=>!q||distance(a.pos,p)<distance(q,p)?a.pos:q,null)??{x:(library.x+tower[0])/2,z:tower[1]}
  return {...p,yaw:Math.atan2(p.x-target.x,p.z-target.z)}
}
export function sight(world,a,b){
  ray.origin.set(a.x,a.y+eyeHeight,a.z);ray.direction.set(b.x-a.x,b.y-a.y+1.1-eyeHeight,b.z-a.z)
  const length=ray.direction.length();ray.direction.normalize()
  const hit=world?.rayIntersect(ray)
  return !hit||hit.distance>=length-.15
}
// Only match participants can be tagged. The same campus geometry used by the
// walking controller stops traces at walls, railings and other solid scenery.
export function trace(world,a,actors,yaw,pitch){
  const p=a.pos
  ray.origin.set(p.x,p.y+eyeHeight,p.z)
  ray.direction.set(0,0,-1).applyEuler(orient(aimRotation,yaw,pitch))
  const wall=world?.rayIntersect(ray)
  let range=Math.min(360,wall?wall.distance:Infinity),victim=null
  for(const b of actors){
    if(b===a||!b.alive||b.data.out>0||b.data.team===a.data.team||b.data.safe>0)continue
    const {x,y,z}=b.pos
    box.min.set(x-.42,y,z-.42);box.max.set(x+.42,y+1.8,z+.42)
    if(!ray.intersectBox(box,point))continue
    const d=ray.origin.distanceTo(point)
    if(d<range){victim=b;range=d}
  }
  return {victim,from:ray.origin.toArray(),to:ray.at(range,point).toArray()}
}

export function standings(actors,teams){
  const rank=[...actors].sort((a,b)=>b.score-a.score||a.index-b.index)
  if(!teams){
    const winners=rank.filter(a=>a.score===rank[0].score)
    return {rank,winners,note:`${winners.length>1?'并列第一':'最高纪录'} · ${rank[0].score} 次击倒`}
  }
  const score=[0,0]
  for(const a of actors)score[a.data.team]+=a.score
  const tie=score[0]===score[1],lead=Number(score[1]>score[0])
  const winners=tie?[]:rank.filter(a=>a.data.team===lead)
  return {rank,winners,draw:tie,note:`橙 ${score[0]} : ${score[1]} 蓝${tie?' · 平局':''}`}
}
