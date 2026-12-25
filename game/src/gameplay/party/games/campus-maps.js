import {hong,tower,entrance} from '../../../world/map/layout.js'

const library=entrance(1)
// Opposing approaches on the campus paths. These are spawn anchors only.
export const campusMaps=[
  {id:'hong',name:'虹桥两岸',ends:hong.points},
  {id:'library',name:'图书馆广场',ends:[[library.x-31,library.z+13],[library.x+29,library.z+13]]},
  {id:'tower',name:'凌云塔',ends:[[tower[0]+3,tower[1]+24],[tower[0]+28,tower[1]-11]]},
  {id:'lake',name:'景湖西岸',ends:[[-37,-439],[-37,-484]]}
]
export const waterMap=id=>campusMaps.find(m=>m.id===id)??campusMaps[0]
export const shootingMap=id=>campusMaps.find(m=>m.id===id)??campusMaps[1]
