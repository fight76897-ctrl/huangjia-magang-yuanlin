// Rules of the water fight that need no scene: the arc of a jet, cover and soaking.
// A pressurised jet flies flatter than a thrown stone.
export const fall=5
// Elevation that sends a jet with muzzle speed v over range d onto a point dy higher.
export function elevate(d,dy,v){
  const k=v*v,root=k*k-fall*(fall*d*d+2*dy*k)
  return root<0?Math.PI/4:Math.atan2(k-Math.sqrt(root),fall*d)
}
// Entry of a segment into an upright box {x,z,w,d,yaw}, as a share of its length.
export function entry(box,ax,az,bx,bz,grow=0){
  const c=Math.cos(box.yaw||0),s=Math.sin(box.yaw||0)
  const local=(x,z)=>[(x-box.x)*c+(z-box.z)*s,(z-box.z)*c-(x-box.x)*s]
  const [x,z]=local(ax,az),[u,v]=local(bx,bz)
  let t0=0,t1=1
  for(const [p,q,h] of [[x,u-x,box.w/2+grow],[z,v-z,box.d/2+grow]]){
    if(Math.abs(q)<1e-9){if(Math.abs(p)>h)return null;continue}
    let a=(-h-p)/q,b=(h-p)/q
    if(a>b)[a,b]=[b,a]
    t0=Math.max(t0,a);t1=Math.min(t1,b)
    if(t0>t1)return null
  }
  return t0
}
export const hidden=(boxes,a,b)=>boxes.some(k=>k.h>1&&entry(k,a.x,a.z,b.x,b.z)!=null)
// Push a round body of radius r out of a box. Returns true when it touched.
export function pushOut(box,p,r){
  const c=Math.cos(box.yaw||0),s=Math.sin(box.yaw||0),dx=p.x-box.x,dz=p.z-box.z
  const x=dx*c+dz*s,z=dz*c-dx*s,w=box.w/2,d=box.d/2
  const nx=Math.max(-w,Math.min(w,x)),nz=Math.max(-d,Math.min(d,z)),gap=Math.hypot(x-nx,z-nz)
  if(gap>=r)return false
  let ox,oz
  if(gap>1e-6){ox=nx+(x-nx)/gap*r;oz=nz+(z-nz)/gap*r}
  else if(w-Math.abs(x)<d-Math.abs(z)){ox=(x<0?-1:1)*(w+r);oz=z}
  else{ox=x;oz=(z<0?-1:1)*(d+r)}
  p.x=box.x+ox*c-oz*s;p.z=box.z+oz*c+ox*s
  return true
}
export const reward=(ours,theirs)=>ours>theirs?140:ours===theirs?70:40
