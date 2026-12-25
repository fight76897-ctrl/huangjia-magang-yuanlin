import * as T from 'three'
import { Octree } from 'three/addons/math/Octree.js'

let seed = 8319
export function rand(){ seed = (Math.imul(1664525,seed)+1013904223) >>> 0; return seed/4294967296 }
export const pick = a => a[Math.floor(rand()*a.length)]
export const vec = (x,y,z) => new T.Vector3(x,y,z)
const compactTextures=globalThis.matchMedia?.('(pointer:coarse)')?.matches||globalThis.navigator?.maxTouchPoints>1
export function paint(w,h,draw,editable=false) {
  let canvas = document.createElement('canvas')
  canvas.width=w; canvas.height=h
  draw(canvas.getContext('2d'),w,h)
  // Pixel-based painters need their original coordinates. Release the large
  // backing store as soon as the static texture is ready for the GPU.
  if(compactTextures&&!editable&&Math.max(w,h)>512){
    const small=document.createElement('canvas'),scale=512/Math.max(w,h)
    small.width=Math.max(1,Math.round(w*scale));small.height=Math.max(1,Math.round(h*scale))
    small.getContext('2d').drawImage(canvas,0,0,small.width,small.height)
    canvas.width=canvas.height=0
    canvas=small
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=compactTextures?2:8
  return map
}

// Tag the collision triangles before the octree partitions them. fromGraphNode
// emits the solid meshes in insertion order, expanding indexed faces first.
class StructureTree extends Octree {
  build(){
    let first=0
    for(const m of this.source.children){
      const end=first+(m.geometry.index??m.geometry.attributes.position).count/3
      if(m.userData.structure!=null)for(let i=first;i<end;i++)this.triangles[i].structure=m.userData.structure
      first=end
    }
    this.source=null
    return super.build()
  }
}

export function kit(scene) {
  const cube=new T.BoxGeometry(), tube=new T.CylinderGeometry(1,1,1,12)
  const ball=new T.IcosahedronGeometry(1,0), oval=new T.SphereGeometry(1,12,8)
  const bulk=new Map(), dummy=new T.Object3D(), tmp=new T.Color()
  const matte=new T.MeshLambertMaterial(), solid=new T.Group()
  const benches=[]
  let frame=null,zone='',structure=null,prop=null,serial=0
  function building(id){structure=id}
  function scenery(kind){prop=!kind?null:kind.startsWith('prop:')?kind:`prop:${kind}:${serial++}`;return prop}
  function tag(m){if(prop!=null)m.userData.prop=prop;else if(structure!=null)m.userData.structure=structure;return m}
  function local(x,z,w,h,d,create,yaw=0,label='',base=0){
    frame=new T.Matrix4().makeRotationY(-yaw).scale(vec(w,h,d)).setPosition(x,base,z)
    zone=label
    try{create()}finally{frame=null;zone=''}
  }
  function instance(geo,c,x,y,z,w,h,d,rot,shadow=true){
    // Batch scenery spatially so that the GPU can skip whole groves and buildings.
    const key = `${zone}/${geo.id}/${Math.round(x/140)}/${Math.round(z/140)}/${shadow}/${structure??''}`
    if(!bulk.has(key)) bulk.set(key,{geo,items:[],shadow,zone,structure})
    dummy.position.set(x,y,z); dummy.scale.set(w,h,d)
    if(rot?.isQuaternion) dummy.quaternion.copy(rot)
    else dummy.rotation.set(...(rot||[0,0,0]))
    dummy.updateMatrix()
    if(frame)dummy.matrix.premultiply(frame)
    bulk.get(key).items.push([dummy.matrix.clone(), c, prop])
  }
  const box=(...p)=>instance(cube,...p)
  const cyl=(c,x,y,z,r,h,rot)=>instance(tube,c,x,y,z,r,h,r,rot)
  const orb=(...p)=>instance(oval,...p)
  const blob=(...p)=>instance(ball,...p)
  function beam(c,a,b,r,rect=false){
    const m=vec(...a), dir=vec(...b).sub(m), length=dir.length()
    m.addScaledVector(dir,.5)
    instance(rect?cube:tube,c,m.x,m.y,m.z,r,length,r,new T.Quaternion().setFromUnitVectors(vec(0,1,0),dir.normalize()))
  }
  function wall(x,z,w,d,h=7,y=0,yaw=0){
    const m=tag(new T.Mesh(cube,matte))
    if(prop)m.userData.structure=prop
    m.scale.set(w,h,d);m.rotation.y=yaw; m.position.set(x,y+h/2,z); solid.add(m)
    if(frame)m.applyMatrix4(frame)
  }
  // Seat top and tangent follow the same local frame as the rendered slats.
  // yaw is a walking heading: forward = (sin(yaw), -cos(yaw)).
  function bench(x,y,z,length,yaw,both=false){
    const center=vec(x,y,z),edge=vec(Math.cos(yaw),0,Math.sin(yaw)).multiplyScalar(length)
    if(frame){
      center.applyMatrix4(frame)
      edge.applyMatrix3(new T.Matrix3().setFromMatrix4(frame))
    }
    benches.push({x:center.x,y:center.y,z:center.z,length:edge.length(),yaw:Math.atan2(edge.z,edge.x),both})
  }
  function obstacle(geo){solid.add(tag(new T.Mesh(geo,matte)))}
  function mesh(geo,material,x,y,z,shadow=true){
    const m=tag(new T.Mesh(geo,material))
    m.position.set(x,y,z); m.receiveShadow=true; m.castShadow=shadow; scene.add(m)
    if(zone)m.userData.zone=zone
    if(frame)m.applyMatrix4(frame)
    return m
  }
  function sign(text,x,y,z,w,h,angle=0,light=false){
    const resolution=w<3?512:1024
    const map=paint(resolution,Math.round(resolution*h/w),(c,W,H)=>{
      c.fillStyle=light?'#fff6dc':'#283c42'; c.fillRect(0,0,W,H)
      c.strokeStyle=light?'#cfa667':'#ebb960'; c.lineWidth=H*.032
      c.strokeRect(H*.05,H*.05,W-H*.1,H*.9)
      c.fillStyle=light?'#a32414':'#ffe293'; c.textAlign='center'; c.textBaseline='middle'
      c.font=`bold ${Math.floor(H*.78)}px STKaiti,KaiTi,DFKai-SB,serif`
      Array.from(text).forEach((ch,i)=>c.fillText(ch,W*(.06+.88*(i+.5)/text.length),H*.535,W*.87/text.length))
    })
    mesh(new T.PlaneGeometry(w,h),new T.MeshLambertMaterial({map,emissive:0xffffff,emissiveMap:map,emissiveIntensity:.26}),x,y,z,false).rotateY(angle)
  }
  function finish(){
    for(const {geo,items,shadow,zone,structure} of bulk.values()){
      const group = new T.InstancedMesh(geo,matte,items.length)
      if(structure!=null)group.userData.structure=structure
      if(zone)group.userData.zone=zone
      group.castShadow=shadow; group.receiveShadow=true
      items.forEach(([m,c,id],i)=>{
        group.setMatrixAt(i,m);group.setColorAt(i,tmp.set(c))
        if(id)(group.userData.propIds??=[])[i]=id
      })
      scene.add(group)
    }
    bulk.clear()
    const tree = new StructureTree()
    tree.source=solid
    tree.maxLevel=8
    tree.trianglesPerLeaf=22
    return tree.fromGraphNode(solid)
  }
  const placements=[]
  function register(kind,x,z,w,d,yaw=0){placements.push({kind,x,z,w,d,yaw})}
  return {box,cyl,orb,blob,beam,wall,mesh,sign,instance,finish,local,obstacle,bench,benches,register,placements,building,scenery}
}
