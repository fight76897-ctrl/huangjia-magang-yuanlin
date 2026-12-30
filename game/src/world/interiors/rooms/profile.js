import {teachingFloor,danceRoom} from '../../map/places.js'
import {chunfengSites,autumnWings,springWings} from '../../map/layout.js'
import {bank,market,seven} from '../../../gameplay/shopping/commerce-catalog.js'

export function roomNames(site,floor=1){
  if(site.id===7&&site.rooms)return [...new Set([...site.rooms,'羽毛球室','形体室','更衣室','器材室'])]
  if(floor===1&&[8,11,12,...chunfengSites].includes(site.id))return ['自习室','书院阅览室','学生厨房','会议室','健身房','活动室','职涯规划室','交流室']
  return site.rooms||Array.from({length:8},(_,i)=>`${floor}0${i+1} 宿舍`)
}

const shared={'健身房':'fitness','会议室':'office','职涯规划室':'office','活动室':'class','交流室':'class','学生厨房':'kitchen','二楼小吃街':'food','二楼爱心妈妈小屋':'staff'}

export function resolveRoom(site,room,floor){
  const tower=site.id===34,qiushi=tower||autumnWings.includes(site.id)
  // Stale links to the old duplicate studios return to the requested lobby.
  if(room===danceRoom&&(site.id!==3||floor!==1))room=''
  if(qiushi&&room)floor=teachingFloor(room)??floor
  const hall=!room,letters=roomNames(site,floor),seed=site.id+(parseInt(room)||letters.indexOf(room)+1)
  const roomType=hall?'lobby':shared[room]||(/办公|借阅服务台|教室管理/.test(room)?'office':/自习|阅览/.test(room)?'library':/研讨|讨论/.test(room)?'class':site.type)
  const corridor=hall&&site.type==='dorm'
  const residence=chunfengSites.includes(site.id),compact=(residence||site.id===11||site.id===8)&&floor>1
  const library=site.type==='library',shop=site.id===24&&room===seven
  const commercial=site.id===24&&[bank,market,seven].includes(room),atm=commercial&&room===bank
  const dorm=roomType==='dorm',bath=dorm&&room==='卫浴'
  const court=room==='主球场',badminton=room==='羽毛球室'
  const academic=springWings.includes(site.id)||qiushi
  const teaching=qiushi?!tower&&!!room&&room!=='心理咨询室':
    springWings.includes(site.id)&&/教室$|自习室|讨论室|教室管理中心|教师休息室/.test(room)||
    site.type!=='library'&&/教室$|示教室$|形体室$/.test(room)
  const lecture=teaching&&room.endsWith('教室')
  const width=tower?4.9:atm?4.5:teaching?9.8:court?18:library?11.4:bath?1.56:dorm?2.79:corridor?11:badminton?9.6:7.9
  const depth=tower?4.85:atm?4.8:teaching?(lecture?12.8:11.8):court?24:library?10:bath?1.91:dorm?5:corridor?(compact?2.38:5.3):badminton?10:8
  const ceiling=atm?3.64:teaching?(lecture?5.1:4.8):court?11:badminton?8:compact||dorm?3.06:4.6
  const guidePos=teaching?[-.98,-depth+4.65]:court?[-4.8,10.6]:library?[-6.4,-1.8]:dorm?[-.46,-.11]:[-1.65,hall?-.9:1.35]
  const spawnZ=tower?depth-2.35:commercial?depth-2.15:bath?.98:corridor&&compact?0:dorm?3.74:depth-3.85
  return {site,room,roomType,floor,width,depth,ceiling,guidePos,spawnZ,letters,seed,library,court,bath,dorm,teaching,shop,
    tower,qiushi,hall,corridor,residence,compact,commercial,academic}
}
