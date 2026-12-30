import {MathUtils,Quaternion,Vector3} from 'three'
import {solveLeg,soleOffset,thigh,shin} from '../../vehicles/bicycle/cycling.js'
import {poseArms,poseRotation} from './avatar-poses.js'
import {stepLength} from './avatar-gait.js'
import {gaitSpeeds,stepSurface} from '../../physics/movement/motion.js'

const {clamp,damp,lerp,smoothstep}=MathUtils
const {PI,sin,cos}=Math
const running=speed=>smoothstep(speed,gaitSpeeds.brisk,(gaitSpeeds.jog+gaitSpeeds.run)/2)

function floorLevel(root,floor,x,z,lift){
  const a=root.rotation.y,s=sin(a),c=cos(a),p=root.position
  const sample=dz=>floor(p.x+c*x+s*(z+dz),p.z-s*x+c*(z+dz))
  return clamp(Math.max(sample(-.198),sample(.088))-p.y+lift,-.21,.21)
}

export function playerMotion(root,rig,umbrella,shade,reach){
  const {body,head,limbs,appearance}=rig
  const props=poseArms(body),target=new Vector3(),baseArm=new Quaternion(),baseHand=new Quaternion()
  const model=root.getObjectByName('CampusAvatar')
  rig.heldProp=props.contact
  let time=null,yaw,previousSpeed,previousLift,previousPhase,turn,drive,move,run,impact,landing,length
  let current=null,blend=0,contact=null
  function reset(){
    if(time===null)return
    time=null;current=null;blend=0;contact=null
    props.hide();appearance?.(false,false);umbrella.scale.setScalar(1)
  }
  function update(t,phase,speed,lift,floor,{vertical,pose,onStep,support}){
    if(time!==null&&(t<time||t-time>.25))reset()
    const first=time===null,dt=first?0:t-time,angle=root.rotation.y
    const stairs=!!floor&&stepSurface(floor,root.position.x,root.position.z,-angle)
    const moving=smoothstep(speed,.02,.75),fast=running(speed)
    if(first){
      yaw=angle;previousSpeed=speed;previousLift=lift;previousPhase=phase
      turn=drive=impact=0;landing=1;move=moving;run=fast;length=stepLength(speed,stairs)
    }
    const dyaw=Math.atan2(sin(angle-yaw),cos(angle-yaw))
    if(dt>0){
      turn=damp(turn,clamp(dyaw/(dt*3),-1,1),10,dt)
      drive=damp(drive,clamp((speed-previousSpeed)/(dt*11),-1,1),11,dt)
      move=damp(move,moving,15,dt);run=damp(run,fast,11,dt)
      length=damp(length,stepLength(speed,stairs),14,dt)
    }
    const up=vertical??(dt?(lift-previousLift)/dt:0)
    const air=smoothstep(lift,0,.45),takeoff=smoothstep(up,0,4)*smoothstep(lift,0,.12)
    if(lift>0)impact=Math.max(impact,clamp(-up/4,0,1))
    if(!lift&&previousLift>0){landing=0;impact=Math.max(.42,impact)}
    else landing+=dt
    const compression=lift?0:impact*smoothstep(landing,0,.075)*(1-smoothstep(landing,.075,.32))
    if(landing>.32&&!lift)impact=0
    const beat=Math.floor(phase/PI)
    if(!lift&&!previousLift&&speed>.08&&beat>Math.floor(previousPhase/PI))onStep?.(beat%2?-1:1)
    time=t;yaw=angle;previousSpeed=speed;previousLift=lift;previousPhase=phase

    // Pass through neutral when switching poses, retaining support until release.
    const wanted=speed<.12&&!lift?pose||null:null
    if(!blend)current=wanted
    if(current===wanted)contact=support
    const duration=current==='lie'?.85:current==='sit'||current==='crouch'?.52:.32
    blend=current?clamp(blend+(current===wanted?1:-1)*dt/(speed>.12||lift?.21:duration),0,1):0
    const w=smoothstep(blend,0,1),weight=id=>current===id?w:0
    const sit=weight('sit'),low=weight('crouch')+weight('stroke'),lie=weight('lie'),dance=weight('dance')
    const wall=weight('wall'),rail=weight('rail'),stretch=weight('stretch'),photo=weight('photo')
    const breath=sin(2.24*t),beatDance=sin(t*5.7),idle=(1-move)*(1-air)*(1-w)
    const shift=idle*sin(t*.87),look=idle*smoothstep(sin(.78*t),.64,.96)*sin(t*.41)
    const stride=cos(phase)*move*(1-air),sway=sin(phase)*move*(1-air)
    // Keep a planted foot through the slow-walk handoff. Shorten support
    // gradually as the stride grows beyond the reach of the leg.
    const bob=.5-.5*cos(2*phase),stance=lerp(.5,.39/length,smoothstep(length,.86,1.04))
    const cycle=MathUtils.euclideanModulo(phase/PI,1)
    const flight=run*(1-air)*sin(PI*smoothstep(cycle,stance*2,1))**2
    const seatY=clamp(contact?.height??0,0,.57),seat=sit*smoothstep(seatY,0,.2)
    const z=.155*low+wall*clamp((contact?.distance??.4)-.26,-.06,.26)
    const walkY=.832+.06*bob,runY=.793+.054*sin(PI*Math.min(1,cycle/(2*stance)))**2+.028*flight
    let height=lerp(.903,lerp(walkY,runY,run),move)-.124*compression-.032*Math.abs(drive)
    height=lerp(height,.114+seatY,sit)+.006*stretch-.51*low-.12*wall-.054*rail
      -.044*dance*(1+cos(t*11.4))-.023*photo
    height=lerp(height,.151,lie)
    for(const limb of limbs){
      const s=limb.side,u=MathUtils.euclideanModulo(phase/(2*PI)+(s<0?.5:0),1)
      // The planted ankle moves back at exactly the root's forward speed.
      const recovery=clamp((u-stance)/(1-stance),0,1)
      const swing=sin(PI*recovery)**2
      // Match the stance velocity at toe-off and touchdown, then blend into the swing.
      const edge=recovery<.5?u-stance:u-1
      const travel=u<stance?stance-2*u:stance*(2*smoothstep(recovery,0,1)-1)-2*edge*(1-smoothstep(Math.abs(edge),0,.035))
      limb.forward=lerp(length*move*travel,.15*s,air)+z+.69*sit-.25*seat+.793*lie+.09*s*photo
      const level=floor?floorLevel(root,floor,limb.leg.position.x,z-limb.forward,lift):0
      const clearance=(stairs?.205:.116+.19*run)*swing*move
      limb.pitch=1.42*lie-.42*run*swing-.18*air
      const ankle=soleOffset*cos(limb.pitch)+(limb.pitch>0?.094:-.198)*sin(limb.pitch)
      limb.bottom=level+ankle+lerp(clearance,s>0?.28:.13,air)+.071*flight
      height=Math.min(height,limb.bottom+Math.sqrt(Math.max(0,(thigh+shin-.004)**2-limb.forward**2)))
    }
    const pitch=-.05*move-.152*run-.072*drive-.18*compression-.105*air+.054*takeoff
      +.012*breath-.38*low-.39*weight('stroke')-.12*sit+1.56*lie+.17*stretch-.39*rail+.09*wall+.12*weight('yawn')
    body.position.set(.018*shift+.045*dance*beatDance,height-.01+.004*breath,z)
    body.rotation.set(pitch,-.11*stride+.15*turn+.052*shift+.29*beatDance*dance+.29*photo,
      .028*sway+.088*turn-.033*shift+.123*beatDance*dance+.09*photo)
    if(lie||weight('crouch')){
      const authored=lie?poseRotation(model,'Lie','Pelvis',blend):poseRotation(model,'Crouch','Chest',blend*.5)
      if(authored)body.quaternion.slerp(authored,.32*w)
    }
    head.rotation.set(-.78*(pitch-1.56*lie)-.4*weight('read')-.42*weight('phone')+.15*weight('drink'),
      -.67*body.rotation.y+.37*look+.24*turn+.041*sin(t*.95),-.56*body.rotation.z-.14*weight('smile')+.14*weight('call'))
    appearance?.(weight('smile')>.44||photo>.54||weight('peace')>.54,lie>.48)
    shade.scale.z*=1+1.5*lie+.42*sit;shade.position.z=-.19*sit
    const raining=umbrella.visible,canopy=raining?1-w+weight('umbrella'):weight('umbrella')
    umbrella.visible=canopy>0;umbrella.scale.setScalar(canopy||1)
    umbrella.position.set(.29,2.08+height-.902,-.286)
    props.hide()
    for(const limb of limbs){
      const {leg,knee,foot,angles,arm,elbow,hand,side:s}=limb
      leg.position.setY(height);leg.position.z=z
      solveLeg(height-limb.bottom,limb.forward,limb.pitch,angles)
      leg.rotation.set(angles.hip,0,0);knee.rotation.x=angles.knee;foot.rotation.x=angles.ankle
      arm.rotation.set(-.079-.28*run-stride*s*(.47+.36*run)+air*(.21-.49*s)+.31*compression-.19*takeoff,
        0,s*(.115+.064*run+.23*air+.07*compression+.012*breath))
      elbow.rotation.x=.161+.188*move+.76*run-.092*stride*s+.45*air
      hand.rotation.set(.064,-s*1.22,0)
      const rainGrip=raining&&s>0
      if(rainGrip){
        target.set(0,-.802,0).add(umbrella.position);reach(limb,target,1.33)
      }
      let grip=rainGrip
      if(w&&!(rainGrip&&current==='umbrella')){
        baseArm.copy(arm.quaternion);baseHand.copy(hand.quaternion)
        const bend=elbow.rotation.x
        if(current==='umbrella'&&s>0){
          target.set(0,-.802,0).add(umbrella.position);reach(limb,target,1.33);grip=true
        }else{
          // The unposed hand transitions out of its rain grip as well.
          if(rainGrip){arm.rotation.set(-.079,0,.115);elbow.rotation.x=.161;hand.rotation.set(.064,-1.22,0)}
          grip=props.apply(limb,current,t,w,contact,target,reach)
        }
        arm.quaternion.slerp(baseArm,1-w);hand.quaternion.slerp(baseHand,1-w)
        elbow.rotation.x=lerp(bend,elbow.rotation.x,w)
        if(w<.5)grip=rainGrip
      }
      limb.grip(grip)
      if(s>0&&canopy>0&&canopy<1){
        // Collapse the canopy around the moving wrist, not around the roof.
        umbrella.position.copy(hand.position).applyQuaternion(elbow.quaternion).add(elbow.position)
          .applyQuaternion(arm.quaternion).add(arm.position).applyQuaternion(body.quaternion).add(body.position)
        umbrella.position.y+=.802*canopy
      }
    }
  }
  return {update,reset,get posing(){return !!blend}}
}
