import * as T from 'three'
import {geometry} from '../avatar/avatar-mesh.js'
import {limits} from './crowds-routes.js'
import {npcStudent} from '../animation/npc-motion.js'
import {elbowFor,gripProp} from '../animation/social-poses.js'
import {ground} from '../../world/map/layout.js'
import {outfitFor} from '../wardrobe/cloth-design.js'

const white=0xffffff,ink=0x202934,hair=[0x251e27,0x362b29,0x161a25,0x4d302b]
const skin=[0xf4d0b8,0xe6b797,0xfbdfd0,0xedc4a8]
const tops=[0xd0503f,0x3f7a86,0xf1ede0,0xf0b550,0x7a9fd6,0x3a4b6b,0xc48a98,0x8fa779,0xfaf5ee,0xa9d3c2,0x8b3a48,0xd9c4ab]
const bags=[0x335860,0x873939,0xedc18b,0x263452,0x5c4556,0x68754d]
const parasols=[0xe2b760,0x1d706c,0x395897,0xa93945,0xb2cfde,0x51465b]
const sides=[-1,1]
function portrait(index){
  const female=index%2,cut=index>>1
  const c=skin[index%4],h=hair[(index*3)%4]
  return ({egg,line,block})=>{
    line(c,[0,-.054,0],[0,.073,0],.054)
    egg(c,0,.129,-.009,.102+index%3*.005,.138,.11)
    egg(h,0,.188,.014,.12,.096+.006*(cut%4),.125)
    egg(h,0,.132,.066,.112,.116,.079)
    for(const s of sides){
      egg(c,s*.104,.121,0,.017,.03,.019)
      egg(ink,s*.04,.134,-.11,.009,.011,.006)
      if(index===2||index===5)block(ink,s*.043,.135,-.113,.077,.038,.009)
      if(female&&cut>=3)egg(h,s*.103,.114,.035,.036,.133,.055)
    }
    if(female&&cut>=3)egg(h,0,.04,.092,.119,cut===3?.145:.225,.064)
    if(female&&cut<2)egg(h,0,cut?.025:.125,.17,.055,.16,.052,[-.42,0,0])
    if(female&&cut===2)egg(h,0,.212,.126,.078,.078,.071)
    egg(c,0,.104,-.116,.013,.017,.014)
  }
}

function garment({loft,line}){
  loft(white,[[-.047,.152,.119],[.02,.166,.117],[.152,.135,.102],[.335,.168,.108],
    [.418,.183,.092],[.46,.113,.079],[.474,.066,.058]],10,.8)
  for(const s of sides)line(0xd0d3d7,[s*.125,.39,-.064],[s*.112,.12,-.078],.014)
}
function pack({block,line}){
  block(white,0,.21,.168,.262,.365,.16,.048)
  block(0xc1bfc1,0,.145,.249,.223,.147,.049,.022)
  for(const s of sides)line(ink,[s*.123,.23,-.087],[s*.124,.425,.105],.021)
}
function shade({loft,line,egg}){
  line(0x424247,[0,-.085,0],[0,1.01,0],.01)
  loft(white,[[.79,.669,.669],[.82,.664,.664],[.934,.479,.479],[1.009,.19,.19],[1.02,.04,.04]],12)
  egg(ink,0,1.02,0,.021,.028,.021)
}
// Each prop is built around its centre. The grip and the instance use the same
// animated position, including during a sip and at the switch to simpler arms.
function accessory(id){
  return ({line,block})=>{
    if(id===0){block(ink,0,0,0,.093,.157,.02,.008);return}
    if(id===1){block(0x315c72,0,0,0,.198,.26,.063,.008);block(white,0,.035,-.034,.144,.042,.005);return}
    if(id===2){line(0xdba45c,[0,-.081,0],[0,.081,0],.054,.043);line(white,[0,.081,0],[0,.143,0],.006);return}
    block(0xc99861,0,0,0,.36,.223,.253);block(0xddbf92,0,.113,0,.065,.005,.25)
  }
}

// Never edit shared wardrobe materials during an arrival. Both colour and
// depth use the same coverage rule as the instanced pedestrians.
function pooledStudent(){
  const skin=npcStudent()
  if(!skin)return
  const casters=[],variants=new WeakMap(),coverage={value:1}
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
  function dither(shader){
    shader.uniforms.arrival=coverage
    shader.fragmentShader='uniform float arrival;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
      if(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))>=arrival) discard;`)
  }
  depth.onBeforeCompile=dither
  skin.root.traverse(o=>{if(o.isSkinnedMesh||o.isMesh&&/^Features[MF]$/.test(o.name))casters.push(o)})
  const originals=new Map()
  function update(p,tint){
    for(const [mesh,material] of originals){mesh.material=material;mesh.customDepthMaterial=undefined}
    originals.clear()
    skin.update(p,p.poseTime,tint,p.detail,skin.root,ground)
    coverage.value=p.alpha
    for(const mesh of casters){
      mesh.castShadow=mesh.visible;mesh.receiveShadow=true
      if(!mesh.visible||p.alpha===1)continue
      const src=mesh.material
      if(!variants.has(src)){
        const mat=src.clone()
        mat.customProgramCacheKey=()=>src.customProgramCacheKey()+'-arrival'
        mat.onBeforeCompile=(shader,r)=>{src.onBeforeCompile(shader,r);dither(shader)}
        variants.set(src,mat)
      }
      originals.set(mesh,src);mesh.material=variants.get(src);mesh.customDepthMaterial=depth
    }
  }
  return {root:skin.root,head:skin.root.getObjectByName('Skull'),update}
}

// One instance stream per part, with stable owner IDs for occlusion measurements.
export function crowdModel(group){
  const available=[],assigned=new Map()
  const frustum=new T.Frustum(),projection=new T.Matrix4(),bounds=new T.Sphere()
  let hasView=false
  // The last main view includes the actual follow-camera offset. Leave a
  // generous margin for turns and never drop a visible actor or its shadow.
  group.captureView=camera=>{
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    hasView=true
  }
  const batches=[],dummy=new T.Object3D(),base=new T.Matrix4(),upper=new T.Matrix4(),limb=new T.Matrix4()
  const color=new T.Color(),material=new T.MeshLambertMaterial({vertexColors:true})
  const depth=new T.MeshDepthMaterial()
  depth.onBeforeCompile=material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float arrival; varying float coverage;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      coverage=arrival;`)
    shader.fragmentShader='varying float coverage;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
      if(coverage<1. && fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))>=coverage) discard;`)
  }
  function batch(name,draw,double=false){
    const capacity=limits[3]*(double?2:1)
    const shared=geometry('crowd-'+name,draw),geo=new T.BufferGeometry()
    geo.setIndex(shared.index)
    for(const [key,attribute] of Object.entries(shared.attributes))geo.setAttribute(key,attribute)
    geo.setAttribute('arrival',new T.InstancedBufferAttribute(new Float32Array(capacity),1))
    const mesh=new T.InstancedMesh(geo,material,capacity)
    mesh.name='Crowd_'+name;mesh.owners=new Uint16Array(capacity);mesh.count=0
    mesh.boundingSphere=new T.Sphere()
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.castShadow=mesh.receiveShadow=true
    mesh.customDepthMaterial=depth
    group.add(mesh);batches.push(mesh);return mesh
  }
  const heads=Array.from({length:12},(_,i)=>batch('head'+i,portrait(i)))
  const shirt=batch('shirt',garment),bag=batch('pack',pack),umbrella=batch('umbrella',shade)
  const coat=batch('coat',({loft,block})=>{
    loft(0xf7fbff,[[-.25,.213,.157],[-.06,.181,.14],[.25,.159,.126],[.42,.19,.112]],10,.8)
    block(0x388377,-.086,.285,-.119,.066,.049,.012)
  })
  const skirt=batch('skirt',({loft})=>loft(white,[[-.408,.245,.266],[-.208,.19,.185],[.045,.155,.122]],10))
  const sleeve=batch('sleeve',({line,egg})=>{egg(white,0,0,0,.071,.071,.071);line(white,[0,0,0],[0,-.257,0],.051,.066)},true)
  const arm=batch('arm',({line,egg})=>{line(white,[0,.022,0],[0,-.234,0],.033,.05);egg(white,0,-.255,0,.039,.06,.041)},true)
  const thigh=batch('thigh',({line})=>line(white,[0,.026,0],[0,-.407,0],.063,.086),true)
  const shin=batch('shin',({line,egg})=>{egg(white,0,0,0,.065,.063,.067);line(white,[0,0,0],[0,-.349,0],.045,.064)},true)
  const shoe=batch('shoe',({egg,block})=>{egg(white,0,-.035,-.044,.066,.056,.129);block(ink,0,-.081,-.04,.129,.021,.239)},true)
  const items=Array.from({length:4},(_,i)=>batch('carry'+i,accessory(i)))
  const distant=batch('distant',({line,egg})=>{
    line(white,[0,.74,0],[0,1.25,0],.17,.143)
    for(const s of sides)line(white,[s*.155,1.19,0],[s*.218,.77,-.066],.035,.062)
  })
  const stride=batch('stride',({line,block})=>{line(white,[0,.026,0],[0,-.763,0],.049,.085);block(ink,0,-.787,-.046,.119,.084,.208)},true)
  function transform(parent,x,y,z,rx=0,ry=0,rz=0,sx=1,sy=1,sz=1){
    dummy.position.set(x,y,z);dummy.rotation.set(rx,ry,rz,'YXZ');dummy.scale.set(sx,sy,sz);dummy.updateMatrix()
    if(parent)dummy.matrix.premultiply(parent)
    return dummy.matrix
  }
  let actor
  function put(mesh,matrix,tint=white){
    const i=mesh.count++
    mesh.boundingSphere.expandByPoint(actor.root.position)
    mesh.owners[i]=actor.id;mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color.setHex(tint))
    mesh.geometry.attributes.arrival.setX(i,actor.alpha)
  }
  const item=new T.Vector3(),left=new T.Vector3(),right=new T.Vector3(),mouth=new T.Vector3()
  function accessories(p,rig,carry,wet){
    const model=rig?.root
    if(model)model.updateMatrix()
    const frame=model?.matrix??base,clock=p.poseTime+p.style*.163+(p.appearance?.face??p.style)*.819
    const bob=.007*Math.sin(clock*2.2)-.014*Math.min(1,p.speed)*Math.cos(2*p.posePhase)
    let tilt=0
    if(carry===0){
      tilt=-.48;item.set(-.144,1.295+bob,-.352)
      left.copy(item);left.x-=.078;left.y-=.034;left.z+=.016
    }else if(carry===1){
      item.set(-.113,1.153+bob,-.266)
      left.copy(item);left.x-=.13;left.y-=.042
    }else if(carry===2){
      item.set(-.166,1.122+bob,-.307)
      const sip=(1-T.MathUtils.smoothstep(p.speed,.04,1.1))*Math.max(0,Math.cos(clock*1.19))**3
      if(sip){
        tilt=.42*sip
        if(rig){
          rig.head.rotateX(.08*sip)
          model.worldToLocal(rig.head.localToWorld(mouth.set(0,.012,-.111)))
        }else mouth.set(0,1.408,-.134)
        mouth.y-=.143*Math.cos(.42);mouth.z-=.143*Math.sin(.42)
        item.lerp(mouth,sip)
      }
      left.copy(item);left.x-=.081
    }else if(carry===3){
      item.set(0,1.157+bob,-.348)
      left.set(-.212,item.y-.039,item.z+.018);right.set(.212,left.y,left.z)
    }
    if(carry>=0)put(items[carry],transform(frame,item.x,item.y,item.z,tilt))
    if(wet){
      if(carry!==3)right.set(.259,1.177+bob,-.272)
      // With both hands on the parcel, tuck the shaft along the outer edge.
      const shaft=carry===3?transform(frame,right.x-.018,right.y,right.z-.089):transform(frame,right.x-.041,right.y,right.z)
      put(umbrella,shaft,parasols[p.id%parasols.length])
    }
    if(!model)return
    if(carry>=0)gripProp(model,-1,left,carry===0?1.12:carry===2?.68:.19,carry===2?.26:.1)
    if(carry===3)gripProp(model,1,right,.19,.1)
    else if(wet)gripProp(model,1,right,.6,.63)
    if(!p.detail)model.userData.correctClothing()
  }
  const torso=new T.Matrix4(),shoulder=new T.Vector3(),elbow=new T.Vector3(),dir=new T.Vector3(),down=new T.Vector3(0,-1,0)
  function segment(mesh,a,b,length,tint){
    dummy.position.copy(a);dir.subVectors(b,a)
    dummy.scale.set(1,dir.length()/length,1)
    dummy.quaternion.setFromUnitVectors(down,dir.normalize());dummy.updateMatrix()
    put(mesh,dummy.matrix.premultiply(base),tint)
  }
  function draw(p,quality){
    actor=p
    const {id,root,posePhase:phase,speed,style,kind,look,lean}=p
    const carry=p.down||p.seat?-1:p.carry,wet=p.umbrella&&!p.down&&!p.seat
    const {x,y,z}=root.position,scale=p.height,width=p.width,cut=style%12
    const active=Math.min(1,speed/.85),run=Math.max(0,Math.min(1,(speed-1.8)/1.15))
    const swing=Math.sin(phase)*active,clock=p.poseTime+id*5.1
    const tone=skin[style%4],lab=kind==='lab'&&id%3!==0
    const tint=lab?white:tops[(style>>3)%tops.length],dress=!lab&&kind!=='sport'&&cut%2===1&&style%9<2
    const layer=lab?5:kind==='sport'?4:[1,2,3,6,0,0][style%6],lower=dress?3:kind==='sport'?2:style%2
    // One outfit for every distance.
    if(p.dressed!==style+kind){p.dressed=style+kind;p.outfit=outfitFor(style,!!(cut%2),layer,lower,tint)}
    const pants=p.outfit.pants
    const pack=kind!=='sport'&&style%5?bags[(style>>4)%bags.length]:null
    base.copy(transform(null,x,y+.17*Math.abs(lean),z,0,root.rotation.y,lean,width,scale,width))
    if(p.skinned){
      const rig=assigned.get(p)??available.pop()??pooledStudent()
      if(rig){
        if(!rig.root.parent)group.add(rig.root)
        assigned.set(p,rig)
        const model=rig.root
        model.visible=true;model.userData.actorId=id;model.userData.coverage=p.alpha
        model.position.copy(root.position);model.rotation.set(0,root.rotation.y,0)
        model.scale.set(width*.97,scale*.95,width*.97)
        p.appearance??={female:!!(cut%2),hair:cut>>1,face:style%23,skin:tone,bag:pack,
          layer,lower,...p.outfit,
          accessories:cut===2||cut===5?['glasses','watch']:['watch']}
        if(!p.down&&p.alpha===1||p.range<8)p.detail=p.range<(p.near??8)+(p.detail===0?1:0)?0:1
        rig.update(p,tint)
        // Whoever plays a game moves the arms after the stride.
        if(p.gesture&&!p.down)p.gesture(model,p)
        if(carry>=0||wet)accessories(p,rig,carry,wet)
        return
      }
    }
    p.distant=p.range>[21,31,40,49][quality]+(p.distant?-1:1)
    if(p.distant&&!p.seat){
      if(wet)put(umbrella,transform(base,.215,1.1,-.23),parasols[id%parasols.length])
      put(distant,base,tint)
      put(heads[cut],transform(base,0,1.31,0))
      if(pack)put(bag,transform(base,0,.84,0),pack)
      for(const side of sides)put(stride,transform(base,side*.08,.834,0,side*swing*.4),pants)
      return
    }
    const hip=p.seat?.47/scale+.075:.84-.024*active*Math.cos(phase*2)+.004*Math.sin(clock*2.6)
    torso.copy(transform(null,0,hip,0,-.04-.16*run,-swing*.105,.036*active*Math.cos(phase)))
    upper.multiplyMatrices(base,torso)
    put(shirt,upper,tint)
    if(lab)put(coat,upper)
    if(dress)put(skirt,upper,pants)
    if(pack)put(bag,upper,pack)
    put(heads[cut],transform(upper,0,.47,-.006,carry===0?-.34:.026*Math.sin(clock),look+.102*Math.sin(clock*.86)))
    if(carry>=0||wet)accessories(p,null,carry,wet)
    for(const side of sides){
      const wave=side*swing,bend=.08+Math.max(0,-side*Math.cos(phase))*active*(.62+run*.64)
      limb.copy(transform(base,side*.082,hip,0,p.seat?1.51:wave*(.395+.23*run)+bend*.38))
      put(thigh,limb,pants)
      limb.copy(transform(limb,0,-.4,0,p.seat?-1.51:-bend))
      put(shin,limb,dress||kind==='sport'?tone:pants)
      put(shoe,transform(limb,0,-.345,0,.47*bend-wave*.29),style%3?white:0x544858)
      if(side===1?wet||carry===3:carry>=0){
        const hand=side===1?right:left
        shoulder.set(side*.174,.38,0).applyMatrix4(torso)
        elbowFor(elbow,shoulder,hand,.245,.255,side)
        segment(sleeve,shoulder,elbow,.245,tint);segment(arm,elbow,hand,.255,lab?tint:tone)
        continue
      }
      const gesture=p.chat&&!p.seat?Math.max(0,Math.sin(clock*1.8))*.84:0
      limb.copy(transform(upper,side*.174,.38,0,p.seat?.18:-wave*.41,0,side*.116))
      put(sleeve,limb,tint)
      const angle=p.seat?.98:.19+run*.82+gesture
      put(arm,transform(limb,0,-.245,0,angle,-side*.22),lab?tint:tone)
    }
  }
  return function render(people,quality,freeCamera=false){
    const range=[14,18,21,26][quality]
    for(const p of people){
      const near=p.root.visible&&p.range<range+(p.skinned?1.5:-.6)
      if(near&&hasView&&!freeCamera&&!p.down&&p.range>9){
        bounds.center.copy(p.root.position);bounds.center.y+=.91
        bounds.radius=p.skinned?3.25:2.45
        p.skinned=frustum.intersectsSphere(bounds)
      }else p.skinned=near
      if(!p.skinned&&assigned.has(p)){
        const rig=assigned.get(p)
        rig.root.visible=false;available.push(rig);assigned.delete(p)
      }
    }
    for(const mesh of batches){mesh.count=0;mesh.boundingSphere.makeEmpty()}
    for(const p of people)if(p.root.visible)draw(p,quality)
    for(const mesh of batches){
      mesh.visible=mesh.count>0
      if(!mesh.visible)continue
      mesh.boundingSphere.radius+=2.6
      for(const a of [mesh.instanceMatrix,mesh.instanceColor,mesh.geometry.attributes.arrival]){
        a.clearUpdateRanges();a.addUpdateRange(0,mesh.count*a.itemSize);a.needsUpdate=true
      }
    }
  }
}
