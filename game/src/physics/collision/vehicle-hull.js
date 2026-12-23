import {MathUtils} from 'three'

const {clamp,lerp}=MathUtils
const {sin,cos,sqrt,abs,hypot}=Math

// Kerb weight plus the driver, in kilograms. A pedestrian weighs 65.
// The people a vehicle hits therefore cost it speed in proportion to these.
export const personMass=65,personRadius=.27
export const bodies=Object.freeze({
  walk:{mass:70},
  board:{mass:74,length:.97,width:.5,height:.2},
  bike:{mass:88,length:1.8,width:.6,height:1.1},
  scooter:{mass:172,length:1.56,width:.68,height:1.2},
  car:{mass:1180,length:3.36,width:1.66,height:1.63},
  tank:{mass:26000,length:4.22,width:2.46,height:2.04}
})

// Height of the coachwork above the road along the car, nose first. Someone
// thrown clear of the bonnet passes over it instead of through the cabin.
const deckLine=[[-1.68,.56],[-1.5,.8],[-.8,.92],[-.35,1.5],[1.05,1.62],[1.3,.96],[1.55,.8],[1.68,.52]]
function carDeck(z,length,height){
  const v=z*3.36/length
  if(v<=deckLine[0][0])return deckLine[0][1]*height/1.63
  for(let i=1;i<deckLine.length;i++){
    const [b,y]=deckLine[i]
    if(v>b)continue
    const [a,x]=deckLine[i-1]
    return lerp(x,y,(v-a)/(b-a))*height/1.63
  }
  return deckLine.at(-1)[1]*height/1.63
}

// One live record of whatever the player is riding. The contact sweep, the
// thrown bodies and the crowd's avoidance all read the same footprint.
export function vehicleHull(){
  const hull={active:false,kind:'walk',mass:bodies.walk.mass,x:0,y:0,z:0,yaw:0,lastYaw:0,vx:0,vz:0,speed:0,
    w:0,l:0,height:0,deck:null,set,clear,toLocal,gap}
  function clear(){hull.active=false;hull.kind='walk';hull.speed=hull.vx=hull.vz=0;hull.mass=bodies.walk.mass}
  function set(kind,pos,yaw,vel,vehicle,ahead=0){
    const body=bodies[kind]
    if(!body?.length){clear();hull.yaw=hull.lastYaw=yaw;return hull}
    const fresh=!hull.active||hull.kind!==kind
    hull.active=true;hull.kind=kind;hull.mass=body.mass
    hull.lastYaw=fresh?yaw:hull.yaw;hull.yaw=yaw
    hull.w=Math.max(body.width,vehicle?.width??0)/2
    hull.l=(vehicle?.length??body.length)/2
    hull.height=vehicle?.height??body.height
    hull.deck=kind==='car'?z=>carDeck(z,2*hull.l,hull.height):null
    hull.vx=vel.x;hull.vz=vel.z;hull.speed=hypot(vel.x,vel.z)
    hull.x=pos.x+vel.x*ahead;hull.z=pos.z+vel.z*ahead;hull.y=pos.y
    return hull
  }
  // Local X points to the right-hand side, local -Z along the nose.
  function toLocal(x,z,out){
    const c=cos(hull.yaw),s=sin(hull.yaw),dx=x-hull.x,dz=z-hull.z
    out.x=c*dx+s*dz;out.z=c*dz-s*dx
    return out
  }
  function gap(x,z){
    toLocal(x,z,probe)
    return hypot(Math.max(0,abs(probe.x)-hull.w),Math.max(0,abs(probe.z)-hull.l))
  }
  return hull
}
const probe={x:0,z:0}

// First touch between a moving, turning rectangle and a moving disc. Work in
// the vehicle's own axes, where the pair reduces to one point crossing a
// rounded rectangle. A turning tail therefore sweeps people as well.
export function sweepHull(from,to,yaw0,yaw1,w,l,c,d,r=personRadius){
  const c0=cos(yaw0),s0=sin(yaw0),c1=cos(yaw1),s1=sin(yaw1)
  const ax=c0*(c.x-from.x)+s0*(c.z-from.z),az=c0*(c.z-from.z)-s0*(c.x-from.x)
  const bx=c1*(d.x-to.x)+s1*(d.z-to.z),bz=c1*(d.z-to.z)-s1*(d.x-to.x)
  const ux=bx-ax,uz=bz-az
  if(ux*ux+uz*uz<1e-16)return null
  let time=Infinity
  function slab(hw,hl){
    let near=0,far=1
    for(const [p,v,h] of [[ax,ux,hw],[az,uz,hl]]){
      if(abs(v)<1e-12){if(abs(p)>h)return;continue}
      const a=(-h-p)/v,b=(h-p)/v
      near=Math.max(near,Math.min(a,b));far=Math.min(far,Math.max(a,b))
      if(near>far)return
    }
    time=Math.min(time,near)
  }
  slab(w+r,l);slab(w,l+r)
  const len=ux*ux+uz*uz
  for(const i of [-1,1])for(const j of [-1,1]){
    const x=ax-i*w,z=az-j*l,dot=x*ux+z*uz,gap=x*x+z*z-r*r
    if(gap<=0){time=0;continue}
    const disc=dot*dot-len*gap
    if(dot>=0||disc<0)continue
    const u=gap/(-dot+sqrt(disc))
    if(u<=1)time=Math.min(time,u)
  }
  if(time>1)return null
  const x=ax+time*ux,z=az+time*uz
  let nx=x-clamp(x,-w,w),nz=z-clamp(z,-l,l)
  const m=hypot(nx,nz)
  if(m>1e-9){nx/=m;nz/=m}
  else{
    // Already overlapping, after a teleport or a pinch against a wall. Leave
    // through the face that the relative motion is driving into the person.
    const side=(w-abs(x))/(1e-6+Math.max(0,-ux*Math.sign(x||1))),end=(l-abs(z))/(1e-6+Math.max(0,-uz*Math.sign(z||1)))
    if(side<end){nx=Math.sign(x)||1;nz=0}else{nx=0;nz=Math.sign(z)||-1}
  }
  const closing=-(ux*nx+uz*nz)
  if(closing<=1e-9)return null
  const yaw=yaw0+(yaw1-yaw0)*time,cs=cos(yaw),sn=sin(yaw)
  return {time,closing,normal:{x:cs*nx-sn*nz,z:cs*nz+sn*nx},local:{x,z},face:nz<-.7?'front':nz>.7?'rear':'side'}
}

// Plastic contact with a little spring in it. Returns the fraction of its
// speed that the vehicle keeps after shoving one more person aside.
export function speedKept(mass,normalSpeed,speed,people=1){
  if(!(speed>1e-6))return 1
  const share=people*personMass/(mass+people*personMass)
  return clamp(1-1.12*share*clamp(normalSpeed/speed,0,1),0,1)
}
