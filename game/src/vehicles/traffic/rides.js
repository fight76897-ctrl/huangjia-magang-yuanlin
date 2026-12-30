// Main integration (all headings in radians, forward = sin(yaw), -cos(yaw)):
// 1. Import prepareFleet from here. Call prepareFleet(k) immediately after kit(scene),
//    before architecture/garden. Then use parking(scene,hero.root,world) after k.finish().
//    This excludes static lot cars/walls. garage installs dynamic capsule contacts on
//    world.capsuleIntersect; keep existing walk/bumper checks. No extra wall pass.
// 2. On foot, const v=garage.nearest(pos) returns null or {id,mode,label,x,z,yaw,...}.
//    Offer v.label with E/mobile. Call changeMode(v.mode,v.id). Do not pre-move pos.
//    garage.parked remains the personal vehicles map; garage.fleet holds all parked IDs.
// 3. changeMode(mode,id): keep state guards. Skip fitsCar for an explicit id.
//    if(!garage.change(state.mode,mode,pos,heading,t,id))return false
//    Remove old disperse and dismount-offset loops. change moves pos to vehicle or safe exit.
//    For explicit id set state.yaw=heading=garage.active.yaw AFTER change, including bikes.
//    Mode-only calls keep the existing personal vehicle shortcuts. Keep garage.animate(t)
//    after pose updates, pass heading as optional second arg. garage.cancel() on travel.
// 4. car.update / ride.update accept optional final {signedSpeed,lights,door,roughness}.
//    signedSpeed in m/s (negative reverse), lights optional boolean (default automatic),
//    door is a boolean driver-door request at rest, roughness 0..1. car.setDoor(bool),
//    car.setLights(bool|null), ride.setLights(bool|null) also supported.
// 5. In src/world/buildings/residence-portals.js guard all three parkedBike(k,...) calls with
//    if(!k.dynamicFleet). These exact Ruyi and Chunlin locations belong to the fleet.
//    If the props are needed for offline export, keep their original non-game path.
// 6. In fitsCar when garage.active?.mode==='car', call garage.fits(x,z,yaw) for
//    the individual wheelbase, body width and swept bumper. Keep the existing
//    personal-car probe when summoning. garage.drop(pos,yaw) always detaches and
//    parks the active ID, moves pos to a safe ground point and returns true. Main
//    owns state.mode, hide(), velocity and animation. change(...,'walk') uses it too.
// 7. Import {streets} from '../../world/roads/streets.js' and call streets(k) after garden(k),
//    before k.finish(). Returns world-aligned {kind,x,z,w,d} footprints. Solid
//    types are parcel, pickup, bin and hydrant. Road and bay paint is passable.
import * as T from 'three'
import {Capsule} from 'three/addons/math/Capsule.js'
import {lanes,segmentDistance,gateway,ground,screenWall,onLakeSteps,entrance,walkable,canStep,contains,plaza} from '../../world/map/layout.js'
import {lotCars,setParkingContacts} from '../../world/roads/north-parking.js'
import {fleetContacts} from '../../physics/collision/fleet-contacts.js'
import {bodies} from '../../physics/collision/vehicle-hull.js'
import {fleetVisuals} from './fleet-models.js'
import {carModel} from '../car/car-models.js'
import {normalizeStyle,packWrap,wrapCatalog} from '../car/wrap-style.js'
import {boarding,bicycleFeedback} from './vehicle-transit.js'
import {campusTank} from '../car/campus-tank.js'

const cells=new Map(),cell=(x,z)=>x*10000+z
for(const lane of lanes)for(let i=1;i<lane.points.length;i++){
  const a=lane.points[i-1],b=lane.points[i],r=lane.width/2
  const part={a,b,r,kind:lane.wetland?'wood':lane.foot||lane.steps?'stone':'asphalt',
    maxZ:lane.id===441600829?b[1]+.12:Infinity}
  for(let x=Math.floor((Math.min(a[0],b[0])-r)/20);x<=Math.floor((Math.max(a[0],b[0])+r)/20);x++){
    for(let z=Math.floor((Math.min(a[1],b[1])-r)/20);z<=Math.floor((Math.max(a[1],b[1])+r)/20);z++){
      const id=cell(x,z)
      if(!cells.has(id))cells.set(id,[])
      cells.get(id).push(part)
    }
  }
}
const paving=[[gateway.x,20,61,61],[gateway.x,-19,43,31],[1,-469,65,76],[screenWall.x,screenWall.z,30,25],[0,-45,48,13],[3.4,-392,125,25],[212.2,-599,42,21],[2.2,-555,79,39]]
export function surfaceAt({inside,boat,deck,pos:{x,z}},sites){
  if(boat)return 'water'
  if(inside)return inside.surface==='wood'?'wood':'stone'
  if(deck?.roof)return 'wood'
  if(deck||onLakeSteps(x,z))return 'stone'
  for(const {a,b,r,kind,maxZ} of cells.get(cell(Math.floor(x/20),Math.floor(z/20)))||[]){
    if(z<=maxZ&&segmentDistance(x,z,a,b)<=r)return kind
  }
  if(contains(plaza,x,z))return 'stone'
  if(paving.some(([a,b,w,d])=>Math.abs(x-a)<w/2&&Math.abs(z-b)<d/2)||sites.some(s=>Math.hypot(x-s.x,z-s.z)<7))return 'stone'
  return 'grass'
}

export function prepareFleet(k){k.dynamicFleet=true;return k}

// Parked rides are lighter than the same model with someone in the saddle.
const parkedMass={bike:18,board:4,scooter:96,car:1100,tank:bodies.tank.mass}
const heaviest={car:120,tank:2000}
const labels={bike:'骑自行车',car:'进入汽车',board:'使用滑板',scooter:'驾驶小电驴'}
const sizes={bike:[1.8,.57,1.15],car:[3.36,1.66,1.63],board:[.97,.26,.15],scooter:[1.49,.62,1.35]}
const colors={bike:0xf3aa26,car:0x25b8a0,board:0x13998a,scooter:0x13998a}
function vehicle(mode,id,extra={}){
  const [length,width,height]=sizes[mode]
  return {mode,id,length,width,height,label:labels[mode],color:colors[mode],...extra}
}

// Use the same porch frame as lifeEntrance. Other roadside clusters are game
// placements along the mapped roads, not surveyed stands or measured occupancy.
function porch(id,key,u,d,color,style){
  const site=entrance(id),[x,z]=site.link?.point??site.point,c=Math.cos(site.yaw),s=Math.sin(site.yaw)
  return vehicle('bike',key,{x:x+c*u-s*d,z:z+s*u+c*d,yaw:site.yaw+(style==='compact'?-1:1)*Math.PI/2,
    color,style,width:.48,length:style==='compact'?1.56:1.8,base:id===11?.079:0})
}
export function roadsideFleet(){
  const list=[...lotCars.map(c=>vehicle('car',c.id,c)),
    porch(24,'ruyi-compact',8.12,7.59,0x295388,'compact'),porch(24,'ruyi-basket',7.29,8.62,0xecead9,'basket'),
    porch(11,'chunlin-sport',6.95,2.5,0xc23940,'sport')]
  const groups=[['gate',-11,22,0],['west',184,-54.99,0],['shop',462,-426.5,0],['taoran',361,-424,0],
    ['chunfeng',365,-578,Math.PI/2],['chuncao',376,-517,-Math.PI/2],['arena',427,-28,Math.PI/2],
    ['library',19,-483,Math.PI],['spring',210,-314,Math.PI/2],['autumn',-242,-267,-Math.PI/2]]
  for(const [group,x,z,yaw] of groups){
    const row=[['bike','basket',0xebb52a],['scooter','city',0x25837f],['bike','sport',0xd34932],['scooter','touring',0x344766]]
    for(const [i,[mode,style,color]] of row.entries()){
      const dx=(i-1.5)*1.38
      list.push(vehicle(mode,`${group}-${style}`,{x:x+Math.cos(yaw)*dx,z:z+Math.sin(yaw)*dx,yaw:yaw+.13,style,color,
        label:style==='touring'?'驾驶电动摩托车':style==='basket'?'骑共享单车':labels[mode]}))
    }
  }
  return list
}

const storage='smu:parking:2',legacy='smu:parking:1'
function readPositions(known){
  const positions=new Map()
  try{
    const rows=JSON.parse(localStorage.getItem(storage)??localStorage.getItem(legacy)??'[]')
    if(Array.isArray(rows))for(const row of rows){
      if(!Array.isArray(row))continue
      const [id,x,z,yaw]=row
      if(known.has(id)&&[x,z,yaw].every(Number.isFinite)&&Math.abs(x)<1000&&Math.abs(z)<1500&&walkable(x,z))positions.set(id,{x,z,yaw})
    }
  }catch{} // storage can be disabled for local files
  return positions
}

export function parking(scene,root,world,studentVehicles=[]){
  const cycling=bicycleFeedback(root)
  const parked=new Map(),fleet=new Map(),contacts=fleetContacts(world),visuals=fleetVisuals(scene,root)
  const inventory=new Map(Object.keys(labels).map(mode=>[mode,vehicle(mode,mode,{personal:true})]))
  const tank=vehicle('car','panzer',{label:'驾驶坦克',width:2.46,length:4.22,height:2.04})
  inventory.set(tank.id,tank)
  let tracked
  function tankModel(){return tracked??=campusTank(scene)}
  if(world)for(const v of roadsideFleet())inventory.set(v.id,v)
  for(const {rideId,mode,color} of studentVehicles){
    inventory.set(rideId,vehicle(mode,rideId,{studentRide:true,color,style:'city',
      label:mode==='bike'?'骑上同学的自行车':'骑上同学的电动车'}))
  }
  const saved=readPositions(inventory)
  let active=null,transition=null,heading=0,previousSave=0
  function save(){
    if(active)saved.set(active.id,{x:root.position.x,z:root.position.z,yaw:heading})
    try{localStorage.setItem(storage,JSON.stringify([...saved].map(([id,p])=>[id,p.x,p.z,p.yaw])))}catch{}
  }
  function park(v,x,z,yaw,moved=false){
    if(moved){saved.set(v.id,{x,z,yaw});v.base=0}
    Object.assign(v,{x,z,yaw,y:ground(x,z)+(v.base??0)})
    if(v.personal)parked.set(v.id,v)
    fleet.set(v.id,v);contacts.place(v)
    if(v===tank){tankModel().stop();tracked.place(v,yaw)}
    else visuals.park(v)
  }
  function take(v){
    v.tilt=0
    if(fleet.delete(v.id)){
      parked.delete(v.id);contacts.remove(v);visuals.remove(v)
    }
    if(v!==tank)visuals.mount(v)
  }
  for(const v of inventory.values()){
    const p=saved.get(v.id)
    if(p){v.base=0;park(v,p.x,p.z,p.yaw)}
    else if(!v.personal&&!v.studentRide&&v!==tank)park(v,v.x,v.z,v.yaw)
  }
  if(world)setParkingContacts(contacts.blocked)
  visuals.update(root.position)
  globalThis.addEventListener?.('pagehide',save)
  const models={bike:root.getObjectByName('Bicycle'),scooter:root.getObjectByName('CampusScooter'),
    board:root.getObjectByName('Skateboard'),car:root.getObjectByName('PlayerCar')}
  const hinge=root.getObjectByName('DriverDoor'),up=new T.Vector3(0,1,0)
  const helmet=root.getObjectByName('RidingHelmet'),portrait=root.getObjectByName('Portrait')
  function fitHelmet(mode,phase){
    if(!helmet||!helmet.parent.isBone)return
    const worn=(mode==='board'||mode==='scooter')&&portrait.userData.helmet!==0&&phase>.045
    root.userData.helmet=helmet.visible=worn
    const lift=worn?1-T.MathUtils.smoothstep(phase,.045,.22):0
    helmet.position.y=-.008+.1*lift;helmet.rotation.x=-.21*lift
  }
  let releasing=null
  function cancel(){
    if(transition){
      const node=models[transition.mode]
      if(node){node.position.x=node.position.z=0}
      if(transition.mode==='car'&&hinge)hinge.rotation.y=0
      fitHelmet(transition.to,1)
      if(releasing){
        models.car.visible=false;models.car.position.y=0
        if(fleet.has(releasing.id))visuals.park(releasing)
        releasing=null;visuals.update(root.position)
      }
    }
    transition=root.userData.transit=null
  }
  function drop(pos,yaw=heading){
    cancel();cycling.reset()
    if(!active)return true
    const v=active
    // After an impact the centre may already be inside a wall. Start at the
    // contact point, then try concentric rings and finally the last mount.
    function candidate(x,z,a){
      if(!walkable(x,z)||!contacts.freeAt(x,z,a,v))return false
      const landing=contacts.exit(v,{x,z},a)
      if(!landing)return false
      park(v,x,z,a,true);pos.copy(landing)
      return true
    }
    let found=candidate(pos.x,pos.z,yaw)
    for(let r=.6;r<=10&&!found;r+=.6)for(let i=0;i<16&&!found;i++){
      const a=yaw+i*Math.PI/8
      found=candidate(pos.x+Math.cos(a)*r,pos.z+Math.sin(a)*r,yaw)
    }
    if(!found&&Number.isFinite(v.x))found=candidate(v.x,v.z,v.yaw)
    if(!found)for(const x of [200,218,236,254]){
      if(candidate(x,-54,0)||candidate(x,-84.8,0)){found=true;break}
    }
    // The slot and approach were clear at pickup, even if all new probes fail.
    if(!found){park(v,v.mount.x,v.mount.z,v.mount.yaw,true);pos.copy(v.approach)}
    active=null;visuals.update(pos);save();return true
  }
  // A car sends parked bicycles and scooters flying, a tank pushes cars too.
  // They slide to rest on the road surface and keep their new place.
  const loose=new Map()
  function shove(x,z,yaw,vel,kind,onHit){
    const limit=heaviest[kind],speed=Math.hypot(vel.x,vel.z)
    if(!limit||speed<.3||!active)return
    contacts.overlapping(x,z,yaw,active.width/2,active.length/2,active,(v,nx,nz,depth)=>{
      const mass=v===tank?parkedMass.tank:parkedMass[v.mode],closing=vel.x*nx+vel.z*nz
      if(mass>limit||closing<=0)return
      const a=v.x+nx*(depth+.01),b=v.z+nz*(depth+.01)
      if(!contacts.freeAt(a,b,v.yaw,v,v))return
      const share=bodies[kind].mass/(bodies[kind].mass+mass),old=loose.get(v.id)
      if(!old){
        onHit?.(mass,closing)
        // Clear the vehicle's path as well, towards the nearer side.
        const side=Math.sign((v.x-x)*Math.cos(yaw)+(v.z-z)*Math.sin(yaw))||1
        loose.set(v.id,{v,vx:0,vz:0,spin:(mass>500?.35:1.9)*side*Math.min(1,closing/7),fall:side*(v.tilt?Math.sign(v.tilt)*side:1)})
      }
      const slide=loose.get(v.id),gain=closing*share*1.08-(slide.vx*nx+slide.vz*nz),drift=Math.min(3.2,.32*closing)
      if(gain>0){slide.vx+=nx*gain;slide.vz+=nz*gain}
      if(!old){slide.vx+=Math.cos(yaw)*drift*slide.fall;slide.vz+=Math.sin(yaw)*drift*slide.fall}
      moveParked(v,a,b,v.yaw)
    })
  }
  function moveParked(v,x,z,yaw){
    contacts.remove(v);Object.assign(v,{x,z,yaw,y:ground(x,z)});contacts.place(v)
    v.base=0;saved.set(v.id,{x,z,yaw})
    if(v===tank)tracked?.place(v,yaw);else visuals.park(v)
  }
  function settle(dt){
    if(!loose.size||!(dt>0))return
    for(const [id,s] of loose){
      const {v}=s,speed=Math.hypot(s.vx,s.vz),light=parkedMass[v.mode]<500&&v!==tank
      if(fleet.get(id)!==v){loose.delete(id);continue}
      if(light&&v.mode!=='board')v.tilt=T.MathUtils.clamp((v.tilt??0)+s.fall*dt*4.4,-1.36,1.36)
      const done=speed<.12&&(!light||v.mode==='board'||Math.abs(v.tilt)>=1.36)
      const k=Math.max(0,1-(light?5.2:7.6)*dt/Math.max(speed,1e-6))
      s.vx*=k;s.vz*=k;s.spin*=Math.exp(-2.4*dt)
      const x=v.x+s.vx*dt,z=v.z+s.vz*dt,yaw=v.yaw+s.spin*dt
      if(contacts.freeAt(x,z,yaw,v,v))moveParked(v,x,z,yaw)
      else{s.vx*=-.2;s.vz*=-.2;s.spin=0;if(speed<.6)s.vx=s.vz=0;visuals.park(v)}
      if(done){loose.delete(id);save()}
    }
  }
  function repaint(mode,color){
    const v=inventory.get(mode);if(!v)return
    if(mode==='car'){
      v.wrap=v.wrap?{...v.wrap,color:null}:null
      v.wrapPacket=packWrap(v.wrap)
    }
    v.color=color??colors[mode]
    if(active===v)visuals.mount(v)
    else if(fleet.has(v.id)){visuals.park(v);visuals.update(root.position)}
  }
  function setStyle(input,quality=2,lit=true){
    const v=inventory.get('car'),s=normalizeStyle(input)
    if(!lit)s.glow=null
    v.wrapPacket=packWrap(s);v.wrap=v.wrapPacket?s:null;v.quality=quality
    // Keep ve[0] meaningful to older clients even for an arbitrary custom colour.
    v.color=wrapCatalog.preset[s.color?0:s.preset].color
    const spec=carModel(s.body)
    if(v.model!==spec.model)restyle(spec)
    else if(active===v)visuals.mount(v)
    else if(fleet.has(v.id)&&releasing!==v){visuals.park(v);visuals.update(root.position)}
  }
  function wrapLighting(night,quality=2){
    const v=inventory.get('car')
    if(v.wrap&&quality!==v.quality)setStyle(v.wrap,quality)
    visuals.lighting(night)
  }
  // A new body for the player's own car: size and looks travel with the record.
  function restyle({model,size:[length,width,height],radius}){
    const v=inventory.get('car'),here=fleet.has(v.id)
    if(here)contacts.remove(v)
    Object.assign(v,{model,length,width,height,radius})
    if(here){contacts.place(v);if(releasing!==v){visuals.park(v);visuals.update(root.position)}}
    else if(active===v)visuals.mount(v)
  }
  const reach=new Capsule(new T.Vector3(),new T.Vector3(),.28)
  let nextHandoff=0
  function handoffSide(person,pos,t){
    if(active||t<nextHandoff||busy(t)||!person.canTake(t))return 0
    const v=inventory.get(person.rideId),{position:p,rotation}=person.root
    if(!v?.studentRide||v.mode!==person.mode||saved.has(v.id)||Math.abs(pos.y-p.y)>.65||
      Math.hypot(pos.x-p.x,pos.z-p.z)>2.65||!contacts.freeAt(p.x,p.z,-rotation.y,v))return 0
    // Both the player's approach and the previous rider's landing must be clear.
    reach.start.copy(pos).y+=.81;reach.end.copy(p).y+=.81
    if(world?.capsuleIntersect(reach))return 0
    const c=Math.cos(rotation.y),s=Math.sin(rotation.y)
    const away=(pos.x-p.x)*c-(pos.z-p.z)*s>0?-1:1
    for(const side of [away,-away]){
      const x=p.x+side*1.1*c,z=p.z-side*1.1*s,y=ground(x,z)
      if(!canStep(p.x,p.z,x,z)||Math.abs(y-p.y)>.23||Math.hypot(x-pos.x,z-pos.z)<.7)continue
      reach.start.copy(p).y+=.72;reach.end.set(x,y+.72,z)
      if(world?.capsuleIntersect(reach))continue
      reach.start.set(x,y+.33,z);reach.end.set(x,y+1.43,z)
      if(!world?.capsuleIntersect(reach))return side
    }
    return 0
  }
  function change(from,to,pos,yaw,t,id,summon=false,rider=null){
    if(from===to)return !id||active?.id===id
    if((active?.mode??'walk')!==from)return false
    if(summon&&(from!=='walk'||to!=='car'||id))return false
    const next=to==='walk'?null:summon?tank:rider?inventory.get(id):id?fleet.get(id):inventory.get(to)
    if(to!=='walk'&&next?.mode!==to)return false
    if(rider){
      if(from!=='walk'||id!==rider.rideId||!next?.studentRide)return false
      const side=handoffSide(rider,pos,t)
      if(!side)return false
      const {x,z}=rider.root.position,angle=-rider.root.rotation.y
      if(!rider.yieldRide(t,side))return false
      Object.assign(next,{x,z,yaw:angle});nextHandoff=t+6
    }else if(id&&(!next||from!=='walk'||Math.hypot(pos.x-next.x,pos.z-next.z)>next.length/2+1.85||Math.abs(pos.y-next.y)>1.4))return false
    if(!id&&next&&!active&&!contacts.freeAt(pos.x,pos.z,yaw,next,next))return false
    const step=active&&contacts.exit(active,pos,yaw,next)
    if(active&&(!step||!contacts.freeAt(pos.x,pos.z,yaw,active)))return to==='walk'&&drop(pos,yaw)
    cancel();cycling.reset()
    const before=pos.clone(),previous=active
    if(active)park(active,pos.x,pos.z,yaw,true)
    if(step)pos.copy(step)
    if(next){
      if(id){pos.set(next.x,ground(next.x,next.z),next.z);yaw=next.yaw}
      next.mount={x:pos.x,z:pos.z,yaw};next.approach=before.clone()
      take(next);next.yaw=yaw
    }
    active=next;heading=yaw
    const offset=before.sub(pos).applyAxisAngle(up,yaw)
    if(next===tank)tankModel().place(pos,yaw)
    if(next!==tank&&previous!==tank)transition=root.userData.transit=boarding(root,from,to,offset,yaw,t,next||previous,!id&&!!next,rider?.55:undefined)
    // Keep collision and persistence authoritative while the detailed door is
    // still moving. Return it to the parked batch only when the latch closes.
    if(from==='car'&&!next&&models.car?.visible){releasing=previous;visuals.remove(previous)}
    visuals.update(pos);save();return true
  }
  function busy(t){return !!transition&&t<transition.start+transition.duration}
  function animate(t,yaw,input){
    heading=yaw??-root.rotation.y
    if(active&&t-previousSave>2){previousSave=t;save()}
    visuals.update(root.position)
    if(active===tank){
      tracked.place(root.position,heading,input?.distance,input?.aim,input?.lights,input?.elevation)
      tracked.animate(t)
    }
    if(active?.mode==='bike')cycling.update(t,input)
    if(!transition)return
    if(!transition.advance(t))return cancel()
    const {mode,anchor,door,entering}=transition,node=models[mode]
    fitHelmet(mode,transition.phase)
    if(node&&(entering||releasing)){
      node.position.x=anchor.x;node.position.z=anchor.z
      if(releasing){node.visible=true;node.position.y=anchor.y}
      if(mode==='car'&&hinge)hinge.rotation.y=-1.11*door
    }
  }
  function dispose(){
    cancel();cycling.reset()
    globalThis.removeEventListener?.('pagehide',save)
    contacts.dispose();visuals.dispose();tracked?.dispose()
    if(world)setParkingContacts(null)
  }
  return {parked,fleet,shove,settle,get active(){return active},get tank(){return active===tank?tracked:null},change,repaint,restyle,animate,busy,nearest:contacts.nearest,save,dispose,drop,
    setStyle,wrapLighting,previewCar:visuals.previewCar,
    fitsBody(id,pos,yaw){
      const [length,width,height]=carModel(id).size
      return contacts.freeAt(pos.x,pos.z,yaw,{length,width,height},active)
    },
    get parkedTank(){return fleet.has(tank.id)?tracked:null},maskCars:visuals.mask,
    owns:id=>saved.has(id),handoffSide,
    fits:(x,z,yaw)=>contacts.freeAt(x,z,yaw,active??inventory.get('car')),
    // Older callers disperse after change. Atomic swaps already picked a clear spot.
    disperse:()=>!!active,cancel}
}
