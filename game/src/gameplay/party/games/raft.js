// A round raft whose rim is cut into pieces that shake and then drop into the
// lake, one after another. The order is the same on every screen.
import * as T from 'three'
import {waterLevel} from '../../../world/map/layout.js'
import {shuffle} from '../arena.js'

export function sectors(art,{x,z,top,inner,outer,count,colors,start,gap,random}){
  const step=Math.PI*2/count
  const hub=art.cyl(inner,inner,.45,colors[0],x,top-.225,z,undefined,48)
  const order=shuffle([...Array(count).keys()],random)
  const pieces=order.map((k,i)=>{
    const shape=new T.Shape(),a0=k*step+.012,a1=(k+1)*step-.012
    shape.absarc(0,0,outer,a0,a1,false);shape.absarc(0,0,inner+.02,a1,a0,true)
    const geometry=new T.ExtrudeGeometry(shape,{depth:.4,bevelEnabled:false,curveSegments:8})
    // Laid flat: the shape's y becomes world z.
    geometry.rotateX(Math.PI/2)
    const mesh=art.add(geometry,colors[(k+1)%colors.length],x,top,z)
    return {k,mesh,at:start+i*gap,fallen:false}
  })
  const byIndex=[];for(const p of pieces)byIndex[p.k]=p
  let time=0,radius=inner
  const closing=start+count*gap+6
  const index=angle=>Math.floor((((angle%(Math.PI*2))+Math.PI*2)%(Math.PI*2))/step)%count
  return {
    get scale(){return radius/inner},
    // Is there still a plank under this point?
    holds(px,pz){
      const dx=px-x,dz=pz-z,d=Math.hypot(dx,dz)
      if(d<radius)return true
      if(d>outer)return false
      return time<byIndex[index(Math.atan2(dz,dx))].at
    },
    // How far one can walk in this direction.
    edge(angle){return time<byIndex[index(angle)].at-1.2?outer:radius},
    update(now,dt,chime){
      time=now
      // After the rim is gone two cautious players must still meet.
      radius=Math.max(0,inner-Math.max(0,now-closing)*.24)
      hub.scale.set(radius/inner,1,radius/inner)
      for(const p of pieces){
        const left=p.at-now
        if(left>1.2){p.mesh.position.set(x,top,z);p.mesh.rotation.set(0,0,0);p.mesh.visible=true}
        else if(left>0)p.mesh.position.set(x+(Math.random()-.5)*.07,top+(Math.random()-.5)*.05,z+(Math.random()-.5)*.07)
        else{
          if(!p.fallen){p.fallen=true;chime?.(110,.3,.09,60)}
          const t=-left,mid=(p.k+.5)*step
          p.mesh.position.set(x+Math.cos(mid)*t*.5,Math.max(waterLevel-.6,top-t*t*5),z+Math.sin(mid)*t*.5)
          p.mesh.visible=t<1.3
        }
      }
    }
  }
}
