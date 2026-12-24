// Football in bumper cars on the infield, after Rocket League: drive into the
// ball, boost, hop, flip into it, drift, and wreck the other side at full speed.
import * as T from 'three'
import {stadium,trackPoint} from '../../../world/map/layout.js'
import {facing,flat,colors} from '../stage.js'

const HALF=23,WIDE=14,GOAL=5.3,DEPTH=3,BALL=1.15,TIME=120,EXTRA=30,FLIP=.45,MID_UP=.6
const cos=Math.cos(stadium.yaw),sin=Math.sin(stadium.yaw)
const world=(u,v)=>{const [x,z]=trackPoint(u,v);return {x,z}}
const local=(x,z)=>({u:(x-stadium.x)*cos+(z-stadium.z)*sin,v:-(x-stadium.x)*sin+(z-stadium.z)*cos})
const dirU={x:cos,z:sin},dirV={x:-sin,z:cos}
export const teamColors=[0xf2762e,0x3f7fe0],teamNames=['橙队','蓝队']
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))

export default {
  id:'carball',name:'车球大战',ref:'Rocket League',players:4,teams:2,
  brief:'开碰碰车踢大球。加速、起跳翻滚、漂移，撞爆对手让他重生。',
  buttons:{punch:'加速',jump:'跳',special:'漂移'},
  // No body to lunge with; the mouse buttons boost and drift.
  dash:false,mouse:{punch:0,special:2},
  codes:{punch:['KeyR','KeyJ','ShiftLeft','ShiftRight']},keyNames:{punch:'左键 / Shift',special:'右键 / F'},
  keys:'W 前进 · S 刹车/倒车 · A D 转向 · 左键或 Shift 加速 · 空格 跳，空中再按翻滚 · 右键或 F 漂移 · V 切换球镜头',
  touch:'摇杆推前开车、左右转向',
  options:[{id:'size',label:'人数',values:[['4','2 对 2'],['2','1 对 1'],['6','3 对 3']]}],
  create(S){
    const art=S.art,along=Math.atan2(-sin,cos)
    const pitch=(u1,v1,u2,v2,w,color,y)=>{const a=world(u1,v1),b=world(u2,v2);art.line(a.x,a.z,b.x,b.z,w,color,y)}
    pitch(0,-WIDE,0,WIDE,.25,0xffffff,.025)
    const mid=world(0,0);art.disc(4.2,0xffffff,mid.x,.026,mid.z,undefined,undefined,4)
    for(const side of [-1,1]){
      const color=teamColors[side<0?0:1]
      for(const v of [-GOAL,GOAL]){const p=world(side*HALF,v);art.cyl(.18,.18,3.2,color,p.x,1.6,p.z,undefined,10)}
      const bar=world(side*HALF,0),b=art.box(.3,.3,GOAL*2+.3,color,bar.x,3.2,bar.z);b.rotation.y=along
      const net=world(side*(HALF+DEPTH),0),n=art.box(.1,3.1,GOAL*2,color,net.x,1.55,net.z,undefined,{transparent:true,opacity:.35});n.rotation.y=along
      for(const v of [-1,1]){
        const w=world(side*(HALF+DEPTH/2),v*GOAL),s=art.box(DEPTH,3.1,.08,color,w.x,1.55,w.z,undefined,{transparent:true,opacity:.25});s.rotation.y=along
        const e=world(side*(HALF+.15),v*(GOAL+(WIDE-GOAL)/2)),f=art.box(.3,.7,WIDE-GOAL,color,e.x,.35,e.z);f.rotation.y=along
      }
    }
    for(const v of [-1,1]){const p=world(0,v*(WIDE+.15)),f=art.box(HALF*2,.7,.3,0x2f6f66,p.x,.35,p.z);f.rotation.y=along}
    // The ball, with dark patches so its spin shows.
    const skin=art.canvasTexture(256,128,(c,w,h)=>{
      c.fillStyle='#fbf8ee';c.fillRect(0,0,w,h);c.fillStyle='#283238'
      for(let i=0;i<14;i++){c.beginPath();c.arc((i*67)%w,(i%3)*40+22,13,0,7);c.fill()}
    })
    const ballMesh=art.ball(BALL,new T.MeshLambertMaterial({map:skin}),mid.x,BALL,mid.z)
    const shadow=art.disc(BALL,new T.MeshBasicMaterial({color:0,transparent:true,opacity:.28,depthWrite:false}),mid.x,.03,mid.z)
    const ball={x:mid.x,y:BALL,z:mid.z,vx:0,vy:0,vz:0}
    let score=[0,0],clock=TIME,golden=false,freeze=0,ballCam=true,lastTouch=null
    const key=e=>{if((e.code==='KeyV'||e.code==='KeyC')&&!e.repeat){ballCam=!ballCam;S.shout(ballCam?'球镜头':'车后镜头','','small')}}
    window.addEventListener('keydown',key)

    const euler=new T.Euler(),spin=new T.Quaternion()
    const camWant=new T.Vector3(),camLook=new T.Vector3(),camTo={x:0,z:0}
    const cars=S.actors.map((a,i)=>{
      a.data.team=a.team??i%2
      Object.assign(a.data,{vx:0,vz:0,speed:0})
      // The outer group turns about the middle of the car, so that it can roll.
      const outer=new T.Group(),g=new T.Group();g.position.y=-MID_UP;outer.add(g);S.group.add(outer)
      const color=teamColors[a.data.team],own=colors[i%colors.length]
      art.box(1.5,.36,2.5,color,0,.45,0,g)
      art.box(1.46,.26,.7,color,0,.72,-.9,g)
      for(const x of [-.72,.72])art.box(.12,.3,1.35,color,x,.72,.2,g)
      art.box(1.5,.5,.14,color,0,.82,1.15,g)
      art.box(.86,.1,.12,own,0,1.12,1.15,g)
      for(const z of [-1.3,1.3])art.box(1.62,.18,.16,0x23272c,0,.38,z,g)
      const windshield=art.box(1.2,.3,.05,0xbfe6ff,0,.98,-.56,g,{transparent:true,opacity:.45});windshield.rotation.x=-.35
      const wheels=[]
      for(const x of [-.82,.82])for(const z of [-.82,.82]){const w=art.cyl(.33,.33,.24,0x1b1d20,x,.33,z,g,16);w.rotation.z=Math.PI/2;wheels.push(w)}
      const flame=art.cone(.2,.9,0xffb03a,0,.45,1.75,g);flame.rotation.x=Math.PI/2
      return {g:outer,wheels,flame,roll:0}
    })
    const spot=a=>{
      const mates=S.actors.filter(b=>b.data.team===a.data.team),k=mates.indexOf(a),side=a.data.team===0?-1:1
      const v=mates.length===1?0:(k-(mates.length-1)/2)*7,p=world(side*(k===0?7:13),v)
      // Team 0 plays toward +u, team 1 toward -u.
      const f=a.data.team===0?dirU:{x:-dirU.x,z:-dirU.z}
      return {x:p.x,z:p.z,y:0,yaw:Math.atan2(-f.x,-f.z)}
    }
    const reset=a=>{Object.assign(a.data,{vx:0,vz:0,speed:0,flipReady:false,flipAt:-9,combo:0,spin:null});a.data.px=undefined;a.flag=0}
    const kickoff=()=>{
      Object.assign(ball,{x:mid.x,y:BALL,z:mid.z,vx:0,vy:0,vz:0});freeze=2.2
      for(const a of S.actors){reset(a);a.data.boost=60;a.data.wreck=0;S.respawn(a,spot(a))}
    }
    function walls(a){
      let {u,v}=local(a.pos.x,a.pos.z),vu=a.data.vx*dirU.x+a.data.vz*dirU.z,vv=a.data.vx*dirV.x+a.data.vz*dirV.z,hit=false
      const edge=Math.abs(v)<GOAL-.8?HALF+DEPTH-1.2:HALF-1.1
      if(Math.abs(u)>edge){u=Math.sign(u)*edge;if(Math.sign(vu)===Math.sign(u))vu*=-.35;hit=true}
      if(Math.abs(v)>WIDE-1){v=Math.sign(v)*(WIDE-1);if(Math.sign(vv)===Math.sign(v))vv*=-.35;hit=true}
      if(!hit)return
      const p=world(u,v);a.pos.x=p.x;a.pos.z=p.z
      a.data.vx=vu*dirU.x+vv*dirV.x;a.data.vz=vu*dirU.z+vv*dirV.z
    }
    function drive(a,intent,dt){
      const d=a.data,s=intent.stick??{x:intent.steer??0,z:-(intent.throttle??0)}
      const throttle=freeze>0?0:-s.z,steer=freeze>0?0:s.x
      const f=facing(a),r={x:Math.cos(a.yaw),z:-Math.sin(a.yaw)}
      let vf=(d.vx??0)*f.x+(d.vz??0)*f.z,vr=(d.vx??0)*r.x+(d.vz??0)*r.z
      // A second jump in the air flips the car: forward, or sideways while turning.
      const press=!!intent.jump&&!d.jumpHeld;d.jumpHeld=!!intent.jump
      if(press&&freeze<=0){
        if(a.ground){a.vy=6.4;a.ground=false;d.airAt=S.now;d.flipReady=true}
        else if(d.flipReady&&S.now-d.airAt<1.1){
          const side=Math.abs(steer)>.5&&Math.abs(throttle)<.3
          d.flipReady=false;d.flipAt=S.now;d.flipKind=side?steer>0?2:3:1
          if(side)vr+=Math.sign(steer)*9;else vf+=throttle<-.3?-8:8
          a.vy=Math.max(a.vy,2.6);if(a.isSelf)S.chime(420,.12,.06,700)
        }
      }
      const flipping=S.now-(d.flipAt??-9)<FLIP
      if(a.isSelf)S.setFlag(flipping?d.flipKind:0);else a.flag=flipping?d.flipKind:0
      const boosting=freeze<=0&&!!intent.boost&&(d.boost??0)>0
      if(throttle>.1)vf+=15*throttle*dt
      else if(throttle<-.1)vf+=(vf>0?28:10)*throttle*dt
      else vf*=Math.exp(-.9*dt)
      if(boosting){vf+=24*dt;d.boost=Math.max(0,d.boost-32*dt)}else d.boost=Math.min(100,(d.boost??60)+9*dt)
      const top=(boosting?20:13.5)*(a.bot?.9*Math.min(1.05,a.skill):1)+(flipping?6:0)
      if(vf>top)vf=Math.max(top,vf-22*dt)
      if(vf<-7)vf=-7
      const drift=!!intent.drift&&Math.abs(vf)>3
      a.yaw-=steer*(drift?3.7:2.5)*Math.min(1,Math.abs(vf)/5)*Math.sign(vf||1)*dt
      vr*=Math.exp(-(flipping?.8:drift?1.3:9)*dt)
      const g=facing(a),h={x:Math.cos(a.yaw),z:-Math.sin(a.yaw)}
      d.vx=g.x*vf+h.x*vr+a.push.x*dt*4;d.vz=g.z*vf+h.z*vr+a.push.z*dt*4
      a.push.multiplyScalar(Math.exp(-3*dt))
      a.pos.x+=d.vx*dt;a.pos.z+=d.vz*dt
      a.vy-=18*dt;a.pos.y+=a.vy*dt
      if(a.pos.y<=0){a.pos.y=0;a.vy=0;a.ground=true}
      walls(a)
      d.speed=vf;d.boosting=boosting;d.drift=drift;d.steer=steer
      a.speed=Math.abs(vf);a.jumpH=a.pos.y
    }
    function strike(dt){
      for(const a of S.alive()){
        if(a.data.wreck>0)continue
        const dx=ball.x-a.pos.x,dz=ball.z-a.pos.z,dy=ball.y-(a.pos.y+.75),d=Math.hypot(dx,dz)
        if(d>BALL+1.25||Math.abs(dy)>BALL+.8)continue
        const len=Math.hypot(dx,dy,dz)||1,nx=dx/len,ny=dy/len,nz=dz/len
        const rel=(a.data.vx-ball.vx)*nx+(a.vy-ball.vy)*ny+(a.data.vz-ball.vz)*nz
        if(rel>0){
          // Flipping into it hits much harder.
          const power=a.flag?1.75:1.35
          ball.vx+=nx*rel*power;ball.vz+=nz*rel*power;ball.vy+=ny*rel*1.1+Math.min(4.5,rel*.2)+(a.ground?0:2.5)
          if(rel>3&&S.time-(a.data.kickAt??-9)>.3){a.data.kickAt=S.time;S.emit({e:'kick',v:Math.min(1,rel/15)})}
          lastTouch=a.id
        }
        const flatLen=d||1,min=BALL+1.2
        if(d<min&&a.pos.y<1){ball.x=a.pos.x+dx/flatLen*min;ball.z=a.pos.z+dz/flatLen*min}
      }
    }
    function roll(dt){
      const steps=Math.ceil(dt/.02),h=dt/steps
      for(let i=0;i<steps;i++){
        ball.vy-=13*h;ball.x+=ball.vx*h;ball.y+=ball.vy*h;ball.z+=ball.vz*h
        if(ball.y<BALL){ball.y=BALL;if(ball.vy<-1.4)ball.vy*=-.6;else ball.vy=0;const k=Math.exp(-.55*h);ball.vx*=k;ball.vz*=k}
        const {u,v}=local(ball.x,ball.z)
        let vu=ball.vx*dirU.x+ball.vz*dirU.z,vv=ball.vx*dirV.x+ball.vz*dirV.z,nu=u,nv=v
        const mouth=Math.abs(v)<GOAL-BALL*.4&&ball.y<3.1
        if(Math.abs(v)>WIDE-BALL){nv=Math.sign(v)*(WIDE-BALL);if(vv*v>0)vv*=-.75}
        if(!mouth&&Math.abs(u)>HALF-BALL){nu=Math.sign(u)*(HALF-BALL);if(vu*u>0)vu*=-.75}
        if(Math.abs(u)>HALF+DEPTH-BALL){nu=Math.sign(u)*(HALF+DEPTH-BALL);vu*=-.2}
        if(nu!==u||nv!==v){const p=world(nu,nv);ball.x=p.x;ball.z=p.z;ball.vx=vu*dirU.x+vv*dirV.x;ball.vz=vu*dirU.z+vv*dirV.z}
        if(Math.abs(u)>HALF+BALL*.7&&mouth)return u>0?0:1
        strike(h)
      }
      const fast=Math.hypot(ball.vx,ball.vy,ball.vz)
      if(fast>30){const k=30/fast;ball.vx*=k;ball.vy*=k;ball.vz*=k}
      return null
    }
    const finish=(winner)=>{
      const winners=winner==null?[]:S.actors.filter(a=>a.data.team===winner)
      const rank=[...winners,...S.actors.filter(a=>!winners.includes(a))]
      S.end(rank,{winners:winner==null?undefined:winners,rewards:winner==null?Object.fromEntries(S.actors.map(a=>[a.id,40])):undefined,
        note:winner==null?`${score[0]} : ${score[1]} 平局`:`${teamNames[winner]} ${score[0]} : ${score[1]} 获胜`})
    }
    const G={
      rules:'把大球撞进对方球门。橙队进右边，蓝队进左边。\n按住加速（能量会慢慢回复），全速撞到对手能让他爆车重生。\n跳起后再按跳会翻滚，撞球更狠。2 分钟进球多者胜，打平加时进一球决胜。',
      camDist:10,radius:1.15,pitch:.35,
      spawn(i){const a=S.actors[i];a.data.boost=60;return spot(a)},
      floor:()=>0,
      noPunch:()=>true,
      friendly:()=>false,
      press(a,id){return id==='punch'||id==='special'},
      input(a,intent){intent.boost=S.held('punch');intent.drift=S.held('special')},
      simulate(a,intent,dt){
        if(a.data.wreck>0){a.data.vx=a.data.vz=0;a.speed=0;return true}
        drive(a,intent,dt);return true
      },
      bot(a,dt){
        const d=a.data,intent={x:0,z:0,jump:false,steer:0,throttle:0,boost:false,drift:false}
        const side=d.team===0?1:-1,goal=world(side*HALF,0),own=world(-side*HALF,0)
        const mates=S.actors.filter(b=>b.data.team===d.team&&!(b.data.wreck>0))
        const first=[...mates].sort((b,c)=>flat(b.pos,ball)-flat(c.pos,ball))[0]===a
        d.think=(d.think??0)-dt
        if(d.think<=0){
          d.think=.12+S.rng()*.1;d.noise=(S.rng()-.5)*.28
          let tx,tz
          const toGoal={x:goal.x-ball.x,z:goal.z-ball.z},gl=Math.hypot(toGoal.x,toGoal.z)||1
          if(first||flat(ball,own)<10){
            // Come at the ball from the far side of where it should go.
            const behind=(a.pos.x-ball.x)*toGoal.x+(a.pos.z-ball.z)*toGoal.z<0
            const off=behind&&flat(a.pos,ball)<7?.4:3.2
            tx=ball.x+ball.vx*.3-toGoal.x/gl*off;tz=ball.z+ball.vz*.3-toGoal.z/gl*off
          }else{tx=own.x+(ball.x-own.x)*.42;tz=own.z+(ball.z-own.z)*.42}
          d.target={x:tx,z:tz}
        }
        const t=d.target,dx=t.x-a.pos.x,dz=t.z-a.pos.z,dist=Math.hypot(dx,dz)
        const f=facing(a),r={x:Math.cos(a.yaw),z:-Math.sin(a.yaw)}
        const angle=Math.atan2(dx*r.x+dz*r.z,dx*f.x+dz*f.z)+d.noise
        intent.steer=Math.max(-1,Math.min(1,angle*2.2));intent.throttle=1
        if(Math.abs(angle)>2.3&&dist<8){intent.throttle=-1;intent.steer*=-1}
        else if(Math.abs(angle)>1.2)intent.throttle=.45
        intent.drift=Math.abs(angle)>1.4&&d.speed>7
        intent.boost=Math.abs(angle)<.25&&dist>9&&d.boost>35&&a.skill>.95
        intent.jump=ball.y>2.2&&flat(a.pos,ball)<3.5&&S.rng()<dt*3
        // The better drivers flip into a ball that is straight ahead.
        if(d.combo>0){d.combo-=dt;intent.jump=d.combo<=0}
        else if(a.ground&&a.skill>.95&&Math.abs(angle)<.2&&d.speed>6&&ball.y<2&&flat(a.pos,ball)>3&&flat(a.pos,ball)<5&&S.rng()<dt*2){intent.jump=true;d.combo=.16}
        return intent
      },
      start(){freeze=.3},
      tick(dt){
        if(freeze>0)freeze-=dt
        // Speeds of friends are read off their movement.
        for(const a of S.actors)if(!a.local&&dt>0){
          const d=a.data
          if(d.px!=null){d.vx+=((a.pos.x-d.px)/dt-d.vx)*Math.min(1,dt*10);d.vz+=((a.pos.z-d.pz)/dt-d.vz)*Math.min(1,dt*10);d.boosting=Math.hypot(d.vx,d.vz)>15}
          d.px=a.pos.x;d.pz=a.pos.z
        }
        for(const a of S.actors){
          if(a.data.wreck>0){a.data.wreck-=dt;if(a.data.wreck<=0){reset(a);S.respawn(a,spot(a))}continue}
          if(!a.data.boosting)continue
          for(const b of S.actors){
            if(b.data.team===a.data.team||b.data.wreck>0||flat(a.pos,b.pos)>2.5||Math.abs(a.pos.y-b.pos.y)>1)continue
            const dx=b.pos.x-a.pos.x,dz=b.pos.z-a.pos.z,l=Math.hypot(dx,dz)||1
            if(((a.data.vx-b.data.vx)*dx+(a.data.vz-b.data.vz)*dz)/l>10){b.data.wreck=2;S.emit({e:'wreck',id:b.id,by:a.id})}
          }
        }
        if(freeze<=0){
          clock-=dt
          const goal=roll(dt)
          if(goal!=null){
            score[goal]++
            S.emit({e:'goal',team:goal,by:lastTouch})
            if(golden)return finish(goal)
            kickoff()
          }
        }
        if(clock<=0&&S.phase!=='over'){
          if(score[0]!==score[1])finish(score[0]>score[1]?0:1)
          else if(!golden){golden=true;clock=EXTRA;S.emit({e:'shout',title:'加时！',sub:'进一球定胜负',beep:[880,.3,.12,1320]});kickoff()}
          else finish(null)
        }
      },
      apply(ev,a){
        if(ev.e==='goal'){
          const scorer=ev.by&&S.byId(ev.by)
          S.shout('进球！',`${teamNames[ev.team]}得分${scorer?' · '+(scorer.isSelf?'你':scorer.name):''}`,'good')
          S.chime(523,.2,.14,1046);setTimeout(()=>S.chime(784,.3,.12,1568),180)
          if(!S.authority)score[ev.team]++
        }else if(ev.e==='kick')S.chime(130+ev.v*80,.12,.05+ev.v*.1,60)
        else if(ev.e==='wreck'){a.data.wreck=2;S.spark(a.pos.x,a.pos.y+1.4,a.pos.z,'爆车！');S.chime(90,.45,.18,40)}
        else if(ev.e==='spawn'){a.data.vx=a.data.vz=a.data.speed=0;a.data.wreck=0;a.data.px=undefined}
      },
      animate(a,dt){
        const car=cars[a.index],d=a.data
        const wrecked=d.wreck>0
        car.g.visible=!wrecked;a.person.root.visible=!wrecked;a.tag.visible=!wrecked
        if(a.flag&&d.spin==null){d.spin=S.now;d.kind=a.flag}
        const turn=d.spin==null?0:Math.min(1,(S.now-d.spin)/FLIP)*Math.PI*2
        if(!a.flag&&turn>=Math.PI*2)d.spin=null
        euler.set(d.kind===1?-turn:0,a.yaw,d.kind===2?-turn:d.kind===3?turn:0,'YXZ');spin.setFromEuler(euler)
        car.g.position.copy(a.pos);car.g.position.y+=MID_UP;car.g.quaternion.copy(spin)
        const speed=a.local?d.speed:a.speed
        car.roll+=speed*dt/.33
        for(const w of car.wheels)w.rotation.x=car.roll
        car.flame.visible=!!d.boosting
        if(d.boosting)car.flame.scale.set(1,.7+Math.random()*.7,1)
        // The driver sits exactly where the car is, which friends' screens copy.
        const root=a.person.root
        root.position.set(0,-MID_UP,0).applyQuaternion(spin).add(car.g.position);root.quaternion.copy(spin)
        a.person.animate(S.now,0,0,false,0,false,false,true)
        if(a.bot)a.person.detail?.(S.now,S.camera.position.distanceTo(a.pos),true)
        a.tag.position.set(a.pos.x,a.pos.y+2.15,a.pos.z)
        return true
      },
      camera(camera,dt,target){
        const me=target.pos
        if(ballCam){camTo.x=ball.x-me.x;camTo.z=ball.z-me.z}
        else{const f=facing(target);camTo.x=f.x;camTo.z=f.z}
        const l=Math.hypot(camTo.x,camTo.z)||1,back=camera.aspect<.83?12:9.5
        camWant.set(me.x-camTo.x/l*back,me.y+4.4,me.z-camTo.z/l*back)
        camera.position.lerp(camWant,1-Math.exp(-7*dt))
        if(ballCam)camLook.set((me.x+ball.x)/2,Math.min(2.5,ball.y*.5)+.8,(me.z+ball.z)/2)
        else camLook.set(me.x+camTo.x/l*5,me.y+1,me.z+camTo.z/l*5)
        camera.lookAt(camLook)
        S.state.yaw=Math.atan2(camTo.x,-camTo.z)
        return true
      },
      pack:()=>[[ball.x,ball.y,ball.z,ball.vx,ball.vy,ball.vz].map(n=>Math.round(n*100)/100),score,Math.round(clock*10)/10,golden,Math.round(freeze*10)/10],
      unpack([b,s,t,g,f]){
        // Trust the authority, but ease into it so the ball does not twitch.
        const k=Math.hypot(b[0]-ball.x,b[2]-ball.z)>4?1:.45
        ball.x+=(b[0]-ball.x)*k;ball.y+=(b[1]-ball.y)*k;ball.z+=(b[2]-ball.z)*k;ball.vx=b[3];ball.vy=b[4];ball.vz=b[5]
        score=s;clock=t;golden=g;freeze=f
      },
      render(dt){
        if(!S.authority&&S.phase==='play'){
          if(freeze>0)freeze-=dt
          else{clock-=dt;ball.x+=ball.vx*dt;ball.z+=ball.vz*dt;ball.vy-=13*dt;ball.y=Math.max(BALL,ball.y+ball.vy*dt);if(ball.y<=BALL&&ball.vy<0)ball.vy*=-.6}
        }
        ballMesh.position.set(ball.x,ball.y,ball.z)
        ballMesh.rotation.x+=ball.vz*dt/BALL;ballMesh.rotation.z-=ball.vx*dt/BALL
        shadow.position.set(ball.x,.03,ball.z);shadow.scale.setScalar(Math.max(.4,1-(ball.y-BALL)*.08))
        if(S.phase==='play')S.meter((S.self.data.boost??0)/100,0,0,innerWidth-42,innerHeight-132)
      },
      hud:()=>({time:Math.max(0,clock),info:`${golden?'加时 · ':''}橙 ${score[0]} : ${score[1]} 蓝 · 你在${teamNames[S.self.data.team]}`,
        tag:a=>teamNames[a.data.team][0]}),
      dispose(){window.removeEventListener('keydown',key)}
    }
    return G
  }
}
