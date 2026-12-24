// Riding together. The driver owns the seats: a passenger asks, is given one and
// rides along until either side leaves.
import {seatCount,seatPlans,seatPose,isCar,helmet} from './seats.js'
import {sitPose} from './seat-poses.js'

const why={full:'座位满了',gone:'对方已经下车了',busy:'对方现在不方便载人'}

export function createCarpool({state,hero,room,remotes,bridge,notice}){
  const taken=new Map() // seat number -> friend id, when this player drives
  const pose={pos:hero.root.position.clone(),ry:0,stand:false}
  let asking=null,kind=null,shade=null

  const name=id=>room.peers.find(p=>p.id===id)?.name||'同学'
  const own=()=>bridge.ownVehicle()

  function freeSeat(k){
    for(let i=0;i<seatCount(k);i++)if(!taken.has(i))return i
    return -1
  }
  function release(reason){
    for(const id of taken.values())room.sendEvent('ride.end',{why:reason||''},id)
    taken.clear()
  }

  // ---------------------------------------------------------------- passenger
  function ask(driver){
    if(state.ride||!bridge.canBoard())return
    if(asking&&performance.now()-asking.at<2500)return
    asking={driver,at:performance.now()}
    room.sendEvent('ride.ask',{},driver)
  }
  function board(driver,seat,k){
    if(state.ride||!bridge.canBoard()){room.sendEvent('ride.off',{},driver);return}
    bridge.board()
    state.ride={driver,seat,kind:k,lost:0,heading:null}
    shade=hero.root.children.find(o=>o.isMesh&&o.geometry.type==='PlaneGeometry')
    notice(`上了${name(driver)}的${seatPlans[k]?.name||'车'}。按 E 或点「下车」离开。`)
  }
  function getOff(quiet){
    const ride=state.ride
    if(!ride)return
    state.ride=null
    if(shade)shade.visible=true
    helmet(hero.root,false);hero.root.userData.stow=false
    room.sendEvent('ride.off',{},ride.driver)
    bridge.unboard(remotes.vehicleOf(ride.driver),ride.seat)
    if(!quiet)notice('下车了。')
  }

  // ------------------------------------------------------------------- events
  function handle({from,kind:event,data}){
    if(event==='ride.ask'){
      const mine=own(),seat=mine?freeSeat(mine.kind):-1
      // Asking twice keeps the same seat.
      const already=[...taken].find(([,id])=>id===from)
      if(!mine)room.sendEvent('ride.no',{why:'gone'},from)
      else if(already)room.sendEvent('ride.ok',{seat:already[0],kind:mine.kind},from)
      else if(seat<0)room.sendEvent('ride.no',{why:'full'},from)
      else{
        taken.set(seat,from);kind=mine.kind
        room.sendEvent('ride.ok',{seat,kind:mine.kind},from)
        notice(`${name(from)} 上车了。`)
      }
      return true
    }
    if(event==='ride.ok'){
      if(asking?.driver===from){asking=null;board(from,Math.max(0,data?.seat|0),data?.kind)}
      return true
    }
    if(event==='ride.no'){
      if(asking?.driver===from){asking=null;notice(why[data?.why]||'现在上不了车。')}
      return true
    }
    if(event==='ride.off'){
      for(const [seat,id] of taken)if(id===from)taken.delete(seat)
      return true
    }
    if(event==='ride.end'){
      if(state.ride?.driver===from){getOff(true);notice(data?.why==='walk'?'车主下车了。':'行程结束。')}
      return true
    }
    return false
  }

  // Before movement: hand seats back when the ride they belong to is gone.
  function check(){
    if(!taken.size)return
    if(!room.role){taken.clear();return}
    if(own()?.kind!==kind){release('walk');return}
    const here=new Set(room.peers.map(p=>p.id))
    for(const [seat,id] of taken)if(!here.has(id))taken.delete(seat)
  }

  // After the friends have moved: put this passenger in the seat.
  function sit(t,dt){
    const ride=state.ride
    if(!ride)return
    const vehicle=room.role?remotes.vehicleOf(ride.driver):null
    if(!vehicle||vehicle.kind!==ride.kind){
      ride.lost+=dt
      if(!room.role||ride.lost>2.5){getOff(true);notice('车主离开了。');return}
    }else ride.lost=0
    if(!vehicle||!seatPose(vehicle,ride.seat,pose))return
    hero.root.position.copy(pose.pos);hero.root.rotation.y=pose.ry
    // The camera turns with the car, so that looking ahead stays ahead.
    const heading=-vehicle.root.rotation.y
    if(ride.heading!=null)state.yaw+=Math.atan2(Math.sin(heading-ride.heading),Math.cos(heading-ride.heading))
    ride.heading=heading
    ride.stand=pose.stand
    if(shade)shade.visible=false
    hero.root.userData.stow=true
    if(pose.stand)hero.animate(t,0,0,false,0)
    else hero.animate(t,0,0,false,0,false,false,true)
    sitPose(hero.root,pose.pose)
    if(ride.kind==='scooter')helmet(hero.root,true)
  }

  // The nearest friend's ride with room left, for the on-screen prompt.
  function nearby(pos){
    if(!room.role||state.ride)return null
    let best=null
    for(const a of remotes.list()){
      const vehicle=remotes.vehicleOf(a.id)
      if(!vehicle||!a.root.visible&&vehicle.kind!=='tank')continue
      const p=vehicle.root.position,d=Math.hypot(p.x-pos.x,p.z-pos.z),reach=vehicle.kind==='tank'?3.6:isCar(vehicle.kind)?2.9:1.9
      if(d>reach||Math.abs(p.y-pos.y)>1.4||best&&d>=best.distance)continue
      const used=remotes.list().filter(o=>o.info.pa?.[0]===a.id).length
      if(used>=seatCount(vehicle.kind))continue
      best={id:a.id,distance:d,label:`上${a.name}的${seatPlans[vehicle.kind].name}`}
    }
    return best
  }

  function reset(){
    if(state.ride){state.ride=null;if(shade)shade.visible=true;helmet(hero.root,false);bridge.unboard(null,0)}
    hero.root.userData.stow=false
    taken.clear();asking=null
  }

  return {ask,getOff,handle,check,sit,nearby,reset,release,get passengers(){return [...taken.values()]}}
}
