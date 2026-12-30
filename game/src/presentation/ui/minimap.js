import {createElement,BedDouble,Utensils,ShoppingBag,ShieldAlert,UserRound,Flag,MapPin,Building2} from 'lucide'
import {miniView,plan} from './map-projection.js'
import {layerIcon} from './map-layers.js'
import './minimap.css'

const marks={dorm:BedDouble,food:Utensils,shop:ShoppingBag,guard:ShieldAlert,friend:UserRound,mission:Flag,destination:MapPin}
const radius=90,range=125
const icon=glyph=>createElement(glyph,{'aria-hidden':'true'})

export function minimap({base,state,api,open,labels,player,layers}){
  const button=document.createElement('button')
  button.id='miniMap';button.title='校园地图';button.setAttribute('aria-label',button.title)
  button.innerHTML=`<span id="mapDisc"><canvas width="360" height="360"></canvas><b id="mapNorth">N</b></span>
    <span id="miniDistance" hidden></span><span id="miniRoom" hidden><span></span></span>`
  const [disc,distance,room]=button.children,[canvas,north]=disc.children,ctx=canvas.getContext('2d')
  room.prepend(icon(Building2))
  let revision=-1,highlight=null,pressed=null
  function focusPin(pin){
    highlight?.classList.remove('miniFocus');highlight=pin
    highlight?.classList.add('miniFocus')
    button.setAttribute('aria-label',pin?.title||button.title)
  }
  button.onblur=()=>focusPin(null)
  button.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight'].includes(e.key)||disc.hidden)return
    const items=[...pins.values()].filter(p=>p.dataset.point)
    if(!items.length)return
    e.preventDefault();e.stopPropagation()
    const i=items.indexOf(highlight),step=e.key==='ArrowRight'?1:-1
    focusPin(items[i<0?(step===1?0:items.length-1):(i+step+items.length)%items.length])
  }
  // A touch browser can adjust the synthetic click to a nearby icon. Use the contact itself.
  button.onpointerdown=e=>{
    const rect=disc.getBoundingClientRect(),x=e.clientX-rect.left-rect.width/2,y=e.clientY-rect.top-rect.height/2
    pressed=Math.hypot(x,y)<rect.width*.09?null:document.elementFromPoint(e.clientX,e.clientY)?.closest('.miniPin[data-point]')
  }
  button.onpointercancel=()=>{pressed=null}
  button.onclick=e=>{
    const item=e.detail===0?highlight:pressed
    pressed=null
    button.blur()
    if(item?.isConnected&&!disc.hidden&&layers?.navigate(item.dataset.point))return
    open()
  }
  document.getElementById('game').append(button)
  const places=labels.filter(({site})=>['shop','food','dorm'].includes(site.type))
    .map(({site,anchor})=>({type:site.type,x:anchor[0],z:anchor[2]}))
    .sort((a,b)=>Number(a.type==='dorm')-Number(b.type==='dorm'))
  const pins=new Map()
  let lastX,lastZ,lastYaw,lastPath,lastWaypoint,hadActors=false
  function select(point){
    state.waypoint=point?{target:point}:null
  }
  function locate(el,x,y){
    el.style.left=(50+x*50/radius)+'%';el.style.top=(50+y*50/radius)+'%'
  }
  // Match the CSS clamp sizes in projected map units, including after a phone rotation.
  let dialWidth=172
  new ResizeObserver(([entry])=>{
    const width=entry.contentRect.width
    if(width&&width!==dialWidth){dialWidth=width;hadActors=true}
  }).observe(disc)
  function pin(key,kind,p,item){
    let el=pins.get(key)
    if(!el){
      el=document.createElement('span');el.className='miniPin '+kind
      if(item.kind&&typeof key==='string'&&key.startsWith('layer:')){
        el.dataset.point=item.id;el.dataset.kind=item.kind;el.append(layerIcon(item.kind))
      }else el.append(icon(marks[kind]))
      pins.set(key,el);disc.append(el)
    }
    if(el.dataset.point&&el.title!==item.tip)el.title=item.tip
    el.classList.toggle('compact',p.compact)
    locate(el,p.x,p.y)
    el.classList.toggle('edge',p.edge)
    if(p.edge)el.style.setProperty('--bearing',p.bearing+'rad')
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
      ctx.strokeStyle=state.waypoint?'#f3fbff':'#71451c';ctx.lineWidth=8;ctx.stroke()
      ctx.strokeStyle=state.waypoint?'#1664e6':'#ffcf45';ctx.lineWidth=4.5;ctx.stroke()
    }
    ctx.restore();player(ctx,0,0,0,9)
    locate(north,Math.sin(yaw)*radius,Math.cos(yaw)*radius)
  }
  function update(){
    const version=layers?.update()
    if(version!==revision){revision=version;hadActors=true}
    const {inside,pos,goalMark,goalPath,waypoint}=state
    const destination=waypoint?.target,way=waypoint?.way
    if(waypoint!==lastWaypoint){lastWaypoint=waypoint;lastX=undefined}
    if(inside){
      const text=`${inside.site.name}・${inside.floor}楼・${inside.room||'大堂'}`
      if(room.lastChild.textContent!==text)room.lastChild.textContent=text
      if(room.hidden){disc.hidden=distance.hidden=true;room.hidden=false}
      return
    }
    if(disc.hidden){disc.hidden=false;room.hidden=true}
    if(destination){
      const d=Math.hypot(destination.x-pos.x,destination.z-pos.z)
      const text=(way?'':'直线 ')+Math.round(way?.remaining??d)+' 米'
      if(distance.textContent!==text)distance.textContent=text
    }
    if(distance.hidden===!!destination)distance.hidden=!destination
    if(document.body.classList.contains('hud-hidden'))return
    const yaw=api.mapYaw(),friends=api.mapFriends(),guards=api.mapGuards(),dynamic=!!(friends||guards||goalMark)
    if(!dynamic&&!hadActors&&pos.x===lastX&&pos.z===lastZ&&yaw===lastYaw)return
    hadActors=dynamic
    const view=miniView(pos,yaw,radius/range)
    terrain(view,yaw,destination?way?.path:goalPath)
    const visible=new Set(),unit=2*radius/dialWidth
    const half=(min,ratio,max)=>Math.min(max,Math.max(min,dialWidth*ratio))*unit/2
    const occupied=[{x:Math.sin(yaw)*radius,y:Math.cos(yaw)*radius,r:half(14,.10,17)}]
    const targetSize=half(17,.14,24),normalSize=half(15,.12,21),dotSize=half(7,.06,10)
    const gap=1.5*unit
    // Pair coincident targets symmetrically. Near pins stay near, and edge pins stay on the rim.
    let split=0
    if(goalMark&&destination){
      const a=view.project(goalMark,72),b=view.project(destination,72)
      const min=13+targetSize+gap,da=Math.max(min,Math.hypot(a.x,a.y)),db=Math.max(min,Math.hypot(b.x,b.y))
      if(Math.abs(da-db)<2*targetSize+gap){
        const angle=Math.atan2(a.x*b.y-a.y*b.x,a.x*b.x+a.y*b.y)
        const halfGap=Math.asin((targetSize+gap*.55)/Math.min(da,db))
        split=(angle<0?-1:1)*Math.max(0,halfGap-Math.abs(angle)/2)
      }
    }
    function show(key,kind,item,limit,edge=false){
      const p=view.project(item,limit)
      if(p.edge&&!edge)return
      const d=Math.hypot(p.x,p.y),target=kind==='mission'||kind==='destination'
      p.compact=!target&&!item.kind&&item!==key&&d<23
      p.r=target?targetSize:p.compact?dotSize:normalSize
      p.bearing=Math.atan2(p.x,-p.y)
      const inner=13+p.r+gap,outer=Math.min(limit,radius-p.r)
      const start=Math.min(outer,Math.max(d,inner))
      const fits=(x,y)=>!occupied.some(q=>(q.x-x)**2+(q.y-y)**2<(p.r+q.r+gap)**2)
      if(item===key){
        if(d<inner||d>outer||!fits(p.x,p.y))return
      }else{
        // Displace the badge only. Its pointer always keeps the real world bearing.
        const angle=(d?Math.atan2(p.y,p.x):0)+(kind==='mission'?-split:kind==='destination'?split:0)
        let found=false
        for(let i=0;i<=24&&!found;i++){
          const a=angle+(i%2?1:-1)*Math.ceil(i/2)*Math.PI/12,c=Math.cos(a),s=Math.sin(a)
          for(const r of [start,Math.min(outer,start+p.r),Math.max(inner,start-p.r)]){
            if(!fits(c*r,s*r))continue
            p.x=c*r;p.y=s*r;found=true;break
          }
        }
        if(!found)return
      }
      occupied.push(p)
      visible.add(key);pin(key,kind,p,item)
    }
    if(goalMark)show('mission','mission',goalMark,72,true)
    if(destination)show('destination','destination',destination,72,true)
    if(friends)for(const a of friends){
      if(a.ready&&!a.inside&&(a.root.visible||a.tank?.root.visible))show(a,'friend',a.root.position,79)
    }
    if(guards)for(const guard of guards)if(guard.root.visible)show(guard,'guard',guard.root.position,79,true)
    for(const place of places)if(!layers||place.type==='dorm'||layers.enabled.has('store'))show(place,place.type,place,79)
    if(layers){
      for(const point of layers.shown){
        if(point.id===destination?.layerId||Math.hypot(point.x-pos.x,point.z-pos.z)<3)continue
        show('layer:'+point.id,point.kind,point,79)
      }
    }
    for(const [key,el] of pins)if(!visible.has(key)){
      if(el===highlight)focusPin(null)
      el.remove();pins.delete(key)
    }
  }
  return {update,select,get destination(){return state.waypoint?.target}}
}
