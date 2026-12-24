// A friendly half-court game and shooting practice on the outdoor courts. The
// players think in court coordinates: u across, v towards the hoop. Nobody
// follows a script: they get open, pass, drive, jump and fight for the rebound.
import * as T from 'three'
import {basketball,basketballRadius as radius} from '../../shared/utils/basketball.js'
import {armHold,restFingers} from '../rig/arm-hold.js'

const {clamp,smoothstep,lerp}=T.MathUtils,{hypot,PI,sin,cos,atan2,random}=Math
const gravity=9.81,rimY=3.05,v3=()=>new T.Vector3()
const spots=[[0,4.7],[-4.6,6.6],[4.6,6.6],[-5.9,10.9],[5.9,10.9],[-2.7,9.2],[2.7,9.2],[-2.2,5.2],[2.2,5.2]]
let model
const pick=(a,b)=>a+random()*(b-a)
const hold={wrist:v3(),fingers:v3(),palm:v3(),bend:v3(),axis:new T.Vector3(0,1,0)},ballAt=v3(),q=new T.Quaternion()

export function halfCourt({x,z,yaw,length},people,{floor,group,practice=false}){
  const cs=cos(yaw),sn=sin(yaw),hoop=length/2-1.575
  const world=(u,v,out={})=>{out.x=x+u*cs-v*sn;out.z=z+u*sn+v*cs;return out}
  const players=people.map((p,i)=>({p,i,team:practice?0:i%2,u:0,v:0,vu:0,vv:0,goal:[0,5],next:0,face:0,act:'',age:9,jump:0}))
  const ball=(model??=basketball()).clone();ball.name='PickupBall';group.add(ball)
  const b={u:0,v:6,y:1,vu:0,vv:0,vy:0,spin:0}
  let owner=null,phase='loose',clock=0,decide=2,shot=null,pass=null,offence=0,turn=0,started=false
  const far=(a,u,v)=>hypot(a.u-u,a.v-v),toHoop=a=>far(a,0,hoop)
  function open(a){return Math.min(...players.filter(o=>o.team!==a.team).map(o=>far(o,a.u,a.v)),6)}
  function begin(){
    started=true
    for(const a of players){const s=spots[(a.i*2+a.team)%spots.length];a.u=s[0]+pick(-.4,.4);a.v=s[1]-(a.team!==offence?-1.1:0);a.goal=[a.u,a.v]}
    take(players[0])
  }
  function act(a,name){a.act=name;a.age=0}
  function take(a){
    owner=a;phase='play';shot=pass=null;decide=practice?pick(1.0,1.9):pick(1.5,3.1);b.vu=b.vv=b.vy=0
    if(a.team!==offence&&!practice){
      // The other side has to bring it back to the top first.
      offence=a.team;phase='clear';decide=pick(2.4,3.2);a.goal=[pick(-1.6,1.6),4.2]
    }
    a.next=clock+pick(.7,1.3)
  }
  function shoot(a){
    const d=toHoop(a);phase='shoot';act(a,'shoot');a.goal=[a.u,a.v];a.vu*=.3;a.vv*=.3
    shot={from:a,made:random()<(practice?.62:clamp(.74-.055*d+.05*open(a),.24,.8)),lay:d<2.1}
  }
  function release(a){
    const from=ballOverhead(a),drift=shot.made?0:pick(.17,.30)*(random()<.5?-1:1),long=shot.made?0:pick(-.12,.26)
    const tu=drift,tv=hoop+long,d=hypot(tu-from.u,tv-from.v),time=clamp(.52+.088*d,.5,1.25)
    Object.assign(b,{u:from.u,v:from.v,y:from.y,vu:(tu-from.u)/time,vv:(tv-from.v)/time,vy:(rimY+.02-from.y+.5*gravity*time*time)/time})
    phase='flight';shot.time=time;shot.t=0;owner=null
  }
  function throwTo(a,c){
    act(a,'pass');act(c,'catch');const time=clamp(far(a,c.u,c.v)/8.6,.28,.8)
    pass={from:a,to:c,time,t:-.16};phase='pass'
  }
  const ballOverhead=a=>{
    const k=a.p.height*.95,f=smoothstep(a.age,.05,.40)
    return {u:a.u+sin(a.face)*.22*f*k,v:a.v+cos(a.face)*.22*f*k,y:lerp(1.05,2.02,f)*k+a.jump}
  }
  function think(dt){
    clock+=dt
    const me=owner
    if(phase==='clear'){decide-=dt;if(decide<0||me&&far(me,...me.goal)<.5&&decide<1.2){phase='play';decide=pick(1.2,2.6)}}
    else if(phase==='play'&&me){
      decide-=dt
      if(practice){if(decide<0)shoot(me)}
      else{
        const d=toHoop(me),room=open(me)
        if(d<1.75)shoot(me)
        else if(decide<0){
          const r=random(),mates=players.filter(a=>a.team===me.team&&a!==me).sort((a,b)=>open(b)-open(a))
          if(d<7.3&&(room>1.5?r<.6:r<.28))shoot(me)
          else if(r<.80&&mates.length)throwTo(me,mates[0])
          else{me.goal=[pick(-.7,.7),hoop-1.2];me.next=clock+3;decide=1.7}
        }
      }
    }
    for(const a of players){
      a.age+=dt
      if(a.act&&a.age>(a.act==='shoot'?1.15:.75))a.act=''
      const attack=a.team===offence||practice
      if(phase==='loose'||phase==='flight'){
        // One from each side goes for the ball, the others box out.
        const t=phase==='flight'?.5:clamp((b.vy+Math.sqrt(Math.max(0,b.vy*b.vy+2*gravity*b.y)))/gravity,0,.8),bu=b.u+b.vu*t,bv=b.v+b.vv*t
        const near=players.filter(o=>o.team===a.team).sort((m,n)=>far(m,bu,bv)-far(n,bu,bv))[0]===a
        if(near&&phase==='loose')a.goal=[bu,bv]
        else if(near&&!practice)a.goal=[a.u*.5,Math.min(hoop-.9,Math.max(a.v,hoop-2.6))]
      }else if(attack){
        if(clock>a.next){
          a.next=clock+pick(1.3,3)
          const free=spots.filter(s=>!players.some(o=>o!==a&&(o.team===a.team)&&far(o,...s)<2.6))
          const s=(free.length?free:spots)[Math.floor(random()*(free.length||spots.length))]
          a.goal=[s[0]+pick(-.5,.5),s[1]+pick(-.5,.5)]
          if(a===me&&!practice)a.goal=[clamp(a.u+pick(-2.6,2.6),-5,5),clamp(a.v+pick(-.8,1.5),3.8,8.4)]
        }
      }else{
        // Stay between the man and the basket, closer to whoever has the ball.
        const man=players.filter(o=>o.team!==a.team)[a.i>>1]??players.find(o=>o.team!==a.team),gap=man===me?1.0:1.7,d=toHoop(man)||1
        a.goal=[man.u*(1-gap/d),man.v+(hoop-man.v)*gap/d]
      }
      if(a.act==='shoot'&&a.age<.8||a.act==='pass'&&a.age<.4)a.goal=[a.u,a.v]
    }
  }
  function moveAll(dt,obstacle){
    for(const a of players){
      if(a.p.down||a.p.away)continue
      let du=a.goal[0]-a.u,dv=a.goal[1]-a.v
      const d=hypot(du,dv),hurry=phase==='loose'||a.team!==offence&&!practice||a===owner&&toHoop(a)<5,top=practice?2.2:hurry?4.1:2.9
      const want=Math.min(top,d*2.6)
      du=d>.06?du/d*want:0;dv=d>.06?dv/d*want:0
      for(const o of players){
        if(o===a)continue
        const x=a.u-o.u,y=a.v-o.v,r=hypot(x,y)||.01
        if(r<1.05){du+=x/r*(1.05-r)*5;dv+=y/r*(1.05-r)*5}
      }
      if(obstacle){const x=a.u-obstacle.u,y=a.v-obstacle.v,r=hypot(x,y)||.01;if(r<1.5){du+=x/r*(1.5-r)*4;dv+=y/r*(1.5-r)*4}}
      const rate=9*dt,eu=du-a.vu,ev=dv-a.vv,e=hypot(eu,ev)||1,k=Math.min(1,rate/e)
      a.vu+=eu*k;a.vv+=ev*k
      a.u=clamp(a.u+a.vu*dt,-8.2,8.2);a.v=clamp(a.v+a.vv*dt,1.2,hoop+1.0)
      const speed=hypot(a.vu,a.vv)
      // Run where you look, but turn to the game as soon as you slow down.
      const man=owner&&owner!==a?owner:null
      const aim=a===owner||a.act==='shoot'?[0-a.u,hoop-a.v]:man?[man.u-a.u,man.v-a.v]:[b.u-a.u,b.v-a.v]
      const look=atan2(aim[0],aim[1]),go=speed>.25?atan2(a.vu,a.vv):look
      const swing=atan2(sin(go-look),cos(go-look)),face=look+swing*smoothstep(speed,.9,2.1)
      const e2=atan2(sin(face-a.face),cos(face-a.face));a.face+=e2*Math.min(1,dt*9)
      a.look=clamp(atan2(sin(look-a.face),cos(look-a.face)),-1,1);a.speed=speed
      a.jump=0
      if(a.act==='shoot'){const j=a.age-.24;if(j>0&&j<.56)a.jump=(shot?.lay?.42:.34)*4*(j/.56)*(1-j/.56)}
      else if(phase==='flight'&&shot&&a.team!==offence&&!practice&&far(a,shot.from.u,shot.from.v)<1.7&&shot.t<.34)a.jump=.26*4*(shot.t/.34)*(1-shot.t/.34)
      else if(phase==='loose'&&b.y>1.9&&far(a,b.u,b.v)<1.0)a.jump=.14
    }
  }
  function moveBall(dt){
    const me=owner
    if(phase==='play'||phase==='clear'){
      const k=me.p.height*.95,beat=clock*(me.speed>1.6?2.15:1.8),lift=Math.abs(cos(PI*beat)),side=.33,front=.30+.07*me.speed
      b.u=me.u-cos(me.face)*side+sin(me.face)*front;b.v=me.v+sin(me.face)*side+cos(me.face)*front
      b.y=radius+(.80*k-radius)*(1-(1-lift)**1.6)
      b.spin+=dt*3
    }else if(phase==='shoot'){
      Object.assign(b,ballOverhead(me))
      if(me.age>=.50)release(me)
    }else if(phase==='pass'){
      pass.t+=dt
      const {from,to,time}=pass,w=clamp(pass.t/time,0,1),y0=1.22*from.p.height,y1=1.2*to.p.height
      const a=[from.u+sin(from.face)*.42,from.v+cos(from.face)*.42],c=[to.u+sin(to.face)*.40,to.v+cos(to.face)*.40]
      b.u=lerp(a[0],c[0],w);b.v=lerp(a[1],c[1],w);b.y=lerp(y0,y1,w)+4*.22*w*(1-w);b.spin+=dt*9
      if(w===1)take(to)
    }else{
      b.vy-=gravity*dt;b.u+=b.vu*dt;b.v+=b.vv*dt;b.y+=b.vy*dt;b.spin+=dt*7
      if(phase==='flight'){
        shot.t+=dt
        if(shot.t>=shot.time){
          phase='loose';shot.t=9
          if(shot.made)Object.assign(b,{u:0,v:hoop,vu:pick(-.35,.35),vv:pick(-.8,-.2),vy:-1.2})
          else Object.assign(b,{y:rimY+.12,vu:pick(1.0,2.6)*Math.sign(b.u||1),vv:-pick(.8,3.0),vy:pick(1.4,3)})
        }
      }
      if(b.y<radius&&b.vy<0){b.y=radius;b.vy*=-.72;b.vu*=.82;b.vv*=.82;if(Math.abs(b.vy)<.4)b.vy=0}
      if(Math.abs(b.u)>8.6)b.vu*=-.6,b.u=8.6*Math.sign(b.u)
      if(b.v>hoop+1.2){b.v=hoop+1.2;b.vv*=-.6}
      if(phase==='loose'){
        const got=players.filter(a=>!a.p.down&&far(a,b.u,b.v)<.72&&b.y<2.15*a.p.height).sort((a,c)=>far(a,b.u,b.v)-far(c,b.u,b.v))[0]
        if(got&&b.vy<=0){
          if(practice){turn=(turn+1)%players.length;const next=players[turn];if(got===next)take(got);else{owner=got;throwTo(got,next)}}
          else{if(shot?.made&&got.team===offence)offence=1-got.team;take(got)}
        }
      }
    }
  }
  // Arms, in the frame of the person. Called by the renderer after the stride.
  function gesture(a){
    return root=>{
      const {position:o,rotation}=root,k=root.scale.y
      const local=(out,right,up,ahead)=>out.set(right,up,-ahead).applyQuaternion(q.setFromAxisAngle(hold.axis,rotation.y))
      const at=(out,right,up,ahead)=>local(out,right,up,ahead).add(o)
      const reach=(side,weight,curl)=>{armHold(root,side,hold,weight);restFingers(root,side,curl,weight)}
      ballAt.copy(ball.position)
      const mine=a===owner||a.act==='shoot'&&a.age<.55
      if(mine&&(phase==='play'||phase==='clear')){
        // The hand rides the ball up and pushes it down.
        hold.wrist.copy(ballAt);hold.wrist.y=Math.max(ballAt.y,.66*k)+radius+.012;hold.wrist.add(local(hold.palm,-.01,0,-.085))
        local(hold.fingers,-.12,-.18,1);hold.palm.set(0,-1,0);local(hold.bend,.75,-.3,-.7);reach(1,1,.22)
        at(hold.wrist,-.36,.98*k,.26);local(hold.fingers,.25,-.1,1);local(hold.palm,.6,-.8,0);local(hold.bend,-.8,-.5,-.4);reach(-1,.72,.25)
      }else if(a.act==='shoot'){
        const free=a.age>.50,snap=smoothstep(a.age,.48,.62)*(1-smoothstep(a.age,.85,1.12)),down=smoothstep(a.age,.72,1.12)
        const h=free?lerp(2.06,1.15,down)*k:0
        if(free)at(hold.wrist,.10,h,.26+.12*snap);else hold.wrist.copy(ballAt).add(local(hold.palm,.03,-.105,-.10))
        local(hold.fingers,-.05,free?.55-1.5*snap:.92,free?.9:.25);local(hold.palm,-.05,free?-.6:.42,free?.7:.9);local(hold.bend,.35,-.8,.35);reach(1,1-down*.8,.18)
        if(!free){hold.wrist.copy(ballAt).add(local(hold.palm,-.125,-.075,-.05));local(hold.fingers,.10,.95,.25);local(hold.palm,1,0,.1);local(hold.bend,-.55,-.75,.3);reach(-1,1,.14)}
      }else if(a.act==='pass'||a.act==='catch'){
        const w=a.act==='pass'?smoothstep(a.age,0,.12)*(1-smoothstep(a.age,.42,.75)):smoothstep(a.age,.05,.25)*(1-smoothstep(a.age,.55,.75)),out=a.act==='pass'?lerp(.24,.50,smoothstep(a.age,.08,.2)):.34
        for(const s of [1,-1]){at(hold.wrist,s*.135,1.16*k,out);local(hold.fingers,-s*.12,.30,1);local(hold.palm,-s,-.05,.12);local(hold.bend,s*.8,-.75,-.2);reach(s,w,.16)}
      }else if(!practice&&a.team!==offence&&phase!=='loose'){
        // Hands out while guarding the ball, straight up against a shot.
        const target=shot&&phase!=='play'?shot.from:owner,near=target?1-smoothstep(far(a,target.u,target.v),1.5,2.6):0
        if(near>.02){
          const up=phase==='shoot'||phase==='flight'?1:0
          for(const s of [1,-1]){
            const wave=.05*sin(clock*3.1+s+a.i),high=up&&s>0
            at(hold.wrist,s*(high?.22:.50),(high?1.86:1.13+.10*(s>0))*k+wave,high?.24:.30);local(hold.fingers,s*(high?.1:.55),high?1:.35,high?.15:.8);local(hold.palm,-s*.15,high?0:-.1,1);local(hold.bend,s*.7,-.8,-.3)
            reach(s,near*.92,.12)
          }
        }
      }
      if(a.p.detail===0)root.userData.correctClothing?.()
    }
  }
  for(const a of players)a.p.gesture=gesture(a)
  return {players,ball,center:{x,z},
    get phase(){return phase},get owner(){return owner},
    update(dt,visitor){
      if(!started)begin()
      const at=visitor&&{u:(visitor.x-x)*cs+(visitor.z-z)*sn,v:(visitor.z-z)*cs-(visitor.x-x)*sn}
      for(let left=Math.min(dt,.1);left>1e-5;left-=1/60){const h=Math.min(left,1/60);think(h);moveAll(h,at&&hypot(at.u,at.v-hoop/2)<16?at:null);moveBall(h)}
      const o=world(b.u,b.v);ball.position.set(o.x,floor(o.x,o.z)+b.y,o.z);ball.rotation.set(b.spin,b.spin*.3,0)
      for(const a of players){
        if(a.p.down||a.p.away)continue
        world(a.u,a.v,o)
        a.p.go(o.x,o.z,a.face-yaw+PI,a.speed,a.look,a.jump)
      }
    },
    // Somebody was pushed or ran off: carry on from where they are now.
    rejoin(p){const a=players.find(a=>a.p===p),{x:px,z:pz}=p.root.position;a.u=(px-x)*cs+(pz-z)*sn;a.v=(pz-z)*cs-(px-x)*sn;a.vu=a.vv=0},
    drop(p){const a=players.find(a=>a.p===p);if(a===owner||shot?.from===a&&phase==='shoot'){owner=null;phase='loose';b.vu=pick(-1,1);b.vv=-1;b.vy=1.2}else if(pass?.to===a){pass=null;phase='loose';b.vy=1}}}
}
