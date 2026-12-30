import {warningLead} from '../../vehicles/driving/handling.js'
// Getting out of the way of a moving vehicle. Every walker in the campus uses
// the same rule: judge the time left, pick the nearer kerb, run, then look back.
const {abs,sign,hypot,max}=Math

// Seconds of warning a person takes before running. On a car's line at full
// speed about one in three does not get clear, far fewer at low speed. Setting
// alert on a person overrides it: 0 never notices in time.
export const alertness=(id,least=0)=>least+.5*((abs(Math.trunc(Number(id))||0)*37+11)%97)/97

const none={x:0,z:0,time:Infinity,side:0,need:0}
// The player's vehicle and any others on a race (hull.others): the nearest in time counts.
export function vehicleThreat(p,hull,alert=1,anticipate=true){
  let worst=threatOf(p,hull,alert+(anticipate?warningLead(hull,alert):0))
  if(hull?.others)for(const other of hull.others){
    const next=threatOf(p,other,alert+(anticipate?warningLead(other,alert):0))
    if(next.side&&next.time<worst.time)worst=next
  }
  return worst
}
function threatOf(p,hull,alert){
  if(!hull?.active||hull.speed<1.1||abs(p.y-hull.y)>1.4)return none
  const {speed}=hull,ux=hull.vx/speed,uz=hull.vz/speed,dx=p.x-hull.x,dz=p.z-hull.z
  // Distances from the nose of the vehicle, along and across its travel.
  const ahead=dx*ux+dz*uz-hull.l,across=dz*ux-dx*uz
  // A horn gives everyone in the way more time.
  if(ahead<-2*hull.l-.2||ahead>speed*(alert+(hull.horn||0))+1.4)return none
  const need=hull.w+.62-abs(across)
  if(need<=0)return none
  const side=sign(across)||1
  return {x:-uz*side,z:ux*side,time:max(0,ahead)/speed,side,need}
}

// Bring the sideways run up to speed in two or three strides.
export function dash(velocity,threat,dt,top=3.9){
  const gain=15*dt
  if(threat.side){
    velocity.x+=(threat.x*top-velocity.x)*Math.min(1,gain/top*1.6)
    velocity.z+=(threat.z*top-velocity.z)*Math.min(1,gain/top*1.6)
  }else{
    const speed=hypot(velocity.x,velocity.z),k=max(0,1-6.5*dt/max(speed,1e-6))
    velocity.x*=k;velocity.z*=k
  }
  return hypot(velocity.x,velocity.z)
}
