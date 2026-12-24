// Water fight on the infield of the running track: four against four, first person.
import * as T from 'three'
import {part} from '../../actors/avatar/avatar-mesh.js'
import {taunt} from '../../narrative/events/taunts.js'
import {student} from '../../actors/player/people.js'
import {ground,trackPoint,stadium} from '../../world/map/layout.js'
import {sparks} from './mission-scene.js'
import {elevate,entry,fall,hidden,pushOut,reward} from './water-rules.js'

const goal=12,length=120
const teams=[{name:'蓝队',shirt:0x3f8fd6,css:'#5ab4ff'},{name:'橙队',shirt:0xf08a34,css:'#ffa14a'}]
const crew=[['陆屿','沈星','李曼'],['阿飞','程橙','小麦','徐朗']]
const field={w:21,l:31}
// Bunkers in field coordinates: across, along, width, depth, height.
const layout=[[0,0,4.6,1.1,1.45],[-9,4,1.2,3.4,1.45],[9,-4,1.2,3.4,1.45],[-7,-10,3.2,1.1,1.45],[7,10,3.2,1.1,1.45],
  [5.5,-14,1.2,1.2,1.45],[-5.5,14,1.2,1.2,1.45],[-14,-15,2.6,1.1,1.45],[14,15,2.6,1.1,1.45],[14,-9,1.2,1.2,1.45],[-14,9,1.2,1.2,1.45],[0,-20,4,1.1,.85],[0,20,4,1.1,.85]]

const bunkerArt=(w,d,h,color)=>({block,line})=>{
  // Inflatable bolsters, one row on top of the other
  const rows=Math.round(h/.4)
  for(let i=0;i<rows;i++){
    const y=(i+.5)*h/rows,r=h/rows/2+.012,c=i%2?0xf5f1e4:color
    if(w>=d)for(const z of d>.9?[-d/2+r,d/2-r]:[0])line(c,[-w/2+r,y,z],[w/2-r,y,z],r,r,12)
    else for(const x of w>.9?[-w/2+r,w/2-r]:[0])line(c,[x,y,-d/2+r],[x,y,d/2-r],r,r,12)
  }
  block(color,0,h/2,0,Math.max(.1,w-.34),h*.96,Math.max(.1,d-.34),.05)
}
export const gunArt=color=>({block,line})=>{
  line(color,[0,0,.05],[0,0,-.34],.042,.036,20);line(0xf7f3e6,[0,0,-.34],[0,0,-.46],.022,.017,10);line(0xf5c84c,[0,0,-.455],[0,0,-.48],.024,.024,10)
  line(0x9ed8f2,[0,.082,.05],[0,.082,-.17],.05,.05,24);line(0xd3f0fb,[0,.082,-.03],[0,.082,-.08],.0515,.0515,24);line(0xf5c84c,[0,.082,-.165],[0,.082,-.2],.05,.03,24);line(0xf5c84c,[0,.082,.075],[0,.082,.045],.03,.051,24)
  line(0xf7f3e6,[0,-.062,-.13],[0,-.062,-.27],.031,.031,12)
  block(color,0,-.085,.075,.045,.15,.062,.014,[.32,0,0]);block(0x2c3a44,0,-.035,.02,.028,.05,.075,.008)
}

// Bind rotations of the arms, read back from the skeleton of a nearby person.
function armRest(model){
  let skin
  model?.traverse(o=>{if(!skin&&o.isSkinnedMesh)skin=o})
  if(!skin)return undefined
  const {bones,boneInverses}=skin.skeleton,q=new T.Quaternion(),p=new T.Vector3(),s=new T.Vector3()
  const bound=bone=>{const i=bones.indexOf(bone);boneInverses[i].clone().invert().decompose(p,q,s);return q.clone()}
  return [['LArm',.86],['LForearm',.62],['RArm',.34],['RForearm',1.32]].map(([name,bend])=>{
    const bone=model.getObjectByName(name);return [bone,bound(bone.parent).invert().multiply(bound(bone)),bend]
  })
}

export function waterFight(kit){
  const {scene,state,camera,api,ui,memory=state.memory}=kit
  let water
  const world=(u,v)=>{const [x,z]=trackPoint(u,v);return {x,z}}
  function begin(){
    if(!kit.available('水枪大战'))return
    if(state.raining&&state.weather>2)return ui.notice('雨太大了，场地积水，等雨小一点再来。')
    kit.phone.close()
    const pump=kit.gear.has('pump'),power=pump?29:24,tankSize=pump?180:120
    const before={first:state.first,crowd:state.crowdDensity,traffic:state.trafficDensity,fov:camera.fov}
    const home=[world(0,-26),world(0,26)],yaw=stadium.yaw
    api.travel({...home[0],yaw:Math.atan2(home[1].x-home[0].x,home[0].z-home[1].z),pitch:0,field:true})
    api.changeMode('walk')
    state.crowdDensity=0;state.trafficDensity=0;state.first=true;state.pose=null
    document.body.classList.add('fps')
    water??=sparks(scene,2200,.27,false);water.mesh.material.opacity=1

    const root=new T.Group();root.name='WaterFight';scene.add(root)
    const boxes=layout.map(([u,v,w,d,h],i)=>{
      const at=world(u,v),color=v<-4?teams[0].shirt:v>4?teams[1].shirt:0xf5c84c
      const mesh=part(root,`water:bunker:${w}:${d}:${h}:${color}`,bunkerArt(w,d,h,color))
      mesh.position.set(at.x,ground(at.x,at.z),at.z);mesh.rotation.y=-yaw;mesh.castShadow=mesh.receiveShadow=true
      return {...at,w,d,h,yaw,u,v}
    })
    const taps=[world(-6,-24),world(6,24),world(-17,0),world(17,0)]
    for(const at of taps){
      const mesh=part(root,'water:barrel',({line,block})=>{
        line(0x2f86c9,[0,0,0],[0,.82,0],.4,.42,20);line(0xe9f4f8,[0,.8,0],[0,.86,0],.44,.44,20);line(0x7fd0ee,[0,.855,0],[0,.872,0],.38,.38,20)
        block(0xf5c84c,0,.45,-.41,.3,.2,.03,.02)
      });mesh.position.set(at.x,ground(at.x,at.z),at.z)
    }
    const lines=part(root,'water:lines',({block})=>{
      for(const s of [-1,1]){block(0xffffff,0,.012,s*field.l,field.w*2+.12,.012,.12,.001);block(0xffffff,s*field.w,.012,0,.12,.012,field.l*2,.001)}
    });{const c=world(0,0);lines.position.set(c.x,ground(c.x,c.z)+.03,c.z);lines.rotation.y=-yaw}

    // The gun in the player's hands lives in front of the camera.
    const hands=new T.Group(),gun=part(hands,'water:gun:0',gunArt(teams[0].shirt))
    gun.position.set(.2,-.19,-.5);gun.rotation.set(.02,.06,0);gun.castShadow=false
    const palm=part(hands,'water:hands',({egg,line})=>{
      egg(0xf0c3a2,.194,-.262,-.34,.036,.05,.042);line(0xf0c3a2,[.205,-.29,-.31],[.30,-.44,-.02],.034,.046,10);line(0xf5f0e2,[.262,-.375,-.13],[.32,-.47,.04],.05,.062,12)
      egg(0xf0c3a2,.176,-.243,-.62,.042,.036,.05);line(0xf0c3a2,[.155,-.265,-.60],[-.10,-.46,-.24],.032,.045,10);line(0xf5f0e2,[-.035,-.4,-.33],[-.15,-.5,-.17],.05,.062,12)
    });palm.castShadow=false
    // Held at arm's length, but drawn smaller so that it never hides the field.
    hands.scale.setScalar(.78);camera.add(hands);scene.add(camera)

    // -------------------------------------------------------------- the players
    const muzzle=new T.Vector3(),aim=new T.Vector3(),shots=[]
    const me={team:0,name:'你',p:state.pos,wet:0,out:0,safe:3,tank:tankSize,score:0,player:true,since:9}
    const bots=[]
    for(const team of [0,1])for(const [i,name] of crew[team].entries()){
      const v=[1,2,0,3][i]+team*2,npc=student(scene,teams[team].shirt,0x345976,false,v)
      npc.root.name='WaterFighter'
      const weapon=part(npc.root,'water:gun:'+team,gunArt(teams[team].shirt));weapon.scale.setScalar(1.15)
      const at=world((i-1)*4.5+(team?-2:2),(team?1:-1)*(24+i%2*2))
      npc.root.position.set(at.x,ground(at.x,at.z),at.z);npc.root.rotation.y=team?-yaw:-yaw+Math.PI
      bots.push({team,name,npc,weapon,p:npc.root.position,wet:0,out:0,safe:3,tank:60,score:0,speed:0,phase:i,goal:null,think:Math.random(),fire:0,heading:team?yaw+Math.PI:yaw,
        skill:(team?.72:.98)+.22*Math.random(),since:9,at:null})
    }
    const all=[me,...bots],score=[0,0]
    let time=length,phase='count',timer=3.5,spoken=4,firing=false,cool=0,balloonAt=-9,recoil=0,over=false,lastEmpty=-9,clock=0

    function soak(target,amount,by){
      if(target.out>0||target.safe>0||target.team===by.team||phase!=='run')return
      target.wet+=amount;target.since=0
      if(target.player){overlay.style.opacity=Math.min(1,target.wet/90);if(Math.random()<.4)ui.chime(240,.06,.05,180)}
      else if(by.player){mark.classList.remove('hit');void mark.offsetWidth;mark.classList.add('hit');ui.chime(1240,.03,.05)}
      if(target.wet<100)return
      target.out=4;score[by.team]++;by.score++
      if(by.player){kit.call('淋透了！',target.name,1);ui.chime(1319,.3,.1)}
      else if(target.player){kit.call('你被淋透了',`${by.name} 干的 · 4 秒后回到场上`,2);ui.chime(300,.3,.1);state.hold=true}
      kit.pop(target.p.x,target.p.y+1.2,target.p.z,[0x9fdcff,0xffffff])
    }
    function shoot(by,x,y,z,dir,v,spread){
      dir.x+=(Math.random()-.5)*spread;dir.y+=(Math.random()-.5)*spread;dir.z+=(Math.random()-.5)*spread;dir.normalize()
      shots.push({by,x,y,z,vx:dir.x*v,vy:dir.y*v,vz:dir.z*v,life:1.5})
      for(let i=0;i<6;i++)water.emit(x+dir.x*i*.2,y+dir.y*i*.2,z+dir.z*i*.2,dir.x*v+(Math.random()-.5)*.8,dir.y*v+(Math.random()-.5)*.8,dir.z*v+(Math.random()-.5)*.8,i%3?0xe2f6ff:0x9adcfb,.95,fall)
    }
    function splash(x,y,z,n=5){for(let i=0;i<n;i++)water.emit(x,y,z,(Math.random()-.5)*3,1+Math.random()*2.4,(Math.random()-.5)*3,0xd6f1ff,.42,fall)}
    function fly(dt){
      for(let i=shots.length-1;i>=0;i--){
        const s=shots[i],ax=s.x,az=s.z,ay=s.y
        // The same drag as the drawn drops, so what you see is what hits.
        const drag=Math.exp(-1.1*dt);s.vx*=drag;s.vz*=drag;s.vy=s.vy*drag-fall*dt
        s.x+=s.vx*dt;s.y+=s.vy*dt;s.z+=s.vz*dt;s.life-=dt
        let stop=s.life<=0,hit=null
        const floor=ground(s.x,s.z)
        if(s.y<floor+.03){stop=true;if(!s.bomb)splash(s.x,floor+.05,s.z,3)}
        for(const b of boxes){const k=entry(b,ax,az,s.x,s.z,.04);if(k!=null&&ay+(s.y-ay)*k<floor+b.h){stop=true;splash(ax+(s.x-ax)*k,ay+(s.y-ay)*k,az+(s.z-az)*k,s.bomb?0:4);break}}
        if(!stop||s.bomb)for(const target of all){
          if(target===s.by||target.out>0||target.team===s.by.team)continue
          const p=target.p,dx=s.x-ax,dz=s.z-az,len=dx*dx+dz*dz||1e-6,u=Math.max(0,Math.min(1,((p.x-ax)*dx+(p.z-az)*dz)/len))
          const near=Math.hypot(ax+dx*u-p.x,az+dz*u-p.z),h=ay+(s.y-ay)*u-p.y
          if(near<.4&&h>.1&&h<1.8){hit=target;stop=true;break}
        }
        if(!stop)continue
        shots.splice(i,1)
        if(s.bomb){
          for(let j=0;j<46;j++)splash(s.x,Math.max(floor+.1,s.y),s.z,1)
          ui.audio.event('thud',s);s.mesh.removeFromParent()
          for(const target of all){const r=Math.hypot(target.p.x-s.x,target.p.z-s.z);if(r<3)soak(target,62*(1-r/4.2),s.by)}
        }else if(hit){splash(s.x,s.y,s.z,4);soak(hit,s.by.player?11:8,s.by)}
      }
    }
    function throwBalloon(t){
      if(phase!=='run'||me.out>0||t-balloonAt<.7)return true
      if(!kit.gear.take('balloon')){ui.notice('水气球用完了，手机商城有卖。');return true}
      balloonAt=t;camera.getWorldDirection(aim);camera.getWorldPosition(muzzle);aim.y+=.22;aim.normalize()
      const mesh=part(root,'water:balloon',({egg})=>{egg(0xf4587a,0,0,0,.115,.135,.115);egg(0xf4587a,0,.14,0,.02,.02,.02)})
      shots.push({by:me,bomb:true,mesh,x:muzzle.x+aim.x*.5,y:muzzle.y+aim.y*.5,z:muzzle.z+aim.z*.5,vx:aim.x*14,vy:aim.y*14,vz:aim.z*14,life:4});ui.chime(520,.12,.08,820);hud();return true
    }

    // ---------------------------------------------------------------- the bots
    function think(b){
      b.think=1.2+Math.random()*1.6
      if(b.tank<10||b.wet>70&&Math.random()<.6){
        const tap=taps.reduce((a,c)=>Math.hypot(a.x-b.p.x,a.z-b.p.z)<Math.hypot(c.x-b.p.x,c.z-b.p.z)?a:c)
        b.goal={x:tap.x+(b.p.x>tap.x?.8:-.8),z:tap.z+.5};b.refill=true;b.think=5;return
      }
      b.refill=false
      const s=b.team?1:-1,push=(Math.random()*30-9)*-s       // how deep into the other half
      const cover=boxes.map(k=>({k,d:Math.abs(k.v-push)*.8+Math.abs(k.u)*.12+Math.random()*7+(all.some(o=>o!==b&&o.team===b.team&&Math.hypot(o.p.x-k.x,o.p.z-k.z)<3.4)?14:0)})).sort((a,c)=>a.d-c.d)[0].k
      const side=(Math.random()<.5?-1:1)*(cover.w/2*.8+Math.random()*.9),at=world(cover.u+side,cover.v+s*(cover.d/2+.75))
      b.goal=at
    }
    const eye={x:0,z:0}
    function drive(b,t,dt){
      const {npc,p}=b
      if(b.out>0){
        b.out-=dt;b.speed=0
        npc.animate(t,b.phase,0,false,0)
        if(b.out<=0){const at=world((Math.random()-.5)*16,(b.team?1:-1)*27);p.set(at.x,ground(at.x,at.z),at.z);b.wet=0;b.safe=2;b.tank=60;b.goal=null;b.think=0}
      }else{
        b.safe=Math.max(0,b.safe-dt);b.since+=dt;if(b.since>3.5)b.wet=Math.max(0,b.wet-9*dt)
        b.think-=dt
        if(b.think<=0)think(b)
        // Nearest opponent in the open
        let foe=null,range=17.5
        for(const o of all){
          if(o.team===b.team||o.out>0||o.safe>0)continue
          const d=Math.hypot(o.p.x-p.x,o.p.z-p.z)
          if(d<range&&!hidden(boxes,p,o.p)){foe=o;range=d}
        }
        let dx=0,dz=0,want=0
        if(b.goal){dx=b.goal.x-p.x;dz=b.goal.z-p.z;const d=Math.hypot(dx,dz);if(d>.5){dx/=d;dz/=d;want=foe&&!b.refill?2.1:4.3}else{b.goal=null;if(b.refill)b.think=Math.max(b.think,1.1)}}
        if(!b.goal&&taps.some(k=>Math.hypot(k.x-p.x,k.z-p.z)<1.7))b.tank=Math.min(60,b.tank+55*dt)
        if(phase!=='run')want=0
        b.speed+=Math.max(-9*dt,Math.min(6*dt,want-b.speed))
        if(b.speed>.05){p.x+=dx*b.speed*dt;p.z+=dz*b.speed*dt;b.phase+=b.speed*dt*2.2}
        for(const k of boxes)if(pushOut(k,p,.42)&&b.goal){p.x+=-dz*dt*1.6;p.z+=dx*dt*1.6}
        for(const o of all)if(o!==b&&!(o.out>0)){const a=p.x-o.p.x,c=p.z-o.p.z,d=Math.hypot(a,c);if(d<.75&&d>1e-4){p.x+=a/d*(.75-d)*.5;p.z+=c/d*(.75-d)*.5}}
        const look=foe&&!b.refill?Math.atan2(foe.p.x-p.x,p.z-foe.p.z):want?Math.atan2(dx,-dz):b.heading
        const turn=Math.atan2(Math.sin(look-b.heading),Math.cos(look-b.heading));b.heading+=Math.max(-6.5*dt,Math.min(6.5*dt,turn))
        npc.root.rotation.y=-b.heading;p.y=ground(p.x,p.z)
        npc.animate(t,b.phase,b.speed,false,0)
        b.fire-=dt
        if(foe&&phase==='run'&&b.tank>0&&Math.abs(turn)<.3&&b.fire<=0){
          // Short bursts, then a breath.
          b.burst=(b.burst||0)+1;b.fire=b.burst%9?.085:.55+Math.random()*.7;b.tank-=1
          const x=p.x+Math.sin(b.heading)*.62,z=p.z-Math.cos(b.heading)*.62,y=p.y+1.24
          const ty=foe.p.y+(foe.player?1.0:.98),v=20,error=(.055+range*.0016)/b.skill*(foe.player?1.6:1)
          const up=elevate(range*1.06,ty-y,v),a=Math.atan2(foe.p.x-x,z-foe.p.z)+(Math.random()-.5)*error*2
          aim.set(Math.sin(a)*Math.cos(up),Math.sin(up)+(Math.random()-.5)*error,-Math.cos(a)*Math.cos(up));shoot(b,x,y,z,aim,v,.02)
        }
      }
      const gap=Math.hypot(p.x-state.pos.x,p.z-state.pos.z)
      npc.detail(t,Math.min(gap,18))
      // Two hands on the gun, over whatever the walk does with the arms.
      const lowered=b.out>0,arms=b.arms??=armRest(npc.root.getObjectByName('CampusAvatar'))
      if(arms&&!lowered)for(const [bone,rest,bend] of arms){bone.quaternion.copy(rest);bone.rotateX(bend)}
      b.weapon.position.set(.09,lowered?.95:1.2,lowered?-.24:-.4);b.weapon.rotation.set(lowered?-1.1:.02,0,0)
      if(b.out>0&&Math.random()<dt*22)water.emit(p.x+(Math.random()-.5)*.4,p.y+1.5,p.z+(Math.random()-.5)*.4,0,0,0,0xbfe8ff,.5,fall)
    }

    // ------------------------------------------------------------------ screen
    const game=document.querySelector('#game'),canvas=document.querySelector('#scene')
    const layer=document.createElement('div');layer.id='fpsLayer'
    layer.innerHTML=`<div class="fp-wet"></div><div class="fp-mark"><i></i><i></i><i></i><i></i><b></b></div>
      <div class="fp-score"><b style="color:${teams[0].css}">0</b><span>${teams[0].name} · 先到 ${goal} 分 · ${teams[1].name}</span><b style="color:${teams[1].css}">0</b></div>
      <div class="fp-tank"><span>水量</span><i></i></div><p class="fp-hint"></p>
      <button class="fp-fire" aria-label="喷水">喷水</button><button class="fp-ball" aria-label="投水气球">水气球<em></em></button>`
    game.append(layer)
    const overlay=layer.querySelector('.fp-wet'),mark=layer.querySelector('.fp-mark'),marks=layer.querySelectorAll('.fp-score b'),gauge=layer.querySelector('.fp-tank i'),hint=layer.querySelector('.fp-hint')
    const button=layer.querySelector('.fp-fire'),ball=layer.querySelector('.fp-ball')
    function hud(){
      marks[0].textContent=score[0];marks[1].textContent=score[1]
      gauge.style.setProperty('--v',Math.max(0,me.tank/tankSize*100)+'%');layer.classList.toggle('dry',me.tank<=0)
      ball.querySelector('em').textContent=kit.gear.count('balloon');ball.hidden=!kit.touch()||!kit.gear.count('balloon')
      const locked=document.pointerLockElement===canvas
      hint.textContent=kit.touch()||locked?(me.tank<=0?'没水了！跑到蓝色水桶旁边补水':''):'点一下画面开始瞄准 · 左键喷水 · Q 或 G 投水气球 · Esc 放开鼠标'
    }
    const lock=()=>{if(!kit.touch()&&document.pointerLockElement!==canvas)canvas.requestPointerLock?.()?.catch?.(()=>{})}
    const listeners=[
      [canvas,'mousedown',e=>{if(e.button)return;lock();firing=true}],
      [window,'mouseup',()=>firing=false],
      [document,'mousemove',e=>{if(document.pointerLockElement===canvas)api.turn(e.movementX*.0022,e.movementY*.0022)}],
      [document,'pointerlockchange',()=>{if(document.pointerLockElement!==canvas)firing=false;hud()}],
      [window,'blur',()=>firing=false]
    ]
    for(const [node,type,fn] of listeners)node.addEventListener(type,fn)
    // The thumb that fires can also aim.
    let thumb=null
    button.onpointerdown=e=>{firing=true;thumb={id:e.pointerId,x:e.clientX,y:e.clientY};try{button.setPointerCapture(e.pointerId)}catch{}}
    button.onpointermove=e=>{if(thumb?.id!==e.pointerId)return;api.turn((e.clientX-thumb.x)*.0068,(e.clientY-thumb.y)*.005);thumb.x=e.clientX;thumb.y=e.clientY}
    button.onpointerup=button.onpointercancel=button.onlostpointercapture=()=>{firing=false;thumb=null}
    ball.onclick=()=>throwBalloon(clock)
    state.hold=true

    const mission={id:'water',icon:'Droplets',title:'水枪大战',color:0x7fd0ee,goal:null,fps:true,
      get goalLabel(){return me.out>0?'正在擦干…':`你淋透了 ${me.score} 人`},get clock(){return time},
      update(t,dt,speed){
        clock=t
        if(phase==='count'){
          timer-=dt;const n=Math.ceil(timer-.5)
          if(n<spoken&&n>=1){spoken=n;kit.call(String(n),'把橙队淋湿！',.9);ui.chime(520,.14,.1)}
          if(timer<=.5){phase='run';state.hold=false;kit.call('开始！','',.8);ui.chime(1040,.4,.12)}
        }else if(!over){time-=dt;if(time<=0||Math.max(...score)>=goal){finish();return}}
        const {pos}=state
        // Stay on the pitch and out of the bunkers.
        if(Math.hypot(pos.x-stadium.x,pos.z-stadium.z)>70||state.inside)return mission.cancel()
        for(const b of boxes)pushOut(b,pos,.42)
        const c=Math.cos(yaw),s=Math.sin(yaw),dx=pos.x-stadium.x,dz=pos.z-stadium.z,u=dx*c+dz*s,v=dz*c-dx*s
        const cu=Math.max(-field.w+.4,Math.min(field.w-.4,u)),cv=Math.max(-field.l+.4,Math.min(field.l-.4,v))
        if(cu!==u||cv!==v){const at=world(cu,cv);pos.x=at.x;pos.z=at.z}
        if(me.out>0){
          me.out-=dt
          if(me.out<=0){const at=world((Math.random()-.5)*10,-27);kit.place(at.x,at.z,Math.atan2(home[1].x-at.x,at.z-home[1].z));state.first=true;me.wet=0;me.safe=2;me.tank=tankSize;state.hold=false}
        }else{
          me.safe=Math.max(0,me.safe-dt);me.since+=dt;if(me.since>3.5)me.wet=Math.max(0,me.wet-9*dt)
          if(taps.some(k=>Math.hypot(k.x-pos.x,k.z-pos.z)<1.9)&&me.tank<tankSize){me.tank=Math.min(tankSize,me.tank+tankSize*.85*dt);if(Math.random()<dt*7)ui.chime(300+400*me.tank/tankSize,.05,.04)}
          cool-=dt
          if(firing&&phase==='run'&&cool<=0){
            if(me.tank>0){
              cool=.062;me.tank-=1;recoil=1
              camera.updateMatrixWorld();muzzle.set(.13,-.155,-.8).applyMatrix4(camera.matrixWorld)
              // The jet leaves the gun beside the eye and meets the crosshair at mid range.
              camera.getWorldDirection(aim)
              range+=(reach()-range)*.5
              const far=range,tx=camera.position.x+aim.x*far-muzzle.x,ty=camera.position.y+aim.y*far-muzzle.y+fall*far*far/(2*power*power)*(1+far*.045),tz=camera.position.z+aim.z*far-muzzle.z
              aim.set(tx,ty,tz).normalize();shoot(me,muzzle.x,muzzle.y,muzzle.z,aim,power,.016)
              if(Math.random()<.35)ui.audio.event('spray')
            }else if(t-lastEmpty>.6){lastEmpty=t;ui.chime(180,.05,.06)}
          }
          if(kit.touch()&&firing)assist(dt)
        }
        if(me.since>.3&&overlay.style.opacity!=='0')overlay.style.opacity=me.wet/90
        for(const b of bots)drive(b,t,dt)
        fly(dt);water.update(dt)
        for(const s of shots)if(s.bomb)s.mesh.position.set(s.x,s.y,s.z)
        recoil*=Math.exp(-14*dt)
        const bob=Math.min(1,speed/4)
        hands.position.set(.006*Math.sin(t*9)*bob,-.008*Math.abs(Math.sin(t*9))*bob-(me.out>0?.4:0),.02*recoil);hands.rotation.x=.01*Math.sin(t*1.7)+.03*recoil
        hud()
      },
      prompt:()=>null,
      key(code,t){
        if(code==='KeyQ'||code==='KeyG')return throwBalloon(t)
        return false
      },
      cancel(){end();ui.notice('已离开水枪大战。')},caught(){end()}}
    // Distance at which the jet should meet the crosshair: an opponent near it, else mid range.
    let range=11
    function reach(){
      let best=11,least=.11
      const flat=Math.hypot(aim.x,aim.z)||1e-6
      for(const b of bots){
        if(b.team===0||b.out>0)continue
        const dx=b.p.x-camera.position.x,dz=b.p.z-camera.position.z,d=Math.hypot(dx,dz)
        const off=Math.acos(Math.max(-1,Math.min(1,(dx*aim.x+dz*aim.z)/(d*flat))))
        if(off<Math.max(least,.6/d)&&d<19){least=off;best=Math.max(2.5,d)}
      }
      return best
    }
    // On touch screens the jet pulls a little towards an opponent near the crosshair.
    function assist(dt){
      let best=null,least=.13
      for(const b of bots){
        if(b.team===0||b.out>0||b.safe>0)continue
        const dx=b.p.x-state.pos.x,dz=b.p.z-state.pos.z,d=Math.hypot(dx,dz)
        if(d>15||hidden(boxes,state.pos,b.p))continue
        const off=Math.atan2(dx,-dz)-state.yaw,a=Math.atan2(Math.sin(off),Math.cos(off))
        if(Math.abs(a)<least){least=Math.abs(a);best=a}
      }
      if(best!=null)api.turn(best*Math.min(1,dt*5),0)
    }
    function end(){
      if(over)return
      over=true;firing=false;state.hold=false
      for(const [node,type,fn] of listeners)node.removeEventListener(type,fn)
      if(document.pointerLockElement===canvas)document.exitPointerLock()
      for(const b of bots)b.npc.root.removeFromParent()
      for(const s of shots)s.mesh?.removeFromParent()
      root.removeFromParent();hands.removeFromParent();camera.removeFromParent();layer.remove();water.mesh.visible=false
      document.body.classList.remove('fps')
      state.first=before.first;state.crowdDensity=before.crowd;state.trafficDensity=before.traffic
      kit.clear(mission)
    }
    function finish(){
      const [a,b]=score,money=reward(a,b)+me.score*6
      end();kit.account.earn('水枪大战',money)
      memory.set('water:plays',(memory.get('water:plays')||0)+1);if(a>b)memory.set('water:wins',(memory.get('water:wins')||0)+1)
      memory.set('water:best',Math.max(me.score,memory.get('water:best')||0))
      if(a>b)kit.celebrate();ui.chime(a>b?1319:660,.5,.12)
      const table=[...all].sort((x,y)=>y.score-x.score)
      ui.panel('water','Droplets',a>b?'蓝队赢了！':a===b?'打成平手':'橙队赢了',`<p class="speech">${a} : ${b}。${a>b?'橙队的衣服能拧出一桶水。':a===b?'两边都湿透了，谁也不服谁。':'衣服先晾着，下一场再讨回来。'}</p>${a<b?`<p class="mi-tease"><b>${table.find(p=>p.team===1).name}</b>${taunt('water',memory.get('water:plays')-(memory.get('water:wins')||0))}</p>`:''}
        <table class="mi-bill">${table.slice(0,5).map(p=>`<tr${p.player?' class="me"':''}><td>${p.name} · ${teams[p.team].name}</td><td>淋透 ${p.score} 人</td></tr>`).join('')}<tr><th>奖金</th><th>¥${money}</th></tr></table>
        <div class="foot">${ui.cmd('mi-stop','Check','去晒太阳')}${ui.cmd('mi-next','RotateCcw','再来一场',true)}</div>`)
      document.querySelector('#overlay').className='compact'
      document.querySelector('#mi-stop').onclick=ui.close
      document.querySelector('#mi-next').onclick=()=>{ui.close();begin()}
    }
    kit.begin(mission);hud();lock()
  }
  return {begin}
}
