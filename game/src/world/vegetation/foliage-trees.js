import * as T from 'three'
import {vec} from '../../shared/utils/draw.js'
import {plantRandom,barkTexture,leafMaterial} from './foliage-textures.js'
import shapes from './crown-shapes.json' with {type:'json'}

const tau=Math.PI*2,turn=2.39996
export const treeParts=new WeakMap()
const barkHighlight=new T.Color(0xc3ac87)
const bedTones=[0x94b94e,0x588f42,0x589340,0x4e843b,0x75a044,0x41783e,0x679c4b,0x396944]
const banyan={reach:.31,depth:.16,rise:.71,bark:0x95836b,leaf:0,tones:[0x295d48,0x488148,0x79a640,0xa6c951]}
const camphor={reach:.25,depth:.21,rise:.74,bark:0x896c52,leaf:0,tones:[0x326549,0x518f47,0x87b743,0xb8d459]}
const magnolia={reach:.17,depth:.25,rise:.76,bark:0x938573,leaf:1,tones:[0x235543,0x357552,0x629b47,0x93bc58]}
const bauhinia={reach:.27,depth:.18,rise:.71,bark:0x805f4f,leaf:0,tones:[0x3a6646,0x67914a,0x8eac4e,0xb6c964],flowers:[0xe75a88,0xff89ac,0xffbbce]}
const trumpet={reach:.24,depth:.19,rise:.75,bark:0x896e5c,leaf:1,tones:[0x41653b,0x889335,0xa5b440,0xcada50],flowers:[0xffa810,0xffd326,0xffeb62]}
// Guide-evidence.md: yellow trumpet and kapok plantings are documented. The
// individual trees and scattered summer flame trees are landscape estimates.
const kapok={reach:.21,depth:.15,rise:.78,bark:0x817263,leaf:0,tones:camphor.tones,flowers:[0xed442a,0xf9653f,0xff8157]}
const flame={reach:.34,depth:.13,rise:.69,bark:0x84715b,leaf:1,tones:banyan.tones,flowers:[0xec2715,0xff3418,0xff401a]}

function species(x,z,bloom,random){
  // The tower and lake plantings are documented in Guide-evidence.md.
  if(bloom==='gold'||bloom&&Math.abs(x)<40&&z< -420&&z> -501)return trumpet
  if(bloom)return random()<.24?kapok:bauhinia
  if(Math.abs(x)<36&&z< -450&&z> -525)return banyan
  if(Math.abs(x)===12)return banyan
  if(Math.abs(x)===36)return camphor
  // Local stands share a dominant species, with occasional different neighbours.
  const stand=plantRandom(Math.floor(x/43),Math.floor(z/43))()
  const sample=random()<.68?stand:random()
  return sample<.29?banyan:sample<.65?camphor:sample<.76?flame:magnolia
}

export class PlantBatch {
  positions=[]
  normals=[]
  colors=[]
  uv=[]
  indices=[]
  color=new T.Color()

  markProp(id,start){
    if(!id||this.indices.length===start)return
    const last=this.props?.at(-1)
    if(last?.id===id&&last.end===start)last.end=this.indices.length
    else (this.props??=[]).push({id,start,end:this.indices.length})
  }

  vertex(x,y,z,nx,ny,nz,u,v,tone,light){
    this.positions.push(x,y,z);this.normals.push(nx,ny,nz);this.uv.push(u,v)
    const c=this.color.set(tone).multiplyScalar(255*light)
    this.colors.push(Math.min(255,Math.round(c.r)),Math.min(255,Math.round(c.g)),Math.min(255,Math.round(c.b)))
  }

  draw(k,mat,name,nearOnly=false){
    if(!this.indices.length)return
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
    g.setAttribute('normal',new T.Float32BufferAttribute(this.normals,3))
    g.setAttribute('color',new T.Uint8BufferAttribute(this.colors,3,true))
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    g.setIndex(this.indices)
    const mesh=k.mesh(g,mat,0,0,0)
    mesh.name=name
    if(this.props&&mesh.userData)mesh.userData.propRanges=this.props
    for(const [tree,start,end] of this.ranges??[]){
      if(!treeParts.has(tree))treeParts.set(tree,[])
      treeParts.get(tree).push({position:g.attributes.position,start,end})
    }
    if(!nearOnly||!mesh.parent)return
    // Only fine detail drops out. The exporter sees one complete, visible mesh,
    // with no duplicate low-poly model and no dependency on a camera or shader.
    g.computeBoundingSphere()
    const {center,radius}=g.boundingSphere,lod=new T.LOD(),empty=new T.Group()
    mesh.parent.add(lod);lod.position.copy(center);mesh.position.sub(center)
    empty.visible=false
    lod.addLevel(mesh,0).addLevel(empty,radius+68,.08)
  }
}

// Sweep joined rings along the branch. The cross section follows each bend without
// spinning, and the last ring meets the next fork inside the parent limb.
function limb(batch,points,radii,sides,bark,angle){
  const tangent=vec(0,0,0),u=vec(Math.cos(angle),0,Math.sin(angle)),v=vec(0,0,0),n=vec(0,0,0)
  const tint=new T.Color(bark).lerp(barkHighlight,.08+.08*Math.sin(angle*3))
  const phase=.5+.5*Math.sin(angle*7)
  let length=0
  for(let j=0;j<points.length;j++){
    const p=points[j],prev=points[j-1]||p,next=points[j+1]||p
    tangent.subVectors(next,prev).normalize()
    v.crossVectors(tangent,u).normalize();u.crossVectors(v,tangent)
    length+=p.distanceTo(prev)
    // Fine ends taper to one point. Keep per-face UVs at the tip for bark.
    const base=batch.positions.length/3,tip=radii[j]===0
    for(let i=0;i<(tip?sides:sides+1);i++){
      const t=(i+(tip?.5:0))/sides,a=t*tau,r=radii[j]*(1+.062*Math.cos(3*a+angle))
      n.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(v,Math.sin(a))
      const value=(p.y<.25?.56:.87+.25*j/(points.length-1))*(.96+.14*Math.sin(a*2+angle))
      batch.vertex(p.x+n.x*r,p.y+n.y*r,p.z+n.z*r,n.x,n.y,n.z,t+phase,length*.49+phase,tint,value)
      if(j&&i<sides){
        const b=base+i,a=b-sides-1
        batch.indices.push(a,a+1,b)
        if(!tip)batch.indices.push(b,a+1,b+1)
      }
    }
  }
}

const corners=[[-1,-1],[1,-1],[1,1],[-1,1]]
// Bow the broadest sprays around an off-centre ridge. Small shoots only need
// a twist across the diagonal. Both use smooth, outward-facing foliage normals.
export function spray(batch,p,a,w,h,tilt,tile,tone,light,bow=0){
  const dx=Math.cos(a),dz=Math.sin(a),up=Math.sqrt(1-tilt*tilt),base=batch.positions.length/3
  const flower=tile===3,extent=flower?.123:.248,flip=dx*dz<0?-extent:extent
  const u0=flower?((tone>>8&255)>153?.875:.625):tile%2*.5+.25
  const v0=flower?((tone&255)>110?.375:.125):tile<2?.75:.25
  const twist=(dx*.14+dz*.1)*Math.min(w,h),roll=.19*dz
  for(const [u,v] of corners){
    const depth=u*v*twist-bow*.48,side=(u+v*roll)*w,vertical=(v-roll*u)*h
    const r=depth*up-vertical*tilt
    const outward=.42+.31*up-v*tilt*.38
    const nx=dx*outward+dz*u*.64,nz=dz*outward-dx*u*.64,ny=.54+.35*tilt+v*.52
    const scale=1/Math.sqrt(nx*nx+ny*ny+nz*nz)
    batch.vertex(p.x+side*dz+r*dx,p.y+vertical*up+depth*tilt,p.z-side*dx+r*dz,
      nx*scale,ny*scale,nz*scale,u0+u*flip,v0+v*extent,tone,light*(.94+v*.19+u*roll*.5))
  }
  if(bow){
    const r=bow*.52*up,peak=base+4
    batch.vertex(p.x+dx*r,p.y+bow*.52*tilt,p.z+dz*r,dx*up,tilt,dz*up,u0+roll*.11,v0+.023,tone,light*1.1)
    for(let i=0;i<4;i++)batch.indices.push(base+i,base+(i+1)%4,peak)
  }else{
    batch.indices.push(base,base+1,base+2,base,base+2,base+3)
  }
}

function offset(p,a,d,y){return vec(p.x+Math.cos(a)*d,p.y+y,p.z+Math.sin(a)*d)}

function crown(batch,p,a,w,h,plant,random){
  const {leaf,tones,flowers}=plant
  const light=.94+random()*.21,skew=Math.sin(a*3)
  // Three overlapping lobes retain their volume after the small shoots drop out.
  spray(batch,offset(p,a,w*.28,-h*.06),a,w*1.09,h,.29+skew*.15,leaf,tones[1],light)
  spray(batch,offset(p,a+2,w*.23,h*.04),a+1.97+skew*.32,w,h*1.08,.46,leaf,tones[2],light*.88)
  spray(batch,offset(p,a-1.7,w*.12,h*.29),a-1.58,w*1.07,Math.min(w*.94,h*1.26),.78+skew*.11,leaf,tones[2],light*.94)
  if(flowers)for(let i=0;i<2;i++){
    const dir=a+i*turn,level=random(),tip=offset(p,dir,w*(.86-.34*level),h*(level-.18))
    const size=w*.71
    spray(batch,tip,dir,size,size*.83,.24+random()*.64,3,flowers[Math.floor(level*3)],1.19)
  }
}

function dressBed(leaves,{x,y,z,a,petals,radius=.59,depth=.37,tones=bedTones,hedge}){
  const random=plantRandom(x,z),c=Math.cos(a),s=Math.sin(a)
  if(hedge){
    const {height,width,axis}=hedge
    for(let j=0;j<4;j++){
      const angle=axis+(j%2)*Math.PI
      const tip=offset(vec(x,height*.54,z),angle,width*.49,random()*.062)
      spray(leaves,tip,angle+(random()-.5)*.47,.53,height*.59,.07,0,tones[j+1],.77)
    }
  }
  for(const [j,[u,v,w,size]] of shapes.hedge.entries()){
    const dir=a+Math.atan2(w,u),span=radius*(size+.32)
    const tip=vec(x+radius*1.32*(c*u-s*w),y+depth*(v*2-.91),z+radius*1.32*(s*u+c*w))
    spray(leaves,tip,dir,span,depth*(.86+random()*.33),j===0?.92:.23+random()*.4,j===1?2:0,tones[j%tones.length],1)
  }
  for(const {dx,dz,color,height,yaw,size} of petals){
    const tip=vec(x+dx,y+height+.095,z+dz)
    spray(leaves,tip,yaw,size*1.44,size*1.12,.32+random()*.57,3,color,1.24)
    spray(leaves,tip,yaw+1.64,size*1.14,size,.48,3,color,1.11)
  }
}

// Normalised leaf clusters come from the local glTFs. Connect each cluster to
// a leader in its sector so the silhouette survives the loss of nearby twigs.
function formFor(plant){
  if(plant===banyan||plant===flame)return shapes.spreading
  if(plant===magnolia)return shapes.upright
  return plant.flowers?shapes.arching:shapes.rounded
}

function specimen(wood,leaves,twigs,shoots,plant,random,fork,a,h,width,r){
  const {bark,tones,flowers,leaf}=plant,wide=plant===banyan||plant===flame
  const form=formFor(plant)
  const c=Math.cos(a),s=Math.sin(a),span=width*(wide?1.41:1.29),height=h*(wide?.42:.55)
  const elbows=[],count=wide?4:3
  for(let i=0;i<count;i++){
    const angle=a+i*tau/count
    const bend=offset(fork,angle+.32,span*.23,h*(.083+random()*.061))
    const end=offset(fork,angle-.18,span*(.37+random()*.14),h*(.22+random()*.098))
    limb(wood,[fork,bend,end],[r*.71,r*.49,r*.28],5,bark,angle)
    elbows.push(end)
    if(plant===banyan&&h>6){
      const fall=Math.min(end.y-2.36,h*(.14+random()*.19))
      limb(twigs,[end,offset(end,angle,.046,-fall*.45),offset(end,angle,.018,-fall)],[.028,.014,0],3,bark,angle)
    }
  }
  for(const [i,[u,v,w,size]] of form.entries()){
    const angle=Math.atan2(w,u),dir=a+angle,light=.83+.36*v
    const center=vec(fork.x+span*(c*u-s*w),Math.max(fork.y+.64,h*(wide?.53:.45)+v*height),fork.z+span*(s*u+c*w))
    const b=elbows[(Math.round(angle*count/tau)+count)%count]
    limb(twigs,[b,center],[r*.25,0],3,bark,dir)
    const radius=span*(.27+size*1.16),rise=height*(.13+size*.77),shade=v<.35?0:v<.57?1:2
    spray(leaves,center,dir,radius,rise,.32,leaf,tones[shade],light,radius*.35)
    spray(leaves,center,dir+1.62,radius*.97,rise*1.05,.57,leaf,tones[shade+1],light*.89)
    spray(leaves,offset(center,dir,.07*radius,.28*rise),dir+2.91,radius,radius*.91,.88,leaf,tones[shade+1],light)
    spray(shoots,offset(center,dir,.65*radius,-.21*rise),dir+.34,radius*.59,rise*.75,.39,2,tones[shade+1],light)
    if(!flowers)continue
    for(let j=0;j<(plant===trumpet?4:2);j++){
      const az=dir+j*turn,tip=offset(center,az,radius*(.81-.11*j),rise*(j*.32-.31))
      const scale=radius*(plant===trumpet?.92:.61)
      spray(j?shoots:leaves,tip,az,scale,scale*.8,.12+j*.24,3,flowers[(i+j)%3],1.26)
    }
  }
}

function grow(wood,leaves,fineWood,fineLeaves,[x,z,h,bloom,detail]){
  const random=plantRandom(x,z),plant=species(x,z,bloom,random),a=random()*tau
  if(h<2){
    crown(leaves,vec(x,h*.33,z),a,h*.76,h*.47,plant,random)
    return
  }
  const r=h*(detail?.022:.017)*(.91+random()*.17),foot=vec(x,-.11,z)
  const collar=vec(x,h*.072,z),fork=offset(collar,a,h*.024,Math.max(2.21,h*((plant===banyan?.31:plant===kapok?.48:.37)+random()*.075))-collar.y)
  const {bark,reach,rise,depth}=plant
  const width=h*reach*(.93+random()*.16),height=h*depth
  if(detail){
    const bend=offset(collar,a-.87,h*.016,h*.15)
    limb(wood,[foot,collar,bend,fork],[r*1.67,r*1.02,r*.88,r*.81],8,bark,a)
    for(let i=0;i<5;i++){
      const dir=a+i*turn,span=Math.min(1.12,r*(3.7+random()*1.5))
      const knee=offset(foot,dir,span*.44,.21),end=offset(foot,dir+.19,span,-.02)
      limb(fineWood,[collar,knee,end],[r*.71,r*.51,0],4,bark,dir)
    }
    specimen(wood,leaves,fineWood,fineLeaves,plant,random,fork,a,h,width,r)
    return
  }
  limb(wood,[foot,collar,fork],[r*1.49,r,r*.72],5,bark,a)

  // Lower-cost trees use the same crown's summit and two opposing shoulders.
  const form=formFor(plant)
  for(let j=0;j<3;j++){
    const [u,v,w0,spread]=form[j===0?0:form===shapes.spreading?j===1?3:10:j===1?6:8]
    const dir=a+Math.atan2(w0,u),top=j===0
    const y=Math.max(fork.y+.82,h*(top?(plant===flame?.79:.91):rise+(v-.46)*.39))
    const end=offset(fork,dir,width*(top?.28:Math.hypot(u,w0)*1.32),y-fork.y)
    const w=h*(plant===magnolia?.172:.226)*(.77+spread+random()*.12)
    limb(wood,[fork,end],[r*(top?.74:.6),0],4,bark,dir)
    crown(leaves,end,dir,w*1.32,height*1.2,plant,random)
  }
}

// Build one tile at a time so temporary JS arrays do not span the whole campus.
export function foliage(k,trees,beds=[]){
  const bark=new T.MeshLambertMaterial({map:barkTexture(),vertexColors:true})
  const leaf=leafMaterial(true)
  const cells=new Map()
  function cell(x,z){
    const key=`${Math.round(x/140)}_${Math.round(z/140)}`
    if(!cells.has(key))cells.set(key,{trees:[],beds:[]})
    return cells.get(key)
  }
  for(const tree of trees)cell(tree[0],tree[1]).trees.push(tree)
  for(const bed of beds)cell(bed.x,bed.z).beds.push(bed)
  for(const [key,items] of cells){
    const wood=new PlantBatch(),leaves=new PlantBatch(),fineWood=new PlantBatch(),fineLeaves=new PlantBatch()
    // Keep the original batches and LOD; identify just the vertices of a struck tree.
    const batches=[wood,leaves,fineWood,fineLeaves]
    for(const tree of items.trees){
      for(const batch of batches)batch.start=batch.positions.length
      grow(wood,leaves,fineWood,fineLeaves,tree)
      for(const batch of batches)if(batch.start<batch.positions.length){
        batch.ranges??=[];batch.ranges.push([tree,batch.start,batch.positions.length])
      }
    }
    for(const bed of items.beds){
      const start=fineLeaves.indices.length
      dressBed(fineLeaves,bed);fineLeaves.markProp(bed.prop,start)
    }
    wood.draw(k,bark,'Canopy_Boughs_'+key)
    leaves.draw(k,leaf,'Canopy_'+key)
    fineWood.draw(k,bark,'Canopy_RootsAndTwigs_'+key,true)
    fineLeaves.draw(k,leaf,'Canopy_Sprays_'+key,true)
  }
}
