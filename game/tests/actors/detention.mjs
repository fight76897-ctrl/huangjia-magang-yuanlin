import assert from 'node:assert/strict'
import {Matrix4,Ray,Scene,Vector3} from 'three'
import {student,prepareAvatar,gaitPhase} from '../../src/actors/player/people.js'
import {ambientPerson} from '../../src/actors/npc/named-actors.js'
import {detentionPose} from '../../src/actors/animation/detention.js'

await prepareAvatar()
const scene=new Scene(),hero=student(scene,0xfffbef,0x244357,true),model=hero.avatar.model
const look=hero.root.getObjectByName('Portrait').userData
const officers=[0,1].map(i=>ambientPerson(scene,'Officer',i,0x254870,true))
const position=b=>b.getWorldPosition(new Vector3())
const local=(skin,name,offset=new Vector3())=>skin.worldToLocal(skin.getObjectByName(name).localToWorld(offset))
const pad=(skin,side)=>local(skin,side+'Palm',new Vector3(0,.075,0))
const axis=(skin,name,v)=>local(skin,name,v).sub(local(skin,name)).normalize()
const facing=(skin,name)=>axis(skin,name,new Vector3(0,0,-1))
const bones=skin=>skin.getObjectByName('FaceM').skeleton.bones
const capture=objects=>objects.map(o=>[o,o.position.clone(),o.quaternion.clone(),o.scale.clone()])
function unchanged(snapshot){
  for(const [o,p,q,s] of snapshot)assert(o.position.equals(p)&&o.quaternion.equals(q)&&o.scale.equals(s),o.name+' changed')
}

// Cast from behind the right upper arm through the actual posed fingers and
// sleeve. A negative separation means a hand vertex is inside the cloth.
function contact(skin){
  const arm=model.getObjectByName('RArm'),inverse=arm.matrixWorld.clone().invert()
  const shirt=model.getObjectsByProperty('isSkinnedMesh',true).find(m=>m.visible&&/^(Student|Layer)/.test(m.name))
  const hand=skin.getObjectByName(skin.getObjectByName('HandsM').visible?'HandsM':'HandsF')
  const toArm=mesh=>new Matrix4().multiplyMatrices(inverse,mesh.matrixWorld)
  const shirtFrame=toArm(shirt),handFrame=toArm(hand),points=[],triangles=[]
  const {index,attributes:{position:p}}=shirt.geometry
  for(let i=0;i<p.count;i++){
    if(p.getX(i)<.035||p.getY(i)<1.015)continue
    points[i]=shirt.getVertexPosition(i,new Vector3()).applyMatrix4(shirtFrame)
  }
  for(let i=0;i<index.count;i+=3){
    const a=points[index.getX(i)],b=points[index.getX(i+1)],c=points[index.getX(i+2)]
    if(a&&b&&c&&Math.min(a.z,b.z,c.z)<-.03&&Math.min(a.y,b.y,c.y)<.2)triangles.push([a,b,c])
  }
  const ray=new Ray(new Vector3(),new Vector3(0,0,1)),hit=new Vector3(),v=new Vector3()
  const joints=hand.geometry.attributes.skinIndex
  let distance=Infinity
  for(let i=0;i<joints.count;i++){
    if(!/^L(Palm|Digit)/.test(hand.skeleton.bones[joints.getX(i)].name))continue
    hand.getVertexPosition(i,v).applyMatrix4(handFrame)
    ray.origin.set(v.x,v.y,-.3)
    for(const [a,b,c] of triangles){
      if(ray.intersectTriangle(a,b,c,false,hit))distance=Math.min(distance,hit.z-v.z)
    }
  }
  assert(Number.isFinite(distance),shirt.name+' missing contact')
  return distance
}

let frames=0,contacts=0,closest=Infinity,farthest=-Infinity
function checkContact(skin){
  const gap=contact(skin)
  contacts++;closest=Math.min(closest,gap);farthest=Math.max(farthest,gap)
}
for(const female of [false,true])for(const officer of officers)for(const fps of [30,60,120]){
  look.setGender(female);look.bag=fps===120?4:0;look.layer=fps===30?0:fps===60?2:5;look.outer=0
  hero.avatar.reset()
  function frame(time,weights,speed=0,short=false){
    const phase=gaitPhase(time*speed,speed)
    hero.root.position.set(24+Math.sin(time)*.5,1.25,-381-speed*time)
    hero.root.rotation.y=1.47+.18*Math.sin(time)
    officer.root.quaternion.copy(hero.root.quaternion)
    officer.root.position.set(.63,0,.18).applyQuaternion(hero.root.quaternion).add(hero.root.position)
    if(short)hero.animate(time,phase,speed,false,0)
    else hero.animate(time,phase,speed,false,0,false,false,false,null,{})
    officer.speed=speed;officer.phase=phase+1.5;officer.pose(time,'guard',1)
    const skin=officer.model.skin
    const fixed=capture([hero.root,officer.root,...[model,skin].flatMap(m=>bones(m).filter(b=>/Pelvis|Thigh|Shin|Ankle|Toe/.test(b.name)))])
    const neutral=Object.values(weights).every(w=>!w)?capture([...bones(model),...bones(skin)]):null
    detentionPose(hero,officer,{...weights,time})
    unchanged(fixed);if(neutral)unchanged(neutral)
    scene.updateMatrixWorld(true)
    const rendered=capture([...bones(model),...bones(skin)])
    scene.updateMatrixWorld(true);unchanged(rendered)
    for(const [b] of rendered)assert(b.matrixWorld.elements.every(Number.isFinite),b.name)
    frames++
    return skin
  }
  frame(0,{})
  for(const short of [false,true]){
    frame(.1,{},0,short)
    const resting=pad(model,'R')
    const skin=frame(.1,{stop:1,hands:1},0,short)
    for(const [m,side] of [[model,'L'],[model,'R'],[skin,'R']]){
      const p=pad(m,side),sign=side==='R'?1:-1
      assert(p.y>(m===model?1.68:1.5)&&p.z<(m===model?-.17:-.48))
      assert(axis(m,side+'Palm',new Vector3(-sign,0,0)).z<-.95,'Palm turned away')
      assert(axis(m,side+'Palm',new Vector3(0,1,0)).y>.95)
    }
    assert(pad(skin,'L').y<1.16,'Stop must be one-handed')
    frame(.1,{hold:1},0,short)
    assert(facing(model,'Skull').y<-.2)
    for(const side of ['L','R'])assert(pad(model,side).z<-.29)
    frame(.1,{},0,short)
    assert(pad(model,'R').distanceTo(resting)<.0001,'Arm did not return to idle')
  }
  let last,low=Infinity,high=-Infinity,nod=0,lift=-1,ankleLow=Infinity,ankleHigh=-Infinity
  for(let i=0;i<=fps*4;i++){
    const t=i/fps,hold=Math.min(1,t*3,(4-t)*3),skin=frame(1+t,{hold},1.52)
    const hand=position(skin.getObjectByName('LPalm'))
    if(last)assert(hand.distanceTo(last)*fps<6,'Hand jumped between frames')
    last=hand
    const ankle=local(model,'LAnkle').y
    ankleLow=Math.min(ankleLow,ankle);ankleHigh=Math.max(ankleHigh,ankle)
    if(hold!==1)continue
    const a=pad(model,'L'),b=pad(model,'R')
    assert(a.x<0&&b.x>0&&a.distanceTo(b)<.19&&a.y<1.14&&b.y<1.14&&a.z<-.3&&b.z<-.3)
    assert(facing(model,'Skull').y<-.12)
    const sleeve=model.getObjectByName('RArm').worldToLocal(skin.localToWorld(pad(skin,'L')))
    assert(sleeve.y>.06&&sleeve.y<.18&&Math.hypot(sleeve.x,sleeve.z)<.13)
    if(i%(fps/2)===0)checkContact(skin)
  }
  assert(ankleHigh-ankleLow>.025,'Lower body stopped walking')
  for(let i=0;i<=fps;i++){
    const skin=frame(6+i/fps,{release:1}),p=pad(skin,'R'),tilt=facing(model,'Skull').y
    assert(p.y>1.6&&p.z<-.18)
    low=Math.min(low,p.x);high=Math.max(high,p.x);nod=Math.min(nod,tilt);lift=Math.max(lift,tilt)
  }
  assert(high-low>.18&&nod<-.26&&lift-nod>.19,'Wave or nod missing')
  frame(7.1,{stop:0,hands:0,hold:0,release:0})
  if(fps===60)for(const short of [false,true])for(let i=0;i<13;i++){
    look.layer=i%8;look.outer=Math.max(0,i-7);look.bag=i%2?0:4
    checkContact(frame(8+i*.167,{hold:1},1.54,short))
  }
}
console.log({frames,contacts,closestMm:closest*1000,farthestMm:farthest*1000})
// Eleven garments with different folds share one grip: within a centimetre of the cloth.
assert(closest>-.008&&farthest<.011,'Sleeve contact out of tolerance')
