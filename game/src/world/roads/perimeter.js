import {boundary,gateway,mixPoint} from '../map/layout.js'

// Split the surveyed ring at the north approach and the end of the east road.
export function wallSections(){
  const sections=[]
  for(const [i,a] of boundary.entries()){
    const b=boundary[(i+1)%boundary.length],length=Math.hypot(b[0]-a[0],b[1]-a[1])
    const road=([x,z])=>Math.hypot(x+379.37,z+327.53)<.2
    if(a[1]>40&&b[1]>40&&a[0]<gateway.x&&b[0]>gateway.x){
      const at=x=>mixPoint(a,b,(x-a[0])/(b[0]-a[0]))
      sections.push([a,at(gateway.x-27)],[at(gateway.x+27),b])
    }else sections.push([road(a)?mixPoint(a,b,4.6/length):a,road(b)?mixPoint(b,a,4.6/length):b])
  }
  return sections
}

export function perimeter(k){
  for(const [a,b] of wallSections()){
    const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz),yaw=Math.atan2(dz,dx)
    const bays=Math.ceil(length/5.4)
    k.local(a[0],a[1],1,1,1,()=>{
      // Short runs let the renderer cull stretches behind the camera.
      for(let i=0;i<bays;i++){
        k.scenery?.('wall')
        const w=length/bays,x=i*w+w*.5
        k.box(0x817f77,x,.17,0,w,.56,.41)
        k.box(0xd9d4be,x,1.24,0,w,1.64,.26)
        k.box(0x995044,x,1.88,0,w,.1,.29)
        k.box(0x434f4f,x,2.1,0,w,.14,.43)
        k.wall(x,0,w,.41,2.26)
        for(const px of i===bays-1?[i*w,length]:[i*w]){
          k.box(0xa65442,px,1.11,0,.49,2.34,.49)
          k.box(0xe0d6bc,px,2.23,0,.55,.12,.55)
          k.box(0x40504e,px,2.34,0,.64,.13,.64)
        }
        k.scenery?.(null)
      }
    },yaw,'Campus_Perimeter')
  }
}
