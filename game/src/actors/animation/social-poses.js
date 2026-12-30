import {MathUtils,Quaternion,Vector3} from 'three'
import {part} from '../avatar/avatar-mesh.js'

const {clamp,smoothstep}=MathUtils
const limbs=new WeakMap(),v=()=>new Vector3()
const start=v(),axis=v(),bend=v(),elbow=v(),target=v(),along=v(),up=new Vector3(0,1,0)
const q=new Quaternion(),frame=new Quaternion(),base=new Quaternion(),down=new Quaternion(1,0,0,0)
export const beat=(t,start,end,fade=.48)=>smoothstep(t,start,start+fade)*(1-smoothstep(t,end-fade,end))

export function elbowFor(out,shoulder,wrist,l,r,side,back=0,outward=.48){
  axis.subVectors(wrist,shoulder)
  const d=clamp(axis.length(),.05,l+r-.0001),projection=(l*l+d*d-r*r)/(2*d)
  axis.normalize();bend.set(side*outward,-1,back+.42)
  bend.addScaledVector(axis,-bend.dot(axis)).normalize()
  return out.copy(shoulder).addScaledVector(axis,projection).addScaledVector(bend,Math.sqrt(Math.max(0,l*l-projection*projection)))
}

// Coordinates are relative to the student's feet. Solve to the centre of the palm
// so props stay still as the shoulders move with breathing and conversation.
export function reach(root,side,x,y,z,dx,dy,dz,weight=1,back=0,outward){
  if(weight<=0)return
  if(!limbs.has(root)){
    const arm=k=>['Arm','Forearm','Palm'].map(n=>root.getObjectByName(k+n))
    limbs.set(root,[arm('L'),arm('R')])
  }
  const [arm,fore,palm]=limbs.get(root)[side>0?1:0]
  // Work below the root. Crowd height and width scale independently, so a
  // rotation decomposed from matrixWorld can shift the grasp during a turn.
  start.copy(arm.position);frame.identity()
  for(let b=arm.parent;b!==root;b=b.parent){
    start.multiply(b.scale).applyQuaternion(b.quaternion).add(b.position)
    frame.premultiply(b.quaternion)
  }
  along.set(dx,dy,dz).normalize()
  target.set(x,y,z).addScaledVector(along,-.075)
  elbowFor(elbow,start,target,fore.position.length(),palm.position.length(),side,back,outward)
  function aim(bone,direction){
    // Use the bind twist, with the palm pointing down in the neutral pose.
    q.setFromUnitVectors(up,direction.normalize().negate()).multiply(down)
    bone.quaternion.slerp(base.copy(frame).invert().multiply(q),weight)
    frame.multiply(bone.quaternion)
  }
  aim(arm,axis.subVectors(elbow,start));aim(fore,axis.subVectors(target,elbow));aim(palm,along)
  return palm
}

export function gripProp(root,side,point,slope,curl,weight=1,roll=.44){
  if(weight<=0)return
  const palm=reach(root,side,point.x,point.y,point.z,0,slope,-1,weight)
  // Roll the thumb off the broad face and keep the walk clip's fist out of the prop.
  palm.rotateY(side*roll*weight)
  for(const digit of palm.children){
    if(!digit.isBone)continue
    const angle=side*(digit.name.endsWith('Digit4')?-.25:curl)
    digit.rotation.z=MathUtils.lerp(digit.rotation.z,angle,weight)
  }
}

export function phone(parent){
  const item=part(parent,'SocialPhone',({block,egg})=>{
    block(0x20383f,0,0,0,.084,.165,.014,.006)
    block(0xcde8e3,0,0,.008,.075,.153,.002,.001)
    block(0x348e85,0,.022,.01,.068,.067,.002)
    for(let i=0;i<3;i++)block(0x54857d,-.006,-.024-i*.012,.011,.052,.005,.002)
    for(const x of [-.026,-.006])egg(0x9eb5bf,x,.066,-.008,.008,.008,.002)
  })
  item.name='SocialPhone';return item
}

export function drink(parent){
  const item=part(parent,'SocialDrink',({line})=>{
    line(0xe69a4c,[0,-.078,0],[0,.072,0],.044,.036,14)
    line(0xfffcf3,[0,.072,0],[0,.084,0],.047,.047,14)
    line(0x267567,[0,.084,0],[0,.156,.022],.005)
    line(0xf7e8c6,[0,-.038,0],[0,.014,0],.043,.041,14)
  })
  item.name='SocialDrink';return item
}

export function notebook(parent){
  const book=part(parent,'StudyNotes',({block})=>{
    block(0x286063,0,0,0,.399,.023,.263,.004)
    for(const s of [-1,1]){
      block(0xfff7e3,s*.094,.018,0,.184,.02,.25)
      for(let j=0;j<8;j++)block(j===2?0xf6bf69:0x658185,s*.094,.029,j*.025-.092,.13-j%3*.014,.002,j===2?.014:.004)
    }
  })
  book.name='StudyNotes'
  const page=part(book,'TurningPage',({block})=>{
    block(0xfffbee,.093,0,0,.186,.002,.247)
    for(const s of [-1,1])for(let j=0;j<7;j++)block(j===3?0x45a38d:0x6d787a,.093,s*.0012,j*.026-.085,.14-j%2*.018,.001,.005)
  })
  page.name='TurningPage';page.position.y=.032
  return {book,page}
}

export function studyPose(person,t,index,discuss,desk){
  const {root}=person,skin=person.model?.skin
  if(!skin)return
  const {book,page}=person.notes??=notebook(root)
  const cycle=(t+index*2.65)%10,turn=smoothstep(cycle,3,4.36)
  const h=desk?.823:.87,z=desk?-.487:-.366
  book.visible=true;book.position.set(0,h,z);book.rotation.x=desk?.04:.55
  page.rotation.z=Math.PI*turn
  const head=skin.getObjectByName('Skull'),chest=skin.getObjectByName('Chest')
  const side=index%2?1:-1
  head.rotateX(-.48+.36*discuss+.03*Math.sin(t*2.4));chest.rotateX(-.19+.11*discuss)
  head.rotateY(side*.76*discuss+.085*Math.sin(t*2.3));chest.rotateY(side*.31*discuss)
  reach(root,-1,-.17,h+(desk?.052:-.033),z+.068,.28,-.32,-1,desk?1-discuss*.8:1)
  const flip=beat(cycle,2.68,4.9,.38),angle=page.rotation.z
  const x=.155*Math.cos(angle),y=h+.054+.155*Math.sin(angle)
  reach(root,1,.172+(x-.172)*flip,y,z+.064,-.27,-.31,-1,1-discuss*.82)
  skin.userData.correctClothing?.()
}
