import {Body,Box,Sphere,Plane,World,ConeTwistConstraint,HingeConstraint,Vec3} from 'cannon-es'
import {Vector3,Quaternion,MathUtils,Matrix4} from 'three'
import {Capsule} from 'three/addons/math/Capsule.js'

const {clamp,smoothstep}=MathUtils
const v=(x=0,y=0,z=0)=>new Vec3(x,y,z)
const axisX=new Vector3(1,0,0),identity=new Quaternion()
const bindings=new WeakMap(),takes=new WeakMap(),rotation=new Quaternion()

// Cache the local rest basis from the inverse binds, not the pose at impact.
function bind(model){
  if(bindings.has(model))return bindings.get(model)
  const skin=model.getObjectByName('FaceM').skeleton,links={}
  for(const [i,bone] of skin.bones.entries()){
    const inverse=new Quaternion().setFromRotationMatrix(skin.boneInverses[i].clone().extractRotation(skin.boneInverses[i]))
    const parent=links[bone.parent.name]?.inverse||identity
    links[bone.name]={bone,inverse,parent,bind:inverse.clone().invert(),matrix:new Matrix4(),skin:new Matrix4()}
  }
  bindings.set(model,links);return links
}

// Only rotations and local hip height belong to the take. The impulse owns world travel.
export function sampleImpact(model,name,time,weight){
  if(!weight)return false
  const clip=model.animations.find(c=>c.name===name)
  if(!clip)return false
  const links=bind(model)
  if(!takes.has(clip)){
    const channels=[]
    for(const track of clip.tracks){
      const [bone,property]=track.name.split('.')
      if(links[bone]&&(property==='quaternion'||track.name==='Pelvis.position')){
        channels.push({bone,height:property==='position',sampler:track.createInterpolant()})
      }
    }
    takes.set(clip,channels)
  }
  const t=clamp(time,0,1)*clip.duration
  for(const {bone,height,sampler} of takes.get(clip)){
    const target=links[bone].bone,value=sampler.evaluate(t)
    if(height)target.position.y=MathUtils.lerp(target.position.y,value[1],weight)
    else target.quaternion.slerp(rotation.fromArray(value).normalize(),weight)
  }
  return true
}

// Project the visible outfit onto the vertical axis, including the backpack
// and hair. Only vertex heights are needed, so reuse four coefficients per bone.
export function clearContacts(model,air,contact=0){
  const links=bind(model),{bones,boneInverses}=model.getObjectByName('FaceM').skeleton
  const lift=air/(model.scale.y*(model.parent?.scale.y||1))
  const rows=links.rows??=new Float64Array(bones.length*4)
  let low=Infinity
  for(let i=0;i<bones.length;i++){
    const b=bones[i],link=links[b.name]
    link.matrix.compose(b.position,b.quaternion,b.scale)
    if(b.parent.isBone)link.matrix.premultiply(links[b.parent.name].matrix)
    link.skin.multiplyMatrices(link.matrix,boneInverses[i])
    const m=link.skin.elements
    rows[4*i]=m[1];rows[4*i+1]=m[5];rows[4*i+2]=m[9];rows[4*i+3]=m[13]
  }
  model.traverseVisible(part=>{
    if(!part.isSkinnedMesh)return
    const {position,skinIndex,skinWeight}=part.geometry.attributes
    const points=position.array,ids=skinIndex.array,weights=skinWeight.array
    const morphs=part.geometry.morphAttributes.position,active=[]
    if(morphs)for(const [i,w] of part.morphTargetInfluences.entries())if(w)active.push({w,p:morphs[i].array})
    for(let i=0,k=0;i<points.length;i+=3,k+=4){
      let x=points[i],h=points[i+1],z=points[i+2]
      for(let n=0;n<active.length;n++){
        const {w,p}=active[n]
        x+=p[i]*w;h+=p[i+1]*w;z+=p[i+2]*w
      }
      let y=0
      for(let j=0;j<4;j++){
        const weight=weights[k+j]
        if(!weight)continue
        const a=ids[k+j]*4
        y+=weight*(rows[a]*x+rows[a+1]*h+rows[a+2]*z+rows[a+3])
      }
      if(y<low)low=y
    }
  })
  if(Number.isFinite(low))links.Pelvis.bone.position.y-=Math.min(low+lift,low*contact)
}

export function activeRagdoll(root,world,launch,hit){
  const sim=new World({gravity:v(0,-9.81,0)})
  sim.solver.iterations=16;sim.defaultContactMaterial.friction=.52;sim.defaultContactMaterial.restitution=.075
  const floor=new Body({mass:0,shape:new Plane(),collisionFilterGroup:1,collisionFilterMask:2})
  floor.quaternion.setFromEuler(-Math.PI/2,0,0);sim.addBody(floor)
  const origin=root.position.clone(),yaw=root.quaternion.clone(),inverse=yaw.clone().invert()
  const {nx,nz,vertical,wrap}=launch,offset=clamp(hit.offset||0,-1,1)
  const horizontal=launch.horizontal,vx=launch.vx??nx*horizontal,vz=launch.vz??nz*horizontal
  // Struck at the shins, the body folds back over the bonnet. Any other
  // contact is close to chest height and topples it away from the vehicle.
  const spin=launch.spin*(wrap?-.62:1),spot={x:0,z:0}
  const parts=[],joints=[],p=new Vector3(),q=new Quaternion(),other=new Quaternion(),local=new Quaternion()
  const probe=new Capsule(new Vector3(),new Vector3(),.08)
  function part(name,mass,x,y,z,r,h,d){
    p.set(x,y,z).applyQuaternion(yaw).add(origin)
    const shape=h?new Box(v(r,h,d)):new Sphere(r)
    const b=new Body({mass,shape,position:v(p.x,p.y,p.z),linearDamping:.16,angularDamping:.51,collisionFilterGroup:2,collisionFilterMask:1})
    b.quaternion.copy(yaw);b.jointName=name;b.contactRadius=r
    const lead=wrap?1.24-.36*clamp(y,.2,1.6):1
    b.velocity.set(vx*lead,vertical,vz*lead)
    b.angularVelocity.set(nz*spin,offset*spin*.73,-nx*spin)
    sim.addBody(b);parts.push(b);return b
  }
  function connect(a,b,x,y,z,angle,twist,hinge=0){
    p.set(x,y,z).applyQuaternion(yaw).add(origin)
    const pin=v(p.x,p.y,p.z),axis=hinge?v(1):v(0,1)
    const options={pivotA:a.pointToLocalFrame(pin),pivotB:b.pointToLocalFrame(pin),axisA:axis,axisB:axis,angle,twistAngle:twist,collideConnected:false}
    sim.addConstraint(hinge?new HingeConstraint(a,b,options):new ConeTwistConstraint(a,b,options))
    joints.push({a,b,hinge,angle})
  }
  const hips=part('Pelvis',12,0,.91,0,.155,.11,.12),chest=part('Spine',21,0,1.21,0,.184,.25,.14)
  const head=part('Neck',5,0,1.61,-.02,.144)
  connect(hips,chest,0,.96,0,.46,.35);connect(chest,head,0,1.438,0,.43,.45)
  for(const s of [-1,1]){
    const k=s<0?'L':'R'
    const arm=part(k+'Arm',2.4,s*.194,1.24,0,.071,.146,.067),fore=part(k+'Forearm',1.6,s*.194,.95,0,.051,.14,.055)
    const leg=part(k+'Thigh',6.3,s*.099,.695,0,.09,.204,.09),calf=part(k+'Shin',3.8,s*.099,.28,0,.064,.213,.072)
    connect(chest,arm,s*.194,1.397,0,1.32,.65);connect(arm,fore,s*.194,1.09,0,2.21,0,1)
    connect(hips,leg,s*.099,.903,0,1.08,.36);connect(leg,calf,s*.099,.487,0,2.1,0,-1)
  }
  // r x J turns an offset impact into yaw and a lateral hit into a roll.
  const push=clamp(horizontal*5,3,33)*(wrap?-.5:1),height=clamp((hit.height??1.12)-1.21,-.24,.22)
  chest.applyImpulse(v(nx*push,0,nz*push),v(-nz*.18*offset,height,nx*.18*offset))
  hips.applyImpulse(v(-nx*push,0,-nz*push))
  let faceUp=false
  // The root owns the world position, so compare each part against the same
  // vehicle after removing the drift between the root and the solver's hips.
  function press(b,car,groundY){
    car.toLocal(b.position.x-hips.position.x+root.position.x,b.position.z-hips.position.z+root.position.z,spot)
    const r=b.contactRadius,px=car.w+r-Math.abs(spot.x),pz=car.l+r-Math.abs(spot.z)
    if(px<=0||pz<=0)return
    const rise=groundY+(car.deck?.(spot.z)??car.height)+r-b.position.y
    if(rise<=0)return
    if(rise<.42&&rise<px&&rise<pz){
      b.position.y+=rise
      b.velocity.y=Math.max(b.velocity.y,.35)
      b.velocity.x+=(car.vx-b.velocity.x)*.05;b.velocity.z+=(car.vz-b.velocity.z)*.05
      return
    }
    const c=Math.cos(car.yaw),s=Math.sin(car.yaw),side=px<pz
    const lx=side?Math.sign(spot.x)||1:0,lz=side?0:Math.sign(spot.z)||-1,x=c*lx-s*lz,z=c*lz+s*lx
    const depth=Math.min(side?px:pz,.12),gain=car.vx*x+car.vz*z-b.velocity.x*x-b.velocity.z*z
    b.position.x+=x*depth;b.position.z+=z*depth
    if(gain>0){b.velocity.x+=x*gain;b.velocity.z+=z*gain}
  }
  function step(dt,groundY,car){
    floor.position.y=groundY;floor.aabbNeedsUpdate=true
    sim.step(dt)
    for(const b of parts){
      b.angularVelocity.scale(Math.min(1,10/(b.angularVelocity.length()||1)),b.angularVelocity)
      probe.radius=b.contactRadius
      probe.start.copy(b.previousPosition);probe.end.copy(b.position);probe.end.y+=.001
      const block=world?.capsuleIntersect(probe)
      if(block?.normal&&block.depth>0){
        const n=block.normal,d=Math.min(block.depth,.11)
        b.position.x+=n.x*d;b.position.y+=n.y*d;b.position.z+=n.z*d
        const vn=b.velocity.dot(n)
        if(vn<0){b.velocity.x-=vn*n.x;b.velocity.y-=vn*n.y;b.velocity.z-=vn*n.z}
      }
      if(car&&b!==hips)press(b,car,groundY)
    }
    for(const {a,b,hinge,angle} of joints)if(hinge){
      local.copy(a.quaternion).invert().multiply(other.copy(b.quaternion))
      const phi=2*Math.atan2(local.x*Math.sign(local.w),Math.abs(local.w))*hinge
      if(phi<0||phi>angle){
        local.setFromAxisAngle(axisX,hinge*clamp(phi,0,angle)).premultiply(other.copy(a.quaternion))
        b.quaternion.copy(local);b.angularVelocity.lerp(a.angularVelocity,.45,b.angularVelocity)
      }
    }
    faceUp=p.set(0,0,-1).applyQuaternion(other.copy(chest.quaternion)).y>0
  }
  function pose(model,age,duration,recorded=false){
    const links=bind(model),hip=links.Pelvis.bone
    const rise=recorded?0:smoothstep(age,duration-Math.min(duration*.46,1.38),duration)
    const weight=smoothstep(age,0,.14)*(1-rise)
    const kneel=recorded?0:Math.sin(rise*Math.PI)
    const turn=faceUp?-1:1
    // Blend rotation only. Rest translations preserve the GLB's limb lengths.
    function rotate(name,delta){
      const b=links[name]
      q.copy(b.parent).multiply(delta).multiply(b.bind)
      b.bone.quaternion.slerp(q,weight*(!recorded?1:name==='Pelvis'?.90:.38))
    }
    local.copy(inverse).multiply(other.copy(hips.quaternion))
    rotate('Pelvis',local)
    hip.position.y=MathUtils.lerp(hip.position.y,clamp(hips.position.y-root.position.y,.213,1.01),weight)
    for(const {a,b,hinge,angle} of joints){
      local.copy(a.quaternion).invert().multiply(other.copy(b.quaternion))
      if(hinge){
        const phi=2*Math.atan2(local.x*Math.sign(local.w),Math.abs(local.w))*hinge
        local.setFromAxisAngle(axisX,hinge*clamp(phi,0,angle))
      }else if(local.angleTo(identity)>angle)local.rotateTowards(identity,local.angleTo(identity)-angle)
      rotate(b.jointName,local)
    }
    links.Spine.bone.rotateX(-turn*.29*kneel)
    for(const k of ['L','R']){
      links[k+'Thigh'].bone.rotateX(.34*kneel);links[k+'Shin'].bone.rotateX(-.52*kneel)
      links[k+'Arm'].bone.rotateZ((k==='L'?-1:1)*kneel*.23*turn)
    }
  }
  return {parts,step,pose,get faceUp(){return faceUp}}
}
