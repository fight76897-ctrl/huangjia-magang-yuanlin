import {Body,World,Vec3} from 'cannon-es'
import {Vector3,MathUtils} from 'three'
import {Capsule} from 'three/addons/math/Capsule.js'
import {canStep,ground} from '../../world/map/layout.js'
import {activeRagdoll,clearContacts,sampleImpact} from '../ragdoll/impact-rig.js'
import {personMass,personRadius} from '../collision/vehicle-hull.js'

const {clamp,lerp,smoothstep}=MathUtils
export const launchSpeed=6.5
export const impulseScale=Object.freeze({walk:1,board:.55,bike:.80,scooter:1,car:1.35})
const curves=[
  // Normal speed, horizontal and vertical delta-v, duration, phase.
  [0,0,0,.36,'nudge'],[1.5,.65,0,.65,'stumble'],[3.5,1.62,0,2.86,'fall'],
  [launchSpeed,2.12,2.18,3.24,'light'],[9,2.72,3.35,3.66,'roll'],
  [13,3.78,5.12,4.4,'strong'],[18,4.85,6.4,5,'strong']
]
export function responseFor(speed,mode='scooter'){
  const v=clamp(speed,0,mode==='walk'?launchSpeed-.001:18)
  let i=curves.length-1
  while(i>0&&v<curves[i][0])i--
  const row=curves[i],next=curves[i+1]||row,mix=(v-row[0])/(next[0]-row[0]||1)
  const scale=impulseScale[mode]??1,value=j=>lerp(row[j],next[j],mix)
  return {stage:row[4],fallen:v>=3.5,duration:row[4]==='stumble'?lerp(.65,1.5,mix):value(3),scale,
    horizontal:Math.min(4.95,value(1)*scale),vertical:v<launchSpeed?0:Math.min(6.48,value(2)*scale),
    spin:Math.min(7.4,(1.8+.25*v+(v>=9?1.1:0))*scale)}
}

// A real vehicle keeps coming after the first touch. Bring the person up to
// its speed instead of applying the fixed impulse of a stationary obstacle,
// and shed them towards the nearer side so the body never rides the bumper.
function drivenLaunch(launch,hit){
  const {hull,offset=0,impactSpeed:v}=hit
  const along=Math.max(0,hull.vx*launch.nx+hull.vz*launch.nz),share=hull.mass/(hull.mass+personMass)
  const over=!!hull.deck&&launch.vertical>0&&hit.face==='front'
  // A handlebar turns people round more than it carries them along.
  const carry=over?.76:(['car','tank'].includes(hull.kind)?1.08:.72)*share
  launch.horizontal=Math.min(15,Math.max(launch.horizontal,along*carry))
  // The road-side component. A tank has no bonnet to roll over.
  const c=Math.cos(hull.yaw),s=Math.sin(hull.yaw),side=offset<0?1:-1
  const drift=hit.face==='side'?0:(hull.kind==='tank'?2.3+.27*v:.55+.15*v)*(.6+.4*Math.min(1,1.5*Math.abs(offset)))*share
  const drag=hit.face==='side'?.3:0
  launch.vx=launch.nx*launch.horizontal+side*c*drift+drag*hull.vx
  launch.vz=launch.nz*launch.horizontal+side*s*drift+drag*hull.vz
  // The bumper sweeps the legs first, folding the torso back over the bonnet.
  launch.wrap=over
}

// The root impulse and the articulated rig run at the same fixed frequency.
// Only visible, close-range falls require the articulated solver.
export function npcFlight(root,world,hit){
  const speed=hit?.impactSpeed??hit?.closingSpeed??hit?.force
  if(!Number.isFinite(speed)||speed<=0)return null
  const launch=responseFor(speed,hit.mode),{stage,duration,fallen}=launch
  const dx=hit.normal?.x??hit.dx,dz=hit.normal?.z??hit.dz,length=Math.hypot(dx,dz)
  if(!(length>.001&&Number.isFinite(length)))return null
  const pos=root.position,origin=pos.clone(),start=(hit.anchor??pos).clone(),probe=new Capsule(new Vector3(),new Vector3(),.32)
  const sample=hit.floor??ground
  const sim=new World({gravity:new Vec3(0,-9.81,0)}),h=1/120
  const body=new Body({mass:personMass,linearDamping:.14,fixedRotation:true,position:new Vec3(pos.x,pos.y,pos.z)})
  sim.addBody(body)
  launch.nx=dx/length;launch.nz=dz/length
  launch.vx=launch.nx*launch.horizontal;launch.vz=launch.nz*launch.horizontal
  const driven=!!hit.hull?.active
  if(driven)drivenLaunch(launch,hit)
  const side=hit.side??1,tilt=stage==='nudge'?.09:.32
  const right=Math.cos(root.rotation.y)*launch.nx-Math.sin(root.rotation.y)*launch.nz
  const forward=Math.sin(root.rotation.y)*launch.nx+Math.cos(root.rotation.y)*launch.nz
  const rig=fallen&&(hit.range??0)<18?activeRagdoll(root,world,launch,hit):null
  const impactClip=!fallen?null:Math.abs(right)>.7?'Impact Side':forward<0?'Impact Front':launch.vertical?'Impact Air':'Fall'
  // Nobody springs up: sit, gather the legs, then stand.
  const riseAt=duration-Math.min(1.78,duration*.54)
  // Which side the body comes to rest on is settled once it is down. Someone
  // lying on a shoulder would otherwise flip over between two frames.
  let touch=null,lying=null
  const faceUp=()=>lying??rig?.faceUp??(fallen&&forward>=0)
  const recoveryClip=()=>!fallen?null:faceUp()?'Get Up':'Rise Prone'
  body.applyImpulse(new Vec3(launch.vx,launch.vertical,launch.vz).scale(body.mass))
  let elapsed=0,remaining=0,grounded=!launch.vertical,air=0,landed=grounded?0:null,peak=0,incoming,previous,pushed=0,clock=0
  const friction=launch.vertical?7.2:driven?6.2:2.65,local={x:0,z:0}
  const obstacles=hit.obstacles??world?.impactObstacles
  function blocked(x,z,y){
    if(!obstacles)return false
    for(const o of obstacles){
      if(o.root===root||!o.root.visible||o.root===hit.source||o.down)continue
      const p=o.root.position,r=o.radius??.73
      if(Math.abs(p.y-y)>1.75||Math.hypot(origin.x-p.x,origin.z-p.z)<r)continue
      if((x-p.x)**2+(z-p.z)**2<r*r)return true
    }
    return false
  }
  // The vehicle that did this, or the next one along, is still moving. Keep
  // the body outside its footprint: slide over a car's bonnet once it is high
  // enough, otherwise get shoved ahead of the bumper and off to one side.
  function yieldTo(car,next,v,floor){
    if(!car?.active||Math.abs(car.y-floor)>1.1)return false
    car.toLocal(next.x,next.z,local)
    const reach=fallen&&elapsed>.22?.4:personRadius
    const px=car.w+reach-Math.abs(local.x),pz=car.l+reach-Math.abs(local.z)
    if(px<=0||pz<=0)return false
    const top=car.deck?.(local.z)??Infinity,foot=next.y-floor
    if(foot>top-.34){
      const lift=floor+top-.14
      if(next.y<lift){next.y=Math.min(lift,next.y+5.4*h);v.y=Math.max(v.y,1.2)}
      const drag=1-Math.exp(-1.5*h)
      v.x+=(car.vx-v.x)*drag;v.z+=(car.vz-v.z)*drag
      grounded=false
      return true
    }
    const c=Math.cos(car.yaw),s=Math.sin(car.yaw)
    const lateral=px<pz,nx=lateral?Math.sign(local.x)||1:0,nz=lateral?0:Math.sign(local.z)||-1
    const wx=c*nx-s*nz,wz=c*nz+s*nx,depth=lateral?px:pz
    next.x+=wx*depth;next.z+=wz*depth
    const gain=1.02*(car.vx*wx+car.vz*wz)-(v.x*wx+v.z*wz)
    if(gain>0){v.x+=wx*gain;v.z+=wz*gain}
    if(!lateral&&car.speed>.4){
      const away=Math.sign(local.x)||(hit.side??1),sx=away*c,sz=away*s
      const want=car.kind==='tank'?2.6+.3*car.speed:1.35+.21*car.speed,short=want-(v.x*sx+v.z*sz)
      if(short>0){const add=Math.min(short,34*h);v.x+=sx*add;v.z+=sz*add}
    }
    return true
  }
  function open(x,z,low,y,base){
    probe.start.set(x,low+.34,z);probe.end.set(x,low+1.34,z)
    return (hit.floor||canStep(pos.x,pos.z,x,z))&&Math.abs(y-base)<=.25&&!blocked(x,z,low)&&!world?.capsuleIntersect(probe)
  }
  function advance(){
    sim.step(h);elapsed+=h;clock+=h
    const next=body.position,v=body.velocity
    const base=sample(pos.x,pos.z)
    if(yieldTo(world?.vehicle,next,v,base)&&fallen){
      pushed=clock
      // Stay down while a vehicle is still on top of us.
      if(landed!==null&&elapsed>riseAt-.12&&world.vehicle.speed>.5)elapsed=riseAt-.12
    }
    let y=sample(next.x,next.z)
    // Top speed is bounded, so successive 120 Hz capsule sweeps overlap even
    // at thin rails. Reject a blocked step before committing the root.
    if(!open(next.x,next.z,Math.max(next.y,y),y,base)){
      // Scrape along a wall rather than freezing against it.
      const x=next.x,z=next.z,ya=sample(x,pos.z),yb=sample(pos.x,z)
      if(driven&&open(x,pos.z,Math.max(next.y,ya),ya,base)){next.z=pos.z;y=ya;v.z=0;v.x*=.96}
      else if(driven&&open(pos.x,z,Math.max(next.y,yb),yb,base)){next.x=pos.x;y=yb;v.x=0;v.z*=.96}
      else{next.x=pos.x;next.z=pos.z;y=base;v.x=v.z=0}
    }
    if(next.y<=y||grounded){
      next.y=y;v.y=0;grounded=true;landed??=elapsed
      const slow=Math.max(0,1-friction*h/Math.max(.001,Math.hypot(v.x,v.z)))
      v.x*=slow;v.z*=slow
      touch??=elapsed
    }else touch=lying=null
    pos.set(next.x,next.y,next.z);air=Math.max(0,pos.y-y)
    const lifted=launch.vertical>0&&air>0&&peak===0
    peak=Math.max(peak,air)
    if(lifted)hit.onLaunch?.(root,stage)
    if(rig&&elapsed<riseAt)rig.step(h,y,world?.vehicle?.active?world.vehicle:null)
    if(touch!==null&&lying===null&&elapsed>=Math.max(touch,.38))lying=faceUp()
  }
  return {
    stage,fallen,duration,impactSpeed:speed,parts:rig?.parts??[body],anchor:start,get pushed(){return pushed},
    impactClip,riseAt,get recoveryClip(){return recoveryClip()},
    get faceUp(){return faceUp()},get peak(){return peak},get landed(){return landed},
    get travel(){return Math.hypot(pos.x-start.x,pos.z-start.z)},
    get air(){return air},get grounded(){return grounded},get elapsed(){return elapsed},
    // Both feet are back under the body, so a second vehicle can hit again.
    get upright(){return !fallen||elapsed>riseAt+.62*(duration-riseAt)},
    update(dt){
      remaining+=clamp(dt,0,.25)
      while(elapsed<duration&&remaining+1e-10>=h){advance();remaining-=h}
      return elapsed>=duration
    },
    capture(model){
      if(!model||incoming||elapsed>.2)return
      const bones=model.getObjectByName('FaceM').skeleton.bones
      incoming={hip:model.getObjectByName('Pelvis').position.clone(),rotations:bones.map(b=>b.quaternion.clone())}
    },
    apply(model){
      if(!model)return
      if(fallen){
        // The solver freezes its landing orientation before choosing a recovery take.
        const rise=grounded?clamp((elapsed-riseAt)/(duration-riseAt),0,1):0
        const settle=touch!==null?smoothstep(elapsed,Math.max(touch,.38),Math.min(riseAt,Math.max(touch+.56,.92))):0
        const blend=smoothstep(rise,0,.26)
        const recorded=settle<1&&sampleImpact(model,impactClip,elapsed/Math.min(riseAt,1.55),smoothstep(elapsed,0,.14))
        if(rig&&settle<1)rig.pose(model,elapsed,duration,recorded)
        // Let the legs drop after the bounce, before the arms start pushing up.
        if(settle&&blend<1)sampleImpact(model,faceUp()?'Fall':'Rise Prone',faceUp()?1:0,settle)
        if(blend)sampleImpact(model,recoveryClip(),rise,blend*(1-smoothstep(rise,.81,1)))
      }else{
        const u=clamp(elapsed/duration,0,1),amount=tilt*Math.sin(Math.PI*u)
        const chest=model.getObjectByName('Chest')
        chest.rotateZ(-right*amount);chest.rotateX(forward*amount);chest.rotateY(side*.35*amount)
        if(stage==='stumble'){
          const step=.43*Math.sin(2*Math.PI*u)*Math.sin(Math.PI*u)
          for(const k of ['L','R']){
            const bend=k==='L'?step:-step
            model.getObjectByName(k+'Thigh').rotateX(bend)
            model.getObjectByName(k+'Shin').rotateX(-Math.abs(bend))
          }
        }
      }
      if(incoming&&elapsed<.21){
        const blend=1-smoothstep(elapsed,.04,.21)
        model.getObjectByName('Pelvis').position.lerp(incoming.hip,blend)
        const bones=model.getObjectByName('FaceM').skeleton.bones
        for(let i=0;i<bones.length;i++)bones[i].quaternion.slerp(incoming.rotations[i],blend)
      }
      if(fallen){
        // A side roll can cross the quaternion shortest-arc boundary. Limit the
        // joint speed against the last displayed frame, including across LOD swaps.
        const bones=model.getObjectByName('FaceM').skeleton.bones
        if(!previous)previous={time:clock,rotations:bones.map(b=>b.quaternion.clone())}
        const limit=(clock-previous.time)*12
        for(let i=0;i<bones.length;i++){
          const q=bones[i].quaternion,last=previous.rotations[i]
          q.copy(last.rotateTowards(q,limit))
        }
        previous.time=clock
      }
      if(fallen)model.userData.correctClothing?.()
      const contact=!fallen?0:launch.vertical?smoothstep(elapsed,launch.vertical/9.81,1.86*launch.vertical/9.81):smoothstep(elapsed,.04,.21)
      clearContacts(model,air,contact*(1-smoothstep(elapsed,riseAt,duration)))
    },
    // Retrace the unobstructed horizontal impulse path without teleporting.
    returnToStart(dt,pace=1.65){
      const distance=Math.hypot(pos.x-start.x,pos.z-start.z)
      const amount=Math.min(1,pace*dt/Math.max(distance,1e-6))
      pos.lerp(start,amount);pos.y=sample(pos.x,pos.z)
      return amount===1
    }
  }
}
