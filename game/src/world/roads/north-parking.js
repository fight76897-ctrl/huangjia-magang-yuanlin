import * as T from 'three'
import {paint} from '../../shared/utils/draw.js'
import {plantRandom} from '../vegetation/foliage-textures.js'

// guide-original.jpg (2048 x 1533), P near (1119,1049): two mouths facing
// Taoyuan, four aisles and a transverse row. Part of the riverside parking on
// residence-sketch.png projects into water. Keep the x=174..178 walk intact.
// master-full.jpg shows green space around (4015,1925), not a stall survey.
// The lot limits, planting, traffic directions and occupancy are estimates.
// The existing north-gate.js screen bears the inscription. No separate stele
// was verified in https://news.smu.edu.cn/info/1031/34976.htm or /1014/33346.htm.
const pi=Math.PI,aisles=[200,218,236,254],front=-54,back=-84.8
const avenue=x=>-37.05+(x-27.46)*.9/(269.92-27.46)
export const parkingOutline=[
  [190,-45],[193,-42],[195.6,-42],[195.6,-40.7],[204.4,-40.7],[204.4,-42],
  [249.6,-42],[249.6,-40.5],[258.4,-40.5],[258.4,-42],[261,-42],[264,-45],
  [264,-88],[261,-91],[193,-91],[190,-88],[190,-55.6],[178,-55.6],[178,-52.4],[190,-52.4]
]
export const parkingView={point:[200,front],yaw:1.09,pitch:.117}
export const parkingLanes=[
  ...aisles.map((x,i)=>({width:5.6,points:[...(i===0||i===3?[[x,avenue(x)]]:[]),[x,front],[x,back]]})),
  ...[front,back].map(z=>({width:5.6,points:aisles.map(x=>[x,z])})),
  {width:3.2,points:[[174+27*4/44,front],[190,front],[200,front]]},
  {width:2.5,points:[[200,back],[200,-89.5],[254,-89.5],[254,back]]}
]

// Layout can import the predicates before garden() runs, without a circular
// dependency or advancing the campus planting stream.
export function inParking(x,z,pad=0){
  if(x<178-pad||x>264+pad||z< -91-pad||z> -40.5+pad)return false
  let inside=false
  for(let i=0,j=parkingOutline.length-1;i<parkingOutline.length;j=i++){
    const [a,b]=parkingOutline[j],[u,v]=parkingOutline[i],dx=u-a,dz=v-b
    const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)))
    if((x-a-t*dx)**2+(z-b-t*dz)**2<=pad*pad)return pad>=0
    if((b>z)!==(v>z)&&x<a+(z-b)*dx/dz)inside=!inside
  }
  return inside
}

// Local +X is the nose. Kit.local turns +X towards +Z, the inverse of wall's yaw.
const models=[
  // length, width, height, wheelbase, tyre radius, rear glass foot and roof ends
  [4.64,1.81,1.45,2.73,.325,-1.61,-.88,.56], // saloon
  [4.06,1.75,1.49,2.52,.31,-1.88,-1.47,.49], // hatch
  [4.77,1.91,1.73,2.82,.368,-2.15,-1.62,.74], // crossover
  [4.89,1.87,1.47,2.91,.34,-1.98,-.94,.47], // fastback
  [4.58,1.82,1.59,2.69,.337,-2.09,-1.65,.6] // estate
]
const palette=[0xf3f1e8,0xc6cdd0,0x223347,0xf5f7f6,0x495359,0xb7c9ce,0x942e35,
  0xe2e1dc,0x295c78,0x263638,0x608780,0xedeae1,0x9dabb6,0xd58b44,0x6883a0]
const bays=[],cars=[],beds=[],solids=[]
function solid(x,z,w,d,h,yaw=0,vehicle=false){
  solids.push({x,z,w,d,h,yaw,c:Math.cos(yaw),s:Math.sin(yaw),vehicle})
}
function bed(x,z,w,d,flowers=false){
  beds.push({x,z,w,d,flowers})
  solid(x,z,w,d,flowers?.67:.53)
}
function bay(x,z,yaw,occupied){
  bays.push({x,z,yaw})
  if(!occupied)return
  const rand=plantRandom(x,z),model=Math.floor(rand()*models.length)
  const [w,d,h]=models[model],color=palette[(Math.floor(rand()*palette.length)+7*bays.length)%palette.length]
  const a=yaw+(rand()<.33?pi:0)+(rand()-.5)*.054
  x+=(rand()-.5)*.16;z+=(rand()-.5)*.16
  cars.push({id:`west-${bays.length}`,x,z,yaw:a,model,color,glass:rand()<.41,green:rand()<.28})
  solid(x,z,w+.12,d+.12,h,a,true)
}

// Leave real gaps between clusters. The two outer banks also frame the drives.
const banks=['101110110','110011011','011100100','110101110','001101010','100110001','110010110','011011101']
for(const [i,x] of aisles.entries())for(const s of [-1,1]){
  const row=banks[i*2+(s>0?1:0)]
  for(let j=0;j<row.length;j++)bay(x+s*5.9,-58.75-j*2.68,s<0?0:pi,row[j]==='1')
}
for(let j=0;j<15;j++){
  const x=227+(j-7)*2.68
  if(j===4||j===11)bed(x,-47.75,2.45,5.3,true)
  else bay(x,-47.75,-pi/2,'101100101100110'[j]==='1')
}
for(const x of [209,227,245])bed(x,-69.47,.8,23.9)
for(const x of [190.68,263.32]){
  bed(x,-69.47,1.22,23.96)
  bed(x,-49,1.22,5.35,true)
}
for(const x of [193.7,260.3])bed(x,-47.76,3.84,8.05,true)
for(const x of [209.8,227,244.2])bed(x,-43.73,x===227?15.5:10.1,1.75,true)
for(const x of [210,227,244])bed(x,-87.93,12.6,.52)

// The gate forecourt is separate from the lot at the north end of West Square.
// DJI_0844 and DJI_0849 show two rows of short-stay spaces facing the central drive.
const forecourtCars=[[-1,1,0],[-1,7,2],[1,4,1],[1,10,3]].map(([side,index,model])=>({
  id:`gate-${side<0?'e':'w'}-${index}`,x:1.885+side*23.1,z:14.4+index*2.76,yaw:side<0?0:pi,model,color:palette[model],glass:true,green:false
}))
// Preserve the bay number, even if occupancy elsewhere in the lot changes.
export const lotCars=[...cars,...forecourtCars].map(c=>{
  const [length,width,height,wheelbase,radius]=models[c.model]
  return {...c,mode:'car',yaw:c.yaw+pi/2,length,width,height,wheelbase,radius}
})
let liveParking=null
export function setParkingContacts(query){liveParking=query}
export function parkingBlocked(x,z,pad=0){
  if(liveParking?.(x,z,pad))return true
  if(z>9&&z<49)return !liveParking&&forecourtCars.some(c=>Math.abs(x-c.x)<models[c.model][0]/2+pad&&Math.abs(z-c.z)<models[c.model][1]/2+pad)
  if(x<190-pad||x>264+pad||z< -91-pad||z> -42+pad)return false
  for(const b of solids){
    if(liveParking&&b.vehicle)continue
    const dx=x-b.x,dz=z-b.z
    if(Math.abs(dx*b.c+dz*b.s)<=b.w/2+pad&&Math.abs(dz*b.c-dx*b.s)<=b.d/2+pad)return true
  }
  return false
}

// One continuous surface, including the walk. UVs and drawing coordinates are
// in campus metres so the bays, tyre shadows and actual vehicles stay aligned.
function paving(c,w,h,dynamic=false){
  const rand=plantRandom(227,-66)
  c.scale(w/86,h/51);c.translate(-178,91)
  c.fillStyle='#747979';c.fillRect(178,-91,86,51)
  function bricks(x,z,width,depth,light){
    c.save();c.beginPath();c.rect(x,z,width,depth);c.clip()
    for(let j=0;j<depth/.34;j++)for(let i=-1;i<width/.68;i++){
      const v=(light?174:126)+Math.floor(15*rand())
      c.fillStyle=`rgb(${v+6},${v+4},${v-3})`
      c.fillRect(x+i*.68+(j%2)*.34,z+j*.34,.654,.314)
    }
    c.restore()
  }
  bricks(178,-55.6,18.6,3.2,true);bricks(190,-91,74,2.8,true)
  for(const {x,z,yaw} of bays){
    c.save();c.translate(x,z);c.rotate(yaw)
    bricks(-2.68,-1.34,5.36,2.68,false)
    c.fillStyle='#f7f3e1'
    for(const side of [-1,1]){
      c.fillRect(-2.65,side*1.34-.055,5.34,.11)
      c.fillRect(2.58,side===1?.95:-1.34,.11,.39)
    }
    c.fillRect(-2.64,-1.34,.105,2.68)
    c.restore()
  }
  // Both cross-aisles lead west. Alternate the long aisles for one-way travel.
  function arrow(x,z,a){
    c.save();c.translate(x,z);c.rotate(a);c.fillStyle='#f4f1de'
    c.beginPath()
    for(const [u,v] of [[0,-1.85],[.69,-.42],[.16,-.65],[.16,1.72],[-.16,1.72],[-.16,-.65],[-.69,-.42]])c.lineTo(u,v)
    c.closePath();c.fill();c.restore()
  }
  for(const [i,x] of aisles.entries())for(const z of [-61,-77.7])arrow(x,z,i%2?pi:0)
  for(const x of [209,227,245])for(const z of [front,back])arrow(x,z,pi/2)
  arrow(200,-46.7,0);arrow(254,-46.7,pi)
  c.fillStyle='#f4efda';c.fillRect(250.9,-43.27,6.2,.3)
  for(const x of [200,254])for(let i=-3;i<=3;i++)c.fillRect(x+i*.88-.24,-51.65,.48,2.2)
  for(const b of beds){
    c.fillStyle='#2b322e55';c.fillRect(b.x-b.w/2-.18,b.z-b.d/2-.18,b.w+.36,b.d+.36)
  }
  if(!dynamic)for(const car of cars){
    const [l,d]=models[car.model]
    c.save();c.translate(car.x,car.z);c.rotate(car.yaw);c.scale(l,d)
    const shadow=c.createRadialGradient(0,0,.23,0,0,.73)
    shadow.addColorStop(0,'#161a1bca');shadow.addColorStop(.5,'#1e2324a6');shadow.addColorStop(1,'#24262700')
    c.fillStyle=shadow;c.fillRect(-.74,-.74,1.48,1.48);c.restore()
  }
  const data=c.getImageData(0,0,w,h)
  for(let i=0;i<data.data.length;i+=4){
    const grain=(rand()-.5)*25
    for(let j=i;j<i+3;j++)data.data[j]+=grain
  }
  c.putImageData(data,0,0)
}

function lotSurface(k){
  const outline=new T.Shape(parkingOutline.map(([x,z])=>new T.Vector2(x,-z)))
  const g=new T.ShapeGeometry(outline).rotateX(-pi/2),{position:p,uv}=g.attributes
  for(let i=0;i<p.count;i++)uv.setXY(i,(p.getX(i)-178)/86,(-p.getZ(i)-40)/51)
  const finish=typeof document==='undefined'?{color:0x797f80}:{map:paint(2048,1280,(c,w,h)=>paving(c,w,h,k.dynamicFleet))}
  k.mesh(g,new T.MeshLambertMaterial(finish),0,-.006,0,false).name='WestSquare_Parking'
  for(const {x,z,yaw} of bays){
    const a=x-1.92*Math.cos(yaw),b=z-1.92*Math.sin(yaw)
    k.box(0x303338,a,.052,b,.17,.112,1.61,[0,-yaw,0],false)
    for(const s of [-.54,0,.54])k.box(0xedb949,a-s*Math.sin(yaw),.068,b+s*Math.cos(yaw),.176,.091,.22,[0,-yaw,0],false)
  }
  for(const x of [196,204,250,258])for(const z of [-48.2,-83.3]){
    k.box(0x41494b,x,.001,z,.43,.012,.93,null,false)
    for(let i=-4;i<=4;i++)k.box(0x788083,x,.009,z+i*.097,.4,.009,.036,null,false)
  }
  // Reflective modular speed cushions, flush ends for walkers.
  for(const x of [200,254])for(let i=-6;i<=6;i++){
    const u=x+i*.428
    k.box(i%2?0x353739:0xe2aa3e,u,.02,-48.92,.414,.054,.29,null,false)
    for(const s of [-1,1])k.box(0x343837,u,.012,-48.92+s*.2,.415,.034,.12,[s*.21,0,0],false)
  }
}

function planting(k,register){
  const stones=[0xb1afa5,0xc7c3b5,0xbdbdb7,0xb8b4aa]
  const leaves=[0x345b39,0x678537,0x456f40,0x7c973b,0x56854a]
  function curb(x,z,w,d){
    const len=Math.max(w,d),n=Math.ceil(len/1.35)
    for(let j=0;j<n;j++){
      const off=len*((j+.5)/n-.5)
      k.box(stones[j%4],x+(w>d?off:0),.067,z+(w>d?0:off),w>d?w/n-.017:w,.163,d>w?d/n-.017:d)
    }
  }
  for(const {x,z,w,d,flowers} of beds){
    register('bed',x,z)
    const rand=plantRandom(x,z),wide=w>d,len=Math.max(w,d),span=Math.min(w,d)
    for(const s of [-1,1]){
      curb(x,z+s*(d-.15)/2,w,.15);curb(x+s*(w-.15)/2,z,.15,d-.31)
    }
    k.box(0x665642,x,.049,z,w-.27,.13,d-.27,null,false)
    const n=Math.ceil(len/.53),rows=Math.ceil((span-.25)/.77)
    for(let j=0;j<rows;j++)for(let i=0;i<n;i++){
      const u=(len-.24)*((i+.5)/n-.5),v=(span-.22)*((j+.5)/rows-.5)
      const px=x+(wide?u:v),pz=z+(wide?v:u),a=rand()*.5
      const size=Math.min(.53,(span-.1)/rows*.65),h=.23+rand()*.11
      const red=flowers&&(j===0||j===rows-1)&&Math.sin(u*.83+z)>.08
      k.blob(red?0x833845:leaves[Math.floor(rand()*5)],px,.34,pz,wide?.47:size,h,wide?size:.47,[.12,a,.05])
      k.blob(red?0xb55358:leaves[1+Math.floor(rand()*4)],px+.06,h+.27,pz-.04,wide?.34:size*.78,.15,wide?size*.78:.34,[0,a,.14])
      if(red)for(let t=0;t<3;t++)k.blob(t===1?0xf8ae96:0xe17a75,px+rand()*.32-.16,h+.42,pz+rand()*.32-.16,.088,.06,.077,[0,t,.4])
    }
  }
  k.scenery?.(null)
  curb(227,-90.87,67.8,.2)
  for(const x of [190.18,263.82])curb(x,-84.8,.18,5.94)
  // Rounded kerb returns flare towards Zhujiang Avenue at each driveway.
  for(const x of [200,254])for(const s of [-1,1]){
    const turn=(i)=>[x+s*(4.4-1.15*Math.cos(i*pi/12)),-43.24+1.15*Math.sin(i*pi/12)]
    for(let i=0;i<6;i++){
      const [u,v]=turn(i),[a,b]=turn(i+1)
      k.box(stones[i%4],(a+u)/2,.064,(b+v)/2,.291,.15,.17,[0,Math.atan2(v-b,a-u),0])
    }
    curb(x+s*3.25,-45.83,.17,5.18)
  }
}

// Bake the coachwork into a single indexed mesh. Rings run from the near
// rear quarter toward the nose, then back along the opposite side.
function coachwork(k,vehicles=cars){
  const positions=[],colors=[],indices=[]
  for(const {x,z,yaw,model,color,glass} of vehicles){
    const [length,width,h,base,r,rear,roofA,roofB]=models[model]
    const l=length/2,b=width/2,y=h*.59,bonnet=l-(model===1?.75:.92)
    const cs=Math.cos(yaw),sn=Math.sin(yaw),body=new T.Color(color)
    const shade=f=>body.clone().multiplyScalar(f)
    const trim=new T.Color(0x252d34),dark=new T.Color(0x162432),sky=new T.Color(0x668394)
    function vertex([u,v,w],tint){
      positions.push(x+cs*u-sn*w,v,z+sn*u+cs*w)
      colors.push(tint.r,tint.g,tint.b)
    }
    function quad(a,b,c,d,tone,top=tone){
      const i=positions.length/3
      vertex(a,tone);vertex(b,tone);vertex(c,top);vertex(d,top)
      indices.push(i,i+1,i+2,i,i+2,i+3)
    }
    function ring(a,t,radius,height,q){
      return [[a+q,height,radius],[t-q,height,radius],[t,height,radius-q],[t,height,q-radius],
        [t-q,height,-radius],[a+q,height,-radius],[a,height,q-radius],[a,height,radius-q]]
    }
    function band(lo,hi,tone,top=tone,sides=true){
      for(let i=0;i<8;i++){
        if(!sides&&(i===0||i===4))continue
        const j=(i+1)%8
        quad(lo[i],lo[j],hi[j],hi[i],tone,top)
      }
    }
    function cap(points,tone){
      const n=positions.length/3
      for(const p of points)vertex(p,tone)
      for(let i=1;i<7;i++)indices.push(n,n+i,n+i+1)
    }
    const sill=ring(-l,l,b,.19,.18),flank=ring(-l,l,b,y-.092,.18)
    const ridge=ring(.07-l,l-.09,b-.037,y,.16)
    const deck=ring(.17-l,l-.23,b-.113,y+.046,.16)
    band(sill,flank,shade(.64),body,false);band(flank,ridge,body,shade(1.16))
    band(ridge,deck,shade(1.14),body);cap(deck,body)
    for(const s of [-1,1]){
      // Real open arches, with a recessed inner lip behind the painted panels.
      const edge=[[.18-l,.19]]
      for(const axis of [-base/2,base/2]){
        edge.push([axis-r-.055,.19])
        for(let i=0;i<=10;i++)edge.push([axis-(r+.055)*Math.cos(i*pi/10),r+(r+.055)*Math.sin(i*pi/10)])
        edge.push([axis+r+.055,.19])
      }
      edge.push([l-.18,.19])
      if(s<0)edge.reverse()
      for(let i=1;i<edge.length;i++){
        const [u,v]=edge[i-1],[p,q]=edge[i],a=[u,v,s*b],t=[p,q,s*b]
        if(p!==u)quad(a,t,[p,y-.092,s*b],[u,y-.092,s*b],shade(.74),body)
        quad(t,a,[u,v,s*(b-.22)],[p,q,s*(b-.22)],trim)
      }
    }
    const foot=ring(rear,bonnet,b-.087,y+.041,.105)
    const eave=ring(roofA,roofB,b-.222,h-.095,.116)
    const roof=ring(roofA+.105,roofB-.1,b-.296,h-.018,.14)
    band(foot,eave,dark,sky);band(eave,roof,glass?trim:body,glass?dark:shade(1.14))
    cap(roof,glass?dark:body)
    if(glass){
      const end=roofB-.28,start=roofA+.27
      quad([start,h-.015,b-.37],[end,h-.015,b-.37],[end,h-.015,.37-b],[start,h-.015,.37-b],dark,new T.Color(0x405463))
    }
    // Taper the painted A and C pillars, with a black centre mullion.
    for(const s of [-1,1]){
      const low=s*(b-.081),high=s*(b-.216)
      for(const [a,t,w,d,tint] of [[rear+.105,roofA+.116,.17,.093,body],[-.25,-.32,.093,.09,trim],
        [bonnet-.18,roofB-.179,.075,.063,body]]){
        const i=s===1?0:1
        quad([a+i*w,y+.041,low],[a+(1-i)*w,y+.041,low],[t+(1-i)*d,h-.095,high],[t+i*d,h-.095,high],tint)
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals()
  const paintwork=new T.MeshStandardMaterial({vertexColors:true,metalness:.13,roughness:.35})
  k.mesh(g,paintwork,0,0,0).name=vehicles===cars?'WestSquare_Coachwork':'NorthGate_ParkedCars'
}

function fittings(k,{model,color,green}){
  const [length,width,h,base,r,,a,t]=models[model]
  const l=length/2,b=width/2,y=h*.59,rubber=0x202529,alloy=0xc0c7c7
  const {box,cyl}=k
  box(rubber,0,.226,0,length-.07,.15,width-.41)
  for(const s of [-1,1]){
    const front=s===1,face=l*s
    box(rubber,face,.329,0,.028,.136,width-.49)
    box(alloy,face+s*.019,.27,0,.016,.021,width-.58)
    if(front&&!green){
      box(0x292f33,face,y-.233,0,.028,.195,.77)
      for(const j of [-1,0,1])box(0x75848a,face+.017,y-.236+j*.054,0,.012,.014,.75)
    }
    const linked=green||model===3,raised=model===1||model===2
    if(linked){
      box(front?0x263941:0x6d2025,face+s*.018,y-.167,0,.013,.073,width-.72)
      box(front?0xc1e4f2:0xee5341,face+s*.026,y-.155,0,.012,.023,width-.7)
    }
    const plateY=front?.479:raised?.61:.535
    box(rubber,face+s*.027,plateY,0,.036,.165,.48)
    box(green?0x78be8a:0x2a609c,face+s*.05,plateY,0,.014,.133,.441)
    for(const j of [-1,1]){
      const z=j*(b-.379),light=front?0xe0f3ff:0xd33730
      box(front?0x36414c:0x802627,face,y-.186,z,.032,.137,.391)
      box(light,face+s*.022,y-.167,z,.019,.058,.342)
      box(front?0xedb245:0xf59278,face+s*.022,y-.211,z+j*.13,.021,.033,.087)
      box(front?0xc1dce0:0xc13434,s*(l-.09),y-.183,j*(b-.09),.258,.083,.021,[0,s*j*pi/4,0])
      if(raised)box(light,face+s*.023,y-.262,j*(b-.231),.017,.16,.069)
      if(front&&model!==1){
        box(rubber,l+.009,.43,j*(b-.31),.02,.108,.225)
        box(0xcfdbdf,l+.021,.432,j*(b-.31),.012,.028,.15)
      }
    }
    box(0x343d41,0,.219,s*b,base-2*r-.08,.076,.042)
    for(const u of [-base/2,base/2]){
      const axle=[pi/2,0,0]
      cyl(rubber,u,r,s*(b-.09),r,.223,axle)
      cyl(alloy,u,r,s*(b+.024),r*.675,.018,axle)
      cyl(0x3e484d,u,r,s*(b+.037),r*.579,.013,axle)
      const spokes=model===2?6:5
      for(let j=0;j<spokes;j++){
        const angle=j*2*pi/spokes
        box(alloy,u+Math.sin(angle)*r*.326,r+Math.cos(angle)*r*.326,s*(b+.048),.047,r*.55,.012,[0,0,-angle],false)
      }
      cyl(0x929fa5,u,r,s*(b+.055),.068,.017,axle)
    }
    box(0x9ca8a8,0,y+.05,s*(b-.079),base-.16,.024,.021)
    box(0x5a6162,-.206,y*.5+.103,s*(b+.002),.012,y-.406,.008,null,false)
    for(const u of [-base*.376,-.079])box(alloy,u,y-.174,s*(b+.006),.184,.034,.019)
    box(0x2a3439,.866,y+.093,s*(b-.022),.15,.079,.235)
    k.orb(color,.87,y+.14,s*(b+.061),.093,.068,.131)
    box(0x708890,.798,y+.14,s*(b+.067),.021,.088,.178)
    if(model===2||model===4){
      const z=s*(b-.256)
      for(const u of [a+.22,t-.22])box(rubber,u,h-.008,z,.133,.128,.054)
      box(alloy,(a+t)/2,h+.054,z,t-a-.32,.048,.05)
    }
  }
  if(model===1||model===2||model===4)box(color,a-.038,h-.058,0,.215,.061,width-.403)
  box(0xc5352a,a+.002,h-.1,0,.022,.031,.39)
}

const lights=[[194,-50.6],[209,-80.54],[227,-58.4],[245,-80.54],[260,-50.6]]
const bollards=[[195,-52.05],[195,-55.95],[204.31,-45.5],[249.69,-45.5]]
const signs=[[194.83,-44.47,-.34,true],[259.17,-44.47,.1,false]]
for(const [x,z] of lights)solid(x,z,.24,.24,4.65)
for(const [x,z] of bollards)solid(x,z,.22,.22,.83)
for(const [x,z] of signs)solid(x,z,.16,.16,2.98)

function equipment(k,register){
  const {cyl,box}=k,steel=0x405358,silver=0xb6c1bf
  for(const [x,z] of lights){
    register('parkingLamp',x,z)
    cyl(steel,x,.4,z,.142,.8);cyl(steel,x,2.5,z,.071,4.45)
    cyl(0xb09258,x,.82,z,.121,.075)
    for(const s of [-1,1]){
      k.beam(steel,[x,4.44,z],[x+s*.8,4.87,z],.044)
      box(steel,x+s*.99,4.88,z,.74,.105,.29)
      box(0xfff2c9,x+s*1.035,4.81,z,.61,.043,.236)
    }
  }
  for(const [x,z] of bollards){
    register('bollard',x,z)
    cyl(steel,x,.412,z,.099,.824);cyl(silver,x,.815,z,.102,.047)
    for(const y of [.59,.705])cyl(0xf8be48,x,y,z,.101,.064)
  }
  // Square parking and exit panels face their respective directions of travel.
  // A circular no-entry sign is visible from the avenue at the outbound drive.
  for(const [x,z,yaw,entry] of signs){
    register('parkingSign',x,z)
    cyl(silver,x,1.48,z,.057,2.96);cyl(steel,x,.4,z,.088,.8)
    const a=entry?yaw:pi+yaw,dx=Math.sin(a),dz=Math.cos(a)
    box(silver,x+dx*.098,2.44,z+dz*.098,1.14,1.48,.075,[0,a,0])
    const face=typeof document==='undefined'?{color:0x175896}:{map:paint(384,512,(c,w,h)=>{
      c.fillStyle=entry?'#115496':'#216b5c';c.fillRect(0,0,w,h)
      c.lineWidth=10;c.strokeStyle='#ffffff';c.strokeRect(12,12,w-24,h-24)
      c.fillStyle='#ffffff';c.textAlign='center';c.textBaseline='middle'
      c.font='bold 326px Arial,sans-serif';c.fillText(entry?'P':'\u2191',w/2,190)
      c.fillRect(10,350,w-20,5)
      c.font='bold 104px Microsoft YaHei,sans-serif';c.fillText(entry?'入口':'出口',w/2,423)
    })}
    k.mesh(new T.PlaneGeometry(1.11,1.45),new T.MeshLambertMaterial(face),x+dx*.14,2.44,z+dz*.14,false)
      .rotateY(a).name=entry?'Parking_Entry':'Parking_Exit'
    if(!entry){
      const rot=new T.Quaternion().setFromEuler(new T.Euler(pi/2,yaw,0,'YXZ'))
      cyl(0xf9f8f4,x-dx*.12,2.52,z-dz*.12,.49,.038,rot)
      cyl(0xc83830,x-dx*.146,2.52,z-dz*.146,.445,.022,rot)
      box(0xffffff,x-dx*.166,2.52,z-dz*.166,.67,.164,.019,[0,yaw,0])
    }
  }
  k.scenery?.(null)
}

export function buildParking(k){
  const props=new Map(),register=(kind,x,z)=>props.set(`${x},${z}`,k.scenery?.(kind))
  k.local(0,0,1,1,1,()=>{
    lotSurface(k);planting(k,register);equipment(k,register)
    if(!k.dynamicFleet)coachwork(k)
    for(const {x,z,w,d,h,yaw,vehicle} of solids)if(!vehicle||!k.dynamicFleet){
      k.scenery?.(props.get(`${x},${z}`));k.wall(x,z,w,d,h,0,-yaw)
    }
    k.scenery?.(null)
  },0,'WestSquare_Parking')
  if(k.dynamicFleet)return
  for(const car of cars)k.local(car.x,car.z,1,1,1,()=>fittings(k,car),car.yaw,'WestSquare_Cars')
}

export function gateParking(k){
  k.local(0,0,1,1,1,()=>{
    for(const s of [-1,1]){
      const x=1.885+s*23.1
      k.box(0x858988,x,-.041,29.58,5.3,.053,33.25,null,false)
      for(let j=0;j<=12;j++)k.box(0xf4f1e2,x,-.009,13.02+j*2.76,5.26,.012,.095,null,false)
      for(let j=0;j<12;j++)k.box(0x676968,x+s*1.83,.065,14.4+j*2.76,.19,.13,1.52,null,false)
    }
    if(k.dynamicFleet)return
    coachwork(k,forecourtCars)
    for(const {x,z,model} of forecourtCars){const [w,d,h]=models[model];k.wall(x,z,w,d,h)}
  },0,'NorthGate_Parking')
  if(k.dynamicFleet)return
  for(const c of forecourtCars)k.local(c.x,c.z,1,1,1,()=>fittings(k,c),c.yaw,'NorthGate_Cars')
}
