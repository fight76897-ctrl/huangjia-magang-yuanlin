// Glues WebRTC room networking, remote player avatars, HUD badge, and UI panel
// together so main.js stays minimal and single-player offline mode is untouched.
import * as T from 'three'
import {createElement,Users} from 'lucide'
import {createRoomManager} from './webrtc-room.js'
import {createRemotePlayers,makeTextSprite} from './remote-players.js'
import {createRoomView} from './room-view.js'
import {createCarpool} from './carpool.js'
import {setWeather} from '../../presentation/weather/environment.js'
import './multiplayer.css'

const NAME_KEY='smu:mp-name'
const loadName=()=>{try{return localStorage.getItem(NAME_KEY)||'马岗同学'}catch{return '马岗同学'}}
const saveName=v=>{try{localStorage.setItem(NAME_KEY,v)}catch{}}
const roomKeyOf=inside=>inside?`${inside.site?.name||''}|${inside.floor||''}|${inside.room||''}`:''

export function createMultiplayer({scene,world,hero,state,look,ui,bridge,getLift=()=>0}){
  const effects={}
  const remotes=createRemotePlayers({scene,world,effects})
  const chatLog=[],handlers=[],listeners={},known=new Map()
  let clock=0,lastSend=0,lastWorld=0,lastLook='',lastLookAt=0,current=state

  function on(name,fn){(listeners[name]??=new Set()).add(fn);return ()=>listeners[name].delete(fn)}
  function emit(name,value){for(const fn of listeners[name]??[])fn(value)}

  const badge=document.createElement('button')
  badge.id='mpBadge';badge.hidden=true;badge.title='打开联机房间'
  badge.onclick=()=>open()
  // The room badge and the microphone button sit side by side.
  const bar=document.createElement('div')
  bar.id='mpBar';bar.append(badge)
  document.querySelector('#game')?.append(bar)

  function updateBadge(){
    if(!room.role){badge.hidden=true;return}
    const label=room.roomCode==='P2P'?`直连 · ${room.peers.length} 人`:`房号 ${room.roomCode} · ${room.peers.length} 人`
    badge.replaceChildren(createElement(Users,{'aria-hidden':'true'}),document.createTextNode(label))
    badge.hidden=false
  }

  function appendChat(msg){
    chatLog.push(msg)
    if(chatLog.length>40)chatLog.shift()
    if(msg.id!==room.selfId)remotes.showChat(msg.id,msg.name,msg.text,clock)
    const handled=listeners.chat?.size&&[...listeners.chat].map(fn=>fn(msg)).some(Boolean)
    if(!handled&&msg.id!==room.selfId)ui.notice(`${msg.name}：${msg.text}`)
    view.refresh()
  }

  // Forget the room's people and everything that depends on them.
  function reset(){
    carpool.reset();remotes.clear();known.clear();chatLog.length=0;updateBadge()
    emit('reset')
  }

  const room=createRoomManager({
    onStatus(){
      updateBadge();view.refresh()
      // Leaving can also happen underneath us: a full room or a host that quit.
      if(!room.role&&known.size)reset()
      emit('status')
    },
    onPeers(list){
      updateBadge()
      const here=new Set()
      for(const p of list){
        if(p.self)continue
        here.add(p.id)
        remotes.setName(p.id,p.name)
        if(!known.has(p.id)){known.set(p.id,p.name);emit('join',{id:p.id,name:p.name})}
        else known.set(p.id,p.name)
      }
      for(const [id,name] of known)if(!here.has(id)){known.delete(id);remotes.remove(id);emit('gone',{id,name})}
      if(room.role){
        lastLook='';lastSend=-1
        room.sendState(localSnapshot(true))
      }
      view.refresh();emit('peers')
    },
    onState(msg){
      if(msg.t==='bye'){remotes.remove(msg.id);return}
      const p=room.peers.find(item=>item.id===msg.id)
      remotes.applySnapshot(msg,p?.name)
    },
    onChat:appendChat,
    onEvent(event){
      for(const fn of handlers)if(fn(event))return
    },
    onWorld(msg){
      if(Number.isFinite(msg.h))state.hour=msg.h
      // Legacy hosts only send the preset. Current hosts can also tune its sliders.
      setWeather(state,msg.w)
      for(const k of ['rain','wind','fog'])if(Number.isFinite(msg[k])&&msg[k]>=0&&msg[k]<=1)state[k]=msg[k]
      if(typeof msg.sc==='boolean')state.syncClock=msg.sc
    }
  })

  state.isClockGuest=()=>room.role==='guest'
  state.blockGuestClock=()=>{
    if(!state.isClockGuest())return false
    ui.notice('联机时时间由房主控制')
    // A modal journal or phone would otherwise cover the notice on the body.
    const notice=document.getElementById('campusNotice')
    if(notice)document.querySelector('dialog[open]')?.append(notice)
    return true
  }

  const session={
    log:chatLog,
    rename(value){
      const name=String(value||'').trim().slice(0,16)||'马岗同学'
      saveName(name);room.setName(name)
      return name
    },
    joined(){lastLook='';updateBadge()},
    leave(){carpool.getOff(true);room.leave();reset()}
  }
  const view=createRoomView({room,session,notice:ui.notice})
  const carpool=createCarpool({state,hero,room,remotes,bridge,notice:ui.notice})
  handlers.push(carpool.handle)

  function localSnapshot(forceLook=false){
    const female=!!current.memory.get('female')
    const curLook={...look(),female}
    const lk=JSON.stringify(curLook)
    // Sent again now and then, in case the first copy never arrived.
    const includeLook=forceLook||lk!==lastLook||clock-lastLookAt>3
    if(includeLook){lastLook=lk;lastLookAt=clock}
    const p=hero.root.position,ride=current.ride
    return {
      name:room.name,
      x:+p.x.toFixed(3),y:+p.y.toFixed(3),z:+p.z.toFixed(3),
      ry:+hero.root.rotation.y.toFixed(3),
      v:+(current.speed||0).toFixed(2),
      l:+Math.max(0,getLift()||0).toFixed(2),
      m:current.mode||'walk',
      st:!!(current.seat||current.rest),
      sw:!!current.swim,
      bt:!!current.boat,
      in:roomKeyOf(current.inside),
      ...bridge.snapshot(),
      ...(ride?{pa:[ride.driver,ride.seat]}:{}),
      ...(current.emote?{em:[current.emote.act,current.emote.role,+Math.max(0,clock-current.emote.start).toFixed(2),current.emote.with]}:{}),
      ...(includeLook?{a:curLook}:{})
    }
  }

  function open(){
    ui.panel('multiplayer','Users','联机房间','<div id="mpRoomView"></div>')
    view.mount(document.querySelector('#mpRoomView'))
  }

  // Names over heads can be switched off, and stay out of photographs.
  const named=curState=>curState.nameTags!==false&&!document.body.matches('.photographing,.hud-hidden')
  let tag=null,tagged=''
  const above=new T.Vector3()
  function nameSelf(curState){
    const cradled=curState.emote?.act==='carry'&&curState.emote.role==='b'
    if(!named(curState)||cradled||curState.first||curState.aerial||curState.activity||!hero.root.visible){
      if(tag)tag.visible=false
      return
    }
    if(tagged!==room.name){
      if(tag){tag.removeFromParent();tag.material.map.dispose();tag.material.dispose()}
      tagged=room.name
      tag=makeTextSprite(tagged,'rgba(12,32,39,0.6)','#ffe39a',24,16,7)
    }
    const world=curState.inside?.scene||scene
    if(tag.parent!==world)world.add(tag)
    tag.position.copy(hero.root.getWorldPosition(above))
    tag.position.y+=curState.tank?2.95:curState.mode==='car'?2.12:1.98
    tag.visible=true
  }

  const env={}
  function environment(curState){
    env.names=named(curState)
    env.roomKey=roomKeyOf(curState.inside);env.inside=curState.inside;env.eye=hero.root.position
    env.scene=curState.inside?.scene||scene;env.night=curState.night;env.raining=curState.raining
    env.quality=curState.quality
    env.vehicleOf=vehicleOf;env.pillion=pillion;env.holderOf=holderOf
    return env
  }
  // Somebody on the back of this scooter: the driver's backpack has to come off.
  const pillion=id=>id===room.selfId?carpool.passengers.length>0
    :current?.ride?.driver===id||remotes.hasPassenger(id)
  const vehicleOf=id=>id===room.selfId?bridge.ownVehicle():remotes.vehicleOf(id)
  const holderOf=id=>id===room.selfId?hero.root:remotes.get(id)?.root

  // Once per frame, before the local camera and after the local vehicle moved.
  function update(t,dt,curState){
    clock=t;current=curState
    if(!room.role){
      if(curState.ride)carpool.reset()
      return
    }
    carpool.check()
    if(t-lastSend>=0.066){
      lastSend=t
      room.sendState(localSnapshot(false))
    }
    if(room.role==='host'&&t-lastWorld>=1.2){
      lastWorld=t
      room.sendWorld({h:+curState.hour.toFixed(3),w:curState.weather,sc:!!curState.syncClock,
        rain:curState.rain,wind:curState.wind,fog:curState.fog})
    }
    remotes.update(t,dt,environment(curState))
    emit('frame',{t,dt,state:curState})
  }
  // Passengers last: every ride now stands where this frame draws it.
  function after(t,dt,curState){
    nameSelf(curState)
    if(!room.role)return
    remotes.seatAll(t,dt,environment(curState))
    carpool.sit(t,dt)
    const own=bridge.ownVehicle()
    if(!curState.ride)hero.root.userData.stow=own?.kind==='scooter'&&carpool.passengers.length>0
  }

  // The game keeps drawing nothing while paused or hidden, so say where we are
  // now and then: friends still see this player standing there.
  setInterval(()=>{
    if(room.role&&(current.paused||document.hidden))room.sendState(localSnapshot(false))
  },1000)

  // Keep saved nickname ready at boot.
  room.setName(loadName())

  return {open,update,after,room,remotes,carpool,view,session,effects,on,emit,
    detachRoom(scene){
      // These objects outlive the room and own reusable avatar textures and labels.
      if(remotes.group.parent===scene)remotes.group.removeFromParent()
      if(tag?.parent===scene)tag.removeFromParent()
    },
    handle(fn){handlers.push(fn)},
    send:(kind,data,to)=>room.sendEvent(kind,data,to),
    roomKey:roomKeyOf,sprite:makeTextSprite,
    bubbleTyping:(id,text)=>remotes.showTyping(id,room.peers.find(p=>p.id===id)?.name,text,clock),
    name:id=>id===room.selfId?room.name:room.peers.find(p=>p.id===id)?.name||known.get(id)||'同学',
    friends:()=>room.peers.filter(p=>!p.self),
    get active(){return !!room.role}}
}
