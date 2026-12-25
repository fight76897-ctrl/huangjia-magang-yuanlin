import * as T from 'three'
import {waterLevel,berthedBoats} from '../map/layout.js'
import {paint} from '../../shared/utils/draw.js'
import {patina} from '../../shared/materials/photo-surfaces.js'
import {plantRandom} from '../vegetation/foliage-textures.js'

function granite(){
  const rng=plantRandom(5,855)
  const map=paint(768,512,(c,w,h)=>{
    c.fillStyle='#847e75';c.fillRect(0,0,w,h)
    for(let j=0;j<4;j++)for(let i=-1;i<4;i++){
      const x=192*(i+(j%2)*.5),y=j*128,t=180+Math.round(16*rng())
      c.fillStyle=`rgb(${t+5},${t+3},${t-5})`;c.fillRect(x+1,y+1,190,126)
      c.fillStyle='#f9f9ed88';c.fillRect(x+2,y+2,189,2)
      c.fillStyle='#746e5a4d';c.fillRect(x+2,y+124,189,2)
    }
    patina(c,'stone',11)
  })
  map.wrapS=map.wrapT=T.RepeatWrapping
  return new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.009,roughness:.83,vertexColors:true})
}

// Each slab extends behind the next riser, leaving a narrower return at
// either end. Expose only the visible coping so there are no floating rails.
export function waterStairs(k,s){
  const side=s.sign>0?'West':'East',base=waterLevel-.42
  k.local(s.x,s.z,1,1,1,()=>{
    const verts=[],uv=[],colors=[],triangles=[]
    const topFace=(d,u,y,tint)=>{
      verts.push(d*s.sign,y,u);uv.push((u+19)/6.48,d/4.32)
      colors.push(tint,tint,tint)
    }
    for(const [i,{depth,half,top}] of s.levels.entries()){
      const n=verts.length/3,wet=i>=4,tint=wet?.68:1
      const color=wet?0x797969:0x9e9a93
      k.box(color,s.sign*depth/2,(top+base)/2,0,depth,top-base-.006,2*half)
      topFace(0,-half,top,tint);topFace(0,half,top,tint)
      topFace(depth,half,top,tint);topFace(depth,-half,top,tint)
      if(s.sign>0)triangles.push(n,n+1,n+2,n,n+2,n+3)
      else triangles.push(n,n+2,n+1,n,n+3,n+2)
      k.box(wet?0x999786:0xdcd7cb,s.sign*(depth-.026),top-.023,0,.067,.05,2*half+.02)
      k.box(wet?0x616759:0x837e71,s.sign*depth,top-.066,0,.009,.032,half*2)
      for(const end of [-1,1])k.box(0xc2beb3,s.sign*depth/2,top-.029,end*half,depth,.058,.048)
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(verts,3))
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(triangles);g.computeVertexNormals()
    k.mesh(g,granite(),0,0,0,false).name=side+'_Jinghu_Granite'
    k.box(0xcac6ba,-s.sign*.19,-.044,0,.38,.091,s.width)
    for(const z of s.posts){
      k.scenery?.('bollard')
      const x=s.postX-s.x
      k.cyl(0x939188,x,.073,z,.187,.158)
      k.cyl(0xbab8ae,x,.246,z,.153,.269)
      k.cyl(0x898b7f,x,.383,z,.139,.044)
      k.cyl(0xcfcfc7,x,.433,z,.151,.066)
      k.wall(x,z,.306,.306,.47)
      k.scenery?.(null)
    }
    for(const end of [-1,1]){
      const z=end*(s.width*.5+.41),x=-s.sign*.38
      k.scenery?.('lifering')
      k.box(0xbeb9ad,x,.57,z,.37,1.18,.37);k.box(0xe2dfd4,x,1.19,z,.44,.12,.44)
      k.wall(x,z,.38,.38,1.26)
      const ring=new T.TorusGeometry(.294,.064,8,40).rotateY(Math.PI/2)
      k.mesh(ring,new T.MeshStandardMaterial({color:0xe84824}),x-s.sign*.25,.68,z).name=side+'_LifeRing'
      for(const a of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
        k.box(0xfff7df,x-s.sign*.251,.68+.293*Math.cos(a),z+.293*Math.sin(a),.131,.132,.104,[a,0,0])
      }
      k.scenery?.(null)
    }
    for(let j=-6;j<=6;j++){
      const z=j*(s.levels.at(-1).half-.22)/6,x=s.sign*(s.length+.54)
      k.scenery?.('bollard')
      k.cyl(0x484f48,x,waterLevel+.05,z,.079,.63)
      k.cyl(0xe1dbd1,x,waterLevel+.367,z,.085,.13)
      k.scenery?.(null)
    }
  },0,side+'_LakeSteps')
}

// Low freeboard training hulls seen abreast of the steps in DJI_0855.
// The decorated dragon boat has its own detailed hull and drum.
export function mooredCraft(k){
  const skin=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.56})
  for(const [index,boat] of berthedBoats.entries()){
    const {point:[x,z],length,color,dragon}=boat,sign=Math.sign(x),dark=color===0x343e43
    if(!dragon)k.scenery?.('boat')
    k.local(x,z,1,1,1,()=>{
      const vertices=[],colors=[],indices=[]
      const span=t=>.066+.514*(1-Math.abs(t)**2.65),sheer=t=>.21*Math.abs(t)**4
      if(!dragon){
        for(let j=0;j<=36;j++){
          const t=j/18-1,w=span(t),h=sheer(t),v=t*length/2
          const strip=[[-1,.32,color],[-.86,-.073,color],[0,-.16,color],[.86,-.073,color],[1,.32,color],
            [.91,.32,0xe0daca],[.7,.036,0xb2b0a0],[-.7,.036,0xb2b0a0],[-.91,.32,0xe0daca],[-1,.32,0xe0daca]]
          for(const [i,[u,y,tone]] of strip.entries()){
            const a=vertices.length/3,n=strip.length
            vertices.push(u*w,y+h,v);colors.push(...new T.Color(tone).toArray())
            if(i&&j)indices.push(a-n-1,a-n,a,a-n-1,a,a-1)
          }
        }
        const g=new T.BufferGeometry()
        g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
        g.setIndex(indices);g.computeVertexNormals()
        k.mesh(g,skin,0,0,0).name='Jinghu_TrainingHull_'+index
        for(let j=-5;j<=5;j++){
          const t=j*.148
          k.box(dark?0x66584f:index===2?0x4e897b:0xd3ccc0,0,.254+sheer(t),t*length/2,span(t)*1.9,.075,.229)
        }
        for(const s of [-1,1]){
          k.box(color,0,.339,s*length*.478,.145,.389,.047)
          for(let j=0;j<24;j++){
            const at=t=>[s*span(t),.318+sheer(t),t*length/2]
            k.beam(dark?0x2b2e30:0xf7eeda,at(j/12-1),at((j+1)/12-1),.052)
          }
        }
      }
      for(const s of [-1,1]){
        const end=s*length*.31
        const a=[-sign*.48,.335,end],b=[-sign*.94,.234,end+s*.327],c=[-sign*1.72,.28,end+s*.68]
        k.beam(0x79634b,a,b,.026);k.beam(0x79634b,b,c,.026)
        k.cyl(0x514f45,c[0],.039,c[2],.065,.61)
      }
    },0,'Jinghu_Berth_'+index,waterLevel)
    k.scenery?.(null)
  }
}
