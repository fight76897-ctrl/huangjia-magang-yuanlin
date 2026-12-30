// Friends in the room, drawn with the same rig, wardrobe and vehicles the local
// player uses, so that a ride looks the same from both sides.
import * as T from 'three'
import {labelPath} from '../../shared/utils/chinese-canvas.js'
import {student} from '../../actors/player/people.js'
import {gaitPhase} from '../../actors/animation/avatar-gait.js'
import {punchPhase,punchPose,gunPose,punchTime} from '../../actors/animation/upper-body.js'
import {pairActs,pairPose,lieInArms,carriedPose} from '../../actors/animation/pair-poses.js'
import {sanitize} from '../../actors/wardrobe/character-editor.js'
import {part} from '../../actors/avatar/avatar-mesh.js'
import {playerCar} from '../../vehicles/car/player-car.js'
import {campusTank} from '../../vehicles/car/campus-tank.js'
import {boardScooter} from '../../vehicles/scooter/board-scooter.js'
import {rideDresser,disposeWrap} from '../../vehicles/traffic/fleet-models.js'
import {unpackWrap} from '../../vehicles/car/wrap-style.js'
import {setWrapNight} from '../../vehicles/car/wrap-finish.js'
import {crankAngle,oarTransform} from '../../vehicles/bicycle/cycling.js'
import {knockdown} from '../../physics/impact/knockdown.js'
import {ground} from '../../world/map/layout.js'
import {gunArt} from '../missions/water-fight.js'
import {rideKind,isCar,seatPose,helmet} from './seats.js'
import {sitPose} from './seat-poses.js'

const modes=['walk','board','bike','scooter','car']
// Length, width and height of each ride as parked, used until a friend says otherwise.
const sizes={bike:[1.8,.57,1.15],car:[3.36,1.66,1.63],board:[.97,.26,.15],scooter:[1.49,.62,1.35]}
const paints={bike:0xf3aa26,car:0x25b8a0,board:0x13998a,scooter:0x13998a}
const num=(v,fallback=0)=>Number.isFinite(v)?v:fallback
const up=new T.Vector3(0,1,0)
const held=a=>a.info.em?.[0]==='carry'&&a.info.em[1]==='b'

export function makeTextSprite(text,bg,fg,fontSize=30,padX=22,padY=12){
  const canvas=document.createElement('canvas')
  const ctx=canvas.getContext('2d')
  const font=`600 ${fontSize}px 'Microsoft YaHei','Noto Sans SC','PingFang SC',sans-serif`
  ctx.font=font
  const width=Math.min(512,Math.max(88,Math.ceil(ctx.measureText(text).width)+padX*2))
  const height=fontSize+padY*2
  canvas.width=width;canvas.height=height
  ctx.fillStyle=bg
  const r=Math.min(height/2,18)
  labelPath(ctx,1,1,width-2,height-2,r);ctx.fill()
  ctx.strokeStyle='rgba(255,255,255,0.45)';ctx.lineWidth=2;ctx.stroke()
  ctx.font=font;ctx.fillStyle=fg;ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.fillText(text,width/2,height/2+1,width-padX*2+6)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const sprite=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthWrite:false}))
  sprite.scale.set(width/170,height/170,1)
  return sprite
}
const drop=sprite=>{if(!sprite)return;sprite.removeFromParent();sprite.material.map.dispose();sprite.material.dispose()}

export function createRemotePlayers({scene,world,effects={}}){
  const group=new T.Group();group.name='MultiplayerPlayers';scene.add(group)
  const actors=new Map(),hidden=new Set()
  const goal=new T.Vector3(),seat={pos:new T.Vector3(),ry:0,stand:false},muzzle=new T.Vector3(),aim=new T.Vector3()

  function ensure(id,name){
    let a=actors.get(id)
    if(a)return a
    const person=student(group,0xfffbef,0x22475b,true),root=person.root
    root.name='RemotePlayer_'+id;root.visible=false
    a={id,name:'',person,root,data:root.getObjectByName('Portrait').userData,
      shade:root.children.find(o=>o.isMesh&&o.geometry.type==='PlaneGeometry'),
      target:new T.Vector3(),vel:new T.Vector3(),ry:0,yaw:0,speed:0,lift:0,mode:'walk',inside:'',info:{},
      odo:0,pedal:0,phase:0,shown:'',dressed:'',lookKey:'',ride:null,car:null,tank:null,boat:null,dresser:null,gun:null,
      punch:null,fall:null,label:null,bubble:null,bubbleUntil:0,recvAt:0,ready:false}
    actors.set(id,a)
    setName(id,name||'同学')
    return a
  }

  function remove(id){
    const a=actors.get(id)
    if(!a)return
    actors.delete(id)
    if(a.car)disposeWrap(a.root)
    a.root.removeFromParent();a.tank?.dispose();a.boat?.removeFromParent()
    drop(a.label);drop(a.bubble)
  }
  function clear(){for(const id of [...actors.keys()])remove(id)}

  function setName(id,name){
    const a=actors.get(id)
    if(!a||!name||a.name===name)return
    a.name=name
    drop(a.label)
    a.label=makeTextSprite(name,'rgba(12,32,39,0.78)','#fff8e6',26,18,8)
    a.label.visible=false
    group.add(a.label)
  }

  function showChat(id,name,text,now){
    const a=ensure(id,name)
    setName(id,name)
    drop(a.bubble)
    a.bubble=makeTextSprite(text.length>22?text.slice(0,21)+'…':text,'rgba(255,252,242,0.96)','#173934',24,18,10)
    a.bubble.visible=false
    group.add(a.bubble)
    a.bubbleUntil=now+5.5
    a.typing=''
  }

  // What a friend is typing, the newest end of it, over their head.
  function showTyping(id,name,text,now){
    const a=actors.get(id)
    if(!a)return
    if(!text){
      if(a.typing){drop(a.bubble);a.bubble=null;a.typing=''}
      return
    }
    const words='⌨ '+(text.length>20?'…'+text.slice(-19):text)
    if(a.typing!==words){
      setName(id,name)
      drop(a.bubble)
      a.bubble=makeTextSprite(words,'rgba(222,241,236,0.92)','#1d4a43',22,16,9)
      a.bubble.visible=false
      group.add(a.bubble)
      a.typing=words
    }
    a.bubbleUntil=now+7
  }

  function wear(a,look){
    const female=!!look.female
    a.data.setGender(female)
    Object.assign(a.data,sanitize(look,female))
  }

  function applySnapshot(msg,rosterName){
    if(msg.t==='bye'){remove(msg.id);return}
    const a=ensure(msg.id,String(msg.name||rosterName||'同学').slice(0,16))
    if(msg.name)setName(msg.id,String(msg.name).slice(0,16))
    if(msg.a){
      const key=JSON.stringify(msg.a)
      if(key!==a.lookKey){a.lookKey=key;wear(a,msg.a)}
    }
    const now=performance.now(),x=num(msg.x),y=num(msg.y),z=num(msg.z)
    const gap=(now-a.recvAt)/1000
    // A little dead reckoning hides most of the network delay on fast rides.
    if(a.ready&&gap>.025&&gap<.5){
      a.vel.set((x-a.target.x)/gap,0,(z-a.target.z)/gap)
      if(a.vel.lengthSq()>900)a.vel.setScalar(0)
    }else if(gap>=.5)a.vel.setScalar(0)
    a.target.set(x,y,z);a.recvAt=now
    a.ry=num(msg.ry);a.speed=Math.max(0,num(msg.v));a.lift=Math.max(0,num(msg.l))
    a.inside=String(msg.in||'');a.mode=modes.includes(msg.m)?msg.m:'walk'
    a.info={st:!!msg.st,sw:!!msg.sw,bt:!!msg.bt,s:num(msg.s),br:!!msg.br,rv:!!msg.rv,
      lt:typeof msg.lt==='number'?msg.lt:null,po:typeof msg.po==='string'?msg.po.slice(0,16):null,
      sp:Number.isFinite(msg.sp)?msg.sp:null,
      tk:Array.isArray(msg.tk)?[num(msg.tk[0]),num(msg.tk[1],.1)]:null,
      ve:Array.isArray(msg.ve)?msg.ve:null,
      cw:a.mode==='car'&&!msg.tk?unpackWrap(msg.cw):null,
      pa:Array.isArray(msg.pa)?[String(msg.pa[0]),num(msg.pa[1])]:null,
      gun:Array.isArray(msg.gun)?[num(msg.gun[0]),!!msg.gun[1]]:null,
      dr:!!msg.dr,ni:!!msg.ni,
      // What this friend is doing with somebody: act, role, seconds in, with whom.
      em:Array.isArray(msg.em)&&Object.hasOwn(pairActs,msg.em[0])?[msg.em[0],msg.em[1]==='b'?'b':'a',num(msg.em[2]),String(msg.em[3]||'')]:null}
    a.emAt=now
    if(!a.ready){
      a.root.position.copy(a.target)
      a.yaw=a.root.rotation.y=a.ry
      a.ready=true
    }
  }

  function punch(id,side,t){
    const a=actors.get(id)
    if(a)a.punch={side:side==='L'?'L':'R',start:t}
  }
  // A friend was knocked down. Everyone plays the same fall on their own screen.
  function fall(id,hit){
    const a=actors.get(id)
    if(!a||!a.root.visible||a.info.pa||a.mode!=='walk')return
    const dx=num(hit?.dx,1),dz=num(hit?.dz),side=hit?.side<0?-1:1
    const reaction=knockdown(a.person,world,{x:dx,z:dz},Math.min(6,Math.max(1.6,num(hit?.force,3.8))),side,{mode:'walk',dx,dz,range:8})
    a.fall={reaction}
  }

  function putAway(a){
    helmet(a.root,false);a.car?.hide();a.ride?.hide()
    if(a.tank)a.tank.root.visible=false
    if(a.boat)a.boat.visible=false
  }

  function dress(a,mode,quality=2){
    const {ve,cw}=a.info,key=mode+':'+(ve?ve.join():'')+(cw?':'+JSON.stringify(cw)+':'+quality:'')
    if(key===a.dressed)return
    a.dressed=key
    a.dresser??=rideDresser(a.root)
    const [color,style,model,glass,w,h,l,r]=ve??[],[length,width,height]=sizes[mode]
    a.dresser({mode,id:'friend-'+a.id,color:num(color,paints[mode]),style:typeof style==='string'?style:undefined,wrap:cw,quality,
      model:Number.isInteger(model)&&model>=0?model:undefined,glass:!!glass,
      width:num(w,width)||width,height:num(h,height)||height,length:num(l,length)||length,radius:num(r)||undefined})
  }

  // The friend's clone of the rowing boat.
  function rowboat(a){
    if(!a.boat){
      const source=scene.getObjectByName('RowingBoat')
      if(!source)return null
      a.boat=source.clone(true);a.boat.name='FriendBoat';group.add(a.boat)
      a.oars=['LeftOar','RightOar'].map((n,i)=>({arm:a.boat.getObjectByName(n),s:i?1:-1})).filter(o=>o.arm)
    }
    return a.boat
  }

  function pose(a,t,dt,env,step,speed){
    const {person,root,info:i}=a
    const mode=i.sw?'swim':i.bt?'boat':i.tk?'tank':a.mode
    if(mode!==a.shown){putAway(a);a.shown=mode}
    root.visible=true
    if(a.shade)a.shade.visible=!(mode==='swim'||mode==='boat')
    const floor=env.inside?null:ground
    if(mode==='swim'){
      a.phase+=dt*(.56+speed*1.06)
      person.animate(t,a.phase,speed,false,0,false,false,false,null,{swim:true});return
    }
    if(mode==='boat'){
      a.phase+=dt*(.56+speed*1.06)
      const boat=rowboat(a)
      if(boat){
        boat.visible=true;boat.position.copy(root.position)
        boat.rotation.set(.018*Math.cos(t*1.9),a.yaw,.029*Math.sin(t*1.53),'YXZ')
        for(const {arm,s} of a.oars)oarTransform(s,a.phase,arm.position,arm.rotation)
      }
      person.animate(t,a.phase,speed,false,0,true);return
    }
    if(mode==='bike'){
      a.pedal+=step
      person.animate(t,crankAngle(a.pedal),speed,true,a.lift,false,false,false,floor,null)
      dress(a,'bike');return
    }
    if(mode==='car'||mode==='tank'){
      person.animate(t,a.phase,0,false,a.lift,false,false,true,floor,null)
      if(mode==='tank'){
        root.visible=false
        a.tank??=campusTank(group)
        a.tank.root.visible=true
        a.tank.place(root.position,-a.yaw,a.odo,i.tk[0],i.lt??env.night>.3,i.tk[1])
        a.tank.animate(t);return
      }
      a.car??=playerCar(person)
      dress(a,'car',env.quality)
      setWrapNight(a.root.getObjectByName('PlayerCar'),env.night)
      a.car.update(t,speed,a.odo,i.s,env.night,i.br,{signedSpeed:i.rv?-speed:speed,door:false,lights:i.lt??undefined,roughness:.11})
      return
    }
    a.phase+=gaitPhase(step,speed)
    if(mode==='scooter'||mode==='board'){
      person.animate(t,a.phase,speed,false,a.lift,false,false,false,floor,null)
      a.ride??=boardScooter(person)
      if(mode==='scooter')dress(a,'scooter')
      a.ride.update(mode,t,speed,a.odo,i.s,env.night,i.br,{signedSpeed:i.rv?-speed:speed,lights:i.lt??undefined,roughness:.11})
      return
    }
    // A bed also sets the legacy seated flag. Apply its explicit pose before the seat fallback.
    if(i.st&&i.po==='lie'&&env.inside?.locations?.some(p=>p.kind==='bed')){
      person.animate(t,a.phase,0,false,0,false,false,false,null,{pose:'lie',support:{height:i.sp??0}});return
    }
    if(i.st){person.animate(t,a.phase,0,false,0,false,false,true,floor,null);return}
    const heading=-a.yaw,dx=root.position.x-a.px,dz=root.position.z-a.pz,length=Math.hypot(dx,dz)
    const forward=length>1e-4?(dx*Math.sin(heading)-dz*Math.cos(heading))/length:1
    const lateral=length>1e-4?(dx*Math.cos(heading)+dz*Math.sin(heading))/length:0
    person.animate(t,a.phase,speed,false,a.lift,false,env.raining&&!env.inside,false,floor,
      {forward,lateral,vertical:0,pose:i.po,support:i.sp!=null?{height:i.sp}:null})
  }

  function move(a,t,dt,env,now){
    const {root}=a
    if(a.shown==='held'){root.rotation.set(0,a.yaw,0);root.userData.stow=false;a.shown=''}
    if(a.fall){
      putAway(a);root.visible=true;a.shown=''
      if(a.fall.reaction.update(t,dt)){a.fall=null;root.position.copy(a.target);a.yaw=root.rotation.y=a.ry}
      else a.yaw=root.rotation.y
      return
    }
    const age=Math.min(.15,(now-a.recvAt)/1000)
    goal.copy(a.target).addScaledVector(a.vel,age)
    const px=a.px=root.position.x,pz=a.pz=root.position.z
    if(root.position.distanceToSquared(goal)>64)root.position.copy(goal)
    else root.position.lerp(goal,1-Math.exp(-14*dt))
    const turn=Math.atan2(Math.sin(a.ry-a.yaw),Math.cos(a.ry-a.yaw))
    a.yaw+=turn*(1-Math.exp(-14*dt));root.rotation.y=a.yaw
    const step=Math.hypot(root.position.x-px,root.position.z-pz)
    const speed=dt>0?Math.min(step/dt,a.speed+2):0
    a.odo+=a.info.rv?-step:step
    pose(a,t,dt,env,step,speed)
  }

  // Somebody in another player's arms goes exactly where those arms are.
  function cradle(a,t,dt,env,now){
    const holder=env.holderOf(a.info.em[3])
    if(!holder?.parent)return move(a,t,dt,env,now)
    const {person,root}=a
    if(a.shown!=='held'){putAway(a);a.shown='held'}
    a.fall=null;root.visible=true;root.userData.stow=true
    root.rotation.set(0,holder.rotation.y,0)
    person.animate(t,0,0,false,0,false,false,false,null,{forward:1,lateral:0})
    lieInArms(root,holder.position,holder.rotation.y)
    carriedPose(person.avatar?.model,holder.rotation.y)
    a.target.copy(root.position);a.vel.setScalar(0);a.yaw=holder.rotation.y
    if(a.shade)a.shade.visible=false
  }

  // Passengers are placed from the driver's ride on this screen, so they never lag behind it.
  function carry(a,t,dt,env,now){
    const [driver,index]=a.info.pa
    const vehicle=env.vehicleOf(driver)
    if(!vehicle||!seatPose(vehicle,index,seat))return move(a,t,dt,env,now)
    const {person,root}=a
    if(a.shown!=='seat'){putAway(a);a.shown='seat'}
    a.fall=null;root.visible=true
    root.position.copy(seat.pos);a.target.copy(seat.pos);a.vel.setScalar(0)
    a.yaw=root.rotation.y=seat.ry
    if(a.shade)a.shade.visible=false
    root.userData.stow=true
    if(seat.stand)person.animate(t,0,0,false,0)
    else person.animate(t,0,0,false,0,false,false,true)
    sitPose(root,seat.pose)
    if(vehicle.kind==='scooter'){
      if(!a.ride){a.ride=boardScooter(person);a.ride.hide()}
      helmet(root,true)
    }
  }

  function dressing(a,t,env){
    const {root,info:i}=a,model=a.person.avatar?.model
    if(a.punch){
      const phase=punchPhase(t-a.punch.start)
      if(phase)punchPose(model,root,a.punch.side,phase.w,phase.k)
      else if(t-a.punch.start>punchTime)a.punch=null
    }
    const armed=!!i.gun&&a.shown==='walk'&&!a.fall
    if(armed){
      a.gun??=Object.assign(part(a.root,'water:gun:friend',gunArt(0xf08a34)),{name:'FriendGun'})
      const [pitch,firing]=i.gun
      a.gun.visible=true;a.gun.scale.setScalar(1.15)
      a.gun.position.set(.09,1.2,-.4);a.gun.rotation.set(pitch,0,0)
      gunPose(model,root,pitch)
      if(firing){
        muzzle.set(.09,1.2+Math.sin(pitch)*.5,-.92).applyAxisAngle(up,root.rotation.y).add(root.position)
        aim.set(0,Math.sin(pitch),-Math.cos(pitch)).applyAxisAngle(up,root.rotation.y)
        effects.stream?.(muzzle,aim)
      }
    }else if(a.gun)a.gun.visible=false
    if(i.em&&!held(a)&&a.shown==='walk'&&!a.fall)pairPose(model,root,i.em[0],i.em[1],i.em[2]+(performance.now()-a.emAt)/1000)
    if(i.dr&&(a.mode==='car'||a.mode==='scooter'))effects.drift?.(root.position,-a.yaw,a.mode)
    if(i.ni&&(a.mode==='car'||a.mode==='scooter'))effects.nitro?.(root.position,-a.yaw,a.mode)
  }

  // Passengers' names stack above the driver's, so that a full car stays readable.
  function place(a,t,env){
    const driver=a.shown==='seat'&&env.vehicleOf(a.info.pa[0])
    let h=a.shown==='tank'?2.95:a.shown==='car'?2.12:1.98,at=a.root.position
    if(driver){at=driver.root.position;h=(driver.kind==='tank'?2.95:isCar(driver.kind)?2.12:1.98)+.25*(a.info.pa[1]+1)}
    // In someone's arms: the name stacks above the carrier's.
    const holder=a.shown==='held'&&env.holderOf(a.info.em?.[3])
    if(holder){at=holder.position;h=2.24}
    a.label.visible=env.names!==false
    a.label.position.copy(at);a.label.position.y+=h
    if(a.bubble){
      if(t>=a.bubbleUntil){drop(a.bubble);a.bubble=null}
      else{a.bubble.visible=true;a.bubble.position.copy(a.label.position);a.bubble.position.y+=.3}
    }
  }

  function hide(a){
    if(a.shown==='held'){a.root.rotation.set(0,a.yaw,0);a.root.userData.stow=false}
    putAway(a);a.shown='';a.root.visible=false;a.label.visible=false
    if(a.bubble)a.bubble.visible=false
  }

  // env: {roomKey, inside, eye, scene, night, raining, vehicleOf(id)}
  // Drivers and walkers move first. Passengers are seated afterwards, once every
  // ride (the local one too) stands where this frame draws it.
  function step(seated,t,dt,env){
    if(group.parent!==env.scene)env.scene.add(group)
    const now=performance.now()
    for(const a of actors.values()){
      // Those who ride on someone else are placed after everyone who moves.
      if((!!a.info.pa||held(a))!==seated)continue
      if(!a.ready||hidden.has(a.id)||a.inside!==env.roomKey||env.eye&&a.target.distanceToSquared(env.eye)>240*240){hide(a);continue}
      if(seated&&held(a))cradle(a,t,dt,env,now)
      else if(seated)carry(a,t,dt,env,now)
      else{
        a.root.userData.stow=a.mode==='scooter'&&env.pillion(a.id)
        move(a,t,dt,env,now)
      }
      dressing(a,t,env)
      place(a,t,env)
    }
  }
  const update=(t,dt,env)=>step(false,t,dt,env),seatAll=(t,dt,env)=>step(true,t,dt,env)

  // The ride of one friend, in the form the seats need.
  function vehicleOf(id){
    const a=actors.get(id)
    if(!a||!a.ready||!a.root.parent)return null
    const kind=rideKind(a.mode,!!a.info.tk,a.info.ve?.[2])
    if(!kind)return null
    if(kind==='tank')return a.tank?{root:a.tank.root,kind,aim:a.info.tk[0]}:null
    const ve=a.info.ve
    const body=isCar(kind)
    return {root:a.root,kind,sx:body?num(ve?.[4],1.66)/1.66:1,sy:body?Math.max(.973,num(ve?.[5],1.63)/1.63):1,sz:body?num(ve?.[6],3.36)/3.36:1}
  }

  // Friends who are drawn by a party game instead of walking about here.
  function setHidden(ids){
    hidden.clear()
    for(const id of ids){hidden.add(id);const a=actors.get(id);if(a)hide(a)}
  }

  function passengerCount(id){
    let n=0
    for(const o of actors.values())if(o.info.pa?.[0]===id)n++
    return n
  }
  function hasPassenger(id){
    for(const o of actors.values())if(o.info.pa?.[0]===id)return true
    return false
  }

  return {group,applySnapshot,showChat,showTyping,setName,remove,clear,update,seatAll,punch,fall,vehicleOf,setHidden,
    passengerCount,hasPassenger,values:()=>actors.values(),
    get(id){return actors.get(id)},list:()=>[...actors.values()],get count(){return actors.size}}
}
