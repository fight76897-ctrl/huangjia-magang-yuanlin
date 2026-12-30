import {driving} from './tuning.js'

const {camera,warning,walk}=driving
const limit=(x,min,max)=>Math.max(min,Math.min(max,x))
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
const smooth=x=>x*x*(3-2*x)
const motor=mode=>mode==='car'||mode==='scooter'

export function warningLead(hull,alert){
  if(!hull?.active||!motor(hull.kind)||!Number.isFinite(hull.speed)||alert<=0)return 0
  return warning.seconds*smooth(limit((hull.speed-warning.start)/(warning.full-warning.start),0,1))
}
export function walkScale(state,brisk,boost){
  if(state.mode!=='walk'||brisk||boost||state.activity||state.racing||state.swim||state.boat||state.specialRound)return 1
  return limit(Number.isFinite(state.walkPace)?state.walkPace:walk.scale,walk.min,walk.max)
}
export const kmh=speed=>(Number.isFinite(speed)?Math.abs(speed)*driving.kmh:0).toFixed(1)
export function speedFraction(mode,speed){
  if(!motor(mode)||!Number.isFinite(speed))return 0
  return limit(Math.abs(speed)/(mode==='car'?camera.carSpeed:camera.scooterSpeed),0,1)
}
export const motionAllowed=(state,reduced)=>!reduced&&state.cameraMotion!==false

// Exact critically damped spring. The camera follows the vehicle, never the other way round.
function spring(axis,target,omega,dt){
  const error=axis.x-target,c=axis.v+omega*error,k=Math.exp(-omega*dt)
  axis.x=target+(error+c*dt)*k;axis.v=(axis.v-omega*c*dt)*k
}
export function createChase(){
  const distance={x:0,v:0},angle={x:0,v:0}
  let mode=''
  function reset(){mode='';distance.x=distance.v=angle.x=angle.v=0}
  function sample(state,dt,{rear=false,heading=state.yaw,drag=false,reduced=false}={}){
    const yaw=rear?heading+Math.PI:state.yaw
    const enabled=motor(state.mode)&&!state.tank&&!state.ride&&!state.activity&&!state.inside&&motionAllowed(state,reduced)
    if(!enabled||rear){reset();return {yaw,fov:0,extra:0,enabled:false}}
    const speed=smooth(speedFraction(state.mode,state.speed)),elapsed=limit(dt,0,camera.maxFrame)
    if(mode!==state.mode){reset();mode=state.mode;angle.x=yaw}
    spring(distance,speed,camera.response,elapsed)
    if(drag||state.first){angle.x=yaw;angle.v=0}
    else{
      angle.x=yaw+limit(wrap(angle.x-yaw),-camera.maxTurnLag,camera.maxTurnLag)
      spring(angle,yaw,camera.yawResponse,elapsed)
    }
    const amount=limit(distance.x,0,1)
    return {yaw:yaw+limit(wrap(angle.x-yaw),-camera.maxTurnLag,camera.maxTurnLag)*amount,
      fov:amount*camera.maxFov,extra:state.first?0:amount*camera.extraDistance,enabled:true}
  }
  return {sample,reset}
}
