import {Vector3} from 'three'
import {Capsule} from 'three/addons/math/Capsule.js'
import {ground,canStep,wet} from '../../world/map/layout.js'
import {accessible,routeBetween} from '../../world/map/routes.js'

export const streetIds=Object.freeze(['bike','exam','umbrella','cat','misdelivery'])
export const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export const point=(x,z)=>new Vector3(x,ground(x,z),z)
const schools=[['春华堂路口',60,-238],['秋实堂一栋路口',-118,-237],['秋实堂四栋路口',-248,-236],['综合馆路口',429,-85]]
// Keep the bags beside the landmarks, clear of the original residents' posts.
const shelves=[['春华堂一栋',55.4,-249.2],['秋实堂一栋',-120,-286],['图书馆前廊',2.75,-493.8],
  ['陶然轩南门',347.8,-425.1],['如意坊南门',442.3,-436.8],['春草园东门',370.4,-505.6],['北门值勤岗',6.7,23.4]]

export function streetReady(kit,id){
  const {state:s}=kit
  return streetIds.includes(id)&&!kit.mission()&&!kit.rules?.wanted&&!kit.phone?.shown&&s.mode==='walk'&&
    !(s.inside||s.activity||s.seat||s.rest||s.swim||s.boat||s.air||s.fall||s.aerial||s.deck||s.lookout||s.crowdFocus||
      s.photo||s.ride||s.paused||s.hold||s.emote||s.eating||s.grabbed||s.wheelOpen||s.quiet||s.crowdDensity===0)&&
    (id!=='umbrella'||!!s.raining)&&(id!=='exam'||!kit.rules?.banned&&kit.api?.streetSeatFree?.()!==false)&&
    kit.available('街头事件',true)
}

// Sample local routes once, when a scheduled invitation is offered. Never use
// untested points across water, railings, steps or solid scene geometry.
const probe=new Capsule(new Vector3(),new Vector3(),.34)
export function clearAt(world,x,z){
  if(!accessible(x,z)||wet(x,z))return false
  const y=ground(x,z)
  probe.start.set(x,y+.37,z);probe.end.set(x,y+1.42,z)
  return !world?.capsuleIntersect?.(probe)
}
function segment(world,a,b){
  const n=Math.max(1,Math.ceil(gap(a,b)/.42))
  let px=a.x,pz=a.z
  for(let i=1;i<=n;i++){
    const x=a.x+(b.x-a.x)*i/n,z=a.z+(b.z-a.z)*i/n
    if(!canStep(px,pz,x,z)||Math.abs(ground(px,pz)-ground(x,z))>.23||!clearAt(world,x,z))return false
    px=x;pz=z
  }
  return true
}

function nearby(world,origin,list,count){
  const choices=list.map(([name,x,z])=>({name,at:point(x,z)})).filter(q=>gap(q.at,origin)>36)
  choices.sort((a,b)=>gap(origin,a.at)-gap(origin,b.at))
  const found=[]
  for(const q of choices){
    if(!clearAt(world,q.at.x,q.at.z))continue
    const path=routeBetween([origin.x,origin.z],[q.at.x,q.at.z])
    if(path.length<2)continue
    q.length=path.slice(1).reduce((sum,[x,z],i)=>sum+Math.hypot(x-path[i][0],z-path[i][1]),0)
    if(q.length<1050)found.push(q)
    if(found.length===count)break
  }
  return found
}

export function streetRoute(id,state,world){
  if(!streetIds.includes(id))return null
  const a=state.pos
  if(Math.abs(a.y-ground(a.x,a.z))>.65||!clearAt(world,a.x,a.z))return null
  for(const turn of [0,.4,-.4,.82,-.82,1.3,-1.3,1.75,-1.75,2.3,-2.3,Math.PI]){
    const yaw=(state.yaw||0)+turn,dx=Math.sin(yaw),dz=-Math.cos(yaw)
    const along=(d,side=0)=>point(a.x+dx*d-dz*side,a.z+dz*d+dx*side)
    const start=along(2.15,id==='cat'?1.08:.76)
    if(!segment(world,a,start))continue
    if(id==='bike'){
      const chase=along(6),end=along(36)
      if(!segment(world,a,end))continue
      return {start,chase,end}
    }
    if(id==='umbrella'){
      const end=along(24)
      if(!segment(world,a,end)||!segment(world,start,along(24,.68)))continue
      return {start,end}
    }
    if(id==='cat'){
      const side=[-3.5,4.65].map(s=>along(2.6,s)).find(b=>segment(world,start,b))
      if(side)return {start,end:side}
      continue
    }
    if(id==='exam'){
      const [school]=nearby(world,a,schools,1)
      return school?{start,end:school.at,name:school.name,seconds:Math.ceil(42+school.length/4.2)}:null
    }
    const places=nearby(world,a,shelves,2)
    return places.length===2?{start,places}:null
  }
  return null
}
