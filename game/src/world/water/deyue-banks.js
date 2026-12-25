import * as T from 'three'
import {deyue,hong,tower,water,wet,lanes,nearPath,treesClear,segmentDistance,mixPoint} from '../map/layout.js'
import {plantRandom,leafMaterial} from '../vegetation/foliage-textures.js'
import {PlantBatch,spray} from '../vegetation/foliage-trees.js'

// Scene 06, front face. Distances run along the surveyed lake edge, then inland.
function shore(a,b){
  const length=Math.hypot(b[0]-a[0],b[1]-a[1])
  const c=(b[0]-a[0])/length,s=(b[1]-a[1])/length
  return {length,yaw:Math.atan2(-s,c),at:(u,v)=>[a[0]+c*u-s*v,a[1]+s*u+c*v]}
}

function seat(k,bank,u,v){
  k.scenery?.('bench')
  const rot=[0,bank.yaw,0]
  const [x,z]=bank.at(u,v)
  for(const side of [-1,1]){
    const [a,b]=bank.at(u+side*.48,v)
    k.box(0x999b91,a,-.02,b,.25,.11,.43,rot)
    k.box(0xbbbcb2,a,.17,b,.17,.34,.35,rot)
    k.box(0x939689,a,.332,b,.25,.055,.39,rot)
  }
  k.box(0xc3c6bc,x,.397,z,1.53,.089,.48,rot)
  k.box(0xe1e2d8,x,.449,z,1.5,.024,.46,rot)
  k.bench(x,.461,z,1.5,-bank.yaw)
  k.wall(x,z,1.53,.48,.461,0,bank.yaw)
  k.scenery?.(null)
}

// Shared cross-sections keep the paving continuous through the bend and the
// splayed entrances. The inset paver faces and joints cost one draw call.
function walk(k,sections){
  const positions=[],colors=[],indices=[],color=new T.Color(),random=plantRandom(...sections[0][0])
  const tones=[0xa69e8d,0xa79f90,0xb4ab96,0x9d998c,0xaea38d]
  function quad(a,b,c,d,y,tone){
    const n=positions.length/3
    color.set(tone)
    for(const [x,z] of [a,b,c,d]){
      positions.push(x,y,z);colors.push(color.r,color.g,color.b)
    }
    indices.push(n,n+1,n+2,n,n+2,n+3)
  }
  for(let i=1;i<sections.length;i++){
    const [a,b]=sections[i-1],[c,d]=sections[i]
    const rows=Math.max(1,Math.round(Math.hypot(a[0]+b[0]-c[0]-d[0],a[1]+b[1]-c[1]-d[1])/.92))
    const at=(t,v)=>mixPoint(mixPoint(a,c,t/rows),mixPoint(b,d,t/rows),v)
    quad(a,b,d,c,-.045,0x807969)
    for(let j=0;j<5;j++)for(let r=j%2?-.5:0;r<rows;r++){
      const t=Math.max(0,r)+.014,u=Math.min(rows,r+1)-.014,v=j/5+.004,w=(j+1)/5-.004
      quad(at(t,v),at(t,w),at(u,w),at(u,v),-.033,tones[Math.floor(random()*tones.length)])
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(indices);g.computeVertexNormals()
  k.mesh(g,new T.MeshLambertMaterial({vertexColors:true}),0,0,0,false).name='Deyue_BankWalk'
}

// Turn the lanceolate tile upside down on bent, tapering shoots. Their tips
// hang below the crown at different heights, leaving gaps between the limbs.
function frond(leaves,p,a,width,drop,tone){
  const c=Math.cos(a),s=Math.sin(a)
  for(const t of [0,.29,.64,1]){
    const n=leaves.positions.length/3,r=width*(1.45*Math.sin(t*2.15)+t*.32)
    for(const side of [-1,1]){
      const w=width*(side*(1-.73*t*t)+t*Math.sin(a*5+t*3.4)*.6)
      leaves.vertex(p.x+c*r-s*w,p.y-drop*t,p.z+s*r+c*w,c,.6-t*.5,s,
        .75+side*.248,.502+t*.496,tone,1.13-.25*t)
    }
    if(t)leaves.indices.push(n-2,n-1,n,n,n-1,n+1)
  }
}

function willow(k,leaves,x,z,h){
  const id=k.scenery?.('willow'),start=leaves.indices.length
  const random=plantRandom(x,z),phase=random()*Math.PI*2
  const knee=[x+.09,h*.18,z-.08],fork=[x-.14,h*.4,z+.07]
  k.beam(0x70634f,[x,-.12,z],knee,h*.026)
  k.beam(0x78694f,knee,fork,h*.021)
  k.wall(x,z,.4,.4,h*.4)
  for(let j=0;j<7;j++){
    const a=phase+j*2.39996,span=h*(j?.17+random()*.056:.055)
    const y=h*(j?.65+random()*.19:.9)
    const elbow=[x+span*.41*Math.cos(a+.32),y*.83,z+span*.41*Math.sin(a+.32)]
    const tip=new T.Vector3(x+span*Math.cos(a),y,z+span*Math.sin(a))
    k.beam(0x75654d,fork,elbow,h*.012)
    k.beam(0x847552,elbow,tip.toArray(),h*.012,true)
    spray(leaves,tip,a,h*.15,h*.14,.54,1,0x779f46,1,h*.057)
    spray(leaves,tip,a+1.4,h*.13,h*.14,.26,1,0x99b856,1)
    spray(leaves,tip.clone().lerp(new T.Vector3(...elbow),.52),a-.83,h*.17,h*.17,.35,1,0x65873d,1)
    for(let i=0;i<9;i++){
      const dir=a+(i-4)*.52,reach=h*random()*.082
      const p=new T.Vector3(tip.x+reach*Math.cos(dir),y+h*(random()-.46)*.12,tip.z+reach*Math.sin(dir))
      const tone=[0x567937,0x8fae47,0x799940,0xabc85d][i%4]
      frond(leaves,p,dir,h*(.021+random()*.031),p.y-h*(.05+random()*.42),tone)
    }
  }
  leaves.markProp(id,start);k.scenery?.(null)
}

function shrub(k,leaves,x,z,r,bright){
  const random=plantRandom(x,z),a=random()*Math.PI,h=r*(.75+random()*.28)
  k.blob(bright?0x749433:0x426b36,x,h*.48,z,r,h*.74,r*.9,[0,a,0],false)
  for(let j=0;j<5;j++){
    const dir=a+j*Math.PI/2,d=j===4?0:r*.57
    const p=new T.Vector3(x+d*Math.cos(dir),h*(j===4?1.09:.73),z+d*Math.sin(dir))
    spray(leaves,p,dir,r*.78,h*.72,j===4?.9:.31,0,bright?0xadcb43:0x729943,.87+random()*.35)
  }
}

export function deyueBanks(k){
  const ring=water.find(w=>w.id===22069852).ring
  // Start at the two abutments. Registration of other bridges can insert
  // extra vertices anywhere upstream in the same lake polygon.
  const [right,left]=deyue.points.map(([x,z])=>{
    const distance=([u,v])=>(u-x)**2+(v-z)**2
    return ring.reduce((best,p,i)=>distance(p)<distance(ring[best])?i:best,0)
  })
  const edge=i=>shore(ring[i],ring[i+1])
  const [entry,bend,point,grove]=[right,right+1,right+2,right+3].map(edge)
  const [corner,opposite,straight,far]=[left-1,left-2,left-3,left-4].map(edge)
  const middle=mixPoint(...deyue.points,.5),nearby=lanes.filter(l=>nearPath(l,...middle,75))
  const dry=([x,z],pad=0)=>!wet(x,z)&&!nearby.some(l=>nearPath(l,x,z,pad))
  const leaves=new PlantBatch(),random=plantRandom(...middle)

  // Ruyi / dining side, between Zhujiang Avenue and the water. Keep the
  // waterside strip open in front of both seats and skirt the roadside tree.
  const sections=[
    [entry.at(4.15,.56),entry.at(4.15,2.63)],
    [entry.at(6.15,.56),entry.at(6.15,1.99)],
    [entry.at(13.5,.56),entry.at(13.5,1.99)],
    [entry.at(entry.length,.52),entry.at(entry.length,1.99)],
    [bend.at(2.9,.47),bend.at(2.9,1.57)],
    [bend.at(5.7,.65),bend.at(5.25,2.11)],
    [bend.at(7.5,1.94),bend.at(6.35,2.92)],
    [bend.at(9.8,7.55),bend.at(8.3,7.15)]
  ]
  if(sections.every(pair=>pair.every(p=>dry(p,.1))))walk(k,sections)
  for(const u of [11.8,15.15])if(dry(entry.at(u,2.23),.82))seat(k,entry,u,2.23)

  // Rough stones sit on the dry lip of the existing vertical lake wall.
  const stone=[0x7f7969,0x97917d,0x68685b,0x898375,0x756754]
  for(const [bank,from,to,width] of [[entry,4.5,15,.22],[bend,.45,6,.18],[bend,6.2,17,.36],
    [point,.48,8.9,.4],[grove,.6,12,.37],[opposite,2,24,.31],[corner,.6,9,.28]]){
    for(let d=from;d<to;){
      const half=.31+random()*.24,r=width*(.74+random()*.26)
      const setback=bank===opposite||bank===corner ? .3 : .045
      const [x,z]=bank.at(d,width+setback)
      if(dry([x,z],half))k.blob(stone[Math.floor(random()*stone.length)],x,.026,z,
        half,.112+random()*width*.68,r,[0,bank.yaw,(random()-.5)*.39],false)
      d+=half*1.71
    }
  }

  for(const [bank,start,end,v,r,bright] of [
    [entry,5.87,8.4,2.55,.34,true],[entry,8.5,10.63,2.56,.42,false],
    [entry,10.2,15.3,3.14,.42,true],[entry,13.15,13.9,2.48,.36,false],
    [bend,.52,5.2,3.63,.56,false],[bend,5.5,7.5,5.32,.54,true],
    [bend,8.6,11.8,1.31,.48,false],[bend,11.2,16.1,5.62,.69,true],
    [point,1.5,6.3,1.39,.62,false],[grove,1.7,5.1,1.48,.51,true],
    [opposite,4,10,1.65,.63,false],[opposite,16,21,1.51,.59,true]
  ])for(let u=start;u<end;u+=r*1.25){
    const p=bank.at(u,v+(random()-.5)*.19)
    if(dry(p,r*1.36))shrub(k,leaves,...p,r,bright)
  }

  // Reserve the whole view from the bridge centreline, including the ends
  // of Hongqiao. Leave enough room for the outermost hanging shoots.
  const views=[...deyue.points,middle],targets=[tower,...hong.points]
  for(const [bank,u,v,h] of [[bend,12,3.65,6.9],[point,2.6,3.8,8.2],[grove,5.6,3.6,7.6],
    [opposite,6.1,12.92,6.3],[straight,12.6,9.6,7.9],[far,21.35,4.3,7.1]]){
    const p=bank.at(u,v),radius=h*.41
    if(!dry(p,radius)||!treesClear(...p)||views.some(a=>targets.some(b=>segmentDistance(...p,a,b)<radius)))continue
    willow(k,leaves,...p,h)
  }
  leaves.draw(k,leafMaterial(),'Deyue_WillowsAndHedges')
}
