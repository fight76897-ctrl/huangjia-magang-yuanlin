import createGraph from 'ngraph.graph'
import {aStar} from 'ngraph.path'
import {railObstacle} from '../water/lake-railings.js'
import {courtBarrier} from '../props/court-fencing.js'
import {parkingBlocked} from '../roads/north-parking.js'
import {lanes,walkable,insideBlock,footprints,tower,mixPoint,nearPath,gateway,gatePassages,wet,inPassage,inResidencePassage,inRuyiPassage,civicObstacle,nearFence} from './layout.js'

const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const length=(a,b)=>distance(a.data,b.data)
const nodes=[]
const graph=createGraph()
const search=aStar(graph,{distance:length,heuristic:length})

export function accessible(x,z){return passable(x,z,.59)}
function passable(x,z,pad){
  if(courtBarrier(x,z,.48))return false
  if(!walkable(x,z)||Math.hypot(x-tower[0],z-tower[1])<8.3||civicObstacle(x,z,pad)||nearFence(x,z)||railObstacle(x,z,.59))return false
  if(inPassage(x,z)||inResidencePassage(x,z)||inRuyiPassage(x,z))return true
  if(Math.abs(z-gateway.z)<5.5){
    const dx=Math.abs(x-gateway.x)
    if(dx>6.85&&dx<18.62||dx>21.5&&dx<72.6)return false
  }
  for(const block of footprints){
    const b=block.box
    if(block.link||x<b.left||x>b.right||z<b.top||z>b.bottom)continue
    if(insideBlock(block,x,z))return false
  }
  return true
}
function clearSegment(a,b,departing=false){
  const d=distance(a,b),n=Math.ceil(d/(departing?.24:.68))
  for(let i=1;i<n;i++){
    const [x,z]=mixPoint(a,b,i/n)
    if(!passable(x,z,departing&&d*i/n<3&&parkingBlocked(x,z,.59)?.335:.59))return false
  }
  return true
}
function network(){
  const bins=new Map()
  // Two through lines around the booth, not two extra roads painted over the plaza.
  for(const lane of [...lanes,...gatePassages.map(points=>({points}))]){
    let prev
    for(let i=1;i<lane.points.length;i++){
      const a=lane.points[i-1],b=lane.points[i],n=Math.max(1,Math.ceil(distance(a,b)/5.5))
      for(let j=i===1?0:1;j<=n;j++){
        const point=mixPoint(a,b,j/n)
        if(!accessible(...point)){prev=null;continue}
        const x=Math.floor(point[0]/8),z=Math.floor(point[1]/8),id=nodes.length
        graph.addNode(id,point)
        if(prev!=null&&clearSegment(nodes[prev],point))graph.addLink(prev,id)
        // The source paths sometimes meet between surveyed vertices. Connect only traversable gaps.
        for(let r=x-1;r<=x+1;r++)for(let c=z-1;c<=z+1;c++){
          for(const candidate of bins.get(`${r}/${c}`)||[]){
            if(candidate.lane===lane||distance(point,candidate.p)>5.4)continue
            if(clearSegment(point,candidate.p))graph.addLink(id,candidate.id)
          }
        }
        const key=`${x}/${z}`
        if(!bins.has(key))bins.set(key,[])
        bins.get(key).push({id,lane,p:point});nodes.push(point);prev=id
      }
    }
  }
}
function attach(id,p){
  graph.addNode(id,p)
  // A legal dismount is 0.42 m from a parked car, inside the usual 0.59 m planning margin.
  const departing=id==='start'&&parkingBlocked(...p,.59)&&!parkingBlocked(...p,.335)
  const candidates=[]
  for(let i=0;i<nodes.length;i++){
    const d=distance(nodes[i],p)
    if(d<160)candidates.push({i,d})
  }
  candidates.sort((a,b)=>a.d-b.d)
  let count=0,nearest=160
  for(const {i,d} of candidates){
    if(count>=9||d>nearest+14)break
    if(clearSegment(p,nodes[i],departing)){
      graph.addLink(id,i);count++;nearest=Math.min(d,nearest)
    }
  }
}
export function routeBetween(from,to){
  if(!nodes.length)network()
  if(distance(from,to)<15&&clearSegment(from,to))return [from,to]
  attach('start',from);attach('end',to)
  const route=search.find('start','end').reverse().map(n=>n.data)
  graph.removeNode('start');graph.removeNode('end')
  return route
}
export function navigator(){
  let goal,origin,route
  return (pos,target)=>{
    if(!target){goal=null;return null}
    const p=[pos.x,pos.z]
    if(goal!==target||distance(origin,p)>4.5){
      origin=p;goal=target
      const end=[goal.x,goal.z],via=goal.via
      const approach=via&&distance(via,end)>1&&distance(p,via)>4&&distance(p,end)>distance(via,end)+3
      route=routeBetween(p,approach?via:end)
      if(approach){
        // An approach from the inner courtyard can already cross the gate.
        const backtrack=route.some(q=>distance(q,end)<3)
        if(!route.length||backtrack||!clearSegment(via,end))route=routeBetween(p,end)
        else route.push(end)
      }
    }
    if(!route.length)return null
    let i=1
    while(i<route.length-1&&distance(p,route[i])<5){
      if(Math.abs(p[0]-gateway.x)<14&&Math.abs(p[1]-gateway.z)<18&&!clearSegment(p,route[i+1],true))break
      i++
    }
    const path=[p,...route.slice(i)]
    let remaining=0
    for(let j=1;j<path.length;j++)remaining+=distance(path[j-1],path[j])
    return {path,remaining,next:path[1]}
  }
}

const streetNames=new Map([['南方大道','南方大道'],['清辉路','清辉路'],['翰林路','翰林路'],['桃李路','桃李路'],['珠江大道','珠江大道']])
export function street(x,z){
  const lane=lanes.find(l=>l.name&&nearPath(l,x,z,1.4))
  if(lane)return streetNames.get(lane.name)||lane.name
  if(wet(x,z))return '湖上步道'
  if(Math.abs(x)<27&&z< -36&&z> -305)return '南方大道'
  return ''
}
