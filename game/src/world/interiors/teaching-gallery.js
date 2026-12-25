import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {footprints,lanes,nearPath,mixPoint,insideBlock,segmentDistance} from '../map/layout.js'
import {archive} from '../buildings/building-references.js'
import {galleries,deckHeight} from './teaching-access.js'
import {buildingPalette} from '../buildings/building-palette.js'
import {profile,porticoPlaque} from '../buildings/campus-porticos.js'
import {brickSurface} from '../../shared/materials/photo-surfaces.js'

const granite=0xb6afa2,bronze=0x594237
const {trim:cream,roofColor:slate}=buildingPalette(2)
const slab=new T.MeshStandardMaterial({color:0xc6b8a4,roughness:.88})
const coping=new T.MeshStandardMaterial({color:slate,roughness:.68})

// Separate face vertices preserve sharp edges when the static mesh recomputes normals.
function relief(draw){
  const positions=[],indices=[]
  draw((a,b,c,d)=>{
    const i=positions.length/3
    positions.push(...a,...b,...c,...d)
    indices.push(i,i+1,i+2,i,i+2,i+3)
  })
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setIndex(indices);geometry.computeVertexNormals()
  return geometry
}

// One bay follows the CampusWindows UV tile. The panes remain on the shell so
// the shared glass and night lights show through the projecting frame.
export const teachingWindow=relief(quad=>{
  const rect=(x,b,t,z)=>[[-x,b,z],[x,b,z],[x,t,z],[-x,t,z]]
  const outer=rect(.399,.211,.89,0),lip=rect(.368,.236,.862,.139),inner=rect(.368,.236,.862,0)
  for(let i=0;i<4;i++){
    const j=(i+1)%4
    quad(outer[i],outer[j],lip[j],lip[i])
    quad(lip[i],lip[j],inner[j],inner[i])
  }
  // The two secondary divisions are already in the glass texture.
  quad([-.014,.236,0],[0,.236,.087],[0,.862,.087],[-.014,.862,0])
  quad([0,.236,.087],[.014,.236,0],[.014,.862,0],[0,.862,.087])
  quad([-.368,.665,0],[.368,.665,0],[.368,.678,.098],[-.368,.678,.098])
  quad([-.368,.678,.098],[.368,.678,.098],[.368,.691,0],[-.368,.691,0])
})

// Half-round stone moulding, open at the back against the brickwork.
export const archTrim=relief(quad=>{
  const point=(i,r,z)=>[Math.cos(i*Math.PI/16)*r,Math.sin(i*Math.PI/16)*r,z]
  for(let i=0;i<16;i++){
    const j=i+1
    quad(point(i,1,1),point(j,1,1),point(j,.88,1),point(i,.88,1))
    quad(point(i,1,0),point(j,1,0),point(j,1,1),point(i,1,1))
    quad(point(i,.88,1),point(j,.88,1),point(j,.88,0),point(i,.88,0))
  }
})

// The sill and coping close the ends of these uprights. Batch a full bay at once.
function railing(count,fill){
  return relief(quad=>{
    for(let i=0;i<count;i++){
      const x=(i+.5)/count-.5,r=fill/(2*count)
      const corners=[[x-r,.5],[x+r,.5],[x+r,-.5],[x-r,-.5]]
      corners.forEach(([a,b],j)=>{
        const [c,d]=corners[(j+1)%4]
        quad([a,0,b],[c,0,d],[c,1,d],[a,1,b])
      })
    }
  })
}
export const brickScreen=railing(10,.6)
const balusters=railing(14,.18)

// 720yun 8719297: pierced blue-grey panels below the paired lights. One
// instance per window, with open centres and a return into the dark reveal.
const grille=relief(quad=>{
  for(let i=-2;i<=2;i++){
    const ring=(r,z)=>[[i/5-r/5,0,z],[i/5,-r,z],[i/5+r/5,0,z],[i/5,r,z]]
    const outer=ring(.5,1),inner=ring(.34,1),back=ring(.34,0),root=ring(.5,0)
    for(let j=0;j<4;j++){
      const n=(j+1)%4
      quad(outer[j],outer[n],inner[n],inner[j])
      quad(inner[j],inner[n],back[n],back[j])
      quad(root[j],root[n],outer[n],outer[j])
    }
  }
})

function chunhuaPanels(k,b,site,step){
  const {ring,levels}=b,{point:[x,z],yaw}=site
  const i=ring.findIndex((p,j)=>segmentDistance(x,z,p,ring[(j+1)%ring.length])<.08)
  if(i<0)return
  const along=([a,d])=>(a-x)*Math.cos(yaw)+(d-z)*Math.sin(yaw)
  const a=along(ring[i]),d=along(ring[(i+1)%ring.length]),length=Math.abs(d-a)
  const count=Math.round(length/3.65),pitch=length/count,left=Math.min(a,d)
  for(let j=0;j<count;j++){
    const u=left+(j+.5)*pitch
    for(let f=1;f<levels-1;f++){
      if(f===1&&Math.abs(u)<5.7)continue
      const y=f*step+.07,w=pitch*.68
      k.box(0x352f36,u,y,.55,w+.1,.5,.095)
      k.instance(grille,0x6a7487,u,y,.6,w,.44,.093,null,false)
      k.box(cream,u,y+.31,.59,w+.23,.075,.29)
    }
    if(j%2)continue
    const pier=u-pitch/2,low=Math.abs(pier)<5.7?step+1.33:step
    const top=(levels-1)*step-.27
    for(const side of [-1,1])k.box(0xb75f47,pier+side*.32,(low+top)/2,.86,.145,top-low,.31)
    for(let f=1;f<levels-1;f++){
      const y=f*step+.08
      if(y<low)continue
      for(const dy of [-.42,.42])k.box(0xb75f47,pier,y+dy,.86,.6,.15,.31)
      if(f===1)k.box(cream,pier,y,.897,.33,.33,.1,[0,0,Math.PI/4])
    }
  }
}

// The plaque identifies Chunhua, without a wing number. Use the existing
// visitor entrance only. All dimensions below use that doorway's local frame.
export function chunhuaPortico(k,b,site,h,roof){
  if(b.site!==2)return
  const step=h/b.levels,cap=step+.52,postZ=2.49,wood=0x70382f,ashlar=0xc8c6bd
  const consoleBlock=profile([[0,0],[.1,0],[.14,.12],[.23,.16],[.26,.33],[.19,.46],[.27,.56],[0,.56]])
  k.local(...site.point,1,1,1,()=>{
    const {box,beam}=k
    const piers=[]
    function pier(x,z,w,h,d){
      const part=new T.BoxGeometry(w,h,d),uv=part.attributes.uv
      // Match the 3.84 m brick repeat on both the faces and the side returns.
      for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*(i<8?d:w)/3.84,uv.getY(i)*(i>=8&&i<16?d:h)/3.84)
      piers.push(part.translate(x,h/2,z))
    }
    chunhuaPanels(k,b,site,step)
    // Keep the approach level. The rear piers meet the back of the existing directory.
    box(0xddd7c7,0,.021,1.49,8.36,.06,2.96)
    for(let j=0;j<6;j++)box(cream,0,.034-j*.006,3.105+j*.27,2.87,.034,.27)
    box(0x23363a,0,1.54,.23,3.12,3,.46)
    box(0xa5a197,0,(step+3.05)/2,.24,6,step-3.05,.48)
    for(const x of [-1.56,-1.03,0,1.03,1.56])box(wood,x,1.55,.495,.072,3,.09)
    for(const y of [.1,1.99,2.52,3.01])box(wood,0,y,.51,3.16,.074,.1)
    for(const s of [-1,1]){
      pier(s*3.6,.434,1.25,step,.868)
      const x=s*4.49,z=5.26
      k.cyl(0x654f39,x,.58,z,.061,1.23)
      for(let j=0;j<34;j++){
        const a=j*2.4,b=j/34,r=.68*Math.sin(b*Math.PI)
        k.blob([0x36502b,0x48632c,0x688134,0x805c31][j%4],x+Math.cos(a)*r,.58+1.29*b,z+Math.sin(a)*r,.33,.37,.34,[a,.1,.12])
      }
      k.wall(x,z,1.18,1.18,1.64)
      pier(s*1.87,.32,.55,3.05,.64)
      box(0x374c50,s*2.56,1.54,.15,.83,3,.3)
      for(const x of [2.18,2.56,2.94])box(wood,s*x,1.54,.34,.07,3,.08)
      for(const y of [.1,2.52,3.01])box(wood,s*2.56,y,.36,.83,.074,.08)
      box(0xceb694,s*.13,1.1,.6,.045,.66,.055)
      box(0xceb694,s*.53,1.41,.535,1.03,.046,.15)
      for(const x of [s*1.82,s*3.78]){
        pier(x,postZ,.69,cap-.33,.7)
        for(const [dy,w] of [[-.27,.8],[-.15,.96],[-.03,1.12]])box(cream,x,cap+dy,postZ,w,.12,w)
        k.instance(consoleBlock,cream,x+.124,step-.66,postZ+.34,1,1,.248,[0,-Math.PI/2,0])
        box(wood,x,cap+.13,1.16,.26,.2,2.32)
      }
      box(wood,s*2.8,.51,postZ,1.42,.95,.43)
      box(ashlar,s*2.8,.51,postZ+.19,1.21,.71,.14)
      const u=s*1.75
      pier(u,4.48,.62,.835,.64)
      for(const y of [.11,.68,.9])box(cream,u,y,4.48,.77,.13,.77)
      beam(cream,[u,1.18,postZ+.29],[u,.91,4.51],.24,true)
      beam(granite,[u,1.03,postZ+.29],[u,.76,4.51],.29,true)
    }
    k.mesh(mergeGeometries(piers),brickSurface(ashlar),0,0,0).name='Chunhua_Portico_Piers'
    box(cream,0,step-.43,1.82,8.13,.7,.64)
    box(0xaba494,0,step-.82,1.82,8.23,.08,.76)
    porticoPlaque(k,'春华堂',step-.36,2.32,2.34,.79,0x623139)
    box(wood,0,cap+.13,postZ,8.67,.2,.36)
    box(cream,0,cap+.33,2.055,10.86,.21,4.11)
    // Fan out below the soffit on all three exposed edges, leaving the corners clear.
    for(let i=-16;i<=16;i++){
      const x=i*.32
      beam(wood,[x*.81,cap+.16,2.66],[x,cap+.18,4.18],.114,true)
    }
    for(const s of [-1,1])for(let i=0;i<10;i++){
      beam(wood,[s*4.12,cap+.16,.34+i*.229],[s*5.49,cap+.18,.34+i*.374],.114,true)
    }
    const eave=cap+.61,width=11.38,depth=4.36,rise=.82
    roof(0,eave,depth/2,width,depth,rise,false,true)
    // Follow the host roof's lifted edge without its second set of rafters.
    const tileY=u=>eave+.03+rise*.45*Math.abs(u)**5
    for(let i=-20;i<=20;i++){
      const u=2*i/41
      k.cyl(slate,u*width/2,tileY(u),depth+.07,.092,.19,[Math.PI/2,0,0])
    }
    for(const s of [-1,1])for(let i=-7;i<=7;i++){
      const u=2*i/15
      k.cyl(slate,s*(width/2+.07),tileY(u),(1+u)*depth/2,.092,.19,[0,0,Math.PI/2])
    }
  },site.yaw,'Chunhua_'+b.site)
}

// The endpoints are shared with the registered wings. Leave those faces open and preserve
// the bends instead of bridging the blocks with their bounding rectangles.
export function teachingGallery(k,b,shape,sites){
  const spring=b.box.x>0,zone=spring?'Chunhua_Galleries':'Qiushi_Galleries'
  const {wall:brick}=buildingPalette(spring?2:3)
  const body=(y,depth,mat,label)=>{
    const g=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false}).rotateX(-Math.PI/2)
    const mesh=k.mesh(g,mat,0,y,0);mesh.name=label+'_'+b.id;mesh.userData.zone=zone
    return mesh
  }
  const gallery=galleries.find(g=>g.id===b.id)
  const deck=body(deckHeight-.32,.32,slab,'Raised walkway')
  Object.assign(deck.userData,{zone,osmId:b.id,levels:b.levels,source:archive[spring?'spring':'autumn'][1],scope:'Mapped perimeter, estimated columns and railing'})
  k.obstacle(deck.geometry.clone().translate(0,deckHeight-.32,0))
  const roof=body(7.41,.25,slab,'Soffit');body(7.66,.23,coping,'Coping');body(-.068,.065,slab,'Passage paving')
  k.obstacle(roof.geometry.clone().translate(0,7.41,0))
  for(const door of gallery.exits)k.local(...door.point,1,1,1,()=>{
    const y=deckHeight
    k.box(bronze,0,y+1.36,.37,2.82,2.72,.32)
    k.wall(0,.37,2.82,.41,2.72,y)
    for(const s of [-1,1]){
      k.box(0x2d505d,s*.64,y+1.29,.55,1.22,2.49,.07)
      k.box(0xd6b589,s*.12,y+1.13,.63,.05,.6,.08)
      k.box(cream,s*1.42,y+1.43,.36,.13,2.86,.52)
    }
    k.sign(sites[door.site].name,0,y+2.94,.57,2.9,.47)
  },door.yaw,zone)
  const pillars=[]
  const shared=(a,c)=>footprints.some(block=>!block.link&&block.ring.some((p,i)=>{
    const q=block.ring[(i+1)%block.ring.length]
    return (p===a&&q===c)||(p===c&&q===a)||[a,c].every(v=>[p,q].some(w=>Math.hypot(v[0]-w[0],v[1]-w[1])<.12))
  }))
  k.local(0,0,1,1,1,()=>{
    b.ring.forEach((a,i)=>{
      const c=b.ring[(i+1)%b.ring.length],length=Math.hypot(c[0]-a[0],c[1]-a[1])
      if(gallery.exits.some(door=>door.edge===i)||shared(a,c)||length<.5)return
      const angle=Math.atan2(a[1]-c[1],c[0]-a[0]),rot=[0,angle,0],n=Math.max(1,Math.round(length/4.52))
      const [x,z]=mixPoint(a,c,.5)
      k.wall(x,z,length+.06,.36,1.15,deckHeight,angle)
      k.wall(x,z,length+.06,.79,.83,7,angle)
      for(const [y,dy,d,color] of [[3.7,.24,.65,brick],[3.84,.09,.79,cream],[4.15,.18,.39,cream],
        [5.02,.17,.26,spring?brick:bronze],[5.145,.08,.34,spring?cream:bronze],
        [7.16,.33,.58,brick],[7.36,.09,.76,bronze],[7.5,.19,.95,cream],[7.72,.29,1.17,slate]]){
        k.box(color,x,y,z,length+.09,dy,d,rot)
      }
      for(let j=0;j<n;j++){
        const [px,pz]=mixPoint(a,c,j/n)
        const free=!lanes.some(l=>nearPath(l,px,pz,.56))&&!footprints.some(f=>!f.link&&insideBlock(f,px,pz))
        if(!pillars.some(([u,v])=>Math.hypot(u-px,v-pz)<.51)){
          pillars.push([px,pz])
          if(free){
            k.box(brick,px,1.91,pz,.48,3.83,.48,rot);k.wall(px,pz,.53,.53,3.83,0,angle)
            k.box(granite,px,.39,pz,.68,.78,.68,rot)
            k.box(cream,px,3.39,pz,.79,.25,.79,rot)
          }
          k.box(brick,px,5.78,pz,.38,3.42,.42,rot)
          k.wall(px,pz,.38,.42,3.42,4.07,angle)
          k.box(cream,px,6.87,pz,.68,.19,.65,rot)
          k.box(bronze,px,7.02,pz,.92,.16,.84,rot)
        }
        const width=length/n
        const [u,v]=mixPoint(a,c,(j+.5)/n)
        k.instance(spring?brickScreen:balusters,spring?brick:bronze,u,4.23,v,width,.72,spring?.2:.065,rot,false)
        if(width>2.5){
          k.box(0xeee3c9,u,3.52,v,1.02,.065,.21,rot,false)
        }
      }
    })
  },0,zone)
}
