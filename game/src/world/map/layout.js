import data from './campus.json' with {type:'json'}
import {lakeOutline,northLanding,towerLandingEdge,mudanBase,mudanWalk,shoreOpenings} from './aerial-registration.js'
import {courtObstacle} from '../props/court-ornaments.js'
import {hallAxes} from './official-plan.js'
import {hill,hillHeight} from '../vegetation/wish-tree.js'
import {parkingView,parkingLanes,parkingBlocked,inParking} from '../roads/north-parking.js'
export {parkingOutline} from '../roads/north-parking.js'
import {calibratedBlocks,planTower,axisPaths,avenueCrossings,standBoxes,fromPlan,axisCentre,flagSquare,libraryCanopy,planRing,zijing,residenceLinks,collegeGate} from './official-plan.js'

export const {boundary,gate,parks,points}=data
export const water=lakeOutline(data.water)
export const waterLevel=-1.76
const adminRing=[[-26.83,-308.19],[-33.99,-309.65],[-70.08,-311.06],[-70,-349.78],[-70,-398],[-68,-405],[-63,-410],[-55,-412],[-37,-412],[-37,-468],[-.64,-468],[7.18,-468],[33.5,-468],[33.5,-412],[58,-412],[65,-410],[69.8,-405],[71,-399],[71,-354],[67.12,-349.8],[67.29,-310.74],[41.15,-311.69],[25.03,-307.74]]
// Keep the original survey immutable. Split Zhujiang Avenue at the two water
// crossings so the asphalt, walkable deck and navigable channel never overlap.
export const roads=data.roads.flatMap(r=>{
  const p=r.points
  // The surveyed access line continues across the forecourt and beyond the campus.
  // End the asphalt at the inner threshold; the through path below remains connected.
  if(r.id===441600829){
    const [[x,z],[u,v]]=p
    return [{...r,points:[p[0],[x-(u-x)*z/(v-z),0]]}]
  }
  if(r.id===1234356432)return [{...r,points:[...p.slice(0,8),[-37.5,-349.8]]},
    {...r,id:'qinghui-west',points:[[44.8,-349.8],...p.slice(8)]}]
  if(r.id===1580039826)return [{...r,points:adminRing,width:5.6,name:'行政楼环湖步道'}]
  if(r.id===1580069534)return [{...r,points:[adminRing[11],...p.slice(1,-1),adminRing[10]]}]
  if(r.id===1580045773)return [{...r,name:'虹桥北岸步道',width:6.8,points:[p[0],[120.6,-353.4],northLanding]}]
  if(r.id===1580045775)return [{...r,name:'虹桥',width:7.4,points:[northLanding,towerLandingEdge]}]
  if(r.id===1580045774)return [{...r,points:[towerLandingEdge,[185,-475.6],...p.slice(1)]}]
  if(r.id===1580045765)return [{...r,name:'得月桥',estimated:true}]
  if(r.id===1580069538)return [{...r,points:p.slice(0,-1)}]
  if(r.id===441600942)return [{...r,points:[[370.3,-601.66],[370.3,-590.41],[370.3,-550.35],[370.3,-545.25],[370.3,-506.15],[370.3,-469],[370.3,-431.3]],name:'春草园至春风园'},
    {...r,id:'chunfeng-frontage',points:[[370.3,-545.25],...p.slice(3)]}]
  if(r.id===441600824)return [{...r,points:[...p.slice(0,-1),[370.3,-550.35]]}]
  if(r.id!==1580088785)return [r]
  const i=p.findIndex(q=>q[0]===-62.72),j=p.findIndex(q=>q[0]===285.64)
  const a=[-74,-631.35],b=[-51.2,-635.37],c=[291.2,-309.1],d=[306.2,-286]
  return [{...r,id:'avenue-south',points:[...p.slice(0,i),a]},
    {...r,id:'library-south-bridge',points:[a,b],bridge:true},
    {...r,points:[b,...p.slice(i+1,j+1),c]},
    {...r,id:'avenue-west-bridge',points:[c,d],bridge:true},
    {...r,id:'avenue-west',points:[d,...p.slice(j+1)]}]
})
// The master plan shows a 42 px carriageway between the western courts and
// the track. Its centre meets the arena loop and Hanlin Road at these pixels.
roads.push({id:'athletics-link',source:'plan',estimated:true,name:'',foot:false,bridge:false,
  width:9,centerline:true,points:[[2824,2064],[2824,3060]].map(fromPlan)})
export const fields=[...data.fields]
// The east sports courts are shown on the visitor map but have no individual OSM polygons.
for(const [kind,x,z,w,d] of [['basketball',-320,-549,15,28],['volleyball',-301,-550,9,18],['tennis',-269,-552,10.97,23.77],['badminton',-256,-552,6.1,13.4]]){
  fields.push({kind,estimated:true,id:'east-'+kind,ring:[[x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2]]})
}
export const plaza=flagSquare
export const footprints=calibratedBlocks(data.footprints)
// The later engineering complex is a separate reconstruction, not an OSM feature.
export const engineeringId='bme-estimate'
const engPoint=([u,v])=>[-355+u*Math.cos(.31)-v*Math.sin(.31),-250+u*Math.sin(.31)+v*Math.cos(.31)]
footprints.push({id:engineeringId,name:'医工楼',type:'university',levels:6,estimated:true,
  ring:[[22.5,47.5],[-22.5,47.5],[-22.5,-47.5],[22.5,-47.5]].map(engPoint),
  holes:[-24,24].map(v=>[[-9.5,v+10.75],[9.5,v+10.75],[9.5,v-10.75],[-9.5,v-10.75]].map(engPoint))})
// Keep new visitor-map sites separate from surveyed polygons and calibration controls.
const guideBlocks=[
  ['canteen-estimate','第二食堂',266,-677,41,24,2],
  ['housing-estimate','教职工周转房',716,-812,75,25,7],
  ['students-estimate','学生宿舍',594,-632,54,24,7]
]
for(const [id,name,x,z,w,d,levels] of guideBlocks){
  const a=w/2,b=d/2
  const outline=id==='canteen-estimate'?[[a,b],[a,-b],[-a,-b],[-a,b],[-13,b],[-13,b-3],[13,b-3],[13,b]]:
    [[a,b],[a,-b],[a-7,-b],[a-7,-b+2],[-a+7,-b+2],[-a+7,-b],[-a,-b],[-a,b],[-a+7,b],[-a+7,b-1],[a-7,b-1],[a-7,b]]
  footprints.push({id,name,levels,estimated:true,type:id==='canteen-estimate'?'university':'dormitory',ring:outline.map(([u,v])=>[x+u,z+v]),holes:[]})
}
const shopBay=fromPlan([2946,3430])
export const shopDoor={x:shopBay[0],z:shopBay[1]-3.75,yaw:Math.PI,name:'如意坊 7-Eleven',point:shopBay}
export const wishPoint={x:hill.x,z:hill.z+3,yaw:0,name:'许愿树'}
export const wetlandTrails=[
  [[111,-634],[83,-649],[67,-665],[71,-686],[85,-702],[109,-707],[122,-714]],
  [[111,-634],[130,-640],[139,-657],[139,-675],[127,-692],[109,-707]],
  [[-211,-629],[-199,-637],[-194,-650],[-198,-660],[-205,-677],[-200,-698],[-182,-717]]
].map(controls=>{
  const points=[]
  for(let i=0;i<controls.length-1;i++){
    const a=controls[Math.max(0,i-1)],b=controls[i],c=controls[i+1],d=controls[Math.min(i+2,controls.length-1)]
    for(let n=0;n<12;n++){
      const t=n/12
      points.push(b.map((v,j)=>v+.5*t*(c[j]-a[j]+t*(2*a[j]-5*v+4*c[j]-d[j]+t*(3*(v-c[j])+d[j]-a[j])))))
    }
  }
  points.push(controls.at(-1))
  return {points,width:3,wetland:true}
})
export const locationOf=name=>points.find(p=>p.name===name).point
// The hand-drawn garden numbers are distinct from the newer visitor guide.
export const collegeGardens=[
  {key:'yiyuan',name:'怡园',point:fromPlan([3206,3568]),radius:14,aliases:'38 小园子 小花园 春草园北侧 如意坊南侧 博雅书院旁',yaw:.49},
  {key:'dehui',name:'德晖园',point:fromPlan([3032,3762]),radius:7.6,aliases:'39 德辉园 春草园西侧 春霖园东侧',yaw:1.87},
  {key:'yangxin',name:'养心园',point:locationOf('养心园'),radius:16,aliases:'40 组团中心绿地 春草园南侧 春风园西侧',yaw:1.19},
  {key:'chuncaoGarden',name:'春草园东侧绿地',point:[340,-468],radius:16,aliases:'东侧小园 春草园东门',yaw:-.32}
]
const [yi,dehui,yangxin,eastGarden]=collegeGardens.map(g=>g.point)
export const gardenCenters={6:[-131,-203],7:[141,-203],15:locationOf('冬岭'),31:locationOf('香山'),35:[525,-789],37:[378,-294],38:[157,-659],39:[-96,-654],40:[-153,-732],41:[-188,-154],42:[-210,-18],43:[178,-15]}
// The university published the garden area but not its boundary. The ellipse is
// a proxy contained in the southwest park and does not enter the calibration fit.
const [gx,gz]=gardenCenters[35],gardenArea=21353,segments=96,rx=93
const rz=2*gardenArea/(segments*rx*Math.sin(2*Math.PI/segments))
const rim=f=>Array.from({length:segments+1},(_,n)=>{
  const a=n%segments*2*Math.PI/segments
  return [gx+f*rx*Math.sin(a),gz+f*rz*Math.cos(a)]
})
export const apricotPark={x:gx,z:gz,rx,rz,area:gardenArea,ring:rim(1).slice(0,-1)}
export const yiCourt={x:yi[0],z:yi[1],halfX:25,halfZ:11.6,open:2.2}
export const guixin=[yi[0]+11.6,yi[1]+4.9]
export const gardenWallSegments=[-1,1].flatMap(side=>[-1,1].flatMap(end=>{
  const {x,z,halfX:w,halfZ:h,open}=yiCourt
  return [[[x+w*side,z+open*end],[x+w*side,z+h*end]],[[x+open*end,z+h*side],[x+w*end,z+h*side]]]
}))
const knolls=[[...gardenCenters[15],18,3.8],[...gardenCenters[31],14,3.2]]
export const pathTo=id=>roads.find(r=>r.id===id)
export const bounds=ring=>{
  const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1])
  const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...zs),bottom=Math.max(...zs)
  return {left,right,top,bottom,x:(left+right)/2,z:(top+bottom)/2,w:right-left,d:bottom-top}
}
export const gateway=bounds(gate),limits=bounds(boundary)
export const gatePlaza={x:gateway.x,near:gateway.z,far:50.5,width:57}
// The compact booth in the arch is separate from the patrol post on the square.
export const gateIsland={x:gateway.x,z:gateway.z+1.15,half:1.1,depth:2.2}
export const gateRails=[-1,1].map(side=>({side,x:gateway.x+side*5.35,z:gateway.z,half:.21,depth:4.45}))
export const gatePassages=gateRails.map(({side})=>{
  const {x,z}=gateway,u=x+side*3.6
  return [[x,z+13],[u,z+6],[u,z-6],[x,z-13]]
})
export const tower=planTower
export const culture=locationOf('校区文化广场')
// The entrance road crosses the axis before the inscription wall. Its exact
// setback is inferred from the first paved island beyond Zhujiang Avenue.
export const entryCrossing=pathTo(441600904).points.find(([x,z])=>Math.abs(x)<3&&z>-45)
export const screenWall={x:gateway.x,z:entryCrossing[1]-17.65,half:8.5,depth:1.42}
export const screenBeds={x:screenWall.x,z:screenWall.z+2.47,half:6.16,depth:1.02}
export const gatePosts=Array.from({length:16},(_,i)=>[screenWall.x+(i-7.5)*1.39,screenWall.z+8.42])
export const flagBase={x:axisCentre[0],z:axisCentre[1],half:4.76,depth:1.92}
export const trackRing=fields.find(f=>f.id===1580045776).ring
const [northEast,northWest,southWest]=trackRing
export const stadium={x:(northEast[0]+southWest[0])/2,z:(northEast[1]+southWest[1])/2,
  yaw:Math.atan2(northEast[1]-northWest[1],northEast[0]-northWest[0]),halfStraight:42.2,radius:50.6,runoff:47.14}
export const trackPoint=(u,v)=>[stadium.x+u*Math.cos(stadium.yaw)-v*Math.sin(stadium.yaw),stadium.z+v*Math.cos(stadium.yaw)+u*Math.sin(stadium.yaw)]
export function trackLocal(x,z){
  const dx=x-stadium.x,dz=z-stadium.z,c=Math.cos(stadium.yaw),s=Math.sin(stadium.yaw)
  return [dx*c+dz*s,dz*c-dx*s]
}
export const trackEdge=(v,r=stadium.runoff)=>Math.sqrt(r*r-Math.max(0,Math.abs(v)-stadium.halfStraight)**2)
export const trackGaps=[-32,0,32]
export const stands=standBoxes.map(([a,b,c])=>{
  const depth=Math.hypot(a[0]-b[0],a[1]-b[1]),length=Math.hypot(b[0]-c[0],b[1]-c[1])
  const yaw=Math.atan2(a[1]-b[1],a[0]-b[0]),x=(a[0]+c[0])/2,z=(a[1]+c[1])/2
  const cs=Math.cos(yaw),sn=Math.sin(yaw),blocks=Math.max(3,Math.round(length/14)),section=length/blocks
  const local=(u,v)=>[x+u*cs-v*sn,z+u*sn+v*cs]
  const aisles=Array.from({length:blocks-1},(_,i)=>-length/2+(i+1)*section)
  const rows=10,step=1.09
  function approach(v){
    const [u,t]=trackLocal(...local(-depth/2,v))
    return local(-depth/2-(u-trackEdge(t,45.65)),v)
  }
  return {depth,length,yaw,x,z,cs,sn,local,approach,blocks,section,aisles,rows,step,rearStart:(rows+.5)*step}
})
// The registered stands share the positive U side. Extend past the two end
// walls and tuck the paving under both slightly skewed first steps.
const fronts=stands.flatMap(s=>[-1,1].map(sign=>trackLocal(...s.local(-s.depth/2,sign*s.length/2))))
export const standApron={edge:Math.max(...fronts.map(([u])=>u))+.12,end:Math.max(...fronts.map(([,v])=>Math.abs(v)))+1.5}

// Leave the longitudinal footway open at both ends of the concourse.
// Each continuous rail is shared by the mesh, collision boxes and routes.
function perimeter(){
  const {halfStraight:L,radius:R}=stadium,rails=[]
  function strip(length,point){
    const n=Math.ceil(length/2.65)
    rails.push(Array.from({length:n+1},(_,i)=>point(i/n)))
  }
  let start=-L
  for(const end of [...trackGaps.map(d=>d-1.95),L]){
    strip(end-start,t=>[-R,start+t*(end-start)])
    start=end+3.9
  }
  for(const sign of [-1,1]){
    const {end}=standApron,corner=trackEdge(end,R)
    strip(R-corner,t=>[corner+(R-corner)*t,sign*end])
    for(const side of [-1,1]){
      const from=side<0?0:Math.asin((end-L)/R),span=Math.acos(2.09/R)-from
      strip(span*R,t=>[side*R*Math.cos(from+t*span),sign*(L+R*Math.sin(from+t*span))])
    }
  }
  return rails
}
export const trackRails=perimeter()
function standFloor(x,z){
  if(x<616||x>637||z> -139||z< -290)return null
  for(const s of stands){
    const dx=x-s.x,dz=z-s.z,d=dx*s.cs+dz*s.sn+s.depth/2,v=dz*s.cs-dx*s.sn
    if(d<0||d>s.depth||Math.abs(v)>s.length/2)continue
    const rear=d>=s.rearStart,aisle=s.aisles.some(a=>Math.abs(v-a)<.84)
    const blocked=Math.abs(v)>s.length/2-.32||d>s.depth-.75||(!rear&&!aisle&&d>s.step/2)
    const height=rear?4.62:d<s.step/2?.22:.479+Math.floor((d-s.step/2)/(s.step/2))*.211
    return {height,blocked}
  }
  return null
}
export function nearFence(x,z){
  if(Math.abs(x-stadium.x)>54||Math.abs(z-stadium.z)>96)return false
  const [u,v]=trackLocal(x,z)
  for(const rail of trackRails){
    const [a,b]=rail[0],[c,d]=rail.at(-1)
    if(u<Math.min(a,c)-.62||u>Math.max(a,c)+.62||v<Math.min(b,d)-.62||v>Math.max(b,d)+.62)continue
    for(let i=1;i<rail.length;i++)if(segmentDistance(u,v,rail[i-1],rail[i])<.62)return true
  }
  return false
}
export function civicObstacle(x,z,pad=0){
  if(Math.abs(z-gateway.z)<5+pad&&Math.abs(x-gateway.x)<6+pad){
    if(Math.abs(x-gateIsland.x)<gateIsland.half+pad&&Math.abs(z-gateIsland.z)<gateIsland.depth+pad)return true
    if(gateRails.some(r=>Math.abs(x-r.x)<r.half+pad&&Math.abs(z-r.z)<r.depth+pad))return true
  }
  if(parkingBlocked(x,z,pad))return true
  if(Math.abs(z+461)<17+pad&&lakeSteps.some(s=>Math.abs(x-s.postX)<.16+pad&&s.posts.some(u=>Math.abs(z-s.z-u)<.16+pad)))return true
  if(Math.abs(x-terraces[0].x)<31&&Math.abs(z-terraces[0].z)<16){
    const [u,v]=adminLocal(x,z)
    if(Math.abs(u-16.39)<4.36+pad&&Math.abs(v-10.49)<2.675+pad)return true
    if(u>11.7-pad&&u<27.42+pad&&v>1.4-pad&&v<7.24+pad&&Math.abs(v-4.29)>1.88-pad)return true
  }
  if(Math.abs(z-gatePosts[0][1])<.16+pad&&gatePosts.some(([px])=>Math.abs(x-px)<.16+pad))return true
  if(Math.abs(x-yi[0])<27&&Math.abs(z-yi[1])<14&&gardenWallSegments.some(([a,b])=>segmentDistance(x,z,a,b)<.2+pad))return true
  if(Math.abs(x-tower[0])<62&&Math.abs(z-tower[1])<75){
    const [u,v]=towerBase.local(x,z),a=Math.abs(u)
    if(v>3-pad&&v<towerBase.front+pad&&a<11.64+pad&&(a>3.13-pad||v<9.25+pad))return true
    if(v>towerBase.front-pad&&v<towerBase.end+pad&&Math.abs(a-3.99)<.31+pad)return true
    if(courtObstacle(u,v,squareDepth,pad))return true
  }
  if(x>330&&x<610&&z< -385&&z> -670)for(const link of residenceLinks){
    const [u,v]=link.local(x,z)
    if(Math.abs(v)<link.depth/2+pad&&Math.abs(u)<link.length/2&&Math.abs(u)>link.halfOpening-pad)return true
  }
  return Math.hypot(x-hill.x,z-hill.z)<.93+pad||zijingBarrier(x,z,pad)||libraryObstacle(x,z,pad)||[screenWall,screenBeds,flagBase].some(p=>Math.abs(p.x-x)<p.half+pad&&Math.abs(p.z-z)<p.depth+pad)||
    !!standFloor(x,z)?.blocked
}
export const hong=pathTo(1580045775)
export const deyue=pathTo(1580045765)
// From the teaching side looking towards the tower the pavilion is to the
// right of the approach. The unlabeled octagon on the plan is not a control.
export const pavilion=mudanBase
export const mudanTurn=mudanWalk
export const spans=17
export const heading=([x,z],[u,v])=>Math.atan2(u-x,z-v)
export const mixPoint=([x,z],[u,v],t)=>[x+(u-x)*t,z+(v-z)*t]
export const onPath=(point,a,b)=>{
  const dx=b[0]-a[0],dz=b[1]-a[1]
  return Math.max(0,Math.min(1,((point[0]-a[0])*dx+(point[1]-a[1])*dz)/(dx*dx+dz*dz||1)))
}
export function segmentDistance(x,z,a,b){
  const u=onPath([x,z],a,b)
  return Math.hypot(x-a[0]-u*(b[0]-a[0]),z-a[1]-u*(b[1]-a[1]))
}
export function contains(ring,x,z){
  let hit=false
  for(let j=ring.length-1,i=0;i<ring.length;j=i++){
    const a=ring[j],b=ring[i]
    if((a[1]>z)!==(b[1]>z) && x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])hit=!hit
  }
  return hit
}
export const wet=(x,z)=>water.some(w=>contains(w.ring,x,z))
export const inPassage=(x,z)=>Math.abs(x-terraces[1].x)<3.1&&z>=terraces[1].z-17.4&&z<=terraces[1].z+.1
export function inResidencePassage(x,z){
  return residencePassages.some(t=>Math.abs((x-t.x)*t.c+(z-t.z)*t.s)<1.59&&Math.abs(z-t.z)<t.d/2+.18)
}
export function inRuyiPassage(x,z){
  return Math.abs(ruyiPassage.across(x,z))<ruyiPassage.half-.5&&z>-416&&z< -390
}
export const insideBlock=(block,x,z)=>contains(block.ring,x,z)&&!block.holes.some(h=>contains(h,x,z))
export const bridges=roads.filter(r=>r.bridge)
for(const bridge of bridges){
  const offsets=[0]
  bridge.points.slice(1).forEach(([x,z],j)=>offsets.push(offsets[j]+Math.hypot(x-bridge.points[j][0],z-bridge.points[j][1])))
  bridge.length=offsets.at(-1)
  bridge.progress=offsets.map(d=>d/bridge.length)
  bridge.rise=bridge===hong?3.25:bridge===deyue?.72:Math.min(bridge.points.length>2?.85:bridge.foot?1.55:1.28,bridge.length*(bridge.foot?.066:.046))
  bridge.bounds=bounds(bridge.points)
}
export function nearPath(line,x,z,pad=0){
  const p=line.points
  for(let j=1;j<p.length;j++)if(segmentDistance(x,z,p[j-1],p[j])<line.width*.5+pad)return true
  return false
}
export const bridgeHeight=(t,b=hong)=>b.rise*Math.sin(Math.PI*t)
// Three short flights flank a continuous centre strip at each end. The
// shorter landings span the entire deck. All distances are along the bridge.
export const hongRampHalf=.78
export const hongFlights=Array.from({length:3},(_,i)=>{
  const start=.56+i*4.37,run=3.52,count=8
  return {start,end:start+run,tread:run/count,count}
})
export function hongSurface(t,offset){
  const d=Math.min(t,1-t)*hong.length
  if(Math.abs(offset)>hongRampHalf&&d<hongFlights.at(-1).end){
    const f=hongFlights.find(f=>d>=f.start&&d<f.end)
    if(f)return .112+bridgeHeight((f.start+(Math.floor((d-f.start)/f.tread)+.5)*f.tread)/hong.length)
  }
  return bridgeHeight(t)+.112
}
export function bridgeFloor(x,z){
  let nearest=Infinity,y=null
  for(const b of bridges){
    const box=b.bounds,w=b.width*.5+.1
    if(x<box.left-w||x>box.right+w||z<box.top-w||z>box.bottom+w)continue
    for(let j=1;j<b.points.length;j++){
      const a=b.points[j-1],end=b.points[j],d=segmentDistance(x,z,a,end)
      if(d>=w||d>=nearest)continue
      nearest=d
      const t=b.progress[j-1]+onPath([x,z],a,end)*(b.progress[j]-b.progress[j-1])
      y=b===hong?hongSurface(t,d):bridgeHeight(t,b)+.112
    }
  }
  return y
}
export function archSoffit(t){
  const a=t*spans%1,phase=2*a-1
  return (bridgeHeight(t)-waterLevel-.38)*Math.sqrt(Math.max(0,1-phase**2))+waterLevel-.17
}
const nearZijing=(x,z)=>Math.abs(x-zijing.x)<31&&Math.abs(z-zijing.z)<31
function zijingBarrier(x,z,pad){
  if(!nearZijing(x,z))return false
  const [u,v]=zijing.local(x,z),radius=Math.hypot(u,v)
  for(const axis of hallAxes){
    const [across,along]=axis.local(u,v),a=Math.abs(across)
    if(a<zijing.planterHalf+pad&&along>zijing.upper.start-pad&&along<zijing.lower.end+pad)return true
    for(const f of axis.flights){
      const edge=Math.sqrt(f.start*f.start-f.half*f.half)
      if(along>edge-pad&&along<f.end+pad&&Math.abs(a-f.half)<pad+.21)return true
      if(along>edge-pad-1&&a<f.half-pad&&Math.abs(radius-f.start)<pad+.28)return false
    }
  }
  return Math.abs(radius-zijing.upper.start)<pad+.28||Math.abs(radius-zijing.lower.start)<pad+.28
}
function zijingHeight(x,z){
  const [u,v]=zijing.local(x,z),radius=Math.hypot(u,v)
  const axis=Math.abs(u)>Math.abs(v)?hallAxes[u>0?1:2]:hallAxes[0]
  const [across,along]=axis.local(u,v)
  for(let i=1;i>=0;i--){
    const f=axis.flights[i]
    if(radius<=f.start)return f.h
    if(Math.abs(across)<=f.half&&along>=f.start-1.2&&along<f.end){
      return f.base+Math.min(f.count,Math.ceil((f.end-along)/f.tread))*zijing.rise
    }
  }
  return 0
}
const fengGate=collegeGate(9)
export function ground(x,z){
  const lakeStair=onLakeSteps(x,z)
  if(lakeStair)return lakeStair.heightAt(x,z)
  if(Math.abs(x-fengGate.point[0])<8&&Math.abs(z-fengGate.point[1])<8){
    const [u,v]=fengGate.local(x,z)
    if(Math.abs(u)<5.31&&v> -3.46&&v<5.47)return Math.min(4,Math.ceil((5.47-v)/.36),Math.ceil((v+3.46)/.36))*.115
  }
  const stand=standFloor(x,z)
  if(stand)return stand.height
  const slope=hillHeight(x,z)
  if(slope>0)return slope
  for(const [u,v,r,h] of knolls){
    const d=Math.hypot(x-u,z-v)
    if(d<r)return h*(1+Math.cos(Math.PI*d/r))/2
  }
  if(Math.abs(x-tower[0])<26&&Math.abs(z-tower[1])<26){
    const [u,v]=towerBase.local(x,z)
    if(Math.abs(u)<4.22&&v>=9&&v<towerBase.end)return towerBase.heightAt(v)
  }
  if(inPassage(x,z))return terraces[1].h*Math.min(1,Math.max(0,(z-terraces[1].z+17)/13))
  if(Math.abs(x-terraces[0].x)<28&&Math.abs(z-terraces[0].z)<7.6){
    const [u,v]=adminLocal(x,z),t=terraces[0]
    if(u>t.w/2&&u<19.63&&v>1.47&&v<7.12)return t.h
    if(u>=19.63&&u<27.35&&Math.abs(v-4.29)<2.19)return (t.steps-Math.floor((u-19.63)/.386))*t.rise
  }
  for(const t of terraces){
    const dx=x-t.x,dz=z-t.z
    if(Math.abs(dx)>25||Math.abs(dz)>t.length+1)continue
    const depth=dz*t.c-dx*t.s
    if(depth<-.4||depth>t.length||Math.abs(dx*t.c+dz*t.s)>t.w/2)continue
    return stairHeight(t,depth)
  }
  if(nearZijing(x,z))return zijingHeight(x,z)
  return bridgeFloor(x,z)??0
}
export const walkable=(x,z)=>contains(boundary,x,z)&&(!wet(x,z)||!!onLakeSteps(x,z)||bridges.some(b=>nearPath(b,x,z,-.24)))
// Reject a sideways step onto a terrace wall, including while jumping. This
// runs per movement substep, shorter than the shallowest tread in either flight.
export function canStep(x,z,nextX,nextZ){
  if(!walkable(nextX,nextZ))return false
  const shore=onLakeSteps(x,z)||onLakeSteps(nextX,nextZ)
  if(shore)return Math.abs(ground(nextX,nextZ)-ground(x,z))<=shore.rise+.001
  if(Math.abs(nextX-terraces[0].x)<29&&Math.abs(nextZ-terraces[0].z)<17)return Math.abs(ground(nextX,nextZ)-ground(x,z))<.23
  if(!nearZijing(nextX,nextZ)&&!(Math.abs(nextX-stair.x)<24&&Math.abs(nextZ-stair.z)<27))return true
  return !zijingBarrier(nextX,nextZ,.335)&&Math.abs(ground(nextX,nextZ)-ground(x,z))<.23
}
export function canRow(x,z){
  if(onLakeSteps(x,z,2)||berthedBoats.some(({point:[a,b],length})=>Math.abs(x-a)<2.7&&Math.abs(z-b)<length/2+2.2))return false
  if(roads.some(b=>b!==hong&&nearPath(b,x,z,1.7)))return false
  if(nearPath(hong,x,z,1.8)){
    const t=onPath([x,z],...hong.points)
    const margin=1.02/Math.hypot(hong.points[1][0]-hong.points[0][0],hong.points[1][1]-hong.points[0][1])
    if(Math.floor((t-margin)*spans)!==Math.floor((t+margin)*spans))return false
    if(Math.min(archSoffit(t-margin),archSoffit(t),archSoffit(t+margin))-waterLevel<1.85)return false
  }
  const shore=water[0].ring
  if(!contains(shore,x,z))return false
  return !shore.some((p,i)=>segmentDistance(x,z,p,shore[(i+1)%shore.length])<1.9)
}
// Door locations are estimates on actual footprint edges. Numbering is distinct from source identities.
// The 2023 and 2024 university diagrams put 1, 5, 4 by Hanlin Road and 2, 3 by Qinghui Road.
export const autumnWings=[3,4,19,20,21]
export const springWings=[2,5,16,17,18]
export const isTeachingLink=b=>b.link&&b.box.z> -360
// Directional names are for navigation only. No public source maps these footprints to room rosters.
export const chunfengSites=[9,29,31]
const matches=[1234356433,22070478,1347352446,1580039809,1580039807,1347352454,
  1234356431,1234356429,1347205831,1347352441,1347453886,1347352438,
  1347352440,1347205841,1234356435,1580069563,1347352453,1347352450,
  1347352448,1580039808,1580039811,1580039810,null,
  22070477,1347205996,1347453885,1347352436,1347352437,1347352439,1347352442,
  1347352443,1347352444,1347352445,1347352451,1580039812,1580039823,1580069533,
  1580069559,1580069560,1580069561,engineeringId,...guideBlocks.map(b=>b[0])]
const axes={1234356431:[-332,14],1580069560:[579,-12],
  1347205996:fromPlan([3064,3445]),1234356429:fromPlan([3118,1795]),1580069559:fromPlan([2743,1939])}
// The lab directory identifies the building ends. Classroom door positions are
// estimates from the plaza, lanes and gallery ends rather than numbered doors.
const wallDoors={2:[4,.51],5:[3,.5],16:[4,.5],17:[3,.31],18:[3,.32],3:[3,.5],4:[0,.5],19:[4,.5],20:[1,.5],21:[6,.5],
  15:[1,.48],23:[3,.5],39:[2,.5],40:[3,.5]}
// SMU phase-one structural storeys, used per complex where individual heights are unavailable.
const storeys={22070477:5,22070478:7,1234356433:5,1234356435:3,1347453886:8,1580069533:7,1580069563:6}
for(const block of footprints){
  block.box=bounds(block.ring)
  if(block.courtBox){
    const [[a,b],[u,v]]=planRing(block.planBox),yaw=Math.atan2(b-v,a-u),c=Math.cos(yaw),s=Math.sin(yaw)
    const {x,z}=block.box
    const local=([px,pz])=>[(px-x)*c+(pz-z)*s,(pz-z)*c-(px-x)*s]
    block.court={yaw,c,s,local,half:1.92,inner:bounds(block.holes[0].map(local)),outer:bounds(block.ring.map(local))}
  }
  block.site=matches.indexOf(block.id)
  block.link=[1347352447,1347352449,1347352452,1347352455,1580039813,1580039814,1580039815,1580039824,1580069562].includes(block.id)
  block.levels??=storeys[block.id]??(block.link?2:block.type==='dormitory'?6:
    [2,5,16,17,18].includes(block.site)?6:[3,4,19,20,21].includes(block.site)?7:block.site===7?3:4)
}
export function entrance(id){
  const passage=buildingPassage(id),link=collegeGate(id)
  if(!link)return passage
  const {yaw,at}=link,[x,z]=at(0,link.depth/2+(id===11?3.6:4.8))
  return {x,z,yaw,point:at(0,link.depth/2),block:passage.block,passage,link,inferred:!link.mark}
}
function buildingPassage(id){
  // The academic hall is indicated at the library's east wing. This is a separate
  // visitor door into the same volume, not a second copy of the library footprint.
  if(id===44){
    const block=footprints.find(b=>b.site===1),[x,z]=mixPoint(block.ring[10],block.ring[11],.5)
    return {x,z:z+3.6,yaw:0,point:[x,z],block,inferred:true}
  }
  const block=footprints.find(b=>b.site===id),{ring,box}=block
  if(id===14){
    const [a,b]=ring.slice(16,18),[x,z]=mixPoint(a,b,.5)
    const yaw=Math.PI+Math.atan2(b[1]-a[1],b[0]-a[0])
    return {x:x-Math.sin(yaw)*3.6,z:z+Math.cos(yaw)*3.6,yaw,block,point:[x,z],inferred:false}
  }
  if(block.id===1580039823){
    const [x,z]=zijing.point(0,zijing.body+2.4)
    return {x,z,yaw:Math.PI+zijing.yaw,block,point:zijing.point(0,zijing.body),inferred:true}
  }
  const fixed=wallDoors[id]
  const [x,z]=fixed?mixPoint(ring[fixed[0]],ring[(fixed[0]+1)%ring.length],fixed[1]):axes[block.id]||[box.x,box.bottom+1]
  let nearest=Infinity,edge
  ring.forEach((a,j)=>{
    const b=ring[(j+1)%ring.length],dist=segmentDistance(x,z,a,b)
    if(dist<nearest){edge=[a,b];nearest=dist}
  })
  const [a,b]=edge
  const p=mixPoint(a,b,onPath([x,z],a,b)),angle=Math.atan2(b[1]-a[1],b[0]-a[0])
  const inside=contains(ring,p[0]-.13*Math.sin(angle),p[1]+.13*Math.cos(angle))
  const yaw=inside?angle+Math.PI:angle
  const door={x:p[0]-Math.sin(yaw)*3.6,z:p[1]+Math.cos(yaw)*3.6,yaw,block,point:p}
  door.inferred=!!block.estimated||(!block.name&&!autumnWings.includes(id))||id===5
  return door
}
export const altar=footprints.find(b=>b.id===1580039823).box
const ruyi=entrance(24),[rx0,rz0]=ruyi.point,rc=Math.cos(ruyi.yaw),rs=Math.sin(ruyi.yaw)
export const ruyiPassage={half:2.92,clearance:4.12,yaw:ruyi.yaw,origin:ruyi.point,
  across:(x,z)=>(x-rx0)*rc+(z-rz0)*rs,at:(u,v)=>[rx0+u*rc-v*rs,rz0+u*rs+v*rc]}
const residencePassages=footprints.filter(b=>b.court).map(({box,court})=>({...box,c:court.c,s:court.s})).concat(chunfengSites.map(id=>{
  const {block:{box},yaw}=buildingPassage(id)
  return {...box,c:Math.cos(yaw),s:Math.sin(yaw)}
}))
export const terraces=[
  {id:0,w:23.4,steps:20,rise:.155,tread:.42,landing:4.45,rest:2.18},
  {id:1,w:34.72,steps:24,rise:.16,tread:.422,landing:13.76}
].map(t=>{
  const {point:[x,z],yaw}=entrance(t.id)
  return {...t,x,z,c:Math.cos(yaw),s:Math.sin(yaw),yaw,length:t.landing+t.steps*t.tread+(t.rest||0),h:t.steps*t.rise}
})
export function stairHeight(t,depth){
  const bottom=t.length-depth,half=t.steps/2*t.tread
  const run=bottom-Math.max(0,Math.min(t.rest||0,bottom-half))
  return Math.min(t.steps,Math.ceil(run/t.tread))*t.rise
}
function adminLocal(x,z){
  const t=terraces[0],dx=x-t.x,dz=z-t.z
  return [Math.abs(dx*t.c+dz*t.s),dz*t.c-dx*t.s]
}
// A frontal student-affairs photo resolves an 84 px opening on a 135.5 px pitch.
// Only the ratio comes from the photograph. The scale comes from the plan.
const canopy=bounds(libraryCanopy),stair=terraces[1],outer=(canopy.w-1.82)/2
export function stairApproach(id){
  if(id===35){
    const [x,z]=zijing.point(zijing.aisle,zijing.lower.end+6.8)
    return {x,z,yaw:Math.PI+zijing.yaw,pitch:-.195}
  }
  if(id===1){
    const d=stair.length+6.5
    return {x:stair.x-stair.s*d,z:stair.z+stair.c*d,yaw:stair.yaw,pitch:-.304}
  }
}
export function onEntranceLanding(id,x,z){
  if(id===35)return ground(x,z)>=zijing.upper.h-.01
  if(id===1)return ground(x,z)>=stair.h-.01
  return true
}
const pitch=outer*.6,radius=pitch*42/135.5,front=canopy.bottom-stair.z-.8
export const libraryArcade={canopy,outer,pitch,radius,front,
  piers:[[-outer,-pitch-radius],[-pitch+radius,-radius],[radius,pitch-radius],[pitch+radius,outer]],
  beds:[[stair.w/6,.66],[stair.w/2-.63,.46]]}
function libraryObstacle(x,z,pad){
  const dx=x-stair.x,dz=z-stair.z
  if(Math.abs(dx)>26||dz<0||dz>stair.length+2)return false
  const u=Math.abs(dx*stair.c+dz*stair.s),v=dz*stair.c-dx*stair.s
  if(v>stair.landing-pad&&v<stair.length+pad&&libraryArcade.beds.some(([a,b])=>Math.abs(u-a)<b+.13+pad))return true
  if(Math.abs(v-front)<.94+pad&&libraryArcade.piers.some(([a,b])=>u>a-pad&&u<b+pad))return true
  if(Math.abs(v-front+8.29)<.94+pad&&[outer/3,outer].some(a=>Math.abs(u-a)<1.07+pad))return true
  return Math.abs(u-19.78)<3.265+pad&&Math.abs(v-front+4.05)<4.565+pad
}
// DJI_0855 at 1.7s and 34.3s shows nested, open-ended stone ledges.
export const lakeSteps=shoreOpenings.map(({x,z,width,sign})=>{
  const steps=6,rise=(.04-waterLevel)/steps,tread=1.08,length=steps*tread
  const at=(d,u=0)=>[x+sign*d,z+u]
  const levels=Array.from({length:steps},(_,i)=>{
    const depth=(i+1)*tread,half=width/2+i*.53
    return {depth,half,top:-(i+1)*rise,ring:[at(0,-half),at(depth,-half),at(depth,half),at(0,half)]}
  })
  const heightAt=(px,pz=z)=>{
    const d=sign*(px-x),u=Math.abs(pz-z)
    if(d<=0)return 0
    return levels.find(f=>d<=f.depth+.00001&&u<=f.half)?.top??waterLevel
  }
  const posts=[-13,-11,-9,-7,-5,-3,-1,1,3,5,7,9,11,13]
  return {x,z,sign,width,steps,rise,tread,length,at,ring:levels.at(-1).ring,levels,heightAt,posts,postX:x-sign*3.96}
})
export function onLakeSteps(x,z,pad=0){
  if(Math.abs(z+461)>19+pad)return null
  return lakeSteps.find(s=>s.sign*(x-s.x)>=-pad&&s.sign*(x-s.x)<=s.length+pad&&Math.abs(z-s.z)<s.levels.at(-1).half-.25+pad)
}
export const dock={x:lakeSteps[0].x-.8,z:lakeSteps[0].z}
export const mooring=lakeSteps[0].at(lakeSteps[0].length+5.5,12.1)
export const dragonMooring=lakeSteps[0].at(lakeSteps[0].length+1.94,-5.8)
export const berthedBoats=[
  {point:dragonMooring,length:15.6,dragon:true},
  {point:lakeSteps[0].at(lakeSteps[0].length+1.8,9.5),length:12.2,color:0xb25640},
  {point:lakeSteps[1].at(lakeSteps[1].length+1.9,8.8),length:13.1,color:0xb23c38},
  {point:lakeSteps[1].at(lakeSteps[1].length+1.9,-7.4),length:15.2,color:0x343e43}
]
// The shore viewpoint and the swimming trajectory face the same gap between hulls.
export function lakeChannelZ(stair){
  const [a,b]=berthedBoats.filter(boat=>boat.point[0]*stair.sign>0).sort((a,b)=>a.point[1]-b.point[1])
  return (a.point[1]+a.length/2+b.point[1]-b.length/2)/2
}
export const clinicDoor=entrance(25).point
export const towerAzimuth=heading(tower,culture)
const ts=Math.sin(towerAzimuth),tc=Math.cos(towerAzimuth)
export const towerBase={
  podium:4.5,front:15.6,end:19.6,steps:10,rise:.135,
  at:(u,v)=>[tower[0]-tc*u+ts*v,tower[1]-ts*u-tc*v],
  local:(x,z)=>[-tc*(x-tower[0])-ts*(z-tower[1]),ts*(x-tower[0])-tc*(z-tower[1])],
  heightAt(v){return Math.max(0,Math.min(this.steps,Math.ceil((this.end-v)*this.steps/(this.end-this.front))))*this.rise}
}
export const towerLanding=towerBase.at(0,10.6)
const squareDepth=towerBase.local(...culture)[1]
export const cultureOutline=[[-19.4,-19.4],[19.4,-19.4],[19.4,19.4],[-19.4,19.4]].map(([u,v])=>[culture[0]+tc*u-ts*v,culture[1]+ts*u+tc*v])
export const clinicApproach=[clinicDoor[0],clinicDoor[1]+6.2]
const boulevard=pathTo(1580088785).points,roadIndex=boulevard.findIndex(([x])=>x===199.16)
const kerb=boulevard[roadIndex],bend=boulevard[roadIndex+1]
export const clinicCrossing=mixPoint(kerb,bend,.49)
export const crossingYaw=Math.atan2(bend[1]-kerb[1],bend[0]-kerb[0])
const crossingEnd=d=>[clinicCrossing[0]-d*Math.sin(crossingYaw),clinicCrossing[1]+d*Math.cos(crossingYaw)]
export const towerWalk=[towerLanding,culture,[198,-548],[201,-559],crossingEnd(7),clinicCrossing,crossingEnd(-7),[214,-592],clinicApproach,clinicDoor]
export const towerWalkLength=towerWalk.slice(1).reduce((sum,[x,z],i)=>sum+Math.hypot(x-towerWalk[i][0],z-towerWalk[i][1]),0)
// Centre lines follow the bends in each registered gallery. Ground paths run below the decks.
export const galleryWalks=[
  [1347352447,[[93.76,-272.4],[91,-288],[91,-296.6],[108.3,-297.6],[109.1,-319.4]]],
  [1347352449,[[137.1,-330],[143.55,-329.64],[143.65,-325.5],[152.8,-326.58]]],
  [1347352452,[[102.15,-263.36],[115.7,-263.7]]],
  [1347352455,[[183.4,-265],[178.1,-265],[176.2,-277],[178.55,-316.5]]],
  [1580039813,[[-90.12,-264.79],[-92.16,-271.42]]],
  [1580039814,[[-95.34,-257.74],[-119,-258.4]]],
  [1580039815,[[-181,-257.3],[-185,-257.3],[-185.54,-274],[-185.98,-307.3]]]
].map(([id,points])=>({id,points,width:2.3,foot:true}))
export function clearVista(x,z){
  if(inParking(x,z,2.7)||Math.abs(x-yi[0])<27.6&&Math.abs(z-yi[1])<14||Math.hypot(x-pavilion[0],z-pavilion[1])<7.8)return true
  if(onLakeSteps(x,z,11)||bridges.some(b=>nearPath(b,x,z,3)))return true
  if(Math.abs(x-370.3)<5.4&&z< -430&&z> -604)return true
  if(x>121&&x<165&&z< -344&&z> -399)return true
  if(Math.abs(x)<77&&z< -348&&z> -426)return true
  if(collegeGardens.some(g=>Math.hypot(x-g.point[0],z-g.point[1])<g.radius+2))return true
  if(x>305&&x<625&&z< -380&&z> -666)for(const link of residenceLinks){
    const [u,v]=link.local(x,z)
    if(Math.abs(u)<15&&v> -22&&v<39)return true
  }
  if((x-gx)**2/(rx*rx)+(z-gz)**2/(rz*rz)<1.09||Math.hypot(x-guixin[0],z-guixin[1])<6.8)return true
  if(Object.values(gardenCenters).some(([u,v])=>Math.hypot(x-u,z-v)<21))return true
  if(x>332&&x<378&&z< -403&&z> -439||x>465&&x<511&&z< -414&&z> -446)return true
  if(x>85&&x<142&&z< -627&&z> -724||x< -190&&x> -235&&z< -590&&z> -646)return true
  if(Math.hypot(x-hill.x,z-hill.z)<hill.radius+4||x>402&&x<548&&z< -420&&z> -446)return true
  if(x< -291&&x> -400&&z< -180&&z> -368)return true
  if(Math.abs(x)<35&&z>-37&&z<47)return true
  if(Math.abs(x)<38&&z< -310&&z> -382)return true
  if(x<140||x>245||z> -470||z< -606)return false
  return segmentDistance(x,z,tower,clinicDoor)<11||Math.hypot(x-culture[0],z-culture[1])<25||Math.hypot(x-tower[0],z-tower[1])<16
}
export const streetEntrances=[15,39,23,40].map(id=>{
  const {point,yaw}=entrance(id),road=pathTo(441600904).points
  const [x,z]=point,dx=-Math.sin(yaw),dz=Math.cos(yaw)
  const a=road.at(-3),b=road.at(-2),sx=b[0]-a[0],sz=b[1]-a[1]
  let d=((a[0]-x)*sz-(a[1]-z)*sx)/(dx*sz-dz*sx)
  if(id===40){
    const p=road.findIndex(q=>q[0]===-310.7),a=road[p-1],b=road[p],sx=b[0]-a[0],sz=b[1]-a[1]
    d=((a[0]-x)*sz-(a[1]-z)*sx)/(dx*sz-dz*sx)
  }
  const q=[x+dx*d,z+dz*d]
  return {id:'east-walk-'+id,width:id===39?4.1:5.8,points:[point,q]}
})
export const paths=[
  ...parkingLanes,...streetEntrances,
  ...lakeSteps.map(s=>({width:5,points:[s.at(-10),s.at(0),s.at(s.length-.5)],steps:true})),
  {width:3.4,points:[mudanTurn,[145,-371.6],[151.2,-370.2],[pavilion[0]-4.65,pavilion[1]+.6]]},
  {width:4.5,points:[[71,-354],[89,-354],[112,-353],[126.53,-352.68]]},
  ...galleryWalks.map(({points,width})=>({points,width})),
  ...residenceLinks.map(link=>({width:3.4,points:[-15,-7,0,8,15].map(d=>link.at(0,d))})),
  {width:3.8,points:[[370,-506],residenceLinks[0].at(0,8),residenceLinks[0].at(0,-8),[410.46,-506.26]]},
  {width:3.6,points:[[331.3,-574],[331.3,-590.2],residenceLinks[1].at(0,-9)]},
  {width:3.6,points:[residenceLinks[1].at(0,9),[374,-590.45],[374,-605.67]]},
  {width:3.4,points:[[374,-629],[374,-644],residenceLinks[2].at(0,-9)]},
  {width:3.4,points:[residenceLinks[2].at(0,9),[417,-644],[417,-650]]},
  {width:3.4,points:[[381,-659],[381,-644],[374,-644]]},
  {width:3.8,points:[[yi[0],-431],yi,[yi[0],-462],[410.58,-466]]},
  {width:3.6,points:[[370.3,yi[1]],[386,yi[1]],yi,[guixin[0],yi[1]],[437,yi[1]],[444,yi[1]],[452,-456],dehui,[452,-495],[457.61,-506.41]]},
  {width:2.6,points:[[guixin[0],yi[1]-5.5],[guixin[0],yi[1]],guixin]},
  {width:3.2,points:[[370,-506],[358,-505],[349,-499],[344,-485],eastGarden,[342,-452],[355,-431]]},
  {width:2.7,points:[[371,-469],[358,-464],eastGarden,[321,-464]]},
  {width:3.2,points:[[430,-550],[430,-569],yangxin,[417,-588],[374,-590.45]]},
  {width:2.8,points:[[465,-581],[446,-581],yangxin,[427,-602],[417,-615]]},
  // The door-to-door walks are inferred. Keep them on the same axis as the openings.
  ...footprints.filter(b=>b.court).map(({box:{x,z},court:{c,s,outer}})=>({width:2.6,
    points:[outer.top-3.6,0,outer.bottom+3.6].map(v=>[x-s*v,z+c*v])})),
  {width:2.15,points:[[558.72,-365.54],[576,-365.54],[596,-364.84],[602.14,-365]]},
  {width:3.2,points:[[558.54,-407],[601.84,-407],[601.84,-418.68]]},
  {width:3.3,points:[[521.82,-418.8],[521.59,-431],[521.59,-442.2]]},
  {width:2.9,points:[[521.49,-472.52],[521.4,-481.74],[514.22,-481.74],[514.08,-495.81]]},
  {width:2.9,points:[[514,-526.1],[513.85,-551.23]]},
  {width:2.9,points:[[410.58,-492.84],[410.46,-506.26],[403.32,-506.23],[403.19,-516.6]]},
  {width:15,forecourt:true,points:[[gateway.x,48],[gateway.x,entryCrossing[1]],[screenWall.x,screenWall.z+4]]},
  ...axisPaths,...avenueCrossings,
  {width:4.2,points:[fromPlan([4875.5,3008]),[flagBase.x,flagBase.z+4],fromPlan([5083.5,3008])]},
  {width:5,points:[[flagBase.x,flagBase.z-4],entrance(0).point]},
  {width:9,points:[zijing.point(0,zijing.lower.end),[terraces[1].x,-510]]},
  {width:4,points:[[33.5,-412],[58,-412],[65,-410]]},
  {width:4,points:[hong.points[1],[166,-476],[158,-484],[154,-493]]},
  {width:4,points:[[400.16,-361.37],[396,-364],[396,-389],[396,-431]]},
  {width:4,points:[[415,-328],[635,-328]]},
  {width:4,points:[[0,-343],[-70,-343]]},
  {width:4,points:[[0,-343],[67,-343]]},
  ...hallAxes.flatMap(({point})=>[-1,1].map(s=>({width:2.48,points:[point(0,zijing.body+2.4),...[15,zijing.upper.start,zijing.upper.end,zijing.lower.start,zijing.lower.end,zijing.lower.end+1].map(v=>point(s*zijing.aisle,v)),point(0,zijing.lower.end+3)]}))),
  ...[-1,1].map(s=>({width:2.8,points:Array.from({length:13},(_,i)=>zijing.point(14*s*Math.sin(i*Math.PI/24),14*Math.cos(i*Math.PI/24)))})),
  {width:4,points:[zijing.point(0,zijing.lower.end+3),[terraces[1].x,-507],[terraces[1].x,terraces[1].z-17.8],entrance(36).point]},
  {width:4,points:[[0,-497],[-40,-497],entrance(44).point]},
  {width:4,points:[[60,-273.7],[60,-239]]},
  {width:4,points:[[-60,-267.5],[-60,-237]]},
  ...[2,16,33,34].map(id=>{
    const {x,point}=entrance(id)
    return {width:3.6,points:[point,[x,-238]]}
  }),
  {width:4.1,points:[[67,-311],[80,-311],[99,-311],[122.98,-311],[164,-311],[199,-311],[235,-311]]},
  {width:4.1,points:[[-70,-310],[-76,-305],[-104,-305],[-135,-305],[-173,-304],[-207,-304],[-215,-313]]},
  {width:3.6,points:[entrance(3).point,[-105,-286.3],[-105,-238]]},
  {width:3.6,points:[entrance(4).point,[-70,-327],[-70,-310]]},
  {width:3.6,points:[entrance(5).point,[144.2,-311]]},
  {width:3.6,points:[entrance(17).point,[216,-326],[216,-311],[199,-311]]},
  {width:3.6,points:[entrance(18).point,[76,-329],[76,-311]]},
  {width:3.6,points:[entrance(19).point,[-215,-321],[-215,-313]]},
  {width:3.6,points:[entrance(20).point,[-244,-257],[-244,-237]]},
  {width:3.6,points:[entrance(21).point,[-111,-258.3],[-111,-238]]},
  {width:4,points:[[399,-85],[410,-84],[410,1],[531,1]]},
  {width:5.3,points:[[556,-431],entrance(11).point,[521.5,-431],[486,-431],[shopDoor.x,-431],[shopDoor.x,shopDoor.z]]},
  {width:4.2,points:[[444,-431],ruyi.point,ruyiPassage.at(0,-12),ruyiPassage.at(0,-28),[444,-366]]},
  {width:5.2,points:[[402,-37],entrance(7).point]},
  {width:4,points:[[520,-99],entrance(37).point]},
  {width:6,points:[entrance(14).point,[355,-417],[355,-431]]},
  {width:3.8,points:[[116,-616],[111,-634],[hill.x,hill.z+hill.radius],[wishPoint.x,wishPoint.z]]},
  {width:3.5,points:[[111,-634],[140,-642],[157,-646],gardenCenters[38]]},
  ...wetlandTrails,
  {width:3.3,points:[[-6,-636],[-8.68,-654],gardenCenters[15]]},
  {width:3.4,points:[[-90,-627],[-96,-639],gardenCenters[39],[-102,-698]]},
  {width:3.4,points:[[-178.52,-727.59],[-169,-719],[-153,-719],gardenCenters[40]]},
  {width:4,points:[[234,-554],[246,-588],[258,-635],[266,-653],entrance(41).point]},
  {width:4,points:[[266,-653],[298,-664],[317,-663]]},
  {width:3.5,points:[[505,-705],[gx,-705],[gx,gz+rz*.91],[gx,gz+38],[gx,gz+18],gardenCenters[35]]},
  {width:3.4,points:rim(.91)},
  {width:2.6,points:rim(.53)},
  {width:3.1,points:[[gx-rx*.91,gz],[gx-18,gz]]},
  {width:3.1,points:[[gx+18,gz],[gx+rx*.91,gz],[644,gz]]},
  {width:2.8,points:[[gx,gz-18],[gx,gz-rz*.91]]},
  {width:4,points:[[556,-602],[594,-602],entrance(43).point]},
  {width:4,points:[[708,-775],[716,-779],entrance(42).point]},
  {width:3.5,points:[[378,-328],gardenCenters[37],[378,-271],[373,-223]]},
  {width:4,points:[[399,-85],[373,-85],[349,-88],gardenCenters[31]]},
  {width:3.4,points:[[-131,-238],gardenCenters[6],[-131,-168],[-150,-148],[-188,-148],gardenCenters[41]]},
  {width:3.4,points:[[141,-238],gardenCenters[7],[141,-158],[174,-81],[178,-37],gardenCenters[43]]},
  {width:3.4,points:[[-210,-37],gardenCenters[42]]},
  {width:4.3,points:[[-190,-542],[-220,-530],[-251,-530],[-282,-530],[-310,-530],[-328,-530]]},
  {width:3.8,points:[[-310,-530],[-310,-563],[-288,-570],[-252,-570],[-251,-530]]},
  {width:4.3,points:[[-294,-297],[-317,-308],[-331,-337]]},
  {width:4,points:[[206,-667],[184,-645],[184,-600],[199,-579]]},
  {width:4,points:[[-332,17],[-287,17],[-245,-37]]},
  {width:3.8,points:[[214,-600],[199,-579]]},
  {width:4.2,points:[[331,-543],entrance(9).passage.point]},
  {width:4.5,points:[[412.8,-650.78],[379.8,-650.78],[379.8,-654]]},
  {width:4.5,points:[[417,-588],[417,-650],[412.8,-650.78]]},
  ...[-1,1].flatMap(s=>[
    {width:5.6,points:[entryCrossing,[screenWall.x+11.7*s,screenWall.z+7],[screenWall.x+11.7*s,screenWall.z-8],[s>0?27.4:-24.3,screenWall.z-17]]},
    {width:5,points:[fromPlan([4978-s*104,2992]),[flagBase.x+s*7,flagBase.z+5],[flagBase.x+s*7,flagBase.z-4],[flagBase.x,flagBase.z-5.2]]},
    {width:4,points:[trackPoint(s*55,42),trackPoint(s*55,0),trackPoint(s*55,-42)]}
  ]),
  {width:5.2,points:towerWalk,source:'plan'},
  {width:4.2,points:[towerBase.at(0,21.2),towerBase.at(-9,21.2),towerBase.at(-15.5,15),towerBase.at(-15.5,1),[180.4,-484.3],hong.points[1]]},
  {width:4.4,points:[culture,[201.56,-530.75],[217,-538],[248.59,-539.7]]},
  {width:4.8,points:[[470.76,-1],[429,0],[429,-85],[503,-85],trackPoint(-55,42)]},
  {width:4.2,points:[[503,-328],trackPoint(-55,-42)]},
  {width:4.8,points:[[503,-85],[562,-85],trackPoint(0,78)]},
  {width:4.8,points:[[562,-328],trackPoint(0,-78)]},
  {width:3.5,points:[[616,-328],[616,-285],[616,-145],[616,-85],[562,-85]]},
  ...stands.flatMap(s=>[
    {width:1.66,points:s.aisles.map(v=>s.local(5.17,v))},
    ...s.aisles.map(v=>({width:1.66,steps:true,points:[s.approach(v),s.local(-s.depth/2,v),s.local(5.17,v)]}))
  ])
]
export const lanes=[...roads,...paths.map(path=>({...path,foot:true}))]
export function treesClear(x,z){
  if(Math.abs(x-stadium.x)<64&&Math.abs(z-stadium.z)<100){
    const [u,v]=trackLocal(x,z)
    if(Math.hypot(u,Math.max(0,Math.abs(v)-stadium.halfStraight))<stadium.radius+3||
      u>0&&u<standApron.edge+3&&Math.abs(v)<standApron.end+3)return false
  }
  return lanes.every(r=>!nearPath(r,x,z,1.4))
}

function scenic(key,name,point,target,h,aliases='',pitch=-.105){
  return {key,name,point,aliases,pitch,yaw:heading(point,target),anchor:[target[0],h,target[1]]}
}
const onStreet=(id,d)=>{
  const {point:[x,z],yaw}=entrance(id)
  return [x-d*Math.sin(yaw),z+d*Math.cos(yaw)]
}
export const scenicPoints=[
  scenic('mudan','牡丹亭',mudanTurn,pavilion,8.4,'景湖 亭子 虹桥北岸',-.132),
  scenic('hongqiao','虹桥',[126.8,-356.7],mixPoint(...hong.points,.5),5,'十七孔桥 凌云塔 牡丹亭',-.09),
  scenic('deyue','得月桥',[231,-344.5],mixPoint(...deyue.points,.5),3.2,'陶然轩 过桥 桥位推定',-.044),
  scenic('guixin','桂馨亭',[guixin[0],yi[1]-5],guixin,7.1,'怡园 陶然轩 桂花亭',-.16),
  scenic('yiyuanWall','怡园月洞门',[yi[0]-14,yi[1]],[yi[0]-25,yi[1]],5.7,'围墙 圆门 竹林',-.13),
  ...lakeSteps.map(s=>{
    const offset=lakeChannelZ(s)-s.z,west=s.sign>0
    return scenic(west?'westSteps':'eastSteps',west?'景湖西阶':'景湖东阶',s.at(-1.48,offset),s.at(3,offset),1.1,
      west?'图书馆西侧 亲水平台 景湖台阶 下水石阶 龙舟':'图书馆东侧 亲水平台 景湖台阶 下水石阶',.365)
  }),
  scenic('dragon','景湖龙舟',[41,-470],dragonMooring,.8,'图书馆 龙船 龙舟 西阶',.165),
  scenic('adminWest','行政楼西侧步道',[71,-363],[71,-394],2.4,'新政楼 行政楼西 环湖步道',.043),
  scenic('adminEast','行政楼东侧步道',[-70,-363],[-70,-394],2.4,'新政楼 行政楼东 环湖步道',.043),
  scenic('daokang','道康苑正门',onStreet(15,23),entrance(15).point,6.6,'道康苑 珠江大道 宿舍',-.205),
  scenic('eastClass','东区教学楼正门',onStreet(39,19),entrance(39).point,7.4,'东区教学楼 珠江大道',-.173),
  scenic('parking','西广场停车场',parkingView.point,[227,-66],3.4,'北大门 车场 珠江大道 停车位',parkingView.pitch),
  scenic('dormLane','春草园至春风园',[370.3,-493],[370.3,-548],1.2,'春草园东门 春风园西门 宿舍路 直通',.013)
]
