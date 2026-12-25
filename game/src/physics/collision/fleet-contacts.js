import * as T from 'three'
import {Capsule} from 'three/addons/math/Capsule.js'
import {canStep,ground} from '../../world/map/layout.js'

const key=(x,z)=>x*10000+z,clamp=T.MathUtils.clamp
const owners=new WeakMap()

// Oriented footprints use local X across the seat, local -Z along the nose.
// Vertical player probes and horizontal bumper segments both use the same test.
function contact(v,{start:a,end:b,radius:r}){
  if(Math.min(a.y,b.y)-r>v.y+v.height||Math.max(a.y,b.y)+r<v.y)return null
  const {c,s}=v,w=v.width/2,d=v.length/2
  const x=c*(a.x-v.x)+s*(a.z-v.z),z=c*(a.z-v.z)-s*(a.x-v.x)
  const u=c*(b.x-a.x)+s*(b.z-a.z),t=c*(b.z-a.z)-s*(b.x-a.x)
  if(Math.abs(x+u*.5)>w+r+Math.abs(u)*.5||Math.abs(z+t*.5)>d+r+Math.abs(t)*.5)return null
  let dist=r*r,nx=0,nz=0,depth=0
  function test(k){
    const px=x+k*u,pz=z+k*t,dx=px-clamp(px,-w,w),dz=pz-clamp(pz,-d,d)
    const q=dx*dx+dz*dz
    if(q>=dist)return
    dist=q
    if(q>1e-12){
      const m=Math.sqrt(q);nx=dx/m;nz=dz/m;depth=r-m
    }else if(w-Math.abs(px)<d-Math.abs(pz)){
      nx=px<0?-1:1;nz=0;depth=w-Math.abs(px)+r
    }else{nx=0;nz=pz<0?-1:1;depth=d-Math.abs(pz)+r}
  }
  test(0)
  const len=u*u+t*t
  if(len>1e-10){
    test(1)
    for(const i of [-1,1]){
      if(u)test(clamp((i*w-x)/u,0,1))
      if(t)test(clamp((i*d-z)/t,0,1))
      for(const j of [-1,1])test(clamp(((i*w-x)*u+(j*d-z)*t)/len,0,1))
    }
  }
  return depth?{normal:new T.Vector3(c*nx-s*nz,0,c*nz+s*nx),depth,vehicle:v.id}:null
}

export function fleetContacts(world){
  const bins=new Map(),probe=new Capsule(new T.Vector3(),new T.Vector3(),.335),found=[]
  function place(v){
    v.c=Math.cos(v.yaw);v.s=Math.sin(v.yaw)
    const id=key(Math.floor(v.x/10),Math.floor(v.z/10))
    if(!bins.has(id))bins.set(id,new Set())
    bins.get(id).add(v)
  }
  function remove(v){
    const id=key(Math.floor(v.x/10),Math.floor(v.z/10)),bucket=bins.get(id)
    bucket?.delete(v);if(!bucket?.size)bins.delete(id)
  }
  function nearby(x,z,r,fn){
    for(let i=Math.floor((x-r)/10);i<=Math.floor((x+r)/10);i++)for(let j=Math.floor((z-r)/10);j<=Math.floor((z+r)/10);j++){
      const bucket=bins.get(key(i,j))
      if(bucket)for(const v of bucket)fn(v)
    }
  }
  function intersect(cap,ignore,hidden){
    const {start:a,end:b}=cap
    let best=null
    nearby((a.x+b.x)/2,(a.z+b.z)/2,3+cap.radius+Math.max(Math.abs(a.x-b.x),Math.abs(a.z-b.z))*.5,v=>{
      if(v===ignore||hidden?.has(v.id))return
      const hit=contact(v,cap)
      if(hit&&(!best||hit.depth>best.depth))best=hit
    })
    return best
  }
  function blocked(x,z,pad=0){
    let blocked=false
    nearby(x,z,3+pad,v=>{
      const a=x-v.x,b=z-v.z
      if(Math.abs(a*v.c+b*v.s)<=v.width/2+pad&&Math.abs(b*v.c-a*v.s)<=v.length/2+pad)blocked=true
    })
    return blocked
  }
  function nearest(p){
    let best=null,min=Infinity
    nearby(p.x,p.z,5,v=>{
      const a=p.x-v.x,b=p.z-v.z
      if(Math.abs(p.y-v.y)>1.4)return
      const gap=Math.hypot(Math.max(0,Math.abs(a*v.c+b*v.s)-v.width/2),Math.max(0,Math.abs(b*v.c-a*v.s)-v.length/2))
      const score=gap+.05*Math.hypot(a,b)
      if(gap>1.67||score>=min)return
      probe.radius=.12;probe.start.set(p.x,p.y+.83,p.z);probe.end.set(v.x,v.y+.83,v.z)
      if(staticHit?.call(world,probe)||intersect(probe,v))return
      best=v;min=score
    })
    return best
  }
  owners.get(world)?.()
  const staticHit=world?.capsuleIntersect
  function combined(cap){
    // A temporary world may filter damaged faces and parked vehicles. Keep
    // its receiver when calling the octree, leaving the original world intact.
    const scope=this??world
    const a=staticHit.call(scope,cap),b=intersect(cap,null,scope.hiddenVehicles)
    return b&&(!a||b.depth>a.depth)?b:a
  }
  function dispose(){
    if(world?.capsuleIntersect!==combined)return
    world.capsuleIntersect=staticHit;owners.delete(world)
  }
  if(staticHit){world.capsuleIntersect=combined;owners.set(world,dispose)}

  // Smallest push that separates a moving footprint from each parked vehicle
  // it overlaps, by the separating axes of the two rectangles.
  function overlapping(x,z,yaw,w,l,ignore,fn){
    const c=Math.cos(yaw),s=Math.sin(yaw)
    nearby(x,z,3+l,v=>{
      if(v===ignore||Math.abs(v.y-ground(x,z))>1)return
      const dx=v.x-x,dz=v.z-z,w2=v.width/2,l2=v.length/2
      const cc=Math.abs(c*v.c+s*v.s),cs=Math.abs(c*v.s-s*v.c)
      let depth=Infinity,nx=0,nz=0
      for(const [ax,az,reach] of [[c,s,w+w2*cc+l2*cs],[-s,c,l+l2*cc+w2*cs],[v.c,v.s,w2+w*cc+l*cs],[-v.s,v.c,l2+l*cc+w*cs]]){
        const d=dx*ax+dz*az,gap=reach-Math.abs(d)
        if(gap<=0)return
        if(gap<depth){depth=gap;nx=ax*(d<0?-1:1);nz=az*(d<0?-1:1)}
      }
      found.push([v,nx,nz,depth])
    })
    for(const hit of found.splice(0))fn(...hit)
  }
  function freeAt(x,z,yaw,v,ignore){
    const c=Math.cos(yaw),s=Math.sin(yaw),y=ground(x,z)
    probe.radius=v.width*.5
    const u=Math.max(0,v.length*.5-probe.radius)
    probe.start.set(x-u*s,y+probe.radius+.036,z+u*c)
    probe.end.set(x+u*s,y+probe.radius+.036,z-u*c)
    if(staticHit?.call(world,probe)||intersect(probe,ignore))return false
    for(const i of [-1,1])for(const j of [-1,1]){
      const a=x+.5*(v.width*c*i+v.length*s*j),b=z+.5*(v.width*s*i-v.length*c*j)
      if(!canStep(x,z,a,b)||Math.abs(y-ground(a,b))>.41)return false
    }
    return true
  }
  function exit(v,pos,yaw,swap){
    const c=Math.cos(yaw),s=Math.sin(yaw),r=swap?Math.max(.42,swap.width/2+.19):.42
    const side=v.width/2+r,end=v.length/2+(swap?swap.length/2+.2:r)
    for(const [u,w] of [[-side,0],[side,0],[-side,.47],[side,.47],[0,end],[0,-end],[-side,end],[side,end],[-side,-end],[side,-end]]){
      const x=pos.x+c*u-s*w,z=pos.z+s*u+c*w,y=ground(x,z)
      if(!canStep(pos.x,pos.z,x,z)||Math.abs(y-ground(pos.x,pos.z))>.23)continue
      probe.radius=.335;probe.start.set(pos.x,y+.76,pos.z);probe.end.set(x,y+.76,z)
      if(staticHit?.call(world,probe)||intersect(probe,swap))continue
      probe.start.set(x,y+.346,z);probe.end.set(x,y+1.42,z)
      if(staticHit?.call(world,probe)||intersect(probe,swap))continue
      if(swap&&!freeAt(x,z,yaw,swap,swap))continue
      return {x,y,z}
    }
    return null
  }
  return {place,remove,blocked,nearest,exit,freeAt,intersect,overlapping,dispose}
}
