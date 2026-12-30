import {teachingInterior} from '../teaching-interiors.js'
import {libraryRoom} from '../../buildings/library.js'
import {readingRoom} from '../room-reading.js'
import {arenaInterior} from '../../props/sports.js'
import {shopInterior} from '../../../gameplay/shopping/convenience.js'
import {commerceRoom} from '../../../gameplay/shopping/commerce-rooms.js'
import {diningRoom,publicRoom,foyerDetails,sportRoom,qiushiTowerRoom} from '../room-public.js'
import {dormCorridor} from './dorm-corridor.js'
import {teachingLobby} from './teaching-lobby.js'
import {generalLobby} from './lobby.js'
import {bathroom} from './bathroom.js'
import {dormRoom} from './dorm.js'
import {auditorium} from './auditorium.js'
import {kitchen} from './kitchen.js'
import {fitness} from './fitness.js'
import {staffRoom} from './staff.js'
import {clinic} from './clinic.js'
import {rotunda} from './rotunda.js'
import {towerRoom} from './tower.js'
import {roomActivities} from './activities.js'
import {livedIn} from './lived-in.js'

function arena(k,ctx){
  const {room,width,depth}=ctx
  arenaInterior(k,{room,width,depth})
  sportRoom(k,ctx)
}
function commercialRoom(k,ctx){
  const {box,wall,sign}=k,{solid,plant,shop,guidePos}=ctx
  if(shop)guidePos.splice(0,2,...shopInterior(k,{box,wall,sign,solid,plant}))
  ctx.detachShoppers=commerceRoom(k,ctx)
}
function library(k,ctx){
  libraryRoom(k,ctx)
  readingRoom(k,ctx)
}

// More specific destinations win. A builder may decline with false (e.g. a teaching office).
const builders=[
  [c=>c.tower&&c.room,qiushiTowerRoom],
  [c=>c.teaching,teachingInterior],
  [c=>c.court||c.room==='社团活动室',arena],
  [c=>c.commercial,commercialRoom],
  [c=>c.library,library],
  [c=>c.corridor,dormCorridor],
  [c=>c.hall&&(c.academic||c.site.id===33),teachingLobby],
  [c=>c.hall,generalLobby],
  [c=>c.bath,bathroom],
  [c=>c.dorm,dormRoom],
  [c=>c.room.endsWith('报告厅'),auditorium],
  [c=>c.roomType==='food'||c.room==='一楼饼屋',diningRoom],
  [c=>c.site.type==='gym'&&c.roomType!=='fitness',sportRoom],
  [c=>c.roomType==='kitchen',kitchen],
  [c=>c.roomType==='fitness',fitness],
  [c=>c.roomType==='staff',staffRoom],
  [c=>c.roomType==='clinic',clinic],
  [c=>c.roomType==='rotunda',rotunda],
  [c=>c.roomType==='tower',towerRoom],
  [()=>true,publicRoom]
]

export function buildRoom(k,ctx){
  for(const [matches,build] of builders){
    if(matches(ctx)&&build(k,ctx)!==false)break
  }
  // These additions follow the base layout: their order determines interaction order.
  const {hall,library,tower,roomType,room,commercial,dorm,teaching,depth,ceiling}=ctx
  if(hall&&!library&&!tower)foyerDetails(k,ctx)
  if(!hall&&(['staff','clinic','tower','fitness','rotunda','kitchen'].includes(roomType)||room.endsWith('报告厅')))publicRoom(k,ctx)
  if(!commercial&&!hall&&!dorm&&!library&&!teaching&&!['clinic','rotunda'].includes(roomType)&&!room.endsWith('报告厅'))k.sign(room,0,3.92,-depth+.32,4.33,.66,0,true)
  if(teaching)k.sign(room,0,ceiling-.53,depth-.32,4.33,.66,Math.PI,true)
  roomActivities(ctx)
  livedIn(k,ctx)
}
