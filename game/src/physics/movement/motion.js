import {MathUtils,Vector3} from 'three'

// Scale linear rates together so time to cruise is unchanged. Preserve the
// minimum turning circle and tune the yaw limit by the same factor once.
const pace=1.04
const baseline={
  walk:{cruise:1.955,max:2.30,accel:10.2,brake:14,turn:10.5},
  run:{cruise:5.175,max:7.13,accel:9.5,brake:15.4,turn:8.4},
  board:{cruise:3.91,max:7.82,accel:3.18,coast:.72,brake:5.3,radius:1.75,turn:2.3},
  bike:{cruise:5.865,max:10.35,accel:3.76,coast:.65,brake:7.1,radius:2.1,turn:2},
  scooter:{cruise:7.82,max:12.995,accel:4.21,coast:1.25,brake:8.3,radius:2.6,turn:1.85,reverse:1.6},
  car:{cruise:10.35,max:18.4,accel:4.9,coast:1.1,brake:10.4,radius:4.6,turn:1.38,reverse:3.2},
  tank:{cruise:8.5,max:13.8,accel:4,coast:2.8,brake:10,radius:2.8,turn:1.12,reverse:4.2},
  boat:{cruise:2.30,max:4.60,accel:1.52,coast:.45,brake:1.92,radius:2.8,turn:1.05},
  swim:{cruise:1.426,max:2.415,accel:1.77,coast:.97,brake:2.3,radius:.55,turn:2.3}
}
const {clamp,damp,smoothstep}=MathUtils,up=new Vector3(0,1,0)
export const speeds=Object.fromEntries(Object.entries(baseline).map(([mode,settings])=>[mode,
  Object.fromEntries(Object.entries(settings).map(([key,value])=>[key,key==='radius'?value:+(value*pace).toFixed(6)]))]))
export const gaitSpeeds=Object.freeze({walk:speeds.walk.cruise,brisk:speeds.walk.max,jog:3.32*pace,
  run:speeds.run.cruise,sprint:speeds.run.max})
export function gaitBlend(speed){
  const {walk,brisk,jog,run,sprint}=gaitSpeeds
  return {slow:1-smoothstep(speed,pace,1.55*pace),fast:smoothstep(speed,walk,brisk),
    jog:smoothstep(speed,brisk,2.95),run:smoothstep(speed,2.75,jog+.75),sprint:smoothstep(speed,run,sprint)}
}
const approach=(a,b,rate)=>a+clamp(b-a,-rate,rate)
const delta=a=>Math.atan2(Math.sin(a),Math.cos(a))
// Handbrake drifting for cars and scooters: brake while steering at speed and
// the rear steps out, turning tighter while the path slides wide of the nose.
export const slide=Object.freeze({start:4.2,keep:2.6,angle:.46})
export function controller(velocity){
  const goal=new Vector3()
  let speed=0,turn=0,sprint=0,drift=0,slip=0
  function reset(){speed=turn=sprint=drift=slip=0;velocity.setScalar(0)}
  // Contacts take speed away without touching the throttle or the steering.
  function scale(kept){speed*=kept;velocity.multiplyScalar(kept)}
  function rebound(kept){speed*=-kept;drift=slip=0;velocity.multiplyScalar(-kept)}
  function advance({mode,x,z,yaw,heading,boost,brake,wet,surface,air,brisk=false,strafe=false,tune=1,topScale=1},dt){
    const foot=mode==='walk',water=mode==='boat'||mode==='swim',motor=mode==='car'||mode==='scooter'||mode==='tank'
    const running=foot&&boost&&z<-.05
    const p=speeds[running?'run':mode]
    const grip=foot||water?1:(wet?.77:1)*(surface==='grass'?.74:1)
    const road=foot||water||mode==='tank'?1:surface==='grass'?(mode==='board'?.36:.64):surface==='stone'?.95:1
    const input=Math.min(1,Math.hypot(x,z))
    sprint=running?sprint+dt:0
    // Tuned motors and nitro raise the top speed and the pull together.
    const top=topScale*(foot?1:tune)*road*(foot?brisk&&!running?p.max:p.cruise+(p.max-p.cruise)*smoothstep(sprint,1.1,3.3):boost?p.max:p.cruise)
    let braking=!!brake,rotation=0
    const wheels=mode==='car'||mode==='scooter',steer=clamp(x,-1,1)
    if(!wheels||!brake||speed<slide.keep)drift=0
    else if(!drift&&speed>slide.start&&Math.abs(steer)>.3)drift=Math.sign(steer)
    if(!wheels)slip=0
    if(foot){
      goal.set(x,0,z).clampLength(0,1).applyAxisAngle(up,-yaw).multiplyScalar(top)
      const decel=velocity.dot(goal)<0||velocity.lengthSq()>goal.lengthSq()
      const traction=(wet?.91:1)*(surface==='grass'?.89:1)
      goal.sub(velocity).clampLength(0,(decel?p.brake:p.accel)*dt*(air?.32:traction))
      velocity.add(goal);speed=velocity.length()
      if(speed>.06||strafe){
        const angle=delta((strafe?yaw:Math.atan2(velocity.x,-velocity.z))-heading)
        // A planted pivot takes time. Limit lateral acceleration at a sprint.
        const rate=Math.min(p.turn,4.9+6*smoothstep(speed,.1,1.8),22/Math.max(1,speed))
        rotation=clamp(angle*(1-Math.exp(-22*dt)),-rate*dt,rate*dt)
      }
    }else if(drift){
      // Throttle carries the slide; lifting off lets it bleed away.
      const hold=z<-.05?top*.84:0,inward=steer*drift
      speed=approach(speed,hold,p.coast*(hold?2.4:1.8)*grip*dt)
      braking=true
      turn=damp(turn,clamp(steer-drift*.55,-1,1),10,dt)
      const bend=Math.min(p.turn*1.25,speed/(p.radius*.7),(mode==='car'?15:13.5)/Math.max(1,speed))
      rotation=drift*bend*(.95+.55*inward)*grip*dt
      slip=damp(slip,drift*slide.angle*(1+.3*inward),6,dt)
      const travel=heading+rotation-slip
      velocity.set(Math.sin(travel)*speed,0,-Math.cos(travel)*speed)
    }else{
      // Motor vehicles use throttle and steering. Other rides aim toward camera-relative input.
      const angle=delta(yaw+Math.atan2(x,-z)-heading)
      const reverse=motor&&z>0
      const target=motor?-clamp(z,-1,1)*(reverse?p.reverse:top):top*input
      const opposing=motor?speed*target<0:input>.05&&Math.abs(angle)>2.45&&speed>1.1
      braking=braking||opposing||Math.abs(target)>0&&Math.abs(speed)>Math.abs(target)+.15
      // Motors pull hardest from a standstill and run out of breath at the top.
      const pull=motor?1.2-.55*Math.min(1,Math.abs(speed)/p.max)**2:1
      const rate=braking?p.brake:!target?p.coast:p.accel*pull*tune
      speed=approach(speed,brake||opposing?0:target,rate*grip*dt)
      if(motor){
        turn=damp(turn,clamp(x,-1,1),9*grip,dt)
        // The turning circle opens up once the tyres reach their limit.
        const bend=Math.min(p.turn,Math.abs(speed)/p.radius,(mode==='car'?12.8:11.4)/Math.max(1,Math.abs(speed)))
        rotation=turn*(mode==='tank'?p.turn:Math.sign(speed)*bend)*grip*dt
      }else{
        const limit=(speed<1.2?(water?1.1:3.9):Math.min(p.turn,speed/p.radius))*grip
        rotation=input?clamp(angle,-limit*dt,limit*dt):0
        turn=damp(turn,dt?rotation/(dt*limit):0,10,dt)
      }
      // Grip returns over a moment, so leaving a slide straightens out smoothly.
      slip=Math.abs(slip)<.004?0:damp(slip,0,7*grip,dt)
      const next=heading+rotation-slip
      velocity.set(Math.sin(next)*speed,0,-Math.cos(next)*speed)
    }
    return {speed,rotation,steering:-turn,braking,running,drifting:!!drift,slip}
  }
  return {reset,advance,scale,rebound}
}

// Only discontinuities in local height shorten a step. Smooth slopes and landings keep the regular gait.
export function stepSurface(sample,x,z,heading){
  const dx=Math.sin(heading)*.14,dz=-Math.cos(heading)*.14
  let y=sample(x-dx*3,z-dz*3),slope=0,change=0
  for(let i=-2;i<=3;i++){
    const next=sample(x+dx*i,z+dz*i),rise=next-y
    if(i>-2)change=Math.max(change,Math.abs(rise-slope))
    y=next;slope=rise
  }
  return change>.045
}
