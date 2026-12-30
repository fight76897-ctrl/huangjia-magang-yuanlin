import * as T from 'three'
import {paint} from '../../shared/utils/draw.js'
import {gatePlaza} from '../map/layout.js'

// Use a local seed: the order of the campus-wide tree scatter must not change.
function granite(){
  let seed=591
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const map=paint(1024,1024,(ctx,w,h)=>{
    ctx.fillStyle='#797d7c';ctx.fillRect(0,0,w,h)
    for(let row=0;row<12;row++)for(let i=-1;i<8;i++){
      const x=(i+(row%2)*.5)*128,y=row*h/12,v=148+Math.floor(random()*13)
      ctx.fillStyle=`rgb(${v-5},${v},${v+2})`;ctx.fillRect(x+.7,y+.7,127,84.26)
      ctx.fillStyle='#fffff938';ctx.fillRect(x+1,y+1,126,.95);ctx.fillRect(x+1,y+1,.85,84)
    }
    const data=ctx.getImageData(0,0,w,h)
    for(let i=0;i<data.data.length;i+=4){
      const n=(random()-.5)*24+(random()<.023?-28:0)
      for(let j=0;j<3;j++)data.data[i+j]+=n
    }
    ctx.putImageData(data,0,0)
  })
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.repeat.set(gatePlaza.width/11.4,(gatePlaza.far-gatePlaza.near)/11.4)
  return new T.MeshStandardMaterial({map,roughness:.89,bumpMap:map,bumpScale:.008})
}

// Curved leaflets share a single opaque, double-sided crown mesh for all trees.
function palms(k,trees){
  const xyz=[],rgb=[],ix=[]
  function triangle(a,b,c,tone){
    const i=xyz.length/3
    xyz.push(...a,...b,...c);ix.push(i,i+1,i+2)
    const col=new T.Color(tone)
    for(let j=0;j<3;j++)rgb.push(col.r,col.g,col.b)
  }
  for(const [index,[x,z,h,base]] of trees.entries()){
    for(let j=0;j<14;j++){
      const r=.19+.079*(1-j/14)**2,y=base+(h-base)*(j+.5)/14
      k.cyl(j%3===0?0x827365:0x928371,x,y,z,r,(h-base)/14)
      k.cyl(0x675e4e,x,y+(h-base)/28,z,r+.009,.044)
    }
    k.cyl(0x718245,x,h-.34,z,.219,1.24)
    for(let j=0;j<15;j++){
      const a=2.39996*j+index*1.243,c=Math.cos(a),s=Math.sin(a),age=j/14
      const len=(2.05+age*1.5)*(.96+.095*Math.cos(j*3+index))
      const leaf=(u,w=0,drop=0)=>[x+c*len*u-s*w,h+u*(4.15-1.52*age)-u*u*(2.08+2.6*age)-drop,z+s*len*u+c*w]
      const tone=[0x467236,0x578033,0x33643c,0x5c883b,0x72933f][(j+index)%5]
      for(let i=0;i<10;i++){
        const u=i/10,w=.46*Math.sin(Math.PI*(u+.085))**.65
        for(const side of [-1,1]){
          const tip=leaf(u+.15,w*side,.62*w),end=leaf(u+.212,w*.84*side,.76*w)
          triangle(leaf(u),tip,leaf(u+.109),tone)
          triangle(leaf(u+.109),tip,end,side<0?tone:0x4b7a36)
        }
      }
    }
  }
  const g=new T.BufferGeometry();g.setIndex(ix)
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));g.computeVertexNormals()
  k.mesh(g,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),0,0,0).name='NorthGate_PalmFronds'
}

export function gateSquare(k){
  const {x,width,near,far}=gatePlaza,{box,cyl}=k
  k.local(x,0,1,1,1,()=>{
    const floor=new T.PlaneGeometry(width,far-near).rotateX(-Math.PI/2)
    k.mesh(floor,granite(),0,-.008,(near+far)/2,false).name='NorthGate_Square'
    const stripe=(color,u,z,w,d)=>box(color,u,-.003,z,w,.006,d,null,false)
    const charcoal=0x636e70,silver=0xbfc2bc,red=0x9a6554
    // One continuous transverse stone carpet, with key-patterned corners and flush drains.
    for(const side of [-1,1]){
      const z=29.2+side*15.6
      stripe(charcoal,0,z,38.84,.3);stripe(silver,0,z-side*.29,38.04,.1)
      stripe(charcoal,side*19.27,29.2,.3,30.91);stripe(silver,side*18.98,29.2,.1,30.5)
      for(const a of [-1,1]){
        const u=a*18.1,v=z-side*1.18
        for(const t of [-1,1]){
          stripe(charcoal,u+t*.76,v,.14,1.65);stripe(charcoal,u,v+t*.76,1.38,.14)
        }
        box(red,u,-.003,v,.77,.006,.77,[0,Math.PI/4,0],false)
      }
      for(const dz of [9.9,48.8]){
        stripe(0x475455,side*12.8,dz,24.2,.143)
        for(let i=0;i<72;i++)stripe(0x93958e,side*(.86+i*.336),dz,.026,.15)
      }
      for(let i=0;i<17;i++){
        const v=8.71+i*2.31
        for(const dx of [-.66,.66])stripe(0xcfd1c8,side*19.98+dx,v,.055,.41)
        stripe(0xcfd1c8,side*19.98,v,1.27,.055)
      }
    }
    // Existing raised beds already own the collisions on both sides; the far verge is outside play.
    const trees=[]
    box(0x789449,0,-.176,61.2,149,.19,21.6,null,false)
    box(0x99a18c,0,-.058,51.68,118,.063,2.35,null,false)
    for(const s of [-1,1]){
      for(const [z,h] of [[23,8.5],[33,9.4]])trees.push([s*28,z,h,.59])
      for(let i=0;i<5;i++){
        const u=s*(6.9+i*10.3),z=55.5+(i%2)*2.2
        trees.push([u,z,7.6+.9*Math.sin(i*5+s),-.08])
        for(let j=0;j<7;j++)k.blob(j%2?0x3b703d:0x668537,u+(j-3)*1.36,.38,z-1,1.41,.72+.14*(j%3),1.24)
      }
      // Keep access to both side arches and all short-stay bays unobstructed.
      for(const z of [21,35]){
        cyl(0x4c5c51,26*s,.125,z,.301,.23)
        cyl(0xb99959,26*s,.254,z,.218,.066)
      }
    }
    palms(k,trees)
  },0,'NorthGate_Plaza')
}
