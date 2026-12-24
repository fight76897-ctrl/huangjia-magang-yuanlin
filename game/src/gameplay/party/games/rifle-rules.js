import {Box3,Ray,Vector3} from 'three'
import {Capsule} from 'three/addons/math/Capsule.js'
import {lanes,canStep,ground,entrance,tower,wet} from '../../../world/map/layout.js'
import {accessible} from '../../../world/map/routes.js'

export const duration=180,respawnTime=3,protection=2
export const weapons=[
  {name:'步枪',capacity:30,delay:.12,reload:1.55,damage:25,zoom:54,color:0x4cc8b0},
  {name:'狙击枪',capacity:5,delay:1.45,reload:2.4,damage:100,zoom:23,color:0xffae40}
]
const capsule=new Capsule(new Vector3(),new Vector3(),.34),ray=new Ray(),point=new Vector3(),box=new Box3()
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
export function spawnPool(world){
  const points=[]
  for(const lane of lanes)for(let i=1;i<lane.points.length;i++){
    const [x,z]=lane.points[i-1],[u,v]=lane.points[i],steps=Math.ceil(Math.hypot(u-x,v-z)/11)
    for(let k=0;k<steps;k++){
      const p={x:x+(u-x)*k/steps,z:z+(v-z)*k/steps}
      if(Math.min(distance(p,library),Math.hypot(p.x-tower[0],p.z-tower[1]))>100)continue
      if(wet(p.x,p.z)||!accessible(p.x,p.z)||obstacle(world,p.x,p.z)||points.some(b=>distance(p,b)<6))continue
      points.push({...p,y:ground(p.x,p.z)})
    }
  }
  return points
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
  ray.origin.set(a.x,a.y+1.55,a.z);ray.direction.set(b.x-a.x,b.y-a.y-.45,b.z-a.z)
  const length=ray.direction.length();ray.direction.normalize()
  const hit=world?.rayIntersect(ray)
  return !hit||hit.distance>=length-.15
}
// Only match participants can be tagged. The same campus geometry used by the
// walking controller stops traces at walls, railings and other solid scenery.
export function trace(world,a,actors,yaw,pitch){
  const p=a.pos,c=Math.cos(pitch)
  ray.origin.set(p.x,p.y+1.55,p.z)
  ray.direction.set(-Math.sin(yaw)*c,-Math.sin(pitch),-Math.cos(yaw)*c)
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
