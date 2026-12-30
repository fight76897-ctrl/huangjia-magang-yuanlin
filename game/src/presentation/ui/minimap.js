import {createElement,BedDouble,Utensils,ShoppingBag,ShieldAlert,UserRound,Flag,MapPin,Building2} from 'lucide'
import {navigator as routes} from '../../world/map/routes.js'
import {miniView,plan} from './map-projection.js'
import './minimap.css'

const marks={dorm:BedDouble,food:Utensils,shop:ShoppingBag,guard:ShieldAlert,friend:UserRound,mission:Flag,destination:MapPin}
const radius=90,range=125
const icon=glyph=>createElement(glyph,{'aria-hidden':'true'})

export function minimap({base,state,api,open,notice,labels,player}){
  const button=document.createElement('button')
  button.id='miniMap';button.title='校园地图';button.setAttribute('aria-label',button.title)
  button.innerHTML=`<span id="mapDisc"><canvas width="360" height="360"></canvas><b id="mapNorth">N</b></span>
    <span id="miniDistance" hidden></span><span id="miniRoom" hidden><span></span></span>`
  const [disc,distance,room]=button.children,[canvas,north]=disc.children,ctx=canvas.getContext('2d')
  room.prepend(icon(Building2));button.onclick=()=>{button.blur();open()}
  document.getElementById('game').append(button)
  const places=labels.filter(({site})=>['shop','food','dorm'].includes(site.type))
    .map(({site,anchor})=>({type:site.type,x:anchor[0],z:anchor[2]}))
    .sort((a,b)=>Number(a.type==='dorm')-Number(b.type==='dorm'))
  const pins=new Map(),route=routes()
  let destination=null,way=null,lastX,lastZ,lastYaw,lastPath,hadActors=false
  function select(point){
    destination=point;way=null;lastX=undefined
    if(!point)route(state.pos,null)
  }
  function locate(el,x,y){
    el.style.left=(50+x*50/radius)+'%';el.style.top=(50+y*50/radius)+'%'
  }
  function pin(key,kind,p){
    let el=pins.get(key)
    if(!el){
      el=document.createElement('span');el.className='miniPin '+kind;el.append(icon(marks[kind]))
      pins.set(key,el);disc.append(el)
    }
    // Keep the player arrow readable when a pursuer or a passenger is very close.
    const d=Math.hypot(p.x,p.y),compact=d<23&&(kind==='guard'||kind==='friend')
    el.classList.toggle('compact',compact)
    const gap=compact?17:22,k=d<gap?gap/(d||1):1
    locate(el,d?p.x*k:gap,p.y*k)
    el.classList.toggle('edge',p.edge)
    if(p.edge)el.style.setProperty('--bearing',Math.atan2(p.x,-p.y)+'rad')
  }
  function terrain(view,yaw,path){
    const {x,z}=state.pos
    if(x===lastX&&z===lastZ&&yaw===lastYaw&&path===lastPath)return
    lastX=x;lastZ=z;lastYaw=yaw;lastPath=path
    ctx.setTransform(2,0,0,2,radius*2,radius*2)
    ctx.fillStyle='#c1d7ce';ctx.fillRect(-radius,-radius,2*radius,2*radius)
    ctx.save();ctx.transform(view.c,-view.s,view.s,view.c,0,0)
    // Crop only the local square from the single campus raster, even on high-DPI displays.
    const k=base.width/plan.width
    ctx.drawImage(base,(x+plan.x-range)*k,(z+plan.z-range)*k,2*range*k,2*range*k,-range,-range,2*range,2*range)
    if(path?.length>1){
      ctx.beginPath();ctx.moveTo(0,0)
      for(let i=1;i<path.length;i++)ctx.lineTo(path[i][0]-x,path[i][1]-z)
      ctx.lineJoin='round';ctx.lineCap='round'
      ctx.strokeStyle=destination?'#f3fbff':'#71451c';ctx.lineWidth=8;ctx.stroke()
      ctx.strokeStyle=destination?'#1664e6':'#ffcf45';ctx.lineWidth=4.5;ctx.stroke()
    }
    ctx.restore();player(ctx,0,0,0,9)
    locate(north,Math.sin(yaw)*radius,Math.cos(yaw)*radius)
  }
  function update(){
    const {inside,pos,goalMark,goalPath}=state
    if(inside){
      const text=`${inside.site.name}・${inside.floor}楼・${inside.room||'大堂'}`
      if(room.lastChild.textContent!==text)room.lastChild.textContent=text
      if(room.hidden){disc.hidden=distance.hidden=true;room.hidden=false}
      return
    }
    if(disc.hidden){disc.hidden=false;room.hidden=true}
    if(destination){
      const d=Math.hypot(destination.x-pos.x,destination.z-pos.z)
      if(d<=3){select(null);notice('已到达目的地')}
      else{
        if(pos.x!==lastX||pos.z!==lastZ)way=route(pos,destination)
        const text=(way?'':'直线 ')+Math.round(way?.remaining??d)+' 米'
        if(distance.textContent!==text)distance.textContent=text
      }
    }
    if(distance.hidden===!!destination)distance.hidden=!destination
    if(document.body.classList.contains('hud-hidden'))return
    const yaw=api.mapYaw(),friends=api.mapFriends(),guards=api.mapGuards(),dynamic=!!(friends||guards||goalMark)
    if(!dynamic&&!hadActors&&pos.x===lastX&&pos.z===lastZ&&yaw===lastYaw)return
    hadActors=dynamic
    const view=miniView(pos,yaw,radius/range)
    terrain(view,yaw,destination?way?.path:goalPath)
    const visible=new Set(),occupied=[]
    function show(key,kind,item,limit,edge=false){
      const p=view.project(item,limit)
      if(p.edge&&!edge)return
      if(item===key&&(Math.hypot(p.x,p.y)<20||occupied.some(q=>Math.hypot(q.x-p.x,q.y-p.y)<25)))return
      occupied.push(p)
      visible.add(key);pin(key,kind,p)
    }
    if(goalMark)show('mission','mission',goalMark,72,true)
    if(destination){
      const p=view.project(destination,72),goal=occupied[0]
      const shared=goal&&p.edge&&Math.hypot(goal.x-p.x,goal.y-p.y)<26
      show('destination','destination',destination,shared?44:72,true)
    }
    if(friends)for(const a of friends){
      if(a.ready&&!a.inside&&(a.root.visible||a.tank?.root.visible))show(a,'friend',a.root.position,79)
    }
    if(guards)for(const guard of guards)if(guard.root.visible)show(guard,'guard',guard.root.position,79,true)
    for(const place of places)show(place,place.type,place,79)
    for(const [key,el] of pins)if(!visible.has(key)){el.remove();pins.delete(key)}
  }
  return {update,select,get destination(){return destination}}
}
