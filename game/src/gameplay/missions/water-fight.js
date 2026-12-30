// First-person water fight on the open campus. Each side owns a starting bank.
import * as T from 'three'
import {Capsule} from 'three/addons/math/Capsule.js'
import {part} from '../../actors/avatar/avatar-mesh.js'
import {taunt} from '../../narrative/events/taunts.js'
import {student} from '../../actors/player/people.js'
import {ground,wet} from '../../world/map/layout.js'
import {accessible,routeBetween} from '../../world/map/routes.js'
import {spawnPool,spawnPoint,moveOnCampus,sight} from '../party/games/rifle-rules.js'
import {waterMap} from '../party/games/campus-maps.js'
import {sparks} from './mission-scene.js'
import {mouseLook} from '../interaction/mouse-look.js'
import {elevate,fall,reward} from './water-rules.js'

const goal=12,length=120
const teams=[{name:'蓝队',shirt:0x3f8fd6,css:'#5ab4ff'},{name:'橙队',shirt:0xf08a34,css:'#ffa14a'}]
const crew=[['陆屿','沈星','李曼'],['阿飞','程橙','小麦','徐朗']]
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
function shore(world,map,team,shared){
  const {ends}=map
  const [x,z]=ends[team],[u,v]=ends[1-team],len=Math.hypot(u-x,v-z),dx=(u-x)/len,dz=(v-z)/len
  const points=[],radius=map.id==='tower'?1.05:.39
  const body=new Capsule(new T.Vector3(),new T.Vector3(),radius),eye=new T.Ray()
  function add(a,b){
    const d=Math.hypot(a-x,b-z)
    if(d>29||d>=Math.hypot(a-u,b-v)||wet(a,b)||!accessible(a,b)||points.some(p=>Math.hypot(p.x-a,p.z-b)<2.3))return
    const y=ground(a,b)
    body.start.set(a,y+radius+.01,b);body.end.set(a,y+1.43,b)
    if(world.capsuleIntersect(body))return
    eye.origin.set(a,y+1.59,b);eye.direction.set(u-a,0,v-b).normalize()
    const hit=world.rayIntersect(eye)
    if(hit&&hit.distance<7)return
    points.push({x:a,y,z:b,d})
  }
  // Only the bridge needs an exact approach along the deck axis. Other maps
  // must inherit every exclusion of the shared campus spawn pool.
  if(map.id==='hong')for(const back of [7,4,10,1,14,18])for(const side of [0,-2.8,2.8])add(x-dx*back+dz*side,z-dz*back-dx*side)
  for(const p of shared)add(p.x,p.z)
  if(map.id!=='hong')points.sort((a,b)=>a.d-b.d)
  return points
}
export const gunArt=(_teamColor,first=false)=>({block,line})=>{
  const color=0x293655,graphite=0x1b2538,steel=0x71808e,trim=0x9da8b1
  line(color,[0,0,.05],[0,0,-.34],.042,.036,20);line(steel,[0,0,-.34],[0,0,-.46],.022,.017,10);line(trim,[0,0,-.455],[0,0,-.48],.024,.024,10)
  if(!first){
    line(0x7093a8,[0,.082,.05],[0,.082,-.17],.05,.05,16)
    line(0x96acb9,[0,.082,-.03],[0,.082,-.08],.0515,.0515,16)
  }
  line(trim,[0,.082,-.165],[0,.082,-.2],.05,.03,16);line(trim,[0,.082,.075],[0,.082,.045],.034,.052,16)
  line(steel,[0,-.062,-.13],[0,-.062,-.27],.031,.031,12)
  block(color,0,-.085,.075,.045,.15,.062,.014,[.32,0,0]);block(0x2c3a44,0,-.035,.02,.028,.05,.075,.008)
  if(!first)return
  block(steel,0,-.008,-.094,.112,.1,.315,.019)
  block(graphite,0,.032,-.077,.097,.03,.279,.009)
  for(const s of [-1,1]){
    block(color,s*.056,.004,-.1,.02,.078,.246,.008,[.08,0,0])
    block(steel,s*.055,-.03,-.058,.023,.018,.134,.003)
    line(graphite,[s*.047,.084,.054],[s*.047,.084,-.169],.006)
    for(let i=0;i<4;i++)block(graphite,s*.067,0,-.106-i*.026,.005,.043,.01,0,[-.45,0,0])
    for(const z of [.059,-.16])line(steel,[s*.052,.02,z],[s*.052,.082,z],.01)
  }
  for(const z of [-.23,-.29,-.36,-.421])line(graphite,[0,0,z],[0,0,z-.018],.045,.045,14)
  for(const z of [-.254,-.317,-.394])line(trim,[0,0,z],[0,0,z-.011],.04,.04,14)
  line(graphite,[0,.082,.076],[0,.082,.096],.03,.034,16)
  line(steel,[0,.082,.097],[0,.082,.101],.022,.022,16)
  for(let i=0;i<6;i++)block(0xb4bfc8,-.047,.086-i*.006,-.028,.007,.002,i%2?.017:.031)
}

function waterModel(hands){
  const casing=new T.MeshPhongMaterial({vertexColors:true,specular:0x363f4c,shininess:23})
  const clear=new T.MeshPhongMaterial({vertexColors:true,transparent:true,opacity:.24,depthWrite:false,shininess:72,specular:0xb0c1cb})
  const blue=new T.MeshLambertMaterial({vertexColors:true})
  const gun=part(hands,'water:held',gunArt(teams[0].shirt,true),casing)
  gun.name='Water blaster';gun.frustumCulled=false
  gun.position.set(.197,-.219,-.49);gun.rotation.set(.051,.1,0)
  const tank=part(gun,'water:reservoir',({line})=>line(0xb5c9d4,[0,.082,.052],[0,.082,-.17],.051,.051,20),clear)
  tank.name='Water reservoir'
  const liquid=part(gun,'water:fill',({line,block})=>{
    line(0x568bab,[0,0,.049],[0,0,-.167],.046,.046,16)
    block(0x93b6c8,0,.034,-.058,.058,.005,.211)
  },blue)
  liquid.name='Water level'
  const rail=part(gun,'water:lights',({block,line})=>{
    for(const s of [-1,1])block(0x414d62,s*.065,.022,-.064,.005,.008,.157,0,[.08,0,0])
    line(0x34435b,[0,.082,.101],[0,.082,.103],.015,.015,16)
    line(0x677482,[0,0,-.44],[0,0,-.455],.025,.025,12)
  },casing)
  for(const mesh of [gun,tank,liquid,rail])mesh.castShadow=mesh.receiveShadow=false
  return {gun,update(fill,kick){
    liquid.visible=fill>0;liquid.scale.y=fill;liquid.position.y=.036+.046*fill
    blue.color.setScalar(.97+kick*.05);rail.position.z=.003*kick
  },dispose(){casing.dispose();clear.dispose();blue.dispose()}}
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
  const {scene,state,camera,api,ui,world,memory=state.memory}=kit
  let water
  function begin(mapId='hong',seats=8){
    if(!kit.available('水枪大战'))return
    if(state.raining&&state.weather>2)return ui.notice('雨太大了，场地积水，等雨小一点再来。')
    const map=waterMap(mapId),{ends}=map,shared=spawnPool(world,map.id)
    const banks=ends.map((_,i)=>shore(world,map,i,shared))
    if(banks.some(pool=>pool.length<6))return ui.notice('该处暂时没有足够的安全出生点。')
    const perTeam=[2,4,6,8].includes(+seats)?+seats/2:4
    const start=banks[0][0],starts=[{pos:start}],taps=[]
    for(const pool of banks){
      const near=pool.find(p=>p.d<12&&distance(p,pool[0])>3.5)??pool[1]
      const far=pool.find(p=>p.d>=13&&distance(p,near)>8)??pool.at(-1)
      taps.push(near,far)
    }
    function spawn(team,others,previous){
      const pool=banks[team],free=pool.filter(p=>taps.every(t=>distance(t,p)>2)&&others.every(o=>distance(p,o.pos)>2.1)&&(!previous||distance(p,previous)>4))
      const close=free.filter(p=>p.d<16)
      return spawnPoint(!previous&&close.length?close:free.length?free:pool,others,Math.random,previous)
    }
    const face=(p,team)=>Math.atan2(ends[1-team][0]-p.x,p.z-ends[1-team][1])
    kit.phone.close()
    const pump=kit.gear.has('pump'),power=pump?29:24,tankSize=pump?180:120
    const before={first:state.first,crowd:state.crowdDensity,traffic:state.trafficDensity,fov:camera.fov}
    api.travel({...start,name:map.name,yaw:face(start,0),pitch:map.id==='hong'?-.064:0,field:true})
    api.changeMode('walk')
    state.crowdDensity=0;state.trafficDensity=0;state.first=true;state.pose=null
    document.body.classList.add('fps')
    water??=sparks(scene,2200,.27,false);water.mesh.material.opacity=1

    const root=new T.Group();root.name='WaterFight';scene.add(root)
    for(const at of taps){
      const mesh=part(root,'water:barrel',({line,block})=>{
        line(0x2f86c9,[0,0,0],[0,.82,0],.4,.42,20);line(0xe9f4f8,[0,.8,0],[0,.86,0],.44,.44,20);line(0x7fd0ee,[0,.855,0],[0,.872,0],.38,.38,20)
        block(0xf5c84c,0,.45,-.41,.3,.2,.03,.02)
      });mesh.position.set(at.x,ground(at.x,at.z),at.z)
    }

    // The gun in the player's hands lives in front of the camera.
    const hands=new T.Group(),model=waterModel(hands),{gun}=model
    const palm=part(hands,'water:hands',({egg,line})=>{
      egg(0xf0c3a2,.194,-.262,-.34,.036,.05,.042);line(0xf0c3a2,[.205,-.29,-.31],[.30,-.44,-.02],.034,.046,10);line(0xf5f0e2,[.262,-.375,-.13],[.32,-.47,.04],.05,.062,12)
      egg(0xf0c3a2,.176,-.243,-.62,.042,.036,.05);line(0xf0c3a2,[.155,-.265,-.60],[-.10,-.46,-.24],.032,.045,10);line(0xf5f0e2,[-.035,-.4,-.33],[-.15,-.5,-.17],.05,.062,12)
    });palm.castShadow=false
    // Held at arm's length, but drawn smaller so that it never hides the field.
    hands.scale.setScalar(.84);camera.add(hands);scene.add(camera)

    // -------------------------------------------------------------- the players
    const muzzle=new T.Vector3(),aim=new T.Vector3(),targetPoint=new T.Vector3(),shots=[]
    const me={team:0,name:'你',p:state.pos,wet:0,out:0,safe:3,tank:tankSize,score:0,player:true,since:9}
    const bots=[]
    for(const team of [0,1])for(const [i,name] of crew[team].slice(0,perTeam-1+team).entries()){
      const v=[1,2,0,3][i]+team*2,npc=student(scene,teams[team].shirt,0x345976,false,v)
      npc.root.name='WaterFighter'
      const weapon=part(npc.root,'water:gun:'+team,gunArt(teams[team].shirt));weapon.scale.setScalar(1.15)
      const at=spawn(team,starts),heading=face(at,team);starts.push({pos:at})
      npc.root.position.copy(at);npc.root.rotation.y=-heading
      bots.push({team,name,npc,weapon,p:npc.root.position,wet:0,out:0,safe:3,tank:60,score:0,speed:0,phase:i,goal:null,think:Math.random(),fire:0,heading,
        skill:(team?.72:.98)+.22*Math.random(),since:9,at:null})
    }
    const all=[me,...bots],score=[0,0]
    const nearestTap=p=>taps.reduce((a,b)=>distance(p,a)<distance(p,b)?a:b)
    function respawn(a){
      const at=spawn(a.team,all.filter(o=>o!==a&&o.out<=0).map(o=>({pos:o.p})),a.p)
      const heading=face(at,a.team)
      if(a.player){kit.place(at.x,at.z,heading);state.first=true;state.hold=false}
      else{a.p.copy(at);a.heading=heading;a.npc.root.rotation.y=-heading;a.goal=null;a.path=null;a.think=0;a.refill=false}
      a.wet=0;a.safe=2;a.tank=a.player?tankSize:60
    }
    let time=length,phase='count',timer=3.5,spoken=4,firing=false,cool=0,balloonAt=-9,recoil=0,over=false,lastEmpty=-9,clock=0
    let tap=false,balloon=false,thumb=null

    function soak(target,amount,by){
      if(target.out>0||target.safe>0||target.team===by.team||phase!=='run')return
      target.wet+=amount;target.since=0
      if(target.player){overlay.style.opacity=Math.min(1,target.wet/90);if(Math.random()<.4)ui.chime(240,.06,.05,180)}
      else if(by.player){mark.classList.remove('hit');void mark.offsetWidth;mark.classList.add('hit');ui.chime(1240,.03,.05)}
      if(target.wet<100)return
      target.out=4;score[by.team]++;by.score++
      if(by.player){kit.call('淋透了！',target.name,1);ui.chime(1319,.3,.1)}
      else if(target.player){release();kit.call('你被淋透了',`${by.name} 干的 · 4 秒后回到场上`,2);ui.chime(300,.3,.1);state.hold=true}
      kit.pop(target.p.x,target.p.y+1.2,target.p.z,[0x9fdcff,0xffffff])
    }
    function shoot(by,x,y,z,dir,v,spread){
      if(spread){dir.x+=(Math.random()-.5)*spread;dir.y+=(Math.random()-.5)*spread;dir.z+=(Math.random()-.5)*spread;dir.normalize()}
      shots.push({by,x,y,z,vx:dir.x*v,vy:dir.y*v,vz:dir.z*v,life:1.5})
      if(by.player)return
      for(let i=0;i<6;i++)water.emit(x+dir.x*i*.2,y+dir.y*i*.2,z+dir.z*i*.2,dir.x*v+(Math.random()-.5)*.8,dir.y*v+(Math.random()-.5)*.8,dir.z*v+(Math.random()-.5)*.8,i%3?0xe2f6ff:0x9adcfb,.95,fall)
    }
    function splash(x,y,z,n=5){for(let i=0;i<n;i++)water.emit(x,y,z,(Math.random()-.5)*3,1+Math.random()*2.4,(Math.random()-.5)*3,0xd6f1ff,.42,fall)}
    // Short water segments only need the local leaves of the campus octree.
    const ray=new T.Ray(),bounds=new T.Box3(),triangles=[],contact=new T.Vector3()
    function obstacle(x,y,z,p){
      ray.origin.set(x,y,z);ray.direction.subVectors(p,ray.origin)
      const length=ray.direction.length()
      if(length<1e-6)return 1
      ray.direction.multiplyScalar(1/length)
      bounds.set(ray.origin,ray.origin).expandByPoint(p).expandByScalar(.001)
      triangles.length=0;world.getBoxTriangles(bounds,triangles)
      let end=1
      for(const tri of triangles)if(ray.intersectTriangle(tri.a,tri.b,tri.c,false,contact))end=Math.min(end,ray.origin.distanceTo(contact)/length)
      return end
    }
    function fly(dt){
      for(let i=shots.length-1;i>=0;i--){
        const s=shots[i],ax=s.x,az=s.z,ay=s.y
        // Integrate the jet's drag exactly. The launch calculation uses this
        // same curve, including at low or variable frame rates.
        const drag=Math.exp(-1.1*dt),travel=(1-drag)/1.1
        s.x+=s.vx*travel;s.z+=s.vz*travel;s.y+=s.vy*travel-fall*(dt-travel)/1.1
        s.vx*=drag;s.vz*=drag;s.vy=s.vy*drag-fall*travel;s.life-=dt
        let stop=s.life<=0,hit=null
        const floor=ground(s.x,s.z)
        let end=obstacle(ax,ay,az,s)
        if(end<1)stop=true
        if(s.y<floor+.03){stop=true;end=Math.min(end,T.MathUtils.clamp((ay-floor-.03)/(ay-s.y||1),0,1))}
        for(const target of all){
          if(target===s.by||target.out>0||target.team===s.by.team)continue
          const p=target.p,dx=s.x-ax,dz=s.z-az,len=dx*dx+dz*dz||1e-6,u=Math.max(0,Math.min(1,((p.x-ax)*dx+(p.z-az)*dz)/len))
          const near=Math.hypot(ax+dx*u-p.x,az+dz*u-p.z),h=ay+(s.y-ay)*u-p.y
          if(u<=end&&near<.4&&h>.1&&h<1.8){hit=target;stop=true;end=u}
        }
        if(end<1){s.x=ax+(s.x-ax)*end;s.y=ay+(s.y-ay)*end;s.z=az+(s.z-az)*end}
        if(s.by.player&&!s.bomb){
          const drops=Math.max(1,Math.ceil(Math.hypot(s.x-ax,s.y-ay,s.z-az)/.17))
          for(let j=0;j<drops;j++){
            const f=j/drops
            water.emit(ax+(s.x-ax)*f,ay+(s.y-ay)*f,az+(s.z-az)*f,0,0,0,j%2?0xe2f6ff:0x9adcfb,.085,0)
          }
        }
        if(!stop)continue
        shots.splice(i,1)
        if(s.bomb){
          for(let j=0;j<46;j++)splash(s.x,Math.max(floor+.1,s.y),s.z,1)
          ui.audio.event('thud',s);s.mesh.removeFromParent()
          for(const target of all){const r=Math.hypot(target.p.x-s.x,target.p.z-s.z);if(r<3)soak(target,62*(1-r/4.2),s.by)}
        }else{if(end<1||hit)splash(s.x,s.y,s.z,4);if(hit)soak(hit,s.by.player?11:8,s.by)}
      }
    }
    function throwBalloon(t){
      if(phase!=='run'||me.out>0||balloon||t-balloonAt<.7)return true
      balloon=true;return true
    }
    function launchBalloon(){
      if(!kit.gear.take('balloon')){ui.notice('水气球用完了，手机商城有卖。');return true}
      balloonAt=clock;guide(14,true)
      const mesh=part(root,'water:balloon',({egg})=>{egg(0xf4587a,0,0,0,.115,.135,.115);egg(0xf4587a,0,.14,0,.02,.02,.02)})
      mesh.position.copy(muzzle)
      shots.push({by:me,bomb:true,mesh,x:muzzle.x,y:muzzle.y,z:muzzle.z,vx:aim.x*14,vy:aim.y*14,vz:aim.z*14,life:4});ui.chime(520,.12,.08,820);hud()
    }

    // ---------------------------------------------------------------- the bots
    function think(b,t){
      b.think=.32+Math.random()*.31
      const p=b.p
      b.refill=b.tank<10||b.refill&&b.tank<55
      const enemies=all.filter(o=>o.team!==b.team&&o.out<=0).sort((a,c)=>distance(p,a.p)-distance(p,c.p))
      const goal=b.refill?nearestTap(p):enemies[0]?.p
      if(!goal){b.goal=null;b.path=null;return}
      if(b.refill&&distance(p,goal)<1.5){b.goal=null;b.path=null;return}
      if(!b.refill&&distance(p,goal)<10&&sight(world,p,goal)){b.goal=null;b.path=null;return}
      if(!b.path?.length||b.destination!==goal||t>=b.routeAt){
        b.path=routeBetween([p.x,p.z],[goal.x,goal.z]).slice(1)
        b.destination=goal;b.routeAt=t+2.6+Math.random()
      }
      while(b.path.length&&Math.hypot(p.x-b.path[0][0],p.z-b.path[0][1])<1.25)b.path.shift()
      b.goal=b.path.length?{x:b.path[0][0],z:b.path[0][1]}:goal
    }
    function drive(b,t,dt){
      const {npc,p}=b
      if(b.out>0){
        b.out-=dt;b.speed=0
        npc.animate(t,b.phase,0,false,0)
        if(b.out<=0)respawn(b)
      }else{
        b.safe=Math.max(0,b.safe-dt);b.since+=dt;if(b.since>3.5)b.wet=Math.max(0,b.wet-9*dt)
        b.think-=dt
        if(b.think<=0&&phase==='run')think(b,t)
        // Nearest opponent in the open
        let foe=null,range=17.5
        for(const o of all){
          if(o.team===b.team||o.out>0||o.safe>0)continue
          const d=Math.hypot(o.p.x-p.x,o.p.z-p.z)
          if(d<range&&sight(world,p,o.p)){foe=o;range=d}
        }
        let dx=0,dz=0,want=0
        if(b.goal){dx=b.goal.x-p.x;dz=b.goal.z-p.z;const d=Math.hypot(dx,dz);if(d>.5){dx/=d;dz/=d;want=foe&&!b.refill?2.1:4.3}else{b.goal=null;b.think=0}}
        if(distance(p,nearestTap(p))<1.9)b.tank=Math.min(60,b.tank+55*dt)
        if(phase!=='run')want=0
        const ox=p.x,oz=p.z
        b.speed+=Math.max(-9*dt,Math.min(6*dt,want-b.speed))
        if(b.speed>.05){p.x+=dx*b.speed*dt;p.z+=dz*b.speed*dt;b.phase+=b.speed*dt*2.2}
        for(const o of all)if(o!==b&&!(o.out>0)){const a=p.x-o.p.x,c=p.z-o.p.z,d=Math.hypot(a,c);if(d<.75&&d>1e-4){p.x+=a/d*(.75-d)*.5;p.z+=c/d*(.75-d)*.5}}
        if(p.x!==ox||p.z!==oz){
          moveOnCampus(world,p,ox,oz)
          if(b.goal&&Math.hypot(p.x-ox,p.z-oz)<dt*b.speed*.14){
            b.stuck=(b.stuck||0)+dt
            if(b.stuck>.3){
              const side=b.phase%2<1?1:-1
              b.goal={x:ox+side*dz*1.4,z:oz-side*dx*1.4};b.think=.46;b.path=null;b.stuck=0
            }
          }else b.stuck=0
        }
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
      hint.textContent=me.tank<=0?'没水了！跑到蓝色水桶旁边补水':''
    }
    const enabled=()=>!over&&!state.paused&&me.out<=0
    function release(){tap=firing=balloon=false;thumb=null}
    const mouse=mouseLook(canvas,(x,y)=>api.turn(x*.00235,y*.00235,'mouse'),{enabled,release})
    function down(e){
      if(e.button||e.pointerType&&e.pointerType!=='mouse'||e.sourceCapabilities?.firesTouchEvents||!enabled()||firing)return
      mouse.lock();firing=true;tap=phase==='run'&&cool<=0
    }
    function up(e){if(!e.button&&(!e.pointerType||e.pointerType==='mouse')&&!e.sourceCapabilities?.firesTouchEvents)firing=false}
    const listeners=[
      [canvas,'pointerdown',down],[canvas,'mousedown',down],[window,'pointerup',up],[window,'mouseup',up],
      [canvas,'pointercancel',e=>{if(e.pointerType==='mouse')release()}]
    ]
    for(const [node,type,fn] of listeners)node.addEventListener(type,fn)
    // The thumb that fires can also aim.
    button.onpointerdown=e=>{
      if(!enabled()||thumb)return
      tap=phase==='run'&&cool<=0;thumb={id:e.pointerId,x:e.clientX,y:e.clientY};try{button.setPointerCapture(e.pointerId)}catch{}
    }
    button.onpointermove=e=>{if(thumb?.id!==e.pointerId)return;api.turn((e.clientX-thumb.x)*.0068,(e.clientY-thumb.y)*.005,e.pointerType);thumb.x=e.clientX;thumb.y=e.clientY}
    button.onpointerup=button.onpointercancel=button.onlostpointercapture=e=>{if(e.pointerId===thumb?.id){thumb=null;if(e.type==='pointercancel')tap=false}}
    ball.onclick=()=>throwBalloon(clock)
    state.hold=true

    // follow() places the eye after mission.update. Sample the final camera and
    // the animated nozzle together, once on the primary view, never a reflection.
    gun.onBeforeRender=(_renderer,_scene,eye)=>{
      if(eye!==camera||!enabled()||phase!=='run')return
      if(balloon){balloon=false;launchBalloon()}
      if((!firing&&!thumb&&!tap)||cool>0)return
      tap=false
      if(me.tank<=0){
        if(clock-lastEmpty>.6){lastEmpty=clock;ui.chime(180,.05,.06)}
        return
      }
      cool=.062;me.tank=Math.max(0,me.tank-1);recoil=1
      guide(power,false);shoot(me,muzzle.x,muzzle.y,muzzle.z,aim,power,0)
      if(Math.random()<.35)ui.audio.event('spray')
    }

    const mission={id:'water',icon:'Droplets',title:'水枪大战',color:0x7fd0ee,goal:null,fps:true,
      get goalLabel(){return me.out>0?'正在擦干…':this.goal?'补水点':`你淋透了 ${me.score} 人`},get clock(){return time},
      update(t,dt,speed){
        clock=t
        if(phase==='count'){
          timer-=dt;const n=Math.ceil(timer-.5)
          if(n<spoken&&n>=1){spoken=n;kit.call(String(n),'把橙队淋湿！',.9);ui.chime(520,.14,.1)}
          if(timer<=.5){phase='run';state.hold=false;kit.call('开始！','',.8);ui.chime(1040,.4,.12)}
        }else if(!over){time-=dt;if(time<=0||Math.max(...score)>=goal){finish();return}}
        const {pos}=state
        if(state.inside)return mission.cancel()
        mission.goal=me.out<=0&&me.tank<tankSize*.25?nearestTap(pos):null
        if(me.out>0){
          me.out-=dt
          if(me.out<=0)respawn(me)
        }else{
          me.safe=Math.max(0,me.safe-dt);me.since+=dt;if(me.since>3.5)me.wet=Math.max(0,me.wet-9*dt)
          if(taps.some(k=>Math.hypot(k.x-pos.x,k.z-pos.z)<1.9)&&me.tank<tankSize){me.tank=Math.min(tankSize,me.tank+tankSize*.85*dt);if(Math.random()<dt*7)ui.chime(300+400*me.tank/tankSize,.05,.04)}
          cool-=dt
          if(thumb&&kit.touch())assist(dt)
        }
        if(!state.fall)kit.hero.root.rotation.y=-state.yaw
        if(me.since>.3&&overlay.style.opacity!=='0')overlay.style.opacity=me.wet/90
        for(const b of bots)drive(b,t,dt)
        fly(dt);water.update(dt)
        for(const s of shots)if(s.bomb)s.mesh.position.set(s.x,s.y,s.z)
        recoil*=Math.exp(-14*dt)
        const bob=Math.min(1,speed/4)
        const portrait=camera.aspect<.83
        hands.position.set(.006*Math.sin(t*9)*bob-(portrait ? .082 : 0),-.008*Math.abs(Math.sin(t*9))*bob-(me.out>0 ? .4 : 0),.02*recoil-(portrait ? .115 : 0))
        hands.rotation.x=.01*Math.sin(t*1.7)+.03*recoil
        model.update(me.tank/tankSize,recoil)
        hud()
      },
      prompt:()=>null,
      key(code,t){
        if(code==='KeyQ'||code==='KeyG')return throwBalloon(t)
        return false
      },
      cancel(){end();ui.notice('已离开水枪大战。')},caught(){end()}}
    function guide(speed,bomb){
      camera.getWorldDirection(aim)
      const origin=camera.position,flat=aim.x*aim.x+aim.z*aim.z
      let range=Infinity
      for(const b of bots){
        if(b.team===0||b.out>0)continue
        const dx=b.p.x-origin.x,dz=b.p.z-origin.z,d=(dx*aim.x+dz*aim.z)/flat
        const height=origin.y+d*aim.y-b.p.y
        if(d>0&&d<range&&height>.1&&height<1.8&&(dx-d*aim.x)**2+(dz-d*aim.z)**2<.16)range=d
      }
      if(!Number.isFinite(range))range=bomb?8:11
      if(aim.y<-.001)range=Math.min(range,(origin.y-state.pos.y)/-aim.y)
      targetPoint.copy(origin).addScaledVector(aim,range)
      range*=obstacle(origin.x,origin.y,origin.z,targetPoint)
      targetPoint.copy(origin).addScaledVector(aim,range)
      if(bomb)muzzle.copy(origin).addScaledVector(aim,.36)
      else muzzle.set(0,0,-.48).applyMatrix4(gun.matrixWorld)
      if(range<1||obstacle(origin.x,origin.y,origin.z,muzzle)<1)muzzle.copy(origin)
      const dy=targetPoint.y-muzzle.y
      aim.subVectors(targetPoint,muzzle)
      const maxTime=bomb?1.75:1.5
      for(let i=0;i<6;i++){
        const travel=Math.min(aim.length()/speed,(1-Math.exp(-1.1*maxTime))/1.1)
        const time=-Math.log1p(-1.1*travel)/1.1
        aim.y=dy+fall*(time-travel)/1.1
      }
      aim.normalize()
    }
    // On touch screens the jet pulls a little towards an opponent near the crosshair.
    function assist(dt){
      let best=null,least=.13
      for(const b of bots){
        if(b.team===0||b.out>0||b.safe>0)continue
        const dx=b.p.x-state.pos.x,dz=b.p.z-state.pos.z,d=Math.hypot(dx,dz)
        if(d>15||!sight(world,state.pos,b.p))continue
        const off=Math.atan2(dx,-dz)-state.yaw,a=Math.atan2(Math.sin(off),Math.cos(off))
        if(Math.abs(a)<least){least=Math.abs(a);best=a}
      }
      if(best!=null)api.turn(best*Math.min(1,dt*5),0)
    }
    function end(){
      if(over)return
      over=true;mouse.dispose();state.hold=false
      for(const [node,type,fn] of listeners)node.removeEventListener(type,fn)
      model.dispose()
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
      document.querySelector('#mi-next').onclick=()=>{ui.close();begin(map.id,perTeam*2)}
    }
    kit.begin(mission);hud()
  }
  return {begin}
}
