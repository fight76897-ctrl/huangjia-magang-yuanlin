import * as T from 'three'
import {joint,part} from '../../actors/avatar/avatar-mesh.js'
import {upper,fore} from '../../actors/avatar/avatar-student.js'
import {solveLeg,soleOffset,shoeCenter,pedalX} from '../bicycle/cycling.js'
import {speeds} from '../../physics/movement/motion.js'

const {clamp,smoothstep,lerp}=T.MathUtils
const sides=[-1,1],tau=Math.PI*2
const rubber=0x212736,ink=0x213648,chrome=0xc2d4d6,cream=0xfff4d7
const jade=0x13998a,mint=0x68dfc5,coral=0xec543b,gold=0xffb539
const deckY=.112,roller=.036,tire=.213,stepY=.224,seatY=.774

function skateboard(root,lamps){
  const board=joint(root,'Skateboard'),deck=joint(board,'CruiserDeck',0,deckY)
  const trucks=[],wheels=[]
  part(deck,'cruiser:maple',({surface,line,block})=>{
    // Each section runs around the grip, exposed maple plies and painted base.
    const rim=[[-1,0],[1,0],[1,-.004],[1,-.014],[1,-.019],[-1,-.019],[-1,-.014],[-1,-.004]]
    const sections=[[-.482,.001],[-.476,.049],[-.451,.09],[-.414,.118],[-.355,.127],[-.31,.129],
      [-.23,.129],[.23,.129],[.31,.129],[.355,.127],[.414,.118],[.451,.09],[.476,.049],[.482,.001]]
    const lift=z=>Math.max(0,Math.abs(z)-.31)**2*1.72
    for(let k=0;k<rim.length;k++){
      const [a,h]=rim[k],[b,d]=rim[(k+1)%rim.length]
      surface([ink,ink,0xf5bd75,coral,jade,coral,0xf5bd75,ink][k],1,sections.length-1,(u,v,i,j)=>{
        const [z,w]=sections[j]
        return [lerp(a,b,u)*w,lift(z)+lerp(h,d,u),z]
      })
    }
    for(const s of sides){
      for(const [z,w,c] of [[.283,.009,cream],[.303,.023,jade],[.326,.011,gold],[.405,.049,coral]]){
        surface(c,1,1,(u,v)=>{
          const p=z+w*(v-.5)
          return [(u-.5)*(z>.4?.215:.251),.001+lift(p)+.0009,s*p]
        },false,s<0)
      }
      for(const x of sides)for(const z of [.224,.266])line(chrome,[x*.038,0,z*s],[x*.038,.002,z*s],.005)
      block(ink,0,-.027,s*.253,.092,.018,.084,.008)
    }
    block(mint,0,.001,0,.06,.002,.06,0,[0,.785,0])
    block(ink,0,.002,0,.04,.002,.04,0,[0,.785,0])
  })
  for(const s of sides){
    const truck=joint(board,s<0?'FrontTruck':'RearTruck',0,roller,s*.253)
    trucks.push(truck)
    part(truck,'cruiser:truck',({line})=>{
      line(chrome,[-.124,0,0],[.124,0,0],.011)
      line(chrome,[0,0,0],[0,.042,0],.021,.033)
      line(coral,[0,.017,0],[0,.032,0],.03)
    })
    for(const x of sides){
      const wheel=joint(truck,'CruiserWheel',x*.098)
      wheels.push(wheel)
      part(wheel,'cruiser:urethane',({line})=>{
        line(gold,[-.023,0,0],[.023,0,0],roller,roller,20)
        line(cream,[-.024,0,0],[.024,0,0],.025,.025,16)
        line(ink,[-.025,0,0],[.025,0,0],.014)
        line(coral,[-.025,.019,0],[.025,.019,0],.004)
      })
    }
  }
  part(deck,'cruiser:lights',({block})=>{
    for(const s of sides)block(s<0?cream:coral,0,.008,s*.439,.126,.012,.017,.005,[-s*.43,0,0])
  },lamps)
  return {board,deck,trucks,wheels}
}

function motorWheel({line,add}){
  for(const [r,w,c,x] of [[tire-.049,.049,rubber,0],[.129,.015,chrome,0],[.163,.005,cream,.046],[.163,.005,cream,-.046]]){
    add(c,new T.TorusGeometry(r,w,10,40),new T.Vector3(x,0,0),[0,Math.PI/2,0])
  }
  line(ink,[-.054,0,0],[.054,0,0],.075,.075,24)
  line(chrome,[-.057,0,0],[.057,0,0],.052,.052,24)
  for(let i=0;i<6;i++){
    const a=i*tau/6
    line(i?chrome:gold,[0,.06*Math.cos(a),.06*Math.sin(a)],[0,.131*Math.cos(a+.34),.131*Math.sin(a+.34)],.013,.019)
  }
}

function chassis({loft,block,line,strand}){
  // The battery box rises behind the heel wells into the rear fairing.
  loft(ink,[[.106,.132,.333,-.061],[.13,.169,.374,-.061],[.195,.176,.379,-.061]],16,.38)
  loft(jade,[[.15,.171,.37,-.06],[.167,.192,.388,-.06],[.21,.192,.398,-.06],[.22,.181,.384,-.06]],20,.36)
  block(rubber,0,stepY-.01,-.179,.352,.02,.436,.01)
  loft(jade,[[.179,.092,.111,.133],[.319,.118,.128,.156],[.443,.142,.167,.193],
    [.478,.162,.296,.322],[.526,.197,.345,.352],[.617,.201,.368,.358],
    [.681,.193,.351,.357],[.702,.175,.318,.35]],24,.76)
  loft(ink,[[.696,.168,.302,.35],[.716,.18,.325,.35],[.728,.183,.329,.35,0,cream],
    [.734,.182,.33,.35],[.759,.172,.316,.35],[seatY,.146,.295,.35]],24,.68)
  loft(jade,[[.178,.153,.063,-.384],[.229,.175,.101,-.409],[.443,.182,.071,-.478],
    [.636,.207,.087,-.49],[.829,.193,.081,-.454],[.915,.139,.064,-.432],[.931,.079,.045,-.428]],24,.64)
  loft(cream,[[.49,.047,.014,-.551],[.58,.076,.024,-.561],[.636,.085,.026,-.568],
    [.733,.085,.025,-.547],[.835,.068,.02,-.53],[.882,.037,.012,-.506]],16)
  block(jade,0,.736,-.574,.052,.052,.008,0,[.19,0,.785])
  for(const s of sides){
    for(let i=0;i<4;i++)block(0x425060,s*(.07+i*.027),stepY,-.178,.009,.005,.32)
    line(ink,[s*.077,tire,.535],[s*.101,.245,.187],.032,.045)
    line(chrome,[s*.087,tire,.535],[s*.115,.524,.419],.018)
    line(rubber,[s*.097,.323,.494],[s*.115,.513,.424],.033)
    line(ink,[s*.15,.348,.36],[s*.25,.348,.36],.017)
    block(rubber,s*.255,.348,.36,.1,.028,.072,.012)
    strand(cream,[[s*.169,.572,.141,.011],[s*.204,.57,.308,.012],[s*.2,.583,.473,.016],
      [s*.174,.619,.594,.018],[s*.136,.643,.663,.006]],8,[0,1,0])
    block(gold,s*.202,.618,.34,.009,.025,.084,.004,[.22,0,0])
    strand(chrome,[[s*.154,.687,.552,.012],[s*.169,.769,.61,.012],
      [s*.146,.794,.735,.012],[0,.794,.763,.012]],8,[0,1,0])
    block(gold,s*.133,.601,.691,.064,.037,.044,.014,[0,s*.43,0])
  }
  block(ink,0,.622,.717,.205,.088,.052,.023)
  block(rubber,0,.417,.73,.153,.266,.025,.011,[-.34,0,0])
  block(cream,0,.453,.74,.179,.092,.012,.005,[-.34,0,0])
  for(let i=0;i<5;i++)block(jade,(i-2)*.027,.453,.749,.015,.041,.004,0,[-.34,0,0])
}

function handlebar({block,line,egg,surface}){
  // Coordinates relative to the front axle's vertical steering axis.
  surface(jade,14,16,(u,v)=>{
    const a=lerp(-1.46,1.1,v),b=(u-.5)*3.42,r=.207+.048*Math.cos(b)
    return [.075*Math.sin(b),tire+r*Math.cos(a),r*Math.sin(a)]
  })
  line(ink,[0,.768,.042],[0,1.108,.114],.031,.045)
  block(jade,0,1.09,.099,.302,.123,.143,.055)
  block(ink,0,1.144,.133,.143,.032,.079,.011,[-.37,0,0])
  block(mint,0,1.16,.14,.098,.006,.046,0,[-.37,0,0])
  line(jade,[0,1.09,.115],[0,1.09,-.021],.108,.094,32)
  line(chrome,[0,1.09,-.02],[0,1.09,-.043],.096,.103,32)
  for(const s of sides){
    line(chrome,[s*.071,tire,0],[s*.071,.517,.042],.019)
    line(ink,[s*.071,tire,0],[s*.071,.347,.019],.031)
    line(chrome,[0,tire,0],[s*.103,tire,0],.018)
    line(chrome,[s*.11,1.099,.115],[s*.22,1.12,.191],.017)
    line(rubber,[s*.205,1.12,.191],[s*.348,1.12,.191],.017)
    line(chrome,[s*.345,1.12,.191],[s*.358,1.12,.191],.023)
    line(chrome,[s*.204,1.12,.191],[s*.23,1.103,.13],.009)
    line(chrome,[s*.23,1.103,.13],[s*.326,1.1,.132],.008)
    line(ink,[s*.181,1.115,.165],[s*.244,1.282,.117],.009)
    egg(ink,s*.268,1.291,.117,.075,.049,.021,[0,-s*.23,s*.22])
    egg(0xb6dee3,s*.266,1.292,.123,.069,.043,.019,[0,-s*.23,s*.22])
    egg(gold,s*.135,1.089,.027,.032,.022,.023)
  }
}

function electricScooter(root,lamps,tail){
  const scooter=joint(root,'CampusScooter'),steer=joint(scooter,'ScooterSteering',0,0,-.502)
  const front=joint(steer,'ScooterFrontWheel',0,tire),rear=joint(scooter,'ScooterRearWheel',0,tire,.535)
  const grips=sides.map(s=>joint(steer,s<0?'ScooterLeftGrip':'ScooterRightGrip',s*.277,1.12,.191))
  part(grips[1],'moped:throttle',({line,block})=>{
    line(0x293438,[-.057,0,0],[.058,0,0],.018,.018,20)
    block(cream,-.047,.018,0,.012,.004,.008,.002)
    for(let i=0;i<5;i++)line(ink,[-.025+i*.016,0,0],[-.02+i*.016,0,0],.019,.019,20)
  }).name='TwistThrottle'
  part(front,'moped:wheel',motorWheel);part(rear,'moped:wheel',motorWheel)
  part(scooter,'moped:body',chassis);part(steer,'moped:bar',handlebar)
  part(steer,'moped:beam',({line})=>{
    line(cream,[0,1.09,-.042],[0,1.09,-.051],.082,.084,32)
  },lamps)
  part(scooter,'moped:stop',({block})=>block(0xff3025,0,.623,.744,.179,.057,.03,.013),tail)
  // Fade to black at the edges of an additive pool without a scene-wide light.
  const glow=new T.MeshBasicMaterial({vertexColors:true,blending:T.AdditiveBlending,transparent:true,depthWrite:false})
  const pool=part(root,'moped:pool',({surface})=>{
    surface(cream,32,5,(u,v)=>{
      const a=tau*u,r=.001+.999*v,z=-2.22+2.02*r*Math.sin(a)
      return [(.64-.19*z)*r*Math.cos(a),0,z,new T.Color(cream).multiplyScalar((1-v)**2)]
    },true,true)
  },glow)
  pool.name='ScooterLightPool';pool.position.set(0,.029,steer.position.z)
  pool.receiveShadow=pool.castShadow=false
  return {scooter,front,rear,grips,steer,pool}
}

// The same shell for everybody, fitted over the hair.
export function ridingHelmet(parent,fitted=true){
  const cap=part(parent,'ride:helmet',helmet)
  if(fitted){cap.scale.set(1.06,1.04,1.075);cap.position.set(0,-.008,.013)}
  return cap
}
function helmet({surface,egg,line,strand,block}){
  // Lower the shell behind the ears, keeping the brow and fringe visible.
  const shell=[[.84,0,ink],[1,0,ink],[1.012,.009,ink],[1.014,.012,cream],
    [1.015,.018,cream],[1.014,.021,jade],[1,.042,jade],[.946,.069,jade],
    [.814,.095,jade],[.622,.115,jade],[.369,.128,jade],[.001,.134,jade]]
  surface(jade,48,shell.length-1,(u,v,i,j)=>{
    const a=u*tau,[r,h,c]=shell[j],front=(1+Math.cos(a))/2
    const edge=(.091*front**1.4-.058)*r*r
    return [.124*r*Math.sin(a),.096+h+edge,-.002-.145*r*Math.cos(a),c]
  },true)
  egg(ink,0,.126,-.114,.109,.009,.071,[.086,0,0])
  egg(jade,0,.13,-.113,.108,.009,.071,[.086,0,0])
  for(const s of sides){
    for(const z of [-.03,.03])egg(ink,s*.046,.218-z*.08,z,.01,.004,.021,[z*5+.09,0,-s*.35])
    strand(ink,[[s*.114,.094,-.057,.004,.008],[s*.098,.035,-.042,.004,.008],
      [s*.087,-.008,-.036,.004,.007],[s*.066,-.043,-.044,.004,.007],
      [s*.042,-.064,-.047,.004,.007],[0,-.073,-.047,.004,.007]],8)
    line(ink,[s*.116,.072,.048],[s*.087,-.007,-.036],.005)
    block(ink,s*.084,-.009,-.036,.012,.019,.02,.004,[0,0,-s*.35])
    line(chrome,[s*.117,.11,-.034],[s*.124,.11,-.034],.009)
    line(gold,[s*.123,.11,-.034],[s*.125,.11,-.034],.006)
  }
  block(coral,.049,-.058,-.047,.023,.014,.018,.004,[0,0,.61])
  block(ink,0,.096,.141,.084,.035,.018,.009,[-.23,0,0])
  block(coral,0,.097,.15,.063,.019,.008,.004,[-.23,0,0])
  block(cream,0,.165,-.144,.027,.027,.005,0,[-.18,0,.785])
  block(gold,0,.165,-.147,.015,.015,.004,0,[-.18,0,.785])
}

const euler=new T.Euler(),point=new T.Vector3(),axis=new T.Vector3(),pole=new T.Vector3()
const inverse=new T.Quaternion(),basis=new T.Matrix4(),angles={}
const acos=x=>Math.acos(clamp(x,-1,1))

// Resolve lateral offset in the knee's bending plane, then align the sole
// independently so the sneaker stays flat even in the sideways stance.
function plant({leg,knee,foot},x,y,z,yaw,bend,roll=0,pitch=0){
  const contact=foot.userData.contact??={point:new T.Vector3(),rotation:new T.Quaternion()}
  contact.point.set(x,y,z);contact.rotation.setFromEuler(euler.set(pitch,yaw,roll,'ZYX'))
  point.set(0,soleOffset,shoeCenter).applyEuler(euler.set(pitch,yaw,roll,'ZYX'))
  foot.quaternion.setFromEuler(euler)
  point.x+=x;point.y+=y;point.z+=z
  point.sub(leg.position).applyEuler(euler.set(0,-bend,0))
  solveLeg(Math.hypot(point.x,point.y),-point.z,0,angles)
  leg.quaternion.setFromEuler(euler.set(angles.hip,bend,Math.atan2(point.x,-point.y),'YZX'))
  knee.rotation.x=angles.knee
  foot.quaternion.premultiply(inverse.copy(leg.quaternion).multiply(knee.quaternion).invert())
}

function hold(body,{arm,elbow,hand,s},steer,grip){
  inverse.copy(body.quaternion).invert()
  const contact=hand.userData.grip??={point:new T.Vector3(),rotation:new T.Quaternion()}
  contact.point.copy(grip.position).applyQuaternion(steer.quaternion).add(steer.position)
  contact.rotation.copy(steer.quaternion).multiply(grip.quaternion)
  point.copy(grip.position).applyQuaternion(steer.quaternion).add(steer.position)
    .sub(body.position).applyQuaternion(inverse).sub(arm.position).negate()
  const d=point.length()
  point.normalize();pole.set(.46*s,0,1)
  axis.crossVectors(point,pole).normalize();pole.crossVectors(axis,point)
  arm.quaternion.setFromRotationMatrix(basis.makeBasis(axis,point,pole))
  arm.rotateX(-acos((d*d+upper*upper-fore*fore)/(2*upper*d)))
  elbow.rotation.x=acos((d*d-upper*upper-fore*fore)/(2*upper*fore))
  hand.quaternion.copy(body.quaternion).multiply(arm.quaternion).multiply(elbow.quaternion).invert()
    .multiply(steer.quaternion)
  hand.rotateX(1.15)
}

export function boardScooter(hero){
  const {root}=hero,at=name=>root.getObjectByName(name)
  const frame=at('RiderFrame'),body=at('Torso'),head=at('Head')
  const limbs=sides.map(s=>{
    const node=name=>at((s<0?'Left':'Right')+name)
    const arm=node('Shoulder'),elbow=node('Elbow'),hand=node('Hand')
    return {s,arm,elbow,hand,leg:node('Hip'),knee:node('Knee'),foot:node('Foot'),
      sleeve:elbow.children.find(o=>o.isMesh),palm:hand.children.find(o=>o.isMesh)}
  })
  // The avatar keeps grip() private. Sample the seated sleeves once at
  // construction, before play, and return the standing hero to its rest pose.
  hero.animate(0,0,0,false,0,false,false,true)
  for(const l of limbs)l.closed=l.sleeve.geometry
  hero.animate(0,0,0,false,0)
  const lamps=new T.MeshLambertMaterial({vertexColors:true,emissive:cream})
  const tail=new T.MeshLambertMaterial({vertexColors:true,emissive:0xff2011})
  const {board,deck,trucks,wheels}=skateboard(root,lamps)
  const {scooter,front,rear,grips,steer,pool}=electricScooter(root,lamps,tail)
  const reverse=part(scooter,'moped:reverse',({block})=>block(cream,0,.551,.736,.134,.024,.022,.005),new T.MeshBasicMaterial({color:0xf1f6fa}))
  reverse.visible=false;reverse.name='ScooterReverse'
  const dial=joint(steer,'ScooterGauge',0,1.167,.148)
  part(dial,'moped:gauge',({block})=>block(cream,0,0,0,.095,.007,.012),lamps)
  const signal=part(steer,'moped:signal',({egg})=>egg(gold,0,1.089,.019,.033,.023,.024),new T.MeshBasicMaterial({color:0xffae1c}))
  signal.name='ScooterIndicator';signal.visible=false
  const gear=joint(root,'RidingKit')
  const skull=hero.avatar?.model.getObjectByName('Skull'),portrait=at('Portrait')
  const cap=ridingHelmet(skull||gear,!!skull)
  cap.name='RidingHelmet'
  if(!skull)for(const l of limbs){
    l.seam=part(gear,'ride:shoulder',({egg})=>egg(0xfffbef,0,0,0,.097,.061,.078))
    l.anchor=new T.Vector3(l.s*.15,.451,0)
    l.out=new T.Vector3(l.s,0,0)
  }
  const joints=[frame,body,head,...limbs.flatMap(l=>[l.arm,l.elbow,l.hand,l.leg,l.knee,l.foot])]
  const saved=joints.map(node=>({node,p:new T.Vector3(),q:new T.Quaternion()}))
  const applied=new T.Quaternion()
  const feedback=root.userData.rideFeedback={throttle:0,brake:0,drive:0,coasting:false}
  let active=false,override=null,previous=-1,dive=0,priorSpeed=0

  function restore(){
    if(!active)return
    if(body.quaternion.equals(applied)){
      for(const {node,p,q} of saved){node.position.copy(p);node.quaternion.copy(q)}
      for(const l of limbs){l.sleeve.geometry=l.open;l.palm.visible=l.wasClosed}
    }else{
      // animate() has already written a new walk or cycle. It only writes
      // hip Y/Z and foot pitch, so undo just the remaining axes.
      for(const {leg,foot,s} of limbs){
        leg.position.x=s*pedalX
        foot.rotation.set(foot.rotation.x,0,0)
      }
    }
    active=false
  }

  function hide(){
    restore()
    previous=-1;dive=priorSpeed=0;scooter.rotation.x=scooter.rotation.z=0
    grips[1].rotation.x=feedback.throttle=feedback.brake=feedback.drive=0;feedback.coasting=false
    board.visible=scooter.visible=pool.visible=gear.visible=cap.visible=root.userData.helmet=false
  }
  hide()

  function skate(t,speed,distance,turn){
    const moving=smoothstep(speed,0,1.6),bank=turn*moving
    const phase=T.MathUtils.euclideanModulo(distance,speeds.board.cruise*3.8)
    const ramp=(a,b)=>smoothstep(phase,a,b)
    const drag=feedback.brake*moving,pump=feedback.drive*moving*(1-drag)
    const push=pump*(ramp(.08,1.18)-ramp(2.26,3.7))+drag
    const down=pump*(ramp(.94,1.47)-ramp(2.01,2.66))+drag
    const swing=pump*(ramp(1.94,2.46)-ramp(2.46,3.69))
    const carve=moving*(1-push)*(1-drag)*Math.sin(distance*.83)
    const roll=.106*bank+.036*carve,height=.975-.036*moving-.143*down-.042*drag+.006*Math.sin(t*3.1)-.036*Math.abs(carve)
    const x=-.035*push-bank*(.064-.045*push),z=.026+.01*push+.075*swing,yaw=-.79+.611*push
    deck.rotation.z=roll
    trucks[0].rotation.y=.178*turn;trucks[1].rotation.y=-.145*turn
    for(const wheel of wheels)wheel.rotation.x=-distance/roller
    body.position.set(x,height-.01,z)
    body.rotation.set(-.068-.119*moving-.176*down,yaw+.127*carve,.09*bank-.045*push+.076*carve)
    head.rotation.set(-body.rotation.x*.8,-yaw+.21*turn,.067*bank)
    for(const l of limbs){
      const {s,arm,elbow,leg}=l
      arm.rotation.set(-.23+s*(.26+.52*push-.94*swing+.25*carve),0,s*(.35+.32*moving+.23*push)+.27*bank+.24*carve)
      elbow.rotation.x=.36+.27*push+s*.11*swing
      leg.position.set(x+s*pedalX*Math.cos(yaw),height,z-s*pedalX*Math.sin(yaw))
      if(s<0)plant(l,0,deckY,-.198,-.55+.44*push,-.48+.37*push,roll)
      else {
        // Constant slope through the planted interval cancels forward travel.
        const ground=-.183+clamp(phase-1.47,-.05,.5)
        const footZ=lerp(lerp(.207,ground,push)+.139*swing,.23,drag)
        const lift=.071*(push-down)+.078*swing
        plant(l,.25*push,deckY*(1-down)+lift,footZ,-1.235+1.24*push,-.98+.97*push,
          roll*(1-push),-.42*swing)
      }
    }
  }

  function ride(t,speed,distance,turn){
    const moving=smoothstep(speed,0,4),bank=.155*turn*moving
    frame.rotation.z=scooter.rotation.z=bank
    steer.rotation.y=turn*(.35-.14*moving)
    front.rotation.x=rear.rotation.x=-distance/tire
    pool.rotation.y=steer.rotation.y
    const height=seatY+.08,z=.181+.024*feedback.throttle-.033*feedback.brake
    body.position.set(0,height-.01,z)
    body.rotation.set(-.199-.051*moving+.008*Math.sin(2.9*t)+.05*feedback.throttle-.084*feedback.brake,.066*turn,0)
    head.rotation.set(-.82*body.rotation.x,.165*turn,-.47*bank)
    for(const [i,l] of limbs.entries()){
      l.sleeve.geometry=l.closed;l.palm.visible=true
      l.leg.position.set(pedalX*l.s,height,z)
      plant(l,.109*l.s,stepY,-.21,-l.s*.045,-l.s*.027)
      hold(body,l,steer,grips[i])
      if(l.s>0)l.hand.rotateX(grips[i].rotation.x)
    }
  }

  function update(mode,t,speed,distance,turn=0,night=0,braking=false,options={}){
    if(mode!=='board'&&mode!=='scooter')return hide()
    restore()
    for(const {node,p,q} of saved){p.copy(node.position);q.copy(node.quaternion)}
    for(const l of limbs){l.open=l.sleeve.geometry;l.wasClosed=l.palm.visible}
    board.visible=mode==='board';scooter.visible=!board.visible
    const light=clamp(Number(options.lights??override??night),0,1)
    const dt=previous<0?1/60:clamp(t-previous,0,.12)
    const acceleration=previous<0||dt<.0001?0:clamp((speed-priorSpeed)/(dt*speeds[mode].accel),-1,1)
    previous=t;priorSpeed=speed
    const power=braking?0:clamp(Math.abs(options.throttle??(acceleration<-.08?0:speed>.08?1:0)),0,1)
    feedback.throttle=T.MathUtils.damp(feedback.throttle,power,14,dt)
    feedback.brake=T.MathUtils.damp(feedback.brake,braking?1:0,12,dt)
    feedback.drive=T.MathUtils.damp(feedback.drive,power,9,dt)
    feedback.coasting=!power&&!braking&&speed>.08
    grips[1].rotation.x=-.48*feedback.throttle
    reverse.visible=(options.signedSpeed??speed)<-.06
    signal.visible=Math.abs(turn)>.36&&t%.75<.39
    signal.position.x=turn>0?-.135:.135
    dial.scale.x=.06+.94*clamp(speed/speeds.scooter.max,0,1)
    dial.position.x=(dial.scale.x-1)*.047
    pool.visible=scooter.visible&&light>.01
    pool.material.opacity=.68*light
    lamps.emissiveIntensity=light;tail.emissiveIntensity=braking?2.4:light*.54
    turn=clamp(turn,-1,1)
    if(board.visible)skate(t,speed,distance,turn)
    else{
      ride(t,speed,distance,turn)
      const moving=clamp(speed/3,0,1)
      dive=T.MathUtils.damp(dive,braking?-.054*moving:.019*acceleration,8,dt)
      const bump=.014*clamp(options.roughness??.14,0,1)*moving*Math.sin(5.6*distance)
      frame.rotation.x=scooter.rotation.x=dive+bump
      front.position.y=tire+steer.position.z*(dive+bump)
      rear.position.y=tire+rear.position.z*(dive+bump)
    }
    const worn=portrait?.userData.helmet!==0
    root.userData.helmet=cap.visible=worn
    gear.visible=!skull
    if(skull){applied.copy(body.quaternion);active=true;return}
    gear.position.copy(body.position).applyQuaternion(frame.quaternion)
    gear.quaternion.copy(frame.quaternion).multiply(body.quaternion)
    cap.position.copy(head.position);cap.quaternion.copy(head.quaternion)
    for(const {arm,s,seam,anchor,out} of limbs){
      // Blend the shoulder into the moving sleeve without shifting its IK pivot.
      point.set(-s*.053,-.058,0).applyQuaternion(arm.quaternion).add(arm.position)
      seam.position.lerpVectors(anchor,point,.5)
      point.sub(anchor)
      seam.scale.x=clamp((point.length()+.066)/.194,.65,1.15)
      seam.quaternion.setFromUnitVectors(out,point.normalize())
    }
    applied.copy(body.quaternion);active=true
  }
  return {update,hide,setLights(value){override=value}}
}
