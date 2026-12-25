import * as T from 'three'
import {bounds,fields} from '../map/layout.js'

// The eastern footway overlaps the estimated doubles sideline. Keep the
// playing surface, net, posts and fence together without editing the survey.
export const courtOffset=field=>field.estimated&&field.kind==='badminton'?-1.6:0

const thickness=.16
const partition=-261.66
const heights={basketball:4.6,tennis:4.2,badminton:3.8}
export const apronMargins={basketball:[1.75,1.55],tennis:[3.3,5.1],badminton:[2.1,1.75]}
const enclosures=[]

// Each entry describes an entire bank of courts. Leave internal run-offs
// open and put gates on the aisles, clear of baskets and centre nets.
function enclosure(kind,estimated){
  const courts=fields.filter(f=>f.kind===kind&&!!f.estimated===estimated)
  if(!courts.length)return
  const area=bounds(courts.flatMap(f=>f.ring)),dx=courtOffset(courts[0])
  const [px,pz]=apronMargins[kind],height=heights[kind],runs=[]
  let left=area.left+dx-px,right=area.right+dx+px,top=area.top-pz,bottom=area.bottom+pz
  // Edges at the 3.8 m east path, including its slanted return. The two
  // racket courts share one partition, built on the tennis side only.
  if(estimated){
    if(kind==='basketball')right=area.right+.16
    if(kind==='tennis'){top=area.top-3.45;right=partition}
    if(kind==='badminton'){left=partition;right=area.right+dx+.4}
  }else{
    if(kind==='tennis')bottom-=.46
    if(kind==='badminton'){top+=.41;bottom+=.15}
  }

  function side(vertical,at,gates){
    const start=vertical?top:left,end=vertical?bottom:right
    let from=start
    function span(to){
      const mid=(from+to)/2,len=to-from
      const x=vertical?at:mid,z=vertical?mid:at
      const w=vertical?thickness:len+thickness,d=vertical?len+thickness:thickness
      runs.push({x,z,w,d,vertical,len,first:from!==start,last:to!==end})
    }
    for(const [center,width] of gates){
      span(center-width/2)
      from=center+width/2
    }
    span(end)
  }
  const horizontal=(z,gates)=>side(false,z,gates),vertical=(x,gates)=>side(true,x,gates)
  if(!estimated){
    const across=kind==='basketball'?[[415,3.2],[451,4.4],[469,3.2]]:[[433,3],[452,4.4],[470,3]]
    const along=kind==='basketball'?[[-283.4,3.6],[-253,3.6]]:
      kind==='tennis'?[[-189,3.2],[-161.5,4],[-134,3.2]]:[[-120,2.6],[-112,2.6]]
    horizontal(top,across);horizontal(bottom,across)
    vertical(left,along);vertical(right,along)
  }else if(kind==='basketball'){
    horizontal(top,[]);horizontal(bottom,[[-315.8,3.2]])
    vertical(left,[]);vertical(right,[[-549,3.6]])
  }else if(kind==='tennis'){
    horizontal(top,[[-269,3]]);horizontal(bottom,[[-265.5,3.2]])
    vertical(left,[[-552,3.2]]);vertical(right,[[-556,2.4],[-548,2.4]])
  }else{
    horizontal(top,[[area.x+dx,2.5]]);horizontal(bottom,[[area.x+dx,2.5]])
    vertical(right,[[-556,2.4],[-548,2.4]])
  }
  enclosures.push({kind,estimated,height,left,right,top,bottom,runs})
}

for(const kind of Object.keys(heights)){
  enclosure(kind,false)
  enclosure(kind,true)
}

// Include the aisles and basket supports up to the actual fence. The east
// court has a narrower return along the adjacent footway.
export const basketballAprons=enclosures.filter(area=>area.kind==='basketball')
  .map(({left,right,top,bottom})=>bounds([[left,top],[right,bottom]]))

// Queryable before the scene exists. Use the exact footprint of each k.wall
// and round its padded corners like the player's collision capsule.
export function courtBarrier(x,z,pad=0){
  const margin=pad+thickness/2
  for(const area of enclosures){
    if(x<area.left-margin||x>area.right+margin||z<area.top-margin||z>area.bottom+margin)continue
    for(const run of area.runs){
      const u=Math.max(0,Math.abs(x-run.x)-run.w/2),v=Math.max(0,Math.abs(z-run.z)-run.d/2)
      if(u*u+v*v<=pad*pad+1e-12)return true
    }
  }
  return false
}

// Seamless crossed wires. Keep the distant mesh translucent as the diamonds
// shrink into the mip levels instead of turning it into a solid wall.
function chainLink(){
  const size=128,pixels=new Uint8Array(size*size*4)
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const diagonal=Math.min(Math.abs(x-y),size-Math.abs(x-y),Math.abs(x+y-size),x+y,2*size-x-y)
    const i=(y*size+x)*4
    pixels[i]=pixels[i+1]=pixels[i+2]=255
    pixels[i+3]=255*T.MathUtils.clamp(4.4-diagonal,0,1)
  }
  const map=new T.DataTexture(pixels,size,size)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter
  map.anisotropy=4;map.needsUpdate=true
  const wire=new T.MeshLambertMaterial({color:0x12684b,map,side:T.DoubleSide,transparent:true,depthWrite:false})
  wire.forceSinglePass=true
  return wire
}

export function courtFencing(k){
  const wire=chainLink(),green=0x176b50,dark=0x114c40,cap=0x439073
  for(const {kind,estimated,height:h,runs} of enclosures){
    const name=`Athletics_Fence_${kind}_${estimated?'east':'west'}`
    const points=[],uv=[],indices=[],posts=new Set(),panels=[]
    k.local(0,0,1,1,1,()=>{
      for(const {x,z,w,d,vertical,len,first,last} of runs){
        panels.push(k.scenery?.('court'))
        k.wall(x,z,w,d,h+.08,-.08)
        const a=vertical?0:1,b=vertical?1:0
        const row=(color,y,r)=>k.box(color,x,y,z,vertical?r:len,r,vertical?len:r,null,false)
        row(dark,.09,.077);row(green,h*.5,.047);row(green,h,.079)
        const bays=Math.ceil(len/3.05)
        for(let j=0;j<=bays;j++){
          const u=len*(j/bays-.5),px=x+a*u,pz=z+b*u
          const key=`${px.toFixed(3)}/${pz.toFixed(3)}`
          if(posts.has(key))continue
          posts.add(key)
          const gate=j===0&&first||j===bays&&last,r=gate?.073:.049
          k.cyl(green,px,h/2,pz,r,h+.16)
          k.cyl(cap,px,h+.088,pz,r+.006,.035)
          k.cyl(dark,px,.105,pz,.079,.28)
          if(gate){
            k.cyl(0xf3d685,px,1.48,pz,.078,.165)
            k.cyl(0xfffae5,px,1.615,pz,.078,.048)
          }
        }
        const i=points.length/3
        for(const v of [0,1])for(const u of [0,1]){
          points.push(x+a*len*(u-.5),.09+(h-.09)*v,z+b*len*(u-.5))
          uv.push(u*len/.115,v*(h-.09)/.158)
        }
        indices.push(i,i+1,i+2,i+2,i+1,i+3)
        k.scenery?.(null)
      }
      const grid=new T.BufferGeometry()
      grid.setAttribute('position',new T.Float32BufferAttribute(points,3))
      grid.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
      grid.setIndex(indices);grid.computeVertexNormals()
      const mesh=k.mesh(grid,wire,0,0,0,false);mesh.name=name
      if(mesh.userData)mesh.userData.panels=panels
    },0,name)
  }
}
