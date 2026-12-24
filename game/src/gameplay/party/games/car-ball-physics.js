import {Body,Plane,Sphere,Vec3,World} from 'cannon-es'
import {stadium,trackPoint} from '../../../world/map/layout.js'

// The long axis follows the straights of the athletics track.
export const HALF=46,WIDE=26,GOAL=6.4,DEPTH=3.6,BALL=1.15
const cos=-Math.sin(stadium.yaw),sin=Math.cos(stadium.yaw)
export const dirU={x:cos,z:sin},dirV={x:-sin,z:cos}
export function world(u,v){const [x,z]=trackPoint(-v,u);return {x,z}}
export const local=(x,z)=>({u:(x-stadium.x)*cos+(z-stadium.z)*sin,v:-(x-stadium.x)*sin+(z-stadium.z)*cos})
const step=1/120

export function matchBall(){
  const arena=new World({gravity:new Vec3(0,-24,0)})
  Object.assign(arena.defaultContactMaterial,{friction:0,restitution:.27})
  const floor=new Body({mass:0,shape:new Plane()})
  floor.quaternion.setFromEuler(-Math.PI/2,0,0)
  const body=new Body({mass:1,shape:new Sphere(BALL),linearDamping:0,fixedRotation:true})
  arena.addBody(floor);arena.addBody(body)
  const p=body.position,v=body.velocity
  let residue=0
  function reset(){p.set(stadium.x,BALL,stadium.z);v.setZero();residue=0}
  reset()

  // The cars are driven kinematically. Only the closing speed pushes the ball.
  // A bumper sends a low pass. A jump or flip is needed to lift the ball.
  function touch(a){
    const dx=p.x-a.pos.x,dz=p.z-a.pos.z,dy=p.y-a.pos.y-.68
    if(Math.abs(dy)>BALL+.55||dx*dx+dz*dz>8)return 0
    const fx=-Math.sin(a.yaw),fz=-Math.cos(a.yaw)
    const along=Math.max(-1.02,Math.min(1.02,dx*fx+dz*fz))
    const side=Math.max(-.56,Math.min(.56,dz*fx-dx*fz))
    const x=dx-along*fx+side*fz,z=dz-along*fz-side*fx,d=Math.hypot(x,z)
    const reach=Math.sqrt((BALL+.32)**2-Math.max(0,Math.abs(dy)-.24)**2)
    if(d>=reach)return 0
    const nx=d>1e-5?x/d:fx,nz=d>1e-5?z/d:fz
    p.x+=nx*(reach-d);p.z+=nz*(reach-d)
    const closing=(a.data.vx-v.x)*nx+(a.data.vz-v.z)*nz
    if(closing<=0)return 0
    const impulse=closing*(a.flag?1.32:1.09)
    v.x+=nx*impulse;v.z+=nz*impulse
    const speed=Math.hypot(v.x,v.z),limit=a.flag?26:22
    if(speed>limit){v.x*=limit/speed;v.z*=limit/speed}
    if(closing>3){
      const lift=a.flag?Math.min(7.2,closing*.30+1.5):!a.ground?Math.min(5.6,closing*.22+1):Math.min(1.35,closing*.065)
      v.y=Math.max(v.y,lift)
    }
    return closing
  }

  function walls(){
    const {u,v:side}=local(p.x,p.z)
    let vu=v.x*cos+v.z*sin,vv=v.z*cos-v.x*sin,nu=u,nv=side
    const mouth=Math.abs(side)<GOAL-BALL*.7&&p.y<3.2-BALL*.72
    if(mouth&&Math.abs(u)>HALF+BALL*.7)return u>0?0:1
    if(Math.abs(side)>WIDE-BALL){nv=Math.sign(side)*(WIDE-BALL);if(vv*side>0)vv*=-.48}
    if(!mouth&&Math.abs(u)>HALF-BALL){nu=Math.sign(u)*(HALF-BALL);if(vu*u>0)vu*=-.48}
    if(nu!==u||nv!==side){
      const at=world(nu,nv);p.x=at.x;p.z=at.z
      v.x=vu*cos-vv*sin;v.z=vu*sin+vv*cos
    }
    return null
  }
  function advance(dt,cars,onKick){
    residue+=dt
    while(residue+1e-9>=step){
      residue-=step
      arena.step(step)
      const rolling=p.y<BALL+.004&&Math.abs(v.y)<.65
      if(rolling){p.y=BALL;v.y=0}
      const speed=Math.hypot(v.x,v.z)
      const drag=rolling?Math.max(0,1-(.39+.95/Math.max(.001,speed))*step):1-.12*step
      v.x*=drag;v.z*=drag
      if(cars)for(const a of cars){
        if(!a.alive||a.data.wreck>0)continue
        const impact=touch(a)
        if(impact>0)onKick(a,impact)
      }
      const goal=walls()
      if(goal!=null)return goal
    }
    return null
  }
  return {position:p,velocity:v,advance,reset}
}
