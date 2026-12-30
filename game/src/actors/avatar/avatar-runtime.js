import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {footwork,stepLength} from '../animation/avatar-gait.js'
import {gripProp,reach} from '../animation/social-poses.js'
import {actorTiming,clipPlayer} from '../animation/clip-player.js'
import {measureStrides} from '../animation/stride-data.js'
import {levelShoulders,shoulderRest} from '../animation/shoulder-line.js'
import {prepareFingers,fingerPose} from '../rig/fingers.js'
import {tuckArms} from '../rig/sleeves.js'
import {matchSkinTone} from '../wardrobe/skin-tone.js'
import {prepareEyelids} from '../animation/eyelids.js'
import {stepSurface,gaitBlend,speeds} from '../../physics/movement/motion.js'
import {canSwim} from '../../physics/movement/lake-entry.js'
import {actorBytes} from '../assets/actor-data.js'
import {legPose,solveLeg} from '../../vehicles/bicycle/cycling.js'
import {outfit,bodyScale,npcLook,toonMaterial} from '../wardrobe/character-look.js'

const {clamp,damp,smoothstep,euclideanModulo}=T.MathUtils
// Wrist offsets from the prop edge in model metres, followed by palm angles
// and the four finger curls plus the opposing thumb, in radians.
const handholds={
  drink:{edge:0,wrist:[.08,-.039,.114],angles:[-1.81,-.272,.314],curl:[.75,.3,.35,.5,.95]},
  phone:{edge:.0395,wrist:[.046,-.039,.083],angles:[-1.478,.161,.089],curl:[.5,.75,.85,.85,.55]},
  read:{edge:.171,wrist:[.048,-.045,.1],angles:[-1.265,.226,.025],curl:[.05,.55,.7,.7,.15]},
  call:{edge:0,wrist:[.029,-.097,-.043],angles:[.649,.203,-.089],curl:[.5,.5,.5,.5,.35]}
}
// Caller places the avatar root at waterLevel - swimRootDepth (+ surface bob).
export const swimRootDepth=1.23
let source,loading,npcTemplate,playerTemplate

// Vite rewrites this literal URL to embedded data for the single-file game.
// Keep loading explicit so tools that only export the rider need no GLB.
export async function prepareAvatar(){
  if(!loading)loading=(async()=>{
    const url=new URL('../assets/hero-toon.glb?inline',import.meta.url)
    const data=await actorBytes(url)
    // Rig tests run in Node without DOM image decoders. Use the same GLB and skip only image decoding.
    const loader3d=new GLTFLoader()
    if(typeof document==='undefined')loader3d.register(parser=>({name:'RigTest',loadTexture(){return Promise.resolve(new T.Texture())}}))
    const asset=await loader3d.parseAsync(data,'')
    if(!asset.scene.getObjectByName('StudentM')?.isSkinnedMesh||!asset.animations.some(a=>a.name==='Walk')){
      throw Error('Invalid campus avatar asset')
    }
    const maps=new Map(),loader=new T.TextureLoader()
    const styles={Skin:'skin',HairFiber:'hair',Pique:'fabric',Canvas:'fabric',SportMesh:'fabric',Denim:'denim'}
    const ready=[]
    if(typeof document!=='undefined')for(const name of new Set(Object.values(styles))){
      const files=['base','normal','orm'].map(type=>new URL(`../assets/textiles/${name}-${type}.webp`,import.meta.url))
      ready.push(Promise.all(files.map(f=>loader.loadAsync(f.href))).then(([map,normalMap,orm])=>{
        for(const tex of [map,normalMap,orm]){tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.flipY=false}
        map.colorSpace=T.SRGBColorSpace
        maps.set(name,{map,normalMap,roughnessMap:orm,aoMap:orm})
      }))
    }
    await Promise.all(ready)
    asset.scene.traverse(o=>{
      if(!o.isSkinnedMesh)return
      const m=o.material
      Object.assign(m,maps.get(styles[m.name]))
      m.normalScale.setScalar(m.name==='Skin'?.08:.53)
      if(m.name==='HairFiber')m.roughness=.74
      toonMaterial(m)
      o.boundingSphere=new T.Sphere(new T.Vector3(0,.9,0),1.55)
    })
    matchSkinTone(asset.scene)
    prepareEyelids(asset.scene)
    prepareFingers(asset.scene)
    tuckArms(asset.scene)
    levelShoulders(asset.scene,asset.animations)
    asset.scene.updateMatrixWorld(true)
    source={scene:asset.scene,animations:asset.animations,strides:measureStrides(asset.scene,asset.animations)}
    npcTemplate=template(true);playerTemplate=template(false)
    return asset.animations.map(c=>c.name)
  })()
  return loading
}

export const avatarReady=()=>!!source

// The campus lake draws a second pass in linear space. Prepare the same
// programs for the display and reflection targets before the first visitor arrives.
export async function prepareCharacterLighting(renderer,camera,scene,hero){
  const samples=new T.Scene(),keys=new Set()
  samples.fog=scene.fog
  for(const o of scene.children)if(o.isLight&&o.visible)samples.add(o.clone(false))
  for(const part of source.scene.getObjectByName('ShundeStudent').children){
    if(!part.isSkinnedMesh)continue
    const id=part.material.name+':'+(part.morphTargetInfluences?.length||0)
    if(keys.has(id))continue
    keys.add(id);samples.add(part.clone(false))
  }
  const mid=source.scene.getObjectByName('CampusLOD1M').clone(false)
  mid.material=npcFabric(0xffffff);samples.add(mid)
  const limb=hero.root.getObjectByName('LeftKnee')?.children.find(o=>o.isMesh)
  if(limb)samples.add(limb.clone(false))
  const previous=renderer.getRenderTarget(),linear=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType})
  const scissor=renderer.getScissor(new T.Vector4()),useScissor=renderer.getScissorTest()
  const automatic=renderer.shadowMap.autoUpdate,view=new T.PerspectiveCamera(38,1,.1,10)
  view.position.set(0,1,-3);view.lookAt(0,1,0)
  try{
    // A few drivers defer native pipeline creation until the first draw.
    // Cover a single pixel during loading in both colour spaces.
    renderer.shadowMap.autoUpdate=false
    renderer.setScissor(0,0,1,1);renderer.setScissorTest(true)
    for(const target of [previous,linear]){
      renderer.setRenderTarget(target)
      await renderer.compileAsync(samples,view)
      renderer.render(samples,view)
    }
  }finally{
    renderer.setRenderTarget(previous);renderer.setScissor(scissor);renderer.setScissorTest(useScissor)
    renderer.shadowMap.autoUpdate=automatic;linear.dispose()
  }
}

// Every mesh in this GLB shares the same bind order. Copy the hierarchy once
// and create one joint palette per actor instead of one per wardrobe item.
function template(npc){
  const object=source.scene.clone(),armature=object.getObjectByName('ShundeStudent')
  for(let i=armature.children.length-1;i>=0;i--){
    const part=armature.children[i]
    if(!part.isSkinnedMesh)continue
    if(npc?part.name.startsWith('Hair'): /^(CampusLOD|Profile|Cut)/.test(part.name))part.removeFromParent()
  }
  // Beyond the expression LOD, bake neutral facial details into one rigid
  // draw in skull space. Only the template performs this conversion.
  if(npc)for(const sex of ['M','F']){
    const skull=armature.getObjectByName('Skull')
    const parts=['Gaze','Lids','Brow','Lips'].map(name=>{
      const mesh=armature.getObjectByName(name+sex),src=mesh.geometry
      const geometry=new T.BufferGeometry()
      for(const key of ['position','normal','color'])geometry.setAttribute(key,src.getAttribute(key).clone())
      geometry.setIndex(src.index)
      const i=mesh.skeleton.bones.findIndex(b=>b.name==='Skull')
      return geometry.applyMatrix4(mesh.skeleton.boneInverses[i])
    })
    const features=new T.Mesh(mergeGeometries(parts),new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
    features.name='Features'+sex;features.visible=false;skull.add(features)
  }
  return object
}
function character(npc){
  const object=(npc?npcTemplate:playerTemplate).clone(),armature=object.getObjectByName('ShundeStudent')
  const joints=new Map()
  armature.traverse(o=>{if(o.isBone)joints.set(o.name,o)})
  let skeleton
  for(const part of armature.children){
    if(!part.isSkinnedMesh)continue
    skeleton??=new T.Skeleton(part.skeleton.bones.map(b=>joints.get(b.name)),part.skeleton.boneInverses.slice())
    part.skeleton=skeleton
    part.matrixAutoUpdate=false
    part.updateMatrixWorld=visibleMatrix
  }
  if(npc)object.updateMatrixWorld=visibleGroup
  return object
}
function visibleMatrix(force){if(this.visible)T.SkinnedMesh.prototype.updateMatrixWorld.call(this,force)}
function visibleGroup(force){if(this.visible&&this.parent?.visible!==false)T.Group.prototype.updateMatrixWorld.call(this,force)}

const shirts=new Map()
function npcFabric(tint){
  if(!shirts.has(tint)){
    const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
    const color=new T.Color(tint)
    mat.userData.tint=tint
    mat.onBeforeCompile=s=>{
      s.uniforms.campusTint={value:color}
      s.vertexShader='uniform vec3 campusTint;\n'+s.vertexShader.replace('#include <color_vertex>',`#include <color_vertex>
        // Hems, folds and the neckband are darker shades of the same cloth.
        if(position.y>.885&&color.r>.4&&color.g>.92*color.r&&color.b>.84*color.r)vColor.rgb=campusTint*color.r;`)
    }
    shirts.set(tint,mat)
  }
  return shirts.get(tint)
}

// Instances own only joint transforms. Geometry, clip data and materials stay in the library.
const crowdClips=new Set(['Idle','Walk','Jog','Sit','Ride','Run','Slow Walk','Fall','Get Up','Wave','Talk','Seated Idle','Seated Talk'])
const waveWeight=u=>smoothstep(u,0,.13)*(1-smoothstep(u,.83,1))
export function crowdStudent(){
  if(!source)return null
  const root=character(true),at=n=>root.getObjectByName(n),bones=[],pieces=new Map()
  root.animations=source.animations
  const wardrobe=outfit(root,true)
  const fingers=fingerPose(root)
  root.userData.correctClothing=()=>{wardrobe.correct();fingers()}
  const pelvis=at('Pelvis'),head=at('Skull'),arm=at('LArm'),elbow=at('LForearm'),right=at('RForearm')
  const player=clipPlayer(root,source.animations.filter(c=>crowdClips.has(c.name)),source.strides)
  const {mixer,sample}=player
  const legs=['L','R'].map((k,i)=>{
    const thigh=at(k+'Thigh'),shin=at(k+'Shin'),foot=at(k+'Ankle')
    return {side:i?1:-1,thigh,shin,foot,base:thigh.quaternion.clone(),ankle:foot.quaternion.clone(),angles:{}}
  })
  let last=-1,next=0,level=-1,person=-1,face,style,before=new T.Vector3(),after=new T.Vector3(),interval=0
  root.traverse(o=>{
    if(o.isSkinnedMesh||o.name.startsWith('Features')){pieces.set(o.name,o);o.visible=false}
    if(o.isBone)bones.push([o,o.quaternion.clone(),o.quaternion.clone()])
  })
  let timing,chat=0
  function update(p,t,tint,detail){
    const fresh=!timing||person!==p.id||style!==p.style||t<last||t-last>.25
    if(fresh)timing=actorTiming(p.id,p.style)
    if(fresh||level!==detail){
      person=p.id;style=p.style;level=detail;next=0
      face=npcLook(p,style,detail,pieces,npcFabric(tint),wardrobe)
    }
    const carry=p.down||p.seat?-1:p.carry
    const talking=p.chat&&!p.down&&!p.umbrella&&!(carry>=0)&&p.wave==null?1:0
    chat=fresh?talking:damp(chat,talking,13,t-last)
    last=t
    if(t>=next){
      interval=p.range<10?0:p.range<25?1/30:1/18;next=t+interval
      // Interpolate between the two unmodified mixer samples. The rendered pose
      // also contains IK and social gestures, which must never feed back into it.
      for(const [b,a,z] of bones){a.copy(z);b.quaternion.copy(z)}
      before.copy(after);pelvis.position.copy(after)
      const activeFall=p.down&&!p.flight,fallen=activeFall?Math.max(0,t-(p.fell??t)):0,free=!activeFall&&!p.seat&&!p.riding
      const walk=free?smoothstep(p.speed,.05,.78):0,run=walk*smoothstep(p.speed,1.96,2.87),u=euclideanModulo(p.posePhase/(2*Math.PI),1)
      const slow=walk*(1-smoothstep(p.speed,.74,1.32)),fast=run*smoothstep(p.speed,3.3,5.4)
      player.begin()
      const wave=free&&p.wave!=null?(1-walk)*waveWeight(p.wave):0
      const sitting=p.seat&&!p.down?p.sitting??1:0
      const still=free?1-walk-wave:p.seat&&!p.down?1-sitting:0
      player.idle(t*timing.breath,still*(1-chat),timing.offset)
      if(still*chat>.00001)player.loop('Talk',t,still*chat,timing.offset)
      if(wave)sample('Wave',wave,p.wave)
      if(walk)player.travel([['Slow Walk',slow],['Walk',walk-run-slow],['Jog',run-fast],['Run',fast]],p.posePhase,2*stepLength(p.speed))
      if(p.seat&&!p.down){
        sample('Sit',.12*sitting,.52)
        player.loop('Seated Idle',t*timing.breath,.88*(1-chat)*sitting,timing.offset)
        player.loop('Seated Talk',t,.88*chat*sitting,timing.offset)
      }
      sample('Ride',p.riding&&!p.down?1:0,p.motor?0:u)
      sample('Fall',activeFall&&fallen<1.2?1:0,Math.min(.999,fallen/1.05))
      sample('Get Up',activeFall&&fallen>=1.2?1:0,Math.min(.999,(fallen-1.2)/1.52))
      mixer.update(0)
      for(const [b,,z] of bones)z.copy(b.quaternion)
      after.copy(pelvis.position)
      if(fresh){before.copy(after);for(const [,a,z] of bones)a.copy(z)}
    }
    const mix=interval?clamp(1-(next-t)/interval,0,1):1
    for(const [b,a,z] of bones)b.quaternion.slerpQuaternions(a,z,mix)
    pelvis.position.lerpVectors(before,after,mix)
    if(p.riding){
      pelvis.position.set(0,p.motor?.87:1.033,p.motor?.23:.135)
      for(const {side,thigh,shin,foot,base,ankle,angles} of legs){
        if(p.motor)solveLeg(.545,.285,0,angles);else legPose(p.posePhase,side,angles)
        thigh.quaternion.copy(base);thigh.rotateX(angles.hip)
        shin.rotation.set(angles.knee,0,0);foot.quaternion.copy(ankle);foot.rotateX(angles.ankle)
      }
    }
    head.rotateY((p.look||0)+.07*Math.sin(t+style));head.rotateX(carry===0?-.36:carry===1?-.14:0)
    if(carry>=0){arm.rotateX(.16);elbow.rotateX(carry===0?1.4:1.07)}
    if(!p.down&&!p.seat&&(p.umbrella||carry===3))right.rotateX(1.05)
    if(!level){
      const d=face.morphTargetDictionary,v=face.morphTargetInfluences
      const blink=euclideanModulo(t+timing.offset*timing.blink,timing.blink)
      v[d.Blink]=smoothstep(blink,0,.074)-smoothstep(blink,.094,.234)
      v[d.Talk]=p.chat?.35+.35*Math.sin(9*t+style):0
      v[d.Down]=carry===0?.72:0
      wardrobe.animate(t,.38*(p.look||0)+.038*Math.sin(t+style),p.speed,p.riding?'ride':'')
      if(!p.flight)root.userData.correctClothing()
    }
  }
  return {root,update,player}
}

export function animatedStudent(root,frame,rig,shirt){
  if(!source)return null
  const model=character(false),names=new Map(),at=name=>names.get(name)
  model.traverse(o=>names.set(o.name,o))
  model.name='CampusAvatar';model.visible=false;model.animations=source.animations
  const male=at('StudentM'),female=at('StudentF'),pelvis=at('Pelvis'),chest=at('Chest'),head=at('Skull')
  const meshes=[],binds=[],rest=new Map(),spine=at('Spine')
  const fit=(name,driver)=>{
    const b=at(name),base=b.getWorldQuaternion(new T.Quaternion()),parent=b.parent.getWorldQuaternion(new T.Quaternion()).invert()
    binds.push({b,base,parent,driver})
  }
  model.traverse(o=>{
    if(o.isSkinnedMesh){meshes.push(o);o.receiveShadow=true;o.castShadow=true}
    if(o.isBone)rest.set(o,o.quaternion.clone())
  })
  for(const {side,leg,knee,foot,arm,elbow,hand} of rig.limbs){
    const k=side>0?'R':'L'
    for(const [bone,driver] of [['Thigh',leg],['Shin',knee],['Ankle',foot],['Arm',arm],['Forearm',elbow],['Palm',hand]])fit(k+bone,driver)
  }
  fit('Skull',rig.head)
  const faces=['M','F'].map(s=>at('Face'+s))
  const sleeves=['ArmsM','ArmsF','HandsM','HandsF'].map(at)
  const wardrobe=outfit(model)
  const fingers=fingerPose(model),shoulders=['LArm','RArm'].map(at)
  model.userData.correctClothing=()=>{wardrobe.correct();fingers()}
  let pose='',clock=0,pace=0,driven=false,hard=false,peak=0,expressionTime=-1
  function appearance(vehicle){
    const hex=index<colors.count?color.fromBufferAttribute(colors,index).getHex():shirt
    // A backpack would go through a seat back, or through whoever rides pillion.
    const stow=vehicle==='car'||!!root.userData.stow
    wardrobe.apply(rig.face.userData,rig.female,!rig.head.visible,pose==='lie',!!root.userData.helmet,hex,stow)
    const face=faces[+rig.female],w=face.morphTargetInfluences,d=face.morphTargetDictionary
    w[d.Cheeks]=w[d.Jaw]=0
    const elapsed=clock-expressionTime
    expressionTime=clock
    const ease=elapsed<0||elapsed>.3?1:1-Math.exp(-16*elapsed)
    const breath=.5+.5*Math.sin(clock*9),yawn=pose==='yawn'?(.5-.5*Math.cos(clock*2)):0
    const blink=rig.face.morphTargetInfluences[rig.face.morphTargetDictionary.Blink]||0,startle=pose==='fall'?.76:0
    wardrobe.animate(clock,.061*Math.sin(clock*1.24)+.027*Math.sin(clock*.53),pace,pose)
    w[d.Blink]=blink;w[d.Down]+=((pose==='phone'||pose==='read'?.6:0)-w[d.Down])*ease
    w[d.Squint]=.29*smoothstep(pace,3,6)*(1-blink)
    w[d.Smile]+=((pose==='smile'||pose==='peace'||pose==='photo'?.94:0)-w[d.Smile])*ease
    w[d.Open]=pose==='drink'?.22:0;w[d.Talk]=pose==='chat'?.35+.35*Math.sin(clock*9):pose==='call'?.7*breath:0
    w[d.Brow]=pose==='peace'?.61:.06*breath
    w[d.Yawn]=yawn;w[d.Startle]=startle
    w[d.Pant]=smoothstep(pace,2.6,6)*(.43+.45*breath)
    model.scale.setScalar(bodyScale(rig.female))
    // One skeleton serves both. Her shoulders are a little narrower.
    for(const b of shoulders)b.position.y=rig.female?.176:.1875
  }
  // External driving, prop IK and ragdoll constraints can modify joints after animate().
  // Convert their local deltas through bind axes just before the scene matrix pass.
  const wrist=new T.Vector3(),target=new T.Vector3(),rot=new T.Quaternion(),inv=new T.Quaternion()
  const armFrame=new T.Matrix4(),restPalm=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),Math.PI)
  const restArm=rig.limbs.map(l=>{
    const k=l.side>0?'R':'L',upper=at(k+'Arm'),lower=at(k+'Forearm'),palm=at(k+'Palm')
    return {l,k,upper,lower,palm,base:upper.getWorldQuaternion(new T.Quaternion()),parent:upper.parent.getWorldQuaternion(new T.Quaternion()).invert()}
  })
  function gripPose({l,upper,lower,palm,base,parent},vehicle){
    const {arm,elbow,hand,side}=l
    // The legacy targets are grip centres. Move the wrist back by the palm length.
    target.copy(hand.position).applyQuaternion(elbow.quaternion).add(elbow.position).applyQuaternion(arm.quaternion).add(arm.position)
    target.applyQuaternion(rig.body.quaternion).add(rig.body.position)
    const cycling=vehicle==='bike'||vehicle==='scooter',seated=pose==='sit'
    const ref=vehicleRig[vehicle]
    if(ref?.steer){
      const {steer,grips}=ref
      if(grips)target.copy(grips[side>0?1:0].position)
      else target.set(side*.173,0,0)
      target.applyQuaternion(steer.quaternion).add(steer.position)
      if(vehicle==='car')target.applyQuaternion(ref.node.quaternion).add(ref.node.position).sub(frame.position)
    }
    target.divideScalar(model.scale.x)
    const pitch=cycling?1.3:seated?1.47:1.74
    rot.setFromEuler(gripEuler.set(pitch,side*.1,side*(cycling?1.48:seated?.05:.42),'XYZ'))
    if(cycling){
      const throttle=vehicle==='scooter'&&side>0?root.userData.rideFeedback?.throttle||0:0
      rot.setFromEuler(gripEuler.set(1.48-.19*throttle,side*1.52,0,'XYZ')).premultiply(ref.steer.quaternion)
    }
    if(vehicle==='car')rot.setFromEuler(gripEuler.set(1.52,0,-side*.23,'XYZ')).premultiply(ref.steer.quaternion)
    if(pose==='stroke')rot.setFromEuler(gripEuler.set(1.46,side*1.48,0,'XYZ'))
    wrist.set(0,cycling?.060:.077,0).applyQuaternion(rot)
    target.add(wrist);target.y+=cycling?.023:0
    target.sub(pelvis.position);target.y-=.117
    inv.copy(rig.body.quaternion).invert();target.applyQuaternion(inv)
    target.x-=shoulderRest.x*side;target.y-=shoulderRest.y
    const d=clamp(target.length(),.042,.58299)
    yAxis.copy(target).normalize().negate();pole.set(side*.38,vehicle?-.95:0,vehicle?.43:1)
    xAxis.crossVectors(yAxis,pole).normalize();pole.crossVectors(xAxis,yAxis)
    const bend=Math.acos(clamp((d*d-.307**2-.276**2)/(2*.307*.276),-1,1))
    local.setFromRotationMatrix(armFrame.makeBasis(xAxis,yAxis,pole)).multiply(qx.setFromAxisAngle(xUnit,-Math.acos(clamp((d*d+.307**2-.276**2)/(.614*d),-1,1))))
    upper.quaternion.copy(parent).multiply(local).multiply(base)
    lower.quaternion.setFromAxisAngle(xUnit,bend)
    palm.quaternion.copy(rig.body.quaternion).multiply(local).multiply(base).multiply(lower.quaternion).invert().multiply(rot).multiply(restPalm)
  }
  const gripEuler=new T.Euler(),xAxis=new T.Vector3(),yAxis=new T.Vector3(),pole=new T.Vector3(),xUnit=new T.Vector3(1,0,0),local=new T.Quaternion(),qx=new T.Quaternion()
  const vehicleRig={}
  const legDrives=rig.limbs.map(l=>{
    const k=l.side>0?'R':'L',leg=at(k+'Thigh'),ankle=at(k+'Ankle')
    return {l,leg,ankle,knee:at(k+'Shin'),base:leg.quaternion.clone(),sole:ankle.getWorldQuaternion(new T.Quaternion()),angles:{}}
  })
  const shoeQ=new T.Quaternion(),solePoint=new T.Vector3(),carFit=new T.Vector3()
  function findRide(){
    const get=name=>root.getObjectByName(name)
    if(!vehicleRig.bike&&get('Bicycle'))vehicleRig.bike={node:get('Bicycle'),steer:get('Steering'),grips:[get('LeftGrip'),get('RightGrip')],crank:get('Crank'),pedals:[get('LeftPedal'),get('RightPedal')]}
    if(!vehicleRig.scooter&&get('CampusScooter'))vehicleRig.scooter={node:get('CampusScooter'),steer:get('ScooterSteering'),grips:[get('ScooterLeftGrip'),get('ScooterRightGrip')]}
    if(!vehicleRig.car&&get('PlayerCar'))vehicleRig.car={node:get('PlayerCar'),steer:get('SteeringWheel')}
    if(!vehicleRig.board&&get('Skateboard'))vehicleRig.board={node:get('Skateboard')}
    if(pose==='ride')return 'bike'
    if(pose==='activity'&&vehicleRig.scooter?.node.visible)return 'scooter'
    if(pose==='activity'&&vehicleRig.board?.node.visible)return 'board'
    if(pose==='sit'&&vehicleRig.car?.node.visible)return 'car'
    return ''
  }
  function soles(vehicle,support){
    const scale=model.scale.x,ref=vehicleRig[vehicle]
    for(const {l,leg,ankle,knee,base,sole,angles} of legDrives){
      const side=l.side
      if(vehicle==='bike'){
        solePoint.copy(ref.pedals[side>0?1:0].position).applyQuaternion(ref.crank.quaternion).add(ref.crank.position)
        solePoint.y+=.018;shoeQ.identity()
      }else if(vehicle==='scooter'){
        solePoint.set(side*.109,.224,-.21);shoeQ.setFromAxisAngle(yUnit,-side*.045)
      }else{
        shoeQ.copy(l.leg.quaternion).multiply(l.knee.quaternion).multiply(l.foot.quaternion)
        solePoint.copy(l.foot.position).applyQuaternion(l.knee.quaternion).add(l.knee.position).applyQuaternion(l.leg.quaternion).add(l.leg.position)
        solePoint.add(carFit.set(0,-.108,-.055).applyQuaternion(shoeQ))
      }
      if(side<0&&support>0)solePoint.lerp(carFit.set(-.238,0,-.071),support)
      solePoint.divideScalar(scale).add(carFit.set(0,.108,.055).applyQuaternion(shoeQ)).sub(pelvis.position).sub(leg.position)
      const {x,y,z}=solePoint
      solveLeg(Math.hypot(x,y),-z,0,angles)
      leg.quaternion.setFromEuler(gripEuler.set(angles.hip,0,Math.atan2(x,-y),'ZXY')).multiply(base)
      knee.quaternion.setFromAxisAngle(xUnit,angles.knee)
      ankle.quaternion.copy(leg.quaternion).multiply(knee.quaternion).invert().multiply(shoeQ).multiply(sole)
    }
  }
  const yUnit=new T.Vector3(0,1,0),umbrella=root.getObjectByName('Umbrella')
  const pad=new T.Vector3(),beforePalm=new T.Quaternion()
  function holdProp({l:{side},lower,palm,k},{item,id,weight}){
    const {edge,wrist:[x,y,z],angles:[pitch,yaw,roll],curl}=handholds[id]
    const w=Math.min(1,weight/(id==='read'||id==='phone'?.75:.48)),scale=model.scale.x
    // The call pose already turns the phone sideways against the cheek.
    rot.copy(rig.body.quaternion)
    if(id!=='call')rot.multiply(item.quaternion)
    wrist.set(side*(edge/scale+x),y,z).applyQuaternion(rot)
    target.copy(item.position).applyQuaternion(rig.body.quaternion).add(rig.body.position).divideScalar(scale).add(wrist)
    rot.multiply(qx.setFromEuler(gripEuler.set(pitch,side*yaw,side*roll,'YXZ')))
    pad.copy(yUnit).applyQuaternion(rot);target.addScaledVector(pad,.075)
    beforePalm.copy(palm.quaternion)
    reach(model,side,target.x,target.y,target.z,pad.x,pad.y,pad.z,w,id==='call'?-.2:-.86)
    // Keep the grip in prop space as the shoulder and elbow move.
    inv.identity()
    for(let b=palm.parent;b!==model;b=b.parent)inv.premultiply(b.quaternion)
    palm.quaternion.copy(beforePalm).slerp(inv.invert().multiply(rot),w)
    // Let the forearm carry pronation without twisting the wrist skin shut.
    qx.set(0,palm.quaternion.y,0,palm.quaternion.w).normalize()
    lower.quaternion.multiply(qx);palm.quaternion.premultiply(qx.invert())
    for(let i=0;i<5;i++)at(k+'Digit'+i).rotation.z=side*T.MathUtils.lerp(.21,curl[i],w)
  }
  function sync(handlingGoods=false){
    if(!driven){
      for(const part of sleeves)part.morphTargetInfluences[part.morphTargetDictionary.Handle]=0
      return
    }
    const vehicle=findRide(),support=vehicle==='bike'||vehicle==='scooter'?1-smoothstep(pace,.05,.8):0
    const onBars=vehicle==='bike'||vehicle==='scooter'
    for(const part of sleeves)if(part.morphTargetDictionary?.Handle!==undefined)part.morphTargetInfluences[part.morphTargetDictionary.Handle]=onBars?1:0
    appearance(vehicle)
    model.position.copy(frame.position);model.quaternion.copy(frame.quaternion)
    for(const [b,r] of rest)b.quaternion.copy(r)
    pelvis.position.copy(rig.body.position);pelvis.position.y+=.01
    if(vehicle){
      pelvis.position.divideScalar(model.scale.x)
      if(vehicle==='bike')pelvis.position.y=(1.019-.006*Number(rig.female))/model.scale.x
      if(support){
        pelvis.position.x-=.087*support
        pelvis.position.y=T.MathUtils.lerp(pelvis.position.y,.873,support)
        pelvis.position.z=T.MathUtils.lerp(pelvis.position.z,.026,support)
      }
    }
    if(pose==='lie')pelvis.position.y-=.066
    spine.quaternion.copy(rig.body.quaternion)
    for(const {b,parent,driver,base} of binds)b.quaternion.copy(parent).multiply(driver.quaternion).multiply(base)
    if(vehicle)soles(vehicle,support)
    const held=rig.heldProp
    // A basket can reclaim a hidden book or phone's grip before the next draw.
    if(handlingGoods&&held?.item&&!held.item.visible)held.item=null
    for(const pair of restArm){
      const {l:limb,k}=pair,grip=limb.hand.children[0].visible
      if(!vehicle&&held?.item&&pose!=='fall'&&(limb.side>0||held.id==='read'||held.id==='phone')){
        holdProp(pair,held);continue
      }
      if(vehicle==='scooter'||pose==='ride'||pose==='row'||pose==='sit'||pose==='stroke'&&limb.side>0)gripPose(pair,vehicle)
      if(!onBars)for(let j=0;j<5;j++)at(k+'Digit'+j).rotateZ(limb.side*(grip?1.39:.21))
    }
    if(!vehicle&&umbrella?.visible&&pose!=='fall'){
      // Keep the original driver at the shaft and offset the visible palm by its grip radius.
      const size=umbrella.scale.x
      target.copy(umbrella.position);target.y-=.802*size
      target.sub(model.position).applyQuaternion(inv.copy(model.quaternion).invert()).divideScalar(model.scale.x)
      target.x+=.046
      gripProp(model,1,target,.6,.63,smoothstep(size,0,.23))
    }
    at('Pack').rotateX(.018*Math.sin(clock*5)+(vehicle==='bike'?.042:0));at('Hair').rotateX(.034*Math.sin(clock*4-.8))
    rig.afterPose?.(model,pose,vehicle)
  }
  const matrices=model.updateMatrixWorld
  model.updateMatrixWorld=function(force){sync();root.userData.transit?.apply(model);wardrobe.correct();fingers();matrices.call(this,force)}
  function control(t,action,speed){
    reset();driven=true;clock=t;pose=action;pace=speed;frame.visible=model.visible=true;sync()
    player.drive(action,findRide())
  }
  const player=clipPlayer(model,source.animations,source.strides),{mixer,sample}=player,foot=footwork(root,at,player)
  const color=new T.Color()
  const colors=rig.body.children.find(o=>o.isMesh).geometry.attributes.color
  let index=0
  while(index<colors.count&&color.fromBufferAttribute(colors,index).getHex()!==shirt)index++
  male.castShadow=female.castShadow=true
  male.receiveShadow=female.receiveShadow=true
  root.add(model)
  // The mixer skips unchanged tracks. Restore the sampled pose before solving
  // new contacts, including frames where the gait clock is held still.
  const saved=[]
  model.traverse(o=>{if(o.isBone)saved.push([o,o.quaternion.clone()])})
  const savedPosition=pelvis.position.clone()
  let last=null,speedBefore=0,yaw=0,turn=0,move=0,stepTime=0,direction=1,side=0
  let turnProgress=1,turnSign=0,sweep=0,turnQuiet=1,collect=0,stopPhase=0
  // Progress of the push into a run and of the lean against a sudden stop.
  let burst=1,brake=1
  const accents=()=>{
    if(burst<1)player.overlay('Sprint Start',.16+.84*burst,.74*smoothstep(burst,0,.2)*(1-smoothstep(burst,.45,1)))
    if(brake<1)player.overlay(hard?'Hard Stop':'Run Stop',brake,.84*smoothstep(brake,0,.16)*(1-smoothstep(brake,.52,1)))
  }
  let airTime=0,landTime=1,wasAir=false,drive=0,swimming=false,treadTime=0,stroke=0,crawl=0
  let breastClock=0,crawlClock=0,breathSide=1
  let settling=null
  // Height of the lake surface on the model: at the collarbone while treading,
  // under the chin in breaststroke and along the spine in the front crawl.
  const kick=[at('LThigh'),at('RThigh')]
  const waterline={tread:1.235,breast:.990,crawl:.845}
  function waterPose(scale){
    // Shoulders rise as the arms sweep in, then the glide settles lower.
    const rise=.5-.5*Math.cos(2*Math.PI*(breastClock-.12)),bob=Math.sin(treadTime*2.35)
    const swim=T.MathUtils.lerp(waterline.breast-.035*rise,waterline.crawl+.012*Math.sin(4*Math.PI*crawlClock),crawl)
    model.position.y=swimRootDepth-T.MathUtils.lerp(waterline.tread-.014*bob,swim,stroke)*scale
    // Look ahead between breaths, roll the face clear beside the lifted arm.
    const breath=smoothstep(crawlClock,.20,.31)*(1-smoothstep(crawlClock,.42,.53))*breathSide*crawl*stroke
    head.rotateX((.30*(1-breath)*crawl-.10*(1-crawl))*stroke)
    head.rotateY(-.92*breath)
    chest.rotateY(-.10*breath)
    // Keep the flutter kick just under the surface.
    for(const thigh of kick)thigh.rotateX(.29*crawl*stroke)
  }
  let waveStart=null
  const waveDuration=source.animations.find(c=>c.name==='Wave')?.duration
  function reset(){
    if(last===null)return
    last=null;turnProgress=1;turnSign=0;turnQuiet=1;sweep=0;collect=0;burst=brake=1;foot.reset()
  }
  function update(t,phase,speed,lift,floor,options){
    // A bank can stop the controller in one step. Switch to Tread on that
    // frame and blend out the last displayed pose, outside the mixer cache.
    if(!options.swim||last===null||t<last||t-last>.3||speed>.03)settling=null
    else if(swimming&&stroke>0&&!settling){
      settling={start:last,offset:model.position.clone(),hip:pelvis.position.clone(),
        joints:saved.map(([bone])=>[bone,bone.quaternion.clone()])}
    }
    if(driven)for(const part of sleeves)if(part.morphTargetDictionary?.Handle!==undefined)part.morphTargetInfluences[part.morphTargetDictionary.Handle]=0
    driven=false;model.position.setScalar(0);model.quaternion.identity();clock=t;pose=options.pose;pace=speed
    const {swim=false,forward=1,lateral=0,vertical=0}=options
    if(last!==null&&(t<last||t-last>.3||!!swim!==swimming))reset()
    const first=last===null,dt=first?0:t-last,active=smoothstep(speed,.03,.65)
    const delta=root.rotation.y-yaw,angle=Math.atan2(Math.sin(delta),Math.cos(delta))
    const norm=Math.hypot(forward,lateral)||1
    if(last===null){
      move=active;turn=drive=airTime=0;landTime=1;wasAir=false
      side=lateral/norm;direction=forward/norm;stepTime=1
    }else if(dt>0){
      const accel=(speed-speedBefore)/dt
      drive=damp(drive,clamp(accel/10,-1,1),10,dt)
      const rate=angle/dt
      turn=damp(turn,clamp(rate/4,-1,1),12,dt)
      turnQuiet+=dt
      if(Math.abs(rate)>.26){
        if(turnQuiet>.14||Math.sign(rate)!==turnSign){turnProgress=0;sweep=0;turnSign=Math.sign(rate)}
        turnQuiet=0;sweep+=Math.abs(angle)
      }
      turnProgress=Math.min(1,turnProgress+dt*(turnQuiet>.055?3.9:1.48))
      if(turnProgress===1&&turnQuiet<.055){turnProgress=0;sweep=0}
      move=damp(move,active,speed>.1?13:9,dt)
      // Left to decay, this weight becomes so small after a minute and a half of
      // standing that the blend divides by zero and the legs disappear.
      if(!active&&move<1e-4)move=0
      if(active){side=damp(side,lateral/norm,13,dt);direction=damp(direction,forward/norm,13,dt)}
      if(speedBefore<.12&&speed>=.12){stepTime=0;peak=0;collect=0}
      if(speedBefore>.25&&speed<=.25){stepTime=0;collect=peak;stopPhase=phase}
      stepTime+=dt
      const straight=direction>.6&&!lift&&!swim
      if(straight&&speedBefore<=2.7&&speed>2.7&&accel>4)burst=0
      if(straight&&brake===1&&speedBefore>2.7&&accel<-6){brake=0;hard=peak>5.6}
      burst=Math.min(1,burst+dt*(accel<-2||lift?5:1.9));brake=Math.min(1,brake+dt*(accel>2||lift?5:1.16))
    }
    last=t;speedBefore=speed;yaw=root.rotation.y;swimming=!!swim
    peak=Math.max(peak,speed)
    const isFemale=rig.female,scale=bodyScale(isFemale)
    model.visible=true;frame.visible=false;model.scale.setScalar(scale)
    appearance()
    for(const [bone,rotation] of saved)bone.quaternion.copy(rotation)
    pelvis.position.copy(savedPosition)
    player.begin()
    const u=euclideanModulo(phase/(2*Math.PI),1)
    let stairs=false,air=0
    if(pose!=='wave'||swim||speed>.12||lift||!waveDuration)waveStart=null
    else waveStart??=t
    if(swim){
      // Allow a swimmer's reach before the controller meets the shore.
      // Start sculling while there is still room to lower the legs.
      const {x,z}=root.position,reach=.48+.34*speed
      const atBank=speed>.03&&canSwim(x,z)&&!canSwim(x-reach*Math.sin(yaw),z-reach*Math.cos(yaw))
      const effort=atBank?0:smoothstep(speed,.04,.81)
      stroke=first||speed<=.03?effort:damp(stroke,effort,7,dt)
      // An easy breaststroke at cruising pace, front crawl once Shift is held.
      const {cruise,max}=speeds.swim,fast=smoothstep(speed,cruise*1.06,cruise+(max-cruise)*.55)
      crawl=first?fast:damp(crawl,fast,4.5,dt)
      treadTime+=dt
      breastClock=euclideanModulo(breastClock+dt*(.30+.21*speed),1)
      const next=crawlClock+dt*(.33+.19*speed)
      if(next>=1)breathSide=1-breathSide
      crawlClock=euclideanModulo(next,1)
      sample('Breaststroke',stroke*(1-crawl),breastClock)
      sample('Swim',stroke*crawl,crawlClock);player.loop('Tread',treadTime,1-stroke)
    }else{
      model.position.y=0
      if(lift>0){airTime+=dt;landTime=1}
      else{landTime=wasAir?0:landTime+dt;airTime=0}
      wasAir=lift>0
      air=smoothstep(lift,0,.28)
      const land=landTime<.4?Math.sin(Math.PI*landTime/.4):0
      const start=stepTime<.44?Math.sin(Math.PI*stepTime/.44)*.42:0
      const bend=Math.min(1,Math.abs(turn)*1.55)*(.42-.18*move)*Math.sin(Math.PI*turnProgress)
      const base=(1-air)*(1-land),gait=base*(1-start)*(1-bend)
      sample('Jump',air,clamp(airTime/.76,.17,.84))
      sample('Land',land,landTime/.4)
      sample(collect?'Walk Stop':'Walk Start',base*start,stepTime/.44)
      const around=smoothstep(sweep,1.57,2.01)
      sample(turnSign>0?'Turn Left':'Turn Right',base*(1-start)*bend*(1-around),turnProgress)
      sample(turnSign>0?'Turn Around L':'Turn Around R',base*(1-start)*bend*around,turnProgress)
      const wavePhase=waveStart===null?0:euclideanModulo(t-waveStart,waveDuration+.32)/waveDuration
      const wave=gait*(1-move)*waveWeight(wavePhase)
      const still=gait*(1-move)-wave
      if(pose==='chat')player.loop('Talk',t,still)
      else player.idle(t,still)
      if(wave)sample('Wave',wave,wavePhase)
      const walk=gait*move
      const p=root.position,s=(Math.sin(yaw)*direction-Math.cos(yaw)*side)*.39
      const c=(Math.cos(yaw)*direction+Math.sin(yaw)*side)*.39
      const rise=floor?floor(p.x-s,p.z-c)-floor(p.x+s,p.z+c):0
      stairs=!!floor&&Math.abs(rise)>.045&&stepSurface(floor,p.x,p.z,Math.atan2(-s,c))
      if(stairs&&rise>0){
        const running=smoothstep(speed,2.4,3.6)
        sample('Stairs Up',walk*(1-running),u);sample('Stairs Run',walk*running,u)
      }else if(stairs)sample('Stairs Down',walk,u)
      else if(walk){
        // Turn from one direction into the next through both takes.
        const across=smoothstep(Math.abs(side),.5,.86),back=smoothstep(-direction,.12,.5)
        const {slow,fast,jog,run,sprint}=gaitBlend(speed),ahead=walk*(1-across)*(1-back)
        player.travel([[side<0?'Strafe Left':'Strafe Right',walk*across],['Backward',walk*(1-across)*back],
          ['Slow Walk',ahead*slow],['Walk',ahead*(1-slow-fast)],['Fast Walk',ahead*(fast-jog)],
          ['Jog',ahead*(jog-run)],['Run',ahead*(run-sprint)],['Sprint',ahead*sprint]],phase,2*stepLength(speed)/scale)
      }
    }
    mixer.update(0)
    for(const [bone,rotation] of saved)rotation.copy(bone.quaternion)
    savedPosition.copy(pelvis.position)
    if(swim){
      waterPose(scale)
      if(settling){
        const weight=1-smoothstep(t-settling.start,0,.2)
        model.position.lerp(settling.offset,weight)
        pelvis.position.lerp(settling.hip,weight)
        for(const [bone,from] of settling.joints)bone.quaternion.slerp(from,weight)
        if(!weight)settling=null
      }
    }else{
      if(options.corrections!==false){
        chest.rotateZ(turn*(.024+.126*smoothstep(speed,1.7,5)))
        chest.rotateX(-.065*drive)
        head.rotateY(.18*turn);head.rotateZ(-.044*turn)
      }
      if(lift>0)pelvis.position.y-=.048*smoothstep(vertical,0,4)
      if(air===1||options.ik===false)foot.reset()
      else foot.update(phase,speed,scale,move,floor,stairs,direction,side,dt,air,options.onStep,collect&&stepTime<.42?Math.sin(Math.PI*stepTime/.42)*Math.sign(Math.cos(stopPhase)):0,accents)
    }
  }
  return {model,mixer,player,feet:foot.feet,update,reset,control,sync}
}
