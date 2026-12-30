import {sites,teachingFloor,danceRoom} from '../../map/places.js'
import {linksFrom} from '../teaching-access.js'
import {wood} from './palette.js'

export function teachingLobby(k,ctx){
  const {box,sign}=k
  const {site,floor,width,depth,letters,doors,locations,academic,qiushi,tower,windowPane,plant,solid,portal}=ctx
  const names=letters.filter(name=>academic?(teachingFloor(name)??1)===floor:floor===1)
  if(floor===1&&site.id===3)names.push(danceRoom)
  const links=floor===2?linksFrom(site.id):[]
  const tone=qiushi?0x325965:0x974438
  for(const side of [-1,1]){
    windowPane(side*(width-.18),2.26,0,tower?5.4:11.4,2.42,-side*Math.PI/2)
    box(tone,side*(width-.27),1.07,0,.19,.14,depth*2-1.09)
    box(tone,side*1.25,.009,0,.064,.012,depth*2-.65)
    if(tower){
      plant(side*4.1,-1.86)
      solid(wood,side*3.46,.96,1.83,.58,.49)
      locations.push({kind:'seat',label:'休息',x:side*3.46,y:.49,z:.96,yaw:0})
    }else{
      for(const z of [-5.4,4.2])plant(side*6.7,z)
      solid(wood,side*5.35,2.55,3.21,.58,.49)
    }
  }
  sign(`${site.name} · ${floor}F`,0,4.05,-depth+.27,5.43,.76,0,true)
  // The tower has two links but only room for three plaques per wall.
  const entries=names.map(name=>({name}))
  entries.push({levels:true})
  for(const [i,gallery] of links.entries()){
    const to=gallery.exits.filter(e=>e.site!==site.id).map(e=>sites[e.site].name.slice(3)).join('、')
    const name=qiushi?'连廊至'+to:'二层连廊'+(links.length>1?i+1:'')
    if(tower){
      const x=i?3.05:-3.05,z=depth-.23
      portal(x,z,name,Math.PI);doors.push({x,z,name,gallery})
    }else entries.push({name,gallery})
  }
  for(const [i,entry] of entries.entries()){
    const x=(i-(entries.length-1)/2)*Math.min(3.64,14.6/entries.length),z=-depth+.23
    portal(x,z,entry.name||(qiushi?'楼梯间':'楼层与房间'));doors.push({x,z,...entry})
  }
}
