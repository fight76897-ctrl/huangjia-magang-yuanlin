import * as T from 'three'
import {paint} from '../../shared/utils/draw.js'
import {tower,towerAzimuth,towerBase,culture,flagBase,stadium,trackEdge,standApron,stands,clinicCrossing,crossingYaw,clinicDoor} from '../map/layout.js'
import {trackFence} from './track-fence.js'
import {flagSquare,towerApron} from '../map/official-plan.js'
import {brickSurface,patina,photoFace} from '../../shared/materials/photo-surfaces.js'
import {courtLantern,courtOrnaments} from './court-ornaments.js'

const pi=Math.PI,stone=0xc7bfb1,pale=0xe3dacb,maroon=0x844131,sill=0x716e66

function paving(stonework){
  const tile=paint(1024,1024,(c,w,h)=>{
    const width=stonework?128:64
    c.fillStyle=stonework?'#817e78':'#676b6c';c.fillRect(0,0,w,h)
    for(let j=0;j<16;j++)for(let i=0;i<w/width;i++){
      const v=(stonework?169:186)+Math.round(6*Math.sin(i*83+j*133)+4*Math.cos(i*j*92))
      c.fillStyle=stonework?`rgb(${v+7},${v+3},${v-5})`:`rgb(${v-3},${v},${v+1})`
      c.fillRect(i*width,j*64,width-1.3,62.7)
      c.fillStyle='#fff3';c.fillRect(i*width,j*64,width-2,1)
    }
    const pixels=c.getImageData(0,0,w,h)
    for(let i=0;i<pixels.data.length;i+=4){
      const delta=((Math.imul(i>>>2,1597334677)>>>26)-32)*.48
      for(let j=0;j<3;j++)pixels.data[i+j]+=delta
    }
    c.putImageData(pixels,0,0)
    if(!stonework)patina(c,'stone',10)
  })
  tile.wrapS=tile.wrapT=T.RepeatWrapping
  return new T.MeshStandardMaterial({map:tile,roughness:.8})
}

export function towerCourt(k,roof,photo){
  const {box,cyl,orb,wall,instance}=k
  const centre=towerBase.local(...culture)[1]
  const square=paving(false),surround=square.clone()
  surround.color.set(0xe6e6e6)
  const oct=new T.CylinderGeometry(1,1,1,8,1,false,pi/8)
  function pave(g,mat,h,name){
    const {position:p,uv}=g.attributes
    for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)/8.96,(p.getZ(i)-(mat===square?0:centre))/8.96)
    k.mesh(g,mat,0,h,0,false).name=name
  }

  function plaza(){
    // 07 d shows square joints. In the 980 px f face the bands cross the
    // centreline at y ~567, 586 and 646. Scale the apothems from their depths.
    pave(new T.PlaneGeometry(38.8,38.8).rotateX(-pi/2),square,.003,'CultureSquare_11456207124')
    const polished=new T.MeshStandardMaterial({color:0x3e494d,roughness:.31,polygonOffset:true,polygonOffsetFactor:-1})
    for(const [radius,w,n] of [[11.2,.38,8],[8.96,.39,8],[5.6,.36,128]]){
      const scale=n===8?1/Math.cos(pi/8):1
      const g=new T.RingGeometry((radius-w/2)*scale,(radius+w/2)*scale,n,1,pi/8).rotateX(-pi/2)
      k.mesh(g,polished,0,.009,0,false).name='Culture paving band'
    }
    // The striped thresholds occur at the three exits opposite and beside the hall.
    for(const s of [-1,1])for(const u of [2.24,3.36]){
      box(0x414e4e,s*u,.006,18.12,.4,.007,2.56,null,false)
      for(const side of [-1,1])box(0x414e4e,side*18.12,.006,s*u,2.56,.007,.4,null,false)
    }
  }

  function lowerHall(){
    const {front,end,rise,steps,podium}=towerBase,landing=steps*rise,tread=(end-front)/steps
    const brick=brickSurface(0x575456)
    instance(oct,0x998f82,0,podium/2,-.68,10.61,podium,10.61)
    wall(0,0,15.34,15.34,podium)
    // 07 shows two opposing slopes. The outer cheek sits in front of the
    // taller return, with a separate coping along each exposed silhouette.
    function cheek(side,profile,back,face){
      const outline=[[profile.at(-1)[0],0],[profile[0][0],0],...profile]
      const shape=new T.Shape(outline.map(([u,y])=>new T.Vector2(side*u,y)))
      const g=new T.ExtrudeGeometry(shape,{depth:face-back,bevelEnabled:false})
      const {position:p,normal:n,uv}=g.attributes
      for(let i=0;i<p.count;i++){
        const u=Math.abs(n.getZ(i))>.7?p.getX(i):p.getZ(i)
        uv.setXY(i,u/4.12,(Math.abs(n.getY(i))>.7?p.getX(i):p.getY(i))/4.12)
      }
      k.mesh(g,brick,0,0,back).name='Lingyun brick return'
      for(let i=1;i<profile.length;i++){
        const [a,h]=profile[i-1],[b,y]=profile[i]
        k.beam(0x777471,[side*a,h,face],[side*b,y,face],.105,true)
      }
    }
    for(const s of [-1,1]){
      cheek(s,[[11.64,2.85],[8.65,2.85],[4.03,podium],[3.13,podium]],3,front-.72)
      cheek(s,[[11.64,3.36],[9.08,3.36],[3.97,1.98]],front-.72,front)
      wall(s*7.385,(front+3)/2,8.51,front-3,podium)
      box(0xc4c2b9,s*3.55,podium/2,front-.39,.84,podium,.83)
      box(0x743226,2.84*s,landing+1.38,12.92,.53,2.76,.55);wall(2.84*s,12.92,.53,.55,4.2)
      for(let j=0;j<steps;j++){
        const h=rise*(j+1),z=end-(j+.5)*tread
        box(0x626b6d,s*3.98,h/2+.13,z,.47,h+.26,tread)
      }
      const slope=Math.atan2(landing,end-front),run=Math.hypot(landing,end-front)
      box(0x697375,s*3.98,landing/2+.29,(end+front)/2,.48,.32,run,[slope,0,0])
      box(0xaab1af,s*3.98,landing/2+.47,(end+front)/2,.53,.075,run,[slope,0,0])
      wall(s*3.99,(end+front)/2,.62,end-front,landing+.61)
      for(const j of [0,steps-1]){
        const y=rise*(j+1)+.61,z=j===0?end-.305:front+.305,u=s*3.98
        box(0x626b6d,u,y/2,z,.57,y,.59)
        courtLantern(k,u,y+.06,z)
      }
    }
    for(let j=0;j<steps;j++){
      const h=rise*(j+1),z=end-(j+.5)*tread
      box(0x646a6c,0,(h-.03)/2,z,7.5,h-.03,tread)
      box(0xb3b6b4,0,h-.015,z+.008,7.5,.03,tread+.016)
      box(0x42484a,0,h-.047,z+tread/2,7.5,.018,.013)
      for(let i=-6;i<=6;i++){
        box(0x474c4e,.55*i,h-rise/2,z+tread/2,.013,rise-.004,.008,null,false)
        box(0x737a7a,.55*i,h,z,.012,.002,tread-.012,null,false)
      }
    }
    box(stone,0,landing/2,(front+9)/2,6.26,landing,front-9)
    box(0x492e29,0,2.31,9.04,6.27,4.62,.45);wall(0,9.04,6.27,.45,4.62)
    photoFace(k,photo,'Lingyun_Glass',[0,landing+1.17,9.28,4.76,2.34],[872,744,1043,829])
    for(let i=-2;i<=2;i++)box(0x544a42,i*1.19,landing+1.17,9.32,.064,2.34,.095)
    box(0x959791,0,landing+1.04,9.36,4.76,.047,.052)
    for(const u of [-1.19,0,1.19])for(const s of [-1,1])cyl(0xb4b3a6,u+s*.086,landing+1.01,9.42,.019,.64)
    box(0x472821,0,4.15,11.14,6.44,.72,4.4)
    roof(0,4.64,13.21,8.58,5.64,.93,true,true,false,true)
    photoFace(k,photo,'Lingyun_Plaque',[0,4.18,13.355,2.84,.651],[905,701,1013,727])
  }

  // The orange outline includes the two returns and the projecting approach. Keep
  // it flush where the path from Hongqiao crosses the west return. See Tower-evidence.md.
  function apron(){
    const outline=towerApron.map(([x,z])=>towerBase.local(x,z))
    const g=new T.ShapeGeometry(new T.Shape(outline.map(([u,v])=>new T.Vector2(u,-v)))).rotateX(-pi/2)
    pave(g,surround,.009,'Lingyun terrace - SMU 2019')
    outline.forEach(([u,v],i)=>{
      const [a,b]=outline[(i+1)%outline.length],len=Math.hypot(a-u,b-v),yaw=Math.atan2(v-b,a-u)
      // The plan traces a projection under the entry. The visible stone joint
      // runs parallel to the bottom tread in 07, not around that projection.
      if(Math.max(v,b)>towerBase.end)return
      for(const [inset,w,c] of [[.126,.25,0xd4d0c5],[.298,.068,0x78766d]]){
        box(c,(u+a)/2+Math.sin(yaw)*inset,.012,(v+b)/2+Math.cos(yaw)*inset,len+.04,.01,w,[0,yaw,0],false)
      }
    })
    const start=towerBase.end,end=centre-19.4
    box(0x414e4e,0,.012,start+.25,8.56,.01,.16,null,false)
    const join=new T.PlaneGeometry(26.4,end-start).rotateX(-pi/2).translate(0,0,(start+end)/2)
    pave(join,surround,.002,'Lingyun stair apron')
  }

  function plinth(){
    // Top faces must agree with the four discontinuities in layout.ground().
    for(let step=0;step<4;step++){
      const top=(step+1)*.144,r=10.58-step*.37
      instance(oct,0xa59d91,0,top-.094,0,r-.024,.1,r-.024)
      instance(oct,0x787369,0,top-.041,0,r-.017,.014,r-.017)
      instance(oct,0xd9d5c9,0,top-.017,0,r,.034,r)
      for(let j=0;j<8;j++){
        const a=j*pi/4,c=Math.cos(a),s=Math.sin(a),d=(r-.185)*Math.cos(pi/8)
        for(let i=-2;i<=2;i++){
          const u=i*r*Math.sin(pi/8)/3
          box(0x928b80,u*c+d*s,top+.001,d*c-u*s,.014,.003,.335,[0,a,0],false)
        }
      }
    }
  }

  function balustrade(){
    // One pierced stone panel shared by all bays, with one collider per uninterrupted run.
    const shape=new T.Shape().moveTo(-.5,-.25).lineTo(.5,-.25).lineTo(.5,.25).lineTo(-.5,.25)
    for(const u of [-.307,0,.307]){
      shape.holes.push(new T.Path(Array.from({length:8},(_,j)=>{
        const a=pi/8+j*pi/4
        return new T.Vector2(u+.134*Math.cos(a),.19*Math.sin(a))
      })))
    }
    const panel=new T.ExtrudeGeometry(shape,{depth:.09,bevelEnabled:false}).translate(0,0,-.045)
    const cap=new T.LatheGeometry([[0,0],[.118,0],[.118,.056],[.079,.075],[.106,.135],[.077,.193],[0,.221]].map(([r,h])=>new T.Vector2(r,h)),8)
    const half=9.18*Math.sin(pi/8),depth=9.18*Math.cos(pi/8)
    for(let j=0;j<8;j++){
      const a=j*pi/4,c=Math.cos(a),s=Math.sin(a),rot=[0,a,0]
      const pt=(u,h)=>[u*c+depth*s,h,depth*c-u*s]
      function post(u){
        box(stone,...pt(u,.666),.31,.18,.31,rot)
        box(pale,...pt(u,1.128),.208,.77,.208,rot)
        box(stone,...pt(u,1.512),.267,.075,.267,rot)
        instance(cap,0xd4cabb,...pt(u,1.549),1,1,1)
      }
      const runs=j%4===0?[[-half,-2.12,1],[2.12,half,1]]:[[-half,half,4]]
      for(const [l,r,n] of runs){
        const mid=(l+r)/2,span=(r-l)/n
        for(const [y,h,d,color] of [[.682,.12,.197,stone],[.788,.092,.143,pale],[1.36,.085,.148,stone],[1.44,.081,.2,pale]]){
          box(color,...pt(mid,y),r-l,h,d,rot)
        }
        for(let i=0;i<n;i++){
          post(l+i*span)
          instance(panel,0xd6cec0,...pt(l+(i+.5)*span,1.078),span-.19,1,1,rot)
        }
        if(r<half)post(r)
        const [u,,v]=pt(mid,0)
        wall(u,v,r-l,.21,1.51,0,a)
      }
    }
  }

  function porch(s){
    // Recess the dark doorway behind the red columns and keep the plaque below the first eave.
    const timber=0x672c22,red=0x9d3927,bronze=0xaf814b
    box(0x382d2a,0,1.975,5.73*s,4.54,2.8,.18)
    box(0x293538,0,1.81,5.84*s,4.03,2.06,.065)
    box(stone,0,.83,5.935*s,4.28,.11,.32)
    for(let i=-2;i<=2;i++)box(timber,i,1.84,5.92*s,.076,2.01,.108)
    for(const y of [.99,2.49,2.82])box(timber,0,y,5.93*s,4.14,.084,.109)
    for(let i=-7;i<=7;i++)if(i%4)box(0x865239,i*.25,2.65,5.935*s,.026,.28,.055)
    for(const side of [-1,1]){
      const u=side*2.59
      cyl(bronze,side*.135,1.65,6.02*s,.023,.52)
      for(const y of [1.43,1.87])box(bronze,side*.135,y,5.99*s,.04,.04,.1)
      box(stone,u,.673,7.52*s,.575,.194,.575)
      for(const [y,r,h,color] of [[.824,.29,.116,pale],[.915,.247,.084,stone],[1.976,.211,2.05,red],[3.003,.25,.086,timber]]){
        cyl(color,u,y,7.52*s,r,h)
      }
      box(timber,u,3.08,7.02*s,.54,.144,1.91)
      box(red,u,3.191,7.57*s,1.07,.11,.55)
      wall(u,7.52*s,.45,.45,3.09)
    }
    box(timber,0,3.205,7.54*s,6.12,.255,.41)
    box(0xd4c8ae,0,3.344,7.56*s,6.21,.052,.45)
    if(s<0){
      box(0x482e27,0,3.027,7.77*s,2.39,.643,.151)
      k.sign('凌云塔',0,3.025,7.855*s,2.27,.536,pi)
    }
    wall(0,5.79*s,4.46,.25,3.21)
  }

  function porchReturns(){
    // Follow the existing first-storey column ring in architecture.tower().
    // The pale band is visible in lingyun-075. Its side returns are inferred.
    const radius=8.2*.83,depth=radius*Math.cos(pi/8),half=radius*Math.sin(pi/8)
    for(let j=0;j<8;j++){
      const a=j*pi/4,c=Math.cos(a),s=Math.sin(a),rot=[0,a,0]
      const at=(u,y,d)=>[u*c+d*s,y,d*c-u*s]
      const corner=[0,a+pi/8,0]
      box(stone,...at(half,.867,depth),.43,.19,.43,corner)
      box(maroon,...at(half,3.015,depth),.65,.16,.47,corner)
      if(j%4===0)continue
      box(0x672c22,...at(0,3.17,depth),2*half,.22,.37,rot)
      box(pale,...at(0,3.317,depth),2*half+.15,.074,.51,rot)
      box(stone,...at(0,1.126,5.83),3.04,.13,.43,rot)
      for(const side of [-1,1])box(maroon,...at(side*1.38,2.13,5.81),.165,2.1,.32,rot)
    }
  }

  function fallenFlowers(){
    // Match the three golden trees retained by the path exclusions in landscape.gardens().
    const flower=new T.ShapeGeometry(new T.Shape(Array.from({length:10},(_,i)=>{
      const a=i*pi/5,r=i%2?.57:1
      return new T.Vector2(Math.sin(a)*r,Math.cos(a)*r)
    }))).rotateX(-pi/2)
    for(const i of [3,7,8]){
      const a=i*.42+.4,x=21*Math.cos(a),z=23*Math.sin(a)
      for(let j=0;j<28;j++){
        const theta=a+j*2.4,d=.35+1.64*Math.sqrt(j/28),r=.046+.023*Math.sin(j*13)
        instance(flower,j%3?0xf6c244:0xffde72,x+d*Math.cos(theta),-.057,z+d*Math.sin(theta),r,1,r,[0,theta,0],false)
      }
    }
  }

  k.local(...clinicCrossing,1,1,1,()=>{
    for(let i=-5;i<=5;i++)box(0xeee9d8,0,.007,i*.78,4.82,.016,.39,null,false)
    for(const side of [-1,1]){
      box(pale,side*3.46,.009,0,.31,.02,4.28,null,false)
      for(let j=-2;j<=2;j++)box(0xd7ac56,j*.92,.015,side*5.08,.88,.029,.52,null,false)
    }
  },crossingYaw,'Zhujiang_ClinicCrossing')
  k.local(...clinicDoor,1,1,1,()=>{
    for(const side of [-1,1])for(const d of [9,14,19]){
      k.scenery?.('bollard')
      const x=side*8.2
      cyl(0x797975,x,.33,d,.14,.66);cyl(0xe6e0d6,x,.55,d,.147,.085);wall(x,d,.3,.3,.69)
      k.scenery?.(null)
    }
  },0,'Yishui_Clinic')
  k.local(...culture,1,1,1,plaza,pi+towerAzimuth,'Lingyun_Platform')
  k.local(...tower,1,1,1,fallenFlowers,0,'Lingyun_Platform')
  k.building?.(22)
  k.local(...tower,1,1,1,()=>{
    apron();lowerHall();courtOrnaments(k,photo,centre)
  },pi+towerAzimuth,'Lingyun_Platform')
  k.local(...tower,1,1,1,()=>{
    plinth();balustrade();porch(1);porch(-1);porchReturns()
  },pi+towerAzimuth,'Lingyun_Upper',towerBase.podium)
  k.building?.(null)
}

function grandstand(k,stand,number){
  k.building?.('annex:stand'+number)
  const {depth,length,rows,step,blocks,section,yaw}=stand
  const half=length/2,front=-depth/2,back=depth/2
  k.local(stand.x,stand.z,1,1,1,()=>{
    const {box,wall,beam,cyl}=k
    wall(back-.29,0,.58,length,6.1)
    for(const s of [-1,1]){
      wall(0,s*(half-.09),depth,.18,6.1)
      box(0x718481,back-2.21,5.6,s*(half-.1),4.28,.095,.096)
      beam(0x718481,[front+.25,1.23,s*(half-.09)],[back-4.46,5.6,s*(half-.09)],.071)
    }
    for(const h of [4.86,5.54])box(0x657573,back-.46,h,0,.085,.083,length)
    box(0xa09c90,0,.09,0,depth,.26,length)
    const rearWidth=depth-stand.rearStart
    box(0xb35239,back-rearWidth/2,2.28,0,rearWidth,4.56,length)
    box(stone,back-rearWidth/2,4.59,0,rearWidth,.06,length)
    const bays=Math.round(length/8.1),span=length/bays
    for(let i=0;i<bays;i++){
      const z=-half+(i+.5)*span
      box(0x365463,back+.02,2.57,z,.13,1.25,span-.68)
      for(let j=-2;j<=2;j++)box(pale,back+.11,2.57,z+j*span/6,.11,1.3,.068)
    }
    for(let i=0;i<=bays;i++){
      const z=-half+.16+(length-.32)*i/bays
      box(0xa04e38,back-.36,4.32,z,.52,8.64,.4)
      beam(0x758483,[back-.36,6.5,z],[front+2.15,8.07,z],.16,true)
      beam(0x7e8788,[back-.36,8.62,z],[front+1.1,8.12,z],.21,true)
      for(let j=0;j<5;j++)box(0x8c9893,back-1.5-j*2.15,7.65+j*.052,z,.086,1.64-j*.236,.075)
    }
    for(let i=0;i<rows;i++){
      const x=front+1.09+i*step,y=.69+i*.422
      for(let j=0;j<blocks;j++){
        const mid=-half+section*(j+.5)
        box(i%2?stone:0xbebcb5,x,y*.5,mid,step+.004,y,section-1.72)
        box(pale,x-step*.47,y,mid,.086,.07,section-1.72)
        if(!i)wall(front+.545+rows*step/2,mid,rows*step,section-1.72,5.02)
        const seats=Math.floor((section-1.68)/.54)
        for(let seat=0;seat<seats;seat++){
          const z=mid+(seat-(seats-1)/2)*.54
          const hue=i===4?0xd8b473:[0x287365,0x377d76,0x306679][(j+number)%3]
          box(hue,x-.01,y+.127,z,.47,.109,.489)
          box(hue,x+.21,y+.313,z,.076,.396,.482,[0,0,-.11])
        }
        for(const side of [-1,1])for(const q of [-1,1]){
          const top=q<0?y-.211:y,v=mid+side*(section/2-.43)
          box(0xd2c9b8,x+q*step/4,top/2,v,step/2+.003,top,.86)
          box(0xe6be74,x+(q-1)*step/4+.045,top+.006,v,.074,.012,.86)
        }
      }
    }
    for(let i=0;i<=blocks;i++){
      const z=-half+i*section+(i===blocks?-.8:.8)
      beam(0x7e8784,[front+.58,1.49,z],[front+11.33,5.53,z],.042)
      for(let j=0;j<5;j++)cyl(0x919c99,front+1.1+j*2.68,1.24+j*1.03,z,.046,.92)
    }
    box(0x8b4733,0,8.49,0,depth-.76,.22,length+.47,[0,0,.037])
    box(0xc1c4be,0,8.66,0,depth-.65,.15,length+.56,[0,0,.037])
    wall(0,0,depth-.65,length+.56,.46,8.32)
    box(0x724534,front+.37,8.16,0,.25,.44,length+.6)
    for(let i=0;i<length;i+=1.2)box(0xd1d4cb,0,8.76,i-half,depth-.6,.06,.052,[0,0,.037])
  },yaw,'Stand_'+number)
  k.building?.(null)
}

function paveStands(k,stonework){
  const {edge,end}=standApron,L=stadium.halfStraight
  // Follow the red run-off around both bends without painting over lane 8.
  const outline=new T.Shape()
  outline.moveTo(edge,end);outline.lineTo(edge,-end)
  for(const side of [1,-1])for(let i=0;i<=32;i++){
    const v=side*(L+(end-L)*(side>0?1-i/32:i/32))
    outline.lineTo(trackEdge(v)-.035,-v)
  }
  const g=new T.ShapeGeometry(outline).rotateX(-pi/2),{uv,position:p}=g.attributes
  for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)/10,-p.getZ(i)/10)
  g.rotateY(-stadium.yaw)
  k.mesh(g,stonework,stadium.x,-.019,stadium.z,false).name='Athletics_StandApron'
}

export function trackBoundary(k,stonework=paving(true)){
  stands.forEach((stand,i)=>grandstand(k,stand,i+1))
  paveStands(k,stonework)
  const {halfStraight:L,radius:R}=stadium
  trackFence(k)
  const pipe=0xc2cccb
  k.local(stadium.x,stadium.z,1,1,1,()=>{
    const {box,wall,cyl}=k
    for(const s of [-1,1]){
      for(const sign of [-1,1]){
        const u=s<0?-R-2.25:R-1.8,v=sign*(s<0?L-6.7:standApron.end+1.5)
        k.scenery?.('floodlight')
        cyl(pipe,u,8.32,v,.15,16.64);wall(u,v,.44,.44,16.9)
        for(const y of [16.1,16.91])for(let i=-2;i<=2;i++){
          box(0x3e4744,u,y,v+i*.7,.21,.72,.65,[0,0,-s*.34])
          box(0xe4e4d7,u-s*.104,y-.04,v+i*.7,.044,.58,.56,[0,0,-s*.34])
        }
        k.scenery?.(null)
      }
    }
  },stadium.yaw,'Athletics_Fence')
  const scale=14,extent=stadium.radius+.05
  const track=paint(Math.round(extent*2*scale),Math.round((extent+L)*2*scale),(c,w,h)=>{
    c.translate(w/2,h/2);c.scale(scale,scale)
    c.fillStyle='#698b55';c.fillRect(-extent,-extent-L,extent*2,2*(extent+L))
    const lap=r=>{
      c.beginPath();c.arc(0,-L,r,pi,2*pi);c.arc(0,L,r,0,pi);c.closePath()
    }
    lap(stadium.runoff);c.fillStyle='#ad4b3a';c.fill()
    for(let i=0;i<8;i+=2){lap(36.5+(i+.5)*1.22);c.strokeStyle='#ba5946';c.lineWidth=1.22;c.stroke()}
    lap(36.5);c.fillStyle='#588865';c.fill()
    c.strokeStyle='#f7e7d5';c.lineWidth=.084
    for(let lane=0;lane<=8;lane++){lap(36.5+lane*1.22);c.stroke()}
    c.font='bold 1.18px Arial';c.fillStyle='#fffaf3';c.textAlign='center'
    for(let n=0;n<8;n++){
      const x=36.5+1.22*n
      c.fillRect(x,L-2-n*3.78,1.22,.1);c.fillText(String(n+1),x+.61,L-.49-n*3.78)
      for(let j=0;j<5;j++)c.fillRect(x,-36+16*j,.48,.095)
    }
    c.fillRect(36.5,-L,9.77,.11)
    for(const s of [-1,1]){
      c.fillStyle='#e6d9b6';c.fillRect(s*41.38-4.88,-L-1.12,9.76,.12)
      for(let lane=0;lane<8;lane++){
        const x=s*(37.11+lane*1.22)
        c.fillStyle='#fffcf2';c.fillText(String(lane+1),x,-L-1.62)
        for(const v of [-23,21]){
          c.fillStyle=v<0?'#ffcf53':'#aed9df';c.beginPath();c.moveTo(x-.32,v);c.lineTo(x+.32,v);c.lineTo(x,v+.8*s);c.fill()
        }
      }
    }
  })
  const g=new T.PlaneGeometry(extent*2,2*(extent+L)).rotateX(-pi/2).rotateY(-stadium.yaw)
  k.mesh(g,new T.MeshStandardMaterial({map:track,roughness:.96}),stadium.x,-.04,stadium.z,false).name='Athletics_1580045776'
}

// Only the ground-floor use is documented. Fit the inferred upper returns
// to the registered wall edges and the window pitch of blockShell().
function clinicReturns(k,site,h){
  const {ring,box:centre,levels}=site.block,step=h/levels
  ring.forEach(([x,z],i)=>{
    const [u,v]=ring[(i+1)%ring.length],cx=(u+x)/2,cz=(v+z)/2
    let yaw=Math.atan2(v-z,u-x)
    if((cz-centre.z)*Math.cos(yaw)<(cx-centre.x)*Math.sin(yaw))yaw+=pi
    const facing=Math.cos(yaw-site.yaw)
    if(facing>.99)return
    const len=Math.hypot(u-x,v-z),n=Math.max(1,Math.round(len/3.65)),pitch=len/n
    const rear=facing<-.99,bays=rear?Math.max(1,n-4):(n%2||2),span=bays*pitch
    k.local(cx,cz,1,1,1,()=>{
      const {box}=k,depth=rear?1.06:.67
      for(const s of [-1,1]){
        box(maroon,s*span/2,(h+step)/2,depth/2,.43,h-step,depth+.42)
        box(0xa44b34,s*(len/2-.22),(h+step)/2,.21,.6,h-step,.74)
      }
      box(pale,0,h-.11,.49,len+.36,.24,1.17)
      for(let j=1;j<levels;j++){
        const y=j*step
        box(pale,0,y,depth/2,span+.56,.22,depth+.56)
        if(rear){
          box(0xa44b34,0,y+.36,depth,span,.52,.18)
          box(stone,0,y+.66,depth,span,.09,.25)
          box(sill,0,y+1.02,depth,span,.08,.095)
          for(let t=1;t<2*bays;t++)box(sill,(t-bays)*pitch/2,y+.84,depth,.05,.34,.06)
        }else{
          // The central stack is framed separately from the two window runs.
          for(const s of [-1,1])box(stone,s*(len+span)/4,y+.74,.32,(len-span)/2,.13,.77)
          for(let t=-1;t<=1;t++)box(sill,t*span/4,y+step/2,depth,.09,step-.22,.23)
        }
      }
    },yaw,'Yishui_Clinic')
  })
}

export function clinicFront(k,site,h){
  const {point:[x,z],yaw}=site
  clinicReturns(k,site,h)
  k.local(x,z,1,1,1,()=>{
    const {box,wall,cyl}=k,step=h/site.block.levels,pitch=3.78,span=9*pitch
    for(let i=-4;i<=4;i++){
      const u=i*pitch
      box(0x85523b,u,1.82,.22,3.76,3.62,.35)
      const door=Math.abs(i)<2
      box(0x435f60,u,door?1.62:1.97,.447,3.57,door?3.23:2.32,.145)
      for(let j=-1;j<=1;j++)box(0x7e8580,u+j*.88,1.92,.54,.046,2.66,.051)
      box(0x91978e,u,2.62,.56,3.62,.057,.047)
      if(!door)box(stone,u,.45,.56,3.76,.89,.7)
      if(door)for(const s of [-1,1])cyl(0xd6d5ca,u+s*.13,1.27,.637,.028,.84)
    }
    for(let i=0;i<=9;i++){
      const end=i===0||i===9
      box(0xa44b34,i*pitch-span/2,(h+step)/2,end?.66:1.22,end?.42:.27,h-step,end?1.5:.32)
    }
    for(let j=1;j<site.block.levels;j++){
      const y=j*step
      box(pale,0,y,.65,span+.48,.2,1.53)
      box(0x9d4935,0,y+1.03,1.31,span,.083,.124)
      box(stone,0,y+.29,1.31,span,.38,.18)
      for(let i=0;i<9;i++)for(let t=1;t<=8;t++)box(sill,(i+t/9)*pitch-span/2,y+.74,1.305,.05,.54,.061)
    }
    box(pale,0,h-.11,.69,span+.54,.24,1.6)
    box(maroon,0,h-.52,1.44,5.12,1.1,.18)
    for(const s of [-1,1])for(const u of [3.71,7.5]){
      box(stone,s*u,1.93,3.59,.59,3.86,.58);wall(s*u,3.59,.59,.58,4)
      box(sill,s*u,.32,3.59,.65,.65,.67)
      box(pale,s*u,3.65,3.59,.85,.23,.86)
    }
    box(0x6b5045,0,3.91,2.23,16.69,.32,4.82)
    box(pale,0,4.15,2.28,17.17,.24,4.97)
    box(0xecece3,0,3.64,4.72,11.37,1.04,.18)
    for(const s of [-1,1])box(maroon,s*6.97,3.78,4.65,2.57,.48,.21)
    k.sign('顺德校区门诊部',0,3.67,4.83,8.14,.95,0,true)
    for(const s of [-1,1]){
      box(stone,s*9.57,.24,3.15,3.36,.48,1.41);wall(s*9.57,3.15,3.36,1.41,.88)
      for(let n=-6;n<=6;n++)k.blob(n%2?0x578055:0x628a44,s*9.57+n*.23,.71,3.15,.37,.41,.64,[0,n,0])
    }
    k.sign('倚水居',0,h-.52,1.56,4.9,.98)
  },yaw,'Yishui_Clinic')
}

export function flagCourt(k){
  const {x,z}=flagBase
  const outline=new T.Shape(flagSquare.map(([a,b])=>new T.Vector2(a,-b)))
  const g=new T.ShapeGeometry(outline).rotateX(-pi/2),{position:p,uv}=g.attributes
  for(let i=0;i<p.count;i++)uv.setXY(i,(p.getX(i)-x)/7,(p.getZ(i)-z)/7)
  const apron=k.mesh(g,paving(true),0,.014,0,false);apron.name='Administration_Forecourt';apron.userData.zone='Administration_Flag'
  k.local(x,z,1,1,1,()=>{
    k.scenery?.('mast')
    for(const s of [-1,1]){
      for(const d of [2.16,10.4,21.58,34.7])k.box(sill,s*d,.023,-22.5,.074,.014,48.42,null,false)
      for(let n=0;n<6;n++){
        const u=2.92+n*.33,top=(6-n)*.135
        k.box(stone,s*u,top/2,0,.34,top,3.72)
      }
      for(const q of [-1,1]){
        const v=q*1.74
        for(let i=0;i<5;i++){
          const u=s*(1.39+i*.85),y=.81-Math.max(0,i-1)*.255
          k.box(pale,u,y+.38,v,.158,.86,.169);k.box(stone,u,y+.86,v,.216,.123,.212)
          if(i===4)continue
          const run=i===0?0:.255
          k.box(0xb9b5aa,u+s*.425,y+.34-run/2,v,.89,.56,.109,[0,0,-s*Math.atan(run/.85)])
          k.beam(pale,[u,y+.69,v],[u+s*.85,y+.69-run,v],.142,true)
        }
      }
      for(let i=0;i<27;i++)k.blob([0x3a6332,0x58773a,0x548040][i%3],s*(2.2+i*.67),.43,4.61,.59,.54,.62)
    }
    k.box(stone,0,.412,0,5.56,.824,3.84)
    k.wall(0,0,flagBase.half*2,flagBase.depth*2,1.55)
    k.box(0x9f9b96,0,.84,0,1.14,.54,1.14);k.cyl(0xc0c2bc,0,1.2,0,.29,.24)
    const pole=new T.MeshStandardMaterial({color:0xbec6c7,metalness:.51,roughness:.27})
    k.mesh(new T.CylinderGeometry(.057,.123,16.92,24),pole,0,9.56,0).name='Flagstaff'
    k.wall(0,0,.21,.21,16.6,1.55)
    k.orb(0xcda557,0,18.15,0,.136,.136,.136);k.cyl(0x9c9e97,-.146,9.63,0,.008,16.65)
    const map=paint(1200,800,(c,w,h)=>{
      c.fillStyle='#e01320';c.fillRect(0,0,w,h);c.fillStyle='#ffdf00'
      for(const [x,y,r] of [[5,5,3],[10,2,1],[12,4,1],[12,7,1],[10,9,1]]){
        const theta=x===5?-pi/2:Math.atan2(5-y,5-x)
        c.beginPath()
        for(let j=0;j<10;j++){
          const a=theta+j*pi/5,d=r*(j%2?.381966:1)
          c.lineTo((x+d*Math.cos(a))*40,(y+d*Math.sin(a))*40)
        }
        c.closePath();c.fill()
      }
    })
    const g=new T.PlaneGeometry(3.6,2.4,48,24)
    const flag=k.mesh(g,new T.MeshStandardMaterial({map,side:T.DoubleSide,roughness:.89,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.125}),.082,16.64,0)
    flag.name='Administration_FiveStars';flag.frustumCulled=false
    setWind(flag,0,0)
    k.scenery?.(null)
  },Math.atan2(flagSquare[0][1]-flagSquare[1][1],flagSquare[0][0]-flagSquare[1][0]),'Administration_Flag')
}

export function setWind(flag,t,weather){
  const {position,uv}=flag.geometry.attributes,a=t*(weather===2?5.4:3.6)
  for(let i=0;i<position.count;i++){
    const u=uv.getX(i),v=uv.getY(i),wave=u*9-a+v*.64
    position.setXYZ(i,3.39*u+.056*u*Math.sin(wave),2.4*(v-.5)-.34*u*u+.08*u*Math.sin(wave+.74),
      u*(.285*Math.sin(wave)+.118*Math.sin(wave*1.75+.44)+.23*Math.sin(a*.42)))
  }
  position.needsUpdate=true;flag.geometry.computeVertexNormals()
}
