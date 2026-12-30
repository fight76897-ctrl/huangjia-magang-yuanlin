import {Group,Vector3,MathUtils,Ray} from 'three'
import {Capsule} from 'three/addons/math/Capsule.js'
import {ground,canStep} from '../../world/map/layout.js'
import {profiles,routine} from '../../narrative/characters/named-profiles.js'
import {gaitPhase} from '../animation/avatar-gait.js'
import {actorTiming} from '../animation/clip-player.js'
import {modelFor,updateHost} from './named-actors.js'
import {social} from '../../gameplay/social/named-social.js'
import {vehicleThreat,dash,alertness} from './evade.js'
import {enableImpact,advanceImpact,clearImpact,clearSceneImpacts} from '../../physics/impact/resident-impact.js'

const {sin,cos,hypot,atan2,min,max}=Math
const {clamp,damp}=MathUtils
const wrap=a=>atan2(sin(a),cos(a))
const free=state=>!state.quiet&&state.crowdDensity!==0
const walking=state=>state.mode==='walk'&&!state.boat&&!state.swim&&!state.lookout&&!state.deck&&!state.inside?.stairTo&&!state.activity
// Off duty there is no stop at all.
const matches=(stop,h)=>!stop?false:h?stop.site===h.site.id&&stop.room===h.room&&!h.stairTo:stop.site==null

function resident(profile,i){
  const root=new Group(),{appearance,height}=profile
  root.name='FixedNPC_'+profile.id;root.userData.namedId=profile.id;root.visible=false
  const scale=height/1.76
  root.scale.set(scale*appearance.build,scale,scale*appearance.build)
  return {profile,root,id:profile.id,home:new Vector3(),phase:i*1.721,seed:i*.819,cadence:actorTiming(profile.id,i).cadence,
    speed:0,dir:1,pause:0,stop:null,activity:'',range:Infinity,appearance,run:{x:0,z:0},alarm:0}
}

// One persistent object per identity, even while a room is being disposed.
export function namedCampus({scene,world,state,hero,camera,lens,clear,onLesson,invitations,earn,spend}){
  const people=profiles.map(resident),indoor=new Group(),probe=new Capsule(new Vector3(),new Vector3(),.32)
  const target=new Vector3(),candidate=new Vector3(),viewRay=new Ray()
  const {pos}=state
  let activeRoom,clock,weather,companion,portrait,time=0
  for(const p of people)enableImpact(p,world,()=>p.placed&&free(state)&&!lens.active&&
    p.root.parent===(state.inside?indoor:scene)&&p.indoorRoom===state.inside)
  const floor=(x,z)=>state.inside?state.inside.heightAt?.(x,z)??0:ground(x,z)
  const geometry=()=>state.inside?.world||world
  function valid(x,z,from){
    const h=state.inside
    if(h){if(Math.abs(x)>h.width-.45||Math.abs(z)>h.depth-.45)return false}
    else if(!canStep(from.x,from.z,x,z))return false
    const y=floor(x,z)
    probe.start.set(x,y+.355,z);probe.end.set(x,y+1.42,z)
    return !geometry().capsuleIntersect(probe)
  }
  function lineClear(from,to){
    viewRay.origin.copy(from);viewRay.origin.y+=1.42
    viewRay.direction.subVectors(to,from)
    const distance=viewRay.direction.length()
    if(distance<.05)return true
    viewRay.direction.divideScalar(distance)
    const hit=geometry().rayIntersect(viewRay)
    return !hit||hit.distance>=distance-.1
  }
  function spot(p,anchor){
    // Try distinct measured offsets on the same floor before expanding the search.
    for(let i=0;i<65;i++){
      const r=i===0?0:1.74*Math.ceil(i/16),a=i*Math.PI/8
      const x=anchor.x+r*cos(a),z=anchor.z+r*sin(a)
      if(people.some(q=>p!==q&&q.stop===p.stop&&q.placed&&hypot(q.home.x-x,q.home.z-z)<1.52))continue
      const h=state.inside
      if(h?.hasGuide&&hypot(x-h.guidePos[0],z-h.guidePos[1])<1.32)continue
      if(valid(x,z,anchor))return candidate.set(x,floor(x,z),z)
    }
  }
  function schedule(){
    const h=state.inside
    if(h!==activeRoom){
      clearSceneImpacts(activeRoom?.scene??scene)
      indoor.removeFromParent();indoor.clear()
      if(h){h.namedGroup=indoor;h.scene.add(indoor)}
      activeRoom=h
    }
    clock=Math.floor(state.hour*60);weather=state.raining
    for(const p of people){
      if(p.indoorRoom!==h){clearImpact(p);p.indoorRoom=h}
      if(p.flight)continue
      if(companion?.person===p||portrait?.person===p)continue
      // Somebody who is out racing you cannot stand at their post as well.
      const now=p.away?null:routine(p.profile,state.hour,weather)
      const stop=now&&matches(now.stop,h)?now.stop:null
      if(p.stop===stop&&(!stop||p.placed&&p.root.parent===(h?indoor:scene))&&p.activity===now?.activity)continue
      const localMove=!h&&p.placed&&p.root.parent===scene&&p.root.visible&&stop&&
        hypot(stop.x-p.root.position.x,stop.z-p.root.position.z)<65
      p.placed=false;p.stop=stop;p.activity=now?.activity;p.root.visible=false;p.returning=false;p.steppedAside=false
      p.chair=stop?.seat&&h?.seats.find(s=>s.id===stop.seat);p.seated=false
      if(!stop){p.root.removeFromParent();continue}
      const destination=h?indoor:scene
      destination.add(p.root)
      p.speed=0;p.pause=time+1;p.dir=1
      const point=spot(p,stop)
      if(!point)continue
      p.home.copy(point);p.placed=true
      if(localMove)p.returning=true
      else{p.root.position.copy(point);p.root.rotation.y=stop.yaw}
      p.previous.copy(p.root.position)
    }
  }

  const ui=social({state,camera,lens,hero,clear,stopFollowing,follow,photo,onLesson,invitations,earn,spend,getCompanion:()=>companion?.person})
  function stopFollowing(){
    if(!companion)return
    companion.person.returning=true;companion=null;clock=null;ui.companion(null)
  }
  function follow(person){
    stopFollowing()
    if(person.seated){person.root.position.copy(person.home);person.seated=false}
    const yaw=hero.root.rotation.y,a=person.root.position
    const side=(a.x-pos.x)*cos(yaw)-(a.z-pos.z)*sin(yaw)>0?1:-1
    companion={person,room:state.inside,left:90,previous:pos.clone(),trail:[],side}
    person.returning=false;person.steppedAside=false;person.pause=0
    ui.companion(person)
  }
  function photo(person){
    const {root}=person,angle=hero.root.rotation.y
    const previous=root.position.clone(),rotation=root.rotation.y
    const side=(previous.x-pos.x)*cos(angle)-(previous.z-pos.z)*sin(angle)>0?1:-1
    let ok=false
    for(const offset of [0,.38,-.38,.75,-.75]){
      for(const s of [side,-side]){
        const x=pos.x+s*.84*cos(angle)+offset*sin(angle),z=pos.z-s*.84*sin(angle)+offset*cos(angle)
        if(!valid(x,z,pos)||Math.abs(floor(x,z)-pos.y)>.25)continue
        if(people.some(q=>q!==person&&q.root.visible&&hypot(q.root.position.x-x,q.root.position.z-z)<.63))continue
        candidate.set(x,floor(x,z),z);ok=true;break
      }
      if(ok)break
    }
    if(!ok||!lens.open('photo'))return false
    portrait={person,previous,rotation,room:state.inside,seated:person.seated}
    person.seated=false
    root.position.copy(candidate);root.rotation.y=angle;person.speed=0
    person.greet=person.talking=false
    document.querySelector('#ph-group')?.click()
    // The regular group preset centres the player. Compose the pair together
    // and leave the camera's collision-tested indoor distance intact.
    target.lerpVectors(pos,root.position,.5);target.y+=1.03
    const distance=Math.max(2.78,1.93/camera.aspect)
    candidate.set(target.x-distance*sin(angle),target.y+.34,target.z-distance*cos(angle))
    viewRay.origin.copy(target);viewRay.direction.subVectors(candidate,target).normalize()
    const hit=geometry().rayIntersect(viewRay)
    if(!hit||hit.distance>distance+.18)camera.position.copy(candidate)
    camera.lookAt(target)
    ui.watchShot(person)
    return true
  }
  function finishPhoto(){
    const {person,previous,rotation,seated}=portrait
    ui.stopWatching();person.root.position.copy(previous);person.root.rotation.y=rotation
    person.previous.copy(previous)
    person.seated=seated
    portrait=null;clock=null
  }
  function steer(p,x,z,speed,dt,threshold=.13){
    const {root}=p,a=root.position,dx=x-a.x,dz=z-a.z,d=hypot(dx,dz)
    if(d<=threshold){p.speed=0;return true}
    const desired=atan2(-dx,-dz),turn=wrap(desired-root.rotation.y)
    const step=min(d,max(.02,damp(p.speed,speed,6,dt))*dt)*max(0,cos(turn*.65))
    let facing=desired
    p.speed=0
    if(step>1e-5)for(const offset of [0,.61,-.61,1.17,-1.17]){
      const yaw=desired+offset,u=a.x-step*sin(yaw),v=a.z-step*cos(yaw)
      if(!valid(u,v,a))continue
      const gap=hypot(u-pos.x,v-pos.z)
      if(gap<.78&&gap<hypot(a.x-pos.x,a.z-pos.z))continue
      if(people.some(q=>q!==p&&q.root.visible&&hypot(u-q.root.position.x,v-q.root.position.z)<1.01))continue
      a.set(u,floor(u,v),v);facing=yaw;p.speed=step/dt
      p.phase+=gaitPhase(step/root.scale.y,p.speed)*p.cadence;break
    }
    root.rotation.y+=clamp(wrap(facing-root.rotation.y),-dt*5,dt*5)
    return false
  }
  function join(p,dt){
    const c=companion,a=p.root.position,angle=hero.root.rotation.y
    if(c.previous.distanceToSquared(pos)>.16){
      c.trail.push(c.previous.clone());c.previous.copy(pos)
      if(c.trail.length>42)c.trail.shift()
    }
    const gap=hypot(pos.x-a.x,pos.z-a.z)
    if(gap>14){stopFollowing();return}
    target.copy(c.previous)
    for(const s of [c.side,-c.side,0]){
      const back=s?.54:1.22
      const x=pos.x+cos(angle)*s+sin(angle)*back,z=pos.z-sin(angle)*s+cos(angle)*back
      if(!valid(x,z,pos))continue
      target.set(x,floor(x,z),z)
      if(s)c.side=s
      break
    }
    if(!lineClear(a,target)){
      for(let i=c.trail.length-1;i>=0;i--){
        if(lineClear(a,c.trail[i])){target.copy(c.trail[i]);break}
      }
    }
    const pace=clamp((state.speed||0)+.7*(gap-1),p.profile.speed,4.15)
    if(steer(p,target.x,target.z,pace,dt,.24))p.root.rotation.y+=wrap(angle-p.root.rotation.y)*(1-Math.exp(-dt*5))
  }
  // Drop whatever they were doing and clear the road. They walk back later.
  function escape(p,dt){
    const {root,run}=p,a=root.position,threat=vehicleThreat(a,state.hull,alertness(p.seed*13+3)),speed=dash(run,threat,dt)
    p.alarm=threat.side?min(1,p.alarm+dt*7):max(0,p.alarm-dt*1.1)
    if(speed<.3)return false
    const x=a.x+run.x*dt,z=a.z+run.z*dt
    if(!valid(x,z,a)){run.x*=.4;run.z*=.4;return false}
    p.speed=speed;p.phase+=gaitPhase(speed*dt/root.scale.y,speed)*p.cadence
    a.set(x,floor(x,z),z);p.returning=true;p.pause=time+1.4;p.greet=p.talking=false
    root.rotation.y+=clamp(wrap(atan2(-run.x,-run.z)-root.rotation.y),-dt*12,dt*12)
    return true
  }
  function move(p,dt){
    const {root,stop,home,profile}=p,a=root.position
    if(!state.inside&&(state.hull?.active||p.alarm)&&p!==portrait?.person&&escape(p,dt))return
    if(p===portrait?.person){root.rotation.y=atan2(a.x-camera.position.x,a.z-camera.position.z);return}
    if(p===companion?.person){if(!lens.active)join(p,dt);return}
    const near=pos.distanceToSquared(a)<6.25&&!lens.active&&walking(state)
    if(p.chair&&!p.returning){
      const chair=p.chair
      if(state.seat?.id!==chair.id){
        p.seated=true;p.speed=0;a.set(chair.x,chair.y??0,chair.z);root.rotation.y=-(chair.yaw??0)
        return
      }
      if(p.seated){a.copy(home);p.seated=false}
    }
    const reactions=state.npcReactions
    if(reactions&&!lens.active&&!p.chair&&!p.returning&&p.range<14){
      const away=reactions.retreat(p,dt)
      if(away||reactions.watch(p)){
        p.speed=0
        if(away?.step&&valid(away.x,away.z,a)&&Math.abs(floor(away.x,away.z)-a.y)<.26&&
          !people.some(q=>q!==p&&q.root.visible&&hypot(away.x-q.root.position.x,away.z-q.root.position.z)<1.01)){
          a.set(away.x,floor(away.x,away.z),away.z);p.speed=away.step/dt;p.steppedAside=true
          p.phase+=gaitPhase(away.step/root.scale.y,p.speed)*p.cadence
        }
        root.rotation.y+=wrap(atan2(a.x-pos.x,a.z-pos.z)-root.rotation.y)*(1-Math.exp(-dt*6))
        return
      }
    }
    if(p.steppedAside){p.steppedAside=false;p.returning=true}
    if(near&&!p.returning){
      root.rotation.y+=wrap(atan2(a.x-pos.x,a.z-pos.z)-root.rotation.y)*(1-Math.exp(-dt*6))
      p.speed=0;p.pause=time+.62;return
    }
    if(p.returning){
      if(steer(p,home.x,home.z,profile.speed,dt))p.returning=false
    }else if(stop.end&&time>=p.pause){
      const end=p.dir>0?stop.end:null
      const pace=(p.activity==='jog'?2*profile.speed:profile.speed)*(weather?.82:1)
      if(steer(p,end?end[0]+home.x-stop.x:home.x,end?end[1]+home.z-stop.z:home.z,pace,dt)){
        p.dir*=-1;p.pause=time+(p.activity==='jog'?.22:1.65+Math.abs(sin(p.seed+time))*3)
      }
    }else{
      p.speed=0
      if(!stop.end)root.rotation.y+=wrap(stop.yaw-root.rotation.y)*(1-Math.exp(-dt*3))
    }
  }
  function update(t,dt,host){
    time=t
    if(portrait&&(!lens.active||state.inside!==portrait.room))finishPhoto()
    if(companion&&(!free(state)||!walking(state)||state.inside!==companion.room||
      companion.previous.distanceToSquared(pos)>100||!lens.active&&(companion.left-=dt)<=0))stopFollowing()
    if(activeRoom!==state.inside||clock!==Math.floor(state.hour*60)||weather!==state.raining)schedule()
    if(state.inside&&host?.root.visible)updateHost(host,state,t)
    const focus=state.crowdFocus??pos
    dt=clamp(dt,0,.1)
    for(const p of people){
      if(!p.placed)continue
      const {root}=p
      p.previous.copy(root.position)
      const reacting=advanceImpact(p,dt)
      if(reacting&&!p.flight)clock=null
      p.range=root.position.distanceTo(focus)
      root.visible=free(state)&&(p.range<(root.visible?72:68)||p===portrait?.person)
      if(!root.visible)continue
      if(!reacting)move(p,dt)
      p.floor=floor
      p.model??=modelFor(p)
      p.model?.update(t,p===portrait?.person?'portrait':p===companion?.person?'together':p.activity,
        !state.inside&&weather&&p!==portrait?.person)
    }
  }
  function atPost(p){
    if(!people.includes(p)||!p.placed||!p.root.visible||p.down||p.returning||p===companion?.person||p===portrait?.person)return false
    if(!walking(state)||!free(state)||state.air||lens.active||p.indoorRoom!==state.inside||!matches(p.stop,state.inside))return false
    const at=p.root.position
    return routine(p.profile,state.hour,state.raining)?.stop===p.stop&&Math.abs(at.y-pos.y)<=.7&&at.distanceToSquared(pos)<=7.56&&lineClear(at,pos)
  }
  function offer(add){
    if(!free(state)||!walking(state)||lens.active||state.air)return
    for(const p of people){
      const at=p.root.position
      if(p.down||!p.root.visible||!matches(p.stop,state.inside)||Math.abs(at.y-pos.y)>.7||at.distanceToSquared(pos)>7.56)continue
      // A reader is addressed from the aisle. The chair itself still offers study.
      if(lineClear(at,pos))add(p.seated?p.home:at,2.75,`和${p.profile.name}交谈`,()=>ui.open(p))
    }
  }
  return {people,offer,update,atPost,talk:p=>ui.open(p),get companion(){return companion?.person??null}}
}
