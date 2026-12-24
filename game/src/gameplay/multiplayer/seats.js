// Where friends sit on a ride, in the vehicle's own frame: forward is -Z, right
// is +X. The driver keeps the seat the game already draws.
import * as T from 'three'
import {roadster} from '../../vehicles/car/car-models.js'

const up=new T.Vector3(0,1,0)

// x, y, z place the passenger's hips over the ground of the ride, pose names how
// they sit (seat-poses.js). The back seat of a car moves with the body's length.
const back=sz=>.55+.4/sz

export const seatPlans={
  scooter:{name:'小电驴',seats:[{x:0,y:0,z:.47,pose:'pillion'}]},
  car:{name:'小汽车',seats:[{x:.344,y:0,z:.112,pose:'car'},
    {x:-.31,y:0,z:back,pose:'carRear'},{x:.31,y:0,z:back,pose:'carRear'}]},
  // The roadster has room for one friend beside the driver.
  sports:{name:'跑车',seats:[{x:.344,y:0,z:.112,pose:'car'}]},
  // One stands in the commander's hatch, two sit on the back edge of the deck facing back.
  tank:{name:'坦克',seats:[{x:-.26,y:1.02,z:.27,stand:true,turret:true,pose:'hatch'},
    {x:-.5,y:.715,z:1.72,yaw:Math.PI,pose:'deck'},{x:.5,y:.715,z:1.72,yaw:Math.PI,pose:'deck'}]}
}
export const rideKind=(mode,tank,model)=>tank?'tank':mode==='car'?(model===roadster?'sports':'car'):mode==='scooter'?'scooter':null
export const isCar=kind=>kind==='car'||kind==='sports'
export const seatCount=kind=>seatPlans[kind]?.seats.length??0

// Pillion riders wear a helmet like anyone else on two wheels.
export function helmet(root,on){
  const cap=root.getObjectByName('RidingHelmet')
  if(!cap)return
  root.userData.helmet=cap.visible=on&&root.getObjectByName('Portrait')?.userData.helmet!==0
}

// vehicle: {root, kind, sx, sy, sz, aim}. Writes the seat's world position and
// heading (as a rotation.y) into "out". A taller body lifts its seats.
export function seatPose({root,kind,sx=1,sy=1,sz=1,aim=0},index,out){
  const seat=seatPlans[kind]?.seats[index]
  if(!seat)return null
  const p=out.pos.set(seat.x*sx,seat.y+.565*Math.max(0,sy-1),(seat.z.call?seat.z(sz):seat.z)*sz)
  let yaw=seat.yaw||0
  if(seat.turret){
    p.z-=.06;p.applyAxisAngle(up,-aim);p.z+=.06
    yaw-=aim
  }
  p.applyAxisAngle(up,root.rotation.y).add(root.position)
  out.ry=root.rotation.y+yaw
  out.stand=!!seat.stand
  out.pose=seat.pose
  return out
}
