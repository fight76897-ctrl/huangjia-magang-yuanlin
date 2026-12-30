import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {paint} from '../../shared/utils/draw.js'
import {gateway,screenWall,screenBeds,gatePosts} from '../map/layout.js'
import {patina} from '../../shared/materials/photo-surfaces.js'
import pier from './north-gate-detail.json' with {type:'json'}
import {gateSquare} from './gate-square.js'
import {gateCheckpoint} from './gate-checkpoint.js'

const pi=Math.PI
const brick=0x99342a,red=0xa63a2a,wood=0x652d23,soffit=0x462620,stone=0xdcd9d1,white=0xeeeade,base=0xa29e96,cap=0x363b47

// Mirror one Blender-authored pier into a single opaque draw, preserving face winding.
function carvedPiers(k){
  const xyz=[],rgb=[],color=new T.Color(),g=new T.BufferGeometry()
  for(const [hex,vertices,triangles] of pier.layers){
    color.setHex(hex)
    for(const side of [-1,1])for(const face of [-1,1]){
      for(let i=0;i<triangles.length;i++){
        const j=3*triangles[face===side?i:i+2-i%3*2]
        xyz.push(side*vertices[j]*pier.unit,vertices[j+1]*pier.unit,face*vertices[j+2]*pier.unit)
        rgb.push(color.r,color.g,color.b)
      }
    }
  }
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));g.computeVertexNormals()
  k.mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.77}),0,0,0).name='NorthGate_CarvedPiers'
}

function entryFittings(k){
  const {box,cyl,mesh}=k
  for(const side of [-1,1]){
    // Folding red doors park against the reveals, not across either playable passage.
    for(const a of [-1,1]){
      const u=20.06*side+a*1.942
      box(0x8c2723,u,1.655,1.167,.096,3.29,2.88)
      for(const z of [.04,.74,1.45,2.16])box(0xa8352a,u-a*.054,1.625,z,.056,3.13,.655)
      for(const y of [.32,1.43,2.96])box(0x72231f,u-a*.093,y,1.17,.05,.11,2.78)
      cyl(0xce9951,u-a*.145,1.4,.05,.098,.105,[0,0,Math.PI/2])
    }
    const u=side*7.81
    for(const sign of [-1,1]){
      box(0xe9e5dc,u,1.18,sign*3.87,.9,.19,.45)
      box(0xb7b6b0,u,.59,sign*3.81,.836,1.06,.425)
      for(let i=0;i<4;i++)box(0x807e77,u,.226+i*.227,sign*4.03,.84,.017,.018)
      box(0x333b3e,side*9.46,4.36,sign*4.18,.181,.436,.173)
      box(0xc59b58,side*9.46,4.28,sign*4.28,.095,.226,.06)
    }
    // Access readers beside the two pedestrian passages.
    box(0x353b42,u,1.04,4.53,.41,2.08,.37)
    box(0x9aa4a1,u,1.47,4.73,.32,.47,.056)
    box(0xb5f1cf,u,1.59,4.77,.22,.075,.037)
    box(0x1f282d,u,2.09,4.53,.452,.083,.405)
    k.wall(u,4.53,.43,.41,2.08)
  }
  const map=paint(384,256,(c,w,h)=>{
    c.fillStyle='#153969';c.fillRect(0,0,w,h);c.strokeStyle='#edf3f6';c.lineWidth=7;c.strokeRect(9,9,w-18,h-18)
    c.fillStyle='white';c.textAlign='center';c.font='bold 49px Microsoft YaHei,sans-serif';c.fillText('马岗大道',w/2,72)
    c.font='bold 152px Arial';c.fillText('33',w/2,214)
  })
  mesh(new T.PlaneGeometry(.9,.6),new T.MeshLambertMaterial({map}),-8.93,2.095,4.184,false).name='NorthGate_Address'
}

function finish(hex,scale,roughness){
  const map=paint(512,512,(c,w,h)=>{
    const data=c.createImageData(w,h),col=new T.Color(hex).convertLinearToSRGB()
    let seed=89
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      const q=(j*w+i)*4,m=(seed/4294967296-.5)*26+3*Math.cos(i*.046+j*.015)+1.8*Math.sin(j*.084)
      data.data[q]=col.r*255+m;data.data[q+1]=col.g*255+m;data.data[q+2]=col.b*255+m;data.data[q+3]=255
    }
    c.putImageData(data,0,0)
    patina(c,hex===stone?'stone':'clay',5)
    if(hex===brick){
      for(let row=0;row<40;row++){
        const h=512/40,y=row*h
        c.fillStyle='#50211965';c.fillRect(0,y,w,.85)
        for(let x=(row%2)*16;x<w;x+=32)c.fillRect(x,y,.87,h)
        c.fillStyle='#f798713d';c.fillRect(0,y+1,w,.65)
      }
    }
  })
  map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(scale,scale)
  return new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.004,roughness})
}

export function northGate(k,plaque,inscription,schoolName,inkPanels){
  gateSquare(k)
  const {box,mesh,wall,cyl,beam,orb}=k
  const stucco=finish(brick,.225,.87),granite=finish(stone,.39,.8)
  // Bake the static pieces in each building's local frame; keep the two moving arms separate.
  const vaults=[],rims=[],walls=[],tiles=[]
  const roofMaterial=new T.MeshStandardMaterial({vertexColors:true,roughness:.56,side:T.DoubleSide})
  function tileBatch(){
    mesh(mergeGeometries(tiles),roofMaterial,0,0,0).name='Gate_stepped_hip_tiles'
    tiles.length=0
  }
  const front=(mat,x,y,z,w,h,name)=>{
    const m=mesh(new T.PlaneGeometry(w,h),mat,x,y,z,false);m.name=name
    if(z<0)m.rotateY(pi)
    return m
  }
  // Reference gate.jpg at 720 x 443. The central opening spans roughly x=271..449.
  function arch(x,r,spring,top,depth,lip,face){
    const shape=new T.Shape()
    shape.moveTo(-r,top);shape.lineTo(-r,spring)
    shape.absarc(0,spring,r,pi,0,true);shape.lineTo(r,top);shape.closePath()
    const geo=new T.ExtrudeGeometry(shape,{depth,steps:1,curveSegments:48,bevelEnabled:false})
    mesh(geo,stucco,x,0,-depth/2).name=face
    wall(x,0,2*r,depth,top-spring-r,spring+r)
    const n=r>5?49:23
    const lining=new T.CylinderGeometry(r-.012,r-.012,depth+.025,n*2,1,true,pi/2,pi)
    lining.rotateX(pi/2)
    vaults.push(lining.translate(x,spring,0))
    for(const s of [-1,1]){
      const edge=s*(depth/2+.03)
      for(let i=0;i<n;i++){
        const ang=(i+.5)*pi/n,off=i===Math.floor(n/2)?.072:0
        const length=r+lip*.5
        box([white,0xe7e4db,0xeae7e0,0xe5e2db][i%4],x+Math.cos(ang)*length,spring+Math.sin(ang)*length,edge,
          lip+off,(r+lip)*pi/n-.004,.27+off,[0,0,ang])
      }
      for(const side of [-1,1]){
        const u=x+side*(r+lip*.5)
        for(let i=0;i<4;i++)box(i%2?stone:0xc4c2bf,u,(i+.5)*spring/4,edge,lip,spring/4-.008,.28)
        box(base,u,.24,edge,lip+.14,.48,.44)
      }
      const trim=new T.RingGeometry(r+lip-.024,r+lip+.085,n*2,1,0,pi)
      if(s<0)trim.rotateY(pi)
      rims.push(trim.translate(x,spring,edge+s*.17))
    }
    for(const z of [-1,1]){
      box(0x423932,x,spring+r-.065,z*depth*.32,.38,.095,.38)
      box(0xffefc6,x,spring+r-.12,z*depth*.32,.294,.036,.294)
    }
  }
  // Hip-and-gable roof. The short vertical gable and the swept hips meet at the break line.
  function roof(x,y,w,d,rise,tone,pitch=.226){
    const W=w/2,D=d/2,ridge=W-D*.83
    const point=(u,t,s)=>{
      const reach=W-(W-ridge)*Math.min(1,t/.47)
      const lift=rise*.61*Math.pow(Math.abs(u),7)*Math.pow(1-t,3)
      return [x+u*reach,y+rise*(.62*t+.38*t*t)+lift,s*D*(1-t)]
    }
    const strips=Math.round(w/pitch),segments=9
    const xyz=[],colors=[],indices=[]
    function strip(a,b,colour){
      const start=xyz.length/3,c=new T.Color(colour)
      xyz.push(...a,...b);colors.push(...c.toArray(),...c.toArray())
      return start
    }
    for(const s of [-1,1]){
      for(let i=0;i<strips;i++){
        const u=i*2/strips-1,v=(i+1)*2/strips-1
        const tint=tone[(i*13+Math.floor(i/3))%tone.length]
        for(let j=0;j<=segments;j++){
          const t=j/segments,p=point(u,t,s),q=point(v,t,s)
          const n=strip(p,q,tint)
          if(j>0){
            indices.push(n-2,n-1,n,n,n-1,n+1)
            const prev=point(u,(j-1)/segments,s)
            if(i%2===0)beam(tone[1],prev,p,pitch*.23)
          }
        }
        const [px,py,pz]=point(u,0,s)
        cyl(tone[2],px,py,pz,pitch*.418,.136,[pi/2,0,0])
        if(i%2===0)box(wood,px,py-.224,pz-s*.62,.17,.21,1.38)
        const q=point(v,0,s)
        for(const [h,mat] of [[.109,soffit],[.332,wood]])beam(mat,[px,py-h,pz],[q[0],q[1]-h,pz],.178,true)
      }
      for(let j=0;j<segments;j++){
        const p=point(s,j/segments,1),a=point(s,j/segments,-1)
        const q=point(s,(j+1)/segments,1),b=point(s,(j+1)/segments,-1)
        const n=strip(p,a,j>=4?wood:tone[2]);strip(q,b,j>=4?wood:tone[2])
        indices.push(n,n+1,n+2,n+2,n+1,n+3)
        for(const [l,r] of [[p,q],[a,b]])beam(cap,l,r,.143)
      }
      for(const sign of [-1,1]){
        const [px,py,pz]=point(s,0,sign)
        beam(cap,[px,py,pz],[px+s*.38,py+rise*.14,pz+sign*.32],.12)
        orb(cap,px+s*.35,py+rise*.14,pz+sign*.31,.145,.173,.153)
        if(tone===clay&&w>9){
          for(const t of [.038,.103,.168,.233]){
            const [u,h,v]=point(s,t,sign)
            box(cap,u,h+.125,v,.22,.18,.3,[0,-s*sign*.54,0])
            orb(0x323a49,u,h+.26,v,.092,.152,.105)
            beam(cap,[u,h+.27,v],[u+s*.095,h+.405,v+sign*.085],.049)
          }
        }
      }
    }
    const g=new T.BufferGeometry();g.setIndex(indices)
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals()
    tiles.push(g)
    box(cap,x,y+rise+.056,0,2*ridge+.32,.28,.36)
    box(0x373636,x,y+rise+.22,0,2*ridge+.51,.095,.43)
    for(const sign of [-1,1])box(cap,x+sign*ridge,y+rise+.23,0,.245,.53,.42,[0,0,sign*.25])
  }
  const clay=[0xca752d,0xe89c43,0xb46429,0xd48739,0xd5852e,0xd07b35]
  function cornice(x,y,w,d){
    for(const [dy,dw,h,c] of [[-.38,.13,.38,stone],[-.15,.33,.13,white],[0,.65,.18,base],[.22,.94,.26,white],[.48,1.17,.24,wood],[.71,1.6,.27,soffit]]){
      box(c,x,y+dy,0,w+dw,h,d+dw)
    }
    for(const s of [-1,1])for(let i=0,n=Math.round(w/.88);i<n;i++){
      const u=x-w*.5+(i+.5)*w/n
      for(let j=0;j<3;j++)box(j===2?wood:brick,u,y+.42+j*.156,s*(d/2+.31+j*.22),.21+j*.167,.156,.54+j*.29)
    }
  }
  k.building?.('gate')
  gateCheckpoint(k)
  k.local(gateway.x,gateway.z,1,1,1,()=>{
    arch(0,7.39,2.35,11.42,7.18,.47,'NorthGate_Arch')
    carvedPiers(k)
    entryFittings(k)
    for(const s of [-1,1]){
      const x=s*11.655
      box(brick,x,6.19,0,8.53,12.38,7.21);wall(x,0,8.53,7.21,12.38)
      for(const [y,w,h,d,c] of [[.14,8.65,.28,7.97,base],[.7,8.56,.86,7.79,0xbdbbb3],[1.2,8.58,.14,7.97,stone]])box(c,x,y,0,w,h,d)
      for(const side of [-1,1]){
        const face=new T.PlaneGeometry(8.52,10.38)
        const uv=face.attributes.uv
        for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*8.52,uv.getY(i)*10.38)
        if(side<0)face.rotateY(pi)
        walls.push(face.translate(x,6.48,side*3.617))
      }
      arch(s*20.06,1.99,3.35,7.68,5.5,.32,'NorthGate_SideArch')
      for(const [u,w] of [[16.995,2.15],[23.13,2.16]]){
        box(red,s*u,3.95,0,w,7.9,5.52);wall(s*u,0,w,5.6,7.9)
        for(const side of [-1,1]){
          box(red,s*u,4.33,2.86*side,1.64,6.72,.42)
          for(const dx of [-.38,.38])box(0x87291f,s*u+dx,4.39,3.074*side,.173,5.65,.04)
        }
        for(let j=0;j<4;j++)box(j%2?base:stone,s*u,.145+j*.29,0,w+.29-j*.059,.29,6.16-j*.121)
      }
      box(brick,s*19.96,8.84,0,8.05,2.8,5.54)
      cornice(19.83*s,8.34,9.8,6.43);roof(s*19.95,10.08,12.55,9.25,2.1,clay)
      box(brick,s*26.32,2.54,0,4.26,5.08,3.76);wall(s*26.32,0,4.26,3.76,5.08)
      box(base,s*26.32,.56,0,4.26,1.12,4.13)
      roof(s*26.01,5.55,5.98,5.78,1.42,clay)
      for(let j=0;j<10;j++){
        const u=s*(30.64+j*4.37)
        box(stone,u,.47,0,4.37,.94,.64);box(0xd7ceba,u,1.75,0,4.38,1.67,.42)
        box(wood,u,2.59,0,4.42,.14,.72);box(cap,u,2.74,0,4.46,.18,.82)
        box(base,u,1.65,.22,1.44,1.12,.08)
        for(let i=-2;i<=2;i++)box(0x454841,u+i*.223,1.65,.28,.062,1.03,.09)
      }
      wall(s*50.305,0,43.7,.65,2.82)
    }
    box(white,0,11.19,0,32.27,.57,9.62)
    box(brick,0,13.47,0,31.97,3.9,8.46)
    box(soffit,0,15.97,0,36.11,.94,11.75)
    for(const [y,w,h,d,c] of [[11.52,32.6,.13,9.96,base],[11.76,32.44,.35,9.58,white],[12.02,32.68,.17,10,stone],
      [14.28,32.46,.12,9.37,base],[14.47,32.69,.23,9.58,white],[14.67,32.88,.1,9.86,stone],[14.85,33,.17,10.1,white]])box(c,0,y,0,w,h,d)
    for(const s of [-1,1]){
      // The face must be proud of both cornices even when viewed from the arch.
      box(stone,0,13.16,4.62*s,15.94,2.16,.84)
      for(const y of [12.13,14.23])box(white,0,y,5.02*s,16.28,.13,.28)
      for(const u of [-7.85,7.85])box(white,u,13.16,5.061*s,.24,2.15,.24)
      if(s===1)front(plaque,0,13.16,5.07,15.46,1.986,'NorthGate_Calligraphy')
      for(let j=-15;j<=15;j++)box(white,j*1.016,11.632,s*4.95,.271,.669,.36)
      for(let j=-16;j<=16;j++){
        const u=j*1.016
        box(red,u,15.24,s*4.51,.172,.63,.66)
        box(wood,u,15.665,s*5.34,.76,.222,1.53)
        box(wood,u,15.94,s*5.59,.37,.71,2.62)
      }
      for(const u of [-3.5,3.5]){
        box(0x353330,u,10.87,s*4.09,.46,.092,.42)
        box(0xffeac1,u,10.807,s*4.09,.331,.035,.308)
      }
    }
    wall(0,0,33,8.2,5.4,11.37)
    roof(0,16.55,41.29,14.12,3.84,clay)
    tileBatch()
    mesh(mergeGeometries(walls),stucco,0,0,0,false).name='NorthGate_Brick'
    mesh(mergeGeometries(rims),granite,0,0,0).name='NorthGate_Rim'
    mesh(mergeGeometries(vaults),new T.MeshLambertMaterial({color:0xdedbd2,side:T.DoubleSide}),0,0,0).name='NorthGate_Vault'
  },Math.atan2(.14,56.98),'NorthGate_1580039819')

  // The screen is distinct from the arch. The campus project photo shows a taller central panel.
  k.building?.('screen')
  k.local(screenWall.x,screenWall.z,1,1,1,()=>{
    const charcoal=[0x293342,0x343c51,0x202836,0x3e4962,0x293043]
    wall(0,0,17,2.84,5.4)
    for(let j=0;j<4;j++)box(j===0?0x733428:0x913a2c,0,.107+j*.22,0,17.13-j*.24,.221,2.9-j*.19)
    for(const s of [-1,1]){
      box(0x736e65,s*6.33,2.53,0,3.26,3.48,1.02)
      box(base,s*6.33,4.26,0,3.75,.19,1.47)
      box(stone,s*7.94,2.61,0,.44,3.73,1.2)
      front(inkPanels[s<0?0:1],s*6.34,2.59,.551,2.54,2.37,s<0?'Zhaobi_Bamboo':'Zhaobi_Plum')
      for(const y of [1.32,3.86])box(white,s*6.34,y,.56,2.84,.16,.14)
      for(const dx of [-1.35,1.35])box(stone,s*6.34+dx,2.59,.56,.16,2.48,.14)
      roof(s*6.42,4.38,4.13,1.89,.48,charcoal,.164)
    }
    box(cap,0,2.84,0,9.53,4.11,1.36)
    for(const s of [-1,1]){
      box(stone,s*4.74,2.86,0,.46,4.16,1.63)
      box(base,s*4.74,1.14,0,.64,.62,1.78)
      cyl(0x474a3b,s*7.81,.32,1.25,.36,.6);cyl(0x363f38,s*7.81,.59,1.25,.42,.097)
      cyl(0x674736,s*7.81,.84,1.25,.089,.79)
      for(let i=0;i<21;i++)k.blob(i%3?0x487128:0x72983c,s*7.81+.4*Math.sin(i*2.4),1.28+i*.027,1.25+.37*Math.cos(i*2.4),.44,.48,.45,[.1,i,.23])
    }
    box(stone,0,4.99,0,10.47,.255,1.93);box(wood,0,5.22,0,10.68,.22,2.11)
    roof(0,5.44,11.19,2.63,.73,charcoal,.163)
    tileBatch()
    box(0x484942,0,2.87,.69,8.96,3.56,.083)
    for(const s of [-1,1]){
      box(stone,0,1.62,s*.705,9.13,.178,.14);box(stone,0,4.18,s*.705,9.13,.178,.14)
    }
    front(schoolName,0,2.9,.749,8.96,2.38,'Zhaobi_Calligraphy')
    front(inscription,0,2.9,-.749,8.96,2.38,'Zhaobi_Shunde_Xinyuan_Ji')
    // Three stepped flower racks and the low granite bollards in scene 02.
    wall(0,screenBeds.z-screenWall.z,2*screenBeds.half,2*screenBeds.depth,.81)
    for(let r=0;r<3;r++){
      const z=3.11-r*.62,y=.19+r*.303,n=46-4*r
      box(0x683528,0,y,z,n*.264,.08,.55)
      for(let j=-3;j<=3;j++)box(wood,j*1.52,y*.5,z,.06,y,.48)
      for(let i=0;i<n;i++){
        const x=(i-(n-1)/2)*.264
        cyl(0x9a5036,x,y+.135,z,.109,.207);cyl(0xab5c3c,x,y+.215,z,.123,.055)
        k.blob(0x526a2f,x,y+.296,z,.198,.148,.251,[.03,i,.14])
        for(let j=0;j<4;j++){
          const c=[[0xffecc2,0xf5c2aa],[0xc83527,0xe34327],[0xffb91a,0xffe556]][r][(i+j)%2]
          k.blob(c,x+.097*Math.sin(j*2.3+i),y+.42+.036*Math.cos(i+j),z+.151*Math.cos(i+2*j),.083,.068,.084,[.31,i,.12])
        }
      }
    }
    for(const [px,pz] of gatePosts){
      const x=px-screenWall.x,z=pz-screenWall.z
      for(const [y,r,h,c] of [[.188,.152,.42,0x97958b],[.408,.142,.042,0x66675f],[.449,.153,.04,0xb6b3ab],[.49,.141,.041,0x76756b],[.571,.155,.124,0xb9b7b0]])cyl(c,x,y,z,r,h)
      wall(x,z,.307,.307,.634)
    }
  },0,'Zhaobi')
  k.building?.(null)
}
