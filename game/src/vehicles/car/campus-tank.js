import {joint,part} from '../../actors/avatar/avatar-mesh.js'
import * as T from 'three'

const armor=0x557964,edge=0x30564c,light=0x88a576,tread=0x222c32,gold=0xf6b534,white=0xfff4d6
const sides=[-1,1]

function partySalute(scene,muzzle,barrel){
  const group=joint(scene,'TankSalute'),piece=new T.Object3D(),color=new T.Color()
  const palette=[0xffc329,0xf44866,0x15c7b7,0x468bff,0xff7e39,0xfff3a1]
  const star=new T.Shape()
  for(let i=0;i<10;i++){
    const a=i*Math.PI/5,r=i%2?.42:1
    star[i?'lineTo':'moveTo'](r*Math.sin(a),r*Math.cos(a))
  }
  star.closePath()
  const paper=new T.MeshBasicMaterial({side:T.DoubleSide})
  const batches=[new T.InstancedMesh(new T.PlaneGeometry(.085,.185),paper,124),
    new T.InstancedMesh(new T.ShapeGeometry(star),paper,28)]
  for(const batch of batches){
    batch.frustumCulled=false
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
    for(let i=0;i<batch.count;i++)batch.setColorAt(i,color.set(palette[i%palette.length]))
    group.add(batch)
  }
  const lifetime=2.45
  let fired=-Infinity
  group.visible=false
  function ready(t){return t-fired>=lifetime}
  function stop(){group.visible=false;barrel.position.z=0;fired=-Infinity}
  function animate(t){
    if(!group.visible)return
    if(ready(t))return stop()
    const age=t-fired,spread=1-Math.exp(-3*age)
    barrel.position.z=.19*Math.max(0,1-age/.24)
    // The spray expands quickly, then slows as the paper flutters down.
    for(const batch of batches){
      for(let i=0;i<batch.count;i++){
        const a=i*2.4,r=spread*Math.sqrt((i*37%101)/101),spin=age*(3+i%9)
        const x=r*4.3*Math.cos(a)+.19*age*Math.sin(a+spin)
        const y=spread*(1.75+1.65*r*Math.sin(a))-1.02*age*age
        piece.position.set(x,y,-spread*(1.4+i%14*.32))
        piece.rotation.set(spin,a+spin*.65,spin*.44)
        const size=batch===batches[1]?.16:.94
        piece.scale.setScalar(size*Math.min(1,(lifetime-age)*2))
        piece.updateMatrix();batch.setMatrixAt(i,piece.matrix)
      }
      batch.instanceMatrix.needsUpdate=true
    }
  }
  function salute(t){
    if(!ready(t))return false
    muzzle.getWorldPosition(group.position);muzzle.getWorldQuaternion(group.quaternion)
    fired=t;group.visible=true;animate(t)
    return true
  }
  function dispose(){
    group.removeFromParent();paper.dispose()
    for(const batch of batches){batch.geometry.dispose();batch.dispose()}
  }
  return {salute,animate,stop,ready,dispose}
}

// One tracked vehicle, shared by the driving and parked states.
export function campusTank(scene){
  const root=joint(scene,'CampusTank'),turret=joint(root,'Turret',0,1.22,.06)
  part(root,'tank:body',({block,line,loft})=>{
    loft(edge,[[.23,.76,1.68],[.69,.99,2.01],[.91,.98,2.04]],16,.3)
    loft(armor,[[.83,1.1,2.08],[.98,1.1,2.08],[1.21,.91,1.67,.1]],16,.24)
    for(const s of sides){
      block(tread,s*.92,.44,0,.49,.85,4.04,.34)
      block(light,s*.95,.94,0,.56,.14,4.16,.045)
      for(let i=-3;i<=3;i++)block(armor,s*1.173,.79,i*.55,.09,.28,.52,.024)
      for(const a of sides){
        block(tread,s*.8,.78,a*2.025,.37,.22,.13,.04)
        block(a<0?white:0xe54b30,s*.8,.79,a*2.098,.28,.12,.04,.025)
        for(let i=0;i<17;i++)block(0x454e4e,s*.92,.54+.2*a,i*.218-1.744,.53,.035,.085)
      }
      line(tread,[s*.79,1.13,1.43],[s*.79,1.58,1.43],.093)
      block(gold,s*.95,1.025,-1.43,.53,.044,.14)
    }
    for(let i=0;i<8;i++)block(tread,0,1.217,1.03+i*.084,1.24,.03,.045)
    block(edge,0,.71,2.016,.92,.32,.2,.035)
    block(white,0,.73,2.122,.53,.17,.02)
    for(let i=-1;i<=1;i++)block(edge,i*.145,.73,2.136,.072,.115,.01)
  })
  const wheels=[]
  for(const s of sides)for(let i=-2;i<=2;i++){
    const wheel=joint(root,'TrackWheel',s*1.178,.389,i*.724)
    part(wheel,'tank:wheel',({line,block})=>{
      line(0x3c474a,[-.032,0,0],[.032,0,0],.346,.346,16)
      line(armor,[-.038,0,0],[.038,0,0],.283,.283,16)
      line(edge,[-.05,0,0],[.05,0,0],.125,.125,12)
      for(let n=0;n<6;n++)block(light,0,.206*Math.cos(n*Math.PI/3),.206*Math.sin(n*Math.PI/3),.09,.042,.042)
    })
    wheels.push(wheel)
  }
  part(turret,'tank:cupola',({block,loft,line})=>{
    line(tread,[0,0,0],[0,.14,0],.77,.77,24)
    loft(armor,[[.09,.84,.99],[.24,.91,1.03],[.65,.73,.78,.11],[.68,.62,.7,.11]],16,.42)
    block(edge,0,.38,-.94,.62,.49,.44,.09)
    line(edge,[-.26,.66,.21],[-.26,.78,.21],.32,.32,18)
    line(light,[-.26,.78,.21],[-.26,.81,.21],.282,.282,18)
    block(edge,.37,.76,-.18,.35,.22,.32,.045)
    block(0x75d4ce,.37,.78,-.344,.26,.095,.03)
    line(tread,[.52,.61,.68],[.56,1.42,.74],.014)
    block(gold,.56,1.36,.75,.02,.16,.27)
    for(const s of sides){
      block(edge,s*.828,.394,.21,.15,.35,.63,.025)
      for(const h of [.094,.264])block(white,s*.91,.394,.21,.035,h,.358-h)
      block(gold,s*.6,.34,.967,.164,.29,.11)
    }
  })
  const cannon=joint(turret,'TankCannon',0,.4,-.94)
  const barrel=part(cannon,'tank:barrel',({line})=>{
    line(edge,[0,0,0],[0,0,-.65],.148,.175,16)
    line(light,[0,0,-.65],[0,0,-1.72],.089,.116,16)
    line(gold,[0,0,-1.54],[0,0,-1.63],.102,.102,16)
    line(tread,[0,0,-1.64],[0,0,-1.96],.123,.12,16)
  })
  const muzzle=joint(barrel,'Muzzle',0,0,-1.96)
  const lamps=part(root,'tank:lamps',({block})=>{
    for(const s of sides)block(0xfff3b7,s*.8,.79,-2.13,.27,.12,.045,.016)
  })
  const placed={y:0,yaw:0,distance:0}
  function place(p,yaw,distance=0,aim=0,lights=false,elevation=0){
    root.position.set(p.x,p.y,p.z);root.rotation.y=-yaw
    placed.y=p.y;placed.yaw=yaw;placed.distance=distance
    for(const wheel of wheels)wheel.rotation.x=-distance/.35
    turret.rotation.y=-aim
    cannon.rotation.x=elevation
    lamps.visible=lights
  }
  const effect=partySalute(scene,muzzle,barrel)
  // Twenty-six tonnes on torsion bars: the bow lifts on the throttle, dives on
  // the brakes, rocks after a shot and chatters over the paving.
  const sway={last:null,distance:0,yaw:0,speed:0,pitch:0,rate:0,roll:0}
  root.rotation.order='YXZ'
  function animate(t){
    effect.animate(t)
    const dt=sway.last===null?0:t-sway.last,travel=placed.distance-sway.distance
    const turned=Math.atan2(Math.sin(placed.yaw-sway.yaw),Math.cos(placed.yaw-sway.yaw))
    Object.assign(sway,{last:t,distance:placed.distance,yaw:placed.yaw})
    if(!(dt>0)||dt>.25||Math.abs(travel)>3){if(dt)rest();return}
    for(let left=dt;left>1e-6;){
      const h=Math.min(left,1/120);left-=h
      const speed=T.MathUtils.damp(sway.speed,travel/dt,9,h),pull=T.MathUtils.clamp((speed-sway.speed)/h,-11,11)
      sway.speed=speed
      sway.rate+=((.0062*pull-sway.pitch)*88-sway.rate*8.6)*h
      sway.pitch+=sway.rate*h
      sway.roll=T.MathUtils.damp(sway.roll,T.MathUtils.clamp(turned/dt*speed*.0046,-.04,.04),6,h)
    }
    const shiver=Math.min(1,Math.abs(sway.speed)/5)
    root.rotation.x=sway.pitch+.0022*shiver*Math.sin(placed.distance*28.8)
    root.rotation.z=sway.roll+.0016*shiver*Math.sin(placed.distance*21.3+1)
    root.position.y=placed.y+.007*shiver*Math.sin(placed.distance*14.4)
  }
  function rest(){
    sway.speed=sway.pitch=sway.rate=sway.roll=0;root.rotation.x=root.rotation.z=0
  }
  function salute(t){
    const fired=effect.salute(t)
    if(fired)sway.rate+=.34*Math.cos(turret.rotation.y)
    return fired
  }
  return {root,place,muzzle,animate,stop(){effect.stop();sway.last=null;rest()},ready:effect.ready,salute,
    dispose(){root.removeFromParent();effect.dispose()}}
}
