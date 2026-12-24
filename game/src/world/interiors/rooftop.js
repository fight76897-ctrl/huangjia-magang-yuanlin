import {footprints,gateway,heading,tower} from '../map/layout.js'
import {teachingFrame} from './teaching-orientation.js'

// Scenic additions to the model, with no assumption of public roof access.
// Follow the teaching wing heights in blocks.js and the flat crown in teachingRoof.
const lift=.48,half=2.6,rail=half+.5
function lookout(id,name,u,v,target){
  const block=footprints.find(b=>b.site===id)
  const {cx,cz,d,yaw}=teachingFrame(block),c=Math.cos(yaw),s=Math.sin(yaw)
  const x=cx+u*c-v*s,z=cz+u*s+v*c
  const eaves=(block.height||block.levels*3.72)+(id===4?.72:.73)
  const y=eaves+(d/2+2.22)*.48*.44-.01+lift
  return [id,{x,z,y,yaw:heading([x,z],target),name,half}]
}

const library=footprints.find(b=>b.site===36).box
export const rooftops=new Map([
  lookout(2,'春华堂一栋 · 北门中轴',-6,2.62,[gateway.x,gateway.z]),
  lookout(17,'春华堂四栋 · 虹桥与凌云塔',-2,-2.68,tower),
  lookout(4,'秋实堂二栋 · 景湖与图书馆',11,-2.84,[library.x,library.z])
])

// The walking square stays world-aligned, inset from the rails by a capsule plus clearance.
export function buildRooftops(k){
  const {box,wall,cyl}=k,metal=0x3e5054,wood=0x85503b,brass=0xc19c61
  for(const [id,{x,y,z}] of rooftops)k.local(x,z,1,1,1,()=>{
    k.building?.(id)
    box(0x646461,0,-lift/2-.025,0,6.29,lift,6.29)
    box(0x455660,0,-.106,0,6.48,.134,6.48)
    box(0x594535,0,-.044,0,6.36,.026,6.36)
    const planks=[0xb48b65,0xc09a73,0xb9906c,0xb48c69,0xc49b73]
    for(let i=0;i<35;i++)box(planks[i%5],0,-.017,(i-17)*.18,6.32,.034,.174,null,false)
    wall(0,0,6.4,6.4,lift,-lift)
    for(const s of [-1,1])for(const alongX of [true,false]){
      const edge=s*rail
      const at=u=>alongX?[u,edge]:[edge,u]
      const span=(color,h,thickness,depth)=>box(color,alongX?0:edge,h,alongX?edge:0,
        alongX?6.31:depth,thickness,alongX?depth:6.31)
      wall(alongX?0:edge,alongX?edge:0,alongX?6.31:.11,alongX?.11:6.31,1.13)
      span(0xa69e8c,.067,.134,.19)
      span(wood,1.083,.075,.115)
      for(const h of [.25,.48,.71,.94])span(metal,h,.019,.019)
      // Keep the tower and bridge framed between two posts.
      const bays=id===17?5:4
      for(let j=alongX?0:1;j<=(alongX?bays:bays-1);j++){
        const [px,pz]=at((2*j/bays-1)*rail)
        box(metal,px,.58,pz,.074,1.05,.074)
        box(brass,px,1.026,pz,.094,.046,.094)
        cyl(metal,px,.166,pz,.081,.078)
      }
    }
    k.building?.(null)
  },0,`Rooftop_${id}`,y)
}
