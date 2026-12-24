import * as T from 'three'
import {Body,Box,Plane,Vec3,World} from 'cannon-es'
import {footprints,ground,insideBlock} from '../../world/map/layout.js'
import {paint} from '../../shared/utils/draw.js'

const stone=[0xc7b697,0x8d8577,0x944a36,0x67392c,0x484a48,0xe0d3b7]
const sample=a=>a[Math.floor(Math.random()*a.length)]
const spread=()=>Math.random()*2-1

function flameMap(){
  return paint(128,192,ctx=>{
    const glow=ctx.createRadialGradient(64,132,2,64,132,62)
    glow.addColorStop(0,'#ffd853d9');glow.addColorStop(1,'#ff691000')
    ctx.fillStyle=glow;ctx.fillRect(0,0,128,192)
    const plume=ctx.createLinearGradient(0,178,0,3)
    for(const [at,color] of [[0,'#ff5c0d05'],[.11,'#fffec6'],[.32,'#ffdb40'],[.61,'#ff7709'],[1,'#ff401000']])plume.addColorStop(at,color)
    ctx.fillStyle=plume;ctx.beginPath();ctx.moveTo(65,179)
    ctx.bezierCurveTo(6,159,32,136,22,85);ctx.quadraticCurveTo(23,96,43,110)
    ctx.bezierCurveTo(27,55,88,52,67,1);ctx.bezierCurveTo(119,62,67,66,91,113)
    ctx.quadraticCurveTo(112,90,104,71);ctx.bezierCurveTo(110,92,129,159,65,179);ctx.fill()
  })
}

function scorch(){
  return paint(256,256,ctx=>{
    ctx.translate(128,128)
    for(let i=0;i<20;i++){
      ctx.rotate(Math.random()*.9);ctx.beginPath();ctx.moveTo(0,0)
      for(let j=1;j<=6;j++)ctx.lineTo(j*(12+Math.random()*8),spread()*8)
      ctx.lineWidth=1+Math.random()*2;ctx.strokeStyle='#352a24b0';ctx.stroke()
    }
    for(const [r,c] of [[88,'#33252180'],[71,'#897463'],[60,'#4a3830'],[48,'#242527']]){
      ctx.beginPath()
      for(let i=0;i<46;i++){
        const a=i*Math.PI/23,d=r*(1+spread()*.15)
        ctx.lineTo(Math.sin(a)*d,Math.cos(a)*d)
      }
      ctx.closePath();ctx.fillStyle=c;ctx.fill()
    }
  })
}

// Use a fixed number of rigid bodies. Sleeping pieces return to the pool and
// the settled rubble is drawn in one batch, even after a long round.
export function debris(group,small){
  const capacity=small?28:60,fireLimit=small?5:10
  const physics=new World({gravity:new Vec3(0,-17,0),allowSleep:true})
  physics.solver.iterations=4
  const floor=new Body({mass:0,shape:new Plane(),collisionFilterGroup:1,collisionFilterMask:2})
  floor.quaternion.setFromEuler(-Math.PI/2,0,0);physics.addBody(floor)
  const batches=[],model=new T.Object3D(),color=new T.Color()
  function batch(name,geo,mat,count){
    const m=new T.InstancedMesh(geo,mat,count);m.name=name;m.count=0;m.frustumCulled=false
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);group.add(m);batches.push(m);return m
  }
  const chunks=batch('Flying masonry',new T.BoxGeometry(),new T.MeshLambertMaterial(),capacity)
  const rubble=batch('Settled rubble',new T.BoxGeometry(),new T.MeshLambertMaterial(),small?480:1050)
  const marks=batch('Craters',new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),new T.MeshBasicMaterial({map:scorch(),transparent:true,depthWrite:false}),32)
  const fire=batch('Flames',new T.PlaneGeometry(),new T.MeshBasicMaterial({map:flameMap(),transparent:true,depthWrite:false}),fireLimit*7)
  fire.renderOrder=2
  const smoke=batch('Dust',new T.IcosahedronGeometry(.5,1),new T.MeshLambertMaterial({transparent:true,opacity:.39,depthWrite:false}),fireLimit*6)
  const embers=batch('Sparks',new T.OctahedronGeometry(.5),new T.MeshBasicMaterial(),fireLimit*8)
  const fires=[],pits=[],pieces=Array.from({length:capacity},(_,i)=>{
    const scale=new T.Vector3(.32+.12*(i%4),.21+.11*(i%3),.28+.1*(i%5))
    const body=new Body({mass:1,shape:new Box(new Vec3(scale.x/2,scale.y/2,scale.z/2)),collisionFilterGroup:2,collisionFilterMask:1,angularDamping:.25})
    return {scale,body,life:0,y:0,tint:0}
  })
  let cursor=0,other=0,mark=0,slow=0
  function add(m,i,c){
    model.updateMatrix();m.setMatrixAt(i,model.matrix)
    if(c!=null)m.setColorAt(i,color.setHex(c))
    m.count=Math.max(m.count,i+1)
  }
  function commit(m){
    m.instanceMatrix.needsUpdate=true
    if(m.instanceColor)m.instanceColor.needsUpdate=true
  }
  function scatter(p,n,wood=false){
    n=slow>.055?Math.ceil(n*.55):n
    for(let i=0;i<n;i++){
      const s=pieces[cursor++%capacity],b=s.body
      if(!s.life)physics.addBody(b)
      s.y=ground(p.x,p.z);s.life=3.5+Math.random();s.tint=wood?sample([0x613b23,0x936034,0x839d44]):sample(stone)
      b.position.set(p.x+spread()*.8,Math.max(.6,p.y-s.y+spread()),p.z+spread()*.8)
      b.quaternion.setFromEuler(spread()*3,spread()*3,spread()*3)
      b.velocity.set(spread()*6,1+Math.random()*6,spread()*6);b.angularVelocity.set(spread()*8,spread()*8,spread()*8)
      b.aabbNeedsUpdate=true;b.wakeUp()
    }
  }
  function ignite(p,scale=1,id){
    if(fires.length>=fireLimit)fires.shift()
    fires.push({p:p.clone(),age:0,scale,id,base:p.y})
  }
  function lower(id,amount){
    for(const f of fires)if(f.id===id)f.p.y=Math.max(.12,f.base-amount)
  }
  function impact(p,{wood=false,road=false,water=false,power=1,id}={}){
    if(water)return
    scatter(p,(small?7:13)*power,wood);ignite(p,power===2?1.38:1,id)
    if(road){
      const i=mark++%32,size=power===2?7:5
      model.position.set(p.x,p.y+.055,p.z);model.rotation.set(0,spread()*3,0);model.scale.set(size,1,size)
      add(marks,i);commit(marks);pits[i]={x:p.x,z:p.z,r:size*.29}
    }
  }
  function collapse(b){
    const p=b.last.clone();p.y=ground(p.x,p.z)+.45
    if(b.span){for(const f of fires)if(f.id===b.id)f.age=6;return}
    const block=footprints.find(f=>f.site===b.id)
    const w=block?.box.w??Math.min(b.size.x,42),d=block?.box.d??b.size.z
    const count=small?46:90
    for(let i=0;i<count;i++){
      let x,z
      for(let j=0;j<12;j++){
        x=(block?.box.x??b.center.x)+spread()*w*.5;z=(block?.box.z??b.center.z)+spread()*d*.5
        if(!block||insideBlock(block,x,z))break
      }
      const h=.35+Math.random()*1.5
      model.position.set(x,ground(x,z)+h*.24,z);model.scale.set(1.1+Math.random()*3,h,1+Math.random()*2.5)
      model.rotation.set(spread()*.4,spread()*3,spread()*.36)
      add(rubble,other++%rubble.instanceMatrix.count,sample(stone))
      if(i<3)ignite(model.position,1.5)
    }
    commit(rubble);ignite(p,2.2);scatter(p,small?14:28)
  }
  function update(dt,camera){
    slow+=(dt-slow)*.06
    if(physics.bodies.length>1){
      physics.step(1/60,dt,3);chunks.count=0
      for(const s of pieces)if(s.life>0){
        const b=s.body
        s.life=Math.max(0,s.life-dt)
        if(!s.life){physics.removeBody(b);continue}
        model.position.copy(b.position);model.position.y+=s.y;model.quaternion.copy(b.quaternion)
        model.scale.copy(s.scale).multiplyScalar(Math.min(1,s.life*2));add(chunks,chunks.count,s.tint)
      }
      commit(chunks)
    }
    if(!fires.length)return
    fire.count=smoke.count=embers.count=0
    for(let j=fires.length-1;j>=0;j--){
      const f=fires[j],t=f.age+=dt,{x,y,z}=f.p,s=f.scale*Math.min(1,(6-t)*.6)
      if(t>=6){fires.splice(j,1);continue}
      const flash=Math.max(0,1-t*2.7)
      for(let i=0;i<7;i++){
        const angle=i*2.4+t*.35,r=s*(.18+i*.095),h=s*(2.4-i*.14+.58*Math.sin(t*12+i*3)+flash*1.6)
        model.position.set(x+Math.sin(angle)*r,y+h*.4,z+Math.cos(angle)*r)
        if(camera)model.quaternion.copy(camera.quaternion)
        model.rotateZ(.19*Math.sin(t*7+i));model.scale.set(s*(.94+flash*1.1),h,1)
        add(fire,fire.count,i<3?0xffffff:0xffbd86)
      }
      for(let i=0;i<6;i++){
        const u=(t*.38+i/6)%1
        model.position.set(x+Math.sin(i*4+t)*s*.6+u*u*2,y+s*(.78+u*5),z+Math.cos(i*4+t)*s*.6)
        model.rotation.set(i,t*.6,i*.64);model.scale.setScalar(s*(1.5+u*1.4)*Math.min(1,(1-u)*3,t*4))
        add(smoke,smoke.count,i%2?0x706b63:0x999487)
      }
      for(let i=0;i<8;i++){
        const u=(t*.8+i/8)%1,a=i*2.4,d=s*(.5+u+flash*4)
        model.position.set(x+Math.sin(a)*d,y+s*(u*3+.2),z+Math.cos(a)*d)
        model.scale.set(.095*s,.27*s,.095*s);add(embers,embers.count,0xffdd66)
      }
    }
    commit(fire);commit(smoke);commit(embers)
  }
  function reset(){
    for(const s of pieces)if(s.life){physics.removeBody(s.body);s.life=0}
    for(const m of batches)m.count=0
    fires.length=pits.length=cursor=other=mark=0
  }
  function dispose(){
    reset();marks.material.map.dispose();fire.material.map.dispose()
    for(const m of batches){m.removeFromParent();m.geometry.dispose();m.material.dispose();m.dispose()}
  }
  return {impact,collapse,lower,update,reset,dispose,pits,fires,chunks,capacity,fireLimit}
}
