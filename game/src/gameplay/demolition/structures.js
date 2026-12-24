// A round owns its damage, never the source materials or campus collision tree.
import * as T from 'three'
import {bridges,ground,nearPath,wet,waterLevel} from '../../world/map/layout.js'
import {treeParts} from '../../world/vegetation/foliage-trees.js'
import {sections,strength} from './sections.js'

const MAX_HITS=16
const spans=new Map(bridges.map(path=>['bridge:'+path.id,path]))

// Cut the same rough opening through the facade, window and trim batches.
// Keep coordinates in the undamaged frame while the building is falling.
function brokenMaterial(source,holes,inverse,damage){
  const mat=source.clone()
  mat.customProgramCacheKey=()=>source.customProgramCacheKey()+'-demolition'
  mat.onBeforeCompile=(shader,renderer)=>{
    source.onBeforeCompile.call(mat,shader,renderer)
    shader.uniforms.breaks={value:holes}
    shader.uniforms.beforeFall={value:inverse}
    shader.uniforms.damageState={value:damage}
    shader.vertexShader='varying vec3 wallPoint; uniform mat4 beforeFall;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vec4 partPosition=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        partPosition=instanceMatrix*partPosition;
      #endif
      wallPoint=(beforeFall*modelMatrix*partPosition).xyz;`)
    shader.fragmentShader=`varying vec3 wallPoint; uniform vec4 breaks[${MAX_HITS}]; uniform vec4 damageState;\n`+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 brick=floor(wallPoint*vec3(2.6,4.0,2.6));
      float noiseEdge=fract(dot(brick,vec3(.381,.612,.471)));
      if(damageState.z>0.){
        float row=clamp(wallPoint.y/damageState.w,0.,1.);
        float bay=fract(dot(floor(wallPoint.xz*.22),vec2(.27,.37)));
        if(damageState.z>.155+(1.-row)*.41+bay*.045)discard;
      }
      float rim=100.;
      for(int i=0;i<${MAX_HITS};i++){
        if(float(i)>=damageState.x)break;
        vec4 cut=breaks[i];
        vec3 delta=wallPoint-cut.xyz;
        if(any(greaterThan(abs(delta),vec3(cut.w+4.))))continue;
        vec3 tiles=floor(wallPoint*vec3(.62,.81,.62));
        float coarse=fract(dot(tiles,vec3(.73,.37,.59)))-.5;
        rim=min(rim,length(delta)-cut.w+noiseEdge*.65+coarse*min(1.95,cut.w*.42));
      }
      if(rim<0.)discard;
      float fissure=abs(fract((wallPoint.x+wallPoint.z)*.57+wallPoint.y*.81+noiseEdge*.23)-.5);
      float crack=(1.-smoothstep(.012,.041,fissure))*(1.-smoothstep(.4,2.+damageState.y*3.,rim));
      vec3 tint=mix(vec3(.19,.12,.09),vec3(1.),smoothstep(.12,1.68,rim));
      diffuseColor.rgb=mix(diffuseColor.rgb*tint,vec3(.48,.39,.32),1.-smoothstep(.02,.22,rim))*(1.-crack*.8);`)
  }
  return mat
}

export function structures(scene,world,effects,sound){
  const parts=new Map(),damage=new Map(),fallen=new Set(),falling=new Set()
  const timber=new Map(),tipping=new Set(),v=new T.Vector3(),q=new T.Quaternion()
  for(const mesh of scene.children){
    const id=mesh.userData.structure
    if(id==null||!mesh.isMesh)continue
    if(!parts.has(id))parts.set(id,[])
    parts.get(id).push(mesh)
  }
  const collision=Object.create(world),near=new T.Vector3()
  collision.getRayTriangles=(ray,list)=>{
    world.getRayTriangles(ray,list)
    if(fallen.size){
      let n=0
      for(const tri of list)if(!fallen.has(tri.structure))list[n++]=tri
      list.length=n
    }
  }
  collision.triangleCapsuleIntersect=(capsule,tri)=>{
    if(fallen.has(tri.structure))return false
    const info=damage.get(tri.structure)
    if(info){
      tri.closestPointToPoint(capsule.start,near)
      if(info.holes.some(h=>h.w>0&&Math.hypot(near.x-h.x,near.y-h.y,near.z-h.z)<h.w-capsule.radius-.35))return false
    }
    return world.triangleCapsuleIntersect(capsule,tri)
  }
  function inspect(id){
    if(!parts.has(id))return
    const saved=[],bounds=new T.Box3(),materials=new Map(),inverse=new T.Matrix4()
    const holes=Array.from({length:MAX_HITS},()=>new T.Vector4(0,0,0,-100)),damageState=new T.Vector4(0,0,0,1)
    for(const mesh of parts.get(id)){
      const original=mesh.material
      if(!materials.has(original))materials.set(original,brokenMaterial(original,holes,inverse,damageState))
      mesh.updateMatrixWorld(true);bounds.expandByObject(mesh)
      saved.push({mesh,original,visible:mesh.visible,matrix:mesh.matrix.clone(),auto:mesh.matrixAutoUpdate})
      mesh.material=materials.get(original)
    }
    const center=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3())
    const record={id,holes,materials,inverse,saved,center,size,damageState,limit:strength(id),hits:0,fall:0,span:spans.get(id)}
    record.interior=sections(scene,record,effects.capacity<=28)
    damageState.w=Math.max(1,bounds.max.y)
    damage.set(id,record);return record
  }
  function strike(id,point,power){
    if(fallen.has(id)||!parts.has(id))return null
    const b=damage.get(id)??inspect(id)
    if(falling.has(b))return b
    const d=b.damageState,r=power>1?3.2:2.15
    const near=b.holes.find(h=>h.w>0&&Math.hypot(h.x-point.x,h.y-point.y,h.z-point.z)<Math.min(2.4,h.w))
    if(near)near.w=Math.min(7.8,near.w+.62*power)
    else b.holes[(d.x++)%MAX_HITS].set(point.x,point.y,point.z,r)
    b.hits=Math.min(b.limit,b.hits+power);d.y=b.hits/b.limit
    b.interior?.expose(point)
    if(b.hits===b.limit){
      b.last=point.clone();b.origin=new T.Matrix4().makeTranslation(-b.center.x,0,-b.center.z);b.burst=0
      sound?.('collapse',0,b.last)
      falling.add(b)
    }
    return b
  }
  function fell(tree,direction){
    const ranges=treeParts.get(tree)
    if(!ranges||fallen.has(tree))return false
    const axis=new T.Vector3(direction.z,0,-direction.x).normalize()
    if(!axis.lengthSq())axis.set(1,0,0)
    const slices=ranges.map(({position,start,end})=>({position,start,original:position.array.slice(start,end)}))
    const entry={tree,slices,axis,base:new T.Vector3(tree[0],0,tree[1]),time:0}
    timber.set(tree,entry);tipping.add(entry);fallen.add(tree)
    return true
  }
  function refresh(position,start,count){
    position.addUpdateRange(start,count);position.needsUpdate=true
  }
  const matrix=new T.Matrix4()
  function update(dt){
    for(const item of tipping){
      const u=Math.min(1,(item.time+=dt)/1.04)
      q.setFromAxisAngle(item.axis,1.48*u*u)
      effects.lower(item.tree,item.tree[2]*u*u)
      for(const {position,start,original} of item.slices){
        for(let i=0;i<original.length;i+=3){
          v.fromArray(original,i).sub(item.base).applyQuaternion(q).add(item.base)
          v.y=Math.max(.016,v.y);v.toArray(position.array,start+i)
        }
        refresh(position,start,original.length)
      }
      if(u===1)tipping.delete(item)
    }
    for(const b of falling){
      b.fall+=dt
      const f=Math.min(1,b.fall/(b.interior?3.15:1.8)),drop=f*f
      const tilt=(b.last.x>b.center.x?-1:1)*Math.min(.09,4/Math.max(1,b.size.x))*T.MathUtils.smoothstep(f,0,.68)
      const x=b.center.x+Math.sin(b.fall*39)*.105*(1-f),z=b.center.z
      const height=drop*(b.interior?4:b.center.y+b.size.y/2+6)
      if(b.interior){
        b.damageState.z=f;b.interior.fall(f)
        while(b.burst<4&&f>=.15+b.burst*.19){
          const side=b.burst%2?1:-1
          v.copy(b.last);v.y=Math.max(.45,b.damageState.w*(.72-b.burst*.22))
          v.x+=side*Math.min(5,b.size.x*.14)
          effects.fracture?.(v,1+b.burst*.15);sound?.('fracture',b.burst,v)
          b.burst++
        }
      }
      effects.lower(b.id,height)
      matrix.makeRotationZ(tilt).setPosition(x,-height,z).multiply(b.origin)
      b.inverse.copy(matrix).invert()
      for(const item of b.saved){
        const {mesh}=item
        mesh.matrixAutoUpdate=false;mesh.matrix.multiplyMatrices(matrix,item.matrix);mesh.matrixWorldNeedsUpdate=true
        if(f>=1)mesh.visible=false
      }
      if(f>=1){
        falling.delete(b);fallen.add(b.id)
        b.interior?.dispose();b.interior=null
        effects.collapse(b);sound?.('settle',0,b.last)
      }
    }
  }
  function reset(){
    for(const {slices} of timber.values())for(const {position,start,original} of slices){
      position.array.set(original,start);refresh(position,start,original.length)
    }
    timber.clear();tipping.clear()
    for(const b of damage.values()){
      b.interior?.dispose()
      for(const item of b.saved){
        const {mesh}=item
        mesh.visible=item.visible;mesh.material=item.original;mesh.matrix.copy(item.matrix)
        mesh.matrixAutoUpdate=item.auto;mesh.matrixWorldNeedsUpdate=true
      }
      for(const mat of b.materials.values())mat.dispose()
    }
    damage.clear();fallen.clear();falling.clear()
  }
  const flooded=(x,z)=>{
    if(fallen.size&&wet(x,z))for(const [id,path] of spans)if(fallen.has(id)&&nearPath(path,x,z,.4))return true
    return false
  }
  const surface=(x,z)=>flooded(x,z)?waterLevel:ground(x,z)
  const bridgeAt=(x,z)=>{
    for(const [id,path] of spans)if(!fallen.has(id)&&nearPath(path,x,z))return id
  }
  return {collision,parts,damage,fallen,falling,timber,fell,strike,update,reset,surface,bridgeAt,flooded,maxHits:MAX_HITS}
}
