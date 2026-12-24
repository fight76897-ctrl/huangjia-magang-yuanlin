import {MathUtils,Ray,Vector3} from 'three'
import {Capsule} from 'three/addons/math/Capsule.js'
import {createElement,ShieldCheck,SkipForward} from 'lucide'
import {ground,canStep} from '../../world/map/layout.js'
import {gaitPhase} from '../../actors/animation/avatar-gait.js'
import {detentionPose} from '../../actors/animation/detention.js'

const {smoothstep:ease,lerp,clamp}=MathUtils
const up=new Vector3(0,1,0)
const turn=(a,b,u)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*u
const facing=(from,to)=>Math.atan2(from.x-to.x,from.z-to.z)
const atGround=p=>p.setY(ground(p.x,p.z))

function captions(skip){
  const bar=document.createElement('section')
  bar.id='detentionScene'
  bar.innerHTML='<div class="sceneTitle"><span></span></div><button id="skipDetention" title="跳过动画" aria-label="跳过动画"></button><p role="status"></p><div class="sceneFade"></div>'
  const title=bar.querySelector('span'),button=bar.querySelector('button'),line=bar.querySelector('p')
  title.before(createElement(ShieldCheck));button.append(createElement(SkipForward))
  button.onclick=skip
  document.body.append(bar)
  return {
    set(name,text){title.textContent=name;line.textContent=text},
    fade(amount){bar.lastElementChild.style.opacity=amount},
    dispose(){bar.remove()}
  }
}

// Check the two walking lanes together. A wall or a parked car can shorten
// the first escort shot, but never forces either actor through the obstacle.
function arrange(world,base,out){
  const probe=new Capsule(new Vector3(),new Vector3(),.29)
  function free(p){
    const h=ground(p.x,p.z)
    if(!canStep(base.x,base.z,p.x,p.z)||Math.abs(h-base.y)>.24)return false
    probe.start.set(p.x,h+.33,p.z);probe.end.set(p.x,h+1.39,p.z)
    return !world.capsuleIntersect(probe)
  }
  let best
  for(const offset of [0,-.42,.42,-.83,.83,-1.4,1.4,Math.PI]){
    const side=out.clone().applyAxisAngle(up,offset),ahead=new Vector3().crossVectors(up,side)
    const grip=side.clone().multiplyScalar(.63).addScaledVector(ahead,-.18)
    let steps=0
    for(;steps<=10;steps++){
      const p=base.clone().addScaledVector(ahead,steps*.2)
      if(!free(p)||!free(p.add(grip)))break
    }
    if(!best||best.steps<steps)best={side,ahead,grip,steps,length:Math.max(0,steps-1)*.2}
    if(steps>10)break
  }
  const stand=base.clone().addScaledVector(best.side,1.16).addScaledVector(best.ahead,.31)
  best.stand=free(stand)?stand:base.clone().add(best.grip)
  return best
}

export function detentionScene({state,hero,officer,guards,garage,camera,world,post,dismount,ui,verdict}){
  const actor=hero.root,lead=officer.root,vehicle=garage.active,tank=!!state.tank
  const origin=actor.position.clone(),initial=lead.position.clone(),heading=actor.rotation.y
  const outward=vehicle?new Vector3(-1,0,0).applyAxisAngle(up,heading):initial.clone().sub(origin).setY(0).normalize()
  if(!outward.lengthSq())outward.set(1,0,0)
  const startSide=outward.clone(),startAhead=new Vector3().crossVectors(up,startSide)
  const stopPoint=origin.clone().addScaledVector(outward,vehicle?vehicle.width/2+1.5:1.15)
  const initialAngle=Math.atan2(initial.x-origin.x,initial.z-origin.z)
  const postEnd=atGround(new Vector3(post.x,0,post.z)),postForward=new Vector3(.52,0,-.854).normalize()
  const postSide=new Vector3().crossVectors(postForward,up)
  const postGrip=postSide.clone().multiplyScalar(.63).addScaledVector(postForward,-.18)
  const others=guards.filter(p=>p!==officer&&p.root.visible).map(p=>{
    const radial=p.root.position.clone().sub(origin).setY(0).normalize()
    return {p,radial,blocking:radial.dot(startAhead)>-.08&&radial.dot(startSide)>-.24}
  })
  const perimeter=new Capsule(new Vector3(),new Vector3(),.31)
  const ray=new Ray(),focus=new Vector3(),before=lead.position.clone(),last=actor.position.clone()
  const previousFov=camera.fov
  let age=0,exitTime=0,phase=0,base,layout,atPost=false,skipped=false,approach
  const skip=()=>{skipped=true},overlay=captions(skip)
  function cue(stage,title,text){
    if(state.detention===stage)return
    state.detention=stage;overlay.set(title,text)
    if(stage==='stop')ui.audio.event('whistle')
    if(stage==='hold'||stage==='release')ui.audio.event('radio')
  }
  cue('stop','校卫队 · 现场拦停',vehicle?'请停车，安全下车。':'同学，请停一下。')

  function shot(center,side,ahead,x,z,height,span){
    // Frame the same action on a phone. Test alternate angles on narrow lanes.
    const fov=camera.aspect<.86?56:43
    if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
    const range=Math.hypot(x,z),scale=Math.max(1,span/(2*range*camera.aspect*Math.tan(fov*Math.PI/360)))
    ray.origin.copy(center)
    let best=-1
    for(const angle of [0,.57,-.57,1.18,-1.18,Math.PI]){
      ray.direction.copy(side).multiplyScalar(x*scale).addScaledVector(ahead,z*scale).applyAxisAngle(up,angle)
      ray.direction.y=height*scale
      const wanted=ray.direction.length()
      ray.direction.normalize()
      const hit=world.rayIntersect(ray),distance=hit?Math.min(wanted,Math.max(.25,hit.distance-.15)):wanted
      if(distance>best){camera.position.copy(center).addScaledVector(ray.direction,distance);best=distance}
      if(distance>=wanted-.01)break
    }
    camera.lookAt(center)
  }
  function stepGuard(t,dt){
    const distance=before.distanceTo(lead.position)
    officer.speed=distance>1?0:Math.min(6,distance/dt)
    if(officer.speed)officer.phase+=gaitPhase(distance,officer.speed)
    officer.pose(t,officer.speed>.1?'patrol':'guard',1)
    before.copy(lead.position)
    for(const {p,radial,blocking} of others){
      // Leave the close-up to the arresting officer. The rest of the team
      // backs off to the perimeter and stays clear of the camera's lane.
      if(atPost||base&&blocking){p.root.visible=false;continue}
      const point=p.root.position,d=point.distanceTo(origin)
      const step=clamp(4.1-d,0,dt*1.48),to=atGround(point.clone().addScaledVector(radial,step))
      perimeter.start.copy(to).y+=.35;perimeter.end.copy(to).y+=1.4
      p.speed=0
      if(step&&canStep(point.x,point.z,to.x,to.z)&&!world.capsuleIntersect(perimeter)){
        p.speed=step/dt;p.phase-=gaitPhase(step,p.speed);point.copy(to)
      }
      p.root.rotation.y=turn(p.root.rotation.y,facing(p.root.position,actor.position),Math.min(1,dt*6))
      p.pose(t,'guard',p.root.position.distanceTo(actor.position))
    }
  }
  function walk(t,dt){
    const distance=last.distanceTo(actor.position),speed=distance>1?0:Math.min(2.1,distance/dt)
    if(speed)phase+=gaitPhase(distance,speed)
    hero.animate(t,phase,speed,false,0,false,false,false,ground,{forward:1,lateral:0})
    last.copy(actor.position);ui.audio.step(t,speed)
  }
  function update(t,dt){
    if(skipped)return true
    age+=dt
    if(age<1.32){
      const u=ease(age,0,.92)
      if(vehicle){
        // Go around the bumper to reach the driver's side.
        const a=turn(initialAngle,Math.atan2(outward.x,outward.z),u)
        const radius=lerp(initial.distanceTo(origin),stopPoint.distanceTo(origin),ease(age,0,.38))
        lead.position.set(origin.x+Math.sin(a)*radius,0,origin.z+Math.cos(a)*radius)
      }else lead.position.lerpVectors(initial,stopPoint,u)
      atGround(lead.position)
      lead.rotation.y=facing(lead.position,origin)
      if(!vehicle){actor.rotation.y=turn(heading,facing(origin,lead.position),u);walk(t,dt)}
      stepGuard(t,dt)
      detentionPose(hero,officer,{stop:ease(age,.24,.95),hands:0,hold:0,release:0,time:t})
      focus.lerpVectors(origin,lead.position,.56);focus.y+=1.06
      shot(focus,startSide,startAhead,vehicle?2:.55,vehicle?6.3-age*.58:3.7,vehicle?1.72:.96,vehicle?5.4:2.6)
      return false
    }
    if(!base){
      if(vehicle)dismount()
      base=actor.position.clone();last.copy(base)
      if(vehicle)outward.copy(base).sub(origin).setY(0).normalize()
      layout=arrange(world,base,outward)
      approach=lead.position.clone()
      exitTime=tank?1.28:actor.userData.transit?.duration||0
    }
    const {side,ahead,grip,stand,length}=layout
    const elapsed=age-1.32,s=elapsed-exitTime
    let stop=1-ease(s,.15,.8),hands=0,hold=0,release=0
    if(s<0){
      cue('exit','校卫队 · 现场拦停','把车留在这里，慢慢下来。')
      garage.animate(t,-heading)
      const u=elapsed/exitTime
      if(tank){
        actor.position.lerpVectors(origin,base,ease(u,0,.82))
        actor.position.y+=1.81*(1-ease(u,.18,.86))+.18*Math.sin(Math.PI*u)
      }
      hero.animate(t,0,0,false,tank?Math.sin(Math.PI*u):0)
      lead.position.lerpVectors(approach,stand,ease(u,.02,.88));atGround(lead.position)
      lead.rotation.y=facing(lead.position,base)
      focus.lerpVectors(origin,base,.88);focus.y+=tank?1.47:1.02
      shot(focus,startSide,startAhead,4.35-u*.56,2.45,1.18,tank?4.8:3.65)
    }else if(s<4.18){
      if(actor.userData.transit)garage.animate(t,-heading)
      if(s<1.25)cue('hands','校卫队 · 接受检查','请举起双手，保持原地不动。')
      else if(s<2.51)cue('hold','校卫队 · 已拦下','跟我回值勤岗登记。')
      else cue('escort','校卫队 · 带离现场','慢慢走，注意脚下。')
      hands=ease(s,.04,.65)*(1-ease(s,1.3,2.08));hold=ease(s,1.61,2.32)
      const join=ease(s,1.25,2.24),headingOut=facing(base,base.clone().add(ahead))
      const face=turn(vehicle?heading:facing(origin,stopPoint),facing(base,stand),ease(s,0,.64))
      const distance=length*ease(s,2.44,4.28)
      actor.rotation.y=turn(face,headingOut,join)
      atGround(actor.position.copy(base).addScaledVector(ahead,distance))
      lead.position.lerpVectors(approach,stand,ease(elapsed,0,.48))
      lead.position.lerp(actor.position.clone().add(grip),join);atGround(lead.position)
      lead.rotation.y=turn(facing(stand,base),headingOut,join)
      walk(t,dt)
      focus.lerpVectors(actor.position,lead.position,.5);focus.y+=.99
      shot(focus,side,ahead,.5+.54*join,3.92-.55*ease(s,0,1.8)+.46*join,.6,2.49)
      overlay.fade(ease(s,3.87,4.16))
    }else{
      atPost=true
      const u=s-4.18
      if(u>=3.92)return true
      overlay.fade(1-ease(u,0,.34)+ease(u,3.68,3.91))
      if(u<1.95)cue('post',post.name,'到岗登记，请在这里等一下。')
      else if(verdict)cue('release',post.name+' · '+verdict.title,verdict.line)
      else cue('release',post.name+' · 禁驾 30 秒','已经登记。接下来请步行，注意同学安全。')
      const arrival=ease(u,-.36,1.94),apart=ease(u,1.78,2.58)
      const headingIn=Math.atan2(-postForward.x,-postForward.z)
      atGround(actor.position.copy(postEnd).addScaledVector(postForward,-2.65*(1-arrival)))
      atGround(lead.position.copy(actor.position).add(postGrip).addScaledVector(postSide,.49*apart).addScaledVector(postForward,.95*apart))
      actor.rotation.y=turn(headingIn,facing(actor.position,lead.position),apart)*(1-ease(u,3.3,3.89))
      lead.rotation.y=turn(headingIn,facing(lead.position,actor.position),apart)
      hold=1-ease(u,1.51,1.95);release=ease(u,2.12,2.62)*(1-ease(u,3.24,3.83))
      walk(t,dt)
      focus.copy(postEnd);focus.y+=1.22;focus.z+=.9*(1-arrival);focus.x+=-.12+.58*apart
      shot(focus,new Vector3(1,0,0),new Vector3(0,0,1),-1.62+.44*apart,6-1.89*apart,.74,4-.6*apart)
    }
    stepGuard(t,dt)
    detentionPose(hero,officer,{stop,hands,hold,release,time:t})
    return false
  }
  function dispose(){
    overlay.dispose();state.detention=null
    camera.fov=previousFov;camera.updateProjectionMatrix()
  }
  return {update,skip,dispose}
}
