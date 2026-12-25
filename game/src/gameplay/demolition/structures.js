// A round owns its damage, never the source materials or campus collision tree.
import * as T from 'three'
import {bridges,ground,nearPath,wet,waterLevel} from '../../world/map/layout.js'
import {treeParts} from '../../world/vegetation/foliage-trees.js'
import {sections,strength} from './sections.js'

const MAX_HITS=16
const spans=new Map(bridges.map(path=>['bridge:'+path.id,path]))

// Cut the same rough opening through the facade, window and trim batches.
// Keep coordinates in the undamaged frame while the building is falling.
function brokenMaterial(source,holes,profiles,inverse,damage){
  const mat=source.clone()
  mat.customProgramCacheKey=()=>source.customProgramCacheKey()+'-demolition'
  mat.onBeforeCompile=(shader,renderer)=>{
    source.onBeforeCompile.call(mat,shader,renderer)
    shader.uniforms.breaks={value:holes}
    shader.uniforms.breakAxes={value:profiles}
    shader.uniforms.beforeFall={value:inverse}
    shader.uniforms.damageState={value:damage}
    shader.vertexShader='varying vec3 wallPoint; uniform mat4 beforeFall;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vec4 partPosition=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        partPosition=instanceMatrix*partPosition;
      #endif
      wallPoint=(beforeFall*modelMatrix*partPosition).xyz;`)
    shader.fragmentShader=`varying vec3 wallPoint; uniform vec4 breaks[${MAX_HITS}], breakAxes[${MAX_HITS}]; uniform vec4 damageState;
      float masonryHash(vec3 p){
        p=fract(p*.1031);p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
      }\n`+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      if(damageState.z>0.){
        float row=clamp(wallPoint.y/damageState.w,0.,1.);
        float bay=fract(dot(floor(wallPoint.xz*.22),vec2(.27,.37)));
        if(damageState.z>.155+(1.-row)*.41+bay*.045)discard;
      }
      float rim=100.,grain=0.;
      vec2 localBreak=vec2(0.);
      for(int i=0;i<${MAX_HITS};i++){
        if(float(i)>=damageState.x)break;
        vec4 cut=breaks[i];
        vec3 delta=wallPoint-cut.xyz;
        if(any(greaterThan(abs(delta),vec3(cut.w*1.6+3.))))continue;
        float core=length(delta)-cut.w;
        if(core<-.51)discard;
        vec4 axis=breakAxes[i];
        float depth=dot(delta.xz,vec2(-axis.y,axis.x));
        vec2 uvBreak=vec2(dot(delta.xz,axis.xy),axis.z<0.?depth:delta.y);
        if(axis.z<0.)depth=delta.y;
        vec2 tile=uvBreak*vec2(2.35,5.);
        float stagger=mod(floor(tile.y),2.)*.5;
        tile.x+=stagger;
        float chip=masonryHash(vec3(floor(tile),axis.z*32.));
        float joint=masonryHash(vec3(floor(uvBreak*vec2(.81,1.17)),axis.w*47.));
        vec2 chipped=mix(uvBreak,(floor(tile)+.5-vec2(stagger,0.))/vec2(2.35,5.),.84);
        vec2 q=abs(vec2(chipped.x+chipped.y*axis.w,chipped.y*abs(axis.z)));
        float tear=max(max(q.x,q.y),.63*(q.x+q.y))+.36*abs(depth);
        float edge=min(core+.51,tear-cut.w+(joint-.54)*min(1.97,cut.w*.71)+chip*.34);
        if(edge<0.)discard;
        if(edge<rim){rim=edge;localBreak=uvBreak;grain=chip;}
      }
      if(rim<3.){
        float r=length(localBreak);
        float a=atan(localBreak.y,localBreak.x+.0001);
        float bend=masonryHash(vec3(floor(r*3.4),floor(a*2.),1.));
        float seam=fract(a*1.114+.09*bend+.035*sin(r*7.));
        float branch=abs(seam-.5-.14*rim);
        float crack=1.-smoothstep(.003,.014,min(abs(seam-.5),branch*1.8));
        vec3 face=diffuseColor.rgb*mix(.32,1.,smoothstep(.06,1.3,rim));
        vec3 broken=mix(vec3(.095,.039,.022),vec3(.45,.36,.26),grain);
        float peel=1.-smoothstep(.02,.11,rim-grain*.29);
        diffuseColor.rgb=mix(face,broken,peel)*(1.-.84*crack*(1.-smoothstep(.35,2.7,rim)));
      }
      `)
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
    const profiles=Array.from({length:MAX_HITS},()=>new T.Vector4())
    for(const mesh of parts.get(id)){
      const original=mesh.material
      if(!materials.has(original))materials.set(original,brokenMaterial(original,holes,profiles,inverse,damageState))
      mesh.updateMatrixWorld(true);bounds.expandByObject(mesh)
      saved.push({mesh,original,visible:mesh.visible,matrix:mesh.matrix.clone(),auto:mesh.matrixAutoUpdate})
      mesh.material=materials.get(original)
    }
    const center=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3())
    const record={id,holes,profiles,materials,inverse,saved,center,size,damageState,limit:strength(id,size),hits:0,fall:0,span:spans.get(id)}
    record.sections=sections(scene,record,effects.capacity<=28,effects.maps)
    record.interior=record.sections?.stories?record.sections:null
    damageState.w=Math.max(1,bounds.max.y)
    damage.set(id,record);return record
  }
  function strike(id,point,power){
    if(fallen.has(id)||!parts.has(id))return null
    const b=damage.get(id)??inspect(id)
    if(falling.has(b))return b
    const d=b.damageState,frame=b.interior?.frame(point),wall=frame?.wall
    let index=-1,best=2.4*2.4
    for(let i=0;i<d.x;i++){
      const h=b.holes[i],dist=(h.x-point.x)**2+(h.y-point.y)**2+(h.z-point.z)**2
      if(dist<best&&dist<h.w*h.w){index=i;best=dist}
    }
    if(index<0){
      index=d.x++%MAX_HITS
      const across=Math.abs(point.z-b.center.z)*b.size.x>=Math.abs(point.x-b.center.x)*b.size.z
      const seed=point.x*.73+point.z*.51+point.y*1.7+index*3.4
      const flat=frame?.roof||b.span||point.y>d.w-.6
      b.profiles[index].set(wall?.dx??(across?1:0),wall?.dz??(across?0:1),(flat?-1:1)*(1+.17*Math.sin(seed)),.29*Math.cos(seed*2.1))
      b.holes[index].set(point.x,point.y,point.z,power>1?2.72:1.77)
    }else{
      const h=b.holes[index]
      h.w=Math.min(6.5,h.w+(.37+.13*Math.sin(b.hits*2.7))*power)
    }
    b.hits=Math.min(b.limit,b.hits+power);d.y=b.hits/b.limit
    b.interior?.expose(point,frame)
    if(!b.span)effects.spall?.(point,power,wall,frame?.glazing,b.wood)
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
      const f=Math.min(1,b.fall/(b.sections?.duration??(b.interior?3.15:1.8))),drop=f*f
      const tilt=(b.last.x>b.center.x?-1:1)*Math.min(.09,4/Math.max(1,b.size.x))*T.MathUtils.smoothstep(f,0,.68)
      const x=b.center.x+Math.sin(b.fall*39)*.105*(1-f),z=b.center.z
      const height=drop*(b.sections?Math.min(4,b.size.y*.28):b.center.y+b.size.y/2+6)
      if(b.sections){
        b.damageState.z=f;b.sections.fall(f)
        while(b.burst<4&&f>=.15+b.burst*.19){
          b.sections.burstPoint(b.burst,v)
          effects.fracture?.(v,(b.interior?1:.65)+b.burst*.15,b.wood);sound?.('fracture',b.burst,v)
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
        b.sections?.dispose();b.sections=b.interior=null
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
      b.sections?.dispose()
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
