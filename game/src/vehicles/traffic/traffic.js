import * as T from 'three'
import {Capsule} from 'three/addons/math/Capsule.js'
import {joint,part} from '../../actors/avatar/avatar-mesh.js'
import {crankAngle,crankRadius,hubHeight,legPose,hipY,hipZ,thigh,shin,wheelRadius,pedalX} from '../bicycle/cycling.js'
import {pathTo,ground,canStep} from '../../world/map/layout.js'
import {npcStudent} from '../../actors/animation/npc-motion.js'
import {scooterHands} from '../../actors/npc/social-riders.js'
import {ridingHelmet} from '../scooter/board-scooter.js'
import {npcFlight} from '../../physics/impact/npc-flight.js'

// Map road, first/last centreline point, clearances from junctions, initial lap fraction.
const routes=[
  [441600829,0,1,8,5,.04],        // Turn inside the gate, short of the pedestrian square.
  [441600942,0,6,10,10,.66],     // 春草园至春风园
  [1234356426,0,1,10,10,.12],    // 南方大道
  [1234356430,3,4,9,9,.83],      // 翰林路西段
  [441600783,0,1,12,10,.48],     // 桃李路
  [441600904,0,1,12,9,.91],      // 珠江大道
  [1234356430,1,2,10,10,.25],    // 翰林路东段
  [1234356426,4,5,10,10,.46]
]
const ink=0x203447,skin=0xf0bc97,white=0xfff7e3,tyre=0x252c35,rim=0xc7d3d5
const shirts=[0x69b3bb,0xffca69,0xe57969,0xfff9ee]
const bar={x:.205,y:1.08,z:-.411,half:.055,radius:.017}
const standOffset=1.1
export const roadVehicles=routes.map((_,i)=>({rideId:'traffic-'+i,mode:i%2?'bike':'scooter',color:i%2?0xe5833c:0x26a597}))

// Two straight lanes linked by semicircular turns. Distance drives both pose and wheels.
function circuit([id,start,end,inset,exit]){
  const road=pathTo(id),a=road.points[start],b=road.points[end]
  const length=Math.hypot(b[0]-a[0],b[1]-a[1]),dx=(b[0]-a[0])/length,dz=(b[1]-a[1])/length
  const run=length-inset-exit,radius=Math.min(2.15,road.width*.24),halfLap=run+Math.PI*radius
  // Changing lanes adds arc length only on the turns. Preserve the current
  // heading when switching to the pedestrian's parallel path mid-bend.
  function shift(distance,offset){
    const angle=Math.floor(distance/halfLap)*Math.PI+Math.max(0,distance%halfLap-run)/radius
    return distance+offset*angle
  }
  function sample(distance,out,offset=0){
    const r=radius+offset,half=halfLap+Math.PI*offset
    const d=distance%half,sign=distance%(2*half)<half?1:-1
    const angle=Math.max(0,d-run)/r,c=Math.cos(angle),s=Math.sin(angle)
    const u=inset+(sign===1?0:run)+sign*(Math.min(d,run)+r*s),v=sign*r*c
    out.x=a[0]+dx*u-dz*v;out.z=a[1]+dz*u+dx*v
    out.yaw=Math.atan2(-sign*(dx*c+dz*s),-sign*(dz*c-dx*s))
    out.toBend=Math.max(0,run-d)
  }
  return {sample,shift,total:2*halfLap}
}

function wheel({line,add},motor,r){
  const width=motor?.052:.026
  add(tyre,new T.TorusGeometry(r-width,width,6,18),new T.Vector3(),[0,Math.PI/2,0])
  line(ink,[-.054,0,0],[.054,0,0],motor?.084:.035)
  for(let i=0;i<5;i++){
    const a=i*2*Math.PI/5
    line(i?rim:0xe8a130,[0,0,0],[0,r*Math.cos(a),r*Math.sin(a)],motor?.016:.007)
  }
}

// One rider on a scooter or a bicycle. Races borrow the same model for a
// student with a name and a face.
export function rider(scene,i,person){
  const {mode:kind,color:coat}=roadVehicles[i],motor=kind==='scooter',shirt=person?.tint??shirts[(i>>1)%shirts.length]
  const root=joint(scene,'Traffic_'+kind+'_'+i),frame=joint(root,'Lean')
  root.visible=false
  const r=motor?.22:wheelRadius,hip=motor?.87:hipY,z=motor?.23:hipZ
  const wheels=[-1,1].map(side=>{
    const w=part(frame,'traffic-wheel-'+kind,draw=>wheel(draw,motor,r))
    w.position.set(0,r,side*.55);return w
  })
  const far=part(frame,'traffic-rider-'+kind+shirt,({line,block,egg,add})=>{
    const shoulder=motor?.105:-.075
    line(shirt,[0,hip,z],[0,hip+.42,shoulder],.156,.134,10)
    line(skin,[0,hip+.41,shoulder],[0,hip+.51,shoulder-.03],.065)
    egg(ink,0,hip+.24,shoulder+.19,.155,.215,.105,[-.26,0,0])
    block(0x678b99,0,hip+.2,shoulder+.278,.21,.115,.04,.012)
    egg(skin,0,hip+.585,shoulder-.046,.118,.147,.13)
    egg(ink,0,hip+.61,shoulder+.016,.128,.137,.108)
    egg(coat,0,hip+.685,shoulder-.042,.141,.105,.158)
    block(white,0,hip+.665,shoulder-.12,.268,.027,.223,.01)
    for(const side of [-1,1]){
      egg(ink,side*.043,hip+.593,shoulder-.165,.009,.012,.007)
      const elbow=[side*.207,hip+.242,shoulder-.098]
      line(shirt,[side*.105,hip+.38,shoulder],elbow,.05,.075)
      if(motor){
        line(skin,elbow,[side*bar.x,bar.y+.022,bar.z+.039],.032,.048)
        // The distant fist wraps around the shaft instead of filling its centre.
        add(skin,new T.TorusGeometry(bar.radius+.016,.016,8,16),
          new T.Vector3(side*bar.x,bar.y,bar.z),[0,Math.PI/2,0],new T.Vector3(1,1,2.5))
        const knee=[side*.153,.574,-.095]
        line(ink,[side*.083,hip,z],knee,.076,.099)
        egg(ink,...knee,.077,.077,.077)
        line(ink,knee,[side*.15,.316,-.054],.05,.074)
        egg(white,side*.15,.285,-.115,.069,.055,.135)
      }else{
        const grip=[side*.205,1.081,-.411]
        line(skin,elbow,grip,.035,.048);egg(skin,...grip,.048,.048,.051)
      }
    }
  })
  part(frame,'traffic-frame-'+kind+shirt,({line,block,egg})=>{
    if(motor){
      const inner=bar.x-bar.half,outer=bar.x+bar.half
      line(ink,[-inner,bar.y,bar.z],[inner,bar.y,bar.z],.024)
      for(const s of [-1,1])line(tyre,[s*inner,bar.y,bar.z],[s*outer,bar.y,bar.z],bar.radius,bar.radius,16)
    }else line(ink,[-.26,1.08,-.411],[.26,1.08,-.411],.024)
    line(ink,[0,r,-.55],[0,1.08,-.411],motor?.05:.022)
    line(ink,[0,r,.55],[0,.35,0],.022)
    if(motor){
      block(coat,0,.52,.343,.35,.395,.618,.075)
      block(ink,0,.727,.33,.36,.105,.65,.045)
      block(ink,0,.189,-.125,.39,.08,.62,.022)
      line(ink,[0,.19,.03],[0,.44,.19],.066)
      line(ink,[0,r,.55],[0,.43,.46],.045)
      block(coat,0,.59,-.448,.36,.73,.135,.048,[.12,0,0])
      egg(white,0,1.07,-.505,.11,.089,.066)
      block(0xe44330,0,.633,.655,.222,.067,.035)
    }else{
      for(const end of [[0,.95,.135],[0,.81,-.455]])line(coat,[0,.35,0],end,.022)
      line(coat,[0,.95,.135],[0,r,.55],.016)
      line(coat,[0,.81,-.455],[0,.78,.095],.019)
      egg(ink,0,.947,.14,.105,.038,.15)
    }
  })
  const crank=motor?null:part(frame,'traffic-crank',({line})=>{
    line(ink,[-.08,0,0],[.08,0,0],.038)
    for(const side of [-1,1]){
      line(rim,[side*.08,0,0],[side*.08,side*crankRadius,0],.017)
      line(ink,[side*.08,side*crankRadius,0],[side*pedalX,side*crankRadius,0],.014)
    }
  })
  if(crank)crank.position.y=hubHeight
  const legs=motor?[]:[-1,1].map(side=>{
    const leg=part(frame,'traffic-thigh',({line})=>line(ink,[0,0,0],[0,-thigh,0],.064,.089))
    leg.position.set(side*pedalX,hip,z)
    const knee=part(leg,'traffic-shin',({line,egg})=>{
      egg(ink,0,0,0,.065,.065,.065);line(ink,[0,0,0],[0,-shin,0],.044,.062)
    })
    knee.position.y=-thigh
    const foot=part(knee,'traffic-shoe',({egg,block})=>{
      egg(white,0,-.06,-.055,.061,.055,.139);block(tyre,0,-.122,-.055,.136,.032,.09)
    })
    foot.position.y=-shin
    return {leg,knee,foot,side,angles:{}}
  })
  let riderSkin,hands,reseat=false
  const actor={id:i,style:i,look:0,carry:-1,riding:true,motor,speed:0,
    appearance:{female:!!(i%2),hair:i>>1,layer:motor?3:4,lower:1,bag:0x244357,
      skin:[0xf2cdb5,0xe4b799,0xf8dbca][i%3],face:i,age:20+i%4,build:1,accessories:motor?['helmet']:[]}}
  if(person)Object.assign(actor.appearance,person.appearance,{lower:1,bag:null,accessories:person.appearance.accessories.filter(a=>a!=='badge'&&!(motor&&a==='cap')).concat(motor?['helmet']:[])})
  function pose(distance,t,range){
    if(range<19&&!riderSkin){riderSkin=npcStudent();if(riderSkin){frame.add(riderSkin.root);if(motor)ridingHelmet(riderSkin.root.getObjectByName('Skull')).castShadow=true}}
    if(riderSkin){
      riderSkin.root.visible=range<(riderSkin.root.visible?21:19)
      far.visible=!riderSkin.root.visible
      for(const l of legs)l.leg.visible=far.visible
      if(riderSkin.root.visible){
        const detail=range<8?0:1
        // Sample Ride immediately on remount, before resuming distance-based
        // interpolation. The last walking pose can put the grips out of reach.
        actor.range=reseat?0:range;reseat=false
        actor.posePhase=crankAngle(distance);riderSkin.update(actor,t,shirt,detail)
        if(motor){hands??=scooterHands(riderSkin.root,bar);hands.hold(detail)}
      }
    }
    for(const w of wheels)w.rotation.x=-distance/r
    if(!crank)return
    const phase=crankAngle(distance);crank.rotation.x=-phase
    for(const {leg,knee,foot,side,angles} of legs){
      legPose(phase,side,angles)
      leg.rotation.x=angles.hip;knee.rotation.x=angles.knee;foot.rotation.x=angles.ankle
    }
  }
  function ejected(t,fell,returning,flight){
    if(!riderSkin)return
    if(actor.riding)hands?.release()
    if(riderSkin.root.parent!==root)root.add(riderSkin.root)
    riderSkin.root.visible=true;far.visible=false
    for(const l of legs)l.leg.visible=false
    actor.riding=false;actor.down=!returning;actor.fell=fell;actor.range=0;actor.flight=returning?null:flight
    actor.speed=returning?1.65:0;actor.posePhase=returning?(t-fell)*6:0
    riderSkin.update(actor,t,shirt,0,root,ground)
  }
  function remount(){
    reseat=motor&&!actor.riding
    actor.riding=true;actor.down=false;actor.speed=0;actor.flight=null
    if(riderSkin)frame.add(riderSkin.root)
    frame.position.setScalar(0);frame.rotation.z=0
  }
  let saddle
  function dismount(t,distance,side){
    if(!riderSkin?.root.visible)pose(distance,t,0)
    // Both the coarse vehicle and the social rider's detailed bike live under
    // Lean. Leave it in place for the LOD updater, but hide the entire subtree.
    frame.visible=false
    const cycle=frame.getObjectByName('Bicycle')
    if(cycle)cycle.visible=false
    actor.riding=false;actor.down=false;actor.flight=null
    if(!riderSkin){
      // Layout tools can run without the avatar library.
      part(root,'traffic-walker-'+shirt,({line,egg})=>{
        line(shirt,[0,.85,0],[0,1.38,0],.16,.14,10);egg(skin,0,1.56,0,.12,.15,.13)
        for(const a of [-1,1]){
          line(ink,[a*.09,.87,0],[a*.12,.07,0],.065,.09)
          line(skin,[a*.15,1.33,0],[a*.22,.83,0],.045,.055)
        }
      })
      return
    }
    const body=riderSkin.root,pelvis=body.getObjectByName('Pelvis')
    hands?.release()
    const leg=side>0?'L':'R'
    saddle={bones:[],pelvis,hip:pelvis.position.clone(),bank:frame.rotation.z,
      thigh:body.getObjectByName(leg+'Thigh'),shin:body.getObjectByName(leg+'Shin'),chest:body.getObjectByName('Chest')}
    body.traverse(o=>{
      if(o.isBone)saddle.bones.push([o,o.quaternion.clone()])
      const grip=o.morphTargetDictionary?.Handle
      if(grip!==undefined)o.morphTargetInfluences[grip]=0
    })
    root.add(body);body.visible=true
    body.position.x=-side*standOffset;body.rotation.z=saddle.bank
  }
  function onFoot(t,range,s,person){
    if(!riderSkin)return
    const {side,start,phase}=s.departure,elapsed=t-start
    actor.down=person.down;actor.fell=s.fell;actor.flight=person.flight
    actor.range=range;actor.speed=s.speed;actor.posePhase=phase
    actor.wave=!person.down&&elapsed>=.55&&elapsed<2.15?(elapsed-.55)/1.6:null
    riderSkin.update(actor,t,shirt,range<8?0:1,root,ground)
    if(!saddle)return
    const u=T.MathUtils.smoothstep(elapsed,0,.48),lift=Math.sin(Math.PI*u)
    riderSkin.root.position.x=-side*standOffset*(1-u)
    riderSkin.root.rotation.z=saddle.bank*(1-u)
    for(const [bone,q] of saddle.bones)bone.quaternion.slerp(q,1-u)
    saddle.pelvis.position.lerp(saddle.hip,1-u)
    saddle.pelvis.position.y+=.065*lift
    saddle.chest.rotateZ(-side*.14*lift)
    saddle.thigh.rotateX((motor?.69:.34)*lift);saddle.thigh.rotateZ(-side*.55*lift)
    saddle.shin.rotateX(-1.13*lift)
    riderSkin.root.userData.correctClothing?.()
    if(u===1)saddle=null
  }
  return {root,frame,pose,ejected,remount,dismount,onFoot,mode:kind,color:coat,cruise:motor?7.1:4.25}
}

// After update, sweep previous -> root.position for visible people. On impact
// call person.knockDown(t, side). The rider owns braking, recovery and cooldown.
export function traffic(scene,world,owned=id=>false){
  const riders=[]
  let nextTake=-Infinity
  for(const [i,route] of routes.entries()){
    const {rideId}=roadVehicles[i]
    if(owned(rideId))continue
    const path=circuit(route),distance=route[5]*path.total,model=rider(scene,i)
    const s={...model,path,rideId,index:i,distance,speed:0,check:0,stop:Infinity,drift:new T.Vector3()}
    path.sample(distance,s);s.root.position.set(s.x,ground(s.x,s.z),s.z)
    riders.push(s)
  }
  const people=riders.map(s=>{
    const {root,rideId,mode,color}=s,previous=root.position.clone()
    let protectedUntil=-Infinity
    const available=t=>person.riding&&root.visible&&!person.down&&t>=protectedUntil&&t>=nextTake
    const person={root,previous,rideId,mode,color,riding:true,down:false,student:{id:rideId},
      get speed(){return s.speed},
      canTake:t=>available(t)&&!owned(rideId),
      yieldRide(t,side){
        // The garage commits ownership before this call. Only check local state.
        if(!available(t)||(side!==1&&side!==-1))return false
        s.dismount(t,s.distance,side)
        person.riding=false;s.speed=0;s.departure={start:t,side,phase:0}
        nextTake=t+6;protectedUntil=t+1.2
        // Move the collision anchor immediately. The same skin steps off over
        // the next half second without sweeping across the new driver's seat.
        s.distance=s.path.shift(s.distance,side*standOffset)
        s.path.sample(s.distance,s,side*standOffset)
        root.position.set(s.x,ground(s.x,s.z),s.z);previous.copy(root.position)
        return true
      },
      knockDown(t,side=1,hit){
        if(!root.visible||this.down||t<protectedUntil)return false
        this.flight=npcFlight(root,world,{...hit,anchor:this.riding?undefined:this.flight?.anchor})
        if(this.flight&&this.riding){
          s.parked=root.position.clone();s.inverse=root.quaternion.clone().invert()
          s.pose(s.distance,t,0)
        }
        s.fell=t;s.side=Math.sign(side)||1;s.speed=0;s.check=0
        protectedUntil=t+(this.flight?.duration??2.55)+.5;this.down=true;return true
      }}
    return person
  })
  // The machine left behind is solid too. Shift it out of the vehicle's way
  // and send its rider back to wherever it came to rest.
  const spot={x:0,z:0}
  function shovePast(s,person,dt){
    const car=world?.vehicle
    if(!car?.active||car.kind!=='car'&&car.kind!=='tank'||Math.abs(car.y-s.parked.y)>1)return
    car.toLocal(s.parked.x,s.parked.z,spot)
    const px=car.w+.45-Math.abs(spot.x),pz=car.l+.75-Math.abs(spot.z)
    if(px<=0||pz<=0)return
    const side=(Math.sign(spot.x)||s.side)*Math.min(px,(1.2+.55*car.speed)*dt),push=spot.z<0?Math.min(pz,car.speed*dt):0
    const c=Math.cos(car.yaw),n=Math.sin(car.yaw),x=s.parked.x+c*side+n*push,z=s.parked.z+n*side-c*push
    if(!canStep(s.parked.x,s.parked.z,x,z))return
    s.parked.set(x,ground(x,z),z);person.flight.anchor.copy(s.parked)
  }
  const actors=[],probe={},capsule=new Capsule(new T.Vector3(),new T.Vector3(),.45)
  const pedestrian=new Capsule(new T.Vector3(),new T.Vector3(),.32)
  let nextScan=0,childCount=0
  function scan(t){
    actors.length=0;nextScan=t+1;childCount=scene.children.length
    for(const obj of scene.children){
      if(obj.walkers)for(const person of obj.walkers)actors.push(person.root)
      if(obj.children[0]?.name==='RiderFrame'||obj.name.startsWith('Parked_')||obj.userData.namedId)actors.push(obj)
    }
  }
  // Sample the curved lane, including the turn, and retain the stop line between probes.
  function clearance(s,state){
    const reach=2.6+s.speed*.21+s.speed*s.speed/7
    for(let d=.6;d<=reach;d+=.65){
      s.path.sample(s.distance+d,probe)
      const {x,z}=probe,y=s.root.position.y
      capsule.start.set(x,y+.49,z);capsule.end.set(x,y+1.24,z)
      if(world?.capsuleIntersect(capsule))return d-1.15
      const pos=state.pos
      if(Math.abs(pos.y-y)<1.5&&(pos.x-x)**2+(pos.z-z)**2<(state.mode==='car'?6.25:1.1))return d-1.2
      for(const obj of actors){
        if(!obj.visible||obj.position===pos||Math.abs(obj.position.y-y)>1.5)continue
        const limit=obj.name==='Parked_car'?6.25:obj.name.startsWith('Parked_')?1.96:1.1
        if((obj.position.x-x)**2+(obj.position.z-z)**2<limit)return d-1.2
      }
      for(const other of riders)if(other!==s&&other.root.visible){
        const p=other.departure?other.root.position:other
        if((p.x-x)**2+(p.z-z)**2<(other.departure?1.1:1.96))return d-1.2
      }
    }
    return Infinity
  }
  function walkAway(s,person,t,dt,state,range){
    const {root,departure,path}=s,pos=root.position,elapsed=t-departure.start
    if(person.down){
      const flight=person.flight
      let done=t-s.fell>=2.55
      if(flight){
        const returning=flight.elapsed>=flight.duration
        if(!returning)flight.update(dt)
        done=returning&&flight.returnToStart(dt)
      }
      if(done){person.flight=null;person.down=false}
      s.onFoot(t,range,s,person)
      return
    }
    const protesting=elapsed<2.15
    const face=protesting?Math.atan2(pos.x-state.pos.x,pos.z-state.pos.z):s.yaw
    const turn=face-root.rotation.y
    if(elapsed>.48)root.rotation.y+=T.MathUtils.clamp(Math.atan2(Math.sin(turn),Math.cos(turn)),-6*dt,6*dt)
    if(!protesting&&dt>0&&Math.cos(turn)>.84){
      const pace=Math.min(1.65,s.speed+3.6*dt),step=pace*dt
      path.sample(s.distance+step,probe,departure.side*standOffset)
      const {x,z}=probe,y=ground(x,z)
      pedestrian.start.set(x,y+.35,z);pedestrian.end.set(x,y+1.42,z)
      if(canStep(pos.x,pos.z,x,z)&&Math.abs(y-pos.y)<.25&&!world?.capsuleIntersect(pedestrian)&&
        (Math.abs(state.pos.y-y)>1.5||Math.hypot(x-state.pos.x,z-state.pos.z)>.95)){
        s.distance+=step;s.yaw=probe.yaw
        pos.set(x,y,z);s.speed=pace;departure.phase+=step*6/1.65
      }else s.speed=0
    }
    s.onFoot(t,range,s,person)
  }
  function update(t,dt,state){
    const {pos,hour=10.5,weather=0,trafficDensity=1}=state,focus=state.crowdFocus??pos
    const wet=weather===2||weather===4||weather===5||weather===7
    const rush=hour>=7&&hour<9||hour>=11.5&&hour<13||hour>=16.5&&hour<19
    const load=hour<6||hour>=23?.16:hour>=21?.42:rush?1:.87
    const density=state.quiet||state.inside||!pos||state.crowdDensity===0?0:trafficDensity*load*(wet?weather===2?.78:weather===7?.62:.47:1)
    const radius=[42,60,80,105][state.quality]??80
    if(density>0&&(t>=nextScan||childCount!==scene.children.length))scan(t)
    dt=Math.min(.1,Math.max(0,dt))
    for(let i=0;i<riders.length;i++){
      const s=riders[i],root=s.root,person=people[i]
      person.previous.copy(root.position)
      if(s.retired)continue
      if(s.departure){
        const range=focus?Math.hypot(root.position.x-focus.x,root.position.z-focus.z):Infinity
        root.visible=density>0&&range<radius
        if(root.visible||person.down)walkAway(s,person,t,dt,state,range)
        else if(range>=radius){s.retired=true;s.speed=0}
        continue
      }
      if(owned(s.rideId)){
        s.retired=true;person.riding=false;root.visible=false;s.speed=0
        continue
      }
      if(density<=(s.index+.5)/routes.length){
        if(person.down){s.remount();person.down=false;person.flight=null}
        root.visible=false;s.speed=0;continue
      }
      const dist2=(s.x-focus.x)**2+(s.z-focus.z)**2,near=dist2<radius*radius
      if(person.down){
        const elapsed=t-s.fell
        if(person.flight){
          // The vehicle stays at the point of impact. Move the rider in world
          // space, then walk the same clear segment back to the fallen bike.
          const returning=person.flight.elapsed>=person.flight.duration
          if(!returning)person.flight.update(dt)
          shovePast(s,person,dt)
          const arrived=returning&&person.flight.returnToStart(dt)
          const tilt=T.MathUtils.smoothstep(elapsed,0,.38)*T.MathUtils.smoothstep(s.parked.distanceTo(root.position),0,.8)
          s.frame.position.subVectors(s.parked,root.position).applyQuaternion(s.inverse)
          s.frame.position.y+=.19*tilt;s.frame.rotation.z=s.side*1.42*tilt
          if(person.flight.fallen)s.ejected(t,s.fell,returning,person.flight)
          else{
            s.frame.position.setScalar(0)
            s.frame.rotation.z=s.side*.15*Math.sin(Math.PI*Math.min(1,elapsed/person.flight.duration))
          }
          root.visible=near
          if(!arrived)continue
          s.remount();person.flight=null;person.down=false
          s.path.sample(s.distance,s);s.drift.set(root.position.x-s.x,0,root.position.z-s.z)
          s.pose(s.distance,t,Math.sqrt(dist2));continue
        }
        const tilt=T.MathUtils.smoothstep(elapsed,0,.42)*(1-T.MathUtils.smoothstep(elapsed,1.5,2.55))
        s.frame.rotation.z=s.side*tilt*1.42;s.frame.position.y=tilt*.19
        person.down=elapsed<2.55;root.visible=near
        if(person.down)continue
      }
      const cruise=s.cruise*(wet?.76:weather===3?.88:1)*(load<.5?.85:1)
      if(near&&(!root.visible||t>=s.check)){
        const space=clearance(s,state)
        s.stop=space<.65?0:space;s.check=t+.12
      }
      if(!near)s.stop=Infinity
      const target=Math.min(cruise,Math.sqrt(3.24+4*s.toBend),Math.sqrt(7*s.stop))
      s.speed+=T.MathUtils.clamp(target-s.speed,-4*dt,1.85*dt)
      const travel=Math.min(s.speed*dt,s.stop)
      s.stop-=travel;s.distance+=travel
      s.path.sample(s.distance,s)
      const entered=near&&!root.visible
      root.visible=near
      if(!near)continue
      // Merge back into the lane from the place where the bike was picked up.
      if(entered)s.drift.set(0,0,0)
      else if(s.drift.lengthSq()>1e-6)s.drift.multiplyScalar(Math.max(0,1-travel*.55))
      const lx=s.x+s.drift.x,lz=s.z+s.drift.z
      root.position.set(lx,ground(lx,lz),lz);root.rotation.y=s.yaw
      if(entered)person.previous.copy(root.position)
      s.frame.rotation.z=T.MathUtils.damp(s.frame.rotation.z,s.toBend===0?.095*s.speed:0,7,dt)
      s.pose(s.distance,t,Math.sqrt(dist2))
    }
  }
  return {people,update}
}
