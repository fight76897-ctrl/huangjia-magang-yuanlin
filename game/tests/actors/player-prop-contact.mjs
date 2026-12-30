import assert from 'node:assert/strict'
import {MathUtils,Matrix4,Scene,Vector3} from 'three'
import {prepareAvatar,student,gaitPhase} from '../../src/actors/player/people.js'
import {commerceProps} from '../../src/gameplay/shopping/commerce-props.js'
import {items,market} from '../../src/gameplay/shopping/commerce-catalog.js'

await prepareAvatar()
const {abs,hypot,max,min,cos,sin}=Math
const point=new Vector3(),matrix=new Matrix4()
// Distances to the solids in prop space, in metres. Negative means inside.
const box=(x,y,z,a,b,c)=>max(abs(x)-a,abs(y)-b,abs(z)-c)
const shapes={
  Umbrella:(x,y,z)=>max(hypot(x,z)-.013,abs(y+.802)-.142),
  basket:(x,y,z)=>max(hypot(x,y)-.015,abs(z)-.078),
  rim:(x,y,z)=>box(x,y+.239,z,.142,.0675,.196),
  racket:(x,y,z)=>max(hypot(x,z)-.017,-.083-y,y-.094),
  ball:(x,y,z)=>hypot(x,y,z)-.121,
  cash:(x,y,z)=>box(x,y,z,.0835,.0095,.0415),
  pens:(x,y,z)=>max(hypot(x,z)-.007,-.041-y,y-.105),
  PosePhone:(x,y,z)=>box(x,y,z-.0015,.0395,.0785,.0085),
  PoseBottle:(x,y,z)=>max(hypot(x,z)-.035+.021*MathUtils.clamp((y-.042)/.031,0,1),-.125-y,y-.095),
  PoseBook(x,y,z){
    const u=abs(x)-.084,c=cos(.18),s=sin(.18)
    return min(box(c*u+s*z,y,c*z-s*u,.0875,.113,.009),
      box(c*u+s*(z-.014),y,c*(z-.014)-s*u,.0825,.1075,.0095))
  }
}
let samples=0,worst=0,gap=0,clearance=Infinity
for(const sex of ['M','F']){
  const hero=student(new Scene(),0xfffbef,0x244357,true),{root}=hero,at=name=>root.getObjectByName(name)
  const look=at('Portrait').userData,state={mode:'walk',inside:{room:market}},carts={[market]:{}}
  const props=commerceProps(state,{chime(){},event(){}},carts)
  // The same saved skirt selection resolves to casual trousers on the male template.
  const bottom=at(sex==='F'?'PleatsF':'CasualM')
  let bottomGap=Infinity,bottomTime
  look.setGender(sex==='F');root.position.set(12,1.5,-33);root.rotation.y=2.4
  let t=0,phase=0
  function tick(speed=0,dt=1/60,rain=false){
    t+=dt;phase+=gaitPhase(speed*dt,speed)
    hero.animate(t,phase,speed,false,0,false,rain,false,null,{pose:state.pose,forceRig:state.handsBusy})
    props.tick(t,dt,hero)
    root.updateMatrixWorld(true)
  }
  function check(name,sides,settled=true){
    const prop=at(name.startsWith('Pose')||name==='Umbrella'?name:'Commerce '+(name==='rim'?'basket':name))
    const label=`${sex} ${name} at ${t.toFixed(3)}`
    if(!settled&&(!prop?.visible||prop.scale.x<.01))return
    assert(prop?.visible&&(!settled||prop.scale.x>.999),label+' missing')
    const inverse=prop.matrixWorld.clone().invert(),scale=prop.getWorldScale(point).x
    const distance=shapes[name],nearest={L:Infinity,R:Infinity}
    const grip=settled&&['PosePhone','PoseBook','PoseBottle'].includes(name)?{}:null
    const face=name==='PoseBottle'||name==='PosePhone'&&state.pose==='call'
    const surfaces=name==='rim'?/^(Jeans|Casual|Pleats|Sneakers)/:face?/^(Face|Lips|Hair)/:/^(Student|Layer|Cuff|Watch)/
    let depth=Infinity,part='',lips=Infinity
    // Sample the final skinned mesh, including finger morphs, not the invisible
    // driver joints. The sleeve option swaps Arms for Hands on both templates.
    hero.avatar.model.traverseVisible(mesh=>{
      if(!mesh.isSkinnedMesh)return
      const hands=/^(Arms|Hands)/.test(mesh.name)
      if(!hands&&!surfaces.test(mesh.name))return
      const {position,skinIndex}=mesh.geometry.attributes
      matrix.multiplyMatrices(inverse,mesh.matrixWorld)
      let meshGap=Infinity
      for(let i=0;i<position.count;i++){
        mesh.getVertexPosition(i,point).applyMatrix4(matrix)
        const d=distance(point.x,point.y,point.z)*scale
        meshGap=min(meshGap,d)
        if(d<depth){depth=d;part=mesh.name}
        if(mesh.name==='Lips'+sex)lips=min(lips,d)
        if(!hands)continue
        const bone=mesh.skeleton.bones[skinIndex.getX(i)].name
        if(/^[LR](Palm|Digit)/.test(bone))nearest[bone[0]]=min(nearest[bone[0]],d)
        if(grip)grip[bone]=min(grip[bone]??Infinity,d)
      }
      if(mesh===bottom&&name==='rim'&&meshGap<bottomGap){bottomGap=meshGap;bottomTime=t}
    })
    assert(Number.isFinite(depth)&&depth>=-.003,`${label} ${part} penetrates by ${-depth*1000} mm`)
    if(name==='rim'){
      assert(depth>.005,label+' basket touches clothing')
      clearance=min(clearance,depth)
    }
    if(settled&&name==='PoseBottle')assert(lips<.009,label+' bottle misses lips')
    if(grip&&name==='PoseBottle'){
      const shoulder=at('RArm').getWorldPosition(point).y
      assert(at('RForearm').getWorldPosition(point).y<shoulder-.1,label+' raised elbow')
    }
    if(settled)for(const side of sides){
      assert(nearest[side]<.006,`${label} ${side} gap ${nearest[side]*1000} mm`)
      if(grip){
        assert(grip[side+'Palm']<.008&&grip[side+'Digit4']<.008,label+' missing palm or thumb')
        assert([0,1,2,3].filter(i=>grip[side+'Digit'+i]<.008).length>=3,label+' open fingers')
      }
      gap=max(gap,nearest[side])
    }
    worst=max(worst,-depth);samples++
  }
  tick();check('basket','L');assert(!at('Commerce groceries')?.visible)
  carts[market].water=1
  for(const id of ['ball','racket']){
    props.equip(items[id])
    for(const layer of [0,3]){
      look.layer=look.lower=layer
      for(const speed of [0,2,5.5])for(let i=0;i<32;i++){
        root.rotation.y+=i<16?.045:-.045;tick(speed)
        assert(at((layer===3?'Hands':'Arms')+sex).visible)
        if(layer===3){
          assert(bottom.visible)
          assert.equal(at('Pleats'+sex).visible,sex==='F')
        }else assert(at('Jeans'+sex).visible)
        if(i%5){
          if(layer===3)check('rim','')
          continue
        }
        check('basket','L');check('rim','');check(id,'R')
        const goods=at('Commerce groceries')
        assert(goods.visible&&goods.position.equals(at('Commerce basket').position))
      }
    }
    for(const flag of ['swim','boat','air']){
      state[flag]=true;props.tick(t,0,hero)
      for(const key of [id,'basket','groceries'])assert(!at('Commerce '+key).visible,`${key} visible during ${flag}`)
      state[flag]=false;props.tick(t,0,hero)
      for(const key of [id,'basket','groceries'])assert(at('Commerce '+key).visible,`${key} not restored after ${flag}`)
    }
    props.putAway();tick();assert(!at('Commerce '+id).visible)
  }
  assert(Number.isFinite(bottomGap)&&bottomGap>.005)
  console.log(`${bottom.name} minimum basket clearance ${(bottomGap*1000).toFixed(2)} mm at ${bottomTime.toFixed(3)} s`)
  state.pose='phone'
  for(let i=0;i<24;i++)tick()
  check('PosePhone','LR');assert(!at('Commerce basket').visible&&!at('Commerce groceries').visible)
  state.pose=null;tick();check('basket','L');assert(!at('PosePhone').visible)
  for(let i=0;i<20;i++)tick()
  delete carts[market];props.syncHands();tick()
  assert(!state.handsBusy&&!at('Commerce basket').visible&&!at('Commerce groceries').visible)
  look.lower=0
  for(const layer of [0,3])for(const [pose,name,sides] of [['phone','PosePhone','LR'],['call','PosePhone','R'],['read','PoseBook','LR'],['drink','PoseBottle','R']]){
    look.layer=layer
    if(pose==='read')props.equip(items.pens)
    else if(pose==='drink')props.equip(items.water)
    else state.pose=pose
    for(let i=0;i<40;i++){tick(0,1/120);check(name,sides,false)}
    assert(at((layer===3?'Hands':'Arms')+sex).visible)
    for(let i=0;i<12;i++){
      tick(0,.16);check(name,sides)
      if(pose==='read')check('pens','R')
    }
    state.pose=null
    for(let i=0;i<21;i++){tick();check(name,sides,false)}
    assert(!at(name).visible&&!at('Commerce pens')?.visible&&!state.handsBusy)
  }
  look.layer=0
  for(const action of ['withdraw','deposit']){
    props.transfer({slot:{x:12,y:2.7,z:-33.5},press(){}},action,50)
    for(let i=0;i<135;i++){
      tick()
      const age=(i+1)/60,u=action==='withdraw'?age:2.23-age
      if(u>=1.23&&u<=1.93&&i%6===0)check('cash','R')
    }
    assert(!state.handsBusy&&!at('Commerce cash').visible)
  }
  state.pose='umbrella'
  for(let i=0;i<30;i++)tick()
  check('Umbrella','R');state.pose=null
  for(const speed of [0,2,5.5])for(let i=0;i<36;i++){
    root.rotation.y+=.025;tick(speed,1/60,true)
    if(i%3===0)check('Umbrella','R')
  }
  tick();assert(!at('Umbrella').visible)
}
const mm=x=>(x*1000).toFixed(2)+' mm'
console.log(`${samples} player prop checks, max penetration ${mm(worst)}, max hand gap ${mm(gap)}, min basket clearance ${mm(clearance)}`)
