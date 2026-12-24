import * as T from 'three'
import {footprints,insideBlock,tower} from '../../world/map/layout.js'
import {polygonShape} from '../../world/buildings/blocks.js'
import {paint} from '../../shared/utils/draw.js'

const {clamp,smoothstep}=T.MathUtils
const blocks=new Map(footprints.filter(b=>b.site>=0&&!b.link).map(b=>[b.site,b]))
const stone=[0xfff3df,0xdfd4c9,0xffebe2,0xc7b6a5,0xf1eee8]
// The landmark has a dedicated model, outside the ordinary footprint list.
const octagon={levels:8,holes:[],ring:Array.from({length:8},(_,i)=>{
  const a=(i+.5)*Math.PI/4
  return [tower[0]+6.1*Math.cos(a),tower[1]+6.1*Math.sin(a)]
})}

function wallPanel(){
  const shape=new T.Shape([ [.07,0],[.54,.025],[.8,0],[1,.11],[.91,.35],[.99,.41],[.96,.7],
    [1,.78],[.92,.99],[.6,.93],[.49,1],[.14,.96],[0,.84],[.075,.71],[.035,.65],[.08,.42],[0,.26]
  ].map(([x,y])=>new T.Vector2(x,y)))
  shape.holes.push(new T.Path([ [.26,.31],[.26,.74],[.46,.74],[.43,.63],[.53,.69],[.54,.74],[.72,.74],[.72,.31]
  ].map(([x,y])=>new T.Vector2(x,y))))
  const geometry=new T.ExtrudeGeometry(shape,{depth:.52,bevelEnabled:false}).translate(-.5,-.5,-.26)
  const map=paint(192,192,c=>{
    c.fillStyle='#704336';c.fillRect(0,0,192,192)
    for(let y=0;y<24;y++)for(let x=-1;x<9;x++){
      c.fillStyle=['#ab5542','#ae503c','#9d4938','#a34736'][Math.abs(x*7+y*13+x*y)%4]
      c.fillRect(x*23+(y%2)*11,y*8,22,7)
    }
    c.fillStyle='#d6c7b0';c.fillRect(0,158,192,12);c.fillRect(38,130,114,7)
    c.fillStyle='#422f2c';c.fillRect(44,43,100,88)
    c.fillStyle='#466169';c.fillRect(49,48,90,80)
    c.strokeStyle='#3c302b';c.lineWidth=2;c.beginPath();c.moveTo(61,5);c.lineTo(79,26);c.lineTo(76,33);c.lineTo(94,55);c.stroke()
  })
  return {geometry,material:new T.MeshLambertMaterial({map})}
}

export function strength(id){
  if(typeof id!=='number')return String(id).startsWith('bridge:')?4:8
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

// Lazily build solid floor plates from the original footprint, plus rooms
// and closed-riser concrete stairs behind the parts exposed by hits.
export function sections(scene,b,compact){
  const block=blocks.get(b.id)??(b.id===22?octagon:null)
  if(!block)return null
  const edges=edgesOf(block),stories=clamp(block.levels||4,2,10)
  const roof=Math.max(4,b.center.y+b.size.y/2)
  const pitch=clamp((roof-.65)/stories,2.5,6.5)
  const material=new T.MeshLambertMaterial({color:0xffffff,side:T.DoubleSide})
  const plates=new T.ExtrudeGeometry(polygonShape(block),{depth:.29,bevelEnabled:false}).rotateX(-Math.PI/2)
  const cube=new T.BoxGeometry(),pose=new T.Object3D(),color=new T.Color()
  const group=new T.Group();group.name='ExposedInterior';scene.add(group)
  function batch(geometry,count,name){
    const mesh=new T.InstancedMesh(geometry,material,count);mesh.name=name;mesh.count=0
    mesh.frustumCulled=false;group.add(mesh);return mesh
  }
  const slabs=batch(plates,stories-1,'Solid floor plates'),rooms=batch(cube,compact?650:980,'Landings and walls')
  const bays=[],parts=[],floors=[]
  let debris=null,closed=false
  function place(mesh,i,shade){
    pose.updateMatrix();mesh.setMatrixAt(i,pose.matrix)
    if(shade!=null)mesh.setColorAt(i,color.setHex(shade))
    mesh.count=Math.max(mesh.count,i+1)
  }
  for(let level=1;level<stories;level++){
    pose.position.set(0,level*pitch-.29,0);place(slabs,level-1,0x91897e)
  }
  function expose(point){
    const {wall:w,s}=nearest(edges,point),floor=clamp(Math.floor(point.y/pitch),0,stories-1)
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
      const range={start:rooms.count,level:j};floors.push(range)
      const y=pitch*j,mid=y+pitch*.5
      for(let i=-4;i<=4;i++)box(i*1.48,mid,4.5,1.5,pitch,.36,(j+i)%2?0x64564b:0x756656)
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
    const spacing=Math.max(2.75,perimeter*stories/(compact?140:280))
    // Separate, independently rotating bays replace the facade as each row gives way.
    for(const w of edges){
      if(w.length<1.2)continue
      const n=Math.max(1,Math.round(w.length/spacing)),width=w.length/n
      for(let i=0;i<n;i++)for(let level=0;level<stories;level++){
        const d=(i+.5)*width,x=w.x+w.dx*d,z=w.z+w.dz*d
        const phase=(level+.5)/stories
        const noise=Math.abs(Math.sin(x*14.63+z*36.9+level*37))
        const centerY=(level+.5)*pitch
        if(b.holes.some(h=>h.w>0&&Math.hypot(x-h.x,centerY-h.y,z-h.z)<h.w-.45))continue
        parts.push({x,z,w,width,y:centerY,noise,delay:.14+(1-phase)*.41+noise*.055})
      }
    }
    const panel=wallPanel()
    debris=batch(panel.geometry,parts.length,'Falling wall sections');debris.material=panel.material
    debris.instanceMatrix.setUsage(T.DynamicDrawUsage)
    rooms.instanceMatrix.setUsage(T.DynamicDrawUsage);rooms.userData.origin=rooms.instanceMatrix.array.slice(0,rooms.count*16)
  }
  function fall(f){
    if(!debris)split()
    rooms.visible=f<.94
    if(rooms.visible){
      const target=rooms.instanceMatrix.array,original=rooms.userData.origin
      for(const {start,end,level} of floors){
        const u=smoothstep(f,.10+.32*(1-(level+1)/stories),.89),base=level*pitch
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
      const tilt=Math.sin(Math.PI*u)*.065*(i%2?1:-1)
      pose.scale.set(1,1,1);pose.rotation.set(tilt,0,-tilt*.6)
      pose.position.set(-b.center.x,0,-b.center.z).applyQuaternion(pose.quaternion)
      pose.position.x+=b.center.x;pose.position.z+=b.center.z
      pose.position.y+=((i+1)*pitch-.29)*(1-k)+.18*i*k
      place(slabs,i)
    }
    slabs.instanceMatrix.needsUpdate=true
    let count=0
    for(const p of parts){
      if(f<p.delay)continue
      const u=clamp((f-p.delay)/(.27+.13*p.noise),0,1),tilt=(p.noise>.5?1:-1)*u*(1.18+p.noise*.66)
      const kick=(.8+p.noise*2.45)*Math.sin(u*1.87),drop=u*u
      pose.scale.set(p.width*(1-.33*u),pitch*(.97-.38*u),.92+p.noise*.33)
      pose.rotation.set(tilt,p.w.yaw+u*.28,(p.noise-.5)*u*1.6,'YXZ')
      pose.position.set(p.x-p.w.nx*kick,Math.max(.31,p.y*(1-drop)+.45*p.noise*drop),p.z-p.w.nz*kick)
      place(debris,count++,stone[Math.floor(p.noise*4.99)])
    }
    debris.count=count;debris.instanceMatrix.needsUpdate=true
    if(debris.instanceColor)debris.instanceColor.needsUpdate=true
  }
  function dispose(){
    if(closed)return
    closed=true;group.removeFromParent()
    for(const child of group.children)child.dispose()
    if(debris){debris.geometry.dispose();debris.material.map.dispose();debris.material.dispose()}
    plates.dispose();cube.dispose();material.dispose()
  }
  return {expose,fall,dispose,group,stories}
}
