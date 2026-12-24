import * as T from 'three'
import {Body,Box,Plane,Vec3,World} from 'cannon-es'
import {footprints,ground,insideBlock} from '../../world/map/layout.js'
import {paint} from '../../shared/utils/draw.js'

const stone=[0xc7b697,0x8d8577,0x944a36,0x67392c,0x484a48,0xe0d3b7]
const timber=[0x613b23,0x936034,0x839d44]
const bySite=new Map(footprints.map(b=>[b.site,b]))
const sample=a=>a[Math.floor(Math.random()*a.length)]
const spread=()=>Math.random()*2-1

// One frame-time window can lower a tier. Four healthy windows restore one.
// Leave headroom between the two thresholds so a marginal device stays steady.
const mobileBudget=[
  {bodies:28,fires:5,clouds:3,slower:41},
  {bodies:18,fires:4,clouds:2,slower:55,faster:36},
  {bodies:10,fires:3,clouds:1,faster:45}
]
const desktopBudget=[
  {bodies:60,fires:10,clouds:5,slower:28},
  {bodies:36,fires:7,clouds:3,slower:42,faster:23},
  {bodies:20,fires:4,clouds:2,faster:34}
]
const detail=[
  {flames:7,dust:6,sparks:8,plumes:6},
  {flames:5,dust:3,sparks:4,plumes:4},
  {flames:3,dust:1,sparks:2,plumes:2},
  {flames:1,dust:0,sparks:0,plumes:1}
]
const sparkX=Array.from({length:8},(_,i)=>Math.sin(i*2.4)),sparkZ=Array.from({length:8},(_,i)=>Math.cos(i*2.4))
const nearFirst=(a,b)=>b.priority-a.priority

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

// Bake the soft edges once, so even a single distant layer reads as masonry dust.
function dustMap(){
  return paint(96,96,ctx=>{
    for(let i=0;i<18;i++){
      const d=Math.sqrt(i)*5.5,x=48+Math.sin(i*2.4)*d,y=48+Math.cos(i*2.4)*d,r=42-d*.76
      const puff=ctx.createRadialGradient(x,y,0,x,y,r)
      puff.addColorStop(0,'#fffffff0');puff.addColorStop(.45,'#ffffff64');puff.addColorStop(1,'#ffffff00')
      ctx.fillStyle=puff;ctx.fillRect(0,0,96,96)
    }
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
  const levels=small?mobileBudget:desktopBudget
  const {bodies:capacity,fires:fireLimit}=levels[0]
  let tier=0,budget=levels[0],sampleTime=0,frames=0,healthy=0,eye=null
  const physics=new World({gravity:new Vec3(0,-17,0),allowSleep:true})
  physics.solver.iterations=4
  const floor=new Body({mass:0,shape:new Plane(),collisionFilterGroup:1,collisionFilterMask:2})
  floor.quaternion.setFromEuler(-Math.PI/2,0,0);physics.addBody(floor)
  // Only the horizontal plane can collide with a shard in this private world.
  physics.broadphase.collisionPairs=({bodies},a,b)=>{
    for(let i=1;i<bodies.length;i++){
      const body=bodies[i]
      if(body.position.y<=body.boundingRadius){a.push(body);b.push(floor)}
    }
  }
  const batches=[],model=new T.Object3D(),color=new T.Color(),origin=new T.Vector3()
  function batch(name,geo,mat,count){
    const m=new T.InstancedMesh(geo,mat,count);m.name=name;m.count=0;m.frustumCulled=false
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);m.userData.tints=new Uint32Array(count)
    group.add(m);batches.push(m);return m
  }
  const chunks=batch('Flying masonry',new T.BoxGeometry(),new T.MeshLambertMaterial(),capacity)
  const rubble=batch('Settled rubble',new T.BoxGeometry(),new T.MeshLambertMaterial(),small?480:1050)
  const marks=batch('Craters',new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),new T.MeshBasicMaterial({map:scorch(),transparent:true,depthWrite:false}),32)
  const fire=batch('Flames',new T.PlaneGeometry(),new T.MeshBasicMaterial({map:flameMap(),transparent:true,depthWrite:false}),fireLimit*7)
  fire.renderOrder=2
  const smoke=batch('Dust',new T.IcosahedronGeometry(.5,1),new T.MeshLambertMaterial({transparent:true,opacity:.39,depthWrite:false}),fireLimit*6)
  const embers=batch('Sparks',new T.OctahedronGeometry(.5),new T.MeshBasicMaterial(),fireLimit*8)
  const dust=batch('Masonry dust',new T.PlaneGeometry(),new T.MeshBasicMaterial({map:dustMap(),transparent:true,opacity:.74,depthWrite:false}),budget.clouds*detail[0].plumes)
  const fires=[],pits=[],pieces=[],clouds=[]
  const pitPool=Array.from({length:marks.instanceMatrix.count},()=>({x:0,z:0,r:0}))
  const plume=()=>({p:new T.Vector3(),age:0,base:0,id:null,scale:1,priority:0})
  const firePool=Array.from({length:fireLimit},plume),cloudPool=Array.from({length:budget.clouds},plume)
  const piecePool=Array.from({length:capacity},(_,i)=>{
    const scale=new T.Vector3(.32+.12*(i%4),.21+.11*(i%3),.28+.1*(i%5))
    const body=new Body({mass:1,shape:new Box(new Vec3(scale.x/2,scale.y/2,scale.z/2)),collisionFilterGroup:2,collisionFilterMask:1,angularDamping:.25})
    return {scale,body,life:0,y:0,tint:0,priority:0}
  })
  let cursor=0,other=0,mark=0,carry=0
  function add(m,i,c){
    model.updateMatrix();m.setMatrixAt(i,model.matrix)
    if(c!=null&&m.userData.tints[i]!==c){
      m.userData.tints[i]=c;m.setColorAt(i,color.setHex(c));m.userData.recolor=true
    }
    m.count=Math.max(m.count,i+1)
  }
  function commit(m){
    m.instanceMatrix.needsUpdate=true
    if(m.userData.recolor){m.instanceColor.needsUpdate=true;m.userData.recolor=false}
  }
  function retire(i){
    const piece=pieces[i]
    physics.removeBody(piece.body)
    pieces[i]=pieces[pieces.length-1];pieces.pop();piecePool.push(piece)
  }
  function release(list,pool,i){
    const f=list[i];f.id=null
    list[i]=list[list.length-1];list.pop();pool.push(f)
  }
  function distance2(p){
    if(!eye)return 0
    const x=p.x-eye.x,z=p.z-eye.z
    return x*x+z*z
  }
  function layersAt(p){
    const dist=distance2(p)
    return detail[dist>125*125?3:Math.min(3,tier+(dist>75*75?2:dist>36*36?1:0))]
  }
  function trim(list,pool,limit){
    if(list.length<=limit)return
    for(const f of list)f.priority=-f.age-distance2(f.p)/900
    list.sort(nearFirst)
    while(list.length>limit)release(list,pool,list.length-1)
  }
  function adapt(dt){
    sampleTime+=Math.min(dt,.08);frames++
    if(sampleTime<.4)return
    const ms=1000*sampleTime/frames
    sampleTime=frames=0
    if(tier<levels.length-1&&ms>budget.slower){
      tier++;healthy=0
    }else if(tier>0&&ms<budget.faster){
      if(++healthy<4)return
      tier--;healthy=0
    }else{healthy=0;return}
    budget=levels[tier]
    physics.solver.iterations=4-tier
    // Rank only on a downgrade, never once per frame. Keep nearby hits visible.
    if(pieces.length>budget.bodies){
      for(const s of pieces)s.priority=s.life-distance2(s.body.position)/900
      pieces.sort(nearFirst)
      while(pieces.length>budget.bodies)retire(pieces.length-1)
      cursor=0
    }
    trim(fires,firePool,budget.fires)
    trim(clouds,cloudPool,budget.clouds)
  }
  function scatter(p,n,wood=false){
    const y=ground(p.x,p.z),palette=wood?timber:stone
    n=Math.ceil(n*budget.bodies/capacity)
    for(let i=0;i<n;i++){
      const fresh=pieces.length<budget.bodies
      const s=fresh?piecePool.pop():pieces[pieces.length-1-cursor++%pieces.length],b=s.body
      s.y=y;s.life=3.5+Math.random();s.tint=sample(palette)
      b.position.set(p.x+spread()*.8,Math.max(.6,p.y-s.y+spread()),p.z+spread()*.8)
      b.quaternion.setFromEuler(spread()*3,spread()*3,spread()*3)
      b.velocity.set(spread()*6,1+Math.random()*6,spread()*6);b.angularVelocity.set(spread()*8,spread()*8,spread()*8)
      b.aabbNeedsUpdate=true;b.wakeUp()
      if(fresh){physics.addBody(b);pieces.push(s)}
    }
  }
  function emit(list,pool,limit,p,scale,id){
    let f
    if(list.length<limit){f=pool.pop();list.push(f)}
    else{
      let worst=-Infinity
      for(const old of list){
        const cost=old.age+distance2(old.p)/900
        if(cost>worst){worst=cost;f=old}
      }
      if(distance2(p)/900>worst+1)return
    }
    f.p.copy(p);f.age=0;f.scale=scale;f.id=id;f.base=p.y
  }
  function ignite(p,scale=1,id){emit(fires,firePool,budget.fires,p,scale,id)}
  function fracture(p,scale=1){
    scatter(p,small?3:6)
    emit(clouds,cloudPool,budget.clouds,p,T.MathUtils.clamp(scale,.5,3))
  }
  function updateClouds(dt,camera){
    dust.count=0
    for(let j=clouds.length-1;j>=0;j--){
      const f=clouds[j],u=(f.age+=dt)/1.55
      if(u>=1){release(clouds,cloudPool,j);continue}
      const {x,y,z}=f.p,n=layersAt(f.p).plumes,s=f.scale
      const reach=s*(.45+u*3.2),size=s*(4+u*4)*Math.min(1,(1-u)*2.5)
      for(let i=0;i<n;i++){
        const r=i?reach:0
        model.position.set(x+sparkX[i]*r+u*u*s,y+s*(u*2.2+i*.13),z+sparkZ[i]*r)
        if(camera)model.quaternion.copy(camera.quaternion)
        else model.quaternion.identity()
        model.rotateZ(i*1.4+u*.55);model.scale.set(size,size*.76,1)
        add(dust,dust.count,i%2?0xc4c1b8:0xf3f0e9)
      }
    }
    if(dust.count)commit(dust)
  }
  function lower(id,amount){
    for(const f of fires)if(f.id===id)f.p.y=Math.max(.12,f.base-amount)
  }
  function impact(p,{wood=false,road=false,water=false,power=1,id}={}){
    if(water)return
    scatter(p,(small?7:13)*power,wood);ignite(p,power===2?1.38:1,id)
    if(road){
      const i=mark++%pitPool.length,size=power===2?7:5,pit=pitPool[i]
      model.position.set(p.x,p.y+.055,p.z);model.rotation.set(0,spread()*3,0);model.scale.set(size,1,size)
      add(marks,i);commit(marks);pit.x=p.x;pit.z=p.z;pit.r=size*.29;pits[i]=pit
    }
  }
  function collapse(b){
    for(const f of fires)if(f.id===b.id)f.age=6
    if(b.span)return
    const p=origin.copy(b.last);p.y=ground(p.x,p.z)+.45
    const block=bySite.get(b.id)
    const w=block?.box.w??Math.min(b.size.x,42),d=block?.box.d??b.size.z
    const count=Math.ceil((small?46:90)*(1-tier*.2))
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
    eye=camera?.position
    if(dt>0)adapt(dt)
    if(pieces.length){
      // Render the current pose directly. Cannon's elapsed-time overload also
      // interpolates every body into a second pose that these batches never use.
      carry+=dt
      for(let i=0;i<3&&carry>=1/60;i++){physics.step(1/60);carry-=1/60}
      if(carry>=1/60)carry%=1/60
      chunks.count=0
      for(let j=pieces.length-1;j>=0;j--){
        const s=pieces[j],b=s.body
        s.life-=dt
        if(s.life<=0||b.sleepState===Body.SLEEPING){retire(j);continue}
        model.position.copy(b.position);model.position.y+=s.y;model.quaternion.copy(b.quaternion)
        model.scale.copy(s.scale).multiplyScalar(Math.min(1,s.life*2));add(chunks,chunks.count,s.tint)
      }
      if(chunks.count)commit(chunks)
      else carry=0
    }
    if(clouds.length)updateClouds(dt,camera)
    if(!fires.length)return
    fire.count=smoke.count=embers.count=0
    for(let j=fires.length-1;j>=0;j--){
      const f=fires[j],t=f.age+=dt,{x,y,z}=f.p,s=f.scale*Math.min(1,(6-t)*.6)
      if(t>=6){release(fires,firePool,j);continue}
      const layers=layersAt(f.p)
      const flash=Math.max(0,1-t*2.7)
      for(let i=0;i<layers.flames;i++){
        const angle=i*2.4+t*.35,r=s*(.18+i*.095),h=s*(2.4-i*.14+.58*Math.sin(t*12+i*3)+flash*1.6)
        model.position.set(x+Math.sin(angle)*r,y+h*.4,z+Math.cos(angle)*r)
        if(camera)model.quaternion.copy(camera.quaternion)
        else model.quaternion.identity()
        model.rotateZ(.19*Math.sin(t*7+i));model.scale.set(s*(.94+flash*1.1),h,1)
        add(fire,fire.count,i<3?0xffffff:0xffbd86)
      }
      for(let i=0;i<layers.dust;i++){
        const u=(t*.38+i/layers.dust)%1
        model.position.set(x+Math.sin(i*4+t)*s*.6+u*u*2,y+s*(.78+u*5),z+Math.cos(i*4+t)*s*.6)
        model.rotation.set(i,t*.6,i*.64);model.scale.setScalar(s*(1.5+u*1.4)*Math.min(1,(1-u)*3,t*4))
        add(smoke,smoke.count,i%2?0x706b63:0x999487)
      }
      for(let i=0;i<layers.sparks;i++){
        const u=(t*.8+i/layers.sparks)%1,d=s*(.5+u+flash*4)
        model.position.set(x+sparkX[i]*d,y+s*(u*3+.2),z+sparkZ[i]*d)
        model.scale.set(.095*s,.27*s,.095*s);add(embers,embers.count,0xffdd66)
      }
    }
    if(fire.count)commit(fire)
    if(smoke.count)commit(smoke)
    if(embers.count)commit(embers)
  }
  function reset(){
    while(pieces.length)retire(pieces.length-1)
    while(fires.length)release(fires,firePool,fires.length-1)
    while(clouds.length)release(clouds,cloudPool,clouds.length-1)
    for(const m of batches)m.count=0
    pits.length=cursor=other=mark=0
    tier=sampleTime=frames=healthy=carry=0
    budget=levels[0];physics.solver.iterations=4;eye=null
  }
  function dispose(){
    reset()
    for(const m of batches){m.removeFromParent();m.geometry.dispose();m.material.map?.dispose();m.material.dispose();m.dispose()}
  }
  return {impact,fracture,collapse,lower,update,reset,dispose,pits,fires,chunks,capacity,fireLimit,
    get tier(){return tier},get activeBodies(){return physics.bodies.length-1}}
}
