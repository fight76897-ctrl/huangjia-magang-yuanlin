import * as T from 'three'
import {paint} from '../../shared/utils/draw.js'
import {patina} from '../../shared/materials/photo-surfaces.js'
import {plantRandom} from '../vegetation/foliage-textures.js'
import {water,wet,ground,nearPath,lanes,entrance,wetlandTrails} from '../map/layout.js'

// The visitor guide marks both banks. Brick paving, whitewashed trunks and braced
// saplings are based on the management committee's planting photos, not a tree survey.
function brickPath(k,points,width,mat){
  const vertices=[],uv=[],triangles=[]
  let length=0
  for(let i=0;i<points.length;i++){
    const [x,z]=points[i],a=points[Math.max(0,i-1)],b=points[Math.min(i+1,points.length-1)]
    const yaw=Math.atan2(b[1]-a[1],b[0]-a[0])
    if(i)length+=Math.hypot(x-a[0],z-a[1])
    for(const sign of [-1,1]){
      const u=x-sign*width*.5*Math.sin(yaw),v=z+sign*width*.5*Math.cos(yaw)
      vertices.push(u,ground(u,v)-.006,v);uv.push((sign+1)*.5,length/width)
    }
    const n=2*i
    if(i)triangles.push(n-2,n-1,n,n,n-1,n+1)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(triangles);geo.computeVertexNormals()
  k.mesh(geo,mat,0,0,0,false).name='Wetland brick path'
}

export function wetlandPark(k){
  const random=plantRandom(16,2026),tau=2*Math.PI
  const map=paint(512,512,(c,w,h)=>{
    c.fillStyle='#d39977';c.fillRect(0,0,w,h)
    const shades=['#af5845','#c16a4f','#bb5440','#b35841','#b96046','#bd6048']
    for(let j=0;j<26;j++)for(let i=-1;i<13;i++){
      c.fillStyle=shades[Math.floor(random()*shades.length)]
      c.fillRect(w*(i+(j%2)*.5)/13,h*j/26,w/13-1.25,h/26-1.5)
    }
    patina(c,'brick',8)
    for(const s of [0,495]){c.fillStyle='#d5c1a6';c.fillRect(s,0,17,512)}
  })
  map.wrapT=T.RepeatWrapping
  const paving=new T.MeshStandardMaterial({map,roughness:.94})
  const {cyl,beam,box,blob}=k
  k.local(0,0,1,1,1,()=>{
    for(const path of wetlandTrails)brickPath(k,path.points,path.width,paving)
    // Generate reeds and floating leaves only on the water side of the real shoreline.
    for(const lake of water)for(const ring of [lake.ring,...lake.holes]){
      for(let j=0;j<ring.length;j++){
        const [x,z]=ring[j],q=ring[(j+1)%ring.length]
        if(z> -637||z< -865||x< -260||x>330)continue
        const d=Math.hypot(q[0]-x,q[1]-z)
        for(let t=random();t<d;t+=1.12+random()*2.6){
          const a=x+(q[0]-x)*t/d,b=z+(q[1]-z)*t/d
          if(lanes.some(l=>nearPath(l,a,b,.86)))continue
          for(let n=0;n<11;n++){
            const angle=random()*tau,r=random()*(n>6?2.7:.82),u=a+r*Math.cos(angle),v=b+r*Math.sin(angle)
            if(!wet(u,v))continue
            if(n>6){
              const size=.11+random()*.21
              blob(n%2?0x4e8e52:0x739f55,u,-.013,v,size,.026,size*.86,[0,angle,.046])
              if(random()<.075)for(let petal=0;petal<6;petal++){
                const f=petal*tau/6
                blob(petal%2?0xf5b1bc:0xffcbd3,u+.062*Math.sin(f),.062,v+.062*Math.cos(f),.055,.096,.041,[.73,f,0])
              }
            }else{
              const h=.47+.77*random(),tip=[u+.21*Math.cos(angle),h,v+.19*Math.sin(angle)]
              beam(n%2?0x657e35:0x94a449,[u,-.11,v],tip,.029,true)
              if(n===1)cyl(0x90552f,...tip,.036,.21)
            }
          }
        }
      }
    }
    // The braces are visual only. Close-up cameras need their full footprint.
    const trees=k.wetlandTrees=[]
    for(const trail of wetlandTrails)for(let i=4;i<trail.points.length-2;i+=7){
      const [x,z]=trail.points[i],q=trail.points[i+1],a=Math.atan2(q[1]-z,q[0]-x)
      for(const s of [-1,1]){
        const u=x-4.75*s*Math.sin(a),v=z+4.75*s*Math.cos(a)
        if(wet(u,v)||ground(u,v)>.05||lanes.some(l=>nearPath(l,u,v,1.25))||trees.some(p=>Math.hypot(u-p[0],v-p[1])<5.8))continue
        trees.push([u,v]);const h=2.64+random()*1.58
        k.scenery?.('sapling')
        cyl(0x71523e,u,h/2-.04,v,.077,h);cyl(0xece4cd,u,.53,v,.081,1.08)
        for(let j=0;j<3;j++){
          const f=tau*j/3+a,dx=Math.sin(f),dz=Math.cos(f)
          beam(0x926e45,[u+dx*.78,0,v+dz*.78],[u,h*.5,v],.042)
          beam(0x634c35,[u,h*.62,v],[u+dx*.72,h-.26,v+dz*.72],.053)
          for(let n=0;n<6;n++){
            const b=f+n*2.4,r=.23+random()*.6
            blob(n===4?0xe5b632:n%2?0x718f3c:0x97ae46,u+dx*.57+r*Math.cos(b),h-.19+random()*.56,v+dz*.57+r*Math.sin(b),.5,.34,.49,[0,f,.22])
          }
        }
        cyl(0x4a564f,u,h*.485,v,.125,.115)
        k.scenery?.(null)
      }
    }
    for(const [x,z,angle] of [[104,-647,0],[-215,-633,.37],[118,-705,Math.PI]]){
      k.scenery?.('parkSign')
      const c=Math.cos(angle),s=Math.sin(angle),rot=[0,angle,0]
      for(const side of [-1,1])box(0x62402e,x+side*c*1.47,.82,z-side*s*1.47,.11,1.67,.12,rot)
      box(0x41604c,x,1.25,z,3.32,.93,.15,rot);box(0x62402e,x,1.76,z,3.54,.13,.42,rot)
      k.sign('湿地公园',x+.09*s,1.26,z+.09*c,2.9,.71,angle)
      k.scenery?.(null)
    }
  },0,'Wetland_Park')
}

export function academicHallEntrance(k){
  const site=entrance(44)
  k.local(...site.point,1,1,1,()=>{
    const {box,wall}=k
    box(0x4a3930,0,1.76,.35,8.2,3.52,.38)
    for(let j=-3;j<=3;j++){
      box(0x3b6268,j*1.09,1.65,.58,1.015,3.06,.11)
      box(0x81a2a0,j*1.09,2.94,.65,1.005,.56,.05)
      box(0xb79968,j*1.09+.39,1.25,.71,.04,.7,.056)
    }
    for(const s of [-1,1])for(const v of [1,4.1]){
      box(0xa34635,s*4.63,2.12,v,.72,4.24,.69);wall(s*4.63,v,.74,.73,4.23)
      box(0xc7bcaa,s*4.63,.41,v,.9,.82,.92);box(0xefe1c6,s*4.63,3.94,v,.98,.29,.96)
    }
    box(0xe3d8c9,0,4.23,2.32,10.88,.34,5.3);box(0x50382c,0,4.47,2.33,11.04,.16,5.4)
    box(0x3c454c,0,4.61,2.33,11.22,.18,5.51);k.sign('学术厅',0,4.16,5.12,4.62,.9)
    for(const x of [-2.8,0,2.8])box(0xfff2ce,x,4,2.83,1.15,.09,.41)
  },site.yaw,'Library_Auditorium')
}
