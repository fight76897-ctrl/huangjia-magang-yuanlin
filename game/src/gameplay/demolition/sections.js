import * as T from 'three'
import {footprints,insideBlock,tower,galleryWalks,ground,waterLevel,stands} from '../../world/map/layout.js'
import {polygonShape} from '../../world/buildings/blocks.js'
import {paint} from '../../shared/utils/draw.js'

const {clamp,smoothstep}=T.MathUtils
const blocks=new Map(footprints.filter(b=>b.site>=0&&!b.link).map(b=>[b.site,b]))
const galleries=new Map(galleryWalks.map(path=>['gallery:'+path.id,path]))
const stone=[0xfff3df,0xdfd4c9,0xffebe2,0xc7b6a5,0xf1eee8]
const edgeTints=[0xb4583c,0x7f3f2f,0xbba28b,0x643930,0x984633,0xd9c5a8]
const noise=n=>{const x=Math.sin(n*12.9898)*43758.5453;return x-Math.floor(x)}
// The landmark has a dedicated model, outside the ordinary footprint list.
const octagon={levels:8,holes:[],ring:Array.from({length:8},(_,i)=>{
  const a=(i+.5)*Math.PI/4
  return [tower[0]+6.1*Math.cos(a),tower[1]+6.1*Math.sin(a)]
})}

function wallPanel(brick){
  const shape=new T.Shape([ [0,.05],[.7,0],[.77,.13],[1,.18],[.92,.4],[.75,.38],[.79,.53],
    [.44,.55],[.48,.72],[.31,.74],[.28,.93],[.06,1],[0,.68],[.09,.61],[.025,.26]
  ].map(([x,y])=>new T.Vector2(x,y)))
  const geometry=new T.ExtrudeGeometry(shape,{depth:.39,bevelEnabled:false}).translate(-.5,-.5,-.195)
  const map=brick??paint(192,192,c=>{
    c.fillStyle='#704336';c.fillRect(0,0,192,192)
    for(let y=0;y<24;y++)for(let x=-1;x<9;x++){
      c.fillStyle=['#ab5542','#ae503c','#9d4938','#a34736'][Math.abs(x*7+y*13+x*y)%4]
      c.fillRect(x*23+(y%2)*11,y*8,22,7)
    }
    c.fillStyle='#b6a08d';c.fillRect(0,158,192,12)
    c.strokeStyle='#3c302b';c.lineWidth=3;c.beginPath();c.moveTo(26,5);c.lineTo(42,50);c.lineTo(36,83);c.lineTo(82,116);c.lineTo(76,132);c.lineTo(106,177);c.stroke()
  })
  return {geometry,material:new T.MeshLambertMaterial({map})}
}

export function strength(id,size){
  if(typeof id!=='number'){
    const kind=String(id).split(':',1)[0]
    if(kind==='bridge'||kind==='pavilion')return 4
    if(kind==='gallery'||kind==='annex'){
      const points=galleries.get(id)?.points
      const span=points?points.reduce((d,[x,z],i)=>i?d+Math.hypot(x-points[i-1][0],z-points[i-1][1]):0,0):Math.max(size?.x??0,size?.z??0)
      return span>=30?6:span>=14?5:4
    }
    return 8
  }
  const block=blocks.get(id)
  if(!block)return 16
  return 12+clamp(Math.floor((block.levels-2)/2)+Math.floor(block.box.w*block.box.d/3500),0,4)
}

// Use wall tangents, including the inner edges of courtyards. A section is
// placed only on the occupied side of the wall, never across a courtyard.
function edgesOf(block){
  const edges=[]
  for(const ring of [block.ring,...block.holes])for(let i=0;i<ring.length;i++){
    const [x,z]=ring[i],[u,v]=ring[(i+1)%ring.length],length=Math.hypot(u-x,v-z)
    if(length<.25)continue
    const dx=(u-x)/length,dz=(v-z)/length
    const sign=insideBlock(block,(x+u)/2-.14*dz,(z+v)/2+.14*dx)?1:-1
    edges.push({x,z,dx,dz,length,nx:-dz*sign,nz:dx*sign,yaw:-Math.atan2(dz,dx)})
  }
  return edges
}

function nearest(edges,p){
  let best=Infinity,choice
  for(const wall of edges){
    const {x,z,dx,dz,length}=wall,s=clamp((p.x-x)*dx+(p.z-z)*dz,0,length)
    const d=(x+s*dx-p.x)**2+(z+s*dz-p.z)**2
    if(d<best){choice={wall,s};best=d}
  }
  return choice
}

// Follow the centreline around bends. In particular, never fill the bounding
// rectangle of a dog-leg gallery with an invented floor or scatter debris there.
function openStructure(scene,b,compact,kind){
  const {center,size,span}=b,round=kind==='pavilion',wood=round||b.id==='gallery:medicine',gallery=kind==='gallery'&&!wood
  const stand=b.id.startsWith('annex:stand')?stands[Number(b.id.slice('annex:stand'.length))-1]:null
  const path=span??galleries.get(b.id),alongX=size.x>=size.z
  const halfX=alongX?size.x*.5:0,halfZ=alongX?0:size.z*.5
  const points=stand?[stand.local(0,-stand.length/2),stand.local(0,stand.length/2)]:path?.points??[[center.x-halfX,center.z-halfZ],[center.x+halfX,center.z+halfZ]]
  const depth=stand?.depth??span?.width??(path?path.width*2.18:Math.max(1,Math.min(size.x,size.z)))
  const top=center.y+size.y*.5,base=Math.max(0,center.y-size.y*.5)
  const zones=b.ruins=[],parts=[],pose=new T.Object3D(),tint=new T.Color()
  const group=new T.Group();group.name='Fractured '+kind;scene.add(group)
  b.wood=wood
  if(round){
    const sides=b.id==='pavilion:mudan'?8:6,r=depth*.36
    for(let i=0;i<sides;i++){
      const angle=i*Math.PI*2/sides,nx=Math.sin(angle),nz=Math.cos(angle)
      const w={dx:nz,dz:-nx,nx,nz,yaw:angle}
      zones.push({x:center.x+nx*r,z:center.z+nz*r,w,width:2*r*Math.sin(Math.PI/sides),seed:i,depth:r})
    }
  }else for(let i=1;i<points.length;i++){
    const [x,z]=points[i-1],[x1,z1]=points[i],length=Math.hypot(x1-x,z1-z)
    if(length<.01)continue
    const dx=(x1-x)/length,dz=(z1-z)/length,w={dx,dz,nx:-dz,nz:dx,yaw:-Math.atan2(dz,dx)}
    const n=Math.min(48,Math.max(path?1:4,Math.ceil(length/(compact?3.7:2.65))))
    for(let j=0;j<n;j++){
      const t=(j+.5)*length/n
      zones.push({x:x+t*dx,z:z+t*dz,w,width:length/n,seed:i*31+j,depth})
    }
  }
  let mesh
  function split(){
    const extent=Math.max(1,size.x,size.z)
    for(const zone of zones){
      const {x,z,w,width,seed}=zone,d=Math.hypot(x-b.last.x,z-b.last.z)
      zone.weakness=1-clamp(d/extent,0,1)
      const wave=(1-zone.weakness)*.22+noise(seed)*.045
      const y=ground(x,z),deck=span?y:gallery?base+size.y*.51:base
      function piece(h,offset,wide,high,deep,shade,delay,slope=0,post=false){
        const a=noise(parts.length+seed*.23),dir=a>.5?1:-1
        parts.push({x:x+w.nx*offset,z:z+w.nz*offset,y:h,w,wide,high,deep,shade,slope,post,
          bottom:span?waterLevel-.6:y+.11+a*.22,delay:delay+wave+.055*a,spin:(a-.5)*1.32,kick:dir*(.3+1.25*a)})
      }
      if(round){
        const r=zone.depth,eave=base+size.y*(zones.length===8 ? .51 : .59)
        const height=eave-base
        piece(eave+.32,-r*.08,width*1.19,.22,r*.73,0x41525b,.117,-.36)
        piece(eave+1.04,-r*.64,width*.72,.24,r*.68,0x344951,.084,-.5)
        piece(eave-.18,0,width,.23,.24,0x9d4c30,.23)
        piece(base+height*.5,0,.31,height,.31,0x7a3426,.32,0,true)
        piece(base+1.1,0,width,.135,.14,0x75482e,.36)
      }else if(!span){
        for(const side of [-1,1]){
          piece(top-.16-depth*.048,side*depth*.235,width*.97,.24,depth*.52,0x686665,.12,-side*.18)
          piece(top-.72,side*depth*.36,width,.22,.23,wood?0x803528:0xc1b197,.18)
          if(size.y>2.2){
            const height=top-base-.7
            piece(base+height*.5,side*depth*.36,.32,height,.35,wood?0x703224:0xa75b44,.34,0,true)
          }
        }
      }
      if(stand)for(let row=0;row<3;row++){
        const offset=depth*(.34-row*.22),h=1.17+row*1.42
        piece(h,offset,width,.42,depth*.22,0xb6afa3,.39-row*.04)
        piece(h+.36,offset,width*.92,.22,.59,row===1?0xb89c69:0x326c71,.32-row*.05)
      }
      if(span||gallery||(!wood&&base<.5)){
        piece(deck-.16,0,width,.32,depth*.96,span?0x82796f:0xb8aa94,span ? .2 : .31)
        if(span||gallery)for(const side of [-1,1])piece(deck+.83,side*depth*.45,width,.18,.15,0x70503e,.27)
      }
    }
    zones.sort((a,b)=>b.weakness-a.weakness)
    parts.sort((a,b)=>a.delay-b.delay)
    mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),parts.length)
    mesh.name='Falling span sections';mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    for(let i=0;i<parts.length;i++)mesh.setColorAt(i,tint.setHex(parts[i].shade))
    group.add(mesh)
  }
  function fall(f){
    if(!mesh)split()
    let count=0
    for(const p of parts){
      if(f<p.delay)break
      const u=clamp((f-p.delay)/Math.min(.96-p.delay,.32+.06*p.spin),0,1)
      const tilt=p.post?u*1.5:p.slope+p.spin*u,shift=p.post?-Math.sin(tilt)*p.high*.42:p.kick*u
      pose.scale.set(p.wide,p.high,p.deep)
      pose.position.set(p.x+p.w.nx*shift,p.bottom+(p.y-p.bottom)*(p.post?Math.cos(tilt):1-u*u),p.z+p.w.nz*shift)
      pose.rotation.set(tilt,p.w.yaw+u*p.spin*.46,p.post?0:u*p.kick*.64,'YXZ')
      pose.updateMatrix();mesh.setMatrixAt(count++,pose.matrix)
    }
    mesh.count=count
    if(count)mesh.instanceMatrix.needsUpdate=true
  }
  function burstPoint(i,out){
    const zone=zones[Math.floor((zones.length-1)*i/3)]
    if(!zone)return out.copy(b.last)
    return out.set(zone.x,span?ground(zone.x,zone.z):Math.max(.3,top-size.y*(.12+i*.25)),zone.z)
  }
  function dispose(){
    group.removeFromParent()
    if(mesh){mesh.dispose();mesh.geometry.dispose();mesh.material.dispose();mesh=null}
  }
  return {group,fall,burstPoint,dispose,duration:span?1.8:wood?1.95:2.4}
}

// Lazily build solid floor plates from the original footprint, plus rooms
// and closed-riser concrete stairs behind the parts exposed by hits.
export function sections(scene,b,compact,maps={}){
  if(typeof b.id==='string'){
    const kind=b.id.split(':',1)[0]
    if(b.span||kind==='gallery'||kind==='annex'||kind==='pavilion')return openStructure(scene,b,compact,kind)
  }
  const block=blocks.get(b.id)??(b.id===22?octagon:null)
  if(!block)return null
  const edges=edgesOf(block),stories=clamp(block.levels||4,2,10)
  const roof=Math.max(4,b.center.y+b.size.y/2)
  const pitch=clamp((roof-.65)/stories,2.5,6.5)
  const material=new T.MeshLambertMaterial({color:0xffffff,side:T.DoubleSide,map:maps.stone??null})
  const plates=new T.ExtrudeGeometry(polygonShape(block),{depth:.29,bevelEnabled:false}).rotateX(-Math.PI/2)
  const cube=new T.BoxGeometry(),pose=new T.Object3D(),color=new T.Color()
  const group=new T.Group();group.name='ExposedInterior';scene.add(group)
  function batch(geometry,count,name){
    const mesh=new T.InstancedMesh(geometry,material,count);mesh.name=name;mesh.count=0
    mesh.frustumCulled=false;group.add(mesh);return mesh
  }
  const slabs=batch(plates,stories-1,'Solid floor plates'),rooms=batch(cube,compact?650:980,'Landings and walls')
  const lining=batch(cube,compact?128:256,'Fractured brick edges')
  const bays=[],parts=[],floors=[],frames=[]
  let debris=null,beams=null,closed=false
  function place(mesh,i,shade){
    pose.updateMatrix();mesh.setMatrixAt(i,pose.matrix)
    if(shade!=null)mesh.setColorAt(i,color.setHex(shade))
    mesh.count=Math.max(mesh.count,i+1)
  }
  for(let level=1;level<stories;level++){
    pose.position.set(0,level*pitch-.29,0);place(slabs,level-1,0x91897e)
  }
  function frame(point){
    const face=nearest(edges,point),{wall,s}=face
    const columns=Math.max(1,Math.round(wall.length/(b.id===0?3.98:b.id===1||b.id===36?4.12:3.65)))
    const u=s/wall.length*columns%1,v=point.y/pitch%1
    face.roof=point.y>=roof-.65||Math.abs((point.x-wall.x)*wall.nx+(point.z-wall.z)*wall.nz)>2.2&&point.y>roof*.72
    face.glazing=!face.roof&&u>.09&&u<.91&&v>.15&&v<.94
    return face
  }
  // Rebuild just the cut edges on a hit. Overlapping openings must not leave
  // a floating band of brick or reinforcement across the exposed stairwell.
  function dressOpenings(){
    lining.count=0
    for(let i=frames.length-1;i>=0;i--){
      if(frames[i].roof)continue
      const {wall:w,s}=frames[i],h=b.holes[i],axis=b.profiles[i]
      const count=Math.ceil(h.w*(compact?6:10))
      for(let j=0;j<count&&lining.count<lining.instanceMatrix.count;j++){
        const seed=i*163+j+axis.z,n=noise(seed),a=(j+.6*n)*Math.PI*2/count
        const dx=Math.cos(a),dy=Math.sin(a),r=(h.w+.09+n*.16)/Math.max(Math.abs(dx),Math.abs(dy),.63*(Math.abs(dx)+Math.abs(dy)))
        const v=r*dy/axis.z,u=r*dx-v*axis.w,y=h.y+v
        if(s+u<0||s+u>w.length||y<.18||y>roof-.2||n<.16)continue
        const x=w.x+(s+u)*w.dx,z=w.z+(s+u)*w.dz
        if(b.holes.some(other=>other!==h&&other.w>0&&(x-other.x)**2+(y-other.y)**2+(z-other.z)**2<other.w**2))continue
        const steel=n>.91,d=.085-noise(seed+3)*.21
        pose.position.set(x+w.nx*d,y,z+w.nz*d)
        pose.rotation.set(.2*(n-.5),w.yaw+.24*(n-.5),steel?a-.3:(noise(seed+4)-.5)*.45,'YXZ')
        if(steel)pose.scale.set(.7+n*.46,.039,.045)
        else pose.scale.set(.26+noise(seed+1)*.49,.1+noise(seed+2)*.22,.28+n*.5)
        place(lining,lining.count,steel?0x483a32:edgeTints[j%edgeTints.length])
      }
    }
    lining.instanceMatrix.needsUpdate=true
    if(lining.instanceColor)lining.instanceColor.needsUpdate=true
  }
  function expose(point,face=frame(point)){
    if(frames.length<b.damageState.x)frames.push(face)
    dressOpenings()
    if(face.roof)return
    const {wall:w,s}=face,floor=clamp(Math.floor(point.y/pitch),0,stories-1)
    if(bays.some(q=>q.wall===w&&Math.abs(s-q.s)<4&&Math.abs(floor-q.floor)<2))return
    bays.push({wall:w,s,floor})
    const baseX=w.x+w.dx*s,baseZ=w.z+w.dz*s
    const box=(u,y,d,width,height,depth,shade,slope=0)=>{
      if(rooms.count===rooms.instanceMatrix.count||height<=.01)return
      const x=baseX+w.dx*u+w.nx*d,z=baseZ+w.dz*u+w.nz*d
      if(!insideBlock(block,x,z)||!insideBlock(block,x+w.dx*width*.47,z+w.dz*width*.47)||!insideBlock(block,x-w.dx*width*.47,z-w.dz*width*.47))return
      pose.position.set(x,y,z);pose.scale.set(width,height,depth);pose.rotation.set(0,w.yaw,slope,'YXZ')
      place(rooms,rooms.count,shade)
    }
    for(let j=Math.max(0,floor-1);j<=Math.min(stories-1,floor+1);j++){
      const range={start:rooms.count,level:j,x:baseX,z:baseZ};floors.push(range)
      const y=pitch*j,mid=y+pitch*.5
      for(let i=-4;i<=4;i++)box(i*1.48,mid,4.5,1.5,pitch,.36,(j+i)%2?0x594f47:0x685c50)
      box(0,y+.58,4.27,10.8,1.16,.11,0x444845)
      box(0,y+1.16,4.2,10.8,.07,.13,0xb5a78e)
      box(0,y+pitch-.52,4.18,11,.54,.33,0x443d39)
      for(const sign of [-1,1]){
        box(sign*3.43,y+1.07,4.14,1.15,2.14,.15,0x363839)
        box(sign*3.43,y+1.02,4.04,.94,2.04,.08,0x805842)
        box(sign*3.43,y+1.59,3.986,.66,.48,.04,0x344449)
      }
      for(const i of [-4.4,-2.6,2.6,4.4]){
        box(i,mid,.56,.39,pitch,.66,0xc2afa0)
        box(i,mid,2.62,.18,pitch,3.5,0x918174)
      }
      for(const i of [-3,0,3])box(i,y+pitch-.25,.42,3,.38,.75,0xb1a698)
      range.end=rooms.count
      if(j===stories-1)continue
      for(let i=0;i<14;i++){
        const rise=(i+1)*pitch/14,u=1.95-i*.3
        box(j%2?u:-u,y+rise*.5,2.08,.308,rise,1.78,0x8b837b)
        box(j%2?u:-u,y+rise-.035,2.08,.33,.07,1.84,0xd9cfc1)
        if(i%3===0)box(j%2?u:-u,y+rise+.41,1.23,.055,.85,.055,0x373c3e)
      }
      box(0,y+pitch*.54+.82,1.23,Math.hypot(4.22,pitch),.095,.085,0x374447,(j%2?-1:1)*Math.atan2(pitch,4.2))
      box(j%2?2.3:-2.3,y+pitch-.18,2.08,.45,.36,1.84,0xb4aaa0)
      range.end=rooms.count
    }
    rooms.instanceMatrix.needsUpdate=true
    if(rooms.instanceColor)rooms.instanceColor.needsUpdate=true
  }
  function split(){
    const perimeter=edges.reduce((sum,w)=>sum+w.length,0)
    const spacing=Math.max(2.75,perimeter*stories/(compact?126:230))
    const zones=b.ruins=[]
    // Each bay has a persistent damage bias. Its own lintel and wall fragment
    // start moving separately, and its location also anchors the settled debris.
    for(const w of edges){
      if(w.length<1.2)continue
      const n=Math.max(1,Math.round(w.length/spacing)),width=w.length/n
      for(let i=0;i<n;i++){
        const d=(i+.5)*width,x=w.x+w.dx*d,z=w.z+w.dz*d,seed=x*.76+z*.43
        let weakness=0
        for(const h of b.holes)if(h.w>0){
          const distance=Math.hypot(x-h.x,z-h.z)
          weakness=Math.max(weakness,1-clamp(distance/(9+h.w*3),0,1))
        }
        const zone={x,z,width,w,weakness,seed,delay:(1-weakness)*.105+noise(seed)*.064}
        zones.push(zone)
        for(let level=0;level<stories;level++){
          const y=(level+.5)*pitch,phase=clamp(y/b.damageState.w,0,1)
          if(b.holes.some(h=>h.w>0&&(x-h.x)**2+(y-h.y)**2+(z-h.z)**2<(h.w-.45)**2))continue
          const a=noise(seed+level*5),c=noise(seed-level*3.31+6),t=noise(seed+level*11.19)
          const start=.155+(1-phase)*.41
          const delay=start+zone.delay*.56+t*.072-.035*weakness
          const span=Math.min(width,6.5),side=a<.5?-1:1
          parts.push({zone,y,a,c,side,delay,duration:Math.min(.97-delay,.17+.13*phase+.046*c),
            width:span*(.32+a*.66),height:pitch*(.28+c*.64),offset:side*span*.19,
            kick:(.38+t*1.79)*(c<.33?-.72:1),roll:(a-.5)*3.5,spin:(t-.5)*2.4})
        }
      }
    }
    zones.sort((a,b)=>a.delay-b.delay)
    parts.sort((a,b)=>a.delay-b.delay)
    const panel=wallPanel(maps.brick)
    debris=batch(panel.geometry,parts.length,'Falling wall sections');debris.material=panel.material
    beams=batch(cube,parts.length,'Broken lintels')
    debris.instanceMatrix.setUsage(T.DynamicDrawUsage)
    beams.instanceMatrix.setUsage(T.DynamicDrawUsage)
    for(let i=0;i<parts.length;i++){
      const {a,c}=parts[i]
      debris.setColorAt(i,color.setHex(stone[Math.floor(a*stone.length)]))
      beams.setColorAt(i,color.setHex(c<.22?0x464545:c<.62?0xb6ac99:0x7f7061))
    }
    for(const range of floors)range.delay=.1+.31*(1-(range.level+1)/stories)+.075*clamp(Math.hypot(range.x-b.last.x,range.z-b.last.z)/28,0,1)
    rooms.instanceMatrix.setUsage(T.DynamicDrawUsage);rooms.userData.origin=rooms.instanceMatrix.array.slice(0,rooms.count*16)
  }
  function burstPoint(i,out){
    const zones=b.ruins,zone=zones[Math.floor(zones.length*[0,.12,.33,.58][i])]
    if(!zone)return out.copy(b.last)
    return out.set(zone.x-zone.w.nx*.5,Math.max(.48,b.damageState.w*(.76-i*.23)),zone.z-zone.w.nz*.5)
  }
  function fall(f){
    if(!debris)split()
    lining.visible=f<.16
    rooms.visible=f<.94
    if(rooms.visible){
      const target=rooms.instanceMatrix.array,original=rooms.userData.origin
      for(const {start,end,level,delay} of floors){
        if(f<delay)continue
        const u=smoothstep(f,delay,.89),base=level*pitch
        const scale=1-.89*u
        for(let k=start*16;k<end*16;k+=16){
          target[k+1]=original[k+1]*scale;target[k+5]=original[k+5]*scale
          target[k+13]=(original[k+13]-base)*scale+base*(1-u)
        }
      }
      rooms.instanceMatrix.needsUpdate=true
    }
    for(let i=0;i<stories-1;i++){
      const delay=.10+.32*(1-(i+1)/stories),u=clamp((f-delay)/.5,0,1),k=u*u
      const tilt=Math.sin(Math.PI*u)*(.037+.051*noise(i+b.id))
      pose.scale.set(1,1,1);pose.rotation.set(tilt,0,-tilt*.6)
      pose.rotation.x*=b.last.z<b.center.z?-1:1;pose.rotation.z*=b.last.x<b.center.x?-1:1
      pose.position.set(-b.center.x,0,-b.center.z).applyQuaternion(pose.quaternion)
      pose.position.x+=b.center.x;pose.position.z+=b.center.z
      pose.position.y+=((i+1)*pitch-.29)*(1-k)+.18*i*k
      place(slabs,i)
    }
    slabs.instanceMatrix.needsUpdate=true
    let count=0
    for(const p of parts){
      if(f<p.delay)break
      const {x,z,w}=p.zone,u=Math.min(1,(f-p.delay)/p.duration),drop=u*u
      const kick=p.kick*u*(2-u),shift=p.offset*(1+.6*u)
      pose.scale.set(p.width*(1-.2*u),p.height*(1-.28*u),.7+p.a*.62)
      pose.rotation.set(p.side*u*(1.14+p.c*.7),w.yaw+p.spin*u+(p.side<0?Math.PI:0),p.roll*(.12+u)+(p.c<.42?Math.PI:0),'YXZ')
      pose.position.set(x-w.nx*kick+w.dx*shift,p.y*(1-drop)+(.35+p.c*.82)*drop,z-w.nz*kick+w.dz*shift)
      place(debris,count)
      const v=clamp((u-.14*p.c)*1.22,0,1),offset=p.offset*(v-1.15)
      pose.scale.set(p.width*(.66+p.c*.53),.14+p.a*.4,.21+p.c*.44)
      pose.rotation.set(-p.roll*v,w.yaw-p.spin*v,p.side*v*(.48+p.c),'YXZ')
      pose.position.set(x-w.nx*kick*.46+w.dx*offset,(p.y+.32*pitch)*(1-v*v)+.31*v*v,z-w.nz*kick*.46+w.dz*offset)
      place(beams,count++)
    }
    debris.count=beams.count=count
    if(count)debris.instanceMatrix.needsUpdate=beams.instanceMatrix.needsUpdate=true
  }
  function dispose(){
    if(closed)return
    closed=true;group.removeFromParent()
    for(const child of group.children)child.dispose()
    if(debris){
      debris.geometry.dispose();if(!maps.brick)debris.material.map.dispose();debris.material.dispose()
    }
    plates.dispose();cube.dispose();material.dispose()
  }
  return {frame,expose,burstPoint,fall,dispose,group,stories}
}
