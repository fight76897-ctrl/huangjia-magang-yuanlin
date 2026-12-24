import * as T from 'three'
import {tower as towerPoint,towerAzimuth,towerBase} from '../map/layout.js'
import {northGate} from './north-gate.js'
import wallReference from './screen-reference.jpg'
import screenName from './screen-name.jpg'
import screenSides from './screen-sides.jpg'
import {deyueSurfaces} from '../water/deyue.js'
import lotusImage from '../water/deyue-lotus.jpg'
import slateImage from '../water/deyue-slate.jpg'
import { buildBlocks,buildBridges } from './blocks.js'
import { paint } from '../../shared/utils/draw.js'
import { sites } from '../map/places.js'
import inscription from './gate-inscription.png'
import entrancePhoto from '../map/photos/chunfeng.jpg'
import chuncaoPhoto from '../map/photos/chuncao.jpg'
import chunhuiPhoto from '../map/photos/chunhui.jpg'
import collegesPhoto from '../map/photos/colleges.jpeg'
import towerFront from '../map/photos/towerFront.jpg'
import teachingImage from '../map/photos/teaching.jpg'
import {prepareQiushi} from './qiushi.js'
import {guideGardens} from '../map/guide-gardens.js'
import {wetlandPark,academicHallEntrance} from '../terrain/wetland.js'
import {buildingPalette} from './building-palette.js'
import {prepareSurfaces,glazedTile} from '../../shared/materials/photo-surfaces.js'
import gateImage from '../map/photos/gate.jpg'
import arenaImage from '../map/photos/arena.jpg'
import lakeImage from '../map/photos/lake.jpg'
import pavingImage from './library-paving.jpg'
import {libraryPlaza} from './library-plaza.js'
import {perimeter} from '../roads/perimeter.js'

const red=0xb33523,dark=0x682620,gold=0xe7ae58,woodEdge=0x78402d
const pi=Math.PI

async function gatePlaque(){
  const photo=new Image();photo.src=inscription
  await photo.decode()
  // Separate the gold strokes from the cool stone by colour, keeping the original brush silhouette.
  const map=paint(photo.width,photo.height,(ctx,w,h)=>{
    ctx.drawImage(photo,0,0)
    const image=ctx.getImageData(0,0,w,h),rgb=image.data
    const mask=new Float32Array(w*h)
    for(let j=0;j<mask.length;j++)mask[j]=T.MathUtils.smoothstep(rgb[j*4]-rgb[j*4+2],-14,14)
    for(let j=0;j<mask.length;j++){
      const i=j*4,grain=rgb[i+1]*.11
      const stroke=Math.max(mask[j],.74*Math.max(mask[j-1]||0,mask[j+1]||0,mask[j-w]||0,mask[j+w]||0))
      const shade=1-.42*(mask[j-2*w-2]||0)
      rgb[i]=(82+grain)*shade*(1-stroke)+stroke*255
      rgb[i+1]=(93+grain)*shade*(1-stroke)+stroke*207
      rgb[i+2]=(93+grain)*shade*(1-stroke)+stroke*70
    }
    ctx.putImageData(image,0,0)
  })
  map.name='NorthGate_218s'
  return new T.MeshStandardMaterial({map,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.57,roughness:.62})
}

export async function architecture(k) {
  perimeter(k)
  const {box,beam,cyl,orb,wall,mesh}=k
  const plaque=await gatePlaque()
  const archive=new Image(),chunfeng=new Image(),directory=new Image()
  archive.src=wallReference;chunfeng.src=entrancePhoto;directory.src=teachingImage
  const dormSigns={8:new Image(),11:new Image(),12:new Image()}
  dormSigns[11].src=collegesPhoto
  dormSigns[8].src=chuncaoPhoto;dormSigns[12].src=chunhuiPhoto
  const samples=[gateImage,arenaImage,lakeImage,towerFront].map(src=>Object.assign(new Image(),{src}))
  const [name,sides]=[screenName,screenSides].map(src=>Object.assign(new Image(),{src}))
  const paving=Object.assign(new Image(),{src:pavingImage})
  const textures=[archive,chunfeng,directory,name,sides,paving,...Object.values(dormSigns),...samples]
  const [deyueMaterials]=await Promise.all([deyueSurfaces(lotusImage,slateImage),...textures.map(image=>image.decode())])
  prepareSurfaces(chunfeng,...samples)
  libraryPlaza(k,paving)
  prepareQiushi(directory)
  // The screen faces the gate. Its reverse comes from the inscription archive.
  const relief=(image,x,y,w,h)=>{
    const map=paint(w,h,(ctx,W,H)=>{
      ctx.filter='brightness(112%) contrast(106%)';ctx.drawImage(image,x,y,w,h,0,0,W,H)
    })
    return new T.MeshStandardMaterial({map,roughness:.87,bumpMap:map,bumpScale:.018,emissive:0xffffff,emissiveMap:map,emissiveIntensity:.12})
  }
  const roofMat=glazedTile(buildingPalette(0).roofColor,false),slateMat=glazedTile(buildingPalette(8).roofColor,true)
  // Four sloping surfaces share a ridge. Lift each corner progressively towards the eaves.
  function roof(x,y,z,w,d,h,detail=false,slate=false,pyramid=false,gable=false){
    const half=w/2, depth=d/2, ridge=pyramid?.12:Math.max(.15,half-depth*.74)
    const ridgeColor=slate?0x30405b:0xb97228
    const verts=[],uv=[],idx=[]
    function point(side,u,v){
      const edge=(side===1 || side===3)
      const dx=gable?(edge?half:u*half):edge?ridge+v*(half-ridge):u*(ridge+v*(half-ridge))
      const dz=edge ? u*depth*v : depth*v
      const lift=gable?.06*h*v*v*Math.abs(u)**5:(edge?1-v+v*Math.abs(u)**5:Math.abs(u)**5)*h*(.09+.36*v*v)
      return [x+(side===1||side===0?dx:-dx),y+h*(1-v)*(.99-.38*v)+lift,z+(side===0||side===3?dz:-dz)]
    }
    for(let side=0;side<4;side++){
      if(gable&&side%2)continue
      const n=side%2?14:32, m=7, base=verts.length/3
      for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
        const u=i/n*2-1, v=j/m, p=point(side,u,v)
        verts.push(...p);uv.push((side%2?p[2]:p[0])/1.4,v*depth/1.4)
        const a=base+i+j*(n+1)
        if(i<n&&j<m)idx.push(a,a+n+1,a+1,a+1,a+n+1,a+n+2)
      }
      const steps=detail?24:10
      for(let i=0;i<steps;i++){
        const a=point(side,2*i/steps-1,1),b=point(side,2*(i+1)/steps-1,1)
        beam(0x482d2a,a,b,.18,true)
        if(detail){
          a[1]-=.125;b[1]-=.125;beam(slate?0xc2b392:0xc1713c,a,b,.065,true)
        }
      }
      for(let j=0;j<m;j++)beam(ridgeColor,point(side,1,j/m),point(side,1,(j+1)/m),.104)
      const a=point(side,1,1),b=[x+Math.sign(a[0]-x)*(half+.26),a[1]+h*.24,z+Math.sign(a[2]-z)*(depth+.16)]
      beam(ridgeColor,a,b,.1);orb(slate?ridgeColor:gold,...b,.083,.13,.083)
      if(detail&&side%2===0){
        const count=Math.ceil(w/.245)
        for(let i=0;i<count;i++){
          const u=(i+.5)/count*2-1,[px,py,pz]=point(side,u,1)
          cyl(slate?0x293753:0xa85d33,px,py+.025,pz,.084,.19,[pi/2,0,0])
          box(0x653930,px,py-.22,pz-Math.sign(pz-z)*.43,.095,.14,.97)
        }
      }
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setIndex(idx);geo.computeVertexNormals();mesh(geo,slate?slateMat:roofMat,0,0,0)
    box(slate?0x534443:dark,x,y-.09,z,w-.5,.17,d-.45)
    const peak=gable?half:ridge
    box(ridgeColor,x,y+h+.06,z,peak*2+.5,.26,.33)
    for(const s of [-1,1]){
      cyl(ridgeColor,x+s*peak,y+h+.24,z,.19,.5)
      orb(slate?ridgeColor:0xdd8741,x+s*peak,y+h+.56,z,.135,.21,.135)
      if(!gable)continue
      const face=new T.Shape()
      face.moveTo(-depth,-.1);face.lineTo(-depth,h*.06)
      for(let i=1;i<=14;i++){
        const v=Math.abs(i-7)/7
        face.lineTo(depth*(i-7)/7,h*((1-v)*(.99-.38*v)+.06*v*v))
      }
      face.lineTo(depth,-.1);face.closePath()
      const panel=new T.ExtrudeGeometry(face,{depth:.23,bevelEnabled:false}).rotateY(s*pi/2)
      mesh(panel,new T.MeshStandardMaterial({color:0xb36b56,roughness:.92}),x+s*(half-.62),y,z).name='Residence_Gable'
      for(const end of [-1,1])for(let i=0;i<7;i++){
        const edge=v=>[x+s*(half-.35),y+h*((1-v)*(.99-.38*v)+.06*v*v)-.08,z+end*v*depth]
        beam(0xe7dfd1,edge(i/7),edge((i+1)/7),.18,true)
      }
      box(0x52362f,x+s*(half-.33),y+.66,z,.12,.9,1.11)
      for(let j=-2;j<=2;j++)box(0xd3c8b8,x+s*(half-.25),y+.67+j*.15,z,.09,.069,1.03)
    }
  }

  function tower(){
    const [x,z]=[0,0]
    const tile=glazedTile(buildingPalette(22).roofColor,true)
    const coping=new T.MeshStandardMaterial({color:buildingPalette(22).roofColor,roughness:.64})
    const timber=new T.MeshLambertMaterial({color:0x542e2b})
    const octagon=(r,y,h,mat)=>mesh(new T.CylinderGeometry(r,r,h,8,1,false,pi/8),mat,x,y+h/2,z)
    for(let i=0;i<10;i++){
      const r=i===0?8.2:6.34-(i-1)*.185,y=i*3.41+.565
      octagon(.75*r,y,3.41,timber);octagon(.91*r,y,.21,coping)
      const high=i===9?3.5:1.56
      for(let j=0;j<8;j++){
        const a=j*pi/4,dx=Math.cos(a),dz=Math.sin(a)
        const at=(theta,radius,elevation)=>[x+radius*Math.cos(theta),y+elevation,z+radius*Math.sin(theta)]
        const l=a-pi/8,u=a+pi/8
        const eave=angle=>at(angle,r*1.08,3.23),ridge=angle=>at(angle,i===9?.16:r*.56,2.96+high)
        cyl(0x763b34,...at(l,r*.83,1.59),.146,3.18)
        const entrance=i===0&&(j===2||j===6)
        if(!entrance){
          box(0x322927,x+dx*r*.699,y+1.58,z+dz*r*.699,.21,1.94,r*.32,[0,-a,0])
          for(let bar=-3;bar<=3;bar++){
            const d=bar*r*.042
            box(0x823c2a,x+dx*r*.72-d*dz,y+1.58,z+dz*r*.72+d*dx,.075,2.04,.067,[0,-a,0])
          }
          for(const h of [.36,.76,1.02,2.44])beam(h>2?0x542a26:0x984f42,at(l,r*.91,h),at(u,r*.91,h),h>2?.19:.085,true)
        }
        for(let v=0;!entrance&&v<9;v++){
          const t=v/9,p=at(l,r*.91,.61),q=at(u,r*.91,.61)
          cyl(0x9c6151,p[0]*(1-t)+q[0]*t,p[1],p[2]*(1-t)+q[2]*t,v%3?.032:.061,.88)
        }
        const verts=[],uv=[]
        const section=(t,d)=>{
          const wind=Math.pow(Math.abs(2*t-1),3),theta=l+(u-l)*t
          const radius=(r*.994*(1-d)+(i===9?.154:r*.519)*d)/Math.cos(theta-a)
          return at(theta,radius,2.81+.42*wind*(1-d)+(high+.15)*(.49*d+.51*d*d))
        }
        for(let u0=0;u0<14;u0++){
          const t=u0/14,v=(u0+1)/14
          for(let n=0;n<5;n++){
            const a1=section(t,n/5),a2=section(v,n/5),b1=section(t,(n+1)/5),b2=section(v,(n+1)/5)
            verts.push(a1,b1,a2,a2,b1,b2)
            const pitch=r*.994*Math.tan(pi/8)/.74,run=(i===9?r*.994:r*.475)/1.4
            const u=t*pitch,w=v*pitch,lo=n*run/5,hi=(n+1)*run/5
            uv.push(u,lo,u,hi,w,lo,w,lo,u,hi,w,hi)
          }
          beam(woodEdge,section(t,0),section(v,0),.088,true)
        }
        const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(verts.flat(),3));geo.computeVertexNormals()
        geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
        mesh(geo,tile,0,0,0).name=`Lingyun_Tile_${i}_${j}`;beam(0x825039,eave(l),ridge(l),.105)
        const tip=at(l,r*1.08+.16,3.61)
        beam(0x39383a,eave(l),tip,.062)
        cyl(0x41352d,...at(l,r*1.08,2.99),.016,.41)
        orb(0xb49154,...at(l,r*1.08,2.78),.075,.099,.075)
        if(i===9)beam(0x565044,tip,[0,40.7,0],.012)
      }
    }
    cyl(gold,x,39,z,.12,5.64)
    for(let j=0;j<11;j++){
      const r=.48-.028*j
      cyl(0x62523a,0,37.07+j*.31,0,r,.19);cyl(0xb9a672,0,37.17+j*.31,0,r+.052,.055)
    }
    orb(gold,0,40.56,0,.21,.29,.21);wall(x,z,11,11,37)
  }

  northGate(k,plaque,relief(archive,392,2229,484,123),relief(name,0,0,name.width,name.height),
    [0,250].map(x=>relief(sides,x,0,250,228)))
  k.building?.(22)
  k.local(...towerPoint,1,1,1,tower,pi+towerAzimuth,'Lingyun_Tower',towerBase.podium)
  k.building?.(null)
  buildBlocks(k,roof,roofMat,sites,chunfeng,slateMat,dormSigns,samples[3])
  buildBridges(k,deyueMaterials)
  guideGardens(k)
  wetlandPark(k);k.building?.(1);academicHallEntrance(k);k.building?.(null)
}
