import {boundary,gate,water,footprints,fields,parks,lanes,plaza,screenWall,flagBase,stadium,culture,tower} from '../../world/map/layout.js'
import {guide,guideMatch} from '../../world/map/guide.js'
import {buildingLabels,buildingMatch,buildingStop,labelText,searchable} from './building-labels.js'
import {labelGroup,landmarkStops} from '../../world/map/landmark-points.js'
import {gardenCenters,apricotPark,collegeGardens,towerWalk,gardenWallSegments,parkingOutline,lakeSteps,cultureOutline,berthedBoats} from '../../world/map/layout.js'
import {axisLawn,centerLawn,standBoxes,libraryCanopy,libraryGallery,zijing,hallAxes,residenceLinks,towerApron} from '../../world/map/official-plan.js'
import {brickPlaza} from '../../world/map/aerial-registration.js'
import {hill} from '../../world/vegetation/wish-tree.js'

const pi=Math.PI
function path(c,points){
  c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p)
}
export function maps(trees,state){
  const scale=matchMedia('(pointer:coarse)').matches?1:2
  const el=document.createElement('canvas');el.width=1400*scale;el.height=1060*scale
  const c=el.getContext('2d');c.scale(scale,scale);c.translate(530,974)
  function area(points,color,holes=[]){
    c.beginPath();path(c,points);c.closePath()
    for(const hole of holes){path(c,hole);c.closePath()}
    c.fillStyle=color;c.fill('evenodd')
  }
  function circle(ctx,x,y,r,color){ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,2*pi);ctx.fill()}
  c.fillStyle='#c1d7ce';c.fillRect(-530,-974,1400,1060)
  area(boundary,'#a9c895');c.strokeStyle='#34715f';c.lineWidth=2;c.stroke()
  for(const p of parks)area(p.ring,'#90b67d')
  area(apricotPark.ring,'#779f52')
  for(const {point,radius} of collegeGardens)circle(c,...point,radius,'#59873c')
  for(const [x,z,h,pink] of trees)circle(c,x,z,h*.37,pink?'#d6a398':'#75a576')
  for(const [number,[x,z]] of Object.entries(gardenCenters))circle(c,x,z,number==='35'?18:13,({6:'#ddc7a6',7:'#dbd7c6',35:'#eda58f',37:'#ca727b',40:'#e8bc56',43:'#eeacb0'})[number]||'#648b51')
  for(const f of fields)area(f.ring,f.kind==='pool'?'#39acc6':'#61978a')
  for(const lawn of [axisLawn,centerLawn])area(lawn,'#93bc7d')
  for(const stand of standBoxes)area(stand,'#9e5a3e')
  area(cultureOutline,'#e4d8c2');circle(c,...culture,7.05,'#c8b69b')
  area(towerApron,'#e4d8c2');circle(c,...tower,10.58,'#d0c4ad');circle(c,...tower,8.2,'#99432d')
  c.save();c.translate(stadium.x,stadium.z);c.rotate(stadium.yaw)
  c.strokeStyle='#b76656';c.lineWidth=10;c.beginPath()
  c.arc(0,-42.2,41.5,pi,2*pi);c.arc(0,42.2,41.5,0,pi);c.closePath();c.stroke();c.restore()
  for(const w of water)area(w.ring,'#49aec9')
  if(parkingOutline.length){
    area(parkingOutline,'#8cacae');c.lineWidth=1.4;c.strokeStyle='#416e75';c.stroke()
  }
  c.lineCap='round';c.lineJoin='round'
  for(const r of lanes){
    c.beginPath();path(c,r.points);c.lineWidth=r.width;c.strokeStyle=r.wetland?'#be624e':r.foot?'#fff5dc':'#ffffff';c.stroke()
  }
  for(const {levels} of lakeSteps){
    for(const f of levels.slice().reverse()){
      area(f.ring,'#e3ded1');c.strokeStyle='#908d80';c.lineWidth=.42;c.stroke()
    }
  }
  for(const {point:[x,z],length,dragon} of berthedBoats){
    c.beginPath();c.ellipse(x,z,dragon?1.08:.71,length/2,0,0,2*pi)
    c.fillStyle=dragon?'#b53526':'#f7f2e5';c.fill()
  }
  for(const segment of gardenWallSegments){
    c.beginPath();path(c,segment);c.lineWidth=2;c.strokeStyle='#863f31';c.stroke()
  }
  area(gate,'#ae4f37')
  area(plaza,'#e6dec6')
  area(brickPlaza,'#cf9d87')
  for(const [index,f] of [zijing.lower,zijing.upper].entries()){
    circle(c,zijing.x,zijing.z,f.start,'#dfd8c5');c.strokeStyle='#9d8879';c.lineWidth=.55;c.stroke()
    for(const {flights,point} of hallAxes){
      const {ring,half}=flights[index]
      area(ring,'#ccc0aa')
      for(let i=0;i<=f.count;i+=3){
        const v=f.start+i*f.tread
        c.beginPath();path(c,[point(-half,v),point(half,v)]);c.stroke()
      }
    }
  }
  for(const [r,color] of [[hill.radius,'#86b46a'],[12,'#70994d'],[6,'#386c43'],[2,'#c0382d']])circle(c,hill.x,hill.z,r,color)
  for(const o of [screenWall,flagBase]){c.fillStyle='#9d3d2f';c.fillRect(o.x-o.half,o.z-o.depth,o.half*2,o.depth*2)}
  for(const ring of [libraryCanopy,libraryGallery])area(ring,'#b77052')
  for(const b of footprints){area(b.ring,b.link?'#998f84':'#c67956',b.holes);c.strokeStyle='#88492d';c.lineWidth=.86;c.stroke()}
  for(const l of residenceLinks){
    area(l.ring,'#874a37')
    const [x,z]=l.point
    c.save();c.translate(x,z);c.rotate(l.yaw);c.fillStyle='#fff3d7';c.fillRect(-2,-5,4,10)
    if(l.face)area([[-4,5],[0,12],[4,5]],'#9c2723')
    c.restore()
  }
  c.beginPath();path(c,towerWalk);c.strokeStyle='#825f47';c.lineWidth=1.3;c.setLineDash([3,3]);c.stroke();c.setLineDash([])
  function player(ctx,x,y,yaw,size){
    ctx.save();ctx.translate(x,y);ctx.rotate(yaw)
    ctx.fillStyle='#126e8a';ctx.strokeStyle='#fff';ctx.lineWidth=size*.24;ctx.lineJoin='round';ctx.shadowColor='#102c38ae';ctx.shadowBlur=5
    ctx.beginPath();ctx.moveTo(0,-size*1.35);ctx.lineTo(size,size);ctx.lineTo(0,size*.51);ctx.lineTo(-size,size);ctx.closePath();ctx.stroke();ctx.fill();ctx.restore()
  }
  function full(host,open){
    const map=document.createElement('canvas');map.width=1400;map.height=1060
    const ctx=map.getContext('2d');host.append(map)
    const origin=state.inside?.site||state.pos
    const search=document.getElementById('guideSearch'),list=document.getElementById('guideList')
    const guideTab=document.getElementById('guideTab'),buildingTab=document.getElementById('buildingTab')
    const gardenTab=document.createElement('button'),hint=document.createElement('output')
    gardenTab.id='gardenTab';buildingTab.after(gardenTab)
    hint.className='mapHint';hint.hidden=true;host.append(hint)
    search.placeholder='编号、楼栋、房间或景点';search.setAttribute('aria-label','搜索地标、楼栋、门牌和房间')
    function makePin(p,label){
      const pin=document.createElement('button'),row=document.createElement('div')
      const title=label?label.title:p.garden?p.name:`${p.code} ${p.name}`
      const text=label?labelText(label):p.garden?`<i data-i="MapPin"></i><span>${p.name}</span>`:`<b>${p.code}</b><span>${p.name}</span>`
      if(label){
        pin.className='buildingPin';row.className='buildingRow';pin.dataset.site=row.dataset.site=p.id
        pin.innerHTML=`<i data-i="Building2"></i>${text}`
      }else if(p.garden){
        pin.className='gardenPin';row.className='gardenRow';pin.dataset.key=row.dataset.key=p.key
        pin.innerHTML=text
      }else{
        pin.className='poi';row.className='guideRow';pin.dataset.key=row.dataset.key=p.key
        pin.dataset.category=p.category;pin.innerHTML=text
      }
      pin.title=title;pin.onclick=()=>open(label?buildingStop(p):p);host.append(pin)
      row.innerHTML=`<button class="guideGo">${text}</button>`
      row.firstElementChild.onclick=pin.onclick;list.append(row)
      const entry={pin,row,p,label,terms:searchable([p.name,p.aliases,p.category].filter(Boolean).join(' '))}
      if(label)entry.rooms=(p.rooms||[]).map(searchable)
      function focus(on){
        const marker=entry.shared||pin
        marker.classList.toggle('active',on);row.classList.toggle('active',on)
        hint.hidden=!on||marker===pin&&!marker.classList.contains('mapSymbol')
        if(hint.hidden)return
        hint.textContent=title
        const half=hint.offsetWidth/2+3,x=marker.offsetLeft,y=marker.offsetTop
        hint.style.left=Math.max(half,Math.min(host.clientWidth-half,x))+'px'
        hint.style.top=(y<46?y+17:y-17-hint.offsetHeight)+'px'
      }
      for(const item of [pin,row]){
        item.onpointerenter=()=>focus(true)
        item.onpointerleave=()=>focus(item.matches(':focus-within'))
        item.addEventListener('focusin',()=>focus(true))
        item.addEventListener('focusout',()=>focus(false))
      }
      return entry
    }
    const pins=guide.map(p=>makePin(p)),blocks=buildingLabels.map(label=>makePin(label.site,label))
    const gardens=landmarkStops.map(p=>makePin(p)),items=[...pins,...blocks,...gardens]
    const tabs=[guideTab,buildingTab,gardenTab]
    let visible=[],current=0
    function filter(preferred){
      const term=searchable(search.value),number=/^\d+号?$/.test(term)
      const stops=pins.filter(({p,terms})=>number?p.number===parseInt(term,10):guideMatch(p,search.value)||terms.includes(term))
      // Guide numbers take precedence. Match the whole door number, never a floor or substring.
      const door=number&&term.replace(/号$/,'')
      const buildings=blocks.filter(({label,rooms})=>number
        ?!stops.length&&rooms.some(room=>room.match(/^\d{3,}/)?.[0]===door)
        :buildingMatch(label,term)||rooms.some(room=>room.includes(term)))
      const groups=[stops,buildings,gardens.filter(({terms})=>!number&&terms.includes(term))]
      if(preferred!==undefined)current=preferred
      else if(term)current=groups.filter(group=>group.length).length===1?groups.findIndex(group=>group.length):-1
      else if(current===-1)current=0
      const matches=new Set(current===-1?groups.flat():groups[current])
      visible=[]
      for(const item of items){
        // A mixed search can return both the entrance viewpoint and the building address.
        const block=item.p.garden&&blocks[labelGroup(item.p)]
        item.shared=matches.has(block)?block.pin:null
        item.row.hidden=!matches.has(item);item.pin.hidden=item.row.hidden||!!item.shared
        item.pin.classList.remove('active');item.row.classList.remove('active')
        if(!item.pin.hidden){
          visible.push(item)
        }
      }
      tabs.forEach((tab,i)=>{
        tab.textContent=`${['校图','楼栋','景点'][i]} ${groups[i].length}`
        tab.setAttribute('aria-pressed',String(i===current))
      })
      document.getElementById('guideEmpty').hidden=!!visible.length
      hint.hidden=true;list.scrollTop=0;draw()
    }
    function draw(){
      const w=host.clientWidth,h=host.clientHeight,size=w<420?17:w<600?19:22
      if(!w||!h)return
      const used=[[(870-origin.x)*w/1400,(86-origin.z)*h/1060,Math.max(10,w*.031),Math.max(10,h*.04)]]
      host.style.setProperty('--pin-size',size+'px')
      // The overview follows the north-up plan. The small HUD stays heading-up.
      ctx.save();ctx.translate(1400,1060);ctx.rotate(pi)
      ctx.drawImage(el,0,0,1400,1060)
      if(state.goalMark){
        const {x,z}=state.goalMark
        circle(ctx,x+530,z+974,17,'#fff');circle(ctx,x+530,z+974,12.5,'#e8623f');circle(ctx,x+530,z+974,4.5,'#fff')
      }
      player(ctx,origin.x+530,origin.z+974,state.yaw,16);ctx.restore()
      const measure=visible.filter(item=>item.size!==size)
      for(const {pin} of measure)pin.classList.remove('mapSymbol')
      for(const item of measure){item.width=item.pin.offsetWidth;item.size=size}
      function fits(u,v,width,except){
        return u>=width/2+2&&v>=size/2+2&&u<=w-width/2-2&&v<=h-size/2-2&&
          used.every(b=>b===except||Math.abs(b[0]-u)>(width+b[2])/2+2||Math.abs(b[1]-v)>(size+b[3])/2+2)
      }
      // Reserve a hit target for every point before letting any text expand into free space.
      for(const item of visible){
        const {p,label}=item,anchor=p.garden?p.anchor:label?.anchor
        const x=item.x=(870-(p.via?.[0]??anchor?.[0]??p.x))*w/1400,y=item.y=(86-(p.via?.[1]??anchor?.[2]??p.z))*h/1060
        item.box=null
        for(let n=0;n<1600;n++){
          const r=Math.sqrt(n)*4.5,a=n*2.39996323,u=x+r*Math.cos(a),v=y+r*Math.sin(a)
          if(!fits(u,v,size))continue
          item.box=[u,v,size,size];used.push(item.box);break
        }
      }
      const expand=search.value.trim()||visible.length<=6
      for(const {pin,p,x,y,box,width} of visible){
        pin.hidden=!box
        if(!box)continue
        const shift=(width-size)/2
        for(const dx of [0,-shift,shift]){
          if(!fits(box[0]+dx,box[1],width,box))continue
          box[0]+=dx;box[2]=width;break
        }
        if(box[2]===size&&expand){
          // Let nearby matches (including paired guide numbers) use different rows.
          for(let n=1;n<=10&&box[2]===size;n++){
            const v=box[1]+(n%2?1:-1)*Math.ceil(n/2)*(size+4)
            for(const dx of [0,-shift,shift]){
              const u=Math.max(width/2+3,Math.min(w-width/2-3,box[0]+dx))
              if(!fits(u,v,width,box))continue
              box[0]=u;box[1]=v;box[2]=width;break
            }
          }
        }
        pin.classList.toggle('mapSymbol',box[2]===size)
        const [u,v]=box
        pin.style.left=u+'px';pin.style.top=v+'px'
        if(Math.hypot(x-u,y-v)>size*.49){
          ctx.strokeStyle='#1c433ebd';ctx.lineWidth=1.3*1400/w;ctx.beginPath();ctx.moveTo(x*1400/w,y*1060/h);ctx.lineTo(u*1400/w,v*1060/h);ctx.stroke()
          circle(ctx,x*1400/w,y*1060/h,2.2*1400/w,'#1c433e')
        }
      }
      ctx.fillStyle='#15342c';ctx.font='bold 31px Arial';ctx.fillText('N ↑',41,1010)
    }
    tabs.forEach((tab,i)=>tab.onclick=()=>filter(i));search.oninput=()=>filter()
    const observer=new ResizeObserver(draw);observer.observe(host);filter()
    return ()=>observer.disconnect()
  }
  return {full}
}
