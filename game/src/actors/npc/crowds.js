import * as T from 'three'
import {Capsule} from 'three/addons/math/Capsule.js'
import {ground,walkable} from '../../world/map/layout.js'
import {crowdModel} from './crowds-model.js'
import {gaitPhase} from '../animation/avatar-gait.js'
import {actorTiming} from '../animation/clip-player.js'
import {npcFlight} from '../../physics/impact/npc-flight.js'
import {population,limits,nearRoutes,routes,demand,district} from './crowds-routes.js'
import {vehicleThreat,dash,alertness} from './evade.js'
import {modelHeight,stature} from '../wardrobe/stature.js'

const {smoothstep,clamp,damp}=T.MathUtils
const dist2=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
const cell=(x,z)=>Math.floor(x/3)*10000+Math.floor(z/3)

export function collisionProxy(world){
  const root=new T.Group()
  root.visible=false
  return {root,previous:new T.Vector3(),riding:false,down:false,speed:0,protectedUntil:0,run:{x:0,z:0},alarm:0,
    knockDown(t,side=1,hit){
      if(!root.visible||this.down||t<this.protectedUntil)return false
      this.flight=hit?npcFlight(root,world,{...hit,range:this.range,anchor:this.flight?.anchor}):null
      this.run.x=this.run.z=this.alarm=0
      this.seat=null;this.leaving=false;this.wait=0;this.chat=false;this.leader=null
      this.down=true;this.fell=t;this.side=Math.sign(side)||1;this.protectedUntil=t+(this.flight?.duration??2.72)+.45
      return true
    }}
}

// people are world-space collision proxies. Hide group for photographs. Sweep
// previous -> root.position only when visible && !down, then call knockDown(t,side).
export function crowds(scene,world,benches=[]){
  const group=new T.Group(),people=Array.from({length:limits[3]},()=>collisionProxy(world))
  group.name='CampusCrowds';group.walkers=people;scene.add(group)
  const render=crowdModel(group),cap=new Capsule(new T.Vector3(),new T.Vector3(),.31)
  const stats={simulated:0,target:0,nearby:0,visible:0,umbrellas:0,sheltering:0,groups:0}
  let seed=92317
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const students=Array.from({length:population[3]},(_,id)=>{
    const path=routes[Math.floor(random()*routes.length)]
    // The model is drawn at .95 of this height.
    const style=Math.floor(random()*20000),female=!!(style%2),height=stature(female,random())/modelHeight/.95
    return {id,style,height,width:height*((female?.94:.96)+random()*.08),
      pace:1.08+random()*.59,path,distance:random()*path.length,updated:0,local:false,x:path.x,z:path.z}
  })
  // Off-screen timetables use elapsed time and one road coordinate per student.
  let nextRemote=0
  function remote(t,count,hour,rain){
    if(t<nextRemote&&stats.simulated===count)return
    stats.simulated=count;nextRemote=t+.75
    for(let i=0;i<count;i++){
      const s=students[i]
      if(s.local)continue
      const p=s.path,awake=hour>=6&&hour<22||s.id%12===0
      if(awake)s.distance=(s.distance+Math.max(0,t-s.updated)*s.pace*(rain?1.2:1))%(2*p.length)
      const u=p.length-Math.abs(s.distance-p.length)
      s.x=p.x+p.dx*u;s.z=p.z+p.dz*u;s.updated=t
    }
  }
  const grid=new Map(),buckets=[],actors=[],anchor=new T.Vector3(Infinity,0,0)
  let outside=null,away=null
  let used=0,local=[],nextScan=0,childCount=-1,sequence=0,nextSpawn=0
  function index(p){
    const {x,z}=p.root.position,k=cell(x,z)
    let list=grid.get(k)
    if(!list){list=buckets[used]??=[];used++;list.length=0;grid.set(k,list)}
    list.push(p)
  }
  function scan(t,state){
    if(t>=nextScan||scene.children.length!==childCount){
      nextScan=t+1;childCount=scene.children.length;actors.length=0
      for(const obj of scene.children){
        const car=obj.name==='Parked_car',ride=obj.name.startsWith('Parked_')||obj.name.startsWith('Traffic_')
        if(ride||obj.userData.namedId||obj.name.startsWith('NightPatrol')||obj.children[0]?.name==='RiderFrame')actors.push({root:obj,radius:car?2.55:ride?1.34:1.04})
      }
    }
    used=0;grid.clear()
    for(const a of actors)if(a.root.visible&&a.root.position!==state.pos)index(a)
    for(const p of people)if(p.root.visible)index(p)
  }
  function clear(x,z,y,state,self,radius){
    const player=state.pos,k=cell(x,z)
    if(player&&Math.abs(player.y-y)<1.6&&(state.hull?.active?state.hull.gap(x,z)<.5:(player.x-x)**2+(player.z-z)**2<(state.mode==='car'?6.25:.85)))return false
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const list=grid.get(k+i*10000+j)
      if(!list)continue
      for(const q of list){
        if(self===q||!q.root.visible)continue
        const pos=q.root.position
        if(Math.abs(pos.y-y)>1.4)continue
        const gap=self?.squad&&q.squad===self.squad?Math.max(1,radius-.38):Math.max(radius,q.radius??.68)
        if((x-pos.x)**2+(z-pos.z)**2<gap*gap)return false
      }
    }
    if(!walkable(x,z))return false
    cap.start.set(x,y+.36,z);cap.end.set(x,y+1.39,z)
    return !world?.capsuleIntersect(cap)
  }
  function release(p,t){
    p.student.local=false;p.student.updated=t;p.root.visible=false
  }
  function assign(p,path,state,t,focus,instant,leader,indexInGroup,chat,queue,heavy){
    const sign=leader?.sign??(random()<.5?-1:1)
    const radius=path.width*.5-.48
    const offset=leader?leader.offset+(queue?0:(indexInGroup%2?1:-1)*1.18):
      path.foot?(random()-.5)*radius:sign*(radius-.21-random()*.6)
    if(Math.abs(offset)>radius)return false
    const u=leader?leader.u+(queue?-sign*indexInGroup*1.26:(random()-.5)*.63):1+random()*(path.length-2)
    if(u<.4||u>path.length-.4)return false
    const x=path.x+u*path.dx-offset*path.dz,z=path.z+u*path.dz+offset*path.dx
    const range=Math.hypot(x-focus.x,z-focus.z)
    if(range>55||range<(instant?4:12))return false
    if(range<11&&people.reduce((n,q)=>n+Number(q.root.visible&&dist2(q.root.position,focus)<(range<5?25:100)),0)>=(range<5?2:5))return false
    if(!instant&&(x-focus.x)*Math.sin(state.yaw)-(z-focus.z)*Math.cos(state.yaw)>range*.53&&range<26)return false
    const y=ground(x,z)
    if(!clear(x,z,y,state,leader?{squad:leader.squad}:null,heavy?1.55:1.38))return false
    // Prefer a nearby simulated identity and retain its appearance for this visit.
    let student,best=Infinity
    const start=Math.floor(random()*stats.simulated)
    for(let i=0;i<stats.simulated;i++){
      const candidate=students[(i+start)%stats.simulated]
      if(candidate.local)continue
      const d=(candidate.x-x)**2+(candidate.z-z)**2
      if(d<best){best=d;student=candidate}
      if(best<64)break
    }
    if(!student)return false
    student.local=true
    const {id,style,height,width}=student,kind=path.kind
    const jog=!chat&&!queue&&!leader&&id%(kind==='sport'?4:19)===0
    const rush=state.hour>=7.5&&state.hour<8.25||state.hour>=11.67&&state.hour<13||state.hour>=16.5&&state.hour<18.5
    const pause=!heavy&&!jog&&!leader&&(chat||queue||random()<(rush?.18:.41))
    const pace=leader?.pace??student.pace*(jog?1.84:1)
    const carry=jog||chat?-1:pause?id%3:style%3?-1:kind==='dorm'&&id%3===0?3:kind==='class'||kind==='library'||kind==='lab'?1:
      kind==='shop'||kind==='meal'?2:style%4===0?0:-1
    const yaw=chat?Math.atan2(-sign*path.dz,sign*path.dx)+(leader?Math.PI:0):Math.atan2(-sign*path.dx,-sign*path.dz)
    Object.assign(p,{student,id,style,height,width,kind,path,carry,chat,queue,pace,sign,u,offset,range,cadence:actorTiming(id,style).cadence,
      squad:leader?.squad??++sequence,leader,wait:leader?.wait??(pause?t+10+random()*24:0),
      lean:0,look:0,alpha:instant?1:0,leaving:false,down:false,protectedUntil:0,phase:random()*6.28,
      speed:pause||chat||queue?0:pace,poseTime:t,nextPose:t,stuck:0,radius:1.24,entering:true,seeking:false,seat:null,
      nextProbe:t,spacing:1,avoid:0,skinned:false,detail:1,distant:false,appearance:null,flight:null})
    p.run.x=p.run.z=p.alarm=0
    p.posePhase=p.phase
    p.root.name='CampusStudent_'+id;p.root.position.set(x,y,z);p.previous.copy(p.root.position)
    if(pause&&!chat&&!queue&&!heavy&&random()<.52){
      const seat=benches.find(b=>!b.socialReserved&&dist2(b,focus)>16&&dist2(b,focus)<30**2&&dist2(b,p.root.position)<19**2&&dist2(b,state.pos)>4&&!people.some(q=>q.root.visible&&dist2(q.root.position,b)<1))
      if(seat){p.seat=seat;p.root.position.set(seat.x,seat.y-.47,seat.z);p.range=Math.sqrt(dist2(seat,focus))}
    }
    p.root.rotation.y=p.seat?-p.seat.yaw:yaw;p.root.visible=true;index(p)
    return true
  }
  function populate(count,state,t,focus,instant,heavy){
    if((!instant&&t<nextSpawn)||!local.length||count<=0)return
    let left=instant?count:Math.min(count,6),cursor=0
    for(let attempt=0;left&&attempt<Math.max(32,count*9);attempt++){
      const path=local[Math.floor(random()*local.length)]
      const hot=state.hour>=11&&state.hour<15&&state.weather===0
      if(!path.cover&&random()<(heavy?.62:hot?.24:0))continue
      if(!path.foot&&random()<.38)continue
      const queue=path.kind==='meal'&&path.cover&&!heavy
      const chat=!queue&&!heavy&&path.foot&&random()<.19
      const size=queue?3:heavy?1:chat?2:random()<.78?1:2
      let leader=null
      for(let j=0;j<size&&left;j++){
        while(cursor<people.length&&people[cursor].root.visible)cursor++
        if(cursor>=people.length)return
        const p=people[cursor]
        if(!assign(p,path,state,t,focus,instant,leader,j,chat,queue,heavy))break
        leader??=p;left--
      }
    }
    nextSpawn=t+.12
  }
  // Leave the lane at a run, then stop on the verge and watch the car go by.
  function escape(p,t,dt,state){
    const {root,path}=p,pos=root.position
    const threat=vehicleThreat(pos,state.hull,p.alert??alertness(p.id)),speed=dash(p.run,threat,dt)
    p.alarm=threat.side?Math.min(1,p.alarm+dt*7):Math.max(0,p.alarm-dt*1.1)
    if(speed<.3){
      if(!threat.side&&p.alarm>0&&!p.leaving)p.wait=Math.max(p.wait,t+.25)
      return false
    }
    let x=pos.x+p.run.x*dt,z=pos.z+p.run.z*dt,y=ground(x,z)
    cap.start.set(x,y+.36,z);cap.end.set(x,y+1.39,z)
    if(Math.abs(y-pos.y)>.32||!walkable(x,z)||world?.capsuleIntersect(cap)){p.run.x*=.4;p.run.z*=.4;return false}
    pos.set(x,y,z)
    p.u=clamp((x-path.x)*path.dx+(z-path.z)*path.dz,.26,path.length-.26)
    p.speed=speed;p.chat=p.queue=false;p.leader=null
    root.rotation.y+=wrap(Math.atan2(-p.run.x,-p.run.z)-root.rotation.y)*Math.min(1,dt*13)
    const to=Math.atan2(pos.x-state.hull.x,pos.z-state.hull.z)-root.rotation.y
    p.look=clamp(wrap(to),-1.1,1.1);p.nextPose=t+.2
    p.phase+=gaitPhase(pos.distanceTo(p.previous),speed)*p.cadence/p.height;p.posePhase=p.phase;p.poseTime=t
    return true
  }
  function move(p,t,dt,state,rain,heavy,quality){
    const {root,path,student}=p,pos=root.position
    p.previous.copy(pos)
    const covered=path.cover==='entry'?p.u<3.2:path.cover
    p.sheltering=rain&&covered
    p.umbrella=rain&&!covered&&(heavy||p.style%3!==0)
    p.radius=p.umbrella?1.52:1.24
    if(p.seat){
      p.poseTime=t;p.umbrella=false;p.speed=0
      if(!p.leaving&&(heavy||t>p.wait||dist2(state.pos,p.seat)<5)){p.leaving=true;p.until=t}
      return
    }
    if(p.down){
      const elapsed=t-p.fell
      p.poseTime=t;p.umbrella=false
      p.speed=0;p.lean=p.side*1.48*smoothstep(elapsed,0,.37)*(1-smoothstep(elapsed,1.4,2.35))
      if(p.flight&&!p.flight.fallen)p.lean*=.13
      if(p.flight?p.flight.update(dt):elapsed>=2.72){
        p.down=false
        if(p.flight){
          const along=(pos.x-path.x)*path.dx+(pos.z-path.z)*path.dz
          const across=(pos.z-path.z)*path.dx-(pos.x-path.x)*path.dz
          if(along>.25&&along<path.length-.25&&Math.abs(across)<path.width*.5-.36){p.u=along;p.flight=null}
        }
      }
      return
    }
    if(p.flight){
      p.poseTime=t;p.speed=1.65
      if(p.flight.returnToStart(dt,p.speed))p.flight=null
      root.rotation.y=Math.atan2(p.previous.x-pos.x,p.previous.z-pos.z)
      p.phase+=gaitPhase(pos.distanceTo(p.previous),p.speed)*p.cadence/p.height;p.posePhase=p.phase
      return
    }
    if((state.hull?.active||p.alarm)&&escape(p,t,dt,state))return
    // React in place, never redirect the route or steal a traffic dodge.
    const reactions=state.npcReactions
    if(reactions&&p.range<14&&!p.entering&&!p.leaving){
      const away=reactions.retreat(p,dt)
      if(away||!heavy&&reactions.watch(p)){
        p.speed=0
        if(away?.step){
          const {x,z,step}=away,y=ground(x,z),u=(x-path.x)*path.dx+(z-path.z)*path.dz
          const edge=Math.abs((z-path.z)*path.dx-(x-path.x)*path.dz)
          if(u>=.25&&u<=path.length-.25&&edge<=path.width*.5-.36&&Math.abs(y-pos.y)<.29&&clear(x,z,y,state,p,p.radius)){
            pos.set(x,y,z);p.u=u;p.speed=step/dt;student.x=x;student.z=z
            p.phase+=gaitPhase(step,p.speed)*p.cadence/p.height
          }
        }
        const turn=wrap(Math.atan2(pos.x-state.pos.x,pos.z-state.pos.z)-root.rotation.y)
        root.rotation.y+=turn*Math.min(1,dt*5);p.look=clamp(turn,-.84,.84)
        p.poseTime=t;p.posePhase=p.phase;p.nextPose=t;p.nextProbe=t;return
      }
    }
    if(heavy&&!p.seeking){
      // Head toward the nearest covered end rather than crossing through buildings.
      if(path.cover==='entry')p.sign=-1
      else if(!path.cover){
        let nearest=32**2
        for(const shelter of local){
          if(!shelter.cover)continue
          const dx=shelter.x-pos.x,dz=shelter.z-pos.z,d=dx*dx+dz*dz
          if(d<nearest){nearest=d;p.sign=dx*path.dx+dz*path.dz>0?1:-1}
        }
      }
    }
    p.seeking=heavy
    const waiting=!p.leaving&&((p.wait>t&&!heavy)||(heavy&&covered))
    if(!waiting)p.chat=p.queue=false
    const leader=p.leader?.root.visible&&p.squad===p.leader.squad?p.leader:null
    const catchUp=leader?clamp((leader.u-p.u)*p.sign*.45,-.35,.45):0
    let desired=waiting?0:p.pace*(heavy?1.49:rain?1.18:1)+catchUp
    if(!waiting&&t>=(p.nextProbe??0)){
      p.nextProbe=t+.1;p.spacing=1;p.avoid=0
      const dx=state.pos.x-pos.x,dz=state.pos.z-pos.z
      const ahead=(dx*path.dx+dz*path.dz)*p.sign,across=dz*path.dx-dx*path.dz
      if(Math.abs(state.pos.y-pos.y)<1.6&&ahead>0&&ahead<3.6&&Math.abs(across)<1.36){
        p.avoid=Math.abs(across)<.12?p.sign:-Math.sign(across)
        p.spacing=.24+.76*smoothstep(ahead,1.2,3.6)
      }
      const k=cell(pos.x,pos.z)
      for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
        const list=grid.get(k+i*10000+j)
        if(!list)continue
        for(const q of list){
          if(q===p||q.squad===p.squad||!q.root.visible)continue
          const x=q.root.position.x-pos.x,z=q.root.position.z-pos.z
          const along=(x*path.dx+z*path.dz)*p.sign,cross=z*path.dx-x*path.dz
          if(along>0&&along<2.85&&Math.abs(cross)<1.32){
            p.spacing=Math.min(p.spacing,.14+.86*smoothstep(along,1.12,2.85))
            p.avoid=Math.abs(cross)<.18?p.sign:-Math.sign(cross)
          }
        }
      }
    }
    desired*=p.spacing??1
    p.speed=damp(p.speed,desired,6,dt)
    const targetYaw=Math.atan2(-path.dx*p.sign,-path.dz*p.sign)
    if(!p.chat)root.rotation.y+=wrap(targetYaw-root.rotation.y)*Math.min(1,dt*6)
    if(t>=p.nextPose){
      p.look=leader?-.27*Math.sign(p.offset-leader.offset):p.chat?.24:0
      p.nextPose=t+(p.range<10?0:p.range<25?1/30:p.range<45?1/18:1/10)
    }
    p.poseTime=t;p.posePhase=p.phase
    if(p.speed<.05)return
    const u=p.u+p.speed*p.sign*dt
    if(u<.25||u>path.length-.25){
      p.sign*=-1;p.speed=0
      if(!rain&&p.style%4===1)p.wait=t+1.6
      return
    }
    const drift=.18*Math.sin(t*.63+p.squad)
    const edge=path.width*.5-.36
    const aim=clamp(p.offset+drift+(!path.foot&&state.hour>=11&&state.hour<15?.28*Math.sign(p.offset):0),-edge,edge)
    const current=(pos.z-path.z)*path.dx-(pos.x-path.x)*path.dz
    const steer=clamp((aim-current)*1.5+(p.avoid||0)*1.26,-.76,.76)
    for(let attempt=0;attempt<3;attempt++){
      const side=attempt===0?steer:attempt===1?p.sign:-p.sign
      const v=current+dt*side
      // Someone who ran off the path may always step back towards it.
      if(Math.abs(v)>edge&&Math.abs(v)>=Math.abs(current))continue
      const d=attempt===0?u:p.u+(u-p.u)*.26
      const x=path.x+d*path.dx-v*path.dz,z=path.z+d*path.dz+v*path.dx,y=ground(x,z)
      if(Math.abs(y-pos.y)>.29||!clear(x,z,y,state,p,p.radius))continue
      pos.set(x,y,z);p.u=d;p.stuck=0
      p.phase+=gaitPhase(pos.distanceTo(p.previous),p.speed)*p.cadence/p.height
      p.posePhase=p.phase
      student.x=x;student.z=z
      return
    }
    p.speed*=.52;p.stuck+=dt
    if(p.stuck>.86){p.sign*=-1;p.stuck=0}
  }
  function update(t,dt,state){
    const {hour=10.5,quality=2,weather=0,crowdDensity=1}=state,focus=state.crowdFocus??state.pos
    const heavy=weather===4||weather===5,rain=heavy||weather===2||weather===7
    const silent=state.quiet||state.inside||!focus||crowdDensity<=0
    dt=clamp(dt,0,.1)
    // A short visit used to repopulate the whole street with different outfits
    // on every exit. Suspend proxies as well as the render group while indoors.
    if(state.inside&&!state.quiet&&crowdDensity>0&&outside){
      if(!away){
        away=[]
        for(const p of people)if(p.root.visible){
          if(p.down||p.flight)release(p,t)
          else{p.root.visible=false;away.push(p)}
        }
        group.visible=false
        for(const key of Object.keys(stats))stats[key]=0
      }
      return
    }
    if(away){
      const resume=!silent&&t>=outside.t&&t-outside.t<30&&dist2(focus,outside)<81&&
        quality===outside.quality&&weather===outside.weather&&Math.abs(hour-outside.hour)<.25&&crowdDensity===outside.density
      for(const p of away){
        if(resume&&dist2(focus,p.root.position)>1){p.root.visible=true;p.entering=true;p.previous.copy(p.root.position)}
        else release(p,t)
      }
      if(!resume){anchor.x=Infinity;nextSpawn=0}
      nextScan=0;away=null
    }
    if(silent){
      outside=null
      for(const p of people)if(p.root.visible)release(p,t)
      group.visible=false;anchor.x=Infinity;nextSpawn=0
      for(const key of Object.keys(stats))stats[key]=0
      return
    }
    const instant=dist2(anchor,focus)>90**2
    outside??={}
    outside.x=focus.x;outside.z=focus.z;outside.t=t;outside.hour=hour;outside.quality=quality;outside.weather=weather;outside.density=crowdDensity
    if(dist2(anchor,focus)>9**2){local=nearRoutes(focus);anchor.copy(focus)}
    group.visible=true
    remote(t,population[quality],hour,rain)
    const area=district(focus.x,focus.z)
    stats.target=demand(area,hour,quality,weather,crowdDensity)
    let live=0
    for(const p of people){
      if(!p.root.visible)continue
      p.range=Math.sqrt(dist2(focus,p.root.position))
      if(p.range>69){release(p,t);continue}
      if(p.student.id>=stats.simulated&&!p.leaving&&!p.down){p.leaving=true;p.until=t+.18}
      if(!p.leaving)live++
    }
    if(live>stats.target){
      const excess=people.filter(p=>p.root.visible&&!p.leaving&&!p.down)
      excess.sort((a,b)=>(b.range+(b.path.cover&&heavy?-55:0))-(a.range+(a.path.cover&&heavy?-55:0)))
      for(let i=0;i<live-stats.target&&i<excess.length;i++){
        const p=excess[i];p.leaving=true;p.until=t+.35+random()*1.8
        p.sign=p.u<p.path.length/2?-1:1
      }
    }
    scan(t,state)
    populate(stats.target-live,state,t,focus,instant,heavy)
    stats.visible=stats.nearby=stats.umbrellas=stats.sheltering=stats.groups=0
    for(const p of people){
      if(!p.root.visible)continue
      if(p.leaving&&t>=p.until)p.alpha=Math.max(0,p.alpha-dt*1.2)
      else p.alpha=Math.min(1,p.alpha+dt*1.3)
      if(!p.alpha&&p.leaving){release(p,t);continue}
      move(p,t,dt,state,rain,heavy,quality)
      if(p.entering){p.previous.copy(p.root.position);p.entering=false}
      p.range=Math.sqrt(dist2(focus,p.root.position))
      stats.visible++
      if(p.range<=60)stats.nearby++
      if(p.umbrella)stats.umbrellas++
      if(p.sheltering)stats.sheltering++
      if(p.leader&&p.leader.squad===p.squad)stats.groups++
    }
    render(people,quality,!!state.crowdFocus||instant)
  }
  return {people,group,stats,update}
}
