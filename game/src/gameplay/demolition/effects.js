import * as T from 'three'
import {Body,Box,Plane,Vec3,World} from 'cannon-es'
import {footprints,ground,insideBlock,wet} from '../../world/map/layout.js'
import {waterSpray} from './splash.js'
import {paint} from '../../shared/utils/draw.js'
import {fractureMaps} from './surfaces.js'

const stone=[0xc7b697,0x8d8577,0x944a36,0x67392c,0x484a48,0xe0d3b7]
const timber=[0x613b23,0x936034,0x839d44]
const ceramic=[0xa64d34,0x8b4332,0xe3d2b5,0xb7a186,0x733529]
const glass=[0x77adaf,0xdafaff,0x478298,0xbadce6]
const asphalt=[0x474846,0x343535,0x5e5a51,0x827567,0x575250]
const lumber=[0x542e21,0x824223,0x713325,0xb58456]
const bySite=new Map(footprints.filter(b=>!b.link).map(b=>[b.site,b]))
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
    const stain=ctx.createRadialGradient(0,0,22,0,0,99)
    stain.addColorStop(0,'#181513f0');stain.addColorStop(.68,'#2a211891');stain.addColorStop(1,'#392b2200')
    ctx.fillStyle=stain;ctx.fillRect(-128,-128,256,256)
    for(let i=0;i<15;i++){
      ctx.rotate(.27+Math.random()*.31)
      let x=48,y=0
      for(let j=0;j<6;j++){
        ctx.beginPath();ctx.moveTo(x,y);x+=5+Math.random()*7;y+=spread()*8
        ctx.lineTo(x,y);ctx.lineWidth=2.8-j*.44;ctx.strokeStyle='#211b17e0';ctx.stroke()
        if(j===2){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+7,y-9);ctx.lineTo(x+14,y-11);ctx.lineTo(x+19,y-23);ctx.lineWidth=.85;ctx.stroke()}
      }
    }
  })
}

// A dark centre, exposed aggregate, broken asphalt cap and sloping shoulder.
// Raised relief leaves the shared world mesh and its walking surface untouched.
function craterGeometry(){
  const positions=[],colors=[],indices=[],n=19,tint=new T.Color()
  const strata=[[0,0,0x161616],[.48,.018,0x26211e],[.73,.135,0x6b5949],[.83,.21,0x957960],[.87,.30,0x393838],[1.06,.25,0x585958],[1.24,-.035,0x474643]]
  for(let i=0;i<n;i++){
    const a=i*2*Math.PI/n,r=1+.15*spread(),height=.5+Math.random()*.66
    for(let j=0;j<strata.length;j++){
      const [d,y,shade]=strata[j],radius=d*(r+.046*spread())
      positions.push(Math.sin(a)*radius,y*height,Math.cos(a)*radius)
      tint.setHex(shade).multiplyScalar(.76+Math.random()*.48).toArray(colors,colors.length)
      if(!j)continue
      const k=i*strata.length+j,l=((i+1)%n)*strata.length+j
      indices.push(k-1,k,l)
      if(j>1)indices.push(k-1,l,l-1)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const uv=[]
  for(let i=0;i<positions.length;i+=3)uv.push(positions[i]*.45+.5,positions[i+2]*.45+.5)
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(indices);g.computeVertexNormals();return g
}

function shardGeometry(){
  const g=new T.BoxGeometry(),p=g.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    p.setXYZ(i,x*(.9+y*.18)+z*.18,y*(.85+x*.29-z*.19),z*(.83-x*.33)+x*.13)
  }
  g.computeVertexNormals();return g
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
  const maps=fractureMaps(small),surface=flags=>new T.MeshLambertMaterial({map:maps.stone??null,...flags})
  const chunks=batch('Flying masonry',shardGeometry(),surface(),capacity)
  const rubble=batch('Settled rubble',shardGeometry(),surface(),small?480:1050)
  const gravel=batch('Rubble fragments',new T.DodecahedronGeometry(.6),surface({flatShading:true}),small?360:760)
  const flakes=batch('Facade chips',new T.TetrahedronGeometry(.75),new T.MeshLambertMaterial({flatShading:true}),small?42:96)
  const debrisFloor=batch('Broken asphalt',craterGeometry(),surface({vertexColors:true,flatShading:true}),32)
  const rimSize=small?9:16
  const rim=batch('Crater fragments',shardGeometry(),surface(),rimSize*32)
  const marks=batch('Craters',new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),new T.MeshBasicMaterial({map:scorch(),transparent:true,depthWrite:false}),32)
  const fire=batch('Flames',new T.PlaneGeometry(),new T.MeshBasicMaterial({map:flameMap(),transparent:true,depthWrite:false}),fireLimit*7)
  const flash=batch('Blast front',new T.PlaneGeometry(),new T.MeshBasicMaterial({map:maps.blast??null,depthWrite:false,transparent:true,toneMapped:false}),fireLimit)
  const shock=batch('Pressure wave',new T.RingGeometry(.94,1,36),new T.MeshBasicMaterial({transparent:true,opacity:.48,depthWrite:false,blending:T.AdditiveBlending}),fireLimit)
  flash.renderOrder=3;shock.renderOrder=4
  fire.renderOrder=2
  const smoke=batch('Dust',new T.IcosahedronGeometry(.5,1),new T.MeshLambertMaterial({transparent:true,opacity:.39,depthWrite:false}),fireLimit*6)
  const embers=batch('Sparks',new T.OctahedronGeometry(.5),new T.MeshBasicMaterial(),fireLimit*8)
  const dust=batch('Masonry dust',new T.PlaneGeometry(),new T.MeshBasicMaterial({map:dustMap(),transparent:true,opacity:.74,depthWrite:false}),budget.clouds*detail[0].plumes)
  const fires=[],pits=[],pieces=[],clouds=[],chips=[]
  const splash=waterSpray({batch,add,commit,model},small)
  const chipPool=Array.from({length:flakes.instanceMatrix.count},()=>({position:new T.Vector3(),velocity:new T.Vector3(),scale:new T.Vector3(),age:0,ground:0,life:0,spin:0,tint:0}))
  const pitPool=Array.from({length:marks.instanceMatrix.count},()=>({x:0,z:0,r:0}))
  const plume=()=>({p:new T.Vector3(),age:0,base:0,id:null,scale:1,priority:0})
  const firePool=Array.from({length:fireLimit},plume),cloudPool=Array.from({length:budget.clouds},plume)
  const piecePool=Array.from({length:capacity},(_,i)=>{
    const scale=new T.Vector3(.32+.12*(i%4),.21+.11*(i%3),.28+.1*(i%5))
    const body=new Body({mass:1,shape:new Box(new Vec3(scale.x/2,scale.y/2,scale.z/2)),collisionFilterGroup:2,collisionFilterMask:1,angularDamping:.25})
    return {scale,body,life:0,y:0,tint:0,priority:0}
  })
  let cursor=0,other=0,mark=0,carry=0,grit=0,chipCursor=0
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
  const chipLimit=()=>Math.ceil(flakes.instanceMatrix.count*budget.bodies/capacity)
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
    while(chips.length>chipLimit())chipPool.push(chips.pop())
  }
  function scatter(p,n,palette=stone){
    const y=ground(p.x,p.z)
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
  // Thin plaster flakes, glass splinters and timber share one opaque draw.
  // Only the larger masonry enters Cannon, so a broken window costs no bodies.
  function spall(p,power,wall,glazing=false,wood=false){
    const limit=chipLimit(),distance=distance2(p)
    if(distance>120*120)return
    const n=Math.ceil((small?11:23)*Math.min(1.45,power)*limit/flakes.instanceMatrix.count*(distance>55*55 ? .45 : 1))
    const y=ground(p.x,p.z)
    for(let i=0;i<n;i++){
      const fresh=chips.length<limit,f=fresh?chipPool.pop():chips[chipCursor++%limit]
      const pane=glazing&&i%3!==0,s=.11+Math.random()*.25,kick=1.6+Math.random()*3
      f.age=0;f.life=.93+Math.random();f.ground=y+.035;f.spin=spread()*14
      f.tint=sample(wood?lumber:pane?glass:ceramic)
      f.scale.set(s*(wood?2.5:1.3),s*(pane ? .86 : .62),s*(pane ? .045 : wood ? .27 : .42))
      f.position.set(p.x+spread()*.9,p.y+spread()*.8,p.z+spread()*.9)
      f.velocity.set(spread()*4-(wall?.nx??0)*kick,spread()*3+2.3,spread()*4-(wall?.nz??0)*kick)
      if(fresh)chips.push(f)
    }
  }
  function updateChips(dt){
    flakes.count=0
    for(let i=chips.length-1;i>=0;i--){
      const f=chips[i],age=f.age+=dt
      if(age>=f.life){chips[i]=chips[chips.length-1];chips.pop();chipPool.push(f);continue}
      f.velocity.y-=16*dt;f.position.addScaledVector(f.velocity,dt)
      if(f.position.y<f.ground){
        f.position.y=f.ground;f.velocity.multiplyScalar(.28);f.velocity.y*=-1;f.spin*=.57
      }
      model.position.copy(f.position);model.rotation.set(age*f.spin,f.spin,age*6.4)
      model.scale.copy(f.scale).multiplyScalar(Math.min(1,(f.life-age)*3.5))
      add(flakes,flakes.count,f.tint)
    }
    if(flakes.count)commit(flakes)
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
  function fracture(p,scale=1,wood=false){
    scatter(p,small?3:6,wood?lumber:stone)
    spall(p,.64,null,false,wood)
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
    if(water){splash.emit(p,power);return}
    const roof=typeof id==='string'&&(id.startsWith('pavilion:')||id==='gallery:medicine')
    scatter(p,(small?7:13)*power,roof?lumber:wood?timber:road?asphalt:stone);ignite(p,power>=2?1.38:1,id)
    if(road){
      const i=mark++%pitPool.length,size=power>=2?7:5,pit=pitPool[i],yaw=spread()*Math.PI,r=size*.29
      model.position.set(p.x,p.y+.038,p.z);model.rotation.set(0,yaw,0);model.scale.set(size*1.26,1,size*1.26)
      add(marks,i);commit(marks);pit.x=p.x;pit.z=p.z;pit.r=r;pits[i]=pit
      model.position.y+=.019;model.scale.set(r,r*.88,r*(.84+.12*spread()))
      add(debrisFloor,i);commit(debrisFloor)
      for(let j=0;j<rimSize;j++){
        const a=yaw+(j+Math.random())*Math.PI*2/rimSize,d=r*(.84+Math.random()*.55),s=r*(.07+Math.random()*.21)
        model.position.set(p.x+Math.sin(a)*d,p.y+.04+s*.25,p.z+Math.cos(a)*d)
        model.scale.set(s*1.56,s*.61,s);model.rotation.set(spread()*.53,a,spread()*.36,'YXZ')
        add(rim,i*rimSize+j,sample(asphalt))
      }
      commit(rim)
    }
  }
  function collapse(b){
    for(const f of fires)if(f.id===b.id)f.age=6
    if(b.span){
      const points=b.span.points
      for(const t of [.3,.5,.7]){
        const i=Math.min(points.length-2,Math.floor(t*(points.length-1))),u=t*(points.length-1)-i
        const x=T.MathUtils.lerp(points[i][0],points[i+1][0],u),z=T.MathUtils.lerp(points[i][1],points[i+1][1],u)
        if(wet(x,z))splash.emit(origin.set(x,0,z),2)
      }
      b.ruins=null;return
    }
    const p=origin.copy(b.last);p.y=ground(p.x,p.z)+.45
    const block=bySite.get(b.id),zones=b.ruins,wood=b.wood,light=zones?.[0]?.depth!=null
    const width=block?.box.w??Math.min(b.size.x,42),depth=block?.box.d??b.size.z
    const count=Math.ceil((small?66:122)*(1-tier*.2)*(light ? .53 : 1))
    // Retain broken courses at the actual wall lines. Scatter the smaller
    // aggregate around the same piles instead of across the bounding box.
    for(let i=0;i<count;i++){
      const zone=zones?.length?zones[i%zones.length]:null
      const floorPiece=block&&zone&&i%3===1
      let x,z,yaw=spread()*Math.PI
      if(zone){
        const {w}=zone,along=spread()*zone.width*.46
        let inset=light?spread()*zone.depth*.4:.55+Math.random()*Math.min(5,depth*.24)
        if(floorPiece)inset=3+Math.random()*Math.min(15,(Math.abs(w.nx)*width+Math.abs(w.nz)*depth)*.63)
        x=zone.x+w.dx*along+w.nx*inset;z=zone.z+w.dz*along+w.nz*inset
        if(block&&!insideBlock(block,x,z)){
          x=zone.x+w.nx*.18;z=zone.z+w.nz*.18
          if(!insideBlock(block,x,z))continue
        }
        yaw=w.yaw+spread()*.38
      }else{
        x=b.center.x+spread()*width*.46;z=b.center.z+spread()*depth*.46
        if(block&&!insideBlock(block,x,z))continue
      }
      const y=ground(x,z),stump=!floorPiece&&i%5===0,beam=i%3===0
      const h=stump?(.84+Math.random()*2.57)*(1-.44*(zone?.weakness??0)):beam ? .34 : .55+Math.random()*.53
      const span=zone?Math.min(zone.width*1.16,5):3.2
      const length=wood ? .37 : stump?span*.68:span*(.7+Math.random()*.37)
      model.scale.set(length,h,wood ? .36 : stump ? .8 : beam ? .52 : 2.34)
      if(floorPiece)model.scale.set(span*1.6,.62,3.9+Math.random()*2.7)
      if(wood&&!stump)model.scale.set(span*1.36,.32,.36)
      model.position.set(x,y+model.scale.y*.41,z)
      model.rotation.set(spread()*.38,yaw,spread()*(beam ? .52 : .32),'YXZ')
      add(rubble,other++%rubble.instanceMatrix.count,wood?sample(lumber):stump?sample(ceramic):floorPiece?0x999088:sample(stone))
      if(i<2)ignite(model.position,wood ? .85 : 1.15)
      if(stump&&!wood&&tier<2){
        for(let k=-1;k<=1;k+=2){
          model.position.set(x+k*.21,y+h*.76,z+k*.17);model.scale.set(.055,h*.9,.056)
          model.rotation.set(.13*k,yaw,k*(.23+Math.random()*.33),'YXZ')
          add(rubble,other++%rubble.instanceMatrix.count,0x443d38)
        }
      }
      const stones=small?2:3
      for(let j=0;j<stones;j++){
        const s=(j?Math.random()*.57+.17:Math.random()*.82+.75)*(light ? .62 : 1)
        model.position.set(x+spread()*(j?1.85:.75),y+s*.29,z+spread()*(j?1.65:.65))
        model.scale.set(s*(1.15+Math.random()),s*.68,s*1.19);model.rotation.set(spread()*.54,yaw+spread(),spread()*.52)
        add(gravel,grit++%gravel.instanceMatrix.count,sample(wood?asphalt:j?ceramic:stone))
      }
    }
    b.ruins=null
    commit(rubble);commit(gravel);ignite(p,light?1.14:1.76);scatter(p,small?14:28,wood?lumber:stone)
  }
  function update(dt,camera){
    eye=camera?.position
    if(dt>0)adapt(dt)
    splash.update(dt,tier)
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
    if(chips.length)updateChips(dt)
    if(clouds.length)updateClouds(dt,camera)
    if(!fires.length)return
    fire.count=smoke.count=embers.count=flash.count=shock.count=0
    for(let j=fires.length-1;j>=0;j--){
      const f=fires[j],t=f.age+=dt,{x,y,z}=f.p,s=f.scale*Math.min(1,(6-t)*.6)
      if(t>=6){release(fires,firePool,j);continue}
      const layers=layersAt(f.p)
      const hot=Math.max(0,1-t*2.7)
      if(t<.44&&camera&&distance2(f.p)<110**2){
        const u=t/.44,r=s*(1+4.3*(1-(1-u)**3))
        model.position.copy(f.p);model.position.y+=s*(.24+u*.83)
        model.quaternion.copy(camera.quaternion);model.rotateZ(j*1.36+u*.27)
        model.position.addScaledVector(origin.set(0,0,1).applyQuaternion(camera.quaternion),.39)
        model.scale.setScalar(r*(1-u**3));add(flash,flash.count,u<.25?0xfff9c8:u<.62?0xffb75c:0x9b6040)
        if(t<.27&&tier<2){
          const v=t/.27
          model.scale.setScalar(r*(.32+v*.45));add(shock,shock.count,v<.38?0xffdb91:v<.72?0xa47143:0x392414)
        }
      }
      for(let i=0;i<layers.flames;i++){
        const angle=i*2.4+t*.35,r=s*(.18+i*.095),h=s*(2.4-i*.14+.58*Math.sin(t*12+i*3)+hot*1.6)
        model.position.set(x+Math.sin(angle)*r,y+h*.4,z+Math.cos(angle)*r)
        if(camera)model.quaternion.copy(camera.quaternion)
        else model.quaternion.identity()
        model.rotateZ(.19*Math.sin(t*7+i));model.scale.set(s*(.94+hot*1.1),h,1)
        add(fire,fire.count,i<3?0xffffff:0xffbd86)
      }
      for(let i=0;i<layers.dust;i++){
        const u=(t*.38+i/layers.dust)%1
        model.position.set(x+Math.sin(i*4+t)*s*.6+u*u*2,y+s*(.78+u*5),z+Math.cos(i*4+t)*s*.6)
        model.rotation.set(i,t*.6,i*.64);model.scale.setScalar(s*(1.5+u*1.4)*Math.min(1,(1-u)*3,t*4))
        add(smoke,smoke.count,i%2?0x706b63:0x999487)
      }
      for(let i=0;i<layers.sparks;i++){
        const u=(t*.8+i/layers.sparks)%1,d=s*(.5+u+hot*4)
        model.position.set(x+sparkX[i]*d,y+s*(u*3+.2),z+sparkZ[i]*d)
        model.scale.set(.095*s,.27*s,.095*s);add(embers,embers.count,0xffdd66)
      }
    }
    if(fire.count)commit(fire)
    if(flash.count)commit(flash)
    if(shock.count)commit(shock)
    if(smoke.count)commit(smoke)
    if(embers.count)commit(embers)
  }
  function reset(){
    splash.reset()
    while(pieces.length)retire(pieces.length-1)
    while(fires.length)release(fires,firePool,fires.length-1)
    while(clouds.length)release(clouds,cloudPool,clouds.length-1)
    while(chips.length)chipPool.push(chips.pop())
    for(const m of batches)m.count=0
    pits.length=cursor=other=mark=grit=chipCursor=0
    tier=sampleTime=frames=healthy=carry=0
    budget=levels[0];physics.solver.iterations=4;eye=null
  }
  function dispose(){
    reset()
    for(const m of batches){
      m.removeFromParent();m.geometry.dispose()
      if(m.material.map!==maps.stone&&m.material.map!==maps.blast)m.material.map?.dispose()
      m.material.dispose();m.dispose()
    }
    maps.dispose?.()
  }
  return {impact,fracture,spall,collapse,lower,update,reset,dispose,pits,fires,chunks,capacity,fireLimit,maps,
    get tier(){return tier},get activeBodies(){return physics.bodies.length-1}}
}
