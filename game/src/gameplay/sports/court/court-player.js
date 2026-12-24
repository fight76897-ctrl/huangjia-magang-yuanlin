// A student who runs with the recorded strides while the arms follow a racket
// or a ball.
import * as T from 'three'
import {student,gaitPhase} from '../../../actors/player/people.js'
import {accessBits,faceShape,natural} from '../../../actors/wardrobe/character-look.js'
import {armReach} from '../../../actors/rig/arm-reach.js'

const {clamp,smoothstep,lerp}=T.MathUtils
const basis=new T.Matrix4()

export function courtPlayer(person,{own=false}={}){
  const {root}=person,model=person.avatar.model,arms=armReach(root,model)
  const chest=model.getObjectByName('Chest'),head=model.getObjectByName('Skull')
  let phase=0,speed=0,forward=1,lateral=0
  // Nobody plays with a school bag on.
  const look=root.getObjectByName('Portrait')?.userData,bag=look?.bag
  if(own&&look)look.bag=4
  return {person,root,model,...arms,chest,head,
    get speed(){return speed},
    // vx, vz in the world. The body keeps facing `heading` and side-steps.
    move(t,dt,vx,vz,heading,{lift=0,vertical=0,twist=0,lean=0,crouch=0}={}){
      const target=Math.hypot(vx,vz);speed=target
      root.rotation.y=-heading
      if(target>.05){
        const f=(vx*Math.sin(heading)-vz*Math.cos(heading))/target,l=(vx*Math.cos(heading)+vz*Math.sin(heading))/target
        forward=f;lateral=l
        if(!lift&&dt>0)phase+=gaitPhase(target*dt,target)
      }
      person.animate(t,phase,target,false,lift,false,false,false,null,{forward,lateral,vertical})
      if(twist)chest.rotateY(twist)
      if(lean)chest.rotateX(lean)
      if(twist)head.rotateY(-twist*.8)
      root.updateMatrixWorld(true)
    },
    dispose(){if(!own)root.removeFromParent();this.fist(0);if(own&&look)look.bag=bag}}
}

// Wrist places and racket directions of a swing, relative to the body. Right
// hand, looking along -Z. The hit itself follows the ball.
const strokes={
  ready:{w:[.20,1.03,-.36],d:[-.30,.62,-.72],twist:0},
  forehand:{back:{w:[.50,1.04,.16],d:[.62,.52,.58],twist:-.55},hit:[.86,.06,-.50],end:{w:[-.10,1.36,-.42],d:[-.78,.60,-.10],twist:.42}},
  backhand:{back:{w:[-.26,1.06,-.10],d:[-.70,.52,.50],twist:.55},hit:[-.84,.06,-.54],end:{w:[.44,1.38,-.32],d:[.72,.66,-.22],twist:-.32}},
  overhead:{back:{w:[.30,1.60,.14],d:[.24,-.62,.74],twist:-.48},hit:[.08,.95,-.30],end:{w:[-.06,.94,-.50],d:[-.42,-.52,-.74],twist:.36}},
  low:{back:{w:[.40,.86,.12],d:[.50,-.50,.70],twist:-.35},hit:[.55,-.72,-.42],end:{w:[.02,1.40,-.44],d:[-.36,.88,-.30],twist:.25}}
}
export function racketArm(player,{length,draw,parent,weight=1}){
  const {root}=player,bat=draw(parent),w=new T.Vector3(),d=new T.Vector3(),ball=new T.Vector3(),pole=new T.Vector3(),from={w:new T.Vector3(),d:new T.Vector3()}
  const free=new T.Vector3(),tmp=new T.Vector3(),face=new T.Vector3()
  let swing=null,twist=0
  from.w.fromArray(strokes.ready.w);from.d.fromArray(strokes.ready.d).normalize()
  const curve=(a,b,u)=>{w.lerpVectors(a.w,b.w,u);d.copy(a.d).lerp(b.d,u).normalize()}
  const at=k=>({w:new T.Vector3().fromArray(k.w),d:new T.Vector3().fromArray(k.d).normalize()})
  return {bat,
    get busy(){return !!swing},get twist(){return twist},
    // Meet `point` (world) in `time` seconds.
    start(point,time){
      ball.copy(point);root.worldToLocal(ball)
      const kind=ball.y>1.72?'overhead':ball.y<.62?'low':ball.x>-.06?'forehand':'backhand'
      swing={kind,age:0,time:Math.max(.05,time),from:{w:w.clone(),d:d.clone()},point:point.clone(),twist}
    },
    get side(){return swing?.kind},
    // Called before the legs move, so the body can turn with the stroke.
    update(dt){
      if(!swing){twist*=Math.exp(-9*dt);return}
      swing.age+=dt
      const k=strokes[swing.kind],lead=swing.time,u=swing.age/lead
      twist=u<.55?lerp(swing.twist,k.back.twist,smoothstep(u,0,.55)):u<1?lerp(k.back.twist,k.back.twist*.12,(u-.55)/.45):
        lerp(k.back.twist*.12,k.end.twist,smoothstep(swing.age-lead,0,.14))*(1-smoothstep(swing.age-lead,.2,.48))
      if(swing.age>lead+.5)swing=null
    },
    solve(offhand){
      const ready=at(strokes.ready)
      if(!swing){w.lerp(ready.w,.18);d.lerp(ready.d,.18).normalize()}
      else{
        const k=strokes[swing.kind],back=at(k.back),end=at(k.end),{age,time:lead}=swing
        ball.copy(swing.point);root.worldToLocal(ball)
        const hit={d:new T.Vector3().fromArray(k.hit).normalize(),w:new T.Vector3()}
        hit.w.copy(ball).addScaledVector(hit.d,-length)
        const u=age/lead
        if(u<.52)curve(swing.from,back,smoothstep(u,0,.52))
        else if(u<1){const v=(u-.52)/.48;curve(back,hit,v*v*(2-v))}
        else if(age-lead<.15)curve(hit,end,Math.sin(Math.PI/2*(age-lead)/.15))
        else curve(end,ready,smoothstep(age-lead,.2,.5))
      }
      root.localToWorld(tmp.copy(w));pole.set(w.x>0?.75:.35,-.85,.45).applyQuaternion(root.quaternion)
      const real=player.reach('R',tmp,pole)
      const aim=face.copy(d).applyQuaternion(root.quaternion).normalize()
      bat.position.copy(real).addScaledVector(aim,.045)
      // The shaft is the X axis of the model. The strings look at the net.
      const side=free.set(0,0,-1).applyQuaternion(root.quaternion);side.addScaledVector(aim,-side.dot(aim)).normalize()
      bat.quaternion.setFromRotationMatrix(basis.makeBasis(aim,tmp.crossVectors(side,aim),side))
      bat.scale.setScalar(weight)
      player.palm('R',aim,player.fore.R)
      if(offhand)offhand()
      else{
        // The other arm balances: up and out as the racket goes back.
        const open=Math.min(1,Math.abs(twist)*1.6)
        root.localToWorld(tmp.set(-.30-.10*open,1.02+.26*open+(swing?.kind==='overhead'&&swing.age<swing.time?.42:0),-.34-.06*open))
        player.reach('L',tmp,pole.set(-.8,-.7,.4).applyQuaternion(root.quaternion))
      }
      player.fist(1)
      bat.updateMatrixWorld(true)
    },
    head(out){return bat.localToWorld(out.set(length-.045,0,0))},
    dispose(){bat.removeFromParent()}}
}
// The opponent keeps the face and the clothes the campus knows them by.
export function rival(scene,from,fallback={}){
  const a=from?.profile?.appearance,look=a?{female:a.female,hair:a.hair,hairTint:natural(a.face),layer:a.layer,lower:a.lower,skin:a.skin,access:accessBits(a.accessories),
    shoe:a.face%4,tint:from.profile.tint,face:a.face}:fallback
  const person=student(scene,look.tint??0xe0703c,0x22475b,true),data=person.root.getObjectByName('Portrait').userData
  data.setGender(!!look.female)
  Object.assign(data,{hair:look.hair??1,layer:look.layer??4,outer:0,lower:look.lower??2,bag:4,access:look.access??0,tint:look.tint??0xe0703c,shoe:look.shoe??3,hairTint:look.hairTint??0,skin:look.skin})
  const face=person.avatar.model.getObjectByName(look.female?'FaceF':'FaceM')
  if(face)faceShape(face,look.face??5)
  return person
}

// After the last point the camera goes to whoever has reason to smile: you with
// both arms up, or your opponent, who has plenty to say about it.
export function curtain(camera){
  const point=new T.Vector3(),pole=new T.Vector3(),eye=new T.Vector3(),aim=new T.Vector3()
  let began=0,last=0,on=false
  return {
    get on(){return on},
    start(){on=true;began=0},stop(){on=false},
    // `extra` places what the right hand holds.
    draw(t,body,x,y,z,heading,won,extra){
      if(!began){began=last=t}
      const dt=clamp(t-last,0,.1),age=t-began,{root,model}=body;last=t
      const bounce=won?.13*Math.abs(Math.sin(age*5.2))*Math.max(0,1-age/3.2):.008*Math.abs(Math.sin(age*13))*(age%4>2.7?1:0)
      root.position.set(x,y+bounce,z)
      body.move(t,dt,0,0,heading,{lean:won?.06:.05,twist:won?0:-.16})
      if(!won)body.head.rotateZ(.10*Math.sin(age*1.6))
      const at=(a,b,c)=>root.localToWorld(point.set(a,b,c)),bend=(a,b,c)=>pole.set(a,b,c).applyQuaternion(root.quaternion)
      if(won){
        const lift=smoothstep(age,0,.3);body.reach('L',at(-.34,1.2+.72*lift,-.16+.03*Math.sin(age*9)),bend(-.8,-.2,.5))
      }else{
        // Come here, no no no, and a good laugh with the hand on the hip.
        const u=age%4,beckon=smoothstep(u,.0,.3)*(1-smoothstep(u,1.3,1.6)),wag=smoothstep(u,1.3,1.6)*(1-smoothstep(u,2.6,2.9))
        const rest=1-beckon-wag,flick=.5-.5*Math.cos(u*11)
        at(-.30*rest-.20*beckon-(.27+.06*Math.sin(u*13))*wag,.98*rest+(1.16+.13*flick)*beckon+1.47*wag,-.06*rest-(.46-.09*flick)*beckon-.34*wag)
        body.reach('L',point,bend(-1,-.55*(1-rest)+.1*rest,.5))
        if(beckon>.5)body.palm('L',bend(-1,0,0),aim.set(0,.55+.45*flick,-.8+.5*flick).applyQuaternion(root.quaternion).normalize())
        if(wag>.5)body.palm('L',bend(1,0,-.2),aim.set(.16*Math.sin(u*13),1,-.1).applyQuaternion(root.quaternion).normalize())
      }
      extra?.(at,bend)
      for(const name of ['FaceM','FaceF']){
        const face=model.getObjectByName(name);if(!face?.visible)continue
        const w=face.morphTargetInfluences,d=face.morphTargetDictionary,laugh=won?.35:age%4>2.7?1:.25
        w[d.Smile]=1;w[d.Open]=laugh*(.16+.16*Math.sin(age*14));w[d.Squint]=.18+.3*laugh;if(!won)w[d.Brow]=.7
      }
      root.updateMatrixWorld(true)
      const narrow=smoothstep(1.2-camera.aspect,0,.7),far=2.45+.35*Math.exp(-age*2)+narrow*.5
      eye.set(x+Math.sin(heading)*far+Math.cos(heading)*.34,y+1.52,z-Math.cos(heading)*far+Math.sin(heading)*.34)
      camera.position.copy(eye);camera.lookAt(aim.set(x,y+1.16-narrow*.12,z))
      const fov=40+narrow*13;if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
    }}
}
