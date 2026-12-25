import * as T from 'three'
import {water,waterLevel,lakeSteps,hong,mudanTurn,mixPoint,contains,segmentDistance,treesClear,lanes,nearPath,wet} from '../map/layout.js'
import {paint} from '../../shared/utils/draw.js'
import {PlantBatch,spray} from '../vegetation/foliage-trees.js'
import {leafMaterial,plantRandom} from '../vegetation/foliage-textures.js'
import {waterStairs,mooredCraft} from './lake-landing.js'
import {brickPlaza,fromAerial} from '../map/aerial-registration.js'

export function buildBanks(k){
  const paved=bridgeWalk(k)
  const stone=paint(768,384,(c,w,h)=>{
    c.fillStyle='#665f56';c.fillRect(0,0,w,h)
    for(let j=0;j<6;j++)for(let i=-1;i<=4;i++){
      const x=(i+(j%2)*.5)*192,y=j*64,t=127+((i+4)*13+j*17)%32
      c.fillStyle=`rgb(${t+9},${t+6},${t})`;c.fillRect(x+1,y+1,190,62)
      c.fillStyle='#fff4';c.fillRect(x+1,y+1,190,2)
    }
    const tide=c.createLinearGradient(0,0,0,h)
    tide.addColorStop(0,'#25402700');tide.addColorStop(.65,'#25402722');tide.addColorStop(.91,'#203c33bb');tide.addColorStop(1,'#11261ee0')
    c.fillStyle=tide;c.fillRect(0,0,w,h)
  })
  stone.wrapS=T.RepeatWrapping
  const vertices=[],uv=[],ix=[]
  for(const w of water){
    let d=0
    w.ring.forEach(([x,z],j)=>{
      const [a,b]=w.ring[(j+1)%w.ring.length],n=vertices.length/3,next=d+Math.hypot(a-x,b-z)/4
      vertices.push(x,-.064,z,a,-.064,b,a,waterLevel-.26,b,x,waterLevel-.26,z)
      uv.push(d,1,next,1,next,0,d,0);ix.push(n,n+1,n+2,n,n+2,n+3);d=next
    })
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals()
  k.mesh(g,new T.MeshStandardMaterial({map:stone,roughness:.96,side:T.DoubleSide}),0,0,0,false).name='Lake_StoneBanks'
  for(const s of lakeSteps)waterStairs(k,s)
  mooredCraft(k)
  return paved
}

// The red paved apron broadens on the teaching bank and branches off to the
// pavilion. Its far edge sits below the first stone cross-course on the bridge.
function bridgeWalk(k){
  const brick=paint(768,768,c=>{
    c.fillStyle='#c2a89a';c.fillRect(0,0,768,768)
    const colors=['#ad7869','#b48073','#ae786b','#bb8977','#ac7363','#b88472']
    for(let j=0;j<24;j++)for(let i=-1;i<12;i++){
      const x=i*64+(j%2)*32,y=j*32
      c.fillStyle=colors[(i*37+j*41+i*j*3+120)%colors.length];c.fillRect(x+1,y+1,62,30)
      c.fillStyle='#4d1b1130';c.fillRect(x+1,y+30,62,1)
    }
  })
  brick.wrapS=brick.wrapT=T.RepeatWrapping
  const mat=new T.MeshStandardMaterial({map:brick,roughness:.92})
  // Follow the two grass returns into the small court. The neck covers the
  // surveyed 3.4 m footway, including its bend behind the seats.
  const curve=points=>new T.SplineCurve(points.map(p=>new T.Vector2(...fromAerial(...p))))
    .getPoints((points.length-1)*4).map(p=>p.toArray())
  const court=curve([[1310,675],[1321,665],[1327,649],[1329,638],[1345,640],[1359,646],
    [1373,653],[1389,652],[1401,641],[1400,625],[1391,610],[1374,602],[1359,606],
    [1346,622],[1328,619],[1323,613],[1342,570],[1350,552]])
  const verge=curve([[1315,539],[1284,585],[1254,626],[1238,645],[1212,659],[1211,671],
    [1227,678],[1225,687],[1211,694]])
  const outline=[brickPlaza[1],...court,...verge]
  const mesh=new T.ShapeGeometry(new T.Shape(outline.map(([x,z])=>new T.Vector2(x,-z)))).rotateX(-Math.PI/2)
  const {position,uv}=mesh.attributes
  for(let j=0;j<position.count;j++){
    const x=position.getX(j),z=position.getZ(j)
    uv.setXY(j,(x*.91+z*.414)/4.7,(z*.91-x*.414)/4.7)
  }
  k.mesh(mesh,mat,0,-.012,0,false).name='Mudan_BrickWalk'
  const far=hong.points[1],landing=new T.Box2(),courtBounds=new T.Box2().setFromPoints(outline.map(([x,z])=>new T.Vector2(x,z)))
  const s=Math.sin(.48),c=Math.cos(.48)
  landing.min.set(-4.2,-7.2);landing.max.set(4.2,7.2)
  const local=new T.Vector2()
  function paved(x,z,radius){
    const dx=x-far[0]-3.3,dz=z-far[1]+6.2
    if(landing.distanceToPoint(local.set(c*dx+s*dz,c*dz-s*dx))<=radius)return true
    if(courtBounds.distanceToPoint(local.set(x,z))>radius+.1)return false
    return contains(outline,x,z)||outline.some((p,i)=>segmentDistance(x,z,p,outline[(i+1)%outline.length])<=radius+.1)
  }
  function edging(points,width,color,top){
    for(let i=1;i<points.length;i++){
      const [x,z]=points[i-1],[u,v]=points[i]
      k.box(color,(x+u)/2,top-.05,(z+v)/2,Math.hypot(u-x,v-z)+.018,.1,width,[0,Math.atan2(z-v,u-x),0],false)
    }
  }
  edging(court,.17,0xb7a594,.035)
  edging(verge,.15,0xb7a594,.035)
  edging(curve([[1250,631],[1269,635],[1293,648],[1316,670]]),.096,0xc9ad98,-.004)
  edging(curve([[1349,620],[1347,630],[1345,640]]),.14,0x975f50,-.003)
  const a=mudanTurn,b=hong.points[0]
  for(const [j,left,right] of [[.17,8.96,6.42],[.48,7.38,4.86],[.77,6.11,4.85]]){
    const [x,z]=mixPoint(a,b,j),d=(right-left)/2
    k.box(0xc9ae98,x+d*Math.cos(.46),-.008,z+d*Math.sin(.46),left+right,.01,.087,[0,-.46,0],false)
  }
  // A short slab on the bridge side and a longer one along the outer bend.
  for(const [u,v,len] of [[1320,615,2.16],[1321,652,3.51]]){
    k.scenery?.('bench')
    const [x,z]=fromAerial(u,v),yaw=1.17,rot=[0,yaw,0]
    for(const d of [-1,1]){
      const t=d*(len/2-.43),px=x+t*Math.cos(yaw),pz=z-t*Math.sin(yaw)
      k.box(0x9a9185,px,.036,pz,.43,.1,.61,rot)
      k.box(0xbab1a4,px,.218,pz,.32,.29,.53,rot)
    }
    k.box(0x918a7e,x,.345,z,len-.16,.045,.56,rot)
    k.box(0xd8d2c5,x,.416,z,len,.11,.69,rot)
    k.box(0xe5dfd1,x,.478,z,len-.035,.016,.655,rot,false)
    k.bench(x,.486,z,len,-yaw)
    k.wall(x,z,len,.69,.49,0,yaw)
    k.scenery?.(null)
  }
  bankPlanting(k,paved)
  k.mesh(new T.PlaneGeometry(8.4,14.4).rotateX(-Math.PI/2).rotateY(-.48),mat,far[0]+3.3,-.009,far[1]-6.2,false).name='Hongqiao_TowerLanding'
  for(let i=0;i<8;i++){
    const x=far[0]+6.28+2*i,z=far[1]-3.5-i*4.45
    if(paved(x,z,.35)||!treesClear(x,z))continue
    k.cyl(0x69543b,x,.858,z,.095,1.77)
    for(let j=0;j<17;j++)k.blob(j%3?0x6d9630:0x97ad39,x+.67*Math.cos(j*2.4),2.19+.6*Math.sin(j*.85),z+.67*Math.sin(j*2.4),.594,.67,.629,[.2,j,.15])
  }
  return paved
}

function bankPlanting(k,paved){
  const leaves=new PlantBatch(),tip=new T.Vector3()
  const greens=[0x234f39,0x31613b,0x397341,0x578b45,0x82a74c]
  const rose=[0xd94372,0xf06792,0xff9caf],ivory=[0xffd9d5,0xffede2,0xfff9ed]
  const paths=lanes.filter(l=>hong.points.some(p=>nearPath(l,...p,50)))
  function tuft(x,z,r,bloom){
    // Include the tilted outer leaf corners, not just the nominal bed radius.
    const pad=r*1.16
    if(paved(x,z,pad)||paths.some(l=>nearPath(l,x,z,pad))||wet(x,z))return
    if(water.some(({ring})=>ring.some((p,i)=>segmentDistance(x,z,p,ring[(i+1)%ring.length])<pad)))return
    const random=plantRandom(x,z),phase=random()*Math.PI*2,h=r*(.59+.29*random())
    // Crossed dark foliage under a broken layer of sunlit shoots.
    tip.set(x,h*.38,z)
    for(let i=0;i<6;i++)spray(leaves,tip,phase+i*2.4,r*.57,h*.52,.18+i*.12,1,greens[i%3],.9,r*.14)
    for(let i=0;i<19;i++){
      const a=phase+i*2.4+random()*.34,f=Math.sqrt(i/19),d=r*f*(.39+.16*random())
      const y=h*(.85-.56*f*f+.16*random()),size=r*(.23+.1*random())
      tip.set(x+d*Math.cos(a),y,z+d*Math.sin(a))
      spray(leaves,tip,a,size,size*.87,.83-.58*f,i%2,greens[2+i%3],1.07-.26*f)
      if(!bloom||i>13||random()>.61)continue
      tip.x+=size*.22*Math.cos(a);tip.z+=size*.22*Math.sin(a);tip.y+=size*.54
      const span=size*(.6+.35*random())
      spray(leaves,tip,a,span,span*.82,.7-.35*f,3,bloom[i%3],1.22)
      spray(leaves,tip,a+1.67,span*.83,span*.72,.38,3,bloom[(i+1)%3],1.12)
    }
  }
  // Aerial anchors leave the two seat openings and long views across the lawns clear.
  for(const [u,v,r,bloom] of [[1218,649,.82,rose],[1222,647,.73,rose],[1234,640,.92,ivory],[1238,635,.79,ivory],[1244,631,.6],
    [1251,619,.85],[1267,595,.98,rose],[1275,586,.79,rose],[1282,578,.83],[1287,571,.65],
    [1306,546,.91],[1356,560,.76,ivory],[1342,583,.85],[1332,605,.62],[1330,613,.78],
    [1337,611,1.04,rose],[1343,616,.72,rose],[1350,611,.83],[1355,604,.92],
    [1367,598,.71],[1387,601,.84,ivory],[1399,611,1.05],[1405,625,.69],[1404,644,.8],
    [1393,655,.92],[1372,657,.73,rose],[1356,650,.76],[1348,649,.92,ivory],
    [1342,645,.68],[1331,648,.89],[1327,662,.74]]){
    const [x,z]=fromAerial(u,v),random=plantRandom(x,z)
    tuft(x,z,r,bloom)
    for(let i=0;i<5;i++){
      const a=u+i*2.4,d=r*(.42+.54*random())
      tuft(x+d*Math.cos(a),z+d*Math.sin(a),r*(.38+.36*random()),i<2?bloom:null)
    }
  }
  const [x,z]=hong.points[1]
  for(const [dx,dz,r,bloom] of [[8,-4,.85,rose],[8.9,-4.4,.61],[9.1,-5.2,.54,rose],
    [-4,-8,.77],[-3.4,-9.1,.93,ivory],[-2.6,-9.3,.51],[-2.7,-10,.66,ivory]])tuft(x+dx,z+dz,r,bloom)
  leaves.draw(k,leafMaterial(),'Mudan_LeafTips')
}
