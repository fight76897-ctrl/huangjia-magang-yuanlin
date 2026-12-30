import {Box3,Vector3} from 'three'
import {ground,wet,walkable} from '../../world/map/layout.js'
import {standable} from '../../shared/utils/placement.js'

// Pitch the fuselage to put the two main tyres and the smaller tail tyre on the same plane.
const wheelbase=4.866+1.54,drop=1.31-.442
export const parkedPitch=Math.atan2(drop,wheelbase)+Math.asin((.343-.198)/Math.hypot(drop,wheelbase))
export const gearHeight=1.31*Math.cos(parkedPitch)-1.54*Math.sin(parkedPitch)+.344

export function touchdown(map,garage,span){
  const box=new Box3(),faces=[],spot=new Vector3()
  function inspect(x,z){
    const y=ground(x,z)
    if(wet(x,z)||!walkable(x,z)||map.flooded?.(x,z)||map.bridgeAt?.(x,z)!=null)return null
    for(const d of [2,5.2,span])for(let i=0;i<16;i++){
      const a=x+d*Math.sin(i*Math.PI/8),b=z+d*Math.cos(i*Math.PI/8)
      if(wet(a,b)||!walkable(a,b)||Math.abs(ground(a,b)-y)>.07)return null
    }
    // The flight grid ignores low obstacles. On final approach also test the
    // actual rotor envelope against walls, trees, lane dividers and the fleet.
    box.min.set(x-span,y+.075,z-span);box.max.set(x+span,y+5.5,z+span)
    faces.length=0;map.collision.getBoxTriangles(box,faces)
    if(faces.some(t=>!map.fallen.has(t.structure)&&box.intersectsTriangle(t)))return null
    for(const v of garage?.fleet?.values()??[]){
      if(map.collision.hiddenVehicles?.has(v.id))continue
      if(Math.hypot(v.x-x,v.z-z)<span+Math.hypot(v.width,v.length)/2)return null
    }
    return y+gearHeight
  }
  function exit(position,yaw){
    const c=Math.cos(yaw),s=Math.sin(yaw)
    for(const side of [1,-1]){
      const x=position.x+side*3.8*c+1.8*s,z=position.z+side*3.8*s-1.8*c
      if(!wet(x,z)&&!map.flooded?.(x,z)&&standable(map.collision,x,z))return spot.set(x,ground(x,z),z)
    }
    return null
  }
  return {inspect,exit}
}
