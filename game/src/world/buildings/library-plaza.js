import * as T from 'three'
import {paint} from '../../shared/utils/draw.js'
import {lakeSteps} from '../map/layout.js'
import {plantRandom} from '../vegetation/foliage-textures.js'

// Use small, independently oriented samples of the downward face of scene 05.
// The concrete joints belong to the ground plane and keep their real scale.
function concrete(photo){
  const rand=plantRandom(8719295,855)
  const map=paint(1536,1536,(c,w,h)=>{
    c.fillStyle='#858482';c.fillRect(0,0,w,h)
    for(let j=0;j<6;j++)for(let i=0;i<6;i++){
      const v=158+Math.floor(rand()*15)
      c.save();c.translate(128+i*256,128+j*256);c.rotate(Math.floor(rand()*4)*Math.PI/2)
      c.fillStyle=`rgb(${v+6},${v+3},${v-4})`;c.fillRect(-127,-127,254,254)
      c.globalAlpha=.44;c.drawImage(photo,rand()*324,rand()*324,632,632,-127,-127,254,254)
      c.fillStyle='#fff6e5';c.fillRect(-127,-127,253,1.6);c.restore()
    }
  })
  map.wrapS=map.wrapT=T.RepeatWrapping;map.name='Library_05_Concrete'
  return new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.007,roughness:.872,vertexColors:true})
}

export function libraryPlaza(k,photo){
  const [west,east]=lakeSteps,xyz=[],uv=[],colors=[],ix=[]
  const panel=(l,r,a,b,value)=>{
    const n=xyz.length/3
    for(const [x,z] of [[l,a],[l,b],[r,b],[r,a]]){
      xyz.push(x,-.006,z);uv.push((x-3.05)/28.8,(z+463)/28.8);colors.push(value,value,value)
    }
    ix.push(n,n+1,n+2,n,n+2,n+3)
  }
  panel(-31,32,-498.6,-463.4,1)
  for(const s of [west,east]){
    const x=s.x,positive=s.sign>0
    const edges=positive?[32,37.5,x]:[x,-38.9,-31]
    panel(edges[0],edges[1],-495.9,positive?-414:-445.5,positive?1.15:.94)
    panel(edges[1],edges[2],-495.9,positive?-448:-414,positive?.94:1.15)
    // Red garden lanterns and the larger light facing the water on the west.
    for(const d of [-1,1]){
      k.scenery?.('lamp')
      const a=x-s.sign*5.84,b=s.z+d*(s.width/2+1.34)
      k.cyl(0x993e35,a,1.674,b,.073,3.45);k.cyl(0xa55c50,a,.323,b,.128,.69)
      k.cyl(0x903a33,a,3.378,b,.179,.145)
      k.mesh(new T.CylinderGeometry(.229,.142,.41,6),new T.MeshLambertMaterial({color:0xf7e6cc}),a,3.645,b)
      k.mesh(new T.ConeGeometry(.34,.264,6),new T.MeshLambertMaterial({color:0xa73c2d}),a,3.992,b)
      k.orb(0x996039,a,4.139,b,.061,.082,.061);k.wall(a,b,.25,.25,3.46)
      for(let i=0;i<6;i++){
        const t=i*Math.PI/3
        k.beam(0x6a4031,[a+.139*Math.cos(t),3.44,b+.139*Math.sin(t)],[a+.232*Math.cos(t),3.86,b+.232*Math.sin(t)],.021)
      }
      k.scenery?.(null)
    }
    for(let j=0;j<2;j++){
      k.scenery?.('bed')
      const z=s.z+s.width/2+3.1+j*7.1
      k.box(0x7f7668,x-s.sign*1.78,.016,z,3.15,.162,6.92)
      k.box(0x516731,x-s.sign*1.78,.103,z,2.85,.046,6.71)
      for(let i=-5;i<=5;i++)k.blob(i%2?0x648c34:0x567a29,x-s.sign*2.85,.384,z+i*.596,.42,.38,.53,[.07,i,.12])
      k.scenery?.(null)
    }
  }
  const g=new T.BufferGeometry()
  for(const [key,data,size] of [['position',xyz,3],['uv',uv,2],['color',colors,3]])g.setAttribute(key,new T.Float32BufferAttribute(data,size))
  g.setIndex(ix);g.computeVertexNormals()
  k.mesh(g,concrete(photo),0,0,0,false).name='Library_Jinghu_Plaza'
  const x=37.65,z=-477.5
  k.scenery?.('floodlight')
  k.cyl(0x998e82,x,3.61,z,.085,7.28);k.cyl(0x82796e,x,.51,z,.162,1.03)
  k.box(0x5c605f,x,7.26,z,.17,.137,1.88);k.wall(x,z,.31,.31,7.3)
  for(const d of [-1,0,1]){
    k.box(0x514f4a,x,7.42,z+.68*d,.29,.41,.475,[0,d*.28,.3])
    k.box(0xf7f0d0,x+.144,7.438,z+.639*d,.029,.34,.401,[0,d*.28,.3])
  }
  k.scenery?.(null)
}
