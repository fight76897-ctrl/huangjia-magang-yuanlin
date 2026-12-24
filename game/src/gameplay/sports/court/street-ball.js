// Basketball one on one in real time on the half court of the arena. Dribble,
// drive, fake, shoot with a timed release, then defend: stay in front, reach
// for the ball, jump and fight for the rebound. First to eleven.
import * as T from 'three'
import {basketball,flight,shootingPose} from '../basketball.js'
import {basketballRadius as size} from '../../../shared/utils/basketball.js'
import {jab} from '../../../narrative/events/taunts.js'
import {courtPlayer,curtain,rival} from './court-player.js'
import {courtPad} from './court-pad.js'
import {contest,court,distance,guardSpot,ideal,keepIn,separate,shotClock,shotError,target,worth,zone} from './street-rules.js'

const {clamp,damp,smoothstep,lerp}=T.MathUtils
const floor=.024,launchAt=.5,tau=Math.PI*2
const hopHeight=.46,hopTime=.62

export function streetBall({scene,hero,camera,chime,activity:{npcName},memory,rival:friend}){
  const foe=rival(scene,friend,{female:false,layer:4,lower:2,tint:0xc45945,design:13,accent:0x22304a});foe.root.name='ClubDefender'
  const ball=basketball(),shot=flight(scene,ball,chime),rim=shot.rim.x
  scene.add(ball)
  const people=[hero,foe],shoots=people.map(shootingPose)
  const make=(person,i)=>({i,body:courtPlayer(person,{own:!i}),x:0,z:0,vx:0,vz:0,heading:Math.PI/2,hop:-9,act:'',at:0,held:0,down:false,burst:0,energy:1,stun:0,cool:0,cross:0,hand:1,beat:0,moving:0})
  const players=people.map(make),[me,it]=players
  const ring=(color,r)=>{const m=new T.Mesh(new T.RingGeometry(r*.82,r,40).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color,transparent:true,opacity:.8,depthWrite:false}));m.renderOrder=3;scene.add(m);return m}
  const feet=ring(0xffd257,.46),drop=ring(0x7be0ad,.42)
  const pad=courtPad([{id:'shoot',name:'投篮',key:'左键 / 空格',code:['KeyJ','Space'],button:0,main:true},{id:'power',name:'突破',key:'右键 / F',code:['KeyF','KeyK'],button:2},{id:'soft',name:'变向',key:'中键 / C',code:['KeyC','KeyL'],button:1}],{hint:''})
  const hints=[{keys:'进攻　按住 左键/空格 投篮，到绿色松开；轻点是假动作\n右键/F 突破　中键/C 变向　没进就自己跑到绿圈抢篮板',touch:'进攻　按住投篮，到绿色松开；轻点是假动作'},{keys:'防守　自己站到他和篮筐之间，左键/空格 起跳封盖\n右键/F 抢断　按住 C 压低重心（慢一点，但难被晃开）',touch:'防守　站在他和篮筐之间，看他举球就起跳'}]
  let points,phase,age,owner,start,clock,clear,bonus,stolen,blocked,streak,over,made,shooter,guard,range,plan,live=false,seen,eyeX=0,eyeZ=0,shake=9,told
  const level=()=>clamp(.66+.06*(memory?.get('court:basket:wins')||0),.66,.96)
  const hopOf=p=>{const u=(time-p.hop)/hopTime;return u>0&&u<1?4*hopHeight*u*(1-u):0}
  let time=0
  const toRim=p=>Math.atan2(rim-p.x,p.z)
  const reachOf=p=>2.02+hopOf(p)

  const show=curtain(camera)
  let words=Math.floor(Math.random()*6),theirs=0
  const tease=(chance,kind='clubBasket')=>{if(Math.random()<chance)pad.say(npcName,jab(kind,words++))}
  function reset(){
    show.stop();theirs=0
    points=[0,0];bonus=stolen=blocked=streak=0;over=null;seen=[false,false];told=''
    check(0);for(const p of players){p.x=p.goal.x;p.z=p.goal.z}
    eyeX=me.x-4.75;eyeZ=0
  }
  // Every possession starts at the top of the arc.
  function check(side){
    phase='check';age=0;owner=start=side;clock=shotClock;clear=true;made=false;shooter=null;plan=null
    const o=players[side],d=players[1-side]
    for(const p of players)Object.assign(p,{vx:0,vz:0,hop:-9,act:'',at:0,held:0,down:false,burst:0,energy:1,stun:0,cool:0,cross:0,goal:null})
    o.goal={x:rim-7.45,z:0};d.goal={x:rim-5.75,z:0}
    shot.swish(0);roles();score()
    pad.info(side?`${npcName} 的球权`:'你的球权')
    if(!seen[side]){seen[side]=true;pad.hint(hints[side])}
  }
  const score=()=>pad.score(points[0],points[1],`你　对　${npcName}`)
  function roles(){
    const mine=owner===0
    pad.label('shoot',mine?'投篮':owner==null?'篮板':'封盖');pad.label('power',mine?'突破':'抢断');pad.label('soft',mine?'变向':'贴防')
  }
  function press(id){
    if(over!=null||phase==='check'||phase==='point')return
    if(id==='shoot'){
      if(owner===0&&!me.act)begin(me)
      else if(owner!==0)jump(me)
    }else if(id==='power'){
      if(owner===0)dash(me)
      else if(owner===1)poke(me)
    }else if(owner===0)crossover(me)
  }
  function let_go(id){if(id==='shoot'&&me.down){me.down=false;release(me)}}
  pad.listen(press,let_go)

  // ------------------------------------------------------------------ moves
  function jump(p){if(time-p.hop<hopTime+.12||p.stun>0||p.act)return;p.hop=time;chime(150,.06,.04,220)}
  function dash(p){if(p.energy<.3||p.stun>0||p.act)return;p.burst=.62;p.energy-=.3;chime(260,.08,.03,420)}
  function crossover(p){
    if(p.cool>0||p.stun>0||p.act)return
    p.cross=.46;p.cool=1.25;p.hand*=-1
    const side=pad.stick,d=players[1-p.i],across=p.i?p.hand:Math.abs(side.x)>.3?Math.sign(side.x):p.hand
    p.shift={x:.25,z:across};chime(210,.05,.05,140)
    // Close defenders lean the wrong way.
    if(distance(p,d)<1.9&&Math.random()<(p.i?.18+.4*level():.62)*(d.low?.45:1)){d.stun=.5;d.slide=-across;if(!p.i)pad.shout('晃开了！','','small')}
  }
  function poke(p){
    if(p.cool>0||p.stun>0||time-p.hop<hopTime)return
    p.cool=1.05;p.poke=.3
    const o=players[1-p.i]
    if(owner!==o.i||o.act||distance(p,o)>1.28)return void(p.stun=.22)
    const chance=(o.cross>0?.03:.13)+(o.burst>0?.08:0)+(Math.hypot(o.vx,o.vz)<.5?.12:0)
    if(Math.random()<(p.i?chance*(.7+.6*level()):chance)){
      if(!p.i){stolen++;bonus+=3;pad.shout('抢断！','','good')}else{pad.shout('被抢断了','','bad');tease(.6)}
      stats.steals[p.i]++;take(p,false)
    }else p.stun=.42
  }
  function take(p,caught){
    const changed=start!==p.i
    owner=p.i;phase='live';clear=!changed&&caught;if(changed)start=p.i
    clock=caught&&!changed?Math.max(clock,6):shotClock;shooter=null;plan=null;p.act='';p.down=false;roles()
    chime(190,.07,.06,130)
    if(!clear)pad.info(p.i?`${npcName} 要先带出三分线`:'先把球带出三分线')
    if(!p.i&&!seen[0]){seen[0]=true;pad.hint(hints[0])}
    if(p.i&&!seen[1]){seen[1]=true;pad.hint(hints[1])}
  }
  // Gather. Near the rim and on the move it becomes a lay-up.
  function begin(p){
    if(!clear){if(!p.i)pad.info('先把球带出三分线');return}
    const d=Math.hypot(rim-p.x,p.z),speed=Math.hypot(p.vx,p.vz),going=(p.vx*(rim-p.x)-p.vz*p.z)/(d||1)
    p.at=0;p.held=0;p.down=true;p.moving=clamp((speed-1.5)/4,0,1);p.burst=0;p.cross=0
    if(d<3.9&&d>.9&&going>1.6){
      p.act='layup';p.down=false;p.from={x:p.x,z:p.z};p.hop=time+.12
      const l=Math.max(.01,d),stop=.62;p.to={x:rim-(rim-p.x)/l*stop,z:p.z/l*stop}
    }else p.act='shot'
  }
  function release(p){
    if(p.act!=='shot'||p.sent)return
    if(p.held<.13){
      // A tap is a fake. A keen defender leaves the floor.
      p.act='fake';p.at=0;p.down=false
      const d=players[1-p.i]
      if(d.i&&distance(p,d)<2.3&&Math.random()<.62-.4*level()){d.react=.06;d.leap=true}
      return
    }
    p.sent=true
  }
  function launch(p){
    const d=players[1-p.i],lay=p.act==='layup';range=Math.hypot(rim-p.x,p.z)
    guard=contest(p,d,rim,hopOf(d))
    let error=lay?guard*.15*(Math.random()<.5?-1:1)*(Math.random()+.25):p.i?p.error+(Math.random()<guard*.5?guard*.16:0):shotError(p.held,range,guard,p.moving,Math.random())
    stats.shots[p.i]++;shooter=p.i;value=worth(lay?p.from:p,rim);owner=null;phase='air';age=0;p.sent=false;p.down=false
    const close=distance(p,d),timed=hopOf(d)>.25&&close<(lay?1.25:1.12)&&guard>.5
    if(timed&&Math.random()<(d.i?.30+.35*level():.72)){
      blocked+=+!d.i;if(!d.i){bonus+=4;pad.shout('盖帽！','','good')}else{pad.shout('被盖了','','bad');tease(.8)}
      shot.launch(.4,{time:.6,side:0});const a=toRim(p)+(Math.random()-.5)*2.2
      shot.velocity.set(-Math.sin(a)*3.1,1.8,Math.cos(a)*3.1);shake=0;phase='loose';roles();return
    }
    perfect=!lay&&!error
    shot.launch(error,{time:lay?.76:clamp(.84+range*.052,.95,1.32),side:(Math.random()<.5?-1:1)*(.2+Math.random()*.7)})
    if(!p.i)pad.info(lay?'上篮':perfect?'出手完美':`${error>0?'松手晚了':'松手早了'}${guard>.45?' · 有人干扰':''}`)
    roles()
  }
  let value=2,perfect=false
  const stats={shots:[0,0],made:[0,0],late:[0,0],steals:[0,0]}
  function basket(label){
    made=label!=='未中'
    if(!made){phase='loose';pad.info('没进，抢篮板');return}
    stats.made[shooter]++;points[shooter]+=value;streak=shooter?0:streak+1
    if(!shooter)bonus+=(value===3?3:0)+(perfect?2:0)
    phase='point';age=0;over=points[shooter]>=target?shooter:null
    pad.shout(shooter?`${npcName} ${value} 分`:value===3?'三分！':label==='空心命中'?'空心入网！':'进了！',!shooter&&streak>2?`连进 ${streak} 球`:'',shooter?'bad':'good')
    theirs=shooter?theirs+1:0;if(over==null){if(shooter)tease(theirs>1?1:.45);else if(streak>1)tease(.5,'grudge')}
    chime(shooter?277:660,.22,.09,shooter?185:990);score()
  }

  // -------------------------------------------------------------- opponent
  function think(dt){
    const q=level(),o=players[owner??0]
    if(it.react>0){it.react-=dt;if(it.react<=0&&it.leap){it.leap=false;jump(it)}}
    if(phase==='air'||phase==='loose')return chase(it,dt,5.0+.8*q)
    if(owner===1)return attack(dt,q)
    // On defence: a step behind what the ball does, closer near the basket.
    const d=Math.hypot(rim-me.x,me.z),spot=guardSpot(me,rim,d>7.5?1.75:d>4?1.25:.95)
    it.lag??={x:it.x,z:it.z};const lag=1/(.09+.16*(1-q));it.lag.x=damp(it.lag.x,spot.x,lag,dt);it.lag.z=damp(it.lag.z,spot.z,lag,dt)
    steer(it,it.lag,(me.burst>0?4.1:4.4)+.7*q,dt)
    if(me.act==='shot'&&!it.leap&&!(it.react>0)&&me.at<dt*1.5&&distance(me,it)<2.2){it.react=.17+.22*(1-q)+Math.random()*.16;it.leap=Math.random()<.55+.4*q}
    if(me.act==='layup'&&!it.leap&&me.at<dt*1.5&&distance(me,it)<2){it.react=.12+.2*(1-q)*Math.random();it.leap=Math.random()<.35+.5*q}
    if(!me.act&&distance(me,it)<1.2&&Math.random()<dt*(.16+.45*q)*(Math.hypot(me.vx,me.vz)<.6?2:1))poke(it)
  }
  function attack(dt,q){
    const d=Math.hypot(rim-it.x,it.z),gap=distance(it,me)
    if(it.act)return
    if(!clear){
      const l=Math.max(.01,d);return steer(it,{x:rim-(rim-it.x)/l*7.4,z:it.z/l*7.4},3.9,dt)
    }
    plan??={kind:'probe',age:0,for:.5+Math.random()*1.1,side:Math.random()<.5?-1:1}
    plan.age+=dt
    const inFront=contest(it,me,rim,.3)
    if(plan.kind==='probe'){
      steer(it,{x:rim-6.6+.7*Math.sin(time*1.7),z:clamp(it.z+plan.side*1.5,-4.5,4.5)},2.3,dt)
      if(gap>2.4&&d<7.6&&Math.random()<dt*(1+q))return begin(it)
      if(plan.age>plan.for){if(gap<1.8&&Math.random()<.45)crossover(it);plan={kind:'drive',age:0,for:1.6+Math.random(),side:me.z>it.z?-1:1,pull:Math.random()<.42?2.6+Math.random()*2:0}}
    }else{
      if(it.energy>.5&&plan.age>.1&&Math.random()<dt*2.2)dash(it)
      // Around the defender first, then straight at the rim.
      const beside=gap<2.2&&me.x>it.x-.2?1.25*plan.side:0
      steer(it,{x:rim-.35,z:me.z*(beside?1:0)+beside},4.0+.7*q,dt)
      if(d<2.9&&inFront<.8||d<1.5)return begin(it)
      if(me.stun>.1&&it.energy>.3&&!it.burst)dash(it)
      if(plan.pull&&d<plan.pull+1.6&&d>2.6&&inFront<.55)return begin(it)
      if(plan.age>plan.for){if(inFront<.5||clock<4)return begin(it);plan=null}
    }
    if(clock<2.2&&!it.act)begin(it)
  }
  function chase(p,dt,speed){
    // Go where the ball comes down.
    const b=ball.position,v=shot.velocity,h=b.y-1.5,t=h>0?(v.y+Math.sqrt(Math.max(0,v.y*v.y+19.62*h)))/9.81:0
    const goal=phase==='air'?{x:clamp(rim-1.3-range*.08,court.left,rim-.6),z:players[shooter].z*.18+(p.i?.35:-.35)}:{x:b.x+v.x*t,z:b.z+v.z*t}
    steer(p,goal,speed,dt)
    if(p.i&&phase==='loose'&&b.y>2&&b.y<2.75&&Math.hypot(b.x-p.x,b.z-p.z)<.9&&Math.random()<dt*(3+6*level()))jump(p)
    return goal
  }
  function steer(p,goal,speed,dt){
    const x=goal.x-p.x,z=goal.z-p.z,d=Math.hypot(x,z),want=Math.min(speed,d*6);push(p,d>.03?x/d*want:0,d>.03?z/d*want:0,dt)
  }
  function push(p,vx,vz,dt){
    if(p.stun>0){vx*=.12;vz=vz*.12+(p.slide??0)*1.3}
    if(hopOf(p)>0)return
    const x=vx-p.vx,z=vz-p.vz,l=Math.hypot(x,z)||1,k=Math.min(1,(p.burst>0||p.low?34:23)*dt/l);p.vx+=x*k;p.vz+=z*k
  }

  // --------------------------------------------------------------- one step
  function control(dt){
    const a=pad.stick,on=Math.hypot(a.x,a.z)>.12,shuffle=owner===1&&pad.held('soft')
    me.low=shuffle
    if(phase==='check')for(const p of players)steer(p,p.goal,4.6,dt)
    else if(phase==='point')for(const p of players)push(p,0,0,dt)
    else{
      if(!me.act){
        const speed=me.burst>0?6.5:owner===0?(clear?4.5:4.7):shuffle?4.3:5.1
        // The camera looks along +X: up on the stick is towards the basket.
        if(me.cross>0&&me.shift)push(me,me.shift.x*4,me.shift.z*5.6,dt)
        else if(shuffle&&pad.touch){
          const spot=guardSpot(it,rim,1.02);steer(me,{x:spot.x-a.z*.5,z:spot.z+a.x*.7},speed,dt)
        }else if(on)push(me,-a.z*speed,a.x*speed,dt)
        // On a touch screen the feet help with rebounds and marking.
        else if(phase==='loose'&&pad.touch)chase(me,dt,3.3)
        else if(owner===1&&phase==='live'&&pad.touch)steer(me,guardSpot(it,rim,1.5),2.5,dt)
        else push(me,0,0,dt)
      }
      think(dt)
    }
    for(const p of players){
      for(const k of ['burst','stun','cool','cross','poke'])p[k]=Math.max(0,(p[k]||0)-dt)
      p.energy=Math.min(1,p.energy+dt*.17)
      if(p.act==='shot'||p.act==='fake'){p.vx=damp(p.vx,0,9,dt);p.vz=damp(p.vz,0,9,dt)}
      if(p.act==='layup'){
        const u=smoothstep(p.at,0,.46);p.x=lerp(p.from.x,p.to.x,u);p.z=lerp(p.from.z,p.to.z,u)
      }else{p.x+=p.vx*dt;p.z+=p.vz*dt}
      if(p.act){
        p.at+=dt;if(p.down)p.held+=dt
        if(p.act==='fake'&&p.at>.24)p.act=''
        if(p.act==='shot'){
          if(p.i&&!p.sent&&p.held>=p.aimed){p.sent=true;p.down=false}
          if(p.down&&p.held>.72){p.down=false;p.sent=true}
          if(owner===p.i){
            // The jump begins as the arms rise.
            if(p.hop<time-1&&p.at>.24)p.hop=time
            if(p.at>=launchAt&&p.sent)launch(p)
          }else if(p.at>1.2)p.act=''
        }
        if(p.act==='layup'){if(owner===p.i&&p.at>=.40)launch(p);else if(p.at>.95){p.act='';p.vx=p.vz=0}}
      }
    }
    if(it.act==='shot'&&it.at<=dt){
      const q=level(),r=Math.hypot(rim-it.x,it.z);it.aimed=ideal;it.error=(Math.random()<.62+.24*q-.045*Math.max(0,r-4)?0:(Math.random()<.5?-1:1)*(.10+.12*Math.random()))
    }
    // Bodies meet. A set defender holds his ground.
    if(phase!=='check'){
      const o=owner??-1,hit=separate(me,it,o===0?.82:o===1?.18:.5)
      if(hit>.004&&o>=0&&!players[o].act){players[o].vx*=1-6*dt;players[o].vz*=1-6*dt}
    }
    for(const p of players)keepIn(p)
    // Possession rules
    if(phase==='live'){
      const p=players[owner]
      if(!clear&&Math.hypot(rim-p.x,p.z)>6.9){clear=true;clock=shotClock;pad.info(owner?'':'可以进攻了')}
      if(!p.act||p.act==='fake')clock-=dt
      if(clock<=0&&!(p.act==='shot'||p.act==='layup')){stats.late[owner]++;pad.shout('进攻超时','','bad');phase='turn';age=0}
      if(!owner&&clear&&clock<5.05&&!p.act)pad.info(`还剩 ${Math.ceil(clock)} 秒`)
    }
  }
  function physics(dt){
    if(phase!=='air'&&phase!=='loose'&&phase!=='point')return
    for(let left=dt;left>1e-6;){
      const h=Math.min(left,1/240),label=shot.step(h);left-=h
      if(label&&phase==='air')basket(label)
    }
    const b=ball.position
    if(phase==='loose'||phase==='air'&&age>1.2){
      if(b.x>14.6||b.x<-.8||Math.abs(b.z)>7.9){pad.info('球出界');phase='turn';age=0;owner=start;return}
      let best=null
      for(const p of players){
        const d=Math.hypot(b.x-p.x,b.z-p.z)
        if(d<.62&&b.y<reachOf(p)+.12&&!(p.act&&p.act!=='fake')&&(!best||d-hopOf(p)*.4<best.d))best={p,d:d-hopOf(p)*.4}
      }
      if(best){if(!best.p.i&&best.p.i!==start)pad.info('篮板到手');take(best.p,true)}
    }
  }
  function update(t,dt){
    if(dt>0){
      time+=dt;age+=dt;shake+=dt
      if(phase==='check'&&age>1.05){phase='live';pad.info('')}
      control(dt);physics(dt)
      if(phase==='turn'&&age>1.1)check(1-start)
      if(phase==='point'){shot.swish(age);if(age>1.55){if(over!=null)return finish();check(1-shooter)}}
      if(!told&&age>6){told='1'}
      if(phase==='live'&&clock<shotClock-5)pad.hint('')
      live=true
    }
    draw(t,dt);pad.show(live)
    return {phase,free:true,score:'',stat:'',cue:'',buttons:[]}
  }
  function finish(){
    live=false;pad.show(false);show.start();const won=over===0
    if(won)memory?.set('court:basket:wins',(memory.get('court:basket:wins')||0)+1)
    return {result:{won,score:points[0]*5+bonus+(won?20:0),summary:`你 ${points[0]} : ${points[1]} ${npcName} · 抢断 ${stolen} · 盖帽 ${blocked}`}}
  }

  // ---------------------------------------------------------------- picture
  const point=new T.Vector3(),pole=new T.Vector3(),down=new T.Vector3(0,-1,0),thumb=new T.Vector3(),screen=new T.Vector3(),local=(p,x,y,z,out)=>{p.body.root.localToWorld(out.set(x,y,z));return out}
  function dribble(p,dt){
    // A bounce starts and ends in the palm. The hand rides on top of the ball.
    const speed=Math.hypot(p.vx,p.vz),before=p.beat
    p.beat=(p.beat+dt*(1.55+.16*speed+(p.cross>0?.8:0)))%1
    if(before<.45&&p.beat>=.45)chime(118,.07,.055,52)
    const u=p.beat,low=size+floor,high=.96-.16*Math.min(1,speed/5),y=u<.45?high-(high-low)*Math.pow(u/.45,1.5):u<.9?low+(high-low)*(1-Math.pow(1-(u-.45)/.45,1.7)):high
    p.side=damp(p.side??1,p.hand,p.cross>0?9:14,dt)
    local(p,.33*p.side,0,-.30-.05*Math.min(4,speed),point);ball.position.set(point.x,y+floor,point.z);ball.rotation.z-=dt*(4+speed)
    const k=p.side>0?'R':'L',s=p.side>0?1:-1,top=Math.max(y+size*.95,high-.10*Math.sin(Math.PI*Math.min(1,u/.9)))
    point.y=top+floor+.03;point.addScaledVector(thumb.set(0,0,1).applyQuaternion(p.body.root.quaternion),.10)
    p.body.reach(k,point,pole.set(s*.7,-.3,.9).applyQuaternion(p.body.root.quaternion))
    p.body.palm(k,thumb.set(-s,0,0).applyQuaternion(p.body.root.quaternion),point.set(0,-.18,-1).applyQuaternion(p.body.root.quaternion).normalize())
    // The free arm shields.
    local(p,-.34*s,1.08,-.38,point);p.body.reach(k==='R'?'L':'R',point,pole.set(-s*.9,-.6,.3).applyQuaternion(p.body.root.quaternion))
  }
  function draw(t,dt){
    if(show.on){
      const star=over===0?me:it,other=players[1-star.i];feet.visible=drop.visible=false;pad.meter(null)
      other.body.root.position.set(rim-3,floor,5.5);other.body.root.updateMatrixWorld(true)
      // The ball rests on the hip.
      show.draw(t,star.body,rim-4.6,floor,0,-Math.PI/2,!star.i,(at,bend)=>{
        ball.position.copy(at(.33,.98,-.03));star.body.reach('R',at(.40,1.0,-.12),bend(.9,.1,.5));star.body.palm('R',bend(0,.3,-1),new T.Vector3(-.2,-1,0).applyQuaternion(star.body.root.quaternion).normalize())
      });star.body.fist(0);return
    }
    feet.visible=true
    for(const p of players){
      const other=players[1-p.i],{root}=p.body,speed=Math.hypot(p.vx,p.vz),hop=hopOf(p)
      let face=owner===p.i||p.act?toRim(p):owner===other.i?Math.atan2(other.x-p.x,-(other.z-p.z)):Math.atan2(ball.position.x-p.x,-(ball.position.z-p.z))
      if(owner===p.i&&!p.act&&speed>2.4)face=Math.atan2(p.vx,-p.vz)
      const turn=Math.atan2(Math.sin(face-p.heading),Math.cos(face-p.heading));p.heading+=turn*(1-Math.exp(-(p.act?16:10)*(dt||.016)))
      root.position.set(p.x,floor+hop,p.z)
      if(p.act==='shot'||p.act==='fake'){
        const u=p.act==='fake'?.36*Math.sin(Math.PI*clamp(p.at/.24,0,1)):owner===p.i?Math.min(p.at,launchAt):p.at
        root.rotation.y=-p.heading;root.updateMatrixWorld(true);shoots[p.i](t,u,held)
        root.updateMatrixWorld(true);p.body.fist(0)
        if(owner===p.i)ball.position.copy(held)
        continue
      }
      const sliding=owner!==p.i&&phase!=='point',laying=p.act==='layup'
      p.body.move(t,dt,laying?0:p.vx,laying?0:p.vz,p.heading,{lean:owner===p.i?-.16:sliding&&phase!=='loose'?-.18:-.05,lift:0})
      if(laying){
        const up=smoothstep(p.at,.08,.40),out=smoothstep(p.at,.40,.62);local(p,.16-.04*up,1.12+1.02*up-.5*out,-.36-.10*up,point)
        if(owner===p.i)ball.position.copy(point).y+=.10
        p.body.reach('R',point,pole.set(.6,-.8,-.2).applyQuaternion(root.quaternion))
        local(p,-.12-.18*up,1.12+.35*up-.3*out,-.36,point);p.body.reach('L',point,pole.set(-.7,-.8,.1).applyQuaternion(root.quaternion))
      }else if(owner===p.i)dribble(p,dt)
      else if(hop>0){
        const up=smoothstep(hop,0,.2);for(const [k,s] of [['R',1],['L',-1]]){local(p,.12*s+.10*s*(1-up),1.2+.92*up,-.34,point);p.body.reach(k,point,pole.set(s*.8,-.3,.4).applyQuaternion(root.quaternion))}
      }else if(owner===other.i&&distance(p,other)<4){
        const lunge=smoothstep(p.poke||0,0,.16);for(const [k,s] of [['R',1],['L',-1]]){local(p,s*(.52-(s>0?.34*lunge:0)),1.12-(s>0?.22*lunge:0),-.34-(s>0?.26*lunge:0),point);p.body.reach(k,point,pole.set(s*.6,-1,.3).applyQuaternion(root.quaternion))}
      }
      p.body.fist(0);root.updateMatrixWorld(true)
    }
    feet.position.set(me.x,floor+.012,me.z);feet.material.color.setHex(owner===0?0xffd257:0x7be0ad)
    drop.visible=phase==='loose';if(drop.visible){
      const b=ball.position,v=shot.velocity,h=Math.max(0,b.y-size-floor),s=(v.y+Math.sqrt(Math.max(0,v.y*v.y+19.62*h)))/9.81;drop.position.set(b.x+v.x*s,floor+.012,b.z+v.z*s)
    }
    // Camera behind the player, always towards the basket.
    const narrow=smoothstep(1.2-camera.aspect,0,.7),wantX=clamp(Math.min(me.x,it.x+1.2)-4.75-narrow*1.1,-2,7),wantZ=clamp(me.z*.86,-5.6,5.6)
    const first=!dt&&!live;eyeX=first?wantX:damp(eyeX,wantX,3.6,dt);eyeZ=first?wantZ:damp(eyeZ,wantZ,3.6,dt)
    const jolt=shake<.25?.04*Math.sin(shake*70)*(1-shake/.25):0
    camera.position.set(eyeX,2.9+narrow*.5+jolt,eyeZ);camera.lookAt(eyeX+7.2,1.28,lerp(eyeZ,0,.5))
    const fov=51+narrow*18;if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
    camera.updateMatrixWorld()
    if(me.act==='shot'&&owner===0&&me.held>.05&&live){
      const [a,b]=zone(Math.hypot(rim-me.x,me.z),contest(me,it,rim,hopOf(it))),full=.66
      screen.set(me.x,1.55,me.z+.62).project(camera);pad.meter(clamp(me.held/full,0,1),a/full,b/full,(screen.x*.5+.5)*innerWidth,(.5-screen.y*.5)*innerHeight+30)
    }else pad.meter(null)
    pad.lit('shoot',owner===1&&it.act==='shot'&&it.at<.42||phase==='loose'&&ball.position.y<2.9&&Math.hypot(ball.position.x-me.x,ball.position.z-me.z)<1)
  }
  const held=new T.Vector3()
  function dispose(){
    pad.dispose();shot.swish(0);for(const p of players)p.body.dispose()
    foe.root.removeFromParent();ball.removeFromParent();ball.geometry.dispose();ball.material.map.dispose();ball.material.dispose()
    for(const m of [feet,drop]){m.removeFromParent();m.geometry.dispose();m.material.dispose()}
  }
  return {reset,press:()=>{},update,dispose,free:true,say:words=>pad.say(npcName,words),get view(){return {phase,me,it,owner,points,clock,clear,ball,pad,shooter,stats}}}
}
