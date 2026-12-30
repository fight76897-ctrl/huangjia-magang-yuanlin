// node tests/actors/toon-ear-check.mjs  (no build, textures, renderer or image writes)
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

const file=new URL('../../src/actors/assets/hero-toon.glb',import.meta.url)
const out=new URL('../../local/test-output/gate-fixes/model/ears.json',import.meta.url)
const bytes=readFileSync(file), sha256=data=>createHash('sha256').update(data).digest('hex')
const loader=new GLTFLoader()
loader.register(()=>({name:'GeometryOnly',loadTexture:()=>Promise.resolve(new T.Texture())}))
const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
scene.updateMatrixWorld(true)
const round=v=>Math.round(v*10000)/10000
const pct=(n,total)=>total?round(100*n/total):null
function distribution(values){
  if(!values.length)return null
  const v=values.slice().sort((a,b)=>a-b),q=f=>round(v[Math.round((v.length-1)*f)])
  return {min:q(0),p05:q(.05),median:q(.5),p95:q(.95),max:q(1)}
}
const limits={maxMirrorMm:.1,minRootOverlapMm:2,minRootCoveragePct:65,minTempleCoveragePct:40,
  minLobeCoveragePct:35,minVisibleRimPct:55,minRimAboveBowlMm:2,minMedianThicknessMm:6,
  minOuterPlaneResidualMm:1,minNeckTopEmbeddedPct:85}
// visage.Head.ear and portrait.solid: coordinates in mm, with the authored Z axis reversed.
const pinna={y:1622-23.5,z:-3.5,ry:33.5,rz:18.5,radius:1.28,baseX:58}
const earRadius=(y,z)=>Math.hypot((y-pinna.y)/pinna.ry,(z-pinna.z)/pinna.rz)
const onEar=p=>Math.abs(p.x)>pinna.baseX&&earRadius(p.y,p.z)<pinna.radius
const keyOf=p=>p.toArray().map(round).join(',')
const report={file:'src/actors/assets/hero-toon.glb',sha256:sha256(bytes),units:'mm, GLB bind pose before gameplay scale',
  axes:'Y up, +Z posterior, left = -X, right = +X (rig labels)',limits,
  method:{
    sampling:'Double-sided triangle intersections along X on a 0.5 mm YZ grid. Pixel centres, no lighting or texture tests.',
    pinna,
    root:'A continuous ear must join the same face surface. Count >=2 mm of pinna outside its medial plane only where no air gap separates it from the skull.',
    zones:'visage.Head ear mask; h = vertical, p = posterior. Root -0.72<p<0.15 and |h|<0.48. Temple -0.55<p<0.12 and 0.38<h<0.77. Lobe p<0 and h<-0.57.',
    rim:'The free helix folds back over the skull (at least three ipsilateral ray hits). Measure both the upper/posterior band 0.72<r<0.96 and the entire fold, including hair occlusion.',
    relief:'Fit |X| = aY+bZ+c on visible skin excluding hair occlusion. Subtract tilt before comparing the rim and bowl (radius<0.30). RMS is measured along X. Thickness is the front-to-back ear chord along X.',
    symmetry:'Maximum bidirectional nearest-vertex distance after reflecting one ear across X=0. Hair excluded.',
    connection:'Face and Neckline share vertices in the exported collar overlap. Check coincident bind positions there, and test all ear edges against the full head.',
    limits:'Project regression tolerances for neutral templates. Hair coverage and surface joins are geometry estimates, not clinical or animation measurements.'
  },templates:{},failures:[]}
function check(ok,message){if(!ok)report.failures.push(message)}

function readMesh(name){
  const mesh=scene.getObjectByName(name)
  assert(mesh?.isSkinnedMesh,`Missing skinned mesh ${name}`)
  const {index,attributes:{position,skinWeight,skinIndex}}=mesh.geometry
  const points=Array.from({length:position.count},(_,i)=>{
    const p=mesh.getVertexPosition(i,new T.Vector3()).applyMatrix4(mesh.matrixWorld).multiplyScalar(1000)
    assert(Number.isFinite(p.x+p.y+p.z),`Non-finite ${name} vertex ${i}`)
    p.skull=0
    for(let j=0;j<4;j++)if(mesh.skeleton.bones[skinIndex.getComponent(i,j)]?.name==='Skull')p.skull+=skinWeight.getComponent(i,j)
    return p
  })
  const triangles=[]
  for(let i=0;i<(index?.count??points.length);i+=3)triangles.push([i,i+1,i+2].map(j=>points[index?index.getX(j):j]))
  return {name,points,triangles,morphs:mesh.morphTargetInfluences??[]}
}

// Weld only exported UV splits at coincident points. Resolve components by
// triangle adjacency so a new strip resolution cannot change ear identity.
function components(mesh){
  const weld=new Map(),parent=[]
  const find=i=>parent[i]===i?i:(parent[i]=find(parent[i]))
  for(const p of mesh.points){
    const key=keyOf(p)
    if(!weld.has(key)){weld.set(key,parent.length);parent.push(parent.length)}
    p.id=weld.get(key)
  }
  for(const [a,b,c] of mesh.triangles){parent[find(b.id)]=find(a.id);parent[find(c.id)]=find(a.id)}
  const parts=new Map()
  for(const p of mesh.points){
    const id=find(p.id)
    if(!parts.has(id))parts.set(id,{points:[],triangles:[],bounds:new T.Box3()})
    const part=parts.get(id);part.points.push(p);part.bounds.expandByPoint(p)
  }
  for(const triangle of mesh.triangles)parts.get(find(triangle[0].id)).triangles.push(triangle)
  return [...parts.values()]
}

function topology(mesh,face,sign){
  // The cut around the ear is artificial. Every cut edge must have its opposite
  // winding on the adjacent face, not a hole or a second, detached shell.
  const edges=new Map(),normal=new T.Vector3(),origin=new T.Vector3(sign*pinna.baseX,pinna.y,pinna.z)
  const edge=(a,b)=>a.id<b.id?a.id+':'+b.id:b.id+':'+a.id
  let volume=0,degenerate=0
  for(const tri of mesh.triangles){
    const [a,b,c]=tri
    normal.crossVectors(b.clone().sub(a),c.clone().sub(a))
    if(normal.lengthSq()<1e-12)degenerate++
    // Signed volume closed by a fan to the medial anchor (fan tetrahedra have zero volume).
    volume+=normal.dot(a.clone().sub(origin))/6
    for(let i=0;i<3;i++){
      const key=edge(tri[i],tri[(i+1)%3])
      if(!edges.has(key))edges.set(key,{inside:0,n:0,balance:0})
      edges.get(key).inside++
    }
  }
  for(const tri of face.triangles)for(let i=0;i<3;i++){
    const a=tri[i],b=tri[(i+1)%3],e=edges.get(edge(a,b))
    if(e){e.n++;e.balance+=a.id<b.id?1:-1}
  }
  const joined=[...edges.values()].filter(e=>e.inside===1).length
  assert(joined>0&&mesh.points.length-edges.size+mesh.triangles.length===1,'Expected a connected pinna disk stitched to the head')
  return {vertices:mesh.points.length,triangles:mesh.triangles.length,joined,degenerate,
    badEdges:[...edges.values()].filter(e=>e.n!==2||e.balance!==0).length,signedVolumeMm3:round(volume),
    minSkullWeight:round(Math.min(...mesh.points.map(p=>p.skull)))}
}

// Bin projected triangle bounds, then interpolate actual ray hits, including
// both sides of the pinna. Collapsed projections carry no area.
function rays(mesh){
  const u='y',v='z',d='x',cells=new Map()
  const bin=x=>Math.floor(x/4),key=(a,b)=>a*10000+b
  for(const [a,b,c] of mesh.triangles){
    const x=a[u],z=a[v],bx=b[u]-x,bz=b[v]-z,cx=c[u]-x,cz=c[v]-z,det=bx*cz-cx*bz
    if(Math.abs(det)<1e-10)continue
    const tri={x,z,h:a[d],p:b[d]-a[d],q:c[d]-a[d],xx:cz/det,xz:-cx/det,zx:-bz/det,zz:bx/det}
    const endX=bin(Math.max(x,b[u],c[u])),endZ=bin(Math.max(z,b[v],c[v]))
    for(let i=bin(Math.min(x,b[u],c[u]));i<=endX;i++)for(let j=bin(Math.min(z,b[v],c[v]));j<=endZ;j++){
      const id=key(i,j)
      if(!cells.has(id))cells.set(id,[])
      cells.get(id).push(tri)
    }
  }
  return (x,z,sign=1)=>{
    const bucket=cells.get(key(bin(x),bin(z)))
    if(!bucket)return null
    const hits=[]
    for(const t of bucket){
      const dx=x-t.x,dz=z-t.z,alpha=t.xx*dx+t.xz*dz,beta=t.zx*dx+t.zz*dz
      if(alpha< -1e-8||beta< -1e-8||alpha+beta>1.00000001)continue
      const hit=sign*(t.h+alpha*t.p+beta*t.q)
      if(hit>0&&!hits.some(h=>Math.abs(h-hit)<1e-6))hits.push(hit)
    }
    return hits.sort((a,b)=>a-b)
  }
}

function mirrorError(a,b){
  let maximum=0
  for(const p of a.points){
    let best=Infinity
    for(const q of b.points){
      const d=(p.x+q.x)**2+(p.y-q.y)**2+(p.z-q.z)**2
      best=Math.min(best,d)
      if(best===0)break
    }
    maximum=Math.max(maximum,best)
  }
  return Math.sqrt(maximum)
}

function plane(samples){
  const sum=fn=>samples.reduce((s,p)=>s+fn(p),0)
  const y=sum(p=>p.y)/samples.length,z=sum(p=>p.z)/samples.length,x=sum(p=>p.x)/samples.length
  const yy=sum(p=>(p.y-y)**2),zz=sum(p=>(p.z-z)**2),yz=sum(p=>(p.y-y)*(p.z-z))
  const xy=sum(p=>(p.x-x)*(p.y-y)),xz=sum(p=>(p.x-x)*(p.z-z)),det=yy*zz-yz*yz
  assert(det>0,'Insufficient area for a surface fit')
  const a=(xy*zz-xz*yz)/det,b=(xz*yy-xy*yz)/det
  for(const p of samples)p.residual=p.x-x-a*(p.y-y)-b*(p.z-z)
  return {samples:samples.length,rmsMm:round(Math.sqrt(sum(p=>p.residual**2)/samples.length)),
    slopeY:round(a),slopeZ:round(b),residualMm:distribution(samples.map(p=>p.residual))}
}

function earProbe(ear,sign,face,head,hair){
  const area=[],topo=topology(ear,face,sign)
  const dy=pinna.ry*pinna.radius,dz=pinna.rz*pinna.radius
  for(let y=Math.floor(pinna.y-dy)+.25;y<pinna.y+dy;y+=.5){
    for(let z=Math.floor(pinna.z-dz)+.25;z<pinna.z+dz;z+=.5){
      const h=(y-pinna.y)/pinna.ry,p=(z-pinna.z)/pinna.rz,r=Math.hypot(h,p)
      if(r>=pinna.radius)continue
      const hits=head(y,z,sign),x=hits?.at(-1)
      if(!(x>pinna.baseX))continue
      const folded=hits.length>=3,gap=folded?hits.at(-2)-hits.at(-3):0
      const thickness=x-Math.max(pinna.baseX,hits.at(-2)??0)
      const exposed=!folded||x>hits.at(-3)+.1,occluded=(hair(y,z,sign)?.at(-1)??-Infinity)>=x-.1
      area.push({y,z,h,p,r,x,folded,exposed,occluded,thickness,gap,overlap:hits.length===1?thickness:0})
    }
  }
  const zone=filter=>{
    const sample=area.filter(filter),connected=sample.filter(p=>p.overlap>=limits.minRootOverlapMm)
    assert(sample.length,'Empty pinna zone')
    return {samples:sample.length,projectedAreaMm2:sample.length*.25,embeddedPct:pct(connected.length,sample.length),
      overlapMm:distribution(sample.map(p=>p.overlap)),airGapMm:distribution(sample.map(p=>p.gap).filter(x=>x!==null)),
      exposedPct:pct(sample.filter(p=>p.exposed).length,sample.length),
      visibleWithHairPct:pct(sample.filter(p=>p.exposed&&!p.occluded).length,sample.length)}
  }
  const outer=area.filter(p=>p.exposed),outerFit=outer.length>=3?plane(outer):null
  const rim=p=>p.folded&&p.r>.72&&p.r<.96&&(p.h>.48||p.p>.52)
  const ridge=distribution(outer.filter(rim).map(p=>p.residual))
  const bowl=distribution(outer.filter(p=>p.r<.30).map(p=>p.residual))
  return {topology:topo,boundsMm:{min:ear.bounds.min.toArray().map(round),max:ear.bounds.max.toArray().map(round)},
    thicknessMm:distribution(area.map(p=>p.thickness)),outerFit,
    rimAboveBowlMm:ridge&&bowl?round(ridge.median-bowl.median):null,
    root:zone(({p,h})=>p>-.72&&p<.15&&Math.abs(h)<.48),temple:zone(({p,h})=>p>-.55&&p<.12&&h>.38&&h<.77),
    lobe:zone(({p,h})=>p<0&&h<-.57),rim:zone(rim),fold:zone(p=>p.folded),whole:zone(()=>true)}
}

for(const sex of ['M','F']){
  const face=readMesh('Face'+sex),skin=readMesh('Neckline'+sex),hair=rays(readMesh('Hair'+sex+'01'))
  assert.equal(components(skin).length,1,sex+' neck connectivity')
  const ears=components({points:face.points.filter(onEar),triangles:face.triangles.filter(t=>t.every(onEar))})
    .sort((a,b)=>a.bounds.min.x-b.bounds.min.x)
  assert.equal(ears.length,2);assert(ears[0].bounds.max.x<0&&ears[1].bounds.min.x>0)
  // Re-index on the complete surface, so topology() sees the other side of each cut.
  assert.equal(components(face).length,1,sex+' detached facial geometry')
  const head=rays(face)
  const mirrorMm=Math.max(mirrorError(...ears),mirrorError(...ears.slice().reverse()))
  // portrait.py splits the atlas at EYE_LEVEL + LOW + 60 mm, overlapping by -4/+12 mm.
  const split=1622-232+60,ring=skin.points.filter(p=>p.y>=split-4)
  assert(ring.length&&ring.some(p=>p.y>=split),sex+' missing collar overlap')
  const shared=new Set(face.points.map(keyOf)),embedded=ring.filter(p=>shared.has(keyOf(p)))
  const neckTopEmbeddedPct=pct(embedded.length,ring.length)
  const probes=ears.map((ear,i)=>earProbe(ear,i?1:-1,face,head,hair))
  report.templates[sex]={mirrorMm,neckTopEmbeddedPct,neckSamples:ring.length,probes}
  check(mirrorMm<=limits.maxMirrorMm,sex+' asymmetry '+mirrorMm)
  check(neckTopEmbeddedPct>=limits.minNeckTopEmbeddedPct,sex+' neck '+neckTopEmbeddedPct)
  for(const [i,p] of probes.entries()){
    const key=sex+['L','R'][i]
    check(p.topology.badEdges===0&&p.topology.degenerate===0&&p.topology.signedVolumeMm3>0&&p.topology.minSkullWeight>.999,key+' topology')
    for(const zone of ['root','temple','lobe']){
      const threshold=limits['min'+zone[0].toUpperCase()+zone.slice(1)+'CoveragePct']
      check(p[zone].embeddedPct>=threshold,key+' '+zone+' '+p[zone].embeddedPct)
    }
    check(p.rim.visibleWithHairPct>=limits.minVisibleRimPct,key+' exposed rim '+p.rim.visibleWithHairPct)
    check(p.fold.visibleWithHairPct>=limits.minVisibleRimPct,key+' visible helix '+p.fold.visibleWithHairPct)
    check(p.rimAboveBowlMm>=limits.minRimAboveBowlMm,key+' relief '+p.rimAboveBowlMm)
    check(p.thicknessMm.median>=limits.minMedianThicknessMm,key+' thickness '+p.thicknessMm.median)
    check(p.outerFit.rmsMm>=limits.minOuterPlaneResidualMm,key+' plane '+p.outerFit.rmsMm)
  }
  console.log({sex,mirrorMm,neckTopEmbeddedPct,visibleRim:probes.map(p=>p.rim.visibleWithHairPct)})
}
mkdirSync(new URL('./',out),{recursive:true})
writeFileSync(out,JSON.stringify(report,null,2))
assert.deepEqual(report.failures,[])
