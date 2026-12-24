// People who do sports outdoors all day: a pick-up game and shooting practice on
// the basketball courts, joggers on the track, a kick-about, stretching and a
// skipping rope on the field. They share the light renderer of the crowds.
import * as T from 'three'
import {bounds,fields,ground,stadium,trackPoint} from '../../world/map/layout.js'
import {gaitPhase} from '../animation/avatar-gait.js'
import {part} from '../avatar/avatar-mesh.js'
import {armHold,limbsOf,restFingers} from '../rig/arm-hold.js'
import {modelHeight,stature} from '../wardrobe/stature.js'
import {collisionProxy} from './crowds.js'
import {crowdModel} from './crowds-model.js'
import {alertness,dash,vehicleThreat} from './evade.js'
import {halfCourt} from './pickup-game.js'

const {clamp,smoothstep,lerp}=T.MathUtils,{hypot,PI,sin,cos,atan2}=Math
const wrap=a=>atan2(sin(a),cos(a))
// Shirts by their place in the palette of the crowd: red, blue, white, green, yellow, navy.
const shirt={red:0,blue:4,white:8,green:7,yellow:3,navy:5,plum:6,mint:9}
// The crowd derives face, hair and clothes from one number.
function styleFor(color,female,variant){
  for(let m=variant*3;;m++){const style=8*(shirt[color]+12*(m>>2))+2*(m%4)+Number(female);if(style%12%2===Number(female))return style}
}
const court=id=>{
  const ring=fields.find(f=>f.id===id)?.ring;if(!ring)return null
  const b=bounds(ring),[p,r,s]=ring,a=hypot(p[0]-r[0],p[1]-r[1])>hypot(r[0]-s[0],r[1]-s[1])?[p,r]:[r,s]
  const yaw=wrap(atan2(a[1][0]-a[0][0],a[1][1]-a[0][1])),turn=Math.abs(yaw)>PI/2?yaw-Math.sign(yaw)*PI:yaw
  return {x:(b.left+b.right)/2,z:(b.top+b.bottom)/2,yaw:-turn,length:Math.max(a[0]?hypot(a[0][0]-a[1][0],a[0][1]-a[1][1]):28)}
}
const place={wrist:new T.Vector3(),fingers:new T.Vector3(),palm:new T.Vector3(),bend:new T.Vector3()},up=new T.Vector3(0,1,0),turnQ=new T.Quaternion()

function football(group){
  const ball=part(group,'athletes:football',({egg})=>{
    egg(0xf7f5ee,0,0,0,.11,.11,.11)
    const g=(1+Math.sqrt(5))/2
    for(const [a,b] of [[1,g],[1,-g],[-1,g],[-1,-g]])for(const [x,y,z] of [[0,a,b],[a,b,0],[b,0,a]]){const l=hypot(x,y,z);egg(0x232a33,x/l*.083,y/l*.083,z/l*.083,.036,.036,.036)}
  })
  ball.name='FieldFootball';ball.castShadow=true;return ball
}

export function athletes(scene,world){
  const group=new T.Group(),people=[],render=crowdModel(group);group.name='CampusAthletes';scene.add(group)
  let serial=0
  function person(color,female,variant=serial){
    const p=collisionProxy(world),id=5200+serial++,style=styleFor(color,female,variant)
    const height=stature(female,((id*.6180339)%1))/modelHeight/.95
    Object.assign(p,{id,style,height,width:height*((female?.94:.97)+(id%7)*.01),kind:'sport',student:{id},carry:-1,look:0,lean:0,alpha:1,range:99,phase:id,posePhase:id,poseTime:0,
      detail:1,distant:false,skinned:false,appearance:null,alert:alertness(id),air:0,away:null,squad:'sport'+id,radius:1.1,queue:false,
      go(x,z,yaw,speed,look=0,lift=0){
        const {position:o,rotation}=p.root,y=ground(x,z)
        p.phase+=gaitPhase(Math.min(.5,hypot(x-o.x,z-o.z)),speed)/p.height;p.posePhase=p.phase
        o.set(x,y+lift,z);rotation.y=yaw;p.speed=speed;p.look=look;p.air=smoothstep(lift,0,.09)
      }})
    p.root.name='CampusAthlete_'+id;people.push(p);return p
  }

  // ------------------------------------------------------------- the track
  const L=stadium.halfStraight
  function lap(d,r){
    const bend=PI*r,total=4*L+2*bend;d=((d%total)+total)%total
    let u,v,a
    if(d<2*L){u=r;v=-L+d;a=0}
    else if(d<2*L+bend){const w=(d-2*L)/r;u=r*cos(w);v=L+r*sin(w);a=w}
    else if(d<4*L+bend){u=-r;v=L-(d-2*L-bend);a=PI}
    else{const w=(d-4*L-bend)/r;u=-r*cos(w);v=-L-r*sin(w);a=PI+w}
    const [x,z]=trackPoint(u,v),c=cos(stadium.yaw),s=sin(stadium.yaw)
    // Travel along +v on the first straight, then round to the left.
    const du=-sin(a),dv=cos(a);return {x,z,yaw:atan2(-(du*c-dv*s),-(dv*c+du*s))}
  }
  function joggers(){
    const cast=[['mint',true],['navy',false],['red',false],['yellow',true],['blue',false],['white',true],['green',false],['plum',true],['white',false],['red',true]]
    const members=cast.map(([c,f],i)=>{
      const p=person(c,f),walks=i===4||i===7
      return {p,ox:0,oz:0,d:i*41+(i%3)*9,r:37.6+1.22*[0,1,0,2,5,1,3,5,2,0][i],pace:walks?1.35:[2.7,3.1,3.9,2.5,0,2.9,3.4,0,3.0,2.6][i],slip:0}
    })
    // Two of them run side by side and talk.
    members[3].d=members[0].d-.2;members[3].pace=members[0].pace;members[3].r=members[0].r+1.0
    return {x:stadium.x,z:stadium.z,radius:96,members:members.map(m=>m.p),
      update(t,dt,state){
        for(const [i,m] of members.entries()){
          const {p}=m;if(!p.root.visible||p.down)continue
          const pace=m.pace*(1+.04*sin(t*.21+i));m.d+=pace*dt
          // Pass whoever is in the lane.
          const at=lap(m.d+2.2,m.r),near=hypot(state.pos.x-at.x,state.pos.z-at.z)<1.6||members.some(o=>o!==m&&o.p.root.visible&&Math.abs(o.r+o.slip-m.r-m.slip)<.7&&hypot(o.p.root.position.x-at.x,o.p.root.position.z-at.z)<1.7&&o.pace<m.pace)
          m.slip+=clamp((near?1.25:0)-m.slip,-dt*.7,dt*1.4)
          if(p.away)continue
          // Back to the lane at a jog after stepping aside.
          const q=lap(m.d,m.r+m.slip),off=hypot(m.ox,m.oz),back=off>0?Math.max(0,1-2.2*dt/off):0;m.ox*=back;m.oz*=back
          p.go(q.x+m.ox,q.z+m.oz,q.yaw,pace,i===0?-.3:i===3?.3:.12*sin(t*.4+i*2));p.chat=i===0&&t%9<5||i===3&&t%9>=5
        }
      },
      rejoin(p){const m=members.find(m=>m.p===p),q=lap(m.d,m.r+m.slip);m.ox=p.root.position.x-q.x;m.oz=p.root.position.z-q.z}}
  }
  // ------------------------------------------------------------- the infield
  const infield=(u,v)=>trackPoint(u,v)
  function kickabout(){
    const cu=-9,cv=-14,posts=[[-6.5,-5],[6,-6.2],[7,5],[-5.5,6.4]].map(([u,v])=>infield(cu+u,cv+v)),ball=football(group)
    const members=[['red',false],['navy',false],['white',true],['yellow',false]].map(([c,f],i)=>({p:person(c,f),x:posts[i][0],z:posts[i][1],vx:0,vz:0,kick:9,yaw:0,look:0}))
    const [cx,cz]=infield(cu,cv),b={x:members[0].x+.4,z:members[0].z,vx:0,vz:0,hop:0,spin:0}
    let at=0,to=0,wait=1.4,skill=0
    function turnTo(m,x,z,dt){const want=atan2(-(x-m.x),-(z-m.z));m.yaw+=wrap(want-m.yaw)*Math.min(1,dt*8)}
    for(const m of members)m.p.gesture=root=>{
      // Swing the leg through the ball.
      const u=m.kick;if(u<.5){
        const back=smoothstep(u,0,.10)*(1-smoothstep(u,.10,.20)),through=smoothstep(u,.12,.22)*(1-smoothstep(u,.28,.5))
        root.getObjectByName('RThigh').rotateX(-.45*back+.75*through);root.getObjectByName('RShin').rotateX(-.9*back+.25*through)
        for(const s of [1,-1]){hold(root,s*.52,1.12,-.02-.16*s*through);place.fingers.set(s*.8,-.5,-.1);place.palm.set(0,-1,0);place.bend.set(s*.4,-.4,.8);spin(root);armHold(root,s,place,.75*Math.max(back,through))}
      }
      if(m.p.detail===0)root.userData.correctClothing?.()
    }
    return {x:cx,z:cz,radius:62,members:members.map(m=>m.p),prop:ball,
      update(t,dt){
        for(const m of members)m.kick+=dt
        const m=members[at]
        if(to===at){
          // Trap it, look up, play it on.
          wait-=dt;const fx=-sin(m.yaw),fz=-cos(m.yaw)
          b.x+=(m.x+fx*.36-b.x)*Math.min(1,dt*9);b.z+=(m.z+fz*.36-b.z)*Math.min(1,dt*9);b.vx=b.vz=0
          if(wait<.42&&skill!==1){skill=1;let next;do next=Math.floor(Math.random()*4);while(next===at);m.next=next}
          if(skill===1)turnTo(m,members[m.next].x,members[m.next].z,dt*1.4)
          if(wait<.13&&m.kick>1)m.kick=0
          if(wait<0){
            const n=members[m.next],lead=[n.x+(Math.random()-.5)*2.4,n.z+(Math.random()-.5)*2.4],d=hypot(lead[0]-b.x,lead[1]-b.z),v=5.4+d*.32
            b.vx=(lead[0]-b.x)/d*v;b.vz=(lead[1]-b.z)/d*v;b.hop=Math.random()<.35?2.2:0;to=m.next;skill=0
          }
        }else{
          const drag=Math.exp(-.42*dt);b.vx*=drag;b.vz*=drag;b.x+=b.vx*dt;b.z+=b.vz*dt
          const n=members[to],d=hypot(n.x-b.x,n.z-b.z)
          if(d<.62||hypot(b.vx,b.vz)<.8&&d<1.4){at=to;wait=.9+Math.random()*1.1}
        }
        const v=hypot(b.vx,b.vz);b.y=b.hop>0?Math.max(0,b.lift=(b.lift??0)+b.hop*dt):0;if(b.hop){b.hop-=9.81*dt;if(b.y<=0&&b.hop<0){b.hop*=-.45;b.lift=0;if(b.hop<.5)b.hop=0}}
        ball.position.set(b.x,ground(b.x,b.z)+.11+(b.y||0),b.z);if(v>.05)ball.rotateOnWorldAxis(axis.set(b.vz/v,0,-b.vx/v),v*dt/.11)
        for(const [i,m] of members.entries()){
          if(!m.p.root.visible||m.p.down||m.p.away)continue
          const time=.35,gx=i===to&&to!==at?b.x+b.vx*time:posts[i][0]+1.3*sin(t*.3+i*2.1),gz=i===to&&to!==at?b.z+b.vz*time:posts[i][1]+1.3*cos(t*.27+i*1.7)
          const dx=gx-m.x,dz=gz-m.z,d=hypot(dx,dz),speed=i===at&&to===at?0:Math.min(i===to?4.2:1.5,d*1.9),k=1-Math.exp(-6*dt)
          m.vx+=((d>.1?dx/d*speed:0)-m.vx)*k;m.vz+=((d>.1?dz/d*speed:0)-m.vz)*k;m.x+=m.vx*dt;m.z+=m.vz*dt
          const pace=hypot(m.vx,m.vz)
          if(!(i===at&&to===at&&skill===1))turnTo(m,pace>1.4?m.x+m.vx:i===at&&to===at?cx:b.x,pace>1.4?m.z+m.vz:i===at&&to===at?cz:b.z,dt)
          m.p.go(m.x,m.z,m.yaw,pace)
        }
      },kicker:()=>members.find(m=>m.kick<.12)?.p,
      rejoin(p){const m=members.find(m=>m.p===p);m.x=p.root.position.x;m.z=p.root.position.z;m.vx=m.vz=0}}
  }
  const axis=new T.Vector3()
  // Points and directions given beside, above and behind a person, to the world.
  function hold(root,x,y,z){place.wrist.set(x,y*root.scale.y,z).applyQuaternion(turnQ.setFromAxisAngle(up,root.rotation.y)).add(root.position)}
  function spin(root){turnQ.setFromAxisAngle(up,root.rotation.y);for(const k of ['fingers','palm','bend'])place[k].normalize().applyQuaternion(turnQ)}
  function warmUp(){
    const spots=[[12,18,.4],[13.8,19.6,-2.2],[15.6,16.8,1.2],[-14,24,2]],members=[['blue',false],['mint',true],['plum',true],['green',false]].map(([c,f],i)=>person(c,f))
    // Rope of the one who skips: an arc between the hands that turns around.
    const n=26,rope=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(Array.from({length:n},(_,i)=>{const a=PI*i/(n-1);return new T.Vector3(-.44*cos(a),-1.02*sin(a)**.8,0)})),44,.007,6),new T.MeshStandardMaterial({color:0xe0574a,roughness:.6}))
    rope.name='SkippingRope';rope.castShadow=true;group.add(rope)
    let time=0
    const beat=2.15
    const moves=[
      // Side bend with one arm over the head, changing sides.
      (root,u)=>{const s=u<.5?1:-1,w=sin(PI*(u%.5)*2)**.7,chest=root.getObjectByName('Chest'),spine=root.getObjectByName('Spine')
        spine.rotateZ(s*.30*w);chest.rotateZ(s*.22*w);root.updateMatrixWorld(true)
        const h=root.getObjectByName('Skull').getWorldPosition(axis);place.wrist.copy(h);place.wrist.y+=.20;place.wrist.add(tmp.set(-s*.10,0,0).applyQuaternion(turnQ.setFromAxisAngle(up,root.rotation.y)))
        place.fingers.set(-s,.10,0);place.palm.set(0,-1,0);place.bend.set(s,.55,.1);spin(root);armHold(root,s,place,w);restFingers(root,s,.08,w)
        hold(root,-s*.20,1.02,-.02);place.fingers.set(s*.55,-.45,-.7);place.palm.set(s,0,0);place.bend.set(-s,0,.35);spin(root);armHold(root,-s,place,w)},
      // Arm across the chest, held at the elbow by the other.
      (root,u)=>{const s=u<.5?1:-1,w=smoothstep(u%.5,0,.08)*(1-smoothstep(u%.5,.42,.5));root.updateMatrixWorld(true)
        hold(root,-s*.30,1.30,-.30);place.fingers.set(-s,-.02,.12);place.palm.set(0,0,1);place.bend.set(s*.2,-.5,-1);spin(root);armHold(root,s,place,w);restFingers(root,s,.1,w)
        hold(root,-s*.02,1.22,-.36);place.fingers.set(s*.25,1,.05);place.palm.set(0,0,1);place.bend.set(-s,-.7,-.2);spin(root);armHold(root,-s,place,w);restFingers(root,-s,.45,w)},
      // Hands on the hips, the trunk goes round.
      (root,u)=>{const a=u*4*PI;root.getObjectByName('Spine').rotateX(.12*sin(a)-.05);root.getObjectByName('Spine').rotateZ(.14*cos(a));root.updateMatrixWorld(true)
        for(const s of [1,-1]){hold(root,s*.215,1.0,.02);place.fingers.set(-s*.55,-.35,-.75);place.palm.set(-s,0,0);place.bend.set(s,0,.4);spin(root);armHold(root,s,place);restFingers(root,s,.25)}}
    ]
    const tmp=new T.Vector3()
    members.forEach((p,i)=>{
      p.gesture=root=>{
        if(i===2){
          for(const s of [1,-1]){hold(root,s*.40,.98+.02*sin(2*PI*beat*time),-.10);place.fingers.set(s*.75,-.30,-.6);place.palm.set(0,-.3,-1);place.bend.set(s*.2,-.4,1);spin(root);armHold(root,s,place);limbsOf(root)[s>0?1:0][2].userData.handle=1}
        }else moves[(i===3?2:i)](root,((time+i*2.3)%8)/8)
        if(p.detail===0)root.userData.correctClothing?.()
      }
    })
    const [cx,cz]=infield(13.5,18.5)
    return {x:cx,z:cz,radius:58,members,prop:rope,
      update(t,dt){
        time+=dt
        members.forEach((p,i)=>{
          if(p.down||p.away)return
          const [u,v,a]=spots[i],[x,z]=infield(u,v),hop=i===2?Math.max(0,sin(2*PI*beat*time))*.075:0
          p.go(x,z,a,0,i===0?-.3:0,hop)
          if(i===2)p.air=0
          if(i===2){
            const spinA=-(2*PI*beat*time)+PI*.5,k=p.height
            rope.visible=p.root.visible&&p.range<44;rope.position.set(x,ground(x,z)+(.98*k*.95)+hop*.4,z);rope.rotation.set(0,a,0,'YXZ');rope.rotateX(spinA);rope.scale.setScalar(k*.98)
            rope.position.x-=sin(a)*.12;rope.position.z-=cos(a)*.12
          }
        })
      }}
  }
  // ------------------------------------------------------------- the courts
  function game(id,cast,practice){
    const at=court(id);if(!at)return null
    const members=cast.map(([c,f])=>person(c,f)),play=halfCourt(at,members,{floor:ground,group,practice})
    return {x:at.x,z:at.z,radius:practice?64:78,court:true,members,prop:play.ball,play,update:(t,dt,state)=>play.update(dt,state.inside?null:state.pos),rejoin:play.rejoin,drop:play.drop}
  }
  const scenes=[
    {build:()=>game(1580045777,[['red',false],['navy',false],['red',false],['navy',false],['red',true],['navy',false]]),at:[478.3,-237.9],reach:92,weight:6},
    {build:joggers,at:[stadium.x,stadium.z],reach:118,weight:10},
    {build:()=>game(1580045779,[['yellow',false],['white',true],['green',false]],true),at:[441.9,-237.8],reach:74,weight:3},
    {build:kickabout,at:infield(-9,-14),reach:86,weight:4},
    {build:warmUp,at:infield(13.5,18.5),reach:74,weight:4},
    {build:()=>game(1580045782,[['blue',false],['white',false],['blue',true],['white',false]]),at:[459.9,-268.2],reach:70,weight:4},
    {build:()=>game('east-basketball',[['green',false],['white',false],['yellow',true]],true),at:[-320,-549],reach:74,weight:3}
  ]
  for(const s of scenes)if(s.live=s.build())hide(s.live)
  // Fewer people around noon and late at night. Early birds run.
  function share(hour){
    if(hour<5.5||hour>=23)return 0
    if(hour<8)return .7;if(hour<11.5)return .85;if(hour<14)return .6;if(hour<16)return .85
    return hour<21.5?1:.55
  }
  function hide(s){for(const p of s.members)p.root.visible=false;if(s.prop)s.prop.visible=false}
  function update(t,dt,state){
    const focus=state.crowdFocus??state.pos,{quality=2,weather=0,crowdDensity=1,hour=16}=state
    const wet=state.raining??[2,4,5,7].includes(weather),busy=share(hour)*Math.min(1,crowdDensity)
    if(state.quiet||state.inside||wet||!busy||!focus){
      if(group.visible)for(const s of scenes)if(s.live)hide(s.live)
      group.visible=false;return
    }
    group.visible=true;dt=clamp(dt,0,.1)
    let room=[8,14,22,30][quality]
    // Whoever is nearest matters most.
    for(const s of scenes)s.range=hypot(focus.x-s.at[0],focus.z-s.at[1])
    for(const s of [...scenes].sort((a,b)=>a.range-b.range)){
      const reach=s.reach*[.55,.75,1,1.15][quality],taken=state.activity&&s.range<30
      const on=!taken&&s.range<reach+(s.live?.on?4:0)&&room>0
      const live=s.live;if(!live)continue
      live.on=on
      if(!on){hide(live);continue}
      // A game needs all its players. Joggers come and go.
      const whole=!!live.play||live.prop,count=whole?live.members.length:Math.min(room,Math.max(1,Math.round(live.members.length*busy)))
      if(whole&&(count>room+2||busy<.5&&live.play&&s.weight>3)){live.on=false;hide(live);continue}
      room-=count
      live.members.forEach((p,i)=>{p.previous.copy(p.root.position);p.root.visible=i<count});if(live.prop)live.prop.visible=true
      if(dt>0)live.update(t,dt,state)
      for(const p of live.members){
        if(!p.root.visible)continue
        p.poseTime=t;p.near=quality>1?14:8
        const o=p.root.position
        if(p.down){
          p.speed=0;p.gesturing=false;const elapsed=t-p.fell
          p.lean=p.side*1.48*smoothstep(elapsed,0,.37)*(1-smoothstep(elapsed,1.4,2.35));if(p.flight&&!p.flight.fallen)p.lean*=.13
          if(!p.hurt){p.hurt=true;live.drop?.(p)}
          if(p.flight?p.flight.update(dt):elapsed>=2.72){p.down=false;p.flight=null;p.hurt=false;p.lean=0;live.rejoin?.(p)}
        }else if(state.hull?.active||p.away){
          // Out of the way of a car on the grass, then back into the game.
          const threat=vehicleThreat(o,state.hull,p.alert),speed=dash(p.run,threat,dt)
          p.alarm=threat.side?Math.min(1,p.alarm+dt*7):Math.max(0,p.alarm-dt*1.2)
          if(speed>.3){
            if(!p.away)p.away={x:p.previous.x,z:p.previous.z},o.copy(p.previous)
            p.go(o.x+p.run.x*dt,o.z+p.run.z*dt,p.root.rotation.y+wrap(atan2(-p.run.x,-p.run.z)-p.root.rotation.y)*Math.min(1,dt*13),speed)
          }else if(p.away&&p.alarm<=0){p.away=null;live.rejoin?.(p)}
          else if(p.away)p.speed=0
        }else p.alarm=0
        p.range=hypot(focus.x-o.x,focus.z-o.z)
        if(p.previous.distanceToSquared(o)>4)p.previous.copy(o)
      }
    }
    render(people,quality,!!state.crowdFocus)
  }
  return {group,people,update,captureView:group.captureView,get scenes(){return scenes.map(s=>s.live).filter(Boolean)}}
}
