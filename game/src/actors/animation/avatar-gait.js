import {MathUtils,Vector3,Quaternion,Euler,Matrix4} from 'three'
import {solveLeg,thigh,shin,soleOffset} from '../../vehicles/bicycle/cycling.js'
import {gaitSpeeds} from '../../physics/movement/motion.js'
import {poseRotation} from './avatar-poses.js'
import {readFoot,rollOver,bendFor,heelPad,toePad,hinge} from './stride-data.js'

export {heelPad,toePad}
const {clamp,lerp,smoothstep,euclideanModulo}=MathUtils
const {sin,cos,PI}=Math
const tau=2*PI

// Distance per contact (not per full stride). A brisk walk quickens the steps
// before it lengthens them, so the hips stay up over an almost straight leg.
// Longer flight supplies most of the extra distance at the top of the range.
export function stepLength(speed,stairs=false){
  const {walk,brisk,jog,run,sprint}=gaitSpeeds
  // The campus pace is quicker than a stroll. Reaching it with longer steps
  // looks like lunging, so the feet move faster instead: 77 cm at 158 a minute.
  const cadence=96+62*smoothstep(speed,.5,walk)+8*smoothstep(speed,walk,brisk)
    +2*smoothstep(speed,brisk,jog)+10*smoothstep(speed,jog,run)+16*smoothstep(speed,run,sprint)
  return Math.max(.29,60*speed/(cadence+(stairs?14:0)))
}

export const gaitPhase=(distance,speed,stairs=false)=>PI*distance/stepLength(speed,stairs)

const axisX=new Vector3(1,0,0),euler=new Euler(),q=new Quaternion(),leg=new Quaternion()
const hip=new Vector3(),offset=new Vector3(),pad=new Vector3(),from=new Vector3(),to=new Vector3()
const axis=new Vector3(),down=new Vector3(),side=new Vector3(),basis=new Matrix4()
const wrap=a=>Math.atan2(sin(a),cos(a))
// A shoe in full stance never points more than this far off the ground plane
// because of noise in the recording.
const settle=pitch=>pitch*smoothstep(Math.abs(pitch),.03,.15)

// When only the curved toe or heel would catch the next riser, tuck the shoe
// back onto the tread before planting it. Never move a loaded footprint.
function fitTread(goal,floor,bearing,scale){
  const s=sin(bearing),c=cos(bearing),base=floor(goal.x,goal.z)
  const at=(z,x=0)=>floor(goal.x+scale*(s*z+c*x),goal.z+scale*(c*z-s*x))
  for(const end of [-.198,.088]){
    const pad=end<0?hinge.z:.03
    if(at(pad)>base+.09)continue
    const clear=z=>Math.max(at(z),at(z,-.062),at(z,.062))<base+.09
    if(clear(end)||!clear(pad))continue
    let lo=pad,hi=end
    for(let i=0;i<5;i++){
      const mid=(lo+hi)/2
      if(clear(mid))lo=mid;else hi=mid
    }
    goal.x+=scale*s*(lo-end);goal.z+=scale*c*(lo-end)
  }
}

function foot(side,at){
  const prefix=side>0?'R':'L',leg=at(prefix+'Thigh'),knee=at(prefix+'Shin'),ankle=at(prefix+'Ankle')
  const restFoot=ankle.getWorldQuaternion(new Quaternion())
  return {side,leg,knee,ankle,toe:at(prefix+'Toe'),angles:{},lock:new Vector3(),goal:new Vector3(),
    last:new Vector3(),bearing:0,cycle:null,planted:false,restHip:leg.quaternion.clone(),
    ground:new Quaternion(),align:new Quaternion(),read:{},
    takeoff:[leg,knee,ankle].map(b=>[b,new Quaternion()]),
    bend:0,
    restFoot,flat:restFoot.clone().invert(),restToe:at(prefix+'Toe').quaternion.clone()}
}

// The recorded take supplies the path of each shoe. Match its stride to the
// speed of the root, lock the sole in the world while it carries weight, and
// roll the ankle around the actual heel or toe. The body may yaw, bank or
// change speed while the sole stays put.
export function footwork(root,at,player){
  const feet=[foot(-1,at),foot(1,at)],pelvis=at('Pelvis')
  const previous=new Vector3(),model=pelvis.parent.parent,chest=at('Chest'),take={}
  let lastPhase,previousYaw,legSpeed,pivoting=false,lifted=null,turnTime=0,climb=0,ride=0
  function reset(){
    lastPhase=undefined;pivoting=false;lifted=null;ride=0
    for(const f of feet){f.cycle=null;f.planted=false}
  }
  function update(phase,speed,scale,weight,floor,stairs,forward,lateral,dt,air,onStep,collect=0,accent=null){
    const yaw=root.rotation.y,p=root.position,c=cos(yaw),s=sin(yaw)
    // Crowds scale the skin directly. Named people scale its parent. Both
    // vary build independently of stature, so X/Z and Y need separate units.
    const anchor=model.position===p?model:model.parent
    const horizontal=anchor?.position===p&&anchor.scale.x!==anchor.scale.y?scale*anchor.scale.x/anchor.scale.y:scale
    legSpeed=lastPhase===undefined?speed:MathUtils.damp(legSpeed,speed,12,dt)
    climb=lastPhase===undefined?+!!stairs:MathUtils.damp(climb,+!!stairs,14,dt)
    const run=smoothstep(legSpeed,gaitSpeeds.brisk,(gaitSpeeds.jog+gaitSpeeds.run)/2)
    // Predict the first foothold from the same stride that advanced the phase.
    // Lagging behind acceleration leaves the supporting foot near the idle pose.
    const length=stepLength(Math.max(Math.min(speed,gaitSpeeds.walk),legSpeed),stairs)/horizontal
    player.strides(take)
    const {warp}=take,recorded=take.clock!==null
    // Direction of travel now, and the one that was recorded.
    const facing=Math.hypot(forward,lateral)||1,mr=recorded?lateral/facing:0,mf=recorded?forward/facing:1
    const tr=recorded?take.right:0,tf=recorded?take.forward:1
    const reach=(thigh+shin)*.9985,travel=phase/tau,stride=recorded?lerp(take.clock,travel,climb):travel
    const discontinuity=lastPhase===undefined||phase<lastPhase||phase-lastPhase>PI||
      previous.distanceToSquared(p)>1.5||Math.abs(wrap(yaw-previousYaw))>.9
    // A stationary turn advances by angle, independently of the travel phase.
    // Hold one shoe in world space while the other clears and reorients.
    const delta=discontinuity?0:wrap(yaw-previousYaw)
    const pivot=speed<.12&&weight<.18&&!air&&!discontinuity
    // Footprint of each shoe in the recorded pose, in the frame of the root.
    feet.forEach((f,j)=>{
      const r=readFoot(pelvis,f,f.read),mid=take.feet[j]
      // Height of the hip over the ankle, and the length of the leg between them.
      offset.copy(f.leg.position).applyQuaternion(pelvis.quaternion).add(pelvis.position)
      f.hipY=offset.y;f.span=Math.min(reach*reach,(offset.y-r.ankle)**2+(r.ax-offset.x)**2+(r.az-offset.z)**2)
      // Other takes that share the mix must not shorten the step.
      const gain=recorded?warp*clamp(weight/Math.max(.45,take.moving),1,1.8):1
      const dx=r.x-mid.x,dz=r.z-mid.z,along=(dx*tr-dz*tf)*gain,cross=dx*tf+dz*tr
      r.x=mid.x+along*mr+cross*mf;r.z=mid.z-along*mf+cross*mr
      r.h=Math.max(0,r.h-mid.floor)
      f.on=mid.on;f.down=recorded?mid.down:1;f.heading=r.yaw
      if(climb>.001){
        // On a flight of steps the treads decide where the shoe goes.
        const stance=Math.min(.60,Math.max(.548-.399*run,(.468-.090*run)/length))
        const u=euclideanModulo(travel+(f.side<0?.5:0),1),sw=clamp((u-stance)/(1-stance),0,1)
        const lead=length*stance*(.90-.15*run),ideal=weight*(u<stance?lead-2*length*u:lerp(lead-2*length*stance,lead,smoothstep(sw,0,1)))
        const recovery=sin(PI*sw**(.74+.26*run))**2
        r.x=lerp(r.x,f.side*(.099-.031*weight)+mr*ideal,climb);r.z=lerp(r.z,-mf*ideal,climb)
        r.h=lerp(r.h,recovery*.16,climb);r.pitch*=1-climb;f.heading*=1-.6*climb;f.recovery=recovery*climb
        f.on=lerp(f.on,f.side<0?.5:0,climb);f.down=lerp(f.down,stance,climb)
      }else f.recovery=0
    })
    accent?.()
    if(!pivot){pivoting=false;lifted=null}
    if(pivot&&!pivoting&&Math.abs(delta)>.0001){
      pivoting=true
      const pc=cos(previousYaw),ps=sin(previousYaw)
      for(const f of feet){
        const {x,z}=f.read
        f.lock.set(p.x+horizontal*(pc*x+ps*z),p.y,p.z+horizontal*(pc*z-ps*x));f.bearing=previousYaw+f.heading
      }
    }
    if(pivoting){
      // A second solve of the landing frame must not start the opposite step.
      if(!lifted&&dt>0){
        const l=Math.abs(wrap(yaw+feet[0].heading-feet[0].bearing)),r=Math.abs(wrap(yaw+feet[1].heading-feet[1].bearing))
        if(Math.max(l,r)>.008){lifted=feet[l>r||l===r&&delta>0?0:1];turnTime=0}
      }
      if(lifted){
        turnTime=Math.min(1,turnTime+dt/.152)
        const twist=poseRotation(model,'Turn','Chest',turnTime)
        if(twist){
          if(wrap(yaw+lifted.heading-lifted.bearing)<0)twist.invert()
          chest.quaternion.multiply(q.identity().slerp(twist,.38))
        }
      }
    }
    for(const f of feet){
      const r=f.read,a=stride-f.on,u=euclideanModulo(a,1)
      // Small changes of the contact time must not lift a shoe that has just landed.
      const support=!recorded&&climb<.5||u<f.down||f.planted&&u>.94,n=recorded||climb>=.5?Math.floor(u>.94?a+1:a):0
      const sw=support?0:clamp((u-f.down)/(1-f.down),0,1),amount=weight
      const goal=f.goal,turned=yaw+f.heading
      goal.set(p.x+horizontal*(c*r.x+s*r.z),p.y,p.z+horizontal*(c*r.z-s*r.x))
      if(support&&!discontinuity&&f.cycle!==n&&!air&&speed>.08&&weight>.2)onStep?.(f.side)
      const landing=!pivoting&&(discontinuity||support&&f.cycle!==n||!weight)
      if(stairs&&floor&&landing&&support)fitTread(goal,floor,turned,horizontal)
      if(landing){f.lock.copy(goal);f.bearing=turned;f.cycle=n;f.last.setScalar(0)}
      // A change of direction can make a previous foothold unreachable. Lift
      // and collect the foot rather than pulling the pelvis through the floor.
      const error=Math.hypot(goal.x-f.lock.x,goal.z-f.lock.z)
      // Exponential blending approaches one asymptotically. Once loaded, the
      // stance must become a hard lock, including a start from idle.
      const release=discontinuity||air?1:Math.max(amount>.98?0:1-Math.pow(amount,120*dt),smoothstep(error,.21,.46))
      if(pivoting){
        if(f===lifted){
          const w=smoothstep(turnTime,0,1)
          if(dt>0)f.bearing+=wrap(turned-f.bearing)*w
          const b=f.bearing-f.heading,bc=cos(b),bs=sin(b)
          f.lock.set(p.x+horizontal*(bc*r.x+bs*r.z),p.y,p.z+horizontal*(bc*r.z-bs*r.x))
        }
      }else if(!support||release){
        const fade=support?release:smoothstep(sw,0,.34)
        if(support)f.lock.lerp(goal,fade)
        else if(f.planted)f.last.subVectors(f.lock,goal)
        if(!support&&!discontinuity)goal.addScaledVector(f.last,1-fade)
        f.bearing+=wrap(turned-f.bearing)*(support?fade:Math.max(fade,1-Math.exp(-18*dt)))
      }
      if(support||pivoting)goal.copy(f.lock)
      f.planted=pivoting?f!==lifted:support&&amount>.98&&release===0&&collect*f.side<=0
      const b=f.bearing,bs=sin(b),bc=cos(b)
      const toe=floor?floor(goal.x-.198*horizontal*bs,goal.z-.198*horizontal*bc):p.y
      const heel=floor?floor(goal.x+.088*horizontal*bs,goal.z+.088*horizontal*bc):p.y
      const rise=toe-heel,slope=Math.abs(rise)<.09?Math.atan2(rise,.286*scale):0
      let elevation=slope?lerp(heel,toe,.088/.286):Math.max(heel,toe),bank=0
      if(floor){
        const h=.062*horizontal,left=floor(goal.x-bc*h,goal.z+bs*h),right=floor(goal.x+bc*h,goal.z-bs*h)
        if(stairs||Math.abs(rise)>=.09||Math.abs(right-left)>.045){
          elevation=Math.max(elevation,left,right)
          for(const end of [-.198,.088])for(const edge of [-h,h]){
            elevation=Math.max(elevation,floor(goal.x+bs*end*horizontal+bc*edge,goal.z+bc*end*horizontal-bs*edge))
          }
          // At a riser the wider bevel can overlap the next step before the
          // flat tread does. Its lowest vertices sit 4 mm above the tread.
          if(stairs&&Math.abs(rise)>=.09){
            const end=(toe>heel?toePad:heelPad)*horizontal
            const tread=floor(goal.x+bs*end,goal.z+bc*end)
            if(elevation-tread>.09)elevation-=.004*scale
          }
        }else bank=Math.atan2((right-left)*cos(slope),.124*scale)
      }
      const level=clamp((elevation-p.y)/scale,-.48,.48)
      const roll=pivoting?0:support?settle(r.pitch):r.pitch
      f.pitch=slope+roll
      f.yaw=wrap(b-yaw)
      f.bank=bank
      // First align to the ground plane, then rock around the tread contact.
      f.ground.setFromEuler(euler.set(slope,f.yaw,bank,'YXZ'))
      f.align.copy(f.ground).multiply(q.setFromAxisAngle(axisX,roll))
      f.bend=bendFor(roll)
      const {y,z}=rollOver(roll,f.angles);pad.set(0,y,z).applyQuaternion(f.ground)
      const worldX=(goal.x-p.x)/horizontal,worldZ=(goal.z-p.z)/horizontal
      goal.set(c*worldX-s*worldZ,level,s*worldX+c*worldZ).add(pad)
      if(pivoting){if(f===lifted)goal.y+=.061*sin(PI*turnTime)**2}
      else if(!support){
        const clearance=r.h*lerp(Math.min(1,.45+.55*warp),1,run)+f.recovery*weight*Math.min(.115,Math.abs(rise)*.64)
        goal.y+=clearance
        // The rocker assumes a bent toe. Only uncurl the free toe as far as its clearance allows.
        f.bend-=Math.min(.75*f.bend*smoothstep(sw,.04,.34),clearance/(hinge.z-toePad))
      }
      if(collect*f.side>0)goal.y+=.051*Math.abs(collect)
      if(support&&!pivoting)goal.y+=.036*release*(1-release)*4
      if(recorded&&!pivoting&&!air&&(!support||landing&&!stairs)){
        // The leg decides how far ahead the shoe can land. The hips do not dive for it.
        offset.copy(f.leg.position).applyQuaternion(pelvis.quaternion).add(pelvis.position);offset.y+=ride
        const dx=goal.x-offset.x,dz=goal.z-offset.z,span=Math.hypot(dx,dz)
        const far=Math.sqrt(Math.max(.02,reach*reach*.996-(offset.y-goal.y)**2))
        if(span>far){
          const shift=far/span-1,sx=dx*shift,sz=dz*shift
          goal.x+=sx;goal.z+=sz
          // A shortened stride on a slope must follow the same contact plane.
          if(slope||bank){
            const normal=axis.set(0,1,0).applyQuaternion(f.ground)
            goal.y-=(normal.x*sx+normal.z*sz)/normal.y
          }
          // On descent, drawing the free heel back can put it over the higher tread again.
          if(stairs&&floor){
            const x=p.x+horizontal*(c*goal.x+s*goal.z),z=p.z+horizontal*(c*goal.z-s*goal.x)
            const step=Math.max(floor(x-.198*horizontal*bs,z-.198*horizontal*bc),floor(x+.088*horizontal*bs,z+.088*horizontal*bc))
            goal.y+=Math.max(0,step-elevation)/scale
          }
          if(landing){f.lock.x+=horizontal*(c*sx+s*sz);f.lock.z+=horizontal*(c*sz-s*sx)}
        }
      }
      f.load=support?1:0
      if(support&&recorded&&!pivoting){const v=clamp(u>.94?0:u/f.down,0,1);f.load=smoothstep(v,0,.22)*(1-smoothstep(v,.70,1))}
    }
    // A longer or shorter step moves the hip along an arc over the shoe that
    // carries it. The knee then keeps the bend of the recording.
    let load=0,wanted=0
    for(const f of feet){
      // At rest the knees lock almost straight instead of holding a ready stance.
      if(!recorded||weight<1)f.span=lerp(f.span,(reach*.9955)**2,(pivoting?.36:.92)*(1-weight))
      offset.copy(f.leg.position).applyQuaternion(pelvis.quaternion).add(pelvis.position)
      f.away=(f.goal.x-offset.x)**2+(f.goal.z-offset.z)**2
      load+=f.load;wanted+=f.load*(f.goal.y+Math.sqrt(Math.max(.09,f.span-f.away))-f.hipY)
    }
    wanted=load>.001?clamp(wanted/load,-.12,.07):0
    ride=lastPhase===undefined?wanted:MathUtils.damp(ride,wanted,2+20*Math.min(1,load),dt)
    pelvis.position.y+=ride*(1-air)
    for(const f of feet){
      if(!f.load&&!f.planted)continue
      // Never beyond the reach of a leg that stands on the ground.
      offset.copy(f.leg.position).applyQuaternion(pelvis.quaternion)
      pelvis.position.y=Math.min(pelvis.position.y,f.goal.y-offset.y+Math.sqrt(Math.max(.04,reach*reach-f.away)))
    }
    for(const f of feet){
      if(air)for(const [bone,rotation] of f.takeoff)rotation.copy(bone.quaternion)
      hip.copy(f.leg.position).applyQuaternion(pelvis.quaternion).add(pelvis.position)
      // Keep the plane in which the recorded knee bends. Swing it with the leg.
      leg.copy(pelvis.quaternion).multiply(f.leg.quaternion)
      down.set(0,shin,0).applyQuaternion(f.knee.quaternion);down.y+=thigh
      from.copy(down).applyQuaternion(leg).normalize()
      to.copy(f.goal).sub(hip)
      const angles=solveLeg(to.length(),0,0,f.angles)
      to.normalize()
      axis.copy(axisX).applyQuaternion(leg).applyQuaternion(q.setFromUnitVectors(from,to))
      axis.addScaledVector(to,-axis.dot(to)).normalize()
      down.copy(to).negate();side.crossVectors(axis,down)
      q.setFromRotationMatrix(basis.makeBasis(axis,down,side)).multiply(leg.setFromAxisAngle(axisX,angles.hip))
      f.leg.quaternion.copy(pelvis.quaternion).invert().multiply(q).multiply(f.restHip)
      f.knee.quaternion.setFromAxisAngle(axisX,angles.knee)
      q.multiply(f.restHip).multiply(f.knee.quaternion).invert()
      f.ankle.quaternion.copy(q).multiply(f.align).multiply(f.restFoot)
      f.toe.quaternion.copy(f.restToe)
      if(f.bend){
        // The toe follows the ground, expressed in the frame of the raised foot.
        q.setFromAxisAngle(axisX,f.bend)
        f.toe.quaternion.premultiply(f.restFoot).premultiply(q).premultiply(f.flat)
      }
      if(air){
        for(const [bone,rotation] of f.takeoff)bone.quaternion.slerp(rotation,air)
        f.toe.quaternion.slerp(f.restToe,air)
      }
    }
    if(lifted&&turnTime===1){onStep?.(lifted.side);lifted=null}
    previous.copy(p);previousYaw=yaw;lastPhase=phase
  }
  return {reset,update,feet}
}
