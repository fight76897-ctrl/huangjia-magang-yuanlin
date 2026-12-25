import {water,lakeSteps,lanes,nearPath,mixPoint} from '../map/layout.js'

const runs=[],landingPiers=new Set(),halfDepth=.16
const distance=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1])
const onLake=([x,z])=>Math.abs(x)<270&&z>=-621&&z<=-345

// Keep the surveyed corners intact. Clip only where the full width of a walk
// or a bridge meets the bank, before dividing the remaining length into bays.
function bank(a,b){
  const length=distance(a,b),mid=mixPoint(a,b,.5)
  const nearby=lanes.filter(l=>nearPath(l,...mid,length/2+.5))
  const count=nearby.length?Math.ceil(length/.2):1
  let start=null
  for(let j=0;j<count;j++){
    const p=mixPoint(a,b,(j+.5)/count)
    if(nearby.some(l=>nearPath(l,...p,.48))){
      if(start)addRun(start,mixPoint(a,b,j/count))
      start=null
    }else if(!start)start=j?mixPoint(a,b,j/count):a
  }
  if(start)addRun(start,b)
}

function addRun(a,b){
  const length=distance(a,b)
  if(length<1.1)return
  const [x,z]=mixPoint(a,b,.5),yaw=Math.atan2(a[1]-b[1],b[0]-a[0])
  const c=Math.cos(yaw),s=Math.sin(yaw)
  runs.push({a,b,x,z,length,yaw,c,s,dx:Math.abs(x-a[0])+halfDepth*Math.abs(s),dz:Math.abs(z-a[1])+halfDepth*Math.abs(c)})
}

// Each Jinghu ring continues into a canal. Stop at the last surveyed bends
// before the tributaries. The four life-ring piers belong to lake-landing.js.
for(const {ring} of water){
  const points=ring.map(p=>{
    const [x,z]=p
    const stair=lakeSteps.find(s=>x===s.x&&Math.abs(z-s.z)===s.width/2)
    if(!stair)return p
    const pier=stair.at(-.38,z-stair.z+Math.sign(z-stair.z)*.41)
    landingPiers.add(pier)
    return pier
  })
  points.forEach((a,i)=>{
    const b=points[(i+1)%points.length]
    if(!onLake(a)||!onLake(b)||landingPiers.has(a)&&landingPiers.has(b))return
    // Only the last bay turns inland to meet the existing pier.
    if(landingPiers.has(a)){
      const joint=mixPoint(ring[i],b,3.3/distance(ring[i],b))
      bank(a,joint);bank(joint,b)
    }else if(landingPiers.has(b)){
      const end=ring[(i+1)%ring.length],joint=mixPoint(end,a,3.3/distance(end,a))
      bank(a,joint);bank(joint,b)
    }else bank(a,b)
  })
}

// routes.js can query the same oriented boxes as k.wall before garden creation.
export function railObstacle(x,z,pad=0){
  for(const r of runs){
    const dx=x-r.x,dz=z-r.z
    if(Math.abs(dx)>r.dx+pad||Math.abs(dz)>r.dz+pad)continue
    const u=Math.max(0,Math.abs(dx*r.c-dz*r.s)-r.length/2)
    const v=Math.max(0,Math.abs(dx*r.s+dz*r.c)-halfDepth)
    if(u*u+v*v<=pad*pad+1e-12)return true
  }
  return false
}

function pillar(k,[x,z],yaw){
  const rot=[0,yaw,0]
  const block=(color,y,w,h)=>k.box(color,x,y,z,w,h,w,rot)
  block(0xaaa99f,.033,.49,.244)
  block(0xd1cdc0,.232,.36,.164)
  block(0xe6e2d6,.709,.244,.81)
  block(0xbdb9ac,1.117,.268,.058)
  block(0xf0ece1,1.185,.342,.085)
  block(0xddd9cd,1.279,.253,.109)
  block(0xf5f2e8,1.351,.197,.043)
}

// Two mortised rails frame a recessed stone panel and a pierced diamond.
// All parts share draw.js's spatially batched cube and material.
function panel(k,[x,z],pitch,yaw){
  const c=Math.cos(yaw),s=Math.sin(yaw),rot=[0,yaw,0],width=pitch-.19
  const bar=(color,y,h,d)=>k.box(color,x,y,z,width,h,d,rot)
  bar(0xd5d0c2,.323,.104,.174)
  bar(0xc6c4bb,.468,.203,.089)
  bar(0xe7e4da,.602,.081,.143)
  bar(0xf1ede2,1.006,.133,.178)
  for(const side of [-1,1]){
    const u=side*width*.332
    k.box(0xe2ded2,x+c*u,.648,z-s*u,.092,.609,.134,rot)
    // Extend each diagonal by half its thickness at both ends to close the tips.
    const d=side*.081
    for(const up of [-1,1])k.box(0xebe7dc,x+c*d,.791+up*.081,z-s*d,.288,.059,.092+up*.001,[0,yaw,-side*up*Math.PI/4],false)
  }
}

export function lakeRailings(k,stone=0xc4c0ad){
  const placed=new Set(landingPiers)
  for(const {a,b,x,z,length,yaw} of runs){
    const count=Math.max(Math.ceil(length/3.55),Math.round(length/2.95)),pitch=length/count
    for(let j=0;j<count;j++){
      k.scenery?.('rail')
      const mid=mixPoint(a,b,(j+.5)/count)
      k.wall(...mid,pitch,halfDepth*2,1.075,0,yaw)
      k.box(stone,mid[0],.022,mid[1],pitch-.02,.222,.456,[0,yaw,0],false)
      if(j)pillar(k,mixPoint(a,b,j/count),yaw)
      else if(!placed.has(a)){pillar(k,a,yaw);placed.add(a)}
      if(j===count-1&&!placed.has(b)){pillar(k,b,yaw);placed.add(b)}
      panel(k,mid,pitch,yaw)
      k.scenery?.(null)
    }
  }
}
