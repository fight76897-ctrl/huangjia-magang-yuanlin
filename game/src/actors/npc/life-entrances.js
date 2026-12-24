import * as T from 'three'
import {paint} from '../../shared/utils/draw.js'
import {archive} from '../../world/buildings/building-references.js'
import {buildingPalette} from '../../world/buildings/building-palette.js'
import {brickSurface,reflectedTrees,photoFace} from '../../shared/materials/photo-surfaces.js'
import {residenceLinks} from '../../world/map/official-plan.js'
import {chunlinPorch,ruyiPorch} from '../../world/buildings/residence-portals.js'

const brick=buildingPalette(14).wall,red=0x933c2c,wood=0x61382d,bronze=0xb78a53
const {wall:clay,trim:stone}=buildingPalette(8)
const granite=0xaba69d,metal=0x394747,light=0xffe5b3

function plaque(k,text,x,y,z,w,h,face=1){
  const vertical=h>w,ruyi=text==='如意坊'
  const map=paint(vertical?192:1024,vertical?896:208,(c,W,H)=>{
    c.fillStyle=ruyi?'#52282c':vertical?'#36251f':'#302220';c.fillRect(0,0,W,H)
    if(!ruyi){
      c.strokeStyle='#c69c60';c.lineWidth=3;c.strokeRect(7,7,W-14,H-14)
      c.lineWidth=1;c.strokeRect(13,13,W-26,H-26)
    }
    c.font=`bold ${Math.floor(Math.min(W,H)*.73)}px STKaiti,KaiTi,DFKai-SB,serif`
    c.textAlign='center';c.textBaseline='middle'
    Array.from(text).forEach((char,i)=>{
      const t=(i+.5)/text.length,u=vertical?W/2:W*(.16+.68*t),v=vertical?H*(.06+.88*t):H*.54
      c.fillStyle='#160e0c';c.fillText(char,u+2,v+4)
      c.fillStyle=ruyi?'#e0d6ad':vertical?'#89cfb5':'#f5d28c';c.fillText(char,u,v)
    })
  })
  k.box(wood,x,y,z,w+.09,h+.09,.14)
  const mat=new T.MeshStandardMaterial({map,roughness:.6,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.24})
  const panel=k.mesh(new T.PlaneGeometry(w,h),mat,x,y,z+face*.076,false)
  if(face<0)panel.rotateY(Math.PI)
  panel.name='Inscription_'+text
  panel.userData.source=ruyi?'720yun 08-饭堂-8719289.jpg':archive.dorm[1]+' '+archive.guide[1]
}

function paving({box},width,back,front){
  const z=(back+front)/2,d=front-back
  // The grass is below the paths. Sink the slab and leave the walking surface level.
  box(0xbfb8ac,0,-.06,z,width,.14,d,null,false)
  for(const s of [-1,1]){
    box(0x817e77,s*(width/2-.24),.011,z,.32,.008,d,null,false)
    box(0x817e77,0,.011,z+s*(d/2-.22),width-.82,.008,.18,null,false)
    box(0x948477,s*3.48,.011,z,.12,.008,d-.62,null,false)
  }
  for(let i=1;i<8;i++)box(granite,0,.01,back+d*i/8,width-.82,.005,.018,null,false)
}

function glazing(k){
  const glass=new T.MeshStandardMaterial({color:0x86b8bc,metalness:.12,roughness:.18,
    transparent:true,opacity:.41,depthWrite:false,side:T.DoubleSide})
  return (x,y,z,w,h,angle=0)=>{
    k.mesh(new T.PlaneGeometry(w,h),glass,x,y,z,false).rotateY(angle).name='EntranceGlass'
  }
}

function dutyRoom(k,pane){
  const {box,wall}=k,x=7.28,w=2.96
  wall(x,0,w,3.48,3.92)
  box(clay,x,.46,0,w,.92,3.12)
  box(granite,x,.14,0,w,.28,3.26)
  box(stone,x,.94,0,w,.12,3.48)
  box(clay,x,3.41,0,w,1.02,3.14)
  for(const s of [-1,1]){
    const z=s*1.52
    pane(x,1.95,z,w,1.9)
    for(const dx of [-1.43,-.49,.49,1.43])box(0x843a34,x+dx,1.95,z,.08,1.94,.1)
    for(const y of [1.04,1.57,2.04,2.51,2.87])box(0x843a34,x,y,z,w,.064,.11)
    for(const dx of [-1.41,1.41])box(stone,x+dx,1.95,z+s*.11,.13,2.09,.24)
    box(stone,x,2.974,z+s*.11,w,.147,.24)
    box(bronze,x-.49,1.59,z+s*.07,.034,.38,.04)
    box(0xe6d7ba,x+s*1.43,1.95,0,.1,1.9,2.96)
  }
  box(0x916247,x,1.04,.7,2.7,.09,.68)
  box(metal,x-.55,1.23,.65,.1,.36,.12)
  box(0x263436,x-.55,1.46,.65,.76,.46,.075)
  box(light,x,2.868,.3,1.14,.08,.34)
  k.sign('值班室',x,3.34,1.593,1.31,.43,0,true)
}

// Guide-evidence.md, 2023 entrance and 2024 lower-right photo. Keep both leaves open.
function chunlinDoors(k,pane){
  const {box,cyl,wall}=k,frame=0x8e3228
  pane(0,3.41,1.28,3.34,.84)
  for(const y of [3,3.81])box(frame,0,y,1.28,3.41,.127,.15)
  for(const x of [-1.67,0,1.67])box(frame,x,3.4,1.28,.103,.79,.115)
  box(stone,0,3.869,1.68,3.61,.156,.85)
  const opal=new T.MeshStandardMaterial({color:0xfffdf5,emissive:0xffe8ba,emissiveIntensity:.59,roughness:.32})
  for(const s of [-1,1]){
    const angle=s*1.49,rot=[0,angle,0],x=s*1.62
    box(clay,s*2.886,1.94,0,2.37,3.88,3.715);wall(s*2.893,0,2.38,3.71,3.88)
    k.mesh(brickPanel(2.39,3.87),portalBrick(),s*2.895,1.938,1.861,false)
    box(stone,s*1.751,1.94,1.66,.17,3.88,.75)
    box(frame,s*1.67,1.51,1.28,.121,3.02,.17)
    box(0x505e5b,s*3.041,2.119,1.89,1.163,1.926,.08)
    for(const dx of [-.62,.62])box(stone,s*3.041+dx,2.119,1.93,.121,2.13,.18)
    for(const dy of [-1,1])box(stone,s*3.041,2.119+dy,1.93,1.36,.139,.18)
    for(const dy of [-.27,.21,.64])box(frame,s*3.041,2.119+dy,1.955,1.14,.055,.065)
    box(frame,s*3.041,2.119,1.95,.07,1.91,.065)
    pane(x,1.52,2,1.38,2.83,angle)
    wall(x,2,1.45,.088,2.99,0,angle)
    for(const y of [.101,1.04,2.935])box(frame,x,y,2,1.45,.087,.088,rot)
    for(const u of [-.69,.69])box(frame,x+u*Math.cos(angle),1.52,2-u*Math.sin(angle),.075,2.89,.088,rot)
    cyl(bronze,s*1.466,1.31,2.507,.023,.66)
    for(const y of [1.03,1.59])box(bronze,s*1.515,y,2.507,.121,.033,.033)
    const lamp=s*4.52
    box(wood,lamp,2.82,2.03,.196,.354,.104)
    box(bronze,lamp,2.72,2.181,.092,.09,.35)
    cyl(wood,lamp,2.798,2.316,.139,.099)
    k.mesh(new T.SphereGeometry(.185,16,12),opal,lamp,2.989,2.316,false).name='Chunlin_WallLamp'
    wall(s*9.47,2.36,2.19,.85,1.36)
  }
  const x=-4.997
  for(const s of [-1,1]){
    box(metal,x+s*.587,1.11,2.49,.046,2.007,.057)
    box(metal,x+s*.587,.127,2.49,.058,.049,.545)
    for(const z of [2.27,2.71])cyl(metal,x+s*.587,.077,z,.066,.049,[0,0,Math.PI/2])
  }
  box(metal,x,1.54,2.51,1.413,1.185,.081);wall(x,2.49,1.42,.56,2.14)
  box(0xede8d9,x,1.54,2.558,1.31,1.084,.031)
  box(red,x,1.954,2.583,1.294,.209,.026)
  for(let j=-1;j<=1;j++)for(let i=0;i<6;i++)box(0x8b8880,x+j*.413,1.71-i*.101,2.581,.317,.024,.019)
}

// 09 front and side faces: a dense stand of bamboo on the left and a
// lower, open-branched tree on the right. Keep the existing planter bounds.
function chunlinPlanting({box,beam,blob,instance}){
  const leaf=new T.OctahedronGeometry(1),greens=[0x345a33,0x588038,0x729742,0x91ad49]
  function crown(x,y,z,w,h,d,phase){
    blob(0x355e36,x,y,z,w,h,d,[0,phase,0],false)
    for(let i=0;i<32;i++){
      const a=phase+i*2.4,v=(i+.5)/16-1,r=Math.sqrt(1-v*v)
      const u=x+w*r*Math.sin(a)*.84,t=z+d*r*Math.cos(a)*.84
      blob(greens[(i%2)+(v>0?1:0)],u,y+v*h*.83,t,w*.38,h*.42,d*.39,[0,a,v*.51],false)
      for(let j=0;j<3;j++){
        const b=a+j*2.09
        instance(leaf,greens[(i+j)%3+(v>0?1:0)],u+w*.27*Math.sin(b),y+h*(v+.18),t+d*.27*Math.cos(b),
          .045,.023,.16,[.26*Math.sin(b),b,.32],false)
      }
    }
  }
  for(const s of [-1,1]){
    const x=s*9.47
    box(0xd1cfc0,x,.319,2.36,2.14,.638,.77)
    box(0xe5e1d2,x,.648,2.36,2.2,.075,.83)
    box(0x463e30,x,.687,2.36,2.01,.018,.64)
    for(let i=0;i<6;i++){
      const y=(i+.5)*.106
      box(granite,x,y+.052,2.36,2.15,.009,.78,null,false)
      for(let j=-3;j<3;j++)box(granite,x+(j+.25+.5*(i%2))*.34,y,2.747,.009,.102,.009,null,false)
    }
    for(let j=-1;j<=1;j++)crown(x+j*.64,1.07+.06*Math.sin(j+s),2.68,.61,.49,.49,j+s)
  }
  for(let i=0;i<9;i++){
    const x=-10.22+.11*Math.sin(i*4),z=2.21+i*.059,h=5.32+1.58*Math.sin(i*2.4)
    // Taller canes arc out in front of the tiled edge.
    const reach=h>4.8?(h-.64)*.59:.58,lean=.32*(i-4)+Math.max(0,h-5.2)*.95
    beam(0x738044,[x,.64,z],[x+lean,h,z+reach],.038)
    for(let j=0;j<8;j++){
      const f=.19+.115*j,u=x+lean*f,y=.64+(h-.64)*f,a=i*3.71+j*2.4
      const tip=u+.78*Math.cos(a),v=z+reach*f,dz=.62*Math.sin(a)
      beam(0x63733b,[u,y,v],[tip,y+.47,v+dz],.016)
      for(let n=0;n<15;n++){
        const b=a+n*2.4,t=.42+.58*n/14
        instance(leaf,greens[(n+i)%4],u+(tip-u)*t+.23*Math.sin(b),y+.46*t,v+dz*t+.23*Math.cos(b),
          .062,.026,.36,[.4+.59*Math.sin(b*3),b,0,'YXZ'],false)
      }
    }
  }
  beam(0x64523e,[10.32,.62,2.12],[10.67,3.82,2.28],.115)
  for(const [x,y,z] of [[9.98,2.09,2.87],[11.39,2.65,2.6],[10.18,3.32,2.53],[10.74,4.16,2.28]]){
    beam(0x695940,[10.32+.1*(y-1.4),y-.85,2.2],[x,y,z],.052)
    crown(x,y,z,.84,.57,.72,y)
  }
}

// 720yun 09 gives the canopy and reveals. Keep the SMU 2024 plaque crop,
// open leaves, duty bay and side passage on the original link axes.
function chunlin(k,photo){
  const {box,wall}=k
  paving(k,19.6,-3.55,3.85)
  const masonry=portalBrick(),pierFace=brickPanel(1.4,3.34)
  for(const s of [-1,1]){
    const x=s*4.95
    box(clay,x,1.98,0,1.7,3.96,3.96);wall(x,0,1.84,4.1,3.96)
    box(granite,x,.21,0,1.84,.42,4.1)
    box(stone,x,.46,0,1.8,.1,4.04)
    box(stone,s*5.62,2.2,0,.22,3.4,4.06)
    for(const face of [-1,1]){
      k.mesh(pierFace,masonry,s*4.81,2.18,face*1.989,false).rotateY(face<0?Math.PI:0)
      box(stone,s*4.105,1.96,face*1.688,.124,3.85,.794)
      if(face<0)for(let j=0;j<3;j++)box(wood,s*(4.12+j*.16),3.38+j*.19,face*1.9,.46+j*.46,.2,.64+j*.21)
    }
    // Readers stay against the jambs, clear of the central through route.
    box(metal,s*3.88,.56,.55,.32,1.12,1.24);wall(s*3.88,.55,.34,1.28,1.18)
    box(0xa6b8b6,s*3.88,1.12,.55,.34,.1,1.28)
    for(const z of [.04,1.06]){
      box(0x243732,s*3.88,1.185,z,.21,.04,.17)
      box(0x75d9ae,s*3.88,1.211,z,.14,.014,.037)
    }
    box(red,s*9.1,1.98,0,.72,3.96,3.74);wall(s*9.1,0,.86,3.88,3.96)
    box(granite,s*9.1,.22,0,.86,.44,3.88)
    box(stone,s*9.1,3.74,0,.97,.33,4.08)

    // Both dorm corners are 15.64 m from the axis. Their plinths project another .615 m.
    const end=15.52,span=end-9.46,mid=s*(9.46+span/2)
    box(clay,mid,.55,-.94,span,.58,.46);wall(mid,-.94,span,.64,2.25)
    box(granite,mid-s*.265,.08,-.94,span-.53,.36,.68)
    box(stone,mid,.85,-.94,span,.12,.57)
    for(const y of [1.04,2.08,2.27])box(wood,mid,y,-.94,span,.08,.11)
    const n=Math.round(span/.24)
    for(let i=0;i<n;i++)box(metal,s*(9.46+span*(i+.5)/n),1.59,-.94,.046,1.38,.06)
    for(const u of [9.46+span/2,end-.29]){
      box(clay,s*u,1.34,-.94,.58,2.16,.64)
      box(stone,s*u,2.43,-.94,.72,.14,.78)
      box(wood,s*u,2.55,-.94,.77,.1,.83)
    }
  }
  const pane=glazing(k)
  dutyRoom(k,pane)
  chunlinDoors(k,pane)
  chunlinPorch(k)
  chunlinPlanting(k)
  plaque(k,'尚进书院',4.71,1.81,2.067,.52,2.11)
  for(const s of [-1,1]){
    box(stone,0,4.51,s*2.037,3.67,.912,.164)
    if(s===1&&photo)photoFace(k,photo,'Chunlin_Plaque',[0,4.51,2.127,3.5,.783],[412,280,516,306,2,-1,-1])
    else plaque(k,'春霖园',0,4.51,s*2.178,3.5,.783,s)
    box(light,s*2.48,3.858,0,.25,.055,1.55)
  }
}

// The shared brick texture covers sixteen stretchers by forty-eight courses.
let entranceBrick
function portalBrick(){return entranceBrick??=brickSurface(clay)}

function brickPanel(w,h){
  const geometry=new T.PlaneGeometry(w,h)
  const uv=geometry.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*w/3.84,uv.getY(i)*h/3.84)
  return geometry
}

// The building's collision shell stays in place. Recess the counter backdrop behind
// the plinth edge, so the original outdoor window pattern doesn't show through the doors.
function diningBays(k){
  const map=paint(1536,288,(c,w,h)=>{
    const shade=c.createLinearGradient(0,0,0,h)
    shade.addColorStop(0,'#382e27');shade.addColorStop(.34,'#6b5543')
    shade.addColorStop(.62,'#322e2a');shade.addColorStop(1,'#7c7061')
    c.fillStyle=shade;c.fillRect(0,0,w,h)
    for(let i=0;i<6;i++){
      const x=i*256
      c.fillStyle='#48352c';c.fillRect(x,68,256,33)
      c.fillStyle='#bc9154';c.fillRect(x,98,256,3)
      c.fillStyle='#ffebba';c.fillRect(x+31,104,194,5)
      c.fillStyle='#a89276';c.fillRect(x+7,112,242,49)
      c.fillStyle='#413834';c.fillRect(x+23,123,210,35)
      for(let j=0;j<5;j++){
        const u=x+32+40*j
        c.fillStyle='#e6d1aa';c.fillRect(u,145,32,9)
        c.fillStyle=['#a96935','#84965c','#e3a54f'][(i+j)%3];c.fillRect(u+2,141,28,6)
      }
      c.fillStyle='#cfbca0';c.fillRect(x,159,256,7)
      c.fillStyle='#645147';c.fillRect(x,166,256,42)
      c.fillStyle='#392f28';c.fillRect(x,210,256,8)
      c.fillStyle='#bda88a';c.fillRect(x-6,63,12,153)
      c.fillStyle='#ffefc5';c.fillRect(x+59,34,138,6)
    }
  })
  const mat=new T.MeshLambertMaterial({map,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.35})
  k.mesh(new T.PlaneGeometry(16.76,3.18),mat,0,1.84,.29,false).name='Taoran_Counters'
  k.box(0x806044,0,3.45,1.29,16.77,.14,2.12)
}

// Guide-evidence.md, 2024 exterior: lettering stands directly in front of the arched glazing.
function restaurantArch(k){
  const {box,mesh}=k,half=6.95,spring=8.02,rise=2.52,base=5.08
  // Mask the repetitive shell windows and the floor band behind the two-storey arch.
  box(brick,0,8.08,.43,16.68,6.12,.84)
  mesh(brickPanel(16.68,6.12),brickSurface(brick),0,8.08,.856,false)
  for(const s of [-1,1]){
    box(brick,s*8.36,8.08,.65,.64,6.12,1.29)
    box(stone,s*8.36,8.08,1.315,.23,6.12,.109)
    box(stone,s*7.25,spring,1.206,.89,.16,.66)
    box(stone,s*8.36,10.93,.85,.94,.34,1.48)
  }
  const arch=(width,height)=>{
    const path=new T.Shape()
    path.moveTo(width,base);path.lineTo(width,spring)
    path.absellipse(0,spring,width,height,0,Math.PI,false)
    path.lineTo(-width,base)
    return path
  }
  const cut=arch(half,rise),glass=new T.ShapeGeometry(cut,36)
  const {position,uv}=glass.attributes
  for(let i=0;i<position.count;i++)uv.setXY(i,.5+position.getX(i)/(2*half),(position.getY(i)-base)/(spring+rise-base))
  const reflection=paint(1024,384,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,0,h)
    g.addColorStop(0,'#718998');g.addColorStop(.36,'#314853');g.addColorStop(1,'#192f32')
    c.fillStyle=g;c.fillRect(0,0,w,h)
    for(let i=0;i<2;i++)reflectedTrees(c,i*w/2,0,w/2,h,i+2,.35)
    for(let i=0;i<14;i++){
      c.fillStyle=i%2?'#d8e9f214':'#11242624';c.fillRect(i*w/14,0,w/14,h)
      c.fillStyle='#c7e1e745';c.fillRect(i*w/14+5,0,2,h)
    }
  })
  const panes=new T.MeshStandardMaterial({map:reflection,roughness:.28,metalness:.16,emissive:0x58472a,emissiveIntensity:0})
  panes.name='CampusWindows'
  mesh(glass,panes,0,0,.921,false).name='Taoran_ArchGlass'
  for(const [outer,inner,z,d,color] of [[.57,0,.86,.55,stone],[.1,0,1.4,.074,bronze],[.6,.5,1.4,.108,0xf4e6cf]]){
    const path=arch(half+outer,rise+outer)
    path.lineTo(-half-inner,base);path.lineTo(-half-inner,spring)
    path.absellipse(0,spring,half+inner,rise+inner,Math.PI,0,true)
    path.lineTo(half+inner,base);path.closePath()
    const geo=new T.ExtrudeGeometry(path,{depth:d,bevelEnabled:false,curveSegments:36})
    mesh(geo,new T.MeshStandardMaterial({color,roughness:.73}),0,0,z).name='Taoran_ArchFrame'
  }
  for(let i=-6;i<=6;i++){
    const top=spring+rise*Math.sqrt(1-(i/7)**2)
    box(metal,i*half/7,(base+top)/2,.99,i%2?.065:.104,top-base,.142)
  }
  for(let i=1;i<16;i++){
    const a=Math.PI*i/16
    const joint=t=>[(half+t)*Math.cos(a),spring+(rise+t)*Math.sin(a),1.418]
    k.beam(0xb4a999,joint(.1),joint(.5),.021,true)
  }
  for(const y of [6.42,7.31,8.02,9.77]){
    const w=2*half*Math.sqrt(1-(Math.max(0,y-spring)/rise)**2)
    box(metal,0,y,1.006,w,.09,.14)
  }
  const name='陶然轩餐厅'
  const map=paint(1536,256,(c,w,h)=>{
    c.textAlign='center';c.textBaseline='middle';c.font='bold 213px STKaiti,KaiTi,DFKai-SB,serif'
    const gold=c.createLinearGradient(0,23,0,233)
    gold.addColorStop(0,'#fff4ae');gold.addColorStop(.48,'#ffda65');gold.addColorStop(1,'#e5a132')
    Array.from(name).forEach((ch,i)=>{
      const x=w*(i+.5)/name.length
      c.fillStyle='#402719';c.fillText(ch,x+6,h*.57)
      c.fillStyle='#9e611e';c.fillText(ch,x+2,h*.553)
      c.fillStyle=gold;c.fillText(ch,x,h*.537)
    })
  })
  const letters=new T.MeshStandardMaterial({map,alphaTest:.36,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.48,roughness:.4})
  const sign=mesh(new T.PlaneGeometry(9.66,1.61),letters,0,8.89,1.196,false)
  sign.name='Inscription_'+name;sign.userData.source=archive.guide[1]
}

function diningGallery({box,wall}){
  // Right-hand colonnade ends before the return of the polygonal wing.
  for(const x of [11.27,14.86,18.45]){
    box(granite,x,.134,2.43,.906,.468,.906);wall(x,2.43,.906,.906,10.8)
    box(stone,x,5.58,2.43,.638,10.5,.638)
    box(0xf3e8d3,x,5.58,2.766,.27,10.5,.066)
    box(stone,x,.55,2.43,.806,.36,.806)
    for(const y of [3.72,7.44,11.16]){
      box(stone,x,y-.51,2.43,.81,.17,.81)
      box(stone,x,y-.335,2.43,1.14,.2,.92)
      box(wood,x,y-.255,1.42,.28,.24,2.16)
    }
  }
  for(const y of [3.72,7.44,11.16]){
    box(stone,14.86,y,1.86,8.59,.242,1.99)
    box(wood,14.86,y-.179,2.737,8.59,.13,.227)
    if(y>10)continue
    box(brick,14.86,y+.28,2.57,7.19,.345,.153)
    box(wood,14.86,y+1.06,2.57,7.19,.105,.144)
    for(let i=-15;i<=15;i++)box(stone,14.86+i*.223,y+.73,2.57,.074,.621,.091)
  }
}

// The small roof lantern is on the return beyond the right colonnade in the SMU photo.
function diningLantern({box},roof){
  const y=15.48,z=-4.28
  box(brick,0,y-1.31,z,4.94,2.62,3.74)
  box(stone,0,y-1.51,z,5.15,.19,3.95)
  box(metal,0,y-.83,z+1.89,4.31,1.1,.118)
  for(let i=-3;i<=3;i++){
    box(0x51696e,i*.6,y-.83,z+1.958,.533,.96,.036)
    box(stone,i*.6-.3,y-.83,z+1.989,.061,1.08,.114)
  }
  box(stone,2.1,y-.83,z+1.989,.061,1.08,.114)
  for(const s of [-1,1]){
    box(metal,s*2.48,y-.83,z,.121,1.1,3.1)
    for(let j=-2;j<=2;j++)box(stone,s*2.55,y-.83,z+j*.61,.083,1.08,.088)
  }
  box(wood,0,y-.146,z,5.42,.23,4.23)
  box(stone,0,y+.03,z,5.64,.12,4.45)
  roof(0,y+.19,z,5.92,4.73,1.03,false,true)
}

function taoran(k,roof){
  const {box,cyl,wall}=k,pane=glazing(k)
  paving(k,22,.44,7.78)
  diningBays(k)
  restaurantArch(k)
  diningGallery(k)
  for(const s of [-1,1]){
    for(const [u,z] of [[4.68,5.83],[9.17,5.83],[9.17,2.34]]){
      const x=s*u
      wall(x,z,1.04,1.04,4.65)
      box(granite,x,.14,z,1.04,.28,1.04)
      box(stone,x,.47,z,.86,.38,.86)
      box(granite,x,.72,z,.96,.13,.96)
      box(stone,x,2.46,z,.707,3.4,.707)
      for(const y of [.86,3.92])box(0xf6ead6,x,y,z,.795,.078,.795)
      box(stone,x,4.1,z,.87,.22,.89)
      box(0xf3e8d3,x,4.31,z,1.24,.21,1.16)
      box(wood,x,4.51,z,1.76,.22,1.42)
    }
    box(wood,s*9.17,4.66,4.08,.54,.34,4.86)
    // Side jambs return to the building outside its projecting granite plinth.
    box(wood,s*8.42,1.8,1.44,.19,3.6,2.02);wall(s*8.42,1.44,.2,2.02,3.6)
    box(stone,s*8.42,4.03,2.06,.43,.89,.85)
    pane(s*5.25,1.47,2.36,6.28,2.86)
    wall(s*5.21,2.44,6.44,.36,3.57)
    for(const u of [2.1,3.68,5.26,6.84,8.42])box(metal,s*u,1.8,2.36,.088,3.6,.12)
    for(const y of [.11,1.06,2.84])box(y===1.06?bronze:metal,s*5.25,y,2.36,6.34,.083,.13)
    // Park both sliding leaves over their sidelights, leaving a four-metre opening.
    pane(s*2.8,1.45,2.57,1.54,2.74)
    for(const u of [2.03,3.57])box(wood,s*u,1.45,2.57,.075,2.8,.085)
    for(const y of [.12,1.06,2.79])box(y===1.06?stone:wood,s*2.8,y,2.57,1.54,.08,.09)
    cyl(bronze,s*2.18,1.32,2.694,.032,.78)
    for(const y of [1,1.64])box(bronze,s*2.18,y,2.64,.053,.054,.14)
    for(const u of [4.52,7.42]){
      box(wood,s*u,.45,1.26,1.68,.9,.86)
      box(stone,s*u,.94,1.26,1.78,.1,.94)
      wall(s*u,1.26,1.78,.94,.99)
      box(light,s*u,2.58,1.26,1.46,.1,.48)
      for(const v of [-.6,.6])cyl(metal,s*u+v,3,1.26,.018,.8)
    }
    for(const z of [3.33,5.38])box(light,s*2.86,4.674,z,1.27,.08,.23)
  }
  box(metal,0,2.92,2.42,16.87,.16,.41)
  pane(0,3.245,2.36,16.84,.5)
  for(const x of [-1.05,0,1.05])box(metal,x,3.25,2.36,.066,.54,.12)
  box(wood,0,3.56,2.36,17.02,.16,.32)
  box(red,0,3.99,2.04,17.24,.76,.74)
  box(wood,0,4.54,2.09,17.35,.36,.85)
  k.sign('一楼自选餐厅',0,3.96,2.429,3.73,.53,0,true)
  box(wood,0,4.66,5.83,19.91,.34,.96)
  for(let i=-8;i<=8;i++)box(wood,i*1.1,4.61,4.16,.145,.19,3.68)
  box(0x966149,0,4.83,4.45,20.1,.26,4.98)
  box(stone,0,4.98,4.45,20.64,.13,5.22)
  box(wood,0,5.09,4.45,20.78,.12,5.29)
  roof(0,5.31,4.45,21.28,5.46,.99,true,true)
}

// The existing 512 px facade supplies the glass, including the night lights. Project
// the jambs, meeting stile and transom on its painted edges without covering the panes.
function windowFrame({box},u,y,pitch,rise,dorm){
  const bottom=dorm?346:401,top=y+rise*(1-62/512),sill=y+rise*(1-bottom/512)
  const width=pitch*386/512
  for(const s of [-1,1])box(wood,u+s*width/2,(top+sill)/2,.071,.092,top-sill,.15)
  box(metal,u,(top+sill)/2,.058,.054,top-sill,.12,null,false)
  box(wood,u,y+rise*(1-165/512),.075,width,.058,.16,null,false)
  box(dorm?wood:bronze,u,top,.099,width+.14,.089,.22)
  if(dorm)box(stone,u,sill,.129,width+.23,.097,.28)
}

const fabrics=[0xb8d7dd,0xf1eee2,0x728ea5,0xc58b74,0x799a8b,0xe7c98e]

// Reuse the pierced clay pattern from the room balcony, with real openings at oblique angles.
let screen
export function balconyScreen({instance},x,y,z,w,h){
  if(!screen){
    const panel=new T.Shape()
    panel.moveTo(-.5,-.5);panel.lineTo(-.5,.5);panel.lineTo(.5,.5);panel.lineTo(.5,-.5);panel.closePath()
    for(let i=-3;i<=3;i++){
      const u=i/7,hole=new T.Path()
      hole.moveTo(u,-.4);hole.lineTo(u+.06,0);hole.lineTo(u,.4);hole.lineTo(u-.06,0);hole.closePath()
      panel.holes.push(hole)
    }
    screen=new T.ExtrudeGeometry(panel,{depth:1,bevelEnabled:false}).translate(0,0,-.5)
  }
  instance(screen,clay,x,y,z,w,h,.126,null,false)
}

function laundry({box},u,ceiling,variant){
  const rail=ceiling-.59
  box(metal,u,rail,1.09,2.18,.038,.037)
  for(const s of [-1,1])box(metal,u+s*.91,ceiling-.33,1.09,.033,.52,.034)
  const x=u+((variant%3)-1)*.42,color=fabrics[variant%fabrics.length]
  if(variant%2){
    box(color,x,rail-.41,1.09,.47,.84,.064)
    box(0xeee7cf,x,rail-.746,1.126,.47,.044,.015)
  }else{
    box(metal,x,rail-.08,1.09,.028,.17,.035)
    box(color,x,rail-.507,1.09,.49,.727,.052)
    for(const s of [-1,1])box(color,x+s*.303,rail-.293,1.09,.188,.284,.055,[0,0,s*.49])
  }
}

// The guide documents balconies and AC. The bay layout and drying racks are inferred
// from the shell grid, the dorm design (design-06) and the shared room model.
function balconyRun(k,face,floor,first,last){
  const {box}=k,{pitch,rise,length,edge,block}=face
  const left=first*pitch-length/2,w=(last-first)*pitch,mid=left+w/2,y=floor*rise
  box(stone,mid,y,.864,w,.218,1.56)
  box(wood,mid,y-.12,1.59,w,.082,.137)
  box(red,mid,y+.216,1.49,w,.222,.162)
  box(red,mid,y+.962,1.49,w,.108,.164)
  box(stone,mid,y+1.043,1.49,w,.076,.205)
  for(let n=first;n<=last;n++){
    const x=n*pitch-length/2,end=n===first||n===last
    box(end?clay:red,x,y+rise/2,1.49,end?.32:.203,rise-.19,.267)
    box(end?clay:stone,x,y+rise/2,.76,.126,rise-.19,1.36)
    if(end||n%2===0)box(stone,x,y+rise/2,1.644,end?.17:.086,rise-.19,.066)
    if(n===last)break
    const u=x+pitch/2,variant=(block.site*13+edge*17+n*11+floor*(7+n*3))%29
    // Pair the service returns around one party wall and keep the drying area clear.
    const side=n%2?1:-1,returnX=u+side*(pitch/2-.43)
    box(stone,returnX,y+rise/2,1.39,.68,rise-.216,.18)
    balconyScreen(k,u-side*.34,y+.617,1.49,pitch-.92,.59)
    if(variant<11)laundry(k,u,y+rise,variant)
    if(variant%4===1){
      const a=u+side*(pitch/2-1.16)
      box(granite,a,y+2.352,.347,.82,.055,.7)
      box(0xd9d8ca,a,y+2.62,.422,.77,.49,.47)
      box(0x5d6963,a,y+2.62,.665,.6,.335,.034)
      for(const offset of [-.082,.038])box(0xbac0b4,a,y+2.62+offset,.69,.6,.033,.038,null,false)
    }
  }
}

function dormFace(k,face){
  const {box}=k,{length,height,rise,bays,pitch,door,block,edge}=face
  const balcony=length>38,depth=balcony?1.72:.89
  // The screen walls terminate at the first courtyard window on each wing.
  const gateBay=block.site===11&&edge===3?0:block.site===30&&edge===1?bays-1:-1
  box(wood,0,height-.132,depth/2,length+.16,.15,depth)
  box(stone,0,height+.016,depth/2,length+.26,.155,depth+.08)
  box(clay,0,height+.233,.427,length+.78,.278,.903)
  if(!balcony){
    // Deep paired reveals on the end walls facing the shared gate and outer lane.
    for(const u of [-length/2+.27,0,length/2-.27]){
      box(clay,u,height/2,.227,.51,height-.46,.282)
      box(stone,u,height/2,.383,.122,height-.54,.062)
    }
  }else if(door!==null){
    // The through passage reads as a recessed stair bay above both long elevations.
    box(wood,door,rise-.16,.28,4.36,.22,.65)
    box(stone,door,rise+.015,.32,4.68,.15,.76)
    for(const s of [-1,1]){
      box(clay,door+s*2.17,rise/2,.15,.46,rise-.35,.32)
      box(stone,door+s*pitch,(height+rise)/2,.55,.32,height-rise,1.09)
    }
  }
  for(let floor=0;floor<block.levels;floor++){
    const y=floor*rise
    for(let n=0;n<bays;n++){
      if(floor===0&&n===gateBay)continue
      const u=(n+.5)*pitch-length/2
      if(door!==null&&floor<2&&Math.abs(u-door)<(floor?5.55:3.4)+pitch*.39)continue
      windowFrame(k,u,y,pitch,rise,true)
    }
    if(!balcony){
      box(red,0,y+rise-.288,.218,length,.18,.446)
      box(stone,0,y+rise-.208,.428,length+.12,.085,.21)
    }else if(floor>0&&door!==null){
      const gap=floor===1?5.55:pitch*.9
      const first=Math.floor((door-gap+length/2)/pitch),last=Math.ceil((door+gap+length/2)/pitch)
      balconyRun(k,face,floor,0,first)
      balconyRun(k,face,floor,last,bays)
      const w=(last-first)*pitch
      box(wood,door,y+rise-.24,.425,w,.17,.86)
      box(stone,door,y+rise-.095,.49,w,.138,1.04)
      for(let n=-5;n<=5;n++)box(n===0?clay:stone,door+n*pitch/6,y+(rise-.27)/2,.452,n===0?.37:.109,rise-.27,.43)
    }else if(floor>0)balconyRun(k,face,floor,0,bays)
  }
}

// Offset the whole outline at once so the projecting stone courses turn the splayed
// corners and the two recessed courts without gaps or overlapping rectangular slabs.
function diningCourses(k,block,faces,rise,zone){
  const {x,z}=block.box
  const outline=block.ring.map(([u,v])=>new T.Vector2(u-x,z-v))
  const joins=faces.map(({normal},i)=>{
    const prev=faces[(i+faces.length-1)%faces.length].normal
    return normal.clone().add(prev).divideScalar(1+normal.dot(prev))
  })
  function course(depth){
    const shape=new T.Shape(outline.map((v,i)=>v.clone().addScaledVector(joins[i],depth)))
    shape.holes.push(new T.Path(outline))
    return new T.ExtrudeGeometry(shape,{depth:1,bevelEnabled:false}).rotateX(-Math.PI/2)
  }
  const coping=course(.84),fascia=course(.62)
  k.local(x,z,1,1,1,()=>{
    for(let i=1;i<=block.levels;i++){
      const y=i*rise
      k.instance(coping,stone,0,y-.108,0,1,.216,1)
      k.instance(fascia,i===block.levels?wood:brick,0,y+.108,0,1,i===block.levels?.35:.172,1)
    }
  },0,zone)
}

// The SMU dining report locates a procurement board on the north side of level one.
// Its precise bay and the vertical screens on the two polygonal wings are estimates.
function diningFace(k,face,roof){
  const {box}=k,{edge,block,length,bays,pitch,rise,door}=face
  const faceted=edge>=4&&edge<=8||edge>=10&&edge<=14
  if(edge===13)diningLantern(k,roof)
  for(let floor=0;floor<block.levels;floor++){
    const y=floor*rise,portal=door!==null&&floor===0
    for(let n=0;n<bays;n++){
      const u=(n+.5)*pitch-length/2
      if(door!==null&&Math.abs(u-door)<8.62)continue
      windowFrame(k,u,y,pitch,rise,false)
      if(faceted){
        for(const s of [-1,1])box(0xb79669,u+s*pitch*.1875,y+rise*.54,.165,.074,rise*.67,.314)
        box(stone,u,y+rise*.21,.151,pitch*.84,.144,.323)
        box(stone,u,y+rise*.898,.277,pitch*.89,.13,.569)
      }
    }
    if(!faceted){
      const gap=portal?8.72:0
      const spans=portal?[[-length/2,door-gap],[door+gap,length/2]]:[[-length/2,length/2]]
      for(const [a,b] of spans){
        const u=(a+b)/2,w=b-a
        box(stone,u,y+rise*.211,.156,w,.134,.322)
        box(wood,u,y+rise*.19,.187,w,.054,.278)
        box(red,u,y+rise*.896,.252,w,.145,.517)
        box(bronze,u,y+rise*.881,.523,w,.043,.062)
      }
    }
    for(let n=0;n<=bays;n++){
      const u=n*pitch-length/2+(n===0?.22:n===bays?-.22:0)
      if(portal&&Math.abs(u-door)<8.62)continue
      if(faceted){
        box(red,u,y+rise/2,.179,.405,rise-.46,.263)
        box(stone,u,y+rise/2,.315,.115,rise-.46,.043)
      }else if(n%2===0||n===bays){
        box(brick,u,y+rise/2,.168,.325,rise-.47,.253)
      }
    }
  }
  if(edge===2){
    box(wood,0,1.78,.166,2.77,1.61,.179)
    box(0x31534e,0,1.614,.252,2.59,1.092,.035)
    k.sign('原材料采购公示栏',0,2.357,.269,2.59,.333,0,true)
    for(let i=-2;i<=2;i++){
      box(0xf5eee0,i*.486,1.63,.279,.418,.72,.021)
      box(red,i*.486,1.887,.292,.302,.037,.012)
      for(let j=0;j<4;j++)box(granite,i*.486,1.75-j*.094,.292,.33,.019,.012,null,false)
    }
  }
}

function facades(k,block,point=null,roof){
  const {ring,levels}=block,dorm=block.type==='dormitory'
  const zone=dorm?courtZone(block):'Taoran_Facades'
  const height=block.height||levels*(dorm?3.32:3.72),rise=height/levels
  const clockwise=T.ShapeUtils.area(ring.map(p=>new T.Vector2(...p)))<0
  const faces=ring.map(([x,z],edge)=>{
    const [u,v]=ring[(edge+1)%ring.length],a=(x+u)/2,b=(z+v)/2
    const yaw=Math.atan2(v-z,u-x)+(clockwise?0:Math.PI),sn=Math.sin(yaw),cs=Math.cos(yaw)
    const length=Math.hypot(u-x,v-z),bays=Math.max(1,Math.round(length/3.65))
    let door=null
    if(block.court&&length>38)door=0
    else if(point){
      const dx=point[0]-a,dz=point[1]-b,along=dx*cs+dz*sn
      if(Math.abs(dz*cs-dx*sn)<.05&&Math.abs(along)<length/2)door=along
    }
    return {a,b,yaw,normal:new T.Vector2(-sn,-cs),block,edge,length,bays,pitch:length/bays,height,rise,door}
  })
  if(!dorm)diningCourses(k,block,faces,rise,zone)
  const detail=dorm?dormFace:diningFace
  for(const face of faces)k.local(face.a,face.b,1,1,1,()=>detail(k,face,roof),face.yaw,zone)
}

const courtZone=b=>[11,30].includes(b.site)?'Chunlin_Dorm_'+b.site:'Residence_Court_'+b.site

function collegePortal(k,site,photo,z){
  const {box,wall}=k,grass=site.id===8
  const wide=grass?3.72:3.97,h=grass?.96:1.08,depth=grass?2.87:2.48
  const plaqueY=grass?4.17:4.05,front=z+depth,jamb=grass?1.81:1.95
  const masonry=portalBrick(),pierFace=brickPanel(2.12,2.74),frame=grass?0x755046:0x873f35
  const head=grass?2.28:2.39,glassZ=front-.32
  const pane=glazing(k)
  pane(0,(head+3.04)/2,glassZ,jamb*2,3.04-head)
  for(const y of [head,3.04])box(frame,0,y,glassZ,2*jamb,.086,.155)
  for(let i=-1;i<=1;i++)box(frame,i*jamb/2,(head+3.04)/2,glassZ,.068,3.04-head,.1)
  for(const s of [-1,1]){
    const u=s*(jamb+1.06)
    box(clay,u,1.96,z+depth/2,2.12,3.92,depth)
    wall(u,z+depth/2,2.12,depth,3.92)
    k.mesh(pierFace,masonry,u,1.73,front+.009,false)
    box(granite,u,.18,z+depth/2,2.18,.36,depth+.08)
    box(stone,u+s*.81,1.89,front,grass?.254:.214,3.76,.19)
    box(stone,s*(jamb+.078),1.7,front-.115,.168,2.78,.415)
    box(stone,u+s*.81,3.72,front,.49,.22,.35)
    box(granite,u+s*.81,.48,front,.38,.24,.34)
    const leaf=jamb-1.34
    box(frame,s*jamb,1.52,glassZ,.12,3.04,.21)
    for(const y of [.13,1.04])box(frame,s*(1.34+leaf/2),y,glassZ,leaf,.08,.12)
    box(frame,s*1.34,head/2,glassZ,.072,head,.11)
    box(0x5f7776,s*(1.34+leaf/2),head/2,glassZ-.03,leaf-.06,head-.13,.04)
    box(bronze,s*1.46,1.31,glassZ+.078,.038,.49,.053)
    for(let i=0;i<3;i++)box(wood,s*(1.99+.22*i),2.99+.19*i,z+depth,.42+.32*i,.16,.45)
    const pier=grass?[173,181,252,319,-7,-6,-3]:[182,95,262,227,-3,-5,-2]
    if(s<0)photoFace(k,photo,`Pier_${site.id}`,[s*(jamb+.735),2.89,front+.031,1.46,1.53],pier)
    const swing=s*1.14,offset=s*1.61
    pane(offset,head/2,front+.263,1.25,head-.13,swing)
    for(const y of [.1,1,head-.055])box(frame,offset,y,front+.263,1.3,.066,.076,[0,swing,0])
    box(frame,s*1.884,head/2,front+.844,.065,head,.089)
    box(bronze,s*1.845,1.23,front+.836,.034,.47,.045)
    const px=s*(grass?4.22:4.7),v=front+.63
    box(grass?0x332e2d:stone,px,.243,v,.82,.49,.82);wall(px,v,.84,.84,1.46)
    for(let i=0;i<15;i++){
      const a=i*2.4,h=.77+i*.069,r=.37*Math.sin(Math.PI*i/17)
      k.beam(0x584833,[px,.43,v],[px+r*Math.cos(a),h,v+r*Math.sin(a)],.035)
      k.blob([0x3e6938,0x61814b,0x2f5038][i%3],px+r*Math.cos(a),h,v+r*Math.sin(a),.35,.32,.38,[0,a,.2])
    }
  }
  const board=grass?[550,234,582,395,14,12,-2]:[574,182,611,346,7,4,-2]
  const label=grass?'博雅书院':'知行书院'
  box(wood,2.48,2.014,front+.104,.543,2.31,.115)
  photoFace(k,photo,label,[2.48,2.014,front+.167,.532,2.28],board)
  if(grass){
    box(wood,-2.57,.993,front+.287,.79,1.986,.28)
    photoFace(k,photo,'Chuncao_Terminal',[-2.57,.993,front+.434,.786,1.977],[180,326,228,468,-11,-10,-3])
  }
  box(clay,0,3.99,z+depth/2,8.21,1.78,depth+.1)
  k.mesh(brickPanel(8.21,1.78),masonry,0,3.99,front+.06,false)
  box(wood,0,3.07,z+depth/2,3.86,.14,depth+.16)
  box(stone,0,3.13,front+.07,2*jamb+.36,.137,.21)
  const overhang=grass?.57:.36
  box(wood,0,4.84,front+.1,8.55,.16,.48)
  box(stone,0,4.98,z+depth/2,8.57,.21,depth+2*overhang)
  box(granite,0,5.108,z+depth/2,8.78,.097,depth+2*overhang+.15)
  box(stone,0,plaqueY,front+.152,wide+.29,h+.214,.197)
  box(0x827970,0,plaqueY,z+depth+.12,wide+.095,h+.08,.26)
  // Rectify the cropped sign face one scanline at a time. Both source photos are 800 x 533.
  const map=paint(768,192,(ctx,w,height)=>{
    const [l,r,tl,tr,bl,br]=grass?[260,518,136,132,204,199]:[270,539,68,63,135,131]
    ctx.filter=grass?'brightness(150%) contrast(127%)':'brightness(194%) contrast(136%)'
    for(let i=0;i<w;i++){
      const t=i/w,top=tl+t*(tr-tl),bottom=bl+t*(br-bl)
      ctx.drawImage(photo,l+t*(r-l),top,(r-l)/w,bottom-top,i,0,1,height)
    }
  })
  const panel=k.mesh(new T.PlaneGeometry(wide,h),new T.MeshStandardMaterial({map,roughness:.72,emissiveMap:map,emissive:0x777777}),0,plaqueY,z+depth+.26,false)
  panel.name='Inscription_'+site.name;panel.userData.source=archive.dorm[1]
}

export function residenceCourt(k,site,roof,height,photo){
  const {block}=site,{inner,outer,half,yaw}=block.court,{x,z}=block.box
  const step=height/block.levels,{box,wall}=k
  facades(k,block)
  k.local(x,z,1,1,1,()=>{
    // North and south ranges each have an open ground-floor passage. The two
    // short returns have unequal dimensions on the plan in several buildings.
    box(0xbfb8aa,0,-.04,0,outer.w,.095,outer.d,null,false)
    for(const s of [-1,1]){
      const edge=s>0?inner.bottom:inner.top,end=s>0?outer.bottom:outer.top
      const v=(edge+end)/2,d=Math.abs(end-edge),w=outer.w/2-half
      for(const sign of [-1,1]){
        const u=sign*(half+w/2)
        wall(u,v,w,d,step)
        box(0xd5cbb7,sign*(half+.045),step/2,v,.16,step,d)
        box(0x855041,sign*half,.4,v,.12,.8,d)
        for(const face of [edge,end]){
          box(clay,sign*(half+.12),step/2,face,.41,step,.59)
          box(granite,sign*(half+.12),.19,face,.48,.38,.67)
        }
      }
      box(stone,0,step-.095,v,half*2,.19,d)
      for(const dz of [-1.75,1.75])box(light,0,step-.224,v+dz,1.1,.083,.17)
      box(wood,0,height+.51,v,outer.w+1.1,.12,d+.9)
      roof(0,height+.64,v+s*.32,outer.w+2.85,d+2.1,2.25,false,true,false,true)
      const bays=Math.round(inner.w/3.6),span=inner.w/bays
      for(let i=0;i<=bays;i++){
        const u=inner.left+i*span
        if(Math.abs(u)<half+.28)continue
        box(red,u,height*.5,edge-s*.73,.24,height,.31)
        box(granite,u,.27,edge-s*.73,.33,.54,.39)
        wall(u,edge-s*.73,.33,.39,step)
      }
      for(let f=1;f<block.levels;f++){
        const y=f*step
        box(stone,inner.x,y,edge-s*.56,inner.w,.19,1.21)
        box(0xc9bba6,inner.x,y+.48,edge-s*1.05,inner.w,.78,.15)
        box(wood,inner.x,y+.94,edge-s*1.05,inner.w,.115,.2)
        for(let j=0;j<bays;j++){
          const u=inner.left+(j+.5)*span
          box(0x744936,u-.81,y+1.17,edge-s*.08,1.02,2.34,.19)
          box(0x3a5455,u-.81,y+1.81,edge-s*.19,.7,.73,.048)
        }
      }
      const ix=s>0?inner.right:inner.left,ox=s>0?outer.right:outer.left
      const u=(ix+ox)/2,spanX=Math.abs(ox-ix)
      wall(u,inner.z,spanX,inner.d,step)
      roof(u,height+.65,inner.z,spanX+1.35,inner.d+1.6,1.66,false,true)
      const bed=Math.abs(ix)-5.2,px=s*(3.38+bed/2)
      box(granite,px,.19,inner.z,bed,.38,1.82);wall(px,inner.z,bed,1.82,.73)
      box(0x647b44,px,.43,inner.z,bed-.19,.19,1.56)
      for(let i=0;i<Math.floor(bed/.74);i++)k.blob(i%3?0x527742:0x779447,px-bed/2+.5+i*.74,.63,inner.z,.59,.42,.67,[.24,i,.16])
    }
  },yaw,courtZone(block))
  if(photo&&site.id!==11)k.local(...site.link.point,1,1,1,()=>{
    collegePortal(k,site,photo,site.link.depth/2-(site.id===8?2.87:2.48))
  },site.link.yaw,site.id===8?'CollegeGate_Chuncao':'CollegeGate_Chunhui')
}

// The short return between blocks is a through gate. Only its footprint is
// measured on the plan. Keep the sightline open beneath the covered link.
export function residencePorticoes(k,roof){
  const {box,wall,mesh}=k
  for(const link of residenceLinks){
    if(link.site===11)continue
    const {north,length,depth,point,yaw}=link,grass=north===8,plain=!link.face
    k.building?.(link.site??north)
    const mat=portalBrick(),end=length/2,half=depth/2,opening=plain?2.15:grass?1.81:north===12?1.95:2.04
    k.local(...point,1,1,1,()=>{
      paving(k,plain?5.1:8.6,-half-1,half+1.7)
      const top=plain?4.1:north===9?5.33:5.19
      box(wood,0,top-.38,0,length,.39,depth+.29)
      box(stone,0,top-.09,0,length,.19,depth+.53)
      for(const sign of [-1,1]){
        const halfWidth=(end-opening)/2,u=sign*(opening+halfWidth)
        wall(u,0,halfWidth*2,depth,top)
        const inset=north===9?1.18:0
        box(clay,u,1.88,-inset/2,halfWidth*2,3.76,depth-.58-inset)
        box(granite,u,.25,-inset/2,halfWidth*2,.5,depth-.16-inset)
        box(wood,u,3.88,-inset/2,halfWidth*2,.3,depth-.34-inset)
        box(stone,sign*(opening+.07),1.84,-inset/2,.14,3.68,depth-.12-inset)
        if(inset)box(clay,sign*(end+9.82)/2,1.88,half-inset*.5-.35,end-9.82,3.76,inset)
        for(const face of [-1,1]){
          const edge=face*(half-.28),start=face===1&&!plain?(north===9?10:4.18):opening
          const width=end-start,bays=Math.max(1,Math.round(width/3.4)),bay=width/bays
          mesh(brickPanel(width,3.19),mat,sign*(start+width*.5),2.03,edge).rotateY(face>0?0:Math.PI)
          for(let i=0;i<bays;i++){
            const x=sign*(start+(i+.5)*bay)
            box(wood,x,2.12,edge+face*.068,bay-.65,2.03,.103)
            box(0x496466,x,2.12,edge+face*.13,bay-.82,1.88,.04)
            for(let j=-1;j<=1;j++)box(metal,x+j*(bay-.74)/4,2.1,edge+face*.17,.043,1.92,.09)
            box(metal,x,2.62,edge+face*.18,bay-.71,.06,.11)
            box(stone,x,1.05,edge+face*.18,bay-.45,.115,.47)
            box(stone,x+sign*(bay-.28)/2,2.05,edge+face*.16,.24,3.72,.42)
          }
          if(!plain){
            box(clay,u,4.37,face*(half-.1),halfWidth*2,.96,.53)
            box(stone,u,4.02,face*half,halfWidth*2,.15,.64)
          }
        }
      }
      const level=plain?3.69:north===9?3.72:3.03
      box(wood,0,level+.065,0,opening*2,.13,depth)
      wall(0,0,opening*2,depth,top-level,level)
      for(const d of [-2.3,-.7,.9])box(light,0,level-.04,d,1.02,.08,.19)
      if(!plain){
        box(clay,0,(top+level)/2,-half+.24,opening*2,top-level,.48)
        for(const s of [-1,1])for(let i=0;i<3;i++){
          const x=s*(opening-.12-i*.13)
          box(wood,x,level-.55+i*.21,-half-.08,.36+i*.24,.21,.43)
        }
      }else roof(0,top,0,length+.4,depth+.83,1.04,false,true)
    },yaw,`CollegeGate_Link_${north}`)
  }
  k.building?.(null)
}

export function lifeEntrance(k,site,roof,photo){
  if(site.id===11){
    k.local(...(site.link?.point||site.point),1,1,1,()=>chunlin(k,photo),site.yaw,'Chunlin_EastGate')
  }else if(site.id===24){
    k.local(...site.point,1,1,1,()=>{
      ruyiPorch(k)
      plaque(k,'如意坊',0,4.982,3.617,3.22,.611)
    },site.yaw,'Ruyi_SouthGate')
  }else if(site.id===14){
    facades(k,site.block,site.point,roof)
    k.local(...site.point,1,1,1,()=>taoran(k,roof),site.yaw,'Taoran_SouthGate')
  }
}
