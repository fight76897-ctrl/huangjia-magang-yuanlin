import {Activity,Store,Wrench,UserRoundSearch,createElement} from 'lucide'
import {profiles} from '../../narrative/characters/named-profiles.js'
import {currentSpots,encounterTarget} from '../../gameplay/today/agenda.js'
import {market,seven,bank} from '../../gameplay/shopping/commerce-catalog.js'
import {sites,commerceDoors,fieldView} from '../../world/map/places.js'
import {dock,shopDoor,stadium,trackPoint,stairApproach,wishPoint} from '../../world/map/layout.js'
import {accessible} from '../../world/map/routes.js'
import {wrapBay} from '../../world/roads/wrap-bay.js'
import {tennisCourt} from '../../gameplay/sports/court/racket-match.js'
import './map-layers.css'

export const kinds={
  activity:{label:'活动',glyph:Activity},store:{label:'商店',glyph:Store},
  wrap:{label:'改装',glyph:Wrench},character:{label:'角色',glyph:UserRoundSearch}
}
export const layerIcon=kind=>createElement(kinds[kind].glyph,{'aria-hidden':'true'})
const toDoor=id=>stairApproach(id)??sites[id]
const shop=room=>room===seven?shopDoor:commerceDoors.find(d=>d.room===room)
const pair=([x,z])=>({x,z})
const track=fieldView('track')
const staticPoints=[
  ['activity','pull','引体向上','田径场西侧',pair(trackPoint(-stadium.radius-1.28,-8)),'户外健身 单杠'],
  ['activity','sprint','短跑检录','田径场入口',{x:track.x+1,z:track.z},'运动会 跑步 60米'],
  ['activity','tennis','网球对抗','网球场',tennisCourt,'网球单打'],
  ['activity','rowing','景湖划船','景湖西阶',dock,'划桨'],
  ['activity','garden','食堂菜园','菜畦入口',fieldView('garden'),'种菜 浇水 收菜'],
  ['activity','wish','挂许愿牌','湿地公园',wishPoint,'祈福'],
  ['activity','gym','健身房','综合馆 · 健身房',toDoor(7),'哑铃 弯举'],
  ['activity','basket','自由投篮','综合馆 · 主球场',toDoor(7),'练习 篮球 罚球'],
  ['activity','badminton','羽毛球练习','综合馆 · 羽毛球室',toDoor(7)],
  ['activity','dance','街舞练习','秋实堂一栋 · 一楼舞房',toDoor(3),'跳舞 合练'],
  ['activity','study','图书馆自习','图书馆 · 自习室',toDoor(1),'学习 阅读'],
  ['activity','anatomy','局解学习','秋实堂四栋 · 2F 局解实验室',toDoor(20),'医学 解剖'],
  ['store','seven','校园便利店','如意坊 · 便利店入口',shop(seven),'便利店'],
  ['store','market','生活超市','如意坊 · 超市入口',shop(market),'日用品'],
  ['store','bank','自助银行','如意坊 · 银行入口',shop(bank),'ATM 取款 存款 充值'],
  ['store','bakery','一楼饼屋','如意坊 · 一楼',toDoor(24),'面包'],
  ['store','snacks','二楼小吃街','如意坊 · 二楼',toDoor(24),'档口 夜宵'],
  ['store','taoran','陶然轩','一楼自选餐厅',toDoor(14),'第一食堂 饭堂'],
  ['store','canteen','第二食堂','一楼餐厅',toDoor(41),'餐饮 饭堂'],
  ['wrap',wrapBay.id,wrapBay.name,'西广场停车场 · 进场车道',wrapBay.approach,'改装 改裝 车辆 车衣 贴膜 换色']
]

function point(kind,id,name,detail,where,aliases=''){
  if(!where||!Number.isFinite(where.x)||!Number.isFinite(where.z)||!accessible(where.x,where.z))return null
  return {kind,id:`${kind}:${id}`,name,detail,aliases,tip:`导航到${name} · ${detail}`,category:kinds[kind].label,x:where.x,z:where.z,
    ...(where.via?{via:where.via}:{})}
}
const fixed=staticPoints.map(args=>point(...args)).filter(Boolean)
export function layerPoints(state,api={}){
  const points=fixed.slice()
  // The phone and the atlas use the same opening hours, weather exclusions and approach side.
  for(const spot of currentSpots({state,todaySpots:api.todaySpots})){
    const where=spot.target,until=spot.until?` · 至 ${spot.until}`:''
    points.push(point('activity',spot.id,spot.name,spot.place+until,where,'聚点 摊位'))
  }
  if(!state.quiet&&state.crowdDensity!==0)for(const profile of profiles){
    const aim=encounterTarget(profile,state)
    if(!aim||aim.later)continue
    // A room's x/z are metres in a local scene. Send users to its exterior, never those coordinates.
    const {stop}=aim
    const where=stop.site===24&&shop(stop.room)||aim.target
    points.push(point('character',profile.id,profile.name,aim.location,where,`${profile.role} ${stop.room??''} 人物 同学`))
  }
  return points.filter(Boolean)
}

const label=point=>point.name+' · '+point.detail
export function mapLayers(state,api){
  let stamp='',all=[],shown=[],revision=0
  const enabled=new Set(['store','wrap'])
  const refresh=()=>{shown=all.filter(p=>enabled.has(p.kind));revision++}
  function update(){
    const minute=Math.floor(state.hour*60),now=[minute,state.raining,state.weather,state.quiet,state.crowdDensity===0,
      state.activity,state.memory?.get('security:wanted')===true,state.inside?.site?.id,state.inside?.room].join('|')
    if(now===stamp)return revision
    stamp=now;all=layerPoints(state,api);refresh()
    // Only retarget a route owned by this layer, not a mission, manual pin or phone detour.
    const target=state.waypoint?.target
    if(target?.layerId){
      const fresh=all.find(p=>p.id===target.layerId)
      if(!fresh)state.waypoint=null
      else if(fresh.x!==target.x||fresh.z!==target.z||label(fresh)!==target.label)navigate(fresh.id)
    }
    return revision
  }
  function navigate(id){
    update()
    const p=all.find(item=>item.id===id)
    if(!p||!accessible(p.x,p.z))return false
    state.waypoint={target:{x:p.x,z:p.z,label:label(p),layerId:p.id,...(p.via?{via:p.via}:{})}}
    return true
  }
  function controls(list,filter){
    const bar=document.createElement('div');bar.className='mapLayers'
    bar.setAttribute('role','group');bar.setAttribute('aria-label','地点图层')
    for(const [kind,meta] of Object.entries(kinds)){
      const b=document.createElement('button');b.type='button';b.dataset.layer=kind
      b.append(layerIcon(kind),meta.label);bar.append(b)
      const sync=()=>{
        b.title=`${meta.label} · ${all.filter(p=>p.kind===kind).length} 处`
        b.setAttribute('aria-label',meta.label);b.setAttribute('aria-pressed',String(enabled.has(kind)))
      }
      sync()
      b.onclick=()=>{
        if(enabled.has(kind))enabled.delete(kind);else enabled.add(kind)
        refresh();sync();filter(kind)
      }
    }
    list.before(bar)
  }
  update()
  return {update,navigate,controls,enabled,get points(){return all},get shown(){return shown}}
}
