// Campus north is +Z. The full atlas is the source canvas turned by half a turn.
export const plan={width:1400,height:1060,x:530,z:974}
export function worldAt(u,v){
  return {x:(1-u)*plan.width-plan.x,z:(1-v)*plan.height-plan.z}
}
export function atlasPoint(x,z){
  return [plan.width-plan.x-x,plan.height-plan.z-z]
}

// Return offsets from the dial centre. The same matrix rotates the map and its pins.
export function miniView(origin,yaw,scale){
  const c=Math.cos(yaw)*scale,s=Math.sin(yaw)*scale
  function project({x,z},limit=Infinity){
    const dx=x-origin.x,dz=z-origin.z,u=c*dx+s*dz,v=c*dz-s*dx
    const length=Math.hypot(u,v),edge=length>limit,k=edge?limit/length:1
    return {x:u*k,y:v*k,edge}
  }
  return {c,s,project}
}
