import * as T from 'three'
import {gardenCenters,ground,paths,nearPath,apricotPark,collegeGardens,lanes} from './layout.js'
import {paint} from '../../shared/utils/draw.js'
import {leafMaterial,plantRandom} from '../vegetation/foliage-textures.js'
import {PlantBatch,spray} from '../vegetation/foliage-trees.js'
import {rockery} from '../vegetation/garden-rockery.js'

const pi=Math.PI,tau=2*pi,turn=2.39996
const ash=0x777c77,ivory=0xeee5cf,brick=0xa24935,wood=0x774732,bronze=0xbd904d
// Guide number, name, surface radius and base colour. Arrival points live in layout.
const gardens=[
  ['06','东广场',13,'#d7c3ad'],['07','西广场',14,'#c4cec9'],
  ['15','冬岭',18,'#789862'],['31','香山',14,'#9ea451'],
  ['35','杏园',18,'#8faf56'],['37','玫瑰园',10,'#799f55'],
  ['38','百果园',13,'#90ac50'],['39','校庆林',14,'#729451'],
  ['40','黄花风铃林',13,'#9ba948'],['41','沁园',9,'#739765'],
  ['42','李园',11,'#92ae60'],['43','桃园',12,'#98b75d']
]

// A continuous paved circuit connects the gallery, both halls and the relief walk.
function apricotPaths(c){
  c.save();c.lineJoin='round';c.lineCap='round'
  for(const [width,tone] of [[2.1,'#a79075'],[1.94,'#dbceaf']]){
    c.lineWidth=width;c.strokeStyle=tone
    for(const line of [
      [[-10.35,8.5],[-10.35,-8.7],[5.8,-8.7],[5.8,-6.9]],
      [[-12.3,0],[9.2,0]],[[0,0],[0,-15]],
      [[-5.95,-8.7],[-5.95,-10.55]],[[5.95,-8.7],[5.95,-10.55]],
      [[-10.35,7.1],[-9.3,11.5],[9.3,11.5],[9.3,8.42],[7.8,7.1]],
      [[-10.35,7.1],[7.8,7.1]],[[0,15.55],[9.3,15.55],[9.3,11.5]],
      [[0,15.55],[-9.3,15.55],[-9.3,11.5]]
    ]){
      c.beginPath();for(const [x,z] of line)c.lineTo(x,z);c.stroke()
    }
  }
  c.lineWidth=2.65;c.strokeStyle='#565752';c.beginPath();c.arc(0,0,9.22,-.91,.91);c.stroke()
  c.lineWidth=2.54;c.strokeStyle='#77756d';c.setLineDash([.48,.045]);c.stroke()
  c.restore()
}

function taijiSquare(k,height){
  const radius=6.55
  const map=paint(512,512,(c,w,h)=>{
    c.translate(w/2,h/2);c.scale(w/(2*radius),h/(2*radius))
    const dark='#35474a',light='#fff3d9'
    function disk(x,z,r,tone){c.beginPath();c.arc(x,z,r,0,tau);c.fillStyle=tone;c.fill()}
    for(const [r,tone] of [[6.56,dark],[6.36,'#e1d3b9'],[5.79,'#9b6e4b'],[5.67,'#eee3ce'],[4.28,dark],[4.16,'#caa472'],[4.04,light]])disk(0,0,r,tone)
    c.fillStyle=dark;c.beginPath();c.arc(0,0,4.04,-pi/2,pi/2);c.fill()
    disk(0,-2.02,2.02,dark);disk(0,2.02,2.02,light)
    disk(0,-2.02,.47,light);disk(0,2.02,.47,dark)
    for(let i=0;i<48;i++){
      c.rotate(tau/48);c.fillStyle=i%2?'#897f70':dark
      c.fillRect(-.02,5.79,.04,.58)
      if(i%2===0)c.fillRect(-.055,4.56,.11,i%6===0?.86:.38)
    }
  })
  const disc=new T.CircleGeometry(radius,96).rotateX(-pi/2)
  k.mesh(disc,new T.MeshLambertMaterial({map}),0,height(0,0),0,false).name='Xingyuan_TaijiSquare'
}

// The campus +X axis points west. Both histories face the inside of the bend.
function historyWall(k,height){
  const step=.148,radius=11.05,span=2*radius*Math.sin(step/2),d=radius*Math.cos(step/2)
  const stone=0xd9d8cc,carving=0xf0eddd,shadow=0xb8b8ac
  for(let i=0;i<8;i++){
    const a=(i-3.5)*step,x=d*Math.cos(a),z=d*Math.sin(a),y=height(x,z)
    const yaw=-pi/2-a,rot=[0,yaw,0],c=Math.cos(yaw),s=Math.sin(yaw)
    const at=(u,b,v)=>[x+c*u+s*v,y+b,z-s*u+c*v]
    k.box(stone,x,y+1.25,z,span+.04,2.6,.32,rot)
    for(const b of [.16,2.52]){
      k.box(shadow,x,y+b,z,span+.055,.24,.49,rot)
      k.box(ivory,x,y+b+.13,z,span+.07,.075,.55,rot)
    }
    k.wall(x,z,span+.04,.48,2.69,y,yaw)
    // Shallow, solid reliefs alternate robed scholars, open books and herb sprigs.
    const oval=(u,b,w,h,tilt=0)=>k.blob(carving,...at(u,b,.194),w,h,.083,[0,yaw,tilt])
    const line=(u,b,v,t)=>k.beam(carving,at(u,b,.207),at(v,t,.207),.054,true)
    const side=i%2?1:-1
    if(i===1||i===6){
      k.sign(i===1?'中医药发展史':'岭南医药发展史',...at(0,2.13,.18),span-.055,.34,yaw,true)
      for(const j of [-1,1]){
        k.box(carving,...at(j*.335,1.15,.2),.65,.98,.097,[0,yaw,j*.12])
        for(let n=0;n<4;n++)k.box(shadow,...at(j*(.16+n*.113),1.2,.254),.024,.62,.018,[0,yaw,j*.12])
      }
    }else if(i===3||i===4){
      oval(0,.84,.61,.36);line(-.61,1.04,.61,1.04)
      for(const j of [-1,0,1]){
        line(j*.23,1.05,j*.47,1.91)
        oval(j*.45,1.87,.13,.31,-j*.44)
        oval(j*.32+.12,1.43,.19,.085,.41)
      }
    }else{
      const u=-side*.29
      oval(u,1.04,.395,.72);oval(u,1.86,.205,.238);oval(u-.08*side,2.07,.146,.113)
      oval(u+side*.27,1.36,.145,.37,side*.91);oval(u+side*.52,1.49,.09,.25,-side*.52)
      line(.48*side,.39,.58*side,1.96)
      for(let j=0;j<6;j++){
        const dir=j%2?1:-1
        oval(side*(.51+.014*j)+dir*.102,.61+j*.25,.077,.2,-dir*.72)
      }
    }
  }
}

// All four illustrated book panels share a texture and a single draw call.
function galleryScrolls(k,height,x){
  const titles=['黄帝内经','千金要方','本草纲目','汤头歌诀']
  const map=paint(1024,256,c=>{
    titles.forEach((title,i)=>{
      c.save();c.translate(i*256,0)
      c.fillStyle='#f3e8cc';c.fillRect(0,0,256,256)
      c.lineWidth=3;c.strokeStyle='#ac8450';c.strokeRect(10,10,236,236)
      c.textAlign='center';c.font='bold 38px STKaiti,KaiTi,serif';c.fillStyle='#5a2d23';c.fillText(title,128,59)
      c.strokeStyle='#42533c';c.lineWidth=3
      for(const side of [-1,1]){
        c.save();c.translate(121,219);c.rotate(side*(.18+i*.077))
        const len=side<0?129:103
        c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(8,-54,0,-len);c.stroke()
        for(let j=1;j<=6;j++){
          const s=j%2?1:-1
          c.fillStyle=j%2?'#637e4a':'#415e49'
          c.beginPath();c.ellipse(4+s*15,-j*len/8-8,21,4+i, -s*.58,0,tau);c.fill()
        }
        c.fillStyle=['#bc6d47','#d9a139','#926a88','#ab4535'][i]
        for(let j=0;j<6;j++){
          const a=j*tau/6
          c.beginPath();c.arc(8*Math.cos(a),-len+8*Math.sin(a),5,0,tau);c.fill()
        }
        c.restore()
      }
      c.fillStyle='#a23c2c';c.fillRect(202,197,29,32)
      c.fillStyle='#fff3db';c.font='23px KaiTi,serif';c.fillText('杏',216,221);c.restore()
    })
  })
  const p=[],uv=[],ix=[]
  for(const [i,z] of [-4.65,-2.45,2.45,4.65].entries()){
    const y=height(x,z),n=i*4
    k.box(wood,x,y+1.45,z,.16,1.93,2);k.wall(x,z,.18,2,2.39,y)
    for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
      p.push(x+.09,y+.59+1.72*v,z+.94-1.88*u);uv.push((i+u)/4,v)
    }
    ix.push(n,n+1,n+2,n,n+2,n+3)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(ix);geo.computeVertexNormals()
  k.mesh(geo,new T.MeshLambertMaterial({map}),0,0,0,false).name='Xingyuan_GalleryScrolls'
}

function specimenCase(k,x,y,z){
  const sheet=paint(320,336,c=>{
    c.fillStyle='#f2e6c8';c.fillRect(0,0,320,336)
    c.strokeStyle='#846045';c.lineWidth=2;c.strokeRect(8,8,304,320)
    for(const [u,a,h] of [[112,-.36,232],[124,.12,270],[139,.53,219]]){
      c.save();c.translate(u,299);c.rotate(a)
      c.strokeStyle='#795b31';c.lineWidth=3;c.beginPath();c.moveTo(0,0);c.lineTo(0,-h);c.stroke()
      for(let j=1;j<=8;j++){
        const d=j%2?1:-1,b=-h*(.18+j*.093)
        c.fillStyle=j%2?'#798143':'#545f34'
        c.beginPath();c.moveTo(0,b);c.quadraticCurveTo(28*d,b-4,32*d,b-37)
        c.quadraticCurveTo(4*d,b-27,0,b);c.fill()
      }
      c.fillStyle='#984d2d'
      for(let j=-2;j<=2;j++){c.beginPath();c.arc(j*5,-h+Math.abs(j)*5,4,0,tau);c.fill()}
      c.fillStyle='#fff8e6';c.fillRect(-11,-39,22,7);c.restore()
    }
    c.fillStyle='#fff9e9';c.fillRect(184,273,115,38)
    c.fillStyle='#573523';c.font='bold 23px KaiTi,serif';c.fillText('腊叶标本',196,301)
  })
  k.box(bronze,x,y,z,1.56,1.61,.12)
  k.mesh(new T.PlaneGeometry(1.46,1.52),new T.MeshLambertMaterial({map:sheet}),x,y,z+.068,false).name='Xingyuan_Herbarium'
}

// The two open-front teaching buildings and the through gallery share a tiled hip roof.
function apricotBuildings(k,height){
  const {box,wall,sign,beam}=k,slate=0x47575a,red=0x953e2d
  const tile=new T.MeshLambertMaterial({color:slate,side:T.DoubleSide})
  function roof(x,y,z,length,depth,alongZ,label){
    const point=(u,b,v)=>alongZ?[x+v,y+b,z-u]:[x+u,y+b,z+v]
    const a=length/2,b=depth/2,run=a-b*.66,verts=[]
    const corners=[[-a,-b],[a,-b],[a,b],[-a,b]]
    for(let i=0;i<4;i++){
      const [u,v]=corners[i],[p,q]=corners[(i+1)%4]
      const edge=(t,f)=>{
        const dx=(1-t)*u+t*p,dz=(1-t)*v+t*q
        const lift=.23*Math.pow(Math.abs(2*t-1),5)*(1-f)
        return point(dx*(1-f+f*run/a),lift+1.06*f**1.45,dz*(1-f))
      }
      const n=u===p?8:20
      for(let j=0;j<n;j++){
        const t=j/n,s=(j+1)/n
        for(let m=0;m<4;m++){
          const f=m/4,g=(m+1)/4,l=edge(t,f),r=edge(s,f),h=edge(t,g),knee=edge(s,g)
          verts.push(...l,...h,...r)
          if(m!==3||u!==p)verts.push(...r,...h,...knee)
          if(!m)beam(0x293e40,l,r,.11,true)
          if(!j)beam(0x657676,l,h,.105,true)
        }
      }
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.computeVertexNormals()
    k.mesh(geo,tile,0,0,0).name='Xingyuan_'+label
    beam(slate,point(-run-.14,1.07,0),point(run+.14,1.07,0),.19,true)
    box(wood,x,y-.05,z,length-.46,.15,depth-.46,alongZ?[0,pi/2,0]:null)
  }

  const gx=-10.35,gy=height(gx,0)
  k.building?.('gallery:medicine')
  box(0xc7bca7,gx,gy-.056,0,3.68,.11,12.08)
  for(const s of [-1,1]){
    const x=gx+1.56*s
    box(red,x,gy+2.83,0,.23,.3,12.08);box(bronze,x,gy+2.66,0,.24,.045,12.08)
    for(const z of [-5.75,-3.55,-1.35,1.35,3.55,5.75]){
      const y=height(x,z)
      box(ash,x,y+.13,z,.42,.33,.42);box(red,x,y+1.48,z,.226,2.56,.226)
      box(wood,x,y+2.59,z,.36,.16,.56);wall(x,z,.37,.38,2.85,y)
      if(s>0)box(wood,gx,y+2.85,z,3.96,.18,.16)
    }
  }
  roof(gx,gy+3,0,12.92,4.32,true,'MedicineGallery')
  wall(gx,0,4.25,12.8,.36,gy+2.85)
  sign('中医药文化长廊',gx+1.72,gy+2.64,0,3.28,.52,pi/2)
  galleryScrolls(k,height,gx-1.56)
  k.building?.(null)

  for(const s of [-1,1]){
    const x=s*5.95,z=-12.45,y=height(x,z),museum=s===1
    k.building?.(museum?'annex:specimens':'annex:classroom')
    roof(x,y+3.21,z,6.8,5.04,false,museum?'SpecimenHall':'TeachingRoom')
    wall(x,z,6.8,5.04,.25,y+3.1)
    box(0xcfc6b5,x,y-.05,z,5.9,.11,4.38)
    box(ivory,x,y+1.54,z-2,5.68,3.2,.2);wall(x,z-2,5.68,.2,3.16,y)
    for(const d of [-1,1]){
      const u=x+d*2.75
      box(ivory,u,y+1.52,z,.19,3.13,4.02);wall(u,z,.2,4.04,3.16,y)
      box(red,u,y+1.5,z+2,.26,3.12,.26);wall(u,z+2,.26,.26,3.15,y)
      box(wood,x+d*2.05,y+1.32,z+2,1.24,2.71,.16)
      for(let j=0;j<5;j++)box(0xbb9365,x+d*(1.56+j*.21),y+1.59,z+2.1,.075,1.78,.064)
      wall(x+d*2.05,z+2,1.24,.19,2.69,y)
    }
    box(red,x,y+2.85,z+2,5.78,.56,.22)
    sign(museum?'中药标本馆':'中药标本实训室',x,y+2.83,z+2.13,3.22,.53)
    if(museum){
      box(wood,x,y+1.14,z-1.52,4.94,2.3,.66);wall(x,z-1.52,4.94,.67,2.3,y)
      specimenCase(k,x,y+1.345,z-1.14)
      for(let i=-4;i<=4;i++)for(let j=0;j<5;j++){
        if(Math.abs(i)<=1&&j>0)continue
        const u=x+i*.53,b=y+.32+j*.41
        box(0x995737,u,b,z-1.16,.497,.377,.075)
        box(bronze,u,b,z-1.102,.148,.065,.065)
      }
    }else{
      for(const d of [-1,1]){
        const u=x+d*1.83
        box(wood,u,y+.38,z,.88,.85,2.15);box(0xe3d5b8,u,y+.85,z,1.07,.095,2.3)
        wall(u,z,1.06,2.3,.92,y)
        for(const v of [-.76,0,.76]){
          k.cyl(0xb27e49,u,y+1.07,z+v,.17,.35);k.cyl(0x473127,u,y+1.27,z+v,.18,.068)
        }
      }
    }
    k.building?.(null)
  }
}

// Illustrative teaching beds, not a census of the garden's current species.
function herbBeds(k,height,tuft,begin){
  const beds=[[-5.1,9.35,'草本区',0x689443,0xffdf72],[5.1,9.35,'木本区',0x337152,0xf69b63],
    [-5.1,13.5,'藤本区',0x498848,0xd7bbef],[5.1,13.5,'芳香区',0x8aaa58,0xfff1d7]]
  for(const [x,z,title,leaf,bloom] of beds){
    const end=begin('bed')
    const y=height(x,z),vine=title==='藤本区',shrub=title==='木本区'
    k.box(0xb59d82,x,y+.13,z,4.64,.36,1.76)
    k.box(ivory,x,y+.315,z,4.76,.12,1.89)
    k.box(0x694936,x,y+.375,z,4.47,.062,1.6)
    k.wall(x,z,4.75,1.89,vine?1.85:.79,y)
    if(vine){
      for(let j=-3;j<=3;j++)k.box(wood,x+j*.66,y+1.24,z-.15,.072,1.94,.072)
      for(const b of [.87,1.31,1.78])k.box(wood,x,y+b,z-.15,4.27,.064,.085)
      k.box(wood,x,y+2.19,z-.11,2.51,.55,.12)
      k.sign('药用植物园',x,y+2.19,z-.04,2.33,.42)
    }
    const count=shrub?4:7
    for(let i=0;i<count;i++){
      const u=x+((i+.5)/count-.5)*4.34
      if(shrub){
        k.cyl(wood,u,y+.7,z,.059,.72)
        tuft(u,y+1.15,z,.82,.71,leaf);tuft(u,y+1.36,z+.16,.55,.42,bloom,3)
      }else for(const s of [-1,1]){
        const b=y+(vine?1+s*.34:.66),v=z+(vine?-.19:s*.36)
        tuft(u,b,v,.54,vine?.65:.43,leaf,vine?2:1)
        tuft(u,b+.2,v+.07,.38,.31,bloom,3)
      }
    }
    k.box(wood,x,y+.56,z+.87,1.36,.55,.104)
    k.sign(title,x,y+.57,z+.93,1.28,.42,0,true)
    end()
  }
}

// Keep joints and fallen blossoms on the surface, including on both slopes.
function surface(k,id,r,base,height,random,cx,cz){
  const east=id==='06',west=id==='07',slope=id==='15'||id==='31'
  const offset=id==='41'?6:0,size=east||west||slope||id==='35'?512:320
  const map=paint(size,size,(c,w,h)=>{
    c.fillStyle=base;c.fillRect(0,0,w,h)
    c.translate(w/2,h/2);c.scale(w/(2*r),h/(2*r));c.translate(-offset,0)
    function circle(x,z,radius,color,line=0){
      c.beginPath();c.arc(x,z,radius,0,tau)
      if(line){c.strokeStyle=color;c.lineWidth=line;c.stroke()}
      else{c.fillStyle=color;c.fill()}
    }
    if(east||west){
      for(let j=-18;j<18;j++)for(let i=-10;i<10;i++){
        const x=i*1.6+(j%2)*.8,z=j*.8
        c.fillStyle=random()<.5?'#fff9e731':'#60564b10';c.fillRect(x,z,1.6,.8)
        c.strokeStyle='#51494069';c.lineWidth=.044;c.strokeRect(x,z,1.6,.8)
      }
      if(east){
        for(const d of [7,7.48,12.4]){c.strokeStyle='#994531';c.lineWidth=.22;c.strokeRect(-d,-d,d*2,d*2)}
        circle(0,0,2.15,'#bf6240');circle(0,0,2.43,'#9b4b33',.12)
        for(let i=0;i<16;i++){
          c.rotate(tau/16);c.fillStyle=i%2?'#ba603d':'#e7ac56'
          c.beginPath();c.moveTo(-.38,2.65);c.lineTo(0,i%2?4:5.6);c.lineTo(.38,2.65);c.fill()
        }
      }else{
        for(const d of [3.4,7.7,8.18,13.45])circle(0,0,d,'#476a70',d===7.7?.45:.17)
        for(let i=0;i<8;i++){
          c.rotate(tau/8);c.strokeStyle='#628e89';c.lineWidth=.15
          c.beginPath();c.ellipse(0,4.7,1,2.48,0,0,tau);c.stroke()
        }
      }
    }else{
      for(let i=0;i<720;i++)circle(offset+(2*random()-1)*r,(2*random()-1)*r,.1+random()*.92,i%2?'#384e2818':'#f2ed731e')
      if(id==='35')apricotPaths(c)
      if(id==='37'||id==='38'){c.fillStyle='#c7b78c';c.fillRect(-r,-1.15,2*r,2.3)}
      // The approach can bend or split inside the garden. Preserve its full width.
      for(const {points,width} of paths){
        if(!nearPath({points,width},cx,cz,r))continue
        c.beginPath();c.lineJoin='round'
        for(const [x,z] of points)c.lineTo(x-cx,z-cz)
        c.strokeStyle=id==='39'?'#ad7457':'#b9aa82';c.lineWidth=width;c.stroke()
        c.strokeStyle=slope?'#dbc5a0':'#d9d0bd';c.lineWidth=width-.42
        c.setLineDash([.87,.1]);c.stroke();c.setLineDash([])
      }
      if(['15','31','41','42','43'].includes(id))for(let i=0;i<=r;i++){
        const z=(id==='42'||id==='43'?1:-1)*i*.97
        c.fillStyle=i%3?'#ded3b7':'#cbc2ac'
        c.beginPath();c.ellipse(.55*Math.sin(i*.48),z,.94+random()*.29,.4,random()*.19-.095,0,tau);c.fill()
      }
      const petals={'31':'#b85427','35':'#ffdbbc','37':'#f88191','40':'#ffd126','42':'#fff8de','43':'#ffa5b5'}[id]
      if(petals)for(let i=0;i<480;i++)circle((random()-.5)*r*1.35,(random()*2-1)*r,.028+random()*.061,petals)
    }
  })
  // Sample the two slopes every half metre and tuck the rim under the campus turf.
  const geo=new T.BufferGeometry(),p=[0,height(offset,0)-.012,0],uv=[.5,.5],ix=[]
  const steps=slope?2*r:1,n=east?4:64
  for(let j=1;j<=steps+1;j++)for(let i=0;i<n;i++){
    const a=(i+(east?.5:0))*tau/n,d=(j>steps?r:(r-.09)*j/steps)*(east?Math.SQRT2:1)
    const x=Math.cos(a)*d,z=Math.sin(a)*d,b=p.length/3,next=i===n-1?b-i:b+1
    p.push(x,height(x+offset,z)-(j>steps?.09:.012),z);uv.push(.5+x/(2*r),.5-z/(2*r))
    if(j===1)ix.push(0,next,b)
    else ix.push(b-n,next,b,b-n,next-n,next)
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(ix)
  geo.computeVertexNormals()
  k.mesh(geo,new T.MeshLambertMaterial({map}),offset,0,0,false).name='Guide_'+id+'_Ground'
}

// One indexed batch per garden, using the campus leaf and flower atlas.
function foliage(k,id,material,random){
  const batch=new PlantBatch(),tip=new T.Vector3()
  function tuft(x,y,z,w,h,tone,tile=0){
    // Keep six samples per tuft so changing the leaves doesn't shift other plants.
    const angle=random()*tau,light=.89+random()*.19,bloom=tile===3
    const count=bloom?3:4,spread=bloom?.32+random()*.16:.33
    for(let i=0;i<count;i++){
      const f=random(),a=angle+i*turn+.37*f,top=i===count-1
      const r=top?w*.09:w*spread,level=top?.42:i*.14+f*.22-.2
      tip.set(x+Math.cos(a)*r,y+h*level,z+Math.sin(a)*r)
      const size=w*(bloom?.56+.31*f:.85+.23*f),tilt=top?.84+f*.11:.16+i*.15+f*.21
      const bow=!bloom&&(i===0||w>1.3&&top)?Math.min(w,h)*.45:0
      spray(batch,tip,a,size,top?size*.87:h*(.8+f*.22),tilt,tile,tone,light*(bloom?1.15:.83+.15*i),bow)
    }
  }
  function begin(kind){
    const prop=k.scenery?.(kind),start=batch.indices.length
    return ()=>{batch.markProp(prop,start);k.scenery?.(null)}
  }
  return {tuft,begin,finish:()=>batch.draw(k,material,'Guide_'+id+'_Planting')}
}

function plantGarden(k,material,branchGeo,[id,name,cx,cz,r,base]){
  const height=(x,z)=>ground(cx+x,cz+z),random=plantRandom(cx,cz)
  const {box,wall,beam,blob}=k,{tuft,begin,finish}=foliage(k,id,material,random)
  surface(k,id,r,base,height,random,cx,cz)

  // Open tapered limbs share one six-sided shape, including in the baked GLB.
  const up=new T.Vector3(0,1,0),dir=new T.Vector3(),rotation=new T.Quaternion()
  function limb(tone,[x,y,z],[u,b,v],width){
    dir.set(u-x,b-y,v-z)
    const len=dir.length()
    rotation.setFromUnitVectors(up,dir.normalize())
    k.instance(branchGeo,tone,(x+u)/2,(y+b)/2,(z+v)/2,width,len+width*.85,width,rotation)
  }

  function tree(x,z,h,leaf,bloom,fruit){
    const end=begin('sapling')
    const y=height(x,z),a=random()*tau,pine=id==='15',tall=id==='39'
    const fork=[x+.18*Math.cos(a),y+h*(tall?.48:.37),z+.18*Math.sin(a)]
    const bark=new T.Color(pine?0x63564c:0x775541).lerp(new T.Color(0x9c8a73),.27+.24*Math.cos(a))
    const bend=[x+.018*h*Math.sin(a),y+.15*h,z-.015*h*Math.cos(a)]
    limb(bark.clone().multiplyScalar(.76),[x,y-.14,z],bend,h*.036)
    limb(bark,bend,fork,h*.025)
    wall(x,z,h*.046,h*.046,h*.43,y)
    const tip=[x+.42,y+h*.94,z]
    if(pine)limb(bark,fork,tip,h*.018)
    for(let j=0;j<5;j++){
      const angle=a+j*turn,c=Math.cos(angle),s=Math.sin(angle)
      const reach=h*(pine?.22-.041*j:j===4?.035:(tall?.13:.22)*(.8+random()*.32))
      const u=x+c*reach,v=z+s*reach,b=y+h*(pine?.49+j*.115:j===4?.89:.61+j*.05)
      const t=(b-h*.09-fork[1])/(tip[1]-fork[1])
      const branch=pine?fork.map((value,i)=>value+t*(tip[i]-value)):fork
      const elbow=[(branch[0]+u)*.5-s*h*.034,pine?b-h*.07:(branch[1]+b)*.5-h*.04,(branch[2]+v)*.5+c*h*.034]
      const twig=bark.clone().lerp(new T.Color(0xbc9473),.24+.14*s)
      limb(bark,branch,elbow,h*.014);limb(twig,elbow,[u,b,v],h*.009)
      const w=h*(pine?.27-j*.024:tall?.19:.235)*(1+.1*s)
      const tone=new T.Color(leaf).multiplyScalar(.78+j*.092+.09*c)
      tuft(u,b,v,w,h*(pine?.126:tall?.24:.18),tone,pine||tall?1:0)
      if(bloom){
        const blush=new T.Color(bloom).lerp(new T.Color(0xfff2cf),.14+.1*c)
        tuft(u+c*w*.6,b+w*.19,v+s*w*.6,w*.85,w*.68,bloom,3)
        tuft(u-s*w*.48,b+w*.51,v+c*w*.48,w*.72,w*.54,blush,3)
      }
      if(fruit)for(let f=-1;f<=1;f++){
        const d=.54*w*f
        blob(fruit,u+c*w*.49-s*d,b-w*(.4+random()*.24),v+s*w*.49+c*d,.12,.135,.12,null,false)
      }
    }
    end()
  }

  function rocks(x,z,h,tone=ash){
    for(const [dx,dz,s] of [[0,0,1],[-.5,.18,.54],[.32,.32,.36]]){
      const end=begin('rock')
      const u=x+dx*h,v=z+dz*h,y=height(u,v),a=h*s
      blob(tone,u,y+.31*a,v,a*.48,a*.72,a*.39,[.23,random()*pi,-.24])
      wall(u,v,a*.65,a*.54,a*.78,y)
      tuft(u+.25*a,y+.16*a,v+.3*a,.43*a,.24*a,0x84aa48,1)
      end()
    }
  }

  function seat(x,z,len,yaw=0,trim=ivory){
    k.scenery?.('bench')
    const y=height(x,z),rot=[0,yaw,0]
    box(ash,x,y+.17,z,len,.45,.56,rot)
    box(trim,x,y+.43,z,len+.08,.12,.68,rot)
    k.bench(x,y+.49,z,len,-yaw,true)
    wall(x,z,len,.66,.5,y,yaw)
    k.scenery?.(null)
  }

  function marker(x,z,light=false){
    k.scenery?.('sign')
    const yaw=-Math.sign(x)*.44,c=Math.cos(yaw),s=Math.sin(yaw),rot=[0,yaw,0]
    const w=1.12+name.length*.36,y=height(x,z)+1.24
    for(const d of [-w*.37,w*.37]){
      const u=x+c*d,v=z-s*d,floor=height(u,v)-.12
      box(wood,u,(y+floor)/2,v,.135,y-floor,.16,rot)
    }
    box(light?brick:0x344744,x,y,z,w+.14,.84,.17,rot)
    box(bronze,x,y+.43,z,w+.26,.075,.25,rot)
    k.sign(name,x+s*.092,y,z+c*.092,w,.705,yaw,light)
    wall(x,z,w+.14,.2,1.85,y-1.38,yaw)
    k.scenery?.(null)
  }

  function flowerBed(x,z,len,tone,rose=false){
    const end=begin('bed')
    const y=height(x,z)
    box(rose?ash:brick,x,y+.14,z,1.53,.39,len)
    box(ivory,x,y+.36,z,1.66,.115,len+.1)
    box(0x553e2b,x,y+.42,z,1.38,.05,len-.17)
    wall(x,z,1.64,len,.75,y)
    for(let j=0;j<len*2;j++){
      const u=x+(j%2?.29:-.29),v=z-len/2+.32+j*.48,b=y+.72+random()*.14
      tuft(u,b,v,.77,.53,[0x376947,0x578d40,0x609745][j%3]);tuft(u,b+.29,v,.56,.39,tone,3)
      if(rose)for(let i=0;i<3;i++){
        const a=(i+j)*turn,px=u+.26*Math.cos(a),pz=v+.26*Math.sin(a),py=b+.31+.08*Math.sin(a)
        const bud=new T.Color(tone).lerp(new T.Color(0xffefd4),.22+.11*i)
        limb(0x45723d,[u,b-.16,v],[px,py,pz],.013)
        blob(tone,px,py,pz,.092,.078,.092,[0,a,.41],false)
        blob(bud,px,py+.047,pz,.061,.054,.061,[.3,a,0],false)
      }
    }
    end()
  }

  const sides=[-1,1]
  if(id==='yiyuan'){
    marker(-4.8,4.6,true)
    for(const s of sides){
      seat(s*6.5,-4.43,3.65);seat(s*19.5,4.15,4.1)
      flowerBed(s*10.3,-5.82,5.12,s<0?0xf2b3b8:0xffde68,true)
      for(const side of sides)for(const dx of [5.5,15.9,21.4]){
        const x=side*dx,z=s*7.65
        if(s===1&&side===1&&dx<16)continue
        if(!lanes.some(p=>nearPath(p,cx+x,cz+z,1.2)))tree(x,z,5.9+random()*2.4,0x587f3b,dx===15.9?0xffccd1:0)
      }
      for(let i=0;i<13;i++)tuft(s*(3.1+i*.42),.41,-6.52,.78,.61,i%2?0x576e35:0x769941,2)
    }
    rocks(-13.45,5.9,1.88);rocks(16.7,-5.2,1.28)
  }else if(id==='dehui'){
    marker(-3.14,1.84);seat(-3.32,-2.18,2.4,pi/2)
    for(const s of sides)for(const z of [-5.18,4.73])tree(s*3.7,z,6.4,0x577b3e,0xffe2b9)
  }else if(id==='yangxin'||id==='chuncaoGarden'){
    const west=id==='yangxin'
    if(west)marker(-4.9,4.82,true)
    for(let i=0;i<34;i++){
      const a=i*turn,d=8.4+random()*6.6,x=Math.cos(a)*d,z=Math.sin(a)*d
      if(lanes.some(p=>nearPath(p,cx+x,cz+z,1.5)))continue
      if(i%3===0)tree(x,z,5.1+random()*3.6,west?0x537544:0x436e41,i%2?0xffeeb4:0)
      else{
        tuft(x,.47,z,1.72,.75,0x6a913f,1);tuft(x,.77,z,1.25,.47,west?0xffbfa9:0xf7db61,3)
      }
    }
    if(west){
      seat(5,5.4,4.2);rocks(7.2,8.8,2.23);flowerBed(8.21,-6.04,4.2,0xffab86)
    }else{seat(-4.6,5.8,3.4);rocks(4.4,-4.5,2.06)}
  }else if(id==='06'){
    marker(-5.3,-8.8,true)
    for(const s of sides){
      for(const z of [-8.9,8.9])tree(10*s,z,7.2,0x72a84c,0xf67b86)
      flowerBed(10*s,0,10,0xffaa39);seat(8.36*s,0,5.1,pi/2)
      for(let j=0;j<3;j++){
        const x=s*(3.8+j*1.26),y=height(x,-11),h=1.15+j*.61
        k.scenery?.('pillar')
        box(brick,x,y+h/2,-11,1.11,h,.6);box(ivory,x,y+h,-11,1.18,.13,.69)
        wall(x,-11,1.11,.6,h,y)
        k.scenery?.(null)
      }
    }
  }else if(id==='07'){
    marker(5.2,-8.1)
    for(const s of sides){
      for(let i=-3;i<=3;i++){
        const a=i*.262,x=s*Math.cos(a),z=Math.sin(a)
        seat(9.12*x,9.12*z,2.26,pi/2-s*a,0x9d6545)
        tuft(10.32*x,height(10.32*x,10.32*z)+.47,10.32*z,1.45,.85,0x39805d,1)
        if(i%2===0)tree(12*x,12*z,6.8,0x468459,0xfffadb)
      }
    }
  }else if(id==='15'||id==='31'){
    const winter=id==='15'
    marker(winter?-3.45:3.45,-4.3)
    for(let i=0;i<11;i++){
      const a=(i+.5)*tau/11,dist=r*(.54+random()*.32)
      const lateral=Math.sin(a)*dist,z=Math.cos(a)*dist
      if(z>0&&Math.abs(lateral)<3.6)continue
      // Keep the winding stepping stones beyond the summit clear of trunks.
      const x=Math.abs(lateral)<2.4?(winter?2.9:-2.9):lateral
      tree(x,z,(winter?6.4:5.4)+random()*2,winter?0x34705e:[0xc54724,0xe37b2a,0x9e3a28][i%3])
    }
    const end=begin('rock');rockery(k,id,height,tuft);end()
  }else if(id==='37'){
    marker(3.35,-4.3,true)
    for(const s of sides){
      flowerBed(5.8*s,-3.9,4,s>0?0xff839d:0xd01d42,true)
      flowerBed(5.8*s,4.1,5,s>0?0xc91c42:0xff906d,true)
      // Paired climbing-rose arches span the side beds only.
      const end=begin('arch')
      for(const z of [-5.1,-2.7]){
        const x=s*5.8,y=height(x,z),point=a=>[x+1.24*Math.cos(a),y+1.48+1.24*Math.sin(a),z]
        for(const d of sides){
          box(wood,x+d*1.24,y+.72,z,.12,1.57,.12);wall(x+d*1.24,z,.14,.14,1.52,y)
        }
        for(let j=0;j<10;j++){
          const a=pi*j/10,[u,b,v]=point(a)
          beam(wood,point(a),point(a+pi/10),.115,true)
          tuft(u,b,v,.54,.43,0x43834b);tuft(u,b+.1,v+.13,.41,.31,j%2?0xfd91a0:0xed2652,3)
          if(j%2===0&&z< -4)beam(wood,[u,b,z],[u,b,-2.7],.075,true)
        }
      }
      end()
    }
  }else if(id==='38'){
    marker(3.45,-5.5)
    for(const s of sides)for(const i of [0,1])for(const j of [-2,-1,1,2]){
      // Leave the diagonal to the wetland free of both trunks and tree wells.
      const x=s<0&&j<0?-(6.65+4.2*i):s*(4.48+4.2*i)
      const z=Math.sign(j)*(Math.abs(j)*4.48-1.23),y=height(x,z)
      if(paths.some(path=>nearPath(path,cx+x,cz+z,1.95)))continue
      k.cyl(0x876642,x,y-.017,z,1.45,.11)
      tree(x,z,4.3+random()*.97,i?0x627e39:0x48874b,0,[0xfe9a27,0xe44926,0xffdb54][(i+j+2)%3])
    }
  }else if(id==='39'||id==='40'){
    const gold=id==='40'
    marker(3.6,-4.06,!gold)
    for(const s of sides)for(let j=-2;j<=2;j++){
      const x=s*(gold?5.7+Math.sin(j*3+s)*1.16:5.5)
      const z=gold&&j>0?(j===1?3.95:12.35):j*5.06,y=height(x,z)
      if(gold&&paths.some(path=>nearPath(path,cx+x,cz+z,2.6)))continue
      tree(x,z,gold?6.4+random():8.7+random(),gold?0xac9827:0x427655,gold?(j%2?0xffda1f:0xffbb17):0)
      if(gold){
        tuft(x,y+.36,z,1.66,.56,0x92ad39,1);tuft(x,y+.54,z,1.33,.43,0xffd442,3)
      }else{
        k.scenery?.('plaque')
        box(ash,x-s*1.15,y+.21,z+.58,.72,.55,.34)
        box(bronze,x-s*1.15,y+.49,z+.58,.76,.08,.39)
        wall(x-s*1.15,z+.58,.72,.36,.53,y)
        k.scenery?.(null)
      }
    }
    if(!gold)for(const s of sides){
      seat(s*8.2,0,5,pi/2,brick)
      for(const z of [-7.5,-2.5,2.5,7.5])tree(s*10.3,z,8.9,0x57925e)
    }
  }else if(id==='41'){
    // Dry bank only. The shore pinches the path on its -X side.
    marker(3.35,-4.1);rocks(6.4,-1.7,2.7);rocks(9,2.15,1.34);seat(5.1,2.85,3.3)
    for(const [x,z] of [[6,-6],[9,-4],[11,-1.6],[12.6,1.15]])for(let j=0;j<7;j++){
      const u=x+Math.sin(j*turn)*.86,v=z+Math.cos(j*turn)*.96,y=height(u,v),h=3+random()*3.1
      const tip=[u+random()-.5,y+h,v+random()-.5]
      limb(j%2?0x62833e:0x90a644,[u,y-.12,v],tip,.058)
      for(const t of [.51,.74,.94])tuft(u+(tip[0]-u)*t,y+h*t,v+(tip[2]-v)*t,1.07,.71,0x568849,2)
    }
  }else if(id==='35'){
    // Guide-evidence.md, 35: compressed around the map pin with a free north entrance.
    taijiSquare(k,height)
    k.building?.('garden:history');historyWall(k,height);k.building?.(null)
    apricotBuildings(k,height)
    herbBeds(k,height,tuft,begin)
    marker(3.78,17.19,true)
    for(const s of sides){
      for(const [x,z] of [[12.4,9.4],[15.4,3.8],[15.35,-4.4],[12.35,-10.26]])tree(s*x,z,5.6+random(),0x82a649,0xffdbc5)
      rocks(s*12.26,11.15,1.38)
    }
  }else if(id==='42'){
    marker(3.53,-4.7)
    for(const s of sides){
      for(let j=-2;j<=2;j++){
        const x=s*(j%2?7.84:5.66),z=3.72*j
        tree(x,z,4.95+random(),0x588644,0xfffef1,0x78404d)
        if(j%2)seat(5.24*s,z,2.52,pi/2+s*j*.24)
      }
      rocks(8.6*s,.7,1.5)
    }
  }else if(id==='43'){
    marker(-3.48,-4.36,true)
    for(const s of sides){
      for(let j=-2;j<=2;j++)tree(s*(8.2-j*j*.81),4.1*j,5.75+random(),0x84a849,j%2?0xff82ad:0xffb4c6)
      const x=s*4.96,y=height(x,0)
      k.scenery?.('rail')
      for(let j=-6;j<=6;j++)box(brick,x,y+.31,j*.41,.14,.83+.13*Math.cos(j),.235)
      for(const h of [.18,.57])box(wood,x+s*.09,y+h,0,.12,.09,5.15)
      wall(x,0,.25,5.15,.82,y)
      k.scenery?.(null)
      for(let j=-3;j<=3;j++){
        tuft(x+s*.59,y+.34,j*.78,.85,.58,0x508449)
        tuft(x+s*.59,y+.59,j*.78,.58,.49,0xff93ad,3)
      }
    }
  }
  finish()
}

function outerGarden(k,material){
  const {x,z,rx,rz}=apricotPark,random=plantRandom(x,z)
  const turf=new T.CircleGeometry(1,96).rotateX(-pi/2).scale(rx,1,rz)
  k.mesh(turf,new T.MeshLambertMaterial({color:0x95b762}),0,-.061,0,false).name='Xingyuan_PlantingArea'
  const {tuft,finish}=foliage(k,'35_outer',material,random)
  const leaf=[0x49854a,0x87a941,0x396c49,0x719854,0x8b9f47,0x5e9449]
  for(const side of [-1,1])for(const end of [-1,1]){
    for(let j=0;j<14;j++)for(let i=0;i<7;i++){
      const u=side*(10+i*10.4),v=end*(5.6+j*4.17)
      if(Math.hypot(u/rx,v/rz)>.84||Math.hypot(u,v)<26)continue
      if(paths.some(p=>nearPath(p,x+u,z+v,4.54)))continue
      const tone=(3*i+j)%leaf.length
      k.box(0x946345,u,.014,v,8.45,.13,2.18,null,false)
      for(const s of [-1,1])k.box(0xb18e70,u,.125,v+s*1.09,8.52,.22,.1,null,false)
      for(let t=0;t<10;t++){
        const a=u-3.74+t*.83,b=v+random()*.75-.37,h=.44+random()*.61
        tuft(a,.11+h*.48,b,1.28,h,leaf[tone],t%3)
        if(tone%2===1&&t%2)tuft(a,.15+h*.81,b,.44,.38,tone===1?0xe4ad54:0xf0c5d2,3)
      }
    }
  }
  for(let i=0;i<72;i++){
    const a=i*tau/72,u=rx*Math.cos(a)*.79,v=rz*Math.sin(a)*.79
    if(Math.min(Math.abs(u),Math.abs(v))<5.7)continue
    const h=3.6+random()*2.4
    k.cyl(0x674530,u,h*.345,v,.147,h*.71)
    for(let j=0;j<4;j++){
      const b=a+j*turn,dx=Math.sin(b)*1.22,dz=Math.cos(b)*1.22,y=h*(.77+j*.078)
      k.beam(0x634832,[u,h*.48,v],[u+dx,y,v+dz],.086,true)
      tuft(u+dx,y,v+dz,3.65,2.85,leaf[(i+j)%6],j%3)
      if(j===2)tuft(u+dx,y+.55,v+dz,2.44,1.46,0xf1bcb0,3)
    }
  }
  finish()
}

export function guideGardens(k){
  const material=leafMaterial()
  const branchGeo=new T.CylinderGeometry(.63,1,1,6,1,true)
  k.local(apricotPark.x,apricotPark.z,1,1,1,()=>outerGarden(k,material),0,'GuideGarden_35')
  for(const {key,name,point:[x,z],radius} of collegeGardens){
    k.local(x,z,1,1,1,()=>plantGarden(k,material,branchGeo,[key,name,x,z,radius,'#84a760']),0,'CollegeGarden_'+key)
  }
  for(const [id,name,r,base] of gardens){
    const [x,z]=gardenCenters[Number(id)]
    k.local(x,z,1,1,1,()=>plantGarden(k,material,branchGeo,[id,name,x,z,r,base]),0,'GuideGarden_'+id)
  }
}
