import {Group,Vector3} from 'three'
import {ground,canStep} from '../../world/map/layout.js'
import {part} from '../../actors/avatar/avatar-mesh.js'
import {student} from '../../actors/player/people.js'
import {ambientPerson} from '../../actors/npc/named-actors.js'
import {gaitPhase} from '../../actors/animation/avatar-gait.js'
import {catsReady,felineRig} from '../../actors/animals/feline-runtime.js'
import {rider} from '../../vehicles/traffic/traffic.js'
import {ridingHelmet} from '../../vehicles/scooter/board-scooter.js'
import {rideKind,seatPose} from '../multiplayer/seats.js'
import {sitPose} from '../multiplayer/seat-poses.js'
import {clearAt,gap,streetReady,streetRoute} from './street-event-rules.js'
export {streetIds} from './street-event-rules.js'

const listings={
  bike:['骑错的单车','Radar','Bike','帮忙追回单车'],
  exam:['赶考一程','Bell','Timer','载同学去考场'],
  umbrella:['同撑一把伞','Droplets','CloudRain','和同学拼伞'],
  cat:['路中央的小麦','Gift','Footprints','引小麦到路边'],
  misdelivery:['餐袋送错了','Soup','PackageOpen','帮忙找回外卖']
}
const noPath=[]
const turn=(a,b)=>Math.atan2(a.x-b.x,a.z-b.z)
const face=(root,yaw,dt)=>{
  const d=yaw-root.rotation.y
  root.rotation.y+=Math.atan2(Math.sin(d),Math.cos(d))*Math.min(1,dt*9)
}
const onFoot=s=>s.mode==='walk'&&!s.fall&&!s.air&&!s.seat&&!s.rest&&!s.ride&&!s.swim&&!s.boat&&!s.deck&&!s.inside

function bag(group,blue,at){
  const item=part(group,blue?'street:blue-bag':'street:red-bag',({block,line})=>{
    const color=blue?0x148eca:0xe6592b
    block(0xf2dbb7,0,.225,0,.48,.42,.34,.03)
    block(color,0,.407,0,.5,.08,.36,.015)
    block(0xffffff,0,.24,.172,.26,.135,.008)
    for(const s of [-1,1])line(color,[s*.12,.43,0],[s*.06,.55,0],.014)
    line(color,[-.06,.55,0],[.06,.55,0],.014)
  })
  item.name=blue?'StreetBlueBag':'StreetRedBag';item.position.copy(at)
  return item
}

// The guest uses the existing seat pose, never the network passenger roster.
function examGuest(group){
  const person=student(group,0x38877a,0x99623f,true,3),{root}=person
  root.name='StreetExamGuest'
  const shade=root.children.find(m=>m.isMesh&&m.geometry.type==='PlaneGeometry')
  const skull=person.avatar?.model.getObjectByName('Skull')
  const cap=skull&&ridingHelmet(skull),pose={pos:new Vector3()}
  function show(t,vehicle){
    const seated=vehicle&&seatPose(vehicle,0,pose)
    root.userData.stow=!!seated
    if(cap)cap.visible=root.userData.helmet=vehicle?.kind==='scooter'
    if(seated){root.position.copy(pose.pos);root.rotation.y=pose.ry}
    person.animate(t,0,0,false,0,false,false,!!seated)
    if(seated)sitPose(root,pose.pose)
    if(shade)shade.visible=!seated
  }
  return {root,show}
}

export function streetEvents(kit){
  const {state,scene,hero,world,ui}=kit,{pos}=state
  const cast=new Group(),pool={},next=new Vector3()
  cast.name='StreetEncounter'
  let event=null
  const free=()=>kit.api?.streetSeatFree?.()!==false
  function release(e){
    if(event!==e)return
    event=null;cast.removeFromParent();cast.clear()
    if(state.near===e.invite||state.near===e.action)state.near=null
  }
  function reconcile(){
    if(event&&event.mission&&kit.mission()!==event.mission)release(event)
  }
  function end(e,message,won=false){
    if(event!==e)return
    const owned=e.mission&&kit.mission()===e.mission
    release(e)
    if(!owned)return
    kit.clear(e.mission)
    if(message)ui.notice(message)
    if(won){ui.sound?.('reward');state.progress?.award('street',{id:e.id,won:true})}
  }
  function available(e){
    return event===e&&!e.mission&&streetReady(kit,e.id)
  }
  function nearby(at,r=2.9){return gap(pos,at)<=r&&Math.abs(at.y-pos.y)<1.1}
  function prompt(){
    reconcile()
    const e=event
    if(!e||e.mission||state.near&&state.near!==e.invite||!nearby(e.route.start)||!available(e))return null
    return e.invite
  }
  function offer(id){
    reconcile()
    if(event||state.near||!streetReady(kit,id)||id==='cat'&&!catsReady())return false
    const route=streetRoute(id,state,world)
    if(!route)return false
    const [title,icon,glyph,label]=listings[id]
    const e=event={id,title,icon,route,age:0,phase:'invite',last:pos.clone(),mission:null}
    const {start}=route
    if(id==='cat'){
      if(!pool.cat){
        const root=new Group();root.name='StreetCat';root.scale.setScalar(1.05)
        pool.cat={root,...felineRig(root,0)}
      }
      e.host=pool.cat
    }else if(id==='exam')e.host=pool.guest??=examGuest(cast)
    else{
      const i=id==='umbrella'?1:id==='bike'?2:3
      e.host=pool[id]??=ambientPerson(cast,'StreetHost_'+id,i,[0,0x6cbeb3,0xcb5434,0xe9b543][i])
      e.host.floor=ground;e.host.speed=e.host.phase=0;e.host.greet=true
    }
    const {root}=e.host
    root.position.copy(start);root.rotation.y=turn(start,pos)+(id==='cat'?Math.PI:0);root.visible=true
    if(root.parent!==cast)cast.add(root)
    if(id==='bike'){
      e.cycle=pool.cycle??=rider(cast,1)
      const bike=e.cycle.root
      bike.name='StreetBorrowedBike';bike.visible=true;bike.position.copy(route.chase);bike.rotation.y=turn(route.chase,route.end)
      if(bike.parent!==cast)cast.add(bike)
    }
    e.invite={label,icon:glyph,act(){
      if(!available(e)||!nearby(start)||state.near&&state.near!==e.invite)return
      accept(e)
    }}
    scene.add(cast)
    return true
  }
  function pose(e,t,dt){
    const {host,id,route}=e,{root}=host,range=gap(root.position,pos)
    if(id==='cat'){
      const speed=e.phase==='crossing'?1.35:0
      host.pose(speed?'Trot':e.phase==='space'?'Listen':'Sit',dt,t,speed,1.05,0,state.hour<6||state.hour>18?1.4:.82,null,false)
    }else if(id==='exam')host.show(t,e.vehicle)
    else host.pose(t,e.phase==='invite'?'welcome':'listen',range,id!=='umbrella'&&state.raining)
    if(e.cycle)e.cycle.pose(e.pedals||0,t,gap(e.cycle.root.position,pos))
    if(e.phase==='invite'&&id!=='cat')face(root,turn(route.start,pos),dt)
  }
  function update(t,dt){
    reconcile()
    const e=event
    if(!e||e.mission)return
    if(!available(e)||(e.age+=dt)>22||!nearby(e.route.start,12)){release(e);return}
    pose(e,t,dt)
  }

  function accept(e){
    const {id,route}=e
    e.last.copy(pos);e.age=0;e.phase=id;e.bar={text:true,label:''}
    if(state.near===e.invite)state.near=null
    if(id==='bike'){
      e.goal=e.cycle.root.position;e.label='追上前面的单车';e.bar.label='靠近后喊住骑错车的同学';e.left=24;e.pedals=0
    }else if(id==='exam'){
      e.goal=route.start;e.label='在同学身旁停车';e.bar.label='小汽车或小电驴 · 留一个空座';e.left=route.seconds
    }else if(id==='umbrella'){
      e.goal=route.end;e.label='一起走到会合点';e.bar={label:'等同学靠近',value:0,color:'#79d1c5'};e.shared=0;e.lag=0
    }else if(id==='cat'){
      e.goal=route.end;e.label='到路边放下落叶';e.bar.label='小麦盯着你手里的叶子';e.left=55
    }else{
      e.correct=Math.random()<.5?0:1;e.checked=-1;e.goal=route.places[0].at;e.label=route.places[0].name
      e.bags=route.places.map((p,i)=>bag(cast,e.correct===i,p.at))
      e.bar.label='小禾的 26 号外卖 · 蓝色袋扣'
    }
    const m=e.mission={id:'street-'+id,streetId:id,icon:e.icon,title:e.title,color:0xffca67,
      get goal(){return e.goal},get goalLabel(){return e.label},get bar(){return e.bar},get clock(){return e.left??null},
      get path(){return e.phase==='bike'||e.phase==='return-bike'||gap(pos,e.goal)<4?noPath:null},
      prompt:()=>action(e),update:(t,dt,speed)=>play(e,t,dt,speed),
      caught:()=>end(e),cancel:()=>end(e,'这次先到这里。'),dispose:()=>release(e)}
    kit.begin(m)
    if(kit.mission()!==m){release(e);return}
  }
  function action(e){
    if(event!==e||kit.mission()!==e.mission||!onFoot(state)||state.paused||state.crowdFocus||state.activity||state.emote||state.grabbed)return null
    const phase=e.phase
    function ask(at,range,icon,label,act){
      if(!nearby(at,range))return null
      return e.action={label,icon,act(){
        if(event!==e||e.phase!==phase||kit.mission()!==e.mission||!onFoot(state)||state.paused||state.activity||state.crowdFocus||!nearby(at,range))return
        act()
      }}
    }
    if(phase==='bike')return ask(e.goal,3.1,'Hand','喊住骑车的同学',()=>{
      e.phase='return-bike';e.left=40;e.goal=e.route.start;e.label='陪同学把车骑回去';e.bar.label='回到车主身旁'
      ui.notice('抱歉！车筐上的贴纸一模一样，我骑错了。咱们回去吧。')
    })
    if(phase==='return-bike'&&gap(e.cycle.root.position,e.goal)<1.4)return ask(e.goal,3.1,'Check','确认单车归还',()=>end(e,'两人对了车锁编号。车主取回了原来的单车。',true))
    if(phase==='cat')return ask(e.goal,1.7,'Hand','放下落叶',()=>{
      const leaf=part(cast,'street:leaf',({egg,line})=>{
        egg(0xe79b32,0,.016,0,.11,.017,.054);line(0x834722,[-.14,.017,0],[.08,.035,0],.006)
      })
      leaf.name='StreetLeaf';leaf.position.copy(e.goal);e.phase='space';e.label='退开两米';e.bar.label='留条路，让小麦自己走过来'
    })
    if(phase==='misdelivery'){
      const i=e.route.places.findIndex((p,j)=>j!==e.checked&&nearby(p.at,3.1))
      if(i<0)return null
      return ask(e.route.places[i].at,3.1,'PackageOpen',i===e.correct?'核对蓝扣餐袋':'核对橙扣餐袋',()=>{
        if(i!==e.correct){
          e.checked=i;e.goal=e.route.places[e.correct].at;e.label=e.route.places[e.correct].name
          e.bar.label='橙扣是 62 号 · 再找蓝扣';ui.chime(440,.13,.08);return
        }
        e.bags[i].removeFromParent();e.phase='return-bag';e.goal=e.route.start;e.label='把餐袋还给小禾';e.bar.label='蓝扣 26 号 · 已核对'
      })
    }
    if(phase==='return-bag')return ask(e.goal,3,'HandHelping','交还 26 号外卖',()=>end(e,'小禾：是我的！两张小票的数字正好反过来了。',true))
    return null
  }

  function bicycle(e,dt){
    const back=e.phase==='return-bike',root=e.cycle.root,p=root.position,target=back?e.route.start:e.route.end
    // Do not let the rider move out of a finger's reach between the HUD tick and tap.
    if(!back&&onFoot(state)&&nearby(p,3.1)){e.label='喊住骑车的同学';return}
    if(!back)e.label='追上前面的单车'
    const d=gap(p,target),speed=back?2.7:3.25
    const step=Math.min(speed*dt,Math.max(0,d-(back?1:0)))
    if(step>0){
      const yaw=turn(p,target)
      face(root,yaw,dt)
      if(Math.cos(yaw-root.rotation.y)<.65)return
      next.copy(p).lerp(target,step/d);next.y=ground(next.x,next.z)
      if(!canStep(p.x,p.z,next.x,next.z)||!clearAt(world,next.x,next.z))return
      p.copy(next);e.pedals+=step
    }
    if(back&&gap(p,target)<1.4)e.label='向车主确认归还'
    else if(!back&&d<.1)e.label='同学停在前面了'
  }
  function escort(e,speed){
    const v=kit.garage?.active,kind=rideKind(state.mode,state.tank,v?.model)
    if(!free())return end(e,'车上有同行的朋友，同学改乘校车了。')
    if(e.vehicle){
      if(kind!==e.vehicle.kind||v!==e.ride||state.fall)return end(e,'行程中断，同学改乘校车了。')
      if(nearby(e.goal,6)&&Math.abs(speed)<1.4)return end(e,'小岚下车跑进考场：“赶上了，谢谢你！”',true)
      return
    }
    if(!kind||kind==='tank'||!nearby(e.route.start,6.5)||Math.abs(speed)>1.4)return
    e.ride=v;e.vehicle={root:hero.root,kind}
    if(kind!=='scooter')Object.assign(e.vehicle,{sx:(v?.width??1.66)/1.66,
      sy:Math.max(.973,(v?.height??1.63)/1.63),sz:(v?.length??3.36)/3.36})
    e.goal=e.route.end;e.label=e.route.name;e.bar.label='小岚已上车 · 到路口停稳';ui.chime(780,.13,.08)
  }

  function share(e,dt,moved){
    if(!state.raining)return end(e,'雨停了，同学收起书本，向你挥手道别。')
    const p=e.host.root.position,yaw=hero.root.rotation.y
    const side=.66,back=.09,x=pos.x+Math.cos(yaw)*side+Math.sin(yaw)*back,z=pos.z-Math.sin(yaw)*side+Math.cos(yaw)*back
    next.set(x,ground(x,z),z)
    const d=gap(p,next),step=Math.min(d,2.85*dt)
    let speed=0
    if(step>.001){
      next.lerp(p,1-step/d);next.y=ground(next.x,next.z)
      if(canStep(p.x,p.z,next.x,next.z)&&clearAt(world,next.x,next.z)&&Math.abs(next.y-p.y)<.25){
        p.copy(next);speed=step/dt;e.host.phase+=gaitPhase(step,speed)
      }
    }
    e.host.speed=speed;face(e.host.root,yaw,dt)
    const separation=gap(p,pos),under=separation<1.08&&Math.abs(p.y-pos.y)<.5
    e.lag=separation>4?e.lag+dt:0
    if(e.lag>5)return end(e,'同学没跟上，已经去别处避雨了。')
    if(under)e.shared+=Math.min(moved,dt*2.85)
    const metres=Math.min(16,Math.floor(e.shared))
    e.bar.label=under?`同伞 ${metres} / 16 米`:'慢一点，等同学跟上'
    e.bar.value=metres/16
    if(under&&nearby(e.goal,2.4)&&metres===16)end(e,'走到了会合点，书包里的笔记一页也没湿。',true)
  }
  function guideCat(e,dt){
    const {root}=e.host,p=root.position
    if(e.phase==='cat')return
    if(e.phase==='space'&&gap(pos,e.goal)>2&&gap(pos,p)>1.1){e.phase='crossing';e.label='等小麦走到路边';e.bar.label='小麦追着落叶走了过来'}
    if(e.phase!=='crossing')return
    const d=gap(p,e.goal)
    if(d<.2)return end(e,'小麦趴在落叶旁边。路让出来了。',true)
    if(gap(pos,p)<1||gap(pos,e.goal)<1.2){e.phase='space';e.label='再退开两米';return}
    next.copy(p).lerp(e.goal,Math.min(1,dt*1.35/d));next.y=ground(next.x,next.z)
    if(!canStep(p.x,p.z,next.x,next.z)||!clearAt(world,next.x,next.z))return
    face(root,turn(e.goal,p),dt);p.copy(next)
  }
  function play(e,t,dt,speed=state.speed||0){
    if(event!==e)return
    if(kit.mission()!==e.mission){release(e);return}
    if(state.paused||state.crowdFocus)return
    if(kit.rules?.wanted||state.activity||state.inside||state.ride||state.swim||state.boat||state.aerial||state.deck||state.quiet||state.crowdDensity===0)return end(e)
    const moved=gap(e.last,pos);e.last.copy(pos)
    if(moved>Math.max(6,dt*27+1))return end(e,'离开了约好的路线，这次就到这里。')
    if(e.left!=null&&(e.left=Math.max(0,e.left-dt))<=0)return end(e,e.id==='exam'?'考试铃响了，小岚改走了近路。':e.id==='bike'?'没能及时会合，车主去联系骑车的同学了。':'小麦跑开了。')
    if((e.id==='umbrella'||e.id==='cat')&&state.mode!=='walk')return end(e,'你先去忙吧，这里没事了。')
    if(e.id==='bike')bicycle(e,dt)
    if(e.id==='exam')escort(e,speed)
    if(e.id==='umbrella')share(e,dt,moved)
    if(e.id==='cat')guideCat(e,dt)
    if(event!==e)return
    if(e.bags)for(const b of e.bags)b.visible=gap(b.position,pos)<65
    e.host.root.visible=!!e.vehicle||gap(pos,e.host.root.position)<65
    if(e.cycle)e.cycle.root.visible=gap(pos,e.cycle.root.position)<65
    if(e.host.root.visible||e.cycle?.root.visible)pose(e,t,dt)
  }
  return {offer,update,prompt,get active(){reconcile();return !!event}}
}
