import * as T from 'three'
import {stadium,trackRails} from '../map/layout.js'

const zone='Athletics_TrackFence',height=4,sill=.19
const enamel=0x176553,shade=0x124c42,collar=0x39816c,cap=0xabc5b9

function wireMesh(){
  // One repeating diamond. Average wire coverage in the mip chain keeps the
  // far bend see-through when individual strands are smaller than a pixel.
  const n=128,data=new Uint8Array(n*n*4)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const a=Math.abs(x-y),b=Math.abs(x+y+1-n),i=4*(y*n+x)
    const d=Math.min(a,n-a,b,n-b)
    data[i]=data[i+1]=data[i+2]=255
    data[i+3]=255*T.MathUtils.clamp(4-d,0,1)
  }
  const map=new T.DataTexture(data,n,n)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.anisotropy=4
  map.needsUpdate=true
  const wire=new T.MeshLambertMaterial({map,color:shade,side:T.DoubleSide,transparent:true,depthWrite:false})
  wire.forceSinglePass=true
  return wire
}

export function trackFence(k){
  const positions=[],uv=[],indices=[],posts=new Map(),panels=[]
  // The bends and the stand returns can share an endpoint in either direction.
  // Only a post with a single attached panel marks the edge of an opening.
  function attach([x,z],yaw,id){
    const key=`${x.toFixed(4)}/${z.toFixed(4)}`
    if(posts.has(key))posts.get(key).end=false
    else posts.set(key,{x,z,yaw,end:true,id})
  }
  k.local(stadium.x,stadium.z,1,1,1,()=>{
    for(const rail of trackRails)for(let j=1;j<rail.length;j++){
      const a=rail[j-1],b=rail[j],dx=b[0]-a[0],dz=b[1]-a[1]
      const len=Math.hypot(dx,dz),yaw=Math.atan2(-dz,dx),x=(a[0]+b[0])/2,z=(a[1]+b[1])/2
      const id=k.scenery?.('track');panels.push(id)
      attach(a,yaw,id);attach(b,yaw,id)
      k.wall(x,z,len+.1,.14,height+.14,-.08,yaw)
      // Sink the ends of each rail into the post, including the angled joins.
      const bar=(color,y,h,d)=>k.box(color,x,y,z,len-.076,h,d,[0,yaw,0],false)
      bar(0xaba795,.041,.19,.136)
      bar(shade,sill,.068,.061)
      bar(enamel,2.08,.045,.045)
      bar(enamel,height,.079,.071)
      const i=positions.length/3,columns=Math.round(len/.114)
      for(const v of [0,1])for(const u of [0,1]){
        positions.push(a[0]+dx*u,v?height:sill,a[1]+dz*u)
        uv.push(u*columns,v*24)
      }
      indices.push(i,i+1,i+2,i+2,i+1,i+3)
    }
    for(const {x,z,yaw,end,id} of posts.values()){
      k.scenery?.(id)
      const width=end?.134:.096
      const part=(color,y,w,h)=>k.box(color,x,y,z,w,h,w,[0,yaw,0],false)
      part(enamel,2,width,4.12)
      part(shade,.117,width+.038,.31)
      part(collar,2.08,width+.016,.091)
      part(cap,4.066,width+.017,.046)
      if(end){
        part(0xe7b950,1.39,width+.006,.15)
        part(0xf6f4df,1.513,width+.006,.048)
      }
    }
    k.scenery?.(null)
    const net=new T.BufferGeometry()
    net.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    net.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    net.setIndex(indices);net.computeVertexNormals()
    const fence=k.mesh(net,wireMesh(),0,0,0,false);fence.name=zone
    if(fence.userData)fence.userData.panels=panels
  },stadium.yaw,zone)
}
