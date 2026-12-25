import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { paint,vec } from '../../shared/utils/draw.js'
import {PlantBatch,spray} from './foliage-trees.js'
import {barkTexture,leafMaterial} from './foliage-textures.js'

// The guide shows two wetland markers. The exact tree location is an estimate on the west bank.
export const hill={x:112,z:-670,radius:19,height:4.6}
const plateau=3.7, shoulder=2.1, tau=Math.PI*2
const visitorName='WishTree_VisitorPlaque'
const defaultFaces=new WeakMap()

// Round off the ends of a constant grade so both joins are tangent to level ground.
function elevation(r){
  if(r>=hill.radius)return 0
  if(r<=plateau)return hill.height
  const rise=hill.height/(hill.radius-plateau-shoulder),d=hill.radius-r
  if(d<shoulder)return rise*d*d/(2*shoulder)
  if(r<plateau+shoulder)return hill.height-rise*(r-plateau)**2/(2*shoulder)
  return rise*(d-shoulder/2)
}

export function hillHeight(x,z){
  const dx=x-hill.x,dz=z-hill.z
  if(Math.abs(dx)>=hill.radius||Math.abs(dz)>=hill.radius)return 0
  return elevation(Math.hypot(dx,dz))
}

function geometry(positions,uv,indices){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(indices);g.computeVertexNormals()
  return g
}

function grassSlope(k,random){
  const {radius}=hill, pathX=z=>.55*Math.sin((z-3)*.48)*Math.sin((z-3)*Math.PI/16)
  const map=paint(1024,1024,(c,w,h)=>{
    c.fillStyle='#7fa84f';c.fillRect(0,0,w,h)
    c.translate(w/2,h/2);c.scale(w/(2*radius),h/(2*radius))
    for(let i=0;i<1900;i++){
      c.fillStyle=['#c9d55c24','#2d71432c','#eee48120','#4985492b'][i%4]
      c.beginPath();c.arc((random()-.5)*38,(random()-.5)*38,.17+random()*1.45,0,tau);c.fill()
    }
    const shade=c.createRadialGradient(0,0,.55,0,0,6)
    shade.addColorStop(0,'#503322e0');shade.addColorStop(.4,'#71602c8a');shade.addColorStop(1,'#294b3300')
    c.fillStyle=shade;c.fillRect(-6,-6,12,12)
    c.lineCap='round';c.beginPath();c.moveTo(0,2.4)
    for(let z=2.5;z<20;z+=.2)c.lineTo(pathX(z),z)
    for(const [width,color] of [[2.94,'#ad944537'],[2.55,'#bb9c5670'],[2.23,'#b4955f']]){
      c.lineWidth=width;c.strokeStyle=color;c.stroke()
    }
    // The flagstones share the turf UVs, including across the rounded shoulders.
    for(let i=0;i<31;i++){
      const z=2.24+i*.55,split=random()*.64-.32
      for(const [a,b] of [[-1+random()*.095,split],[split+.043,1-random()*.095]]){
        const v=151+Math.floor(random()*36)
        c.fillStyle=`rgb(${v+12},${v+6},${v-12})`;c.strokeStyle='#836d50';c.lineWidth=.027
        c.beginPath()
        for(const [u,d] of [[a+.08,-.246],[b-.08,-.246],[b,-.16],[b,.22],[a+.05,.246],[a,.17],[a,-.16]]){
          c.lineTo(pathX(z+d)+u,z+d+(random()-.5)*.04)
        }
        c.closePath();c.fill();c.stroke()
      }
    }
    const pixels=c.getImageData(0,0,w,h)
    for(let i=0;i<pixels.data.length;i+=4){
      const v=(random()-.5)*31
      for(let j=0;j<3;j++)pixels.data[i+j]+=v
    }
    c.putImageData(pixels,0,0)
  })
  const p=[0,hill.height,0],uv=[.5,.5],ix=[],sides=96,steps=42
  for(let j=0;j<=steps+1;j++){
    const r=plateau+(radius-plateau)*Math.min(j/steps,1),y=j>steps?-.1:elevation(r)
    for(let i=0;i<sides;i++){
      const a=tau*i/sides,x=r*Math.cos(a),z=r*Math.sin(a),n=1+j*sides+i,next=1+j*sides+(i+1)%sides
      p.push(x,y,z);uv.push(.5+x/(2*radius),.5-z/(2*radius))
      if(j===0)ix.push(0,next,n)
      else ix.push(n-sides,next,n,n-sides,next-sides,next)
    }
  }
  k.mesh(geometry(p,uv,ix),new T.MeshLambertMaterial({map}),0,0,0,false).name='WishTree_Meadow'

  const blades=[]
  for(let i=0;i<5;i++){
    const a=i*tau/5,x=Math.sin(a),z=Math.cos(a)
    blades.push(z*.11,-.04,-x*.11,-z*.11,-.04,x*.11,x*.7,1-i*.095,z*.7)
  }
  const tuft=new T.BufferGeometry()
  tuft.setAttribute('position',new T.Float32BufferAttribute(blades,3));tuft.computeVertexNormals()
  for(let i=0;i<750;i++){
    const a=random()*tau,r=2.6+Math.sqrt(random())*16.2,x=r*Math.cos(a),z=r*Math.sin(a)
    if(z>1.5&&Math.abs(x-pathX(z))<1.38)continue
    const s=.09+random()*.19
    k.instance(tuft,[0x86ac45,0xbbc953,0x54843b,0x679642][i%4],x,elevation(r)-.01,z,s,s,s,[0,a,0],false)
  }
}

// Keep the spreading outer branches open beneath the canopy for the garlands.
function crown(k,clusters,random){
  const batch=new PlantBatch(),tones=[0x396d49,0x538441,0x719e48,0x87ae47,0xa4bf55]
  for(const [x,y,z,size] of clusters){
    const start=random()*tau
    for(let i=0;i<24;i++){
      const a=start+i*2.4,t=(i+random())/24,fringe=i%3===0
      const r=size*(fringe?.97:.73)*Math.sqrt(1-(2*t-1)**2)*(.69+.31*random())
      const tip=vec(x+Math.cos(a)*r,hill.height+y+(t-.5)*size*1.12,z+Math.sin(a)*r)
      const w=size*((fringe?.29:.51)+random()*.27),tone=tones[Math.floor(t*4+random())]
      spray(batch,tip,a+random()-.5,w,w*.87,.19+.61*t+random()*.14,fringe?2:0,tone,1.05,i%3===1?w*.48:0)
    }
  }
  batch.draw(k,leafMaterial(),'WishTree_Leaves')
}

function tree(k,random){
  const branches=[],clusters=[],anchors=[]
  function limb(points,r0,r1,sides=7){
    const curve=new T.CatmullRomCurve3(points.map(v=>vec(...v))),steps=(points.length-1)*3
    const geo=new T.TubeGeometry(curve,steps,1,sides,false),center=vec(0,0,0),v=center.clone()
    const {position,normal,uv}=geo.attributes,length=curve.getLength()
    const colors=[],tone=new T.Color(),phase=branches.length*2.4
    const base=new T.Color(0x795641).lerp(new T.Color(0xac9271),.24+.18*Math.cos(phase))
    for(let i=0;i<=steps;i++){
      const t=i/steps,r=r0*(1-t)+r1*t
      curve.getPointAt(t,center)
      for(let j=0;j<=sides;j++){
        const index=i*(sides+1)+j
        const width=r*(1+.088*Math.sin(3*t+j*5*tau/sides)+.055*Math.cos(j*3*tau/sides))
        v.fromBufferAttribute(normal,index).multiplyScalar(width).add(center)
        position.setXYZ(index,v.x,v.y,v.z);uv.setXY(index,j/sides*Math.ceil(5*r0),t*length/2.2)
        tone.copy(base).multiplyScalar((.64+.4*Math.min(1,Math.max(0,v.y)*.72)+.15*t)*(1+.1*Math.sin(j*tau/sides*3+phase)))
        colors.push(tone.r,tone.g,tone.b)
      }
    }
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));branches.push(geo)
  }
  limb([[0,-.26,0],[.03,.43,0],[-.11,1.42,.04],[.08,2.24,-.03],[-.25,3.56,0]],.72,.34,18)
  k.wall(0,0,1.24,1.24,3.6,hill.height)
  for(let i=0;i<10;i++){
    const a=i*tau/10+.14,dx=Math.sin(a),dz=Math.cos(a),r=1.12+random()*.55
    limb([[0,.92,0],[dx*.44,.34,dz*.44],[dx*.87,.06,dz*.87],[dx*r,-.045,dz*r]],.29,.025)
  }
  for(let i=0;i<9;i++){
    const a=(i+.5)*tau/9,point=(r,y,offset=0)=>[r*Math.sin(a+offset),y,r*Math.cos(a+offset)]
    const h=4.12+random()*.56,r=4.62+random()*.78
    const elbow=point(2.57,h-.82,.06),anchor=point(r,h),fork=point(3.52,h-.26,-.09)
    const tip=point(r+1.28,h+1.63+random()*.55,.05)
    limb([[0,1.88+random()*.65,0],point(1.14,2.96,.12),elbow,fork,anchor,tip],.305,.042,10)
    anchors.push({inner:elbow,outer:anchor})
    clusters.push([...tip,1.58+random()*.4])
    for(const side of [-1,1]){
      const end=point(r+.66,h+1.4+random()*1.14,side*.24)
      limb([fork,point(4.27,h+.67,side*.17),end],.16,.035)
      clusters.push([...end,1.54])
    }
    const top=point(3.44,h+3.37+random()*1.1,.13)
    limb([[-.17,2.92,0],point(1.42,4.47,-.23),point(1.93,5.97,-.16),top],.265,.048,8)
    clusters.push([...top,2.12])
  }
  limb([[-.21,3.12,0],[.38,5.6,.34],[-.56,7.32,.51],[.41,9.3,-.28]],.37,.064,10)
  clusters.push([.41,9.3,-.28,2.64],[-1.33,8.63,.34,2.1])
  const bark=new T.MeshLambertMaterial({map:barkTexture(),vertexColors:true})
  k.mesh(mergeGeometries(branches),bark,0,hill.height,0).name='WishTree_Boughs'
  crown(k,clusters,random)
  return anchors
}

const prayers=['平安喜乐','学有所成','医路繁花','金榜题名','岁岁安康','前程似锦','心想事成','得偿所愿']
const script='KaiTi, STKaiti, "Microsoft YaHei", serif'

function plaqueAtlas(){
  return paint(1024,512,c=>{
    for(const light of [0,1])prayers.forEach((words,i)=>{
      c.save();c.translate(i*128,light*256)
      c.fillStyle=light?'#efc184':'#ad1719';c.fillRect(0,0,128,256)
      for(let u=0;u<128;u+=4){
        c.strokeStyle=u%3?'#68190f24':'#ffde961f';c.lineWidth=1.7
        c.beginPath();c.moveTo(u,0);c.quadraticCurveTo(u-6,124,u,256);c.stroke()
      }
      c.strokeStyle=light?'#a35125':'#ffd376';c.lineWidth=3;c.strokeRect(10,49,108,194)
      c.fillStyle='#582112';c.beginPath();c.arc(64,23,8,0,tau);c.fill();c.stroke()
      c.font=`bold 43px ${script}`;c.textAlign='center';c.textBaseline='middle'
      c.fillStyle=light?'#842d1d':'#ffe391'
      Array.from(words).forEach((ch,j)=>c.fillText(ch,64,81+j*44))
      c.restore()
    })
  })
}

function garlands(k,anchors,random){
  const p=[],uv=[],ix=[],thread=new T.CylinderGeometry(1,1,1,5,1,true),up=vec(0,1,0)
  function cord(a,b,r=.012,color=0xd91c1e){
    const d=vec(...b).sub(vec(...a)),m=vec(...a).addScaledVector(d,.5),length=d.length()
    k.instance(thread,color,m.x,hill.height+m.y,m.z,r,length,r,new T.Quaternion().setFromUnitVectors(up,d.normalize()))
  }
  function hang([x,y,z],drop,h,yaw){
    const top=y-drop,bottom=top-h,light=random()<.82?1:0,tile=Math.floor(random()*prayers.length)
    const co=Math.cos(yaw),si=Math.sin(yaw),start=p.length/3
    const outline=[[-.5,0],[.5,0],[.5,.85],[.32,1],[-.32,1],[-.5,.85]]
    // Use separate UVs for the two faces so the writing also reads from inside the ring.
    for(const face of [1,-1]){
      const n=p.length/3
      for(const [u,v] of outline){
        p.push(x+co*u*h*.49+si*face*.013,bottom+v*h,z-si*u*h*.49+co*face*.013)
        uv.push((tile+.5+face*u*.95)/8,1-(light+.02+.96*(1-v))/2)
      }
      for(let j=1;j<5;j++){
        if(face===1)ix.push(n,n+j,n+j+1)
        else ix.push(n,n+j+1,n+j)
      }
    }
    for(let i=0;i<6;i++){
      const a=start+i,b=start+(i+1)%6
      ix.push(a,a+6,b,b,a+6,b+6)
    }
    cord([x,y,z],[x,top,z],.01)
    cord([x,top+.034,z],[x+.018*si,top-.09*h,z+.018*co],.017,0xf1ae35)
    const tail=.12+random()*.14
    cord([x,bottom,z],[x+.026,bottom-tail,z+.034],.019)
    cord([x,bottom,z],[x,bottom-.052,z],.027,0xf5ac30)
    for(const s of [-1,1])cord([x,bottom-.045,z],[x+.026+s*.029*co,bottom-tail+.01,z+.034-s*.029*si],.007,0xba2923)
  }
  for(const level of ['outer','inner'])anchors.forEach((a,i)=>{
    const from=a[level],to=anchors[(i+1)%anchors.length][level],outer=level==='outer'
    const count=outer?10:5,sag=outer?.35:.17,yaw=Math.atan2(from[2]-to[2],to[0]-from[0])
    const point=t=>from.map((v,j)=>v+(to[j]-v)*t-(j===1?4*t*(1-t)*sag:0))
    let last=from
    for(let j=0;j<count;j++){
      const pos=point((j+.5)/count),h=(outer?.37:.31)+random()*.1
      cord(last,pos,.022);last=pos
      const drop=Math.min(.15+random()*(outer?.78:.3),pos[1]-h-2.62)
      hang(pos,drop,h,yaw+(random()-.5)*.79)
    }
    cord(last,to,.022)
  })
  const x=1.55,z=1.65,y=hill.height
  for(const side of [-1,1]){
    const u=x+side*.9
    k.box(0x623424,u,y+1.02,z,.13,2.04,.15)
    k.box(0xd3bfa1,u,y+.11,z,.32,.22,.36)
    k.box(0xca9136,u,y+1.87,z,.155,.13,.173)
    cord([x+.49*side,1.97,z],[x+.49*side,1.68,z],.024)
  }
  k.box(0x733920,x,y+2,z,2.25,.136,.21)
  k.box(0xd5a149,x,y+2.08,z,2.29,.03,.23)
  k.box(0x753b28,x,y+.85,z,1.81,.075,.08)
  k.wall(x,z,1.96,.23,2.09,y)
  for(let i=0;i<7;i++)hang([x+(i-3)*.23,.85,z],.08+random()*.11,.33,random()*.5-.25)
  const material=new T.MeshLambertMaterial({map:plaqueAtlas()})
  k.mesh(geometry(p,uv,ix),material,0,y,0).name='WishTree_HangingWishes'
  k.box(0x7b291c,x,y+1.34,z,1.48,.744,.084)
  const map=paint(1024,512,ctx=>drawWish(ctx,'愿你所愿，皆有回响'),true)
  defaultFaces.set(map,map.image)
  const face=new T.MeshLambertMaterial({map,emissive:0xffffff,emissiveMap:map,emissiveIntensity:.22})
  k.mesh(new T.PlaneGeometry(1.44,.72),face,x,y+1.34,z+.045,false).name=visitorName
}

function drawWish(c,text){
  c.save()
  const wood=c.createLinearGradient(0,0,0,512)
  wood.addColorStop(0,'#a82e20');wood.addColorStop(.48,'#8d1914');wood.addColorStop(1,'#661711')
  c.fillStyle=wood;c.fillRect(0,0,1024,512)
  for(let i=0;i<130;i++){
    const y=4*i
    c.strokeStyle=i%3?'#42100a26':'#f89b5424';c.lineWidth=2
    c.beginPath();c.moveTo(0,y);c.bezierCurveTo(350,y+12*Math.sin(i),712,y-10,1024,y);c.stroke()
  }
  c.strokeStyle='#ecb358';c.lineWidth=6;c.strokeRect(17,17,990,478)
  c.lineWidth=2;c.strokeRect(32,32,960,448)
  for(const x of [34,990])for(const y of [34,478]){
    c.fillStyle='#f6c569';c.beginPath();c.arc(x,y,10,0,tau);c.fill()
  }
  const chars=Array.from(text)
  const rows=Math.min(4,Math.ceil(chars.length/10)),columns=Math.ceil(chars.length/rows)
  const size=Math.max(1,Math.floor(Math.min(135,355/rows,900/columns)))
  c.font=`bold ${size}px ${script}`;c.textAlign='center';c.textBaseline='middle'
  c.fillStyle='#ffe597';c.shadowColor='#430c07';c.shadowBlur=4;c.shadowOffsetY=3
  for(let i=0;i<rows;i++){
    c.fillText(chars.slice(i*columns,(i+1)*columns).join(''),512,260+(i-(rows-1)/2)*size*1.15,906)
  }
  c.restore()
}

export function setWishText(scene,text){
  const map=scene.getObjectByName(visitorName)?.material.map
  const original=defaultFaces.get(map)
  if(!original)return false
  const message=String(text??'').trim().replace(/\s+/gu,' ')
  if(!message)map.image=original
  else{
    if(map.image===original)map.image=original.cloneNode(false)
    drawWish(map.image.getContext('2d'),message)
  }
  map.needsUpdate=true
  return true
}

export function wishTree(k){
  // A local seed keeps the game and offline export in sync without altering campus foliage.
  let seed=302514
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  k.local(hill.x,hill.z,1,1,1,()=>{
    grassSlope(k,random)
    k.scenery?.('wish')
    const anchors=tree(k,random)
    garlands(k,anchors,random)
    k.scenery?.(null)
  },0,'WishTree')
}
