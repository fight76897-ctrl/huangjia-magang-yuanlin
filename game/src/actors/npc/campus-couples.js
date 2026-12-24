// Who the couples on campus are, what they do on a bench, and what they say when
// somebody sits down next to them. Everyone here is a student of nineteen or more.
import * as T from 'three'
import {Capsule} from 'three/addons/math/Capsule.js'
import {canStep,ground} from '../../world/map/layout.js'
import {expression} from '../animation/npc-motion.js'
import {armHold,restFingers} from '../rig/arm-hold.js'
import {stature} from '../wardrobe/stature.js'

const {atan2,cos,sin,hypot,PI}=Math,{smoothstep,lerp,clamp}=T.MathUtils
const distance=(p,q)=>hypot(p.x-q.x,p.z-q.z)

// Eight in ten are a man and a woman, 15% two women, 5% two men.
export function castOf(roll=Math.random()){
  return roll<.80?[false,true]:roll<.95?[true,true]:[false,false]
}
const tops=[0x528077,0xe5a68d,0x607998,0xdca450,0xb6a2ce,0x8f4f4a,0xf0e6d2,0x3f5c7a,0xd98aa0,0x7d8f5a]
const skins=[0xf8d8c6,0xf1cbb0,0xecc2a4,0xdfae88]
// Neighbouring ids never share a top. Whoever spends the scene seated wears trousers.
// Heights keep to the middle of the range, so that a couple can kiss without a stool.
export function stranger(id,female,sits=false){
  const pick=n=>Math.floor(Math.random()*n)
  return {tint:tops[2*pick(tops.length/2)+id%2],appearance:{female,hair:pick(8),layer:female?[1,0,7,2,3][pick(5)]:[0,3,2,6,4][pick(5)],
    lower:female&&!sits&&Math.random()<.45?3:pick(2),bag:null,skin:skins[pick(skins.length)],face:pick(23),age:19+pick(6),build:.95+Math.random()*.09,height:stature(female,.1+.8*Math.random()),accessories:Math.random()<.3?['glasses']:Math.random()<.5?['watch']:[]}}
}

export const seatRemarks=[
  '“同学，这椅子三个人坐，确实……挺热闹的。”','“亲爱的，我们走吧，别打扰人家享受一个人的时光。”','“你看，现在的电灯泡还自带声控。”',
  '“图书馆没位置了吗？哦，您是专门来占我们座的。”','“我心率刚上一百二，他一坐下，直接窦性了。”','“多巴胺瞬间清零。同学，你是受体拮抗剂吧？”',
  '“走吧，去操场。这里空气突然有点酸，pH 都低于 7.35 了。”','“急诊没收你吗？怎么闯到这儿来了。”','“没事没事，你坐，我们正好去看电影。两张票的那种。”',
  '“这位同学的边界感，建议挂个神经内科。”','“你是来会诊的吗？我们没申请啊。”','“单身久了，看见椅子都觉得是双人的吧。”','“行，床位让给你，我们办出院。”'
]
export const stareRemarks=['“看什么看，解剖课没看够？”','“同学，要不要给你搬张凳子？”','“他在写病程记录吗？盯这么久。”','“拍照五块，围观免费，羡慕不收钱。”','“别看了，这题你目前超纲。”']
export const picker=list=>{let bag=[];return()=>{if(!bag.length)bag=list.map((v,i)=>[Math.random(),v]).sort((a,b)=>a[0]-b[0]).map(v=>v[1]);return bag.pop()}}

const turnY=new T.Quaternion(),frame=new T.Quaternion(),back=new T.Quaternion(),up=new T.Vector3(0,1,0)
// Swing a seated leg sideways about the vertical through the hip.
function swing(root,name,angle){
  const b=root.getObjectByName(name);if(!b)return
  b.parent.getWorldQuaternion(frame);back.copy(frame).invert()
  b.quaternion.premultiply(frame).premultiply(turnY.setFromAxisAngle(up,angle)).premultiply(back)
}
export const lipPlaces=[new T.Vector3(),new T.Vector3()]
const lips=lipPlaces,gap=new T.Vector3()
export function lipGap(people){
  for(const [i,p] of people.entries()){p.root.updateMatrixWorld(true);p.head.localToWorld(lips[i].set(0,.015,p.female?-.095:-.09))}
  return gap.subVectors(lips[1],lips[0])
}
// Bring two mouths to one height: whoever is taller bends down from the hips and
// the neck, the other one looks up. Returns the height that is left over.
export function stoop(people,weight){
  if(weight<=0)return 0
  for(let k=0;k<4;k++){
    const rise=lipGap(people).y
    if(Math.abs(rise)<.004)break
    const tall=people[rise>0?1:0],short=people[rise>0?0:1],angle=Math.min(.24,Math.abs(rise)*1.9)*weight
    tall.spine.rotateX(-angle*.62);tall.chest.rotateX(-angle*.38);tall.head.rotateX(angle*.72)
    if(!k)short.head.rotateX(Math.min(.20,Math.abs(rise)*1.3)*weight)
  }
  return lipGap(people).y
}
// Up on the balls of the feet by `h` metres. The toes stay flat.
export function tiptoe(p,h){
  if(h<=0)return
  // The ball of the foot sits 6.2 cm below and 10.8 cm ahead of the ankle.
  const down=h/p.root.scale.y
  let angle=0
  for(let i=0;i<4;i++)angle=Math.asin(Math.min(.8,(down+.062*(1-Math.cos(angle)))/.108))
  p.root.position.y+=h
  for(const k of 'LR'){
    p.root.getObjectByName(k+'Ankle').rotateX(-angle);p.root.getObjectByName(k+'Toe').rotateX(angle)
  }
}
// Two people side by side on one seat. `hug` and `kiss` run from 0 to 1.
export function cuddle(people,t,hug,kiss){
  const blend=people[0].grip??1
  hug*=blend;kiss*=blend
  const near=Math.max(hug,kiss)
  if(near<=0)return
  const [l,r]=people
  for(const [i,p] of people.entries()){
    // The partner is on the right of the first and on the left of the second.
    const s=i?-1:1
    const turn=kiss*.62+hug*(i?.16:.10)
    // Knees and shoes keep to their own side of the seat.
    p.root.updateMatrixWorld(true)
    swing(p.root,(i?'L':'R')+'Thigh',s*.20*near);swing(p.root,(i?'R':'L')+'Thigh',s*.07*near)
    p.spine.rotateY(-s*turn*.45);p.chest.rotateY(-s*turn*.55)
    p.head.rotateY(-s*(kiss*.62+hug*.12))
    p.spine.rotateZ(-s*(.20*kiss+(i?.17:.03)*hug))
    if(i){p.head.rotateZ(-s*.34*hug);p.head.rotateX(-.10*hug)}else p.head.rotateZ(-s*-.10*hug)
    p.head.rotateZ(-s*(i?.26:-.20)*kiss)
    expression(p.face,'Smile',.55*near*(1-.5*kiss));expression(p.face,'Blink',Math.max(kiss,i?hug*(.5+.5*smoothstep(sin(t*.35),-.2,.2)):0))
  }
  // Lips meet by leaning; the hips stay where the legs have room.
  if(kiss>.01){
    stoop(people,smoothstep(kiss,.2,1))
    lipGap(people);const d=gap.length(),close=Math.max(0,d-.006)*smoothstep(kiss,.45,1)*.5
    gap.multiplyScalar(close/(d||1));gap.y*=.35
    if(gap.length()>.05)gap.setLength(.05)
    l.root.position.add(gap);r.root.position.sub(gap)
  }
  embraceSeated(people,near,kiss)
}

const ahead=new T.Vector3(),right=new T.Vector3(),clasp=new T.Vector3(),mark=new T.Vector3(),toHead=new T.Quaternion()
const spot=()=>({wrist:new T.Vector3(),fingers:new T.Vector3(),palm:new T.Vector3(),bend:new T.Vector3()}),one=spot(),two=spot()
function face(yaw){ahead.set(-sin(yaw),0,-cos(yaw));right.set(cos(yaw),0,-sin(yaw))}
// A direction from its parts: forward, to the right, up.
const dir=(out,f,r,u)=>out.set(0,u,0).addScaledVector(ahead,f).addScaledVector(right,r).normalize()
const place=(out,f,r,u)=>{out.y+=u;return out.addScaledVector(ahead,f).addScaledVector(right,r)}
function mix(a,b,u){for(const k in a)a[k].lerp(b[k],u);return a}
const bone=(p,name,out)=>{const b=p.root.getObjectByName(name);b.updateWorldMatrix(true,false);return b.getWorldPosition(out)}

// Side by side on a seat. The first has an arm around the shoulders of the
// second, who holds on behind the back. Their other hands lie on each other, and
// for a kiss one goes to the waist and one to the cheek.
function embraceSeated(people,weight,kiss){
  const [l,r]=people,kl=l.root.scale.y,kr=r.root.scale.y
  face(l.root.rotation.y);for(const p of people)p.root.updateMatrixWorld(true)
  // The hand comes over the back of the far shoulder and cups it.
  bone(r,'RArm',one.wrist);place(one.wrist,-.070*kr,.020*kr,.050*kr)
  dir(one.fingers,.66,.56,-.50);dir(one.palm,.30,-.62,-.62);dir(one.bend,-1,-.2,.22)
  armHold(l.root,1,one,weight);restFingers(l.root,1,.34,weight)
  bone(l,'Chest',one.wrist);place(one.wrist,-.135*kl,.085*kl,-.02);dir(one.fingers,-.05,-1,.12);dir(one.palm,1,0,0);dir(one.bend,-.9,.35,-.8)
  armHold(r.root,-1,one,weight);restFingers(r.root,-1,.3,weight)
  // On the nearer thigh of the second.
  bone(r,'LThigh',mark);bone(r,'LShin',one.wrist);mark.lerp(one.wrist,.62);mark.y+=.080*kr
  one.wrist.copy(mark);place(one.wrist,-.055,-.062,.022);dir(one.fingers,.62,.72,-.16);dir(one.palm,-.1,-.05,-1);dir(one.bend,-.15,-.8,-.6)
  bone(r,'Spine',two.wrist);place(two.wrist,.075,-.150*kr,.055);dir(two.fingers,-.95,.22,.12);dir(two.palm,0,1,0);dir(two.bend,.25,-.75,-.65)
  armHold(l.root,-1,mix(one,two,kiss),weight,.08);restFingers(l.root,-1,.34,weight)
  one.wrist.copy(mark);place(one.wrist,-.018,.062,.054);dir(one.fingers,.42,-.88,-.20);dir(one.palm,0,-.1,-1);dir(one.bend,-.1,.8,-.6)
  l.head.updateWorldMatrix(true,false);l.head.getWorldQuaternion(toHead)
  two.palm.set(1,0,0).applyQuaternion(toHead);two.fingers.set(.05,.9,.42).applyQuaternion(toHead).normalize()
  l.head.localToWorld(two.wrist.set(-.082,.022,-.030)).addScaledVector(two.fingers,-.092*kr).addScaledVector(two.palm,-.018)
  dir(two.bend,.3,.35,-1)
  armHold(r.root,1,mix(one,two,kiss),weight);restFingers(r.root,1,.30-.16*kiss,weight)
}
// Face to face: each has one arm over the shoulder blade and one round the waist
// of the other, on opposite sides, so the four arms never cross.
export function embrace(people,weight){
  for(const p of people)p.root.updateMatrixWorld(true)
  for(const [i,p] of people.entries()){
    const o=people[1-i],k=o.root.scale.y
    bone(o,'Chest',one.wrist);bone(p,'Chest',mark);ahead.subVectors(one.wrist,mark).setY(0).normalize();right.set(-ahead.z,0,ahead.x)
    place(one.wrist,.128*k,.115*k,.035*k);dir(one.fingers,.10,-1,.20);dir(one.palm,-1,-.05,0);dir(one.bend,.1,1,-.75)
    armHold(p.root,1,one,weight);restFingers(p.root,1,.22,weight)
    bone(o,'Spine',one.wrist);place(one.wrist,.118*k,-.105*k,.065*k);dir(one.fingers,.08,1,.06);dir(one.palm,-1,.05,0);dir(one.bend,-.1,-1,-.6)
    armHold(p.root,-1,one,weight);restFingers(p.root,-1,.22,weight)
  }
}

const hands=[0,1].map(()=>new T.Vector3())
// Two people walking side by side, first on the left, hold hands with their
// fingers laced. The arms hang: the taller one keeps an almost straight elbow and
// decides how low the hands are, and both swing together from the shoulders.
export function joinHands(people,yaw,swing,weight=1){
  weight*=people[0].grip??1
  face(yaw);clasp.setScalar(0)
  for(const [i,p] of people.entries()){p.root.updateMatrixWorld(true);p.arm.getWorldPosition(hands[i]);clasp.addScaledVector(hands[i],.5)}
  clasp.addScaledVector(ahead,.045+swing);clasp.y=-Infinity
  const size=people.map(p=>p.root.scale.y)
  for(const [i,p] of people.entries()){
    const reach=.982*(p.fore.position.length()+p.palm.position.length())*size[i],flat=hypot(clasp.x-hands[i].x,clasp.z-hands[i].z)
    clasp.y=Math.max(clasp.y,hands[i].y-Math.sqrt(Math.max(.01,reach*reach-flat*flat)))
  }
  for(const [i,p] of people.entries()){
    const s=i?1:-1,{palm}=p
    // Palm against palm: the hand on the left in front, half a finger apart. A
    // longer hand starts higher, so that the knuckles are level.
    one.wrist.copy(clasp).addScaledVector(ahead,-s*.017).addScaledVector(right,s*.0044);one.wrist.y+=.1*(size[i]-(size[0]+size[1])/2)
    // The fingers of both hang the same way, a little along the forearm.
    one.fingers.subVectors(one.wrist,hands[i]).normalize().multiplyScalar(.3);one.fingers.y-=1;one.fingers.addScaledVector(ahead,.10)
    one.palm.copy(ahead).multiplyScalar(s);dir(one.bend,-1,-s*.22,0)
    armHold(p.root,-s,one,weight,.6)
    for(const digit of palm.children)if(digit.isBone)digit.quaternion.slerp(still,weight)
    palm.userData.clasp=weight
    p.root.updateMatrixWorld(true)
  }
}
const still=new T.Quaternion()

// A couple on a bench somewhere near the player. They turn up at random, stay a
// while, and leave with a remark when their bench gets a third person.
export function benchCouple(parent,benches,world,{make,release,index=0,say}){
  const group=new T.Group();group.name='BenchCouple'+index;group.visible=false;parent.add(group)
  const people=[],cap=new Capsule(new T.Vector3(),new T.Vector3(),.3),at=new T.Vector3(),last=new T.Vector3()
  const remark=picker(seatRemarks),nosy=picker(stareRemarks)
  let bench=null,floor=0,phase='gone',since=0,wait=3+index*2.5,mode='chat',next=0,hug=0,kiss=0,stay=0,turned=0,path=[],travel=0,yaw=0,stare=0,told=false
  const free=(x,z)=>{const y=ground(x,z);cap.start.set(x,y+.36,z);cap.end.set(x,y+1.4,z);return !world?.capsuleIntersect(cap)}
  function clear(from,angle,limit){
    let x=from.x,z=from.z,d=0
    for(;d<limit;d+=.5){const u=x+sin(angle)*.5,v=z-cos(angle)*.5;if(!canStep(x,z,u,v)||!free(u,v))break;x=u;z=v}
    return d
  }
  function away(from,shun){
    let best=null
    for(let i=0;i<16;i++){
      const a=i*PI/8,d=clear(from,a,26),x=from.x+sin(a)*d-shun.x,z=from.z-cos(a)*d-shun.z,score=d+.35*hypot(x,z)
      if(!best||score>best.score)best={score,a,d}
    }
    return best.d>1?{x:from.x+sin(best.a)*(best.d-.4),z:from.z-cos(best.a)*(best.d-.4)}:null
  }
  function vacate(){if(bench)bench.socialReserved=false;bench=null;group.visible=false;phase='gone';wait=9+Math.random()*16;hug=kiss=0}
  function settle(focus,state){
    const open=benches.filter(b=>{if(b.socialReserved||b.length<1.35)return false;const d=distance(b,focus);return d>13&&d<85})
    if(!open.length)return
    bench=open[Math.floor(Math.random()*open.length)];bench.socialReserved=true
    floor=ground(bench.x,bench.z)
    if(Math.abs(bench.y-floor)>1.1){vacate();return}
    const cast=castOf()
    for(let i=0;i<2;i++){
      if(release)release(people[i]);else people[i]?.root.removeFromParent()
      people[i]=make(group,900+index*2+i,cast[i])
    }
    phase='seated';mode='chat';next=3+Math.random()*4;hug=kiss=0;stay=100+Math.random()*160;stare=0;told=false;since=0
  }
  const shift=()=>Math.min(.30,Math.max(0,bench.length/2-.62))
  function onSit(seat,t){
    if(!seat||!bench||phase!=='seated'&&phase!=='glance'||distance(seat,bench)>Math.max(1.2,bench.length/2+.3))return seat
    const c=cos(bench.yaw),s=sin(bench.yaw)
    if(phase==='seated'){phase='glance';since=0;turned=1;say?.(remark())}
    const u=Math.min(bench.length/2-.22,.74);return {...seat,x:bench.x+u*c,z:bench.z+u*s,yaw:bench.yaw}
  }
  function update(t,dt,eye,player,state){
    since+=dt
    if(phase==='gone'){
      wait-=dt;const wet=state.raining??[2,4,5,7].includes(state.weather)
      if(wait<=0){wait=2.5;if(!wet&&!(state.hour>=1&&state.hour<6.5))settle(player,state)}
      if(phase==='gone')return
    }
    const range=distance(eye,phase==='leaving'?at:bench)
    if(range>78||phase==='seated'&&since>stay&&range>30)return vacate()
    group.visible=range<48
    if(!group.visible)return
    const c=cos(bench.yaw),s=sin(bench.yaw),seated=phase==='seated'
    // Chat, a hug, now and then a kiss.
    next-=dt
    if(seated&&next<=0){
      const r=Math.random();mode=mode==='chat'?(r<.58?'hug':'kiss'):mode==='hug'?(r<.5?'kiss':'chat'):r<.6?'hug':'chat'
      next=mode==='kiss'?3.2+Math.random()*2.4:mode==='hug'?7+Math.random()*7:5+Math.random()*5
    }
    const ease=(v,on,speed)=>clamp(v+(on?1:-1)*dt*speed,0,1)
    hug=ease(hug,seated&&mode==='hug',1.1);kiss=ease(kiss,seated&&mode==='kiss',.85)
    // Somebody stands there and looks.
    const gapTo=distance(player,bench)
    stare=seated&&gapTo<2.6&&!state.seat?stare+dt:0
    if(stare>4.5&&!told){told=true;say?.(nosy());mode='chat';next=4}
    const rise=phase==='glance'?smoothstep(since,1.5,2.5):phase==='leaving'?1:0,look=phase==='glance'?smoothstep(since,.1,.5)*(1-smoothstep(since,1.8,2.5)):stare>3?.8:0
    if(phase==='glance'&&since>2.6){
      phase='leaving';travel=0;const front={x:bench.x-shift()*c+s*.66,z:bench.z-shift()*s-c*.66},out={x:front.x+s*1.0,z:front.z-c*1.0}
      const to=free(out.x,out.z)?away(out,player):away(front,player);path=[front,...free(out.x,out.z)?[out]:[],...to?[to]:[]];yaw=-bench.yaw
    }
    let speed=0
    if(phase==='leaving'){
      if(path.length<2){if(path[0]){const to=away(path[0],player);if(to&&distance(to,path[0])>2)path.push(to)}if(path.length<2)return void(range>24&&vacate())}
      const [a,b]=path,l=distance(a,b)||.001;speed=1.3;travel+=speed*dt
      if(travel>=l){path.shift();travel=0}
      const u=clamp(travel/l,0,1),want=atan2(-(b.x-a.x),-(b.z-a.z)),turn=atan2(sin(want-yaw),cos(want-yaw));yaw+=turn*(1-Math.exp(-6*dt))
      at.set(a.x+(b.x-a.x)*u,0,a.z+(b.z-a.z)*u)
      if(since>14&&range>36)return vacate()
    }
    for(const [i,p] of people.entries()){
      const side=i?1:-1,close=lerp(.275,.25,Math.max(hug,kiss)),offset=side*lerp(close,.34,rise)
      last.copy(p.root.position)
      let x,z,face
      if(phase==='leaving'){face=yaw;x=at.x+offset*cos(yaw);z=at.z-offset*sin(yaw)}
      else{const v=lerp(.09,.62,rise),u=offset-shift();face=-bench.yaw;x=bench.x+u*c+s*v;z=bench.z+u*s-c*v}
      p.root.position.set(x,phase==='leaving'?ground(x,z):floor,z);p.root.rotation.y=face
      p.pose(t,range,speed,speed?Math.min(.2,last.distanceTo(p.root.position)):0,1-rise,side*.26*(1-rise)*(1-Math.max(hug,kiss)),seated&&mode==='chat'&&Math.floor(t/2.6)%2===i||phase==='glance'&&i===1&&since<2)
      if(look){
        const dx=player.x-x,dz=player.z-z,a=clamp(atan2(sin(atan2(-dx,-dz)-face),cos(atan2(-dx,-dz)-face)),-1.15,1.15)
        p.head.rotateY(a*look*.85);expression(p.face,'Brow',.8*look);expression(p.face,'Squint',.5*look)
      }
    }
    if(phase!=='leaving')cuddle(people,t,smoothstep(hug,0,1),smoothstep(kiss,0,1))
    else{
      // Hand in hand again, using the same clasp as the walking couples.
      joinHands(people,yaw,.075*sin(people[0].p.posePhase),smoothstep(since,2.6,3.2))
    }
    for(const p of people)p.root.userData.correctClothing?.()
  }
  return {group,people,onSit,update,vacate,set(m){mode=m;next=99},place(b){vacate();wait=99;bench=b;b.socialReserved=true;floor=ground(b.x,b.z);const cast=[false,true];for(let i=0;i<2;i++){if(release)release(people[i]);else people[i]?.root.removeFromParent();people[i]=make(group,900+index*2+i,cast[i])}phase='seated';stay=1e9},get phase(){return phase},get mode(){return mode},get bench(){return bench}}
}
