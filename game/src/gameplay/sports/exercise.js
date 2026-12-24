import * as T from 'three'
import {createElement,ChevronsUp,LogOut} from 'lucide'
import {ground,stadium,trackPoint} from '../../world/map/layout.js'
import {upper,fore} from '../../actors/avatar/avatar-student.js'
import {holdable} from '../../shared/utils/hold.js'
import {speech,lines} from '../../shared/utils/speech.js'
import {pullCheers} from './cheers.js'
import './exercise.css'

const height=2.26,halfWidth=.93,grip=.36,barName='Athletics_PullUpBar'
const {clamp,smoothstep}=T.MathUtils
// Seconds to haul up, to lower, and how long the grip lasts over the bar.
const ascent=.74,descent=.8,grasp=2.5

export function buildExercise(k){
  // Between the west footway and the railing, clear of the central gate.
  const [x,z]=trackPoint(-stadium.radius-1.28,-8),label='引体向上'
  const green=0x17665c,gold=0xffb83e,steel=0xbfcfcd,dark=0x283f43
  k.local(x,z,1,1,1,()=>{
    k.box(dark,0,-.051,0,2.66,.088,2.16,null,false)
    for(let i=-2;i<=2;i++)for(let j=-1;j<=1;j++){
      k.box((i+j)%2?0x426d68:0x487671,i*.52,-.005,j*.7,.511,.01,.69,null,false)
    }
    for(const s of [-1,1]){
      const post=s*halfWidth
      k.cyl(green,post,1.2,0,.064,2.4)
      k.wall(post,0,.16,.16,2.43)
      k.cyl(dark,post,.048,0,.142,.096)
      k.cyl(steel,post,.105,0,.098,.04)
      k.cyl(gold,post,.28,0,.066,.075)
      k.cyl(gold,post,height,0,.083,.115)
      k.cyl(dark,post,2.4,0,.074,.054)
      k.orb(steel,post,height,-.084,.016,.016,.011)
      k.cyl(dark,s*grip,height,0,.022,.23,[0,0,Math.PI/2])
      for(const d of [-1,1])k.cyl(gold,s*grip+d*.118,height,0,.023,.014,[0,0,Math.PI/2])
    }
    const bar=new T.CylinderGeometry(.017,.017,2*halfWidth,16).rotateZ(Math.PI/2)
    k.mesh(bar,new T.MeshStandardMaterial({color:steel,roughness:.38,metalness:.28}),0,height,0).name=barName
    k.wall(0,0,2*halfWidth,.04,.04,height-.02)
    k.box(green,halfWidth,1.48,-.084,.42,.165,.042)
    k.sign(label,halfWidth,1.48,-.107,.4,.145,Math.PI,true)
  },stadium.yaw-Math.PI/2,'Athletics_Exercise',ground(x,z))
  return {x,z,label}
}

function pullUp(hero,bar){
  const {root}=hero,get=name=>root.getObjectByName(name),body=get('Torso'),head=get('Head')
  const axis=new T.Vector3(),toward=new T.Vector3(),pole=new T.Vector3(),basis=new T.Matrix4()
  const inverse=new T.Quaternion(),acos=n=>Math.acos(clamp(n,-1,1))
  const limbs=['Left','Right'].map((prefix,i)=>{
    const side=i*2-1,at=name=>get(prefix+name)
    const target=root.worldToLocal(bar.localToWorld(new T.Vector3(side*grip,0,0)))
    return {side,target,arm:at('Shoulder'),elbow:at('Elbow'),hand:at('Hand'),
      hip:at('Hip'),knee:at('Knee'),foot:at('Foot')}
  })
  return (t,lift)=>{
    // The seated animation supplies the closed palms and resets other accessories.
    hero.animate(t,0,0,false,0,false,false,true)
    const sway=.013*Math.sin(t*2.3)*(1-lift),back=.08+.12*lift+sway
    const y=limbs[0].target.y-1.043+.548*lift
    body.position.set(0,y,back);body.rotation.set(.032+.06*lift,0,0)
    head.rotation.set(.14-.17*lift,0,0)
    inverse.copy(body.quaternion).invert()
    for(const {side,target,arm,elbow,hand,hip,knee,foot} of limbs){
      hip.position.set(hip.position.x,y+.01,back)
      hip.rotation.x=.16+.22*lift-sway
      knee.rotation.x=-.65-.41*lift+side*.067
      foot.rotation.x=.21+.13*lift
      // Solve both links in torso space, bending the elbows down and out.
      toward.copy(target).sub(body.position).applyQuaternion(inverse).sub(arm.position).negate()
      const d=toward.length()
      toward.normalize();pole.set(side*.8,-1,.82)
      axis.crossVectors(toward,pole).normalize();pole.crossVectors(axis,toward)
      arm.quaternion.setFromRotationMatrix(basis.makeBasis(axis,toward,pole))
      arm.rotateX(-acos((d*d+upper*upper-fore*fore)/(2*d*upper)))
      elbow.rotation.x=acos((d*d-upper*upper-fore*fore)/(2*upper*fore))
      hand.quaternion.copy(body.quaternion).multiply(arm.quaternion).multiply(elbow.quaternion).invert()
      hand.rotateX(-2.87)
    }
  }
}

export function exerciseSession({state,scene,hero,camera,finish,chime},point){
  const {root}=hero,bar=scene.getObjectByName(barName)
  const saved={position:root.position.clone(),rotation:root.rotation.clone(),visible:root.visible,
    camera:camera.position.clone(),view:camera.quaternion.clone(),fov:camera.fov}
  root.position.set(point.x,ground(point.x,point.z),point.z)
  root.quaternion.copy(bar.quaternion);root.visible=true
  const pose=pullUp(hero,bar),focus=root.localToWorld(new T.Vector3(0,1.34,0))
  const game=document.createElement('section')
  game.id='exerciseGame';game.setAttribute('aria-label',point.label)
  game.innerHTML=`<div class="ex-count"><h2></h2><span role="status"><b>0</b> 次</span></div>
    <button type="button" class="ex-exit">退出</button>
    <button type="button" class="ex-pull"><span>按住引体</span></button>`
  const find=s=>game.querySelector(s),button=find('.ex-pull'),exit=find('.ex-exit')
  const count=find('b'),label=find('.ex-pull span')
  find('h2').textContent=point.label
  button.prepend(createElement(ChevronsUp));exit.prepend(createElement(LogOut))
  document.body.append(game)
  // A pull counts once the chin has cleared the bar and the arms are straight again.
  let lift=0,holding=false,topped=false,atTop=0,slipped=0,reps=0,lastTime=0,disposed=false
  const say=text=>{if(label.textContent!==text)label.textContent=text}
  const talk=speech(game),pick=lines(),head=root.getObjectByName('Head')
  function frame(){
    const span=Math.max(innerHeight<520?4.05:3.46,2.61/camera.aspect)
    camera.position.set(1.32,1.58,-3.73).applyQuaternion(root.quaternion).add(root.position)
    camera.lookAt(focus)
    camera.fov=T.MathUtils.radToDeg(2*Math.atan(span/(2*camera.position.distanceTo(focus))))
    camera.updateProjectionMatrix()
  }
  function press(){
    if(disposed||state.paused||holding)return
    holding=true;atTop=slipped=0
  }
  function release(){holding=false}
  function update(t,dt){
    if(disposed||state.paused)return
    lastTime=t;slipped=Math.max(0,slipped-dt)
    lift=clamp(lift+(holding?dt/ascent:-dt/descent),0,1)
    if(holding&&lift===1){
      topped=true
      if((atTop+=dt)>=grasp){holding=false;slipped=1.2;talk.say(pick(pullCheers.slip));chime?.(220,.11,.05,120)}
    }else if(!holding&&lift===0&&topped){
      topped=false;count.textContent=++reps
      if(reps===5||reps===10)talk.say(reps===5?pullCheers.five:pullCheers.ten,2.6)
      else if(reps%2||reps>10)talk.say(pick(pullCheers.rep))
      chime?.(523,.14,.055,784)
    }
    say(holding?lift<1?'拉到顶…':'松手下放':slipped?'手滑了':'按住引体')
    pose(t,smoothstep(lift,0,1))
    talk.follow(dt,camera,head)
  }
  function dispose(){
    if(disposed)return
    disposed=true;window.removeEventListener('resize',frame);unhold()
    exit.onclick=null;game.remove()
    root.position.copy(saved.position);root.rotation.copy(saved.rotation);root.visible=saved.visible
    hero.animate(lastTime,0,0,false,0)
    camera.position.copy(saved.camera);camera.quaternion.copy(saved.view);camera.fov=saved.fov
    camera.updateProjectionMatrix()
  }
  const unhold=holdable(button,press,release)
  exit.onclick=()=>finish()
  window.addEventListener('resize',frame)
  frame();pose(0,0)
  return {update,press,release,dispose}
}
