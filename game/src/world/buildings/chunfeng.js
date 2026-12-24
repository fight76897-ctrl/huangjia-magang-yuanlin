import * as T from 'three'
import {paint} from '../../shared/utils/draw.js'
import {chunfengSites} from '../map/layout.js'
import {archive,buildingRecord} from './building-references.js'
import {buildingPalette} from './building-palette.js'
import {patina,reflectedTrees,photoFace} from '../../shared/materials/photo-surfaces.js'

const {wall:vermilion,trim:stone}=buildingPalette(9)
const red=0xa45849,wood=0x57362f,dark=0x352725,ochre=0xce9960
const granite=0xb9b3a9,rail=0x56544a
const lobby=4.55,storey=3.22,eaves=lobby+5*storey

export function residenceKit(k,reference,roof){
  const pane=paint(512,512,c=>{
    const gradient=c.createLinearGradient(0,0,0,512)
    gradient.addColorStop(0,'#213333');gradient.addColorStop(.4,'#628288');gradient.addColorStop(1,'#24372f')
    c.fillStyle=gradient;c.fillRect(0,0,512,512)
    reflectedTrees(c,0,0,512,512,2,.28)
    // The two sliding pairs and frosted side light stay on the original AO shell.
    c.fillStyle='#b2c4bd55';c.fillRect(9,133,118,360)
    for(let u=0;u<4;u++){
      const x=128*u
      c.fillStyle='#233332';c.fillRect(x-5,0,10,512)
      c.fillStyle='#9ba79e';c.fillRect(x+5,9,3,484)
      c.fillStyle='#d2e3dc55';c.fillRect(x+11,12,2,475)
    }
    c.fillStyle='#2b2f2e';c.fillRect(0,121,512,12);c.fillRect(0,493,512,19)
    c.fillStyle='#acb7a8';c.fillRect(0,133,512,3)
    c.lineWidth=18;c.strokeStyle='#443b35';c.strokeRect(0,0,512,512)
  })
  const lit=paint(512,512,c=>{
    c.fillStyle='#000';c.fillRect(0,0,512,512)
    for(let j=0;j<5;j++)for(let i=0;i<6;i++)if((i*5+j*3)%7<3){
      c.fillStyle=(i+j)%3?'#ffdb9c':'#cde4df'
      const y=512-(j+1)*512/5
      for(let p=0;p<4;p++){
        const x=(i+p/4)*512/6+1.6
        c.fillRect(x,y+3,18,20);c.fillRect(x,y+28,18,69)
      }
    }
  })
  pane.wrapS=pane.wrapT=lit.wrapS=lit.wrapT=T.RepeatWrapping;lit.repeat.set(1/6,1/5)
  const glass=new T.MeshStandardMaterial({map:pane,roughness:.32,metalness:.15,emissiveMap:lit,emissive:0xffffff,emissiveIntensity:0,side:T.DoubleSide})
  glass.name='CampusWindows'
  const masonry=new T.MeshStandardMaterial({color:vermilion,roughness:.9,side:T.DoubleSide})
  const brickMap=paint(512,1024,(c,w,h)=>{
    c.fillStyle='#c79f8e';c.fillRect(0,0,w,h)
    const tones=[1,.92,.98,1.06,.95].map(t=>'#'+new T.Color(vermilion).multiplyScalar(t).getHexString())
    for(let j=0;j<48;j++)for(let i=0;i<8;i++){
      c.fillStyle=tones[(j*17+i*7+i*j)%tones.length]
      c.fillRect((i-(j%2)*.5)*76,j*h/48,74,h/48-1.8)
    }
    patina(c,'brick',6)
  })
  const redBrick=new T.MeshStandardMaterial({map:brickMap,bumpMap:brickMap,bumpScale:.011,roughness:.86})
  const doorGlass=new T.MeshStandardMaterial({color:0x64888a,transparent:true,opacity:.35,metalness:.11,roughness:.18,side:T.DoubleSide,depthWrite:false})

  function gardenEntrance(){
    // Front photograph: opening x=312..518, principal piers x=232..311 and 519..601.
    const {box,cyl,wall}=k
    for(const s of [-1,1]){
      for(const [u,rise,width,mat] of [[2.82,3.96,1.57,vermilion],[3.785,3.98,.3,stone],[4.27,4.04,.58,red]]){
        box(mat,s*u,rise/2,1.18,width,rise,2.56);wall(s*u,1.18,width,2.56,rise)
        box(granite,s*u,.165,1.21,width+.046,.34,2.67)
      }
      box(dark,s*3.11,2.22,2.484,.065,3.6,.05)
      for(let i=0;i<3;i++){
        const u=s*(5.2+i*2.22)
        box(red,u,2.06,1.43,.42,4.1,1.43);wall(u,1.43,.42,1.43,4.1)
        box(wood,u,3.87,1.43,.81,.34,1.82)
        box(stone,u,.24,1.45,.56,.49,1.53)
      }
      for(let i=0;i<3;i++)box(wood,s*(2.24+i*.17),3.11+i*.197,2.52,.49+i*.31,.19,.48)
      k.mesh(new T.PlaneGeometry(1.561,3.36),redBrick,s*2.82,2.024,2.471)
      for(const u of [1.23,1.95])box(0x4d4240,s*u,1.49,1.73,.055,2.99,.068)
      for(const y of [.12,1.03,2.95])box(0x4d4240,s*1.59,y,1.73,.76,.062,.069)
      k.mesh(new T.PlaneGeometry(.693,2.8),doorGlass,s*1.59,1.53,1.73)
      const angle=s*1.29
      k.mesh(new T.PlaneGeometry(1.17,2.8),doorGlass,s*1.39,1.53,1.15).rotateY(angle)
      for(const y of [.12,1.03,2.95])box(0x4d4240,s*1.39,y,1.15,1.2,.062,.069,[0,angle,0])
      box(0x4d4240,s*1.55,1.49,.576,.059,2.99,.065)
      cyl(0xd4cec0,s*1.48,1.23,.742,.022,.69)
      box(0x70422e,s*1.94,1.48,.165,.12,2.9,.34)
    }
    box(wood,0,3.02,1.73,4.09,.124,.131)
    k.mesh(new T.PlaneGeometry(3.94,.61),doorGlass,0,3.38,1.73)
    for(let j=-2;j<=2;j++)box(wood,j*.77,3.38,1.73,.047,.65,.08)
    for(const [y,w,h,d,z,mat] of [[3.91,21,.45,3.18,1.27,vermilion],[4.24,22.14,.28,4.24,1.71,wood],[4.47,22.76,.18,4.36,1.78,stone],[4.66,23.12,.23,4.6,1.78,granite]])box(mat,0,y,z,w,h,d)
    box(0x4a2e2b,0,4.72,1.7,21.96,.92,3.88)
    box(granite,0,5.22,1.7,22.4,.13,4.15)
    for(let i=-31;i<=31;i++)box(0x6e3930,i*.348,4.078,2.23,.142,.117,3.13)
    box(granite,0,4.04,3.83,4.24,.82,.54)
    box(0x42312e,0,4.02,4.16,3.79,.63,.14)
    const inscription=paint(910,135,(ctx,w,h)=>{
      ctx.filter='brightness(185%) contrast(110%)'
      ctx.drawImage(reference,325,119,181,27,0,0,w,h)
      const pixels=ctx.getImageData(0,0,w,h),rgb=pixels.data
      for(let j=0;j<rgb.length;j+=4){
        const ink=T.MathUtils.smoothstep(rgb[j+1]-rgb[j],-3,19)
        rgb[j]+=(158-rgb[j])*ink;rgb[j+1]+=(176-rgb[j+1])*ink;rgb[j+2]+=(124-rgb[j+2])*ink
      }
      ctx.putImageData(pixels,0,0)
    })
    inscription.name='Chunfeng plaque - SMU entrance photograph'
    k.mesh(new T.PlaneGeometry(3.74,.557),new T.MeshStandardMaterial({map:inscription,emissiveMap:inscription,emissive:0xffffff,emissiveIntensity:.65}),0,4.02,4.24,false).name='Inscription_春风园'
    {
      photoFace(k,reference,'Defeng',[2.69,2.12,2.557,.51,2.41],[538,192,563,311,1,-1,0])
      for(const [u,h] of [[-2.92,.83],[-2.38,1.22]]){
        cyl(0x353b35,u,.15,2.78,.177,.3);cyl(0xf3e5c1,u,h/2+.19,2.78,.205,h)
        for(let i=-1;i<=1;i++){
          const a=u+i*.168,top=h+.78+.21*Math.cos(i*2)
          k.beam(0x62713c,[u,h,2.78],[a,top,2.76],.018)
          for(let j=0;j<10;j++)k.orb(0xebbb37,a+.106*Math.sin(j*.628),top+.106*Math.cos(j*.628),2.8,.057,.071,.031)
          k.orb(0x74422b,a,top,2.84,.078,.078,.037)
        }
      }
      for(const s of [-1,1]){
        const x=s*5.38
        box(stone,x,2.29,2.52,1.82,2.44,.18);box(wood,x,2.28,2.638,1.54,2.16,.092)
        photoFace(k,reference,`Chunfeng_Sash_${s}`,[x,2.29,2.701,1.82,2.44],[94,176,180,300,-5,-9,2])
        for(let i=0;i<2;i++)box(wood,x,1.92+i*.71,2.723,1.56,.047,.046)
        box(wood,x,2.29,2.724,.048,2.11,.047)
        photoFace(k,reference,`Chunfeng_Pier_${s}`,[s*2.82,2.99,2.493,1.55,1.34],s<0?[240,166,309,241,-4,-5,1]:[520,166,583,241,1,1,0])
      }
    }
    for(let j=0;j<4;j++){
      const rise=(4-j)*.115
      for(const v of [4.21+j*.36,-2.2-j*.36]){
        box(j%2?0xe2c8b8:0xf0ddcb,0,rise/2-.46,v,10.62,rise,.36)
        for(let u=-4;u<=4;u++)box(0xb6a294,u*1.12,rise-.46,v,.014,.004,.36,null,false)
      }
    }
    box(0xe8d6cd,0,-.231,1.005,10.62,.458,6.05)
    for(const s of [-1,1]){
      box(granite,s*6.59,.29,3.09,3.67,.58,1.46);box(stone,s*6.59,.59,3.09,3.75,.095,1.57)
      wall(s*6.59,3.09,3.72,1.43,.85)
      for(let j=0;j<13;j++){
        const x=s*(4.95+j*.264)
        k.blob([0x4c813b,0x648b3f,0x477138][j%3],x,.87,3.15,.42,.41,.6,[.18,j,0])
        for(let n=0;n<4;n++)k.blob([0xc53555,0xe66576,0xefac9b][(j+n)%3],x+.11*Math.sin(n+j),1.16+.1*Math.cos(j*n),3.25+.32*Math.cos(n+j),.106,.104,.095,[0,j,n])
      }
    }
  }

  function throughHall(depth,front,rear){
    const {box,cyl,wall}=k
    for(const s of [-1,1]){
      for(const z of [-1.8,-front+.52,-depth+rear-.52,-depth+1.12]){
        cyl(0x7b3026,1.85*s,1.9,z,.135,3.8);wall(1.85*s,z,.26,.26,3.8)
        if(s>0){
          box(wood,0,3.84,z,4.38,.22,.24)
          box(0xede5d0,0,3.695,z,1.24,.07,.18)
        }
        box(granite,1.85*s,.17,z,.35,.34,.35)
      }
      for(const [z,len] of [[-front/2,front],[-depth+rear/2,rear]]){
        box(0x793d32,2.082*s,.43,z,.09,.86,len)
        box(stone,2.03*s,.91,z,.14,.1,len)
        for(const edge of [-1,1])box(0x87523d,2.07*s,2.17,z+edge*(len/2-.36),.12,4.27,.38)
      }
    }
  }

  function residence(site){
    const {block,yaw,point}=site.passage||site,[x,z]=point,zone=`Chunfeng_${block.id}`
    const span=Math.hypot(block.ring[0][0]-block.ring[1][0],block.ring[0][1]-block.ring[1][1])
    const depth=Math.hypot(block.ring[2][0]-block.ring[1][0],block.ring[2][1]-block.ring[1][1])
    const [a,b,,d]=block.holes[0],length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
    const court=length(a,b),gap=length(a,d),endWidth=(span-court)/2
    const front=depth*(site.id===29?.34:.35),rear=depth-gap-front
    const half=span*.5,count=Math.round((half-3.65)/3.65),bay=(half-3.65)/count
    const surface=(positions,indices,uv,material,name)=>{
      const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
      geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals()
      const mesh=k.mesh(geo,material,0,0,0);mesh.name=name;return mesh
    }
    const corners=block.ring.flatMap(([u,v])=>[u,lobby,v,u,eaves,v])
    const envelope=surface(corners,[0,1,2,2,1,3,2,3,4,4,3,5,4,5,6,6,5,7,6,7,0,0,7,1],Array(16).fill(0),masonry,zone+'_structure')
    const source=buildingRecord(block)
    envelope.userData={...envelope.userData,osmId:block.id,zone,levels:6,source:source.refs.map(key=>archive[key][1]).join(' '),scope:source.uncertainty}
    k.local(x,z,1,1,1,()=>{
      const {box,wall}=k
      box(0xbfb5a2,0,.006,-depth/2,span,.036,depth)
      for(const [z,len,side] of [[-front/2,front,-1],[-depth+rear/2,rear,1]]){
        wall(0,z,span,len,eaves-lobby,lobby)
        box(0xc7bda7,0,lobby-.15,z,span,.3,len)
        const edge=z+side*len/2
        for(const s of [-1,1]){
          const mid=s*(half+2.105)/2
          wall(mid,z,half-2.105,len,lobby);box(0xe2d5bb,mid,2.17,z,half-2.105,4.34,len)
          box(wood,s*3.85,1.43,edge+side*.09,1.84,2.86,.17)
          box(0x436569,s*3.85,1.7,edge+side*.19,1.58,1.86,.09)
          box(0xeadcb8,s*3.85,1.31,edge+side*.27,.055,.74,.067)
        }
        const cols=Math.round(court/3.6)
        for(let j=0;j<=cols;j++){
          const u=(j/cols-.5)*court
          if(Math.abs(u)<2.1)continue
          box(red,u,eaves*.5,edge+side*.38,.26,eaves,.33)
          wall(u,edge+side*.38,.26,.33,4.5)
        }
        for(let i=0;i<5;i++){
          const y=lobby+storey*i
          box(stone,0,y,edge+side*.45,court,.2,1.13)
          box(wood,0,y+1.04,edge+side*.95,court,.089,.077)
          box(0xd5d0c4,0,y+.48,edge+side*.93,court,.75,.12)
          for(let j=0;j<cols;j++){
            const u=((j+.5)/cols-.5)*court
            box(wood,u,y+1.22,edge+side*.044,.96,2.44,.13)
            box(0x3e6469,u+1.13,y+1.69,edge+side*.048,.84,.94,.14)
          }
        }
        box(0x743126,0,eaves+.2,z,span+.9,.39,len+2.41)
        roof(0,eaves+.49,z-side*.49,span+2.54,len+2.88,2.38,false,true,false,true)
      }
      const midZ=-front-gap/2
      for(const s of [-1,1]){
        const u=s*(half-endWidth/2)
        box(stone,u,eaves/2,midZ,endWidth,eaves,gap+.08);wall(u,midZ,endWidth,gap,eaves)
        roof(u,eaves+.52,midZ,endWidth+1.6,gap+.98,1.86,false,true)
        for(let n=0;n<5;n++)box(0xb89b7c,s*(court/2-.48),n*.096+.048,midZ,1.17-n*.18,.096,3.15)
        const len=court/2-5.42,px=s*(court/4+1.18)
        box(granite,px,.21,midZ,len,.42,2.26)
        // The follow camera can dip below the hedge when looking up at the balconies.
        wall(px,midZ,len,2.26,.7+.43)
        box(0x466b3b,px,.45,midZ,len-.28,.29,1.94)
        for(let j=0;j<Math.floor(len*1.7);j++)k.blob([0x588046,0x799446,0x3f6e41][j%3],px-len/2+.45+j*.57,.7,midZ,.51,.43,.87)
      }
      for(const s of [-1,1]){
        for(const v of [0,-depth]){
          const face=v===0?1:-1
          for(let j=0;j<count;j++){
            const bx=s*(3.65+bay*(j+.5)),bz=v+face*.224
            box(wood,bx,2.13,bz,bay-.5,2.64,.38)
            box(0x455963,bx,2.12,bz+face*.22,bay-.72,2.37,.09)
            for(const u of [-.84,0,.84])box(0x67432f,bx+u,2.13,bz+face*.28,.051,2.48,.075)
            box(red,bx+s*bay*.5,2.2,bz,.49,4.4,.66)
            box(granite,bx,.39,bz,bay,.81,.7)
            box(0xd4b99b,bx+s*bay*.5,12.45,v+face*.16,.2,16.13,.39)
            for(let floor=0;floor<5;floor++){
              const y=lobby+storey*floor,offset=v+face*1.52
              box(stone,bx,y+.54,offset,bay-.12,.84,.16)
              box(0x854438,bx,y+1.02,offset,bay,.113,.21)
              box(red,bx+s*bay*.5,y+storey/2,offset,.25,storey,.245)
              box(vermilion,bx,y+.22,offset+face*.094,bay-.39,.074,.037)
              if((j+floor+site.id)%3===1){
                box(0xd5c9b6,bx+s*.93,y+2.32,v+face*.51,.81,.55,.43)
                for(let l=0;l<4;l++)box(rail,bx+s*.93,y+2.17+l*.096,v+face*.751,.67,.03,.035)
              }
              if((j+floor)%4===2){
                box(rail,bx,y+2.48,v+face*1.2,2.18,.032,.04)
                box([0x648aa6,0xdb9b75,0x97b5a8,0xe2dad0][(floor+site.id)%4],bx-.39,y+2.05,v+face*1.19,.53,.87,.034)
              }
            }
          }
          for(let floor=0;floor<=5;floor++){
            const y=lobby+storey*floor
            box(stone,s*(half+3.65)/2,y,v+face*.83,half-3.56,.22,1.81)
            box(wood,s*(half+3.65)/2,y-.116,v+face*1.68,half-3.59,.072,.11)
          }
          const edges=[s*3.68,s*(half-.14)]
          surface([edges[0],lobby,v+face*.11,edges[1],lobby,v+face*.11,edges[1],eaves,v+face*.11,edges[0],eaves,v+face*.11],
            [0,1,2,0,2,3],[0,0,count,0,count,5,0,5],glass,zone+'_windows')
        }
        for(let j=0;j<5;j++){
          const y=lobby+j*storey
          box(granite,s*(half+.09),y,-depth/2,.41,.21,depth+.8)
          for(const d of [.19,.4,.6,.81]){
            box(wood,s*(half+.08),y+1.76,-d*depth,.24,1.94,1.59)
            box(0x526b6b,s*(half+.23),y+1.76,-d*depth,.094,1.77,1.4)
            box(stone,s*(half+.33),y+2.79,-d*depth,.64,.12,1.97)
          }
        }
        for(const d of [0,-depth]){
          const f=d===0?1:-1
          box(stone,3.49*s,12.61,d+f*.76,.22,16.12,.38)
          if(s<0)continue
          box(red,0,12.61,d+f*.26,7.25,16.13,.45)
          for(let j=0;j<5;j++){
            box(dark,0,lobby+1.61+j*storey,d+f*.51,5.02,2.3,.18)
            for(let l=-5;l<=5;l++)box(stone,l*.45,lobby+1.61+j*storey,d+f*.66,.1,2.29,.16)
          }
        }
      }
      throughHall(depth,front,rear)
      for(const s of [-1,1])for(let j=0;j<3;j++)box(j===1?ochre:wood,0,eaves-.13-j*.16,s>0?1.84:-depth-1.84,span+.86,.1,.34)
    },yaw,zone)
    if(site.link)k.local(...site.link.point,1,1,1,gardenEntrance,site.link.yaw,'CollegeGate_Chunfeng',.46)
  }
  return sites=>{
    for(const id of chunfengSites){k.building?.(id);residence(sites[id])}
    k.building?.(null)
  }
}
