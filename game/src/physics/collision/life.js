import {student} from '../../actors/player/people.js'
import {knockdown} from '../impact/knockdown.js'
import {ground,hong,mixPoint,yiCourt,canStep} from '../../world/map/layout.js'
import {Capsule} from 'three/addons/math/Capsule.js'
import {Vector3} from 'three'
import {crankAngle} from '../../vehicles/bicycle/cycling.js'
import {boarding} from '../../vehicles/traffic/vehicle-transit.js'
import {sweepHull,personRadius} from './vehicle-hull.js'
import {vehicleThreat,dash,alertness} from '../../actors/npc/evade.js'
import {gaitPhase} from '../../actors/animation/avatar-gait.js'

// Pedestrian routes are game staging, expressed in the same coordinates as the campus.
const walks=[
  [[-4,16],[-4,35]],[[8,28],[8,12]],[[27,-83],[27,-70],[13.6,-63],[13.6,-48],[3,-37],[3,0]],
  [[-19,-37],[26,-37]],[[28.5,-53],[27.8,-237]],[[43,-416],[71,-416]],hong.points,
  [[408,-329],[547,-330]],[[-194,-237],[-26,-237]],
  [[1,-343],[66,-343],[71,-354],[71,-399],[69.8,-405],[65,-410],[58,-412],[33.5,-412],[33.5,-464],[5,-464]],
  [[-26,-468],[-6,-468],[-6,-502],[-40,-505]],
  [[4,-240],[72,-238],[154,-239],[195,-239]],
  [[-3,-305],[-3,-320],[-3,-352],[-3,-370]],
  [[3,-504],[3,-464],[32,-464],[32,-418]],
  [[137,-381],[126,-353],[68,-353]],
  [[203,-530],[201,-515],hong.points[1]],
  [[20,-506],[61,-507],[60,-580]],
  [[-69,-350],[-69,-409],[-38,-414],[-38,-464]],
  [[-15,-359],[15,-359],[15,-331],[-15,-331]],
  [[yiCourt.x,-462],[yiCourt.x,-431],[460,-431],[460,-480]],
  [[304,-431],[369,-431],[409,-431]],
  [[555,-551],[474,-551],[370,-551]],
  [[399,-86],[411,-85],[411,1],[482,1]],
  [[-24,-45],[-26,-226]],[[26,-49],[25,-224]],
  [[-30,-236],[-242,-236]],[[272,-390],[275,-431],[282,-451],[278,-487]],
  [[395,-329],[546,-330]],[[412,-359],[412,-328]],
  [[-61,-237],[-44,-237],[-25,-237],[21,-238],[60,-238]],
  [[-56,-507],[-58,-600]],[[201,-533],[209,-552],[218,-566]],
  [[-34,-468],[32,-468]],[[560,-369],[557,-493]]
]
const shirts=[0xfad073,0x73b7cc,0xe58b71,0xffffef,0x97c1b1,0xffffee,0x89a6dc,0xfba5a4,0xf7e7ca]
const visitors=new Map([[1,0],[6,1],[10,2],[12,3],[19,4]])
const roles=[0,1,2,3,4,5,6,7,8,0,2,4,0,2,1,6,2,8,3,9,10,9,7,4,1,8,10,7,9,4,2,6,3,9]
// Sweep the relative movement of both bodies. A fast rider can cross a
// pedestrian's entire diameter in one frame at a busy intersection.
// Time of first contact between two moving discs, with velocities derived
// from resolved movement. Keep the older boolean interface for replay tools.
export function impact(a,b,c,d,dt,vehicle,rider,car=false){
  if(!(dt>0)||Math.abs(b.y-d.y)>.66)return null
  const mode=typeof vehicle==='string'?vehicle:car?'car':vehicle?'bike':'walk'
  const incoming=typeof rider==='string'?rider:rider?'bike':'walk'
  const radius=mode==='car'?1.46:mode!=='walk'||incoming!=='walk'?.79:.527
  const x=c.x-a.x,z=c.z-a.z,ux=b.x-a.x,uz=b.z-a.z,dx=ux-(d.x-c.x),dz=uz-(d.z-c.z)
  const travel2=dx*dx+dz*dz,dot=x*dx+z*dz,gap=x*x+z*z-radius*radius
  const disc=dot*dot-travel2*gap
  if(dot<=0||disc<0||travel2<1e-16)return null
  const u=gap>0?gap/(dot+Math.sqrt(disc)):0
  if(u>1+1e-9)return null
  const nx=x-u*dx,nz=z-u*dz,length=Math.hypot(nx,nz)
  if(length<1e-9)return null
  const normal={x:nx/length,z:nz/length}
  const speed=Math.max(0,(dx*normal.x+dz*normal.z)/dt)
  if(speed<1e-6)return null
  const impactSpeed=Math.round(speed*1e9)/1e9
  const offset=(dz*normal.x-dx*normal.z)/Math.sqrt(travel2)
  const playerClosing=(ux*normal.x+uz*normal.z)/dt
  const otherClosing=impactSpeed-playerClosing
  // Two walkers approaching each other can exceed the fall speed together.
  // Require the runner's own speed along the contact normal as well.
  const foot=mode==='walk'&&incoming==='walk'
  const runner=playerClosing>=3.5-1e-8&&impactSpeed>=3.5
  const other=foot?runner:playerClosing>0||incoming!=='walk'&&impactSpeed>=3.5
  const player=foot?runner:mode!=='car'&&(incoming!=='walk'||impactSpeed>=3.5&&mode!=='scooter'||mode==='scooter'&&impactSpeed>=6.5)
  return {mode,playerMode:incoming!=='walk'&&otherClosing>0?incoming:mode,player,other,
    normal,impactSpeed,force:impactSpeed,closingSpeed:impactSpeed,side:offset<0?-1:1,offset,
    dx:normal.x,dz:normal.z,timeOfImpact:u*dt,radius}
}

// The same result for a vehicle with its real footprint. Bumper, corners and
// flanks each give their own normal, so a side-swipe no longer reads as a
// head-on hit from the middle of the car.
export function hullImpact(a,b,c,d,dt,mode,rider,hull){
  if(!(dt>0)||Math.abs(b.y-d.y)>1.05)return null
  const incoming=typeof rider==='string'?rider:rider?'bike':'walk'
  const radius=incoming==='walk'?personRadius:.42
  const touch=sweepHull(a,b,hull.lastYaw,hull.yaw,hull.w,hull.l,c,d,radius)
  if(!touch)return null
  const {normal,time,local,face}=touch,impactSpeed=Math.round(touch.closing/dt*1e9)/1e9
  if(impactSpeed<.05)return null
  const playerClosing=((b.x-a.x)*normal.x+(b.z-a.z)*normal.z)/dt,otherClosing=impactSpeed-playerClosing
  const offset=Math.max(-1,Math.min(1,-local.x/(hull.w+.06)))
  const car=mode==='car',other=playerClosing>.02||face==='side'||incoming!=='walk'&&impactSpeed>=3.5
  const player=!car&&(incoming!=='walk'?impactSpeed>=2.2:impactSpeed>=(mode==='scooter'?7.4:4.6))
  return {mode,playerMode:incoming!=='walk'&&otherClosing>playerClosing?incoming:mode,player,other,
    normal,impactSpeed,force:impactSpeed,closingSpeed:impactSpeed,side:offset<0?-1:1,offset,
    dx:normal.x,dz:normal.z,timeOfImpact:time*dt,radius,face,hull,drive:playerClosing}
}

// Named students and student volunteers share the contact loop with staff.
const studentIds=new Set(['lin-zhixia','chen-yuhang','zhou-yuan','su-qing','liang-jiawen',
  'he-yutong','huang-zixuan','xu-xinyi','lu-jingming','fang-xiaotong','dragon','race','student'])

// Each pair must separate before another impulse can be applied.
const contacts=new WeakMap()
export function contactImpact(actor,a,b,dt,mode,onStudentHit,hull=null,running=true){
  const d=actor.root.position,latched=contacts.get(actor),solid=hull?.active
  if(latched){
    if(solid?hull.gap(d.x,d.z)<personRadius+.16:b.distanceToSquared(d)<latched*latched)return null
    contacts.delete(actor)
  }
  if(!actor.root.visible||actor.down||!actor.previous||d.distanceToSquared(b)>25||actor.previous.distanceToSquared(d)>5)return null
  const rider=actor.riding?(actor.mode||'bike'):false
  const hit=solid?hullImpact(a,b,actor.previous,d,dt,mode,rider,hull):impact(a,b,actor.previous,d,dt,mode,rider)
  if(!hit)return null
  contacts.set(actor,hit.radius+.2)
  if(mode==='walk'&&!rider&&!running)return null
  if(onStudentHit&&hit.other&&hit.mode!=='walk'&&actor.visitor==null&&
    (actor.student||actor.riding||studentIds.has(actor.id))){
    // An oncoming rider can launch even against a stationary vehicle. Require
    // the player to supply at least half the normal closing speed.
    const closing=((b.x-a.x)*hit.dx+(b.z-a.z)*hit.dz)/dt
    if(closing>=hit.impactSpeed*.5)return {...hit,onLaunch(root,stage){
      // The same contact can be passed to the player's own fall reaction.
      if(root===actor.root)onStudentHit(actor,{...hit,stage})
    }}
  }
  return hit
}

export const pathBikes=Array.from({length:5},(_,i)=>({rideId:'path-bike-'+i,mode:'bike',color:0xf3aa26}))

export function campusLife(scene,world,owned=()=>false){
  const people=walks.map((points,i)=>{
    const bike=pathBikes[i-23],riding=!!bike&&!owned(bike.rideId)
    const person=student(scene,shirts[i%shirts.length],[0x553c34,0x283449,0x395553,0x6e4251][i%4],false,i+1,riding)
    person.root.scale.setScalar(.89+(i%4)*.043);person.root.visible=false
    let total=0
    const sections=points.slice(1).map((b,j)=>{
      const a=points[j],length=Math.hypot(b[0]-a[0],b[1]-a[1]),start=total
      total+=length
      return {a,b,length,start,end:total}
    })
    const visitor=visitors.get(i)
    if(visitor!=null)person.root.name='CampusVisitor'+visitor
    const walker={...person,riding,student:visitor==null,role:roles[i],visitor,sections,total,speed:riding?4.55+i%3:1.05+(i%6)*.12,
      previous:person.root.position.clone(),delay:0,fallAt:-Infinity,protectedUntil:0,slip:new Vector3(),run:{x:0,z:0},stride:0}
    if(riding){
      Object.assign(walker,bike)
      walker.canTake=t=>walker.riding&&walker.root.visible&&!walker.down&&t>=walker.protectedUntil&&!owned(bike.rideId)
      walker.yieldRide=(t,side)=>{
        if(!walker.canTake(t)||Math.abs(side)!==1)return false
        const {root}=walker,yaw=-root.rotation.y,p=root.position,offset=p.clone().set(-side*1.1,0,0)
        root.userData.transit=boarding(root,'bike','walk',offset,yaw,t,{width:.57})
        p.x+=side*1.1*Math.cos(yaw);p.z+=side*1.1*Math.sin(yaw);p.y=ground(p.x,p.z)
        walker.previous.copy(p);walker.riding=false;walker.departed=t;walker.protectedUntil=t+2.15
        // Resume from the same point of the route at walking speed.
        walker.delay=t+2.15-(t-walker.delay)*walker.speed/1.38;walker.speed=1.38
        root.getObjectByName('Bicycle').visible=false
        return true
      }
    }
    // A punch puts a walker down the same way a bumper does.
    walker.knockDown=(t,side,hit)=>{
      if(!walker.root.visible||walker.down||walker.riding||walker.departed!=null||t<walker.protectedUntil)return false
      walker.down=true;walker.slip.set(0,0,0);walker.run.x=walker.run.z=0
      walker.reaction=knockdown(walker,world,hit.normal,hit.force,side,hit)
      walker.protectedUntil=t+walker.reaction.duration+.3
      walker.delay+=walker.reaction.duration
      return true
    }
    return walker
  })
  const probe=new Capsule(new Vector3(),new Vector3(),.3)
  // The timetable owns the route. A dodge is an offset from it that fades out
  // once the road is clear, so nobody has to teleport back onto the path.
  function sidestep(s,state,dt){
    if(s.riding)return 0
    const p=s.root.position,threat=vehicleThreat(p,state.hull,s.alert??alertness(s.role*7+s.total)),speed=dash(s.run,threat,dt)
    if(speed>.3){
      const x=p.x+s.run.x*dt,z=p.z+s.run.z*dt,y=ground(x,z)
      probe.start.set(x,y+.35,z);probe.end.set(x,y+1.4,z)
      if(canStep(p.x,p.z,x,z)&&!world?.capsuleIntersect(probe)){s.slip.x+=s.run.x*dt;s.slip.z+=s.run.z*dt}
      return speed
    }
    const away=s.slip.length()
    if(away>0)s.slip.multiplyScalar(Math.max(0,1-1.1*dt/away))
    return 0
  }
  function update(t,state,previous,dt){
    let playerHit=null
    const wheels=state.hull?.active
    people.forEach((s,i)=>{
      const density=(s.riding?state.trafficDensity:state.crowdDensity)??1
      if(state.quiet||state.crowdDensity===0||((i*17+3)%37)/37>=density){s.root.visible=false;return}
      if(s.departed!=null){
        const elapsed=t-s.departed,{root}=s,p=root.position
        if(elapsed<2.15){
          const distance=p.distanceTo(state.pos)
          root.visible=distance<38;s.previous.copy(p)
          const transit=root.userData.transit
          if(transit&&!transit.advance(s.departed+elapsed*transit.duration/.55))root.userData.transit=null
          if(!root.userData.transit){
            const d=Math.atan2(p.x-state.pos.x,p.z-state.pos.z)-root.rotation.y
            root.rotation.y+=Math.atan2(Math.sin(d),Math.cos(d))*Math.min(1,dt*7)
          }
          s.animate(t,0,0,false,0);s.detail(t,distance);return
        }
        root.userData.transit=null;s.returnFrom=p.clone();s.recovered=s.departed+2.15;s.departed=null
      }
      if(!s.root.visible&&t<s.nextCheck)return
      if(s.reaction){
        if(s.reaction.update(t,dt)){
          s.reaction=null;s.down=false;s.returnFrom=s.root.position.clone();s.recovered=t
        }
        return
      }
      const time=t-s.delay
      const u=(time*s.speed/s.total+.31*i+.2)%2,progress=(u<1?u:2-u)*s.total
      const section=s.sections.find(q=>progress<=q.end)||s.sections.at(-1)
      const {a,b,start,length}=section,[x,z]=mixPoint(a,b,(progress-start)/length)
      const active=s.root.visible
      const distance=Math.hypot(state.pos.x-x,state.pos.z-z)
      const late=state.hour<5.5||state.hour>22.5
      s.root.visible=(!late||i%7===0)&&(state.night<.8||i%3===0)&&distance<([38,55,76,98][state.quality]??76)
      s.nextCheck=t+Math.min(.64,distance/240)
      if(!s.root.visible)return
      s.previous.copy(s.root.position)
      if(!active)s.slip.set(0,0,0)
      const flee=active&&(state.hull?.active||s.slip.x||s.slip.z)?sidestep(s,state,dt):0
      s.root.position.set(x+s.slip.x,0,z+s.slip.z);s.root.position.y=ground(s.root.position.x,s.root.position.z)
      if(s.returnFrom){
        // A long throw takes longer to walk back from than a short one.
        s.rejoin??=Math.max(2.6,Math.hypot(s.returnFrom.x-x,s.returnFrom.z-z)/2.1)
        const u=Math.min(1,(t-s.recovered)/s.rejoin)
        s.root.position.lerp(s.returnFrom,1-u)
        if(u===1)s.returnFrom=s.rejoin=null
      }
      const course=Math.atan2(a[0]-b[0],a[1]-b[1])+(u<1?0:Math.PI),face=flee?Math.atan2(-s.run.x,-s.run.z):course
      const swing=Math.atan2(Math.sin(face-s.root.rotation.y),Math.cos(face-s.root.rotation.y))
      s.root.rotation.y=active&&!s.riding?s.root.rotation.y+swing*Math.min(1,dt*11):face
      if(flee)s.stride+=gaitPhase(s.root.position.distanceTo(s.previous),flee)
      s.down=false
      if(active&&previous&&(!playerHit||wheels)&&t>s.protectedUntil&&s.previous.distanceToSquared(s.root.position)<1){
        const hit=contactImpact(s,previous,state.pos,dt,state.mode,state.onStudentHit,state.hull,!!state.runningContact)
        if(hit){
          state.onContact?.(hit,s)
          if(hit.player||state.mode==='car'&&hit.impactSpeed>=3.5)playerHit??=hit
          if(hit.other){
            if(hit.impactSpeed>=3.5)state.memory?.set('incident')
            s.down=true;s.slip.set(0,0,0);s.run.x=s.run.z=0
            s.reaction=knockdown(s,world,hit.normal,hit.force,-hit.side,hit)
            s.protectedUntil=t+s.reaction.duration+.3
            s.delay+=s.reaction.duration;return
          }
        }
      }
      const phase=s.riding?crankAngle(time*s.speed/s.root.scale.x):time*s.speed*3.16
      if(!active||distance<21||t>=s.nextPose){
        const pace=flee||(s.returnFrom?Math.min(3.4,s.root.position.distanceTo(s.previous)/Math.max(dt,.001)):s.speed)
        s.animate(t,phase+i+s.stride,pace,s.riding,0,false,state.raining??[2,4,5,7].includes(state.weather))
        s.nextPose=t+(distance>40?.125:.065)
      }
      s.detail(t,distance,false,s.riding,s.riding?phase+i:undefined)
    })
    return playerHit
  }
  return {people,update}
}
