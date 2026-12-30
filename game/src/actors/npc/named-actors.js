import {Group,Vector3,TorusGeometry,MathUtils} from 'three'
import {npcStudent} from '../animation/npc-motion.js'
import {gripProp,reach} from '../animation/social-poses.js'
import {part} from '../avatar/avatar-mesh.js'
import {accessories} from '../wardrobe/avatar-gear.js'
import {bank,market,seven} from '../../gameplay/shopping/commerce-catalog.js'

const {sin,cos,PI}=Math
const props={
  notes({block}){
    block(0x376c73,.083,.09,.045,.187,.247,.038,.005)
    block(0xfff6db,.092,.09,.045,.176,.238,.032)
    block(0xf6e4b3,.087,.135,.025,.124,.048,.004)
    block(0xeca850,.137,-.033,.03,.017,.038,.003)
  },
  tea({line}){
    line(0xad7443,[0,.086,.072],[0,.083,-.068],.039,.031,16)
    line(0xfaf3de,[0,.085,.036],[0,.084,-.014],.039,.035,16)
    line(0x284350,[0,.083,-.068],[0,.083,-.079],.042,.042,16)
    line(0xefddc9,[0,.083,-.079],[.018,.083,-.151],.004)
  },
  camera({block,line}){
    block(0x243642,.038,.073,0,.145,.063,.094,.009)
    block(0xc9c6bf,.038,.073,-.04,.141,.059,.017,.003)
    line(0x172229,[.045,.095,.006],[.045,.169,.006],.041,.039,16)
    line(0x4f7883,[.045,.169,.006],[.045,.171,.006],.033,.033,16)
  },
  chips({egg,block,line}){
    // A bag of crisps with the top torn open
    egg(0xe8452f,.052,.066,.0,.031,.098,.066);block(0xffd257,.079,.07,0,.006,.062,.075,.003);block(0xb52d1f,.052,-.026,0,.014,.016,.12,.003)
    for(const [y,z] of [[.150,-.032],[.158,.004],[.149,.034],[.140,.014]])egg(0xf6cf73,.052,y,z,.012,.017,.02)
    line(0xb52d1f,[.052,.145,-.058],[.052,.150,.058],.012,.012,8)
  },
  sausage({line,egg}){
    line(0xd9b98a,[.05,-.045,0],[.05,.10,0],.0035,.0035,8);line(0xb4502f,[.05,.055,0],[.05,.195,0],.021,.021,14)
    egg(0xb4502f,.05,.195,0,.021,.021,.021);for(let i=0;i<4;i++)line(0x6e2b1c,[.066,.08+i*.03,-.014],[.066,.092+i*.03,.014],.003,.003,6)
  },
  bun({egg,block}){
    egg(0xfff6e6,.058,.085,0,.05,.045,.05);for(let i=0;i<8;i++){const a=i*PI/4;egg(0xf0e2ca,.058+.02*cos(a),.118,.02*sin(a),.011,.012,.011)}
    block(0xf3efe2,.058,.045,0,.09,.03,.09,.01)
  },
  dribble({egg,add}){
    egg(0xd77535,0,0,0,.115,.115,.115)
    for(const rot of [[0,0,0],[PI/2,0,0],[0,PI/2,0]])add(0x563222,new TorusGeometry(.115,.003,5,32),new Vector3(),rot)
  },
  repair({line,block}){
    line(0x707f87,[0,.09,.078],[0,.09,-.15],.012)
    block(0xa5b2b7,0,.09,-.153,.067,.019,.025,.006)
    for(const s of [-1,1])block(0x9eaaaf,s*.027,.09,-.175,.015,.02,.041,.005)
  }
}
// What Xiao Qiu is eating changes with the minute. It is never nothing.
const snacks=['chips','sausage','tea','bun']
const held={notes:'notes',read:'notes',brief:'notes',check:'notes',tea:'tea',camera:'camera',repair:'repair',dribble:'dribble'}

// Socket offsets in LPalm space. +X is the gripping side, +Y points to the fingers.
function grip(item,prop,female){
  if(prop==='notes'){
    item.position.set(.061,.049,-.055);item.rotation.x=.35
  }else if(prop==='tea'){
    item.position.set(.087,.025,-.011);item.rotation.set(.13,PI,0)
  }else if(prop==='chips'||prop==='sausage'||prop==='bun'){
    item.position.set(prop==='chips'?.012:.022,.045,-.028);item.rotation.set(-1.15,0,0)
  }else if(prop==='camera'){
    item.position.set(female?.167:.160,-.002,female?.033:.036);item.rotation.set(-.58,PI,0)
  }else if(prop==='repair'){
    item.position.set(.029,-.005,.009);item.rotation.set(-.1,PI,0)
  }
}

export function modelFor(person){
  const skin=npcStudent()
  if(!skin)return
  const {root,profile,seed}=person,{appearance}=profile
  const style=appearance.face*12+appearance.hair*2+Number(appearance.female)
  const actor={id:profile.id,style,appearance,look:0,posePhase:0,speed:0,carry:-1}
  root.add(skin.root)
  const at=name=>skin.root.getObjectByName(name)
  const chest=at('Chest'),head=at('Skull'),left=at('LForearm'),right=at('RForearm'),upper=at('RArm'),lArm=at('LArm'),palm=at('LPalm')
  const origin=new Vector3(),digits=palm.children.filter(o=>o.isBone)
  let item,umbrella,detail=1,greeting=-10,talking=-10,lastCarry=-Infinity,still=0
  const cache=new Map()
  function update(t,activity,wet){
    const {range,speed}=person,k=t+seed,beat=sin(k*2.7),pulse=sin(k*1.24),idle=1-MathUtils.smoothstep(speed,.02,.85)
    actor.down=!!person.down;actor.fell=person.fell;actor.flight=person.down?person.flight:null
    if(actor.down){wet=false;activity='impact';greeting=talking=-10}
    if(person.greet){greeting=t;person.greet=false}
    if(person.talking){talking=t;person.talking=false}
    actor.alarm=person.alarm??0
    actor.speed=speed;actor.range=range;actor.posePhase=person.phase;actor.seat=!!person.seated
    actor.sitting=person.sitting
    actor.umbrella=wet;actor.chat=t-talking<2&&!wet&&activity!=='portrait'&&t-greeting>=1.6
    const elapsed=t-greeting<1.6?t-greeting:activity==='welcome'?k%8:Infinity
    actor.wave=!wet&&!actor.down&&!actor.seat&&activity!=='portrait'&&elapsed>=0&&elapsed<1.6?elapsed/1.6:null
    actor.look=activity==='portrait'?0:range<2.75?.035*pulse:(activity==='guard'||activity==='patrol'?.39:.17)*sin(k*.91)
    const prop=actor.seat?null:activity==='snack'?snacks[Math.floor(k/47)%snacks.length]:held[activity]
    actor.carry=prop&&prop!=='dribble'?1:-1
    detail=range<(detail===0?9:8)?0:1
    const close=!detail
    skin.update(actor,t,profile.tint,detail,root,person.floor)
    actor.flight=null
    if(wet&&!umbrella){
      const rain=accessories(root,false,appearance.face)
      rain.shade.removeFromParent();umbrella=rain.umbrella;umbrella.position.set(.29,2.07,-.28)
    }
    if(umbrella)umbrella.visible=wet
    if(item)item.visible=false
    if(prop&&range<24){
      if(!cache.has(prop)){
        const mesh=part(prop==='dribble'?root:palm,'resident-'+prop,props[prop])
        grip(mesh,prop,appearance.female)
        mesh.name='ResidentProp_'+prop;cache.set(prop,mesh)
      }
      item=cache.get(prop);item.visible=true
      if(prop==='dribble'){
        const bounce=Math.abs(sin(k*5.1))
        item.position.set(-.36,.121+.63*bounce,-.19);item.rotation.x=k*2.1
        if(close){left.rotateX(.14+.42*bounce);lArm.rotateX(.24)}
      }else carry(prop,activity,t,beat,pulse,idle)
    }
    if(actor.down)return
    if(close)gesture(t,activity,wet,k,beat,pulse,idle)
    if(wet){
      // Solve after torso gestures. The simpler hand has no corrective finger morphs.
      skin.root.worldToLocal(umbrella.localToWorld(origin.set(.046,-.802,0)))
      gripProp(skin.root,1,origin,.6,close?.52:.3,1,.31)
    }
    if(close)skin.root.userData.correctClothing?.()
  }
  // Keep the carrying elbow outside the coat as the greeting turns the shoulders.
  function hold(x,y,z,slope,back=0){
    reach(skin.root,-1,x,y,z,0,slope,-1,1,back,3)
  }
  function carry(prop,activity,t,beat,pulse,idle){
    // Follow the animated chest in model space, including on interpolated LOD frames.
    const {x,y,z}=skin.root.worldToLocal(chest.getWorldPosition(origin))
    const dt=t-lastCarry
    still=dt<0||dt>.25?idle:MathUtils.damp(still,idle,7,dt)
    lastCarry=t
    const lift=Math.max(0,cos((t+seed)*1.23))**2*still
    // The mid-distance mesh has digit bones but no corrective finger morphs.
    let curl=detail?(appearance.female?.19:.125):.4,thumb=.45
    if(prop==='notes'){
      const raise=activity==='read'?.116:activity==='brief'?0:.06
      hold(x-.191,y-.025+raise+.012*pulse,z-.36,.58,-.64)
    }else if(prop==='tea'||activity==='snack'){
      hold(x-.21+.14*lift,y+.01+.215*lift,z-.38+.095*lift,-.13+.85*lift,-.85)
      curl=detail?.26:.52;thumb=.77
    }else if(prop==='camera'){
      hold(x-.202+.097*lift,y+.038+.4*lift,z-.37+.079*lift,.52+.155*lift,-.55)
      head.rotateX(.16*lift);curl=detail?.36:.64
    }else{
      hold(x-.198,y-.018+.033*beat,z-.355-.024*pulse,.29)
      curl=detail?.12:.58
    }
    for(const digit of digits)digit.rotation.set(0,0,digit.name==='LDigit4'?-thumb:-curl)
  }
  function gesture(t,activity,wet,k,beat,pulse,idle){
    if(actor.seat){
      const bite=activity==='dining'?Math.max(0,sin(k*1.53))**3:0
      const study=activity==='class'?.26*Math.max(0,sin(k*.76)):0
      head.rotateX(-.16+.04*beat+study-.14*bite)
      head.rotateY((activity==='roommate'?.28:.065)*pulse)
      right.rotateX(.06*beat+1.12*bite)
    }
    else if(activity==='read'||activity==='check'||activity==='notes'){
      head.rotateX(-.13*idle);head.rotateY(.12)
    }else if(activity==='watch'){chest.rotateX(-.17*idle);head.rotateX(-.24+.08*beat)}
    else if(activity==='listen'){head.rotateZ(.06);head.rotateX(.09*Math.max(0,beat))}
    else if(activity==='timer'||activity==='repair'){
      if(activity==='timer')left.rotateX(.59+.08*beat)
      head.rotateX(-.17)
    }
    if(wet||activity==='portrait')return
    if(actor.wave!=null||actor.chat&&actor.carry<0)return
    if(t-greeting<1.6||activity==='welcome'&&k%8<1.6){
      const u=t-greeting<1.6?t-greeting:k%8,up=Math.min(1,u*3,(1.6-u)*3)
      upper.rotateZ(-up*.67);upper.rotateX(up*.75);right.rotateX(up*1.58);right.rotateZ(up*.17*sin(11*u))
    }else if(activity==='dance'||activity==='beat'){
      const q=activity==='dance'?1:.32
      chest.rotateY(q*.24*beat);upper.rotateZ(-q*(.88+.62*beat));right.rotateX(q*(.66+.32*cos(k*2.7)))
      lArm.rotateZ(q*(.88-.62*beat));left.rotateX(q*(.66-.32*cos(k*2.7)))
    }else if(activity==='teach'||activity==='brief'||activity==='serve'){
      upper.rotateX(.29+.23*pulse);right.rotateX(.79+.22*beat);upper.rotateZ(activity==='teach'?-.33:-.16)
    }else if(activity==='stock'||activity==='scan'||activity==='repair'){
      head.rotateX(-.19);upper.rotateX(.29+.16*beat);right.rotateX(.6+.22*pulse)
    }else if(activity==='stretch'){
      upper.rotateZ(-.64-.46*pulse);lArm.rotateZ(.64+.46*pulse)
    }else if(activity==='guard'){right.rotateX(.32);head.rotateX(.06*pulse)}
  }
  return {update,skin:skin.root}
}

// Room seats, shoppers and patrols share the resident rig without entering
// the named encounter log. Headless layout tests may run before the GLB loads.
export function ambientPerson(scene,name,index,tint,guard=false){
  const root=new Group(),face=index+23
  root.name=name;scene.add(root)
  const appearance={female:guard?index===1:!!(index%2),hair:(index*5+1)%6,face,
    age:guard?39+index*5:19+index%6,skin:[0xf3d0ba,0xebc2a6,0xf8dac9,0xe0b08f][index%4],
    layer:guard?2:[1,2,6,3][index%4],lower:index%2,bag:null,
    accessories:guard?['cap','badge']:index%3?['watch']:['glasses']}
  if(guard)appearance.design=0
  const person={root,profile:{id:name+index,tint,appearance},phase:index,seed:face*.819,speed:0,range:0}
  function pose(t,activity,range,wet=false){
    person.range=range
    person.model??=modelFor(person)
    person.model?.update(t,activity,wet)
  }
  person.pose=pose
  return person
}

// Keep the original host object as the target of proximity, story and photo
// callbacks. Only replace its rendered body once the shared GLB is available.
const hosts=new WeakMap()
function assignment(h){
  if(h.room===market)return ['clerk',false,25,0x14827b,0,'scan']
  if(h.room===bank)return ['bank',true,31,0x435a7a,2,'brief']
  if(/舞房|社团|主球场|4102 教室|四楼赠书/.test(h.room))return ['club',true,21,0xe88b58,4,'listen']
  if(h.site.type==='food')return ['dining',false,44,0xc27f53,0,'serve']
  if(/教师|管理中心/.test(h.room)||['staff','office'].includes(h.site.type))return ['teacher',false,43,0x7896a5,2,'teach']
  if(h.site.type==='lab'||h.site.type==='clinic')return ['lab',true,36,0xf2f7f8,5,'brief']
  if(h.site.type==='library')return ['library',false,34,0x448176,2,'notes']
  return ['guide',true,21,0x74aaa6,1,'listen']
}
export function updateHost(host,state,t){
  const {root}=host,h=state.inside
  if(h.room===seven&&root.name==='Shopkeeper')return
  let data=hosts.get(root)
  if(!data||data.site!==h.site.id||data.room!==h.room){
    const [role,female,age,tint,layer,action]=assignment(h)
    if(!data||data.role!==role){
      const appearance={female,hair:age%6,layer,lower:1,...role==='club'?{}:{design:0},bag:null,skin:0xf0cab2,face:age%16,age,build:age>38?1.06:1,accessories:age>25?['badge']:[]}
      if(!data)data={original:root.children.slice(),roles:new Map()}
      if(!data.roles.has(role)){
        const actor={root,profile:{appearance,id:'host-'+role,tint},phase:0,seed:age,speed:0}
        const model=modelFor(actor)
        if(!model)return
        model.skin.name='RoomHost_'+role
        model.skin.scale.setScalar(female?.94:1)
        for(const child of data.original)child.visible=false
        data.roles.set(role,{actor,model})
      }
      data.model?.skin.removeFromParent()
      Object.assign(data,data.roles.get(role),{role,action});hosts.set(root,data)
      if(!data.model.skin.parent)root.add(data.model.skin)
    }
    data.site=h.site.id;data.room=h.room
  }
  data.actor.range=root.position.distanceTo(state.pos)
  data.actor.down=host.down;data.actor.flight=host.flight;data.actor.fell=host.fell
  const demo=h.site.id===20&&h.room==='2F 局解实验室'
  const activity=demo?(t%12<6?'teach':'check'):data.action
  host.activity=activity
  data.model.update(t,activity,false)
  data.actor.flight=null
}
