// Takes the phone out of the pocket before the screen comes up, and puts it
// back afterwards. The camera steps round to the front for that moment.
import * as T from 'three'
import {part} from '../../actors/avatar/avatar-mesh.js'
import {armReach} from '../../actors/rig/arm-reach.js'

const {clamp,smoothstep}=T.MathUtils
const slate=({block,line})=>{
  block(0x23433f,0,0,0,.076,.158,.0095,.011);block(0x0b1518,0,0,.0045,.0715,.1535,.002,.0095);block(0x9fe0cf,0,-.004,.0057,.066,.138,.0008,.005)
  block(0xf2b53a,0,.03,.0063,.05,.026,.0006,.004)
  for(let i=0;i<8;i++)block([0xe8623f,0x3f9d8f,0xa07be0,0x59a7c9][i%4],-.0225+.015*(i%4),-.006-.017*(i>>2),.0063,.0105,.0105,.0006,.003)
  line(0x0b1518,[0,.0705,.0055],[0,.0705,.0066],.0022,.0022,12)
  for(const y of [.055,.037])line(0x0c1a18,[-.022,y,-.0045],[-.022,y,-.0075],.0085,.0085,16)
}
export function phoneHand({hero,camera,world,state,scene}){
  const {root}=hero,arms=armReach(root,hero.avatar.model),head=hero.avatar.model.getObjectByName('Skull'),chest=hero.avatar.model.getObjectByName('Chest')
  const at=new T.Vector3(),from=new T.Vector3(),pocket=new T.Vector3(),view=new T.Vector3(),pole=new T.Vector3(),face=new T.Vector3(),fingers=new T.Vector3(),thumb=new T.Vector3()
  const eye=new T.Vector3(),focus=new T.Vector3(),turned=new T.Quaternion(),look=new T.Matrix4(),ray=new T.Ray(),q=new T.Quaternion(),basis=new T.Matrix4(),side=new T.Vector3()
  let prop,on=false,u=0,done=null,clear=1
  const local=(out,x,y,z)=>root.localToWorld(out.set(x,y,z)),along=(out,x,y,z)=>out.set(x,y,z).applyQuaternion(root.quaternion).normalize()
  return {
    get active(){return u>0||on},
    get possible(){return state.mode==='walk'&&!state.pose&&!state.activity&&!state.rest&&!state.seat&&!state.swim&&!state.boat&&!state.air&&!state.fall&&!state.first&&!state.handsBusy&&!state.eating&&!state.lookout&&!state.wheelOpen},
    take(then){on=true;done=then},
    stow(){on=false;done=null},
    drop(){on=false;done=null;u=0;if(prop)prop.visible=false},
    // Right after the student has been animated
    pose(dt){
      u=clamp(u+(on?dt/.68:-dt/.42),0,1)
      if(!u){if(prop)prop.visible=false;return}
      if(!this.possible){this.drop();return}
      prop??=Object.assign(part(scene,'mission:phone',slate),{name:'PlayerPhone'})
      root.updateMatrixWorld(true)
      const down=smoothstep(u,0,.32),rise=smoothstep(u,.40,.96),hold=smoothstep(u,.0,.10)
      chest.rotateY(-.10*rise);head.rotateX(-.30*rise);head.rotateY(-.10*rise);root.updateMatrixWorld(true)
      arms.joint('RPalm',from)
      local(pocket,.205,.905,.035);local(view,.075,1.265,-.37)
      at.lerpVectors(from,pocket,down).lerp(view,rise)
      // A little arc forwards on the way up
      at.addScaledVector(along(side,.4,0,-1),.10*Math.sin(Math.PI*rise))
      arms.reach('R',at,along(pole,.62,-.75,.35),hold)
      along(face,-.06,.42,.90)
      if(rise>0){
        along(fingers,-.30,.88,-.36);thumb.crossVectors(fingers,face).normalize()
        arms.palm('R',thumb,fingers,smoothstep(rise,.05,.5))
      }
      arms.fist(.30*down);prop.visible=down>.92
      if(!prop.visible)return
      arms.joint('RPalm',at)
      const tilt=smoothstep(rise,.05,.6)
      fingers.copy(arms.fore.R).lerp(along(side,-.16,.90,-.42),tilt).normalize();face.addScaledVector(fingers,-face.dot(fingers)).normalize()
      q.setFromRotationMatrix(basis.makeBasis(side.crossVectors(fingers,face),fingers,face))
      prop.quaternion.copy(q);prop.position.copy(at).addScaledVector(fingers,.105).addScaledVector(face,.024)
      if(on&&u===1&&done){const then=done;done=null;then()}
    },
    // Right after the camera has followed the player
    frame(){
      if(!u||state.inside&&state.inside.stairTo)return
      const w=smoothstep(u,.04,.9)*clear
      local(eye,1.02,1.56,-1.72);local(focus,-.62*(innerWidth>innerHeight*1.1?1:0),1.22,.02)
      ray.origin.copy(focus);ray.direction.subVectors(eye,focus);const far=ray.direction.length();ray.direction.normalize()
      const hit=(state.inside?.world||world).rayIntersect(ray)
      clear+=((hit&&hit.distance<far+.2?0:1)-clear)*.25
      if(w<.002)return
      // Walk the camera round the student instead of through him.
      const {x:cx,z:cz}=root.position,a={x:camera.position.x-cx,z:camera.position.z-cz},b={x:eye.x-cx,z:eye.z-cz}
      const start=Math.atan2(a.x,a.z),swing=Math.atan2(Math.sin(Math.atan2(b.x,b.z)-start),Math.cos(Math.atan2(b.x,b.z)-start)),angle=start+swing*w
      const radius=T.MathUtils.lerp(Math.hypot(a.x,a.z),Math.hypot(b.x,b.z),w)
      camera.getWorldDirection(side);side.multiplyScalar(3).add(camera.position).lerp(focus,smoothstep(w,0,.55))
      camera.position.set(cx+Math.sin(angle)*radius,T.MathUtils.lerp(camera.position.y,eye.y,w),cz+Math.cos(angle)*radius)
      turned.setFromRotationMatrix(look.lookAt(camera.position,side,camera.up));camera.quaternion.copy(turned);camera.updateMatrixWorld()
    }}
}
