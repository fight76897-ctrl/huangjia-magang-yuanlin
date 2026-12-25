import * as T from 'three'
import {ground,wet,waterLevel} from '../../world/map/layout.js'

const RANGE=210,CELL=16
const up=new T.Vector3(0,1,0),forward=new T.Vector3(0,0,1)
const {clamp,smoothstep}=T.MathUtils

// Index the centre once. Expanding each query by the largest crown keeps trees
// straddling a cell boundary in range without duplicates or per-shot sets.
function grove(trees){
  const rows=new Map(),found=[]
  let radius=.38
  for(const tree of trees){
    const [x,z,h]=tree
    if(h<2)continue
    const i=Math.floor(x/CELL),j=Math.floor(z/CELL)
    if(!rows.has(i))rows.set(i,new Map())
    const row=rows.get(i)
    if(!row.has(j))row.set(j,[])
    row.get(j).push(tree);radius=Math.max(radius,h*.225)
  }
  return (a,b=a,pad=radius)=>{
    found.length=0
    const x0=Math.floor((Math.min(a.x,b.x)-pad)/CELL),x1=Math.floor((Math.max(a.x,b.x)+pad)/CELL)
    const dx=b.x-a.x,dz=b.z-a.z
    for(let i=x0;i<=x1;i++){
      const row=rows.get(i)
      if(!row)continue
      // Clip a long diagonal to this column instead of visiting the entire rectangle.
      const from=dx?a.z+dz*clamp((i*CELL-pad-a.x)/dx,0,1):a.z
      const to=dx?a.z+dz*clamp(((i+1)*CELL+pad-a.x)/dx,0,1):b.z
      const z0=Math.floor((Math.min(from,to)-pad)/CELL),z1=Math.floor((Math.max(from,to)+pad)/CELL)
      for(let j=z0;j<=z1;j++){
        const cell=row.get(j)
        if(cell)for(const tree of cell)found.push(tree)
      }
    }
    return found
  }
}

function collisionTrace(map,nearby,scenery){
  const triangles=[],bounds=new T.Box3(),trunk=new T.Box3(),crown=new T.Sphere()
  const local=new T.Ray(),probe=new T.Vector3(),end=new T.Vector3(),point=new T.Vector3()
  const result={point,id:null,length:0,land:false,hit:false}
  function solids(line,only){
    const {collision,fallen,falling,damage}=map
    triangles.length=0
    if(result.length<12){
      line.at(result.length,end)
      bounds.set(line.origin,line.origin).expandByPoint(end).expandByScalar(.001)
      collision.getBoxTriangles(bounds,triangles)
    }else collision.getRayTriangles(line,triangles)
    for(const tri of triangles){
      const id=tri.structure
      if(fallen.has(id)||(only?id!==only.id:falling.size&&falling.has(damage.get(id))))continue
      if(!line.intersectTriangle(tri.a,tri.b,tri.c,true,probe))continue
      // Match the row removal in brokenMaterial, in the facade's original coordinates.
      if(only?.damageState.z>0){
        const row=clamp(probe.y/only.damageState.w,0,1)
        const bay=Math.floor(probe.x*.22)*.27+Math.floor(probe.z*.22)*.37
        if(only.damageState.z>.155+(1-row)*.41+(bay-Math.floor(bay))*.045)continue
      }
      // Intact structures can still be weakened through an exposed interior.
      // During the fall the openings move with the facade and no longer stop shots.
      if(only&&only.holes.some(h=>h.w>0&&Math.hypot(h.x-probe.x,h.y-probe.y,h.z-probe.z)<h.w-.51))continue
      const d=probe.distanceTo(line.origin)
      if(d<=result.length){result.length=d;result.id=id;result.hit=true}
    }
  }
  function below(line,d){
    const p=line.at(d,probe)
    if(p.y>ground(p.x,p.z))return false
    if(p.y<=waterLevel||!wet(p.x,p.z))return true
    const bridge=map.bridgeAt(p.x,p.z)
    return bridge!=null&&!map.falling.has(map.damage.get(bridge))
  }
  return function trace(line,foliage,limit=RANGE){
    result.length=limit;result.hit=result.land=false;result.id=null
    solids(line,null)
    // The campus octree is immutable. Cast in the original frame of each
    // sinking structure, so the old upright wall cannot catch another shot.
    for(const b of map.falling){
      local.copy(line).applyMatrix4(b.inverse)
      bounds.setFromCenterAndSize(b.center,b.size).expandByScalar(.5)
      if(bounds.distanceToPoint(local.origin)<=result.length&&local.intersectsBox(bounds))solids(local,b)
    }
    if(foliage){
      line.at(result.length,end)
      for(const tree of nearby(line.origin,end)){
        if(map.fallen.has(tree))continue
        const [x,z,h]=tree
        trunk.min.set(x-.38,0,z-.38);trunk.max.set(x+.38,h*.66,z+.38)
        crown.center.set(x,h*.72,z);crown.radius=h*.225
        const d=trunk.containsPoint(line.origin)||crown.containsPoint(line.origin)?0:Math.min(
          line.intersectBox(trunk,probe)?probe.distanceTo(line.origin):Infinity,
          line.intersectSphere(crown,probe)?probe.distanceTo(line.origin):Infinity)
        if(d<=result.length){result.length=d;result.id=tree;result.hit=true}
      }
    }
    // Include both ends of short segments and refine the first surface crossing.
    const steps=Math.max(1,Math.ceil(result.length/(limit===RANGE?1:.38)))
    for(let i=0;i<=steps;i++){
      let hi=result.length*i/steps
      if(!below(line,hi))continue
      let lo=Math.max(0,hi-result.length/steps)
      for(let j=0;j<7;j++){
        const mid=(lo+hi)*.5
        if(below(line,mid))hi=mid
        else lo=mid
      }
      line.at(hi,point)
      result.id=map.bridgeAt(point.x,point.z)
      if(map.falling.has(map.damage.get(result.id)))result.id=null
      result.hit=result.land=true;result.length=hi
      break
    }
    line.at(result.length,point)
    if(result.land)point.y=result.id==null&&wet(point.x,point.z)?waterLevel:map.surface(point.x,point.z)
    scenery?.contact(line,result)
    return result
  }
}

// These are arcade motion curves in scene units. The sight supplies a direction
// and the length of the initial arc; only a swept contact can cause an impact.
export function projectiles(group,map,trees,detonate,contact,scenery){
  const nearby=grove(trees),sweep=collisionTrace(map,nearby,scenery)
  function trace(line,foliage){
    const hit=sweep(line,foliage)
    return {...hit,point:hit.point.clone()}
  }
  const shapes={
    shell:new T.IcosahedronGeometry(.23,1),rocket:new T.ConeGeometry(.24,.95,8).rotateX(Math.PI/2),
    dart:new T.CapsuleGeometry(.105,.52,3,7).rotateX(Math.PI/2),bounce:new T.SphereGeometry(.34,14,9),
    pulse:new T.TorusGeometry(.36,.092,6,20),split:new T.OctahedronGeometry(.24)
  }
  const tail=new T.CylinderGeometry(.12,.012,1,7).rotateX(Math.PI/2)
  const shots=Array.from({length:12},()=>{
    const body=new T.Mesh(shapes.shell,new T.MeshBasicMaterial({toneMapped:false}))
    const trail=new T.Mesh(tail,new T.MeshBasicMaterial({transparent:true,depthWrite:false,toneMapped:false}))
    body.name='Arcade projectile';trail.name='Projectile trail'
    group.add(body,trail);body.visible=trail.visible=false
    return {body,trail,origin:new T.Vector3(),line:new T.Vector3(),axis:new T.Vector3(),end:new T.Vector3()}
  })
  const segment=new T.Ray(),next=new T.Vector3(),muzzlePoint=new T.Vector3(),target=new T.Vector3()
  function launch(ray,muzzle,weapon,energy=0,pivot){
    const split=weapon.kind==='split',count=split?3:1
    let free=0
    for(const s of shots)if(!s.body.visible&&++free===count)break
    if(free<count)return false
    const guide=sweep(ray,true),person=contact?.(ray,guide.length)
    if(person!=null&&person<=guide.length)ray.at(person,target)
    else target.copy(guide.point)
    muzzle.getWorldPosition(muzzlePoint)
    if(pivot){
      segment.origin.copy(pivot);segment.direction.subVectors(muzzlePoint,pivot)
      const reach=segment.direction.length();segment.direction.normalize()
      const block=sweep(segment,true,reach)
      if(block.hit){target.copy(block.point);muzzlePoint.copy(pivot)}
      else if(next.subVectors(target,muzzlePoint).dot(ray.direction)<.05)muzzlePoint.copy(pivot)
    }else if(guide.length<3.2)muzzlePoint.copy(ray.origin)
    let n=0
    for(const s of shots){
      if(s.body.visible)continue
      s.weapon=weapon;s.age=s.travel=s.leg=s.bounces=0;s.energy=energy
      s.power=weapon.charge?1+Math.round(energy*(weapon.power-1)):weapon.power
      s.origin.copy(muzzlePoint);s.axis.subVectors(target,muzzlePoint)
      s.focus=s.axis.length();s.limit=Math.max(0,RANGE-ray.origin.distanceTo(muzzlePoint))
      if(s.focus<.001)s.axis.copy(ray.direction)
      else s.axis.normalize()
      if(split)s.axis.applyAxisAngle(up,(n-1)*.1)
      s.body.geometry=shapes[weapon.kind];s.body.material.color.setHex(weapon.color)
      s.trail.material.color.copy(s.body.material.color);s.trail.visible=false
      s.body.position.copy(muzzlePoint);s.body.visible=true;s.body.scale.setScalar(1)
      s.body.quaternion.setFromUnitVectors(forward,s.axis)
      if(++n===count)break
    }
    return true
  }
  function position(s,d){
    next.copy(s.origin).addScaledVector(s.axis,d)
    if(s.weapon.kind==='shell'&&d<s.focus){
      next.y+=Math.min(1.65,s.focus*.025)*Math.sin(Math.PI*d/s.focus)**2
    }else if(s.weapon.kind==='bounce'){
      if(!s.bounces)next.y-=3*(d/17)**2
      else{
        const u=d/(s.bounces===1?12:8)
        next.y+=4*u*(1-u)*(s.bounces===1?3:1.8)-.06*u
      }
    }
  }
  function advance(s,dt){
    const {body,trail,weapon:w}=s
    s.age+=dt
    const distance=w.kind==='rocket'?w.speed*s.age*(.48+.52*smoothstep(s.age,0,.72)):w.speed*s.age
    let remaining=Math.min(s.limit,distance)-s.travel
    const stride=w.kind==='bounce'?1:w.kind==='shell'&&s.leg<s.focus?2:Infinity
    while(remaining>1e-7){
      const step=Math.min(remaining,stride)
      position(s,s.leg+step)
      segment.origin.copy(body.position);segment.direction.subVectors(next,body.position)
      const length=segment.direction.length()
      segment.direction.normalize();s.line.copy(segment.direction)
      const hit=sweep(segment,true,length)
      const crossing=contact?.(segment,hit.length)
      if(crossing!=null&&crossing<=hit.length){
        hit.hit=true;hit.land=false;hit.id=null;hit.length=crossing
        segment.at(crossing,hit.point)
      }
      if(hit.hit){
        if(w.kind==='bounce'&&s.bounces<2&&length>0&&hit.land&&hit.id==null&&!wet(hit.point.x,hit.point.z)){
          const used=step*hit.length/length
          s.travel+=used;remaining-=used;s.leg=0;s.bounces++
          s.origin.copy(hit.point);s.origin.y+=.045;body.position.copy(s.origin)
          s.axis.setY(0).normalize()
          if(!s.axis.lengthSq())s.axis.set(0,0,-1)
          continue
        }
        s.id=hit.id;s.land=hit.land;s.end.copy(hit.point)
        body.visible=trail.visible=false;detonate(s);return
      }
      body.position.copy(next);s.leg+=step;s.travel+=step;remaining-=step
    }
    if(s.travel>=s.limit-1e-6){body.visible=trail.visible=false;return}
    const length=Math.min(s.leg,w.tail),size=w.charge ? .72+s.energy*.9 : 1
    body.quaternion.setFromUnitVectors(forward,s.line)
    if(w.kind==='split')body.rotateZ(s.age*11)
    body.scale.setScalar(size)
    trail.position.copy(body.position).addScaledVector(s.line,-length*.5)
    trail.quaternion.setFromUnitVectors(forward,s.line)
    const width=w.width*size
    trail.scale.set(width,width,length);trail.material.opacity=w.kind==='rocket' ? .75+.14*Math.sin(s.age*22) : .79
    trail.visible=length>.01
  }
  function update(dt){for(const s of shots)if(s.body.visible)advance(s,dt)}
  function reset(){for(const s of shots)s.body.visible=s.trail.visible=false}
  function dispose(){
    for(const geometry of Object.values(shapes))geometry.dispose()
    tail.dispose()
    for(const {body,trail} of shots){body.material.dispose();trail.material.dispose();body.removeFromParent();trail.removeFromParent()}
  }
  return {shots,trace,nearby,launch,update,reset,dispose}
}
