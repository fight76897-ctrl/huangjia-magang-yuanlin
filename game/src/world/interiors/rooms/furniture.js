import {bookcase} from '../room-reading.js'
import {oak,steel,teal} from './palette.js'

export function furniture(k,ctx){
  const {box,cyl,orb,wall}=k,{locations,shop}=ctx
  function table(x,z,w=2.35,d=.91){
    box(oak,x,.86,z,w,.1,d);wall(x,z,w,d,.91)
    for(const a of [-1,1])for(const b of [-1,1])box(steel,x+a*(w/2-.09),.4,z+b*(d/2-.09),.062,.8,.062)
  }
  function chair(x,z,c=teal,yaw=0){
    locations.push({kind:'seat',label:'坐下',x,y:.535,z,yaw})
    box(c,x,.49,z,.52,.09,.5);box(c,x-Math.sin(yaw)*.22,.76,z+Math.cos(yaw)*.22,.52,.53,.075,[0,-yaw,0])
    cyl(steel,x,.235,z,.065,.47);cyl(steel,x,.047,z,.225,.07);wall(x,z,.5,.5,1.027)
  }
  function pc(x,z){
    box(steel,x,1.21,z,.68,.42,.075);box(0x79b6c1,x,1.21,z+.041,.62,.36,.01)
    box(steel,x,1,z,.09,.23,.09);box(0x505853,x,.928,z+.27,.46,.03,.155)
  }
  function plant(x,z){
    if(!shop)wall(x,z,.61,.61,.79)
    cyl(0xc16c3f,x,.32,z,.33,.66);cyl(0x73462c,x,.66,z,.34,.04)
    for(let i=0;i<7;i++)orb(i%2?0x63994a:0x368359,x+Math.sin(i)*.19,1.03,z+Math.cos(i)*.2,.12,.57,.18,[.5*Math.cos(i),0,-.54*Math.sin(i)])
  }
  function stacks(x,z){bookcase(k,ctx,x,z)}
  return {table,chair,pc,plant,stacks}
}
