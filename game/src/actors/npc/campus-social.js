import * as T from 'three'
import {Capsule} from 'three/addons/math/Capsule.js'
import {ground,pavilion,roads,walkable,wet as inWater} from '../../world/map/layout.js'
import {impact,contactImpact} from '../../physics/collision/life.js'
import {enableImpact,advanceImpact,clearImpact} from '../../physics/impact/resident-impact.js'
import {npcStudent,expression} from '../animation/npc-motion.js'
import {gaitPhase} from '../animation/avatar-gait.js'
import {joint} from '../avatar/avatar-mesh.js'
import {campusRiders} from './social-riders.js'
import {roadsideFarmer} from './social-farmer.js'
import {accessories} from '../wardrobe/avatar-gear.js'
import {standTall} from '../wardrobe/stature.js'
import {seatFit} from '../rig/seat-fit.js'
import {beat,reach} from '../animation/social-poses.js'
import {pavilionShift,studyFriends} from './study-friends.js'
import {courtFriends} from './court-friends.js'
import {benchCouple,castOf,cuddle,embrace,joinHands,lipGap,lipPlaces,picker,seatRemarks,stoop,stranger,tiptoe} from './campus-couples.js'

const {cos,sin,atan2,hypot,PI}=Math,{smoothstep,lerp,clamp}=T.MathUtils
const distance=(p,q)=>hypot(p.x-q.x,p.z-q.z)

const partnerPool=new Map()
function partner(parent,id,female){
  const slot=`${female?'F':'M'}:${id%2}`,bucket=partnerPool.get(slot)
  let rig=bucket?.pop()
  if(!rig){
    const skin=npcStudent(),root=skin.root
    const at=n=>root.getObjectByName(n),side=id%2?'L':'R'
    const bones=[]
    root.traverse(b=>{if(b.isBone)bones.push([b,new T.Quaternion()])})
    rig={skin,root,bones,seatedHip:new T.Vector3(),pelvis:at('Pelvis'),
      arm:at(side+'Arm'),fore:at(side+'Forearm'),palm:at(side+'Palm'),
      head:at('Skull'),face:at(female?'FaceF':'FaceM'),female,chest:at('Chest'),spine:at('Spine'),
      who:null,p:null,slot}
    rig.pose=function(t,range,speed,step,sit=0,look=0,chat=false){
      const {p,skin,root,bones,seatedHip,pelvis}=rig
      p.chat=chat;p.range=range;p.speed=speed;p.seat=sit===1;p.look=look
      p.down=rig.down;p.flight=rig.flight;p.fell=rig.fell
      p.posePhase+=gaitPhase(step/root.scale.y,speed)
      rig.palm.userData.clasp=0
      skin.update(p,t,rig.who.tint,range>13?1:0,root,ground)
      if(sit===1){
        for(const [b,q] of bones)q.copy(b.quaternion)
        seatedHip.copy(pelvis.position)
      }else if(sit>0){
        for(const [b,q] of bones)b.quaternion.slerp(q,sit)
        pelvis.position.lerp(seatedHip,sit)
      }
      if(sit)seatFit(root,root.scale.y,sit)
    }
  }
  const who=stranger(id,female,id>=804)
  rig.who=who
  rig.p={id,style:id,carry:-1,posePhase:0,look:0,speed:0,range:0,appearance:who.appearance}
  rig.root.name=`Partner_${id}`;rig.root.visible=true
  standTall(rig.root,id,female,who.appearance.height)
  if(rig.root.parent!==parent)parent.add(rig.root)
  return rig
}
function releasePartner(rig){
  if(!rig)return
  if(rig.previous)clearImpact(rig)
  rig.root.visible=false
  let bucket=partnerPool.get(rig.slot)
  if(!bucket){bucket=[];partnerPool.set(rig.slot,bucket)}
  if(!bucket.includes(rig))bucket.push(rig)
}

// A different couple every time the place comes into view, reusing pooled rigs.
function pair(group,people,id){
  const cast=castOf()
  for(let i=0;i<2;i++){
    const old=people[i]
    if(old&&old.female===cast[i]){
      const who=stranger(id+i,cast[i],id+i>=804)
      old.who=who;old.p.id=old.p.style=id+i;old.p.appearance=who.appearance;old.p.posePhase=0;old.root.visible=true
      standTall(old.root,id+i,cast[i],who.appearance.height)
      continue
    }
    releasePartner(old)
    people[i]=partner(group,id+i,cast[i])
  }
}

const a=new T.Vector3()

// Keep the two route clocks together while the struck rig moves independently.
// The ordinary NPC pose pass applies the flight, including the recorded get-up.
function coupleContacts(couple,world){
  const {people,group,update,bump:stepAside,onSit}=couple
  let paused=0,state={},rejoin=1,now=0
  const yaw=[0,0]
  function targetable(p,t=now){
    return group.visible&&group.parent?.visible&&p.root.visible&&p.root.parent===group&&p.student===p.p&&
      !p.down&&!p.flight&&!p.recoil&&t>=p.protectedUntil&&(!!stepAside||couple.phase==='leaving'||couple.phase==='seated')
  }
  function prepare(p){
    p.student=p.p;p.phase=0;p.grip=1;p.recoil=null
    enableImpact(p,world)
    const knockDown=p.knockDown
    p.knockDown=(t,side,hit)=>{
      if(!targetable(p,t)||!hit)return false
      if(p.seated){
        if(!hit.punch)return false
        p.recoil={side,age:0};p.protectedUntil=t+.8
      }else if(!knockDown(t,side,{...hit,range:p.p.range}))return false
      if(!couple.recovering){
        for(const [i,member] of people.entries()){
          yaw[i]=member.root.rotation.y;member.palm.userData.clasp=0;member.speed=0
        }
        if(couple.umbrella)couple.umbrella.visible=false
        couple.recovering=true;rejoin=0
      }
      return true
    }
  }
  couple.targets=out=>{for(const p of people)if(targetable(p))out.push(p)}
  function release(){
    for(const p of people){
      if(p.previous)clearImpact(p)
      p.p.flight=null;p.p.down=false;p.recoil=null
    }
    couple.recovering=false;rejoin=1
  }
  function recover(t,dt,eye){
    let waiting=false
    for(const [i,p] of people.entries()){
      const {position,rotation}=p.root
      p.previous.copy(position)
      advanceImpact(p,dt)
      if(!p.flight){
        const angle=yaw[i]-rotation.y,turn=atan2(sin(angle),cos(angle))
        rotation.y+=clamp(turn,-dt*7,dt*7)
        if(Math.abs(turn)>.04)waiting=true
      }else waiting=true
      const other=people[1-i].root.position
      const glance=atan2(position.x-other.x,position.z-other.z)-rotation.y
      const look=p.flight?0:clamp(atan2(sin(glance),cos(glance)),-.8,.8)
      p.pose(t,distance(position,eye),p.speed,p.down?0:distance(p.previous,position),p.seated?1:0,look)
      // Keep the hips anchored to the seat and the legs clear of the bench.
      if(p.recoil){
        const u=clamp((p.recoil.age+=dt)/.62,0,1),weight=smoothstep(u,0,.18)*(1-smoothstep(u,.23,1))
        p.chest.rotateX(.25*weight);p.chest.rotateZ(.16*weight*p.recoil.side)
        p.head.rotateY(.26*weight*p.recoil.side);expression(p.face,'Startle',weight)
        p.root.userData.correctClothing?.()
        if(u===1)p.recoil=null
        else waiting=true
      }
    }
    couple.recovering=waiting
  }
  couple.bump=(t,from,to,dt,mode,running=false,hull=null)=>{
    if(!group.visible||!people.length||!(dt>0)||!stepAside&&couple.phase!=='leaving')return
    const travel=distance(from,to)
    if(travel>Math.max(2,dt*24))return
    const vehicle=mode!=='walk'&&hull?.active
    if(vehicle||mode==='walk'&&running){
      const hits=[]
      for(const p of people){
        if(p.flight||p.seated||!p.previous)continue
        const hit=contactImpact(p,from,to,dt,mode,state.onStudentHit,vehicle?hull:null,running)
        if(hit?.other&&hit.impactSpeed>=3.5)hits.push({p,hit})
      }
      hits.sort((a,b)=>a.hit.timeOfImpact-b.hit.timeOfImpact)
      for(const {p,hit} of hits){
        if(!p.knockDown(t,-hit.side,hit))continue
        if(!vehicle){state.npcReactions?.hit(p,hit);break}
        state.onContact?.(hit,p)
      }
    }
    if(!couple.recovering&&!vehicle)return stepAside?.(t-paused,from,to,dt,mode)
  }
  if(onSit)couple.onSit=(seat,t)=>onSit(seat,t-paused)
  couple.update=(t,dt,eye,player,current)=>{
    state=current;now=t
    if(couple.recovering){
      if(people.every(p=>distance(eye,p.root.position)>56)||state.racing&&group.name.startsWith('RoamingCouple')){
        release();group.visible=false
      }else{
        paused+=dt;recover(t,dt,eye);return
      }
    }
    const visible=group.visible
    for(const p of people)p.previous?.copy(p.root.position)
    rejoin=Math.min(1,rejoin+dt*3)
    for(const p of people)p.grip=smoothstep(rejoin,0,1)
    update(t-paused,dt,eye,player,state)
    if(!group.visible)return
    for(const p of people){
      if(!visible||p.student!==p.p)prepare(p)
      p.seated=!!p.p.seat
      p.seatedPunch=p.seated&&couple.phase==='seated'
    }
  }
  couple.clearImpact=release
}

// Straight stretches of road, long enough for a stroll there and back.
const strolls=roads.flatMap(r=>r.points.slice(1).map((q,i)=>[r.points[i],q])).filter(([p,q])=>{const l=hypot(q[0]-p[0],q[1]-p[1]);return l>30&&l<260})
function walkingCouple(parent,world,roam=0){
  const group=joint(parent,roam?'RoamingCouple'+roam:'LakesideCouple'),people=[]
  let p0,p1,length,dx,dz
  const cap=new Capsule(new T.Vector3(),new T.Vector3(),.31)
  const r=1.16
  let run,half
  function lay([a,b]){
    p0=a;p1=b;length=hypot(p1[0]-p0[0],p1[1]-p0[1]);dx=(p1[0]-p0[0])/length;dz=(p1[1]-p0[1])/length;run=length-12;half=run+PI*r
  }
  lay(roads.find(r=>r.id===1580045773).points)
  // Pick another road near the player that is open on both sides.
  let search=roam*3,laid=!roam
  function relocate(player){
    const options=strolls.filter(([p,q])=>{const l=hypot(q[0]-p[0],q[1]-p[1]),u=clamp(((player.x-p[0])*(q[0]-p[0])+(player.z-p[1])*(q[1]-p[1]))/l/l,0,1),d=hypot(p[0]+(q[0]-p[0])*u-player.x,p[1]+(q[1]-p[1])*u-player.z);return d<55})
    for(let tries=0;tries<4&&options.length;tries++){
      const road=options.splice(Math.floor(Math.random()*options.length),1)[0];lay(road);laid=true
      for(let d=6;d<=length-6&&laid;d+=1)for(const v of [-1.55,-.8,.8,1.55]){
        const x=p0[0]+dx*d-dz*v,z=p0[1]+dz*d+dx*v,y=ground(x,z);cap.start.set(x,y+.36,z);cap.end.set(x,y+1.4,z)
        if(!walkable(x,z)||inWater(x,z)||world?.capsuleIntersect(cap)){laid=false;break}
      }
      if(!laid)continue
      // Start out of sight of the player, not in the middle of the view.
      let best=0,far=-1
      for(let k=0;k<12;k++){const s=2*half*k/12,u=Math.min(s%half,run),d=(s<half?6+u:length-6-u),e=Math.abs(hypot(p0[0]+dx*d-player.x,p0[1]+dz*d-player.z)-40);if(far<0||e<far){far=e;best=s}}
      arc=best;return
    }
    laid=false
  }
  const {umbrella,shade}=accessories(group,false,3)
  shade.removeFromParent();umbrella.scale.set(1.14,1,1.06)
  const delta=new T.Vector3(),shift=[new T.Vector3(),new T.Vector3()]
  let gone=0,blocked=0,pass=null
  let arc=run*.46,velocity=0,cover=0,phase='walk',kiss=0
  const remarks=['“路这么宽，偏要从我俩中间过。眼光真准。”','“谢谢啊，刚好想体验一下异地恋。”','“同学，拆散一对能加几个学分啊？”']
  let bumped=-Infinity,split=0,speaker=0,line=0,clearance=0
  const retreat=[0,0],glance=[0,0]
  function route(s){
    s%=2*half
    const side=s<half?1:-1,u=s%half,angle=Math.max(0,u-run)/r
    const d=(side>0?6:length-6)+side*(Math.min(u,run)+r*sin(angle)),v=side*r*cos(angle)
    return {arc:s,curve:angle>0,offset:0,spread:0,back:0,x:p0[0]+dx*d-dz*v,z:p0[1]+dz*d+dx*v,
      yaw:atan2(-side*(dx*cos(angle)+dz*sin(angle)),-side*(dz*cos(angle)-dx*sin(angle)))}
  }
  // Choose one continuous lane for both walkers, checking the inside and
  // outside of the hairpin separately. Keep that choice until both are past.
  function laneAt(plan,s){
    const start=smoothstep(s,0,1.2),finish=1-smoothstep(s,3.8,5.4)
    const q=route(plan.start+Math.max(0,s-1.2))
    q.offset=lerp(plan.from.offset,plan.offset,start)*finish
    q.spread=lerp(plan.from.spread,plan.spread,start)*finish
    q.back=lerp(plan.from.back,plan.back,smoothstep(s,0,.5))*(1-smoothstep(s,.6,1.3))
    q.x+=cos(q.yaw)*q.offset+sin(q.yaw)*q.back;q.z+=-sin(q.yaw)*q.offset+cos(q.yaw)*q.back
    return q
  }
  function safe(q,player,previous){
    if(q.curve&&q.offset-q.spread<-.66)return false
    for(const sign of [-1,1]){
      const span=sign*(.33+q.spread),x=q.x+span*cos(q.yaw),z=q.z-span*sin(q.yaw),y=ground(x,z)
      const gap=hypot(x-player.x,z-player.z)
      if(gap<.69){
        // If a player steps into us, permit only movement out of the overlap.
        const old=sign*(.33+previous.spread)
        if(gap<=hypot(previous.x+old*cos(previous.yaw)-player.x,previous.z-old*sin(previous.yaw)-player.z))return false
      }
      if(!walkable(x,z)||inWater(x,z))return false
      cap.start.set(x,y+.35,z);cap.end.set(x,y+1.42,z)
      if(world?.capsuleIntersect(cap))return false
    }
    return true
  }
  function passingLane(q,player){
    const across=(player.x-q.x)*cos(q.yaw)-(player.z-q.z)*sin(q.yaw),away=across>.01?-1:1
    const along=-(player.x-q.x)*sin(q.yaw)-(player.z-q.z)*cos(q.yaw)
    const back=along>=0?clamp(.95-along,0,.72):0
    for(const amount of [.48,.83,1.13,1.48,1.85,0])for(const dir of [away,-away]){
      const plan={start:q.arc,s:0,from:q,back,offset:amount?amount*dir:across,spread:amount?0:.54}
      let free=true,previous=q
      for(let j=1;j<=54;j++){
        const next=laneAt(plan,j*.1)
        if(!safe(next,player,previous)){free=false;break}
        previous=next
      }
      if(free)return plan
    }
    return null
  }
  function bump(t,from,to,dt,mode){
    if(!group.visible||phase!=='walk'||pass||!people.length||t-bumped<5||!(dt>0))return
    const travel=distance(from,to)
    if(travel<dt*.3||travel>Math.max(2,dt*24))return
    for(const [i,p] of people.entries()){
      const pos=p.root.position
      const hit=impact(from,to,pos,pos,dt,mode,false)
      if(!hit||hit.impactSpeed<.3)continue
      speaker=i;bumped=t;clearance=hit.radius+.64
      for(const [j,member] of people.entries()){
        const {position:v,rotation}=member.root,side=j?1:-1
        const angle=atan2(v.x-from.x,v.z-from.z)-rotation.y
        glance[j]=clamp(atan2(sin(angle),cos(angle)),-2.45,2.45)
        // Keep the sidestep on the verge even near the two curved turnarounds.
        retreat[j]=0
        for(let step=.12;step<=hit.radius+.25;step+=.12){
          const x=v.x+side*step*cos(rotation.y),z=v.z-side*step*sin(rotation.y),y=ground(x,z)
          cap.start.set(x,y+.35,z);cap.end.copy(cap.start);cap.end.y+=1.07
          if(!walkable(x,z)||inWater(x,z)||world?.capsuleIntersect(cap))break
          retreat[j]=step
        }
      }
      return remarks[line++%remarks.length]
    }
  }
  function update(t,dt,eye,player,state){
    // Nobody strolls down the middle of a race track.
    if(roam&&state.racing){group.visible=false;gone=99;pass=null;blocked=0;return}
    if(roam&&(!laid||gone>14)){
      group.visible=false;search-=dt;if(search>0)return
      search=3;relocate(player);gone=0;if(!laid)return
    }
    let q=route(arc)
    const range=distance(eye,q)
    const arriving=!group.visible||!people.length
    group.visible=range<48
    gone=group.visible?0:gone+dt
    if(!group.visible){arc=(arc+1.06*dt)%(2*half);kiss=cover=split=blocked=0;pass=null;bumped=-Infinity;return}
    if(arriving)pair(group,people,802,state.hour)
    const along=-(player.x-q.x)*sin(q.yaw)-(player.z-q.z)*cos(q.yaw)
    const lateral=(player.x-q.x)*cos(q.yaw)-(player.z-q.z)*sin(q.yaw)
    let wait=along>0&&along<1.65&&Math.abs(lateral)<1.04
    if(!wait&&distance(player,q)<2.7){
      for(const ahead of [.45,.9,1.35])if(distance(player,route(arc+ahead))<1.03){wait=true;break}
    }
    if(pass){
      const next=Math.min(5.4,pass.s+dt*1.16),candidate=laneAt(pass,next)
      q=laneAt(pass,pass.s)
      if(safe(candidate,player,q)){pass.s=next;q=candidate;blocked=0}
      else if((blocked+=dt)>.4){pass=passingLane(q,player)??pass;blocked=-.45}
      wait=false
    }
    const {x,z,yaw}=q
    const wet=state.raining??[2,4,5,7].includes(state.weather)
    // Both stop now and then for a hug, more often a kiss after four.
    const evening=state.hour>=16&&state.hour<22||Math.floor(t/38+roam*.4)%2===0
    const age=t-bumped
    const apart=age<2.25||split>0&&hypot(player.x-x,player.z-z)<clearance
    split=clamp(split+(apart?3.6:-1.48)*dt,0,1)
    const dodge=smoothstep(split,0,1),look=dodge*(1-smoothstep(age,1.55,2.28))
    cover=clamp(cover+(wet&&!split?1:-1)*dt*1.31,0,1)
    const together=smoothstep(cover,0,1)
    const time=(t+roam*13)%38,stop=evening&&!wet&&!split&&!wait&&!pass&&time>=9&&time<14
    kiss=clamp(kiss+(stop?1:-1)*dt*1.3,0,1)
    const turn=smoothstep(kiss,0,1),lean=turn*beat(time,10.25,13.7,1.24)
    phase=split||q.spread?'apart':cover>0?'umbrella':lean>.94?'kiss':turn?'turn':'walk'
    umbrella.visible=cover>.04
    const floor=ground(x,z),spacing=.33-.004*together-.105*turn
    umbrella.rotation.y=yaw
    umbrella.position.set(x+.18*cos(yaw)-.26*sin(yaw),floor+2.006+.016*sin(5*t)+.43*(1-together),z-.18*sin(yaw)-.26*cos(yaw))
    umbrella.scale.x=1.14*together;umbrella.scale.z=1.06*together
    const release=smoothstep(Math.max(turn,together,dodge,q.spread),0,.24)
    let obstacle=false
    for(const [i,p] of people.entries()){
      const s=i?1:-1,span=spacing+retreat[i]*dodge+q.spread,px=x+s*span*cos(yaw),pz=z-s*span*sin(yaw),y=ground(px,pz)
      cap.start.set(px-.42*sin(yaw),y+.35,pz-.42*cos(yaw));cap.end.copy(cap.start);cap.end.y+=1.07
      if(world?.capsuleIntersect(cap))obstacle=true
      const step=Math.min(.2,p.root.position.distanceTo(a.set(px+s*.066*together*sin(yaw),y,pz+s*.066*together*cos(yaw))))
      p.root.position.copy(a);p.root.rotation.y=yaw+s*turn*PI/2+glance[i]*look*.68
      const stride=(split||pass)&&dt>0?Math.min(1.8,step/dt):velocity
      p.pose(t,range,stride,step,0,s*.24*Math.max(0,cos(.8*t))*(1-turn)*(1-dodge),i===speaker&&age>.26&&age<1.9)
      if(look){
        p.head.rotateY(glance[i]*look*.32);p.head.rotateZ(s*.13*look)
        expression(p.face,'Brow',.8*look);expression(p.face,'Squint',.57*look)
      }
    }
    if(release<1)joinHands(people,yaw,.075*sin(people[0].p.posePhase)*Math.min(1,velocity),1-release)
    for(const [i,p] of people.entries()){
      const s=i?1:-1
      if(release>0)reach(p.root,-s,-s*.223,.88,-.135+.134*Math.sin(PI*turn),0,-1,-.15,release)
      if(together){
        p.head.rotateY(s*.19*together);p.chest.rotateZ(s*.055*together)
        const hold=smoothstep(together,.16,1)
        if(!i){
          const around=Math.sin(hold*PI)
          reach(p.root,1,.239+.399*hold,.88+.57*hold,.297*hold+.36*around,.85*hold,-1+.74*hold,-.33,release,4)
        }else reach(p.root,-1,.18-spacing-.077,1.18+.016*sin(5*t),-.26-.066*together,0,1,-.24,hold)
      }
      if(turn){
        p.spine.rotateX(-.19*lean);p.chest.rotateX(-.08*lean)
        const tilt=smoothstep(lean,0,.82)
        p.head.rotateX(.50*tilt);p.head.rotateZ(.5*tilt)
        expression(p.face,'Blink',lean);expression(p.face,'Smile',.32*turn)
      }
    }
    if(turn){
      // The shorter one stands on tiptoe, the taller one bends down for the rest.
      const rise=lipGap(people).y,low=people[rise>0?0:1],high=people[rise>0?1:0]
      tiptoe(low,Math.min(.05,Math.abs(rise)*.5)*lean)
      // Share the remaining height difference with the neck before bending the torso.
      high.head.rotateX(-Math.min(.93,Math.max(0,Math.abs(rise)-.04)*5.25)*lean)
      stoop(people,lean)
      const [a0,a1]=lipPlaces
      for(const [i,p] of people.entries()){
        // Close the remaining gap after breathing and neck tilt, without
        // stretching either skeleton.
        delta.subVectors(i?a0:a1,i?a1:a0);delta.y=0
        delta.multiplyScalar(.5*Math.max(0,delta.length()-.006)/(delta.length()||1)).clampLength(0,.10)
        shift[i].copy(delta)
      }
      for(const [i,p] of people.entries()){
        p.root.position.addScaledVector(shift[i],smoothstep(lean,.48,1))
      }
      embrace(people,smoothstep(turn,.22,1))
    }
    for(const p of people)p.root.userData.correctClothing?.()
    if(pass){
      if(pass.s>=5.4){arc=(pass.start+4.2)%(2*half);pass=null;blocked=0;velocity=1.06}
      return
    }
    // Somebody lingering between the partners can be passed while still apart.
    const between=lateral> .39-retreat[0]&&lateral<retreat[1]-.39
    const slip=split===1&&age>5&&between
    const bypass=split===1&&age>2.25&&(!between||obstacle)
    wait=obstacle||wait&&!slip||bypass
    blocked=wait&&(!split||bypass)&&!turn?blocked+dt:0
    if(blocked>.36){
      if(bypass){
        q.offset=(retreat[1]-retreat[0])*.5;q.spread=(retreat[0]+retreat[1])*.5
        q.x+=cos(yaw)*q.offset;q.z-=sin(yaw)*q.offset
      }
      pass=passingLane(q,player);blocked=pass?0:-.65
      if(pass)split=0
    }
    velocity=T.MathUtils.damp(velocity,wait||stop||split&&!slip||turn>.1?0:1.06,7,dt)
    if(!wait&&!pass)arc=(arc+velocity*dt)%(2*half)
  }
  return {group,people,umbrella,update,bump,get phase(){return this.recovering?'apart':phase}}
}

function silence(parent){
  const n=96,rgba=new Uint8Array(n*n*4)
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x=i-47.5,y=j-47.5
    if((x/47)**2+(y/26)**2>1&&!(y<0&&y>-35&&Math.abs(x+11)<.55*(y+35)))continue
    const dot=[-17,0,17].some(cx=>hypot(x-cx,y)<4)
    rgba.set(dot?[49,59,66,255]:[255,252,242,247],(j*n+i)*4)
  }
  const map=new T.DataTexture(rgba,n,n);map.magFilter=T.LinearFilter;map.needsUpdate=true
  const bubble=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthWrite:false}))
  bubble.name='Speechless';parent.add(bubble);bubble.visible=false
  return bubble
}

function pavilionCouple(parent,benches){
  const group=joint(parent,'MudanCouple'),people=[],bubble=silence(group)
  group.visible=false
  const bench=benches.filter(b=>hypot(b.x-pavilion[0],b.z-pavilion[1])<3.2&&b.length>=2.2)
    .sort((a,b)=>b.z-a.z)[0]
  if(!bench)return {group,people,update(){},onSit:s=>s}
  bench.socialReserved=true
  const c=cos(bench.yaw),s=sin(bench.yaw),floor=.076
  const local=(u,v)=>new T.Vector3(bench.x+c*u+s*v,floor,bench.z+s*u-c*v)
  // Pass through the centre of the open bay before turning towards the brick path.
  const exit=d=>new T.Vector3(pavilion[0]-c*d,floor,pavilion[1]-s*d)
  const path=new T.CatmullRomCurve3([local(-.28,.61),local(-.28,1.66),exit(.6),exit(3.1),exit(4.62),
    new T.Vector3(151.2,0,-370.2),new T.Vector3(145,0,-371.6),new T.Vector3(136.39,0,-369.69)])
  const length=path.getLength(),point=new T.Vector3(),tangent=new T.Vector3()
  const remark=picker(seatRemarks)
  let start=null,phase='seated',direction=1,hug=0,kiss=0
  function onSit(seat,t){
    if(!seat||!group.visible||phase==='leaving'||phase==='away'||distance(seat,bench)>2.85)return seat
    if(phase==='seated'){
      start=t;phase='glance'
      direction=distance(seat,bench)<1.16?1:Math.sign((seat.x-bench.x)*c+(seat.z-bench.z)*s)||1
    }
    if(distance(seat,bench)>1.16)return seat
    return {...seat,x:bench.x+.68*c,z:bench.z+.68*s,yaw:bench.yaw}
  }
  function update(t,dt,eye,player,state){
    const range=distance(eye,bench)
    if(phase==='away'&&t-start>45&&range>32&&distance(player,bench)>32){phase='seated';start=null}
    const elapsed=start==null?0:Math.max(0,t-start)
    const travel=Math.max(0,elapsed-2.42)*1.26
    if(start!==null)phase=travel>=length?'away':travel>0?'leaving':elapsed>=1.45?'rising':'glance'
    const arriving=!group.visible||!people.length
    group.visible=range<50&&phase!=='away'&&(phase!=='seated'||pavilionShift(state.hour??12)==='couple')
    if(!group.visible)return
    if(arriving&&phase==='seated')pair(group,people,804,state.hour)
    const stand=smoothstep(elapsed,1.45,2.42),look=smoothstep(elapsed,.12,.56)*(1-smoothstep(elapsed,1.65,2.38))
    const u=clamp(travel/length,0,1)
    path.getPointAt(u,point);path.getTangentAt(u,tangent)
    const heading=atan2(-tangent.x,-tangent.z)
    const yaw=-bench.yaw+atan2(sin(heading+bench.yaw),cos(heading+bench.yaw))*stand
    for(const [i,p] of people.entries()){
      const side=i?1:-1,offset=side*lerp(.30,.37,stand)
      const place=a.copy(point)
      if(travel===0){
        const v=lerp(.09,.61,stand)
        place.set(bench.x-.28*c+s*v,floor,bench.z-.28*s-c*v)
      }else place.y=clamp(place.y,0,floor)
      place.x+=offset*cos(yaw);place.z-=offset*sin(yaw)
      const step=Math.min(.18,p.root.position.distanceTo(place))
      p.root.position.copy(place);p.root.rotation.y=yaw
      p.pose(t,range,travel>0?1.26:0,step,1-stand,side*.28*(1-stand),phase==='seated'&&Math.floor(t/3)%2===i)
      if(phase!=='seated')hug=kiss=0
      p.head.rotateY(-direction*look*.81);p.head.rotateX(-look*.14+.16*sin(PI*stand))
      expression(p.face,'Brow',.13+look*.88);expression(p.face,'Down',look*.54)
    }
    const u2=t%31,on=phase==='seated'
    hug=clamp(hug+(on&&u2>6&&u2<17?1:-1)*dt*1.1,0,1);kiss=clamp(kiss+(on&&u2>17&&u2<22?1:-1)*dt*.85,0,1)
    cuddle(people,t,smoothstep(hug,0,1),smoothstep(kiss,0,1))
    for(const p of people)p.root.userData.correctClothing?.()
    bubble.visible=look>.05;bubble.scale.setScalar(.53*look)
    bubble.position.copy(people[1].root.position);bubble.position.y+=1.77+.34*stand
  }
  return {group,people,bench,bubble,remark,onSit,update,get phase(){return phase}}
}

export function campusSocial(scene,world,benches=[],{crowd,riders}={}){
  const group=joint(scene,'CampusSocial'),bikes=campusRiders(crowd,riders)
  const walking=walkingCouple(group,world),seated=pavilionCouple(group,benches),farmer=roadsideFarmer(group)
  const friends=studyFriends(group,benches),court=courtFriends(group)
  const api={remark:null,get coupleTargets(){
    const out=[]
    if(group.visible)for(const c of couples)c.targets(out)
    return out
  }},small=typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches
  const strollers=(small?[1]:[1,2]).map(i=>walkingCouple(group,world,i))
  const dates=(small?[0,1]:[0,1,2]).map(index=>benchCouple(group,benches,world,{index,make:partner,release:releasePartner,say:text=>api.remark?.(text)}))
  const couples=[walking,...strollers,seated,...dates]
  for(const couple of couples)coupleContacts(couple,world)
  const cast=[walking,seated,farmer,friends,...strollers,...dates]
  function update(t,dt,state){
    if(state.paused)return
    bikes()
    group.visible=!state.inside&&!state.quiet&&state.crowdDensity!==0
    if(!group.visible){for(const c of couples)if(c.recovering){c.clearImpact();c.group.visible=false}return}
    const eye=state.crowdFocus??state.pos
    court.update(t,dt,state)
    for(const actor of cast)actor.update(t,clamp(dt,0,.1),eye,state.pos,state)
  }
  function bump(...args){
    if(!group.visible)return
    let words
    for(const c of couples){const line=c.bump(...args);words??=line}
    return words
  }
  return Object.assign(api,{group,walking,seated,farmer,friends,court,strollers,dates,update,bump,onSit:(seat,t)=>group.visible?friends.onSit(dates.reduce((s,d)=>d.onSit(s,t),seated.onSit(seat,t))):seat})
}
