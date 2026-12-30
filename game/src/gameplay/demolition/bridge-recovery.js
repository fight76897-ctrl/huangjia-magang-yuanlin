import {Vector3} from 'three'
import {bridges,ground,nearPath,wet,gateway} from '../../world/map/layout.js'
import {standable} from '../../shared/utils/placement.js'

// A collapsed span exists only in this round. The shared campus still has its deck.
export function bridgeRecovery(map,start){
  const last=new Vector3()
  function reset(){last.copy(start)}
  function safe(x,z,tank,yaw){
    if(wet(x,z)||!standable(map.collision,x,z,tank?1.1:.335))return false
    if(!tank)return true
    for(const d of [-1.25,1.25]){
      const a=x+Math.sin(yaw)*d,b=z-Math.cos(yaw)*d
      if(wet(a,b)||Math.abs(ground(x,z)-ground(a,b))>.21||!standable(map.collision,a,b,1.1))return false
    }
    return true
  }
  function recover(pos,tank=false,yaw=0){
    if(!map.flooded(pos.x,pos.z)){
      if(last.distanceToSquared(pos)>4&&!wet(pos.x,pos.z))last.copy(pos)
      return false
    }
    const span=bridges.find(b=>map.fallen.has('bridge:'+b.id)&&nearPath(b,pos.x,pos.z,.4))
    const ends=span?[span.points[0],span.points.at(-1)]:[]
    const distance=([x,z])=>Math.hypot(x-pos.x,z-pos.z)
    ends.sort((a,b)=>distance(a)-distance(b))
    for(const [x,z] of [...ends,[last.x,last.z],[start.x,start.z],[gateway.x,30]]){
      for(let r=0;r<=14;r+=1)for(let i=0;i<(r?16:1);i++){
        const a=x+Math.cos(i*Math.PI/8)*r,b=z+Math.sin(i*Math.PI/8)*r
        if(!safe(a,b,tank,yaw))continue
        pos.set(a,ground(a,b),b);last.copy(pos);return true
      }
    }
    return false
  }
  reset();return {recover,reset}
}
