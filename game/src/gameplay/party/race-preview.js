import {boundary,fields,footprints,lanes,parks,stadium,water} from '../../world/map/layout.js'
import {course} from '../missions/race.js'

// Preferred label sides leave the winding lake and residence sections visible.
const themes={
  avenue:{ink:'#c83c26',labels:[['图书馆',1,1],['凌云塔',-1,1],['运动场',-1,0],['秋实堂',1,0],['虹桥',-1,-1]]},
  ring:{ink:'#145ab2',labels:[['体育馆',-1,0],['医工楼',1,0],['湿地公园',1,-1],['春晖园',-1,0],['桃李路',-1,-1]]},
  dorms:{ink:'#006a56',labels:[['得月桥',1,0],['春草园',1,0],['春晖园',-1,0],['运动场',-1,0],['第二食堂',1,0]]}
}

function draw(canvas,id,width,height){
  if(width<1||height<1)return
  const c=course(id),{ink,labels}=themes[id],ctx=canvas.getContext('2d')
  const ratio=Math.max(2,Math.min(3,window.devicePixelRatio||1))
  canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio)
  ctx.scale(canvas.width/width,canvas.height/height)
  const xs=c.points.map(p=>p[0]),zs=c.points.map(p=>p[1])
  const west=Math.max(...xs),east=Math.min(...xs),north=Math.max(...zs),south=Math.min(...zs)
  // Match the north-up campus map. Both axes are reversed from the simulation.
  const scale=Math.min((width-26)/(west-east),(height-24)/(north-south))
  const cx=width/2+scale*(west+east)/2,cy=height/2+scale*(north+south)/2
  const screen=({x,z})=>[cx-scale*x,cy-scale*z]
  function path(points){
    ctx.moveTo(...points[0]);for(let i=1;i<points.length;i++)ctx.lineTo(...points[i])
  }
  function area(ring,fill,holes=[]){
    ctx.beginPath();path(ring);ctx.closePath()
    for(const hole of holes){path(hole);ctx.closePath()}
    ctx.fillStyle=fill;ctx.fill('evenodd')
  }
  function stroke(color,w){ctx.strokeStyle=color;ctx.lineWidth=w;ctx.stroke()}
  ctx.lineJoin=ctx.lineCap='round'
  ctx.fillStyle='#e6efeb';ctx.fillRect(0,0,width,height)
  ctx.save();ctx.translate(cx,cy);ctx.scale(-scale,-scale)
  area(boundary,'#d8e9cf');stroke('#9ec2ae',2.4)
  for(const p of parks)area(p.ring,'#bfdbb5')
  for(const p of fields)area(p.ring,p.kind==='pool'?'#82cddf':'#abd3b0')
  ctx.save();ctx.translate(stadium.x,stadium.z);ctx.rotate(stadium.yaw)
  ctx.beginPath();ctx.arc(0,-stadium.halfStraight,41.5,Math.PI,2*Math.PI)
  ctx.arc(0,stadium.halfStraight,41.5,0,Math.PI);ctx.closePath();stroke('#c88f72',9);ctx.restore()
  for(const w of water)area(w.ring,'#86cddf')
  for(const lane of lanes){
    ctx.beginPath();path(lane.points);stroke(lane.foot?'#edf5e9':'#fff',lane.width)
  }
  for(const b of footprints){area(b.ring,b.link?'#cbbaac':'#d6b6a0',b.holes);stroke('#b2917c',1.2)}
  ctx.beginPath();path(c.points);ctx.closePath()
  stroke('#ffffff',5.7/scale);stroke(ink,3.25/scale);ctx.restore()

  const [sx,sy]=screen(c.at(0)),used=[[sx-10,sy-10,sx+10,sy+10]]
  const free=([l,t,r,b])=>l>=2&&t>=2&&r<=width-2&&b<=height-2&&used.every(([x,y,u,v])=>r<x||l>u||b<y||t>v)
  function dot(x,y,r,color){ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fillStyle=color;ctx.fill()}
  ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.font=`bold ${width<225?10:11}px "Microsoft YaHei","PingFang SC",sans-serif`
  for(const [name,side,dy] of labels){
    const landmark=c.landmarks.find(p=>p.name===name)
    if(!landmark)continue
    const [x,y]=screen(landmark),half=ctx.measureText(name).width/2+2
    for(const [dx,dz] of [[side,dy],[side,0],[side,-1],[side,1],[0,1],[0,-1],[-side,0]]){
      const tx=x+dx*(half+6),ty=y+dz*(dx?9:14),box=[tx-half,ty-7,tx+half,ty+7]
      if(!free(box))continue
      used.push(box,[x-5,y-5,x+5,y+5])
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(tx-dx*half,ty);stroke('#456357',1)
      dot(x,y,3.8,ink);dot(x,y,2.2,'#fff')
      ctx.strokeStyle='#fff';ctx.lineWidth=3.6;ctx.strokeText(name,tx,ty)
      ctx.fillStyle='#173832';ctx.fillText(name,tx,ty);break
    }
  }
  // Pick arrows on straights, clear of the labels and the start marker.
  for(let i=0;i<7;i++)for(const shift of [0,.14,-.14,.28,-.28]){
    const s=(i+.5+shift)*c.length/7,p=c.at(s),[x,y]=screen(p),box=[x-7,y-7,x+7,y+7]
    if(!free(box)||c.curve(s)>.025)continue
    used.push(box);ctx.save();ctx.translate(x,y);ctx.rotate(p.yaw+Math.PI/2)
    ctx.beginPath();ctx.moveTo(-2.5,-3.1);ctx.lineTo(1.5,0);ctx.lineTo(-2.5,3.1)
    stroke(ink,4.4);stroke('white',1.65);ctx.restore();break
  }
  dot(sx,sy,9.4,'#fff');dot(sx,sy,7.8,'#173832')
  ctx.fillStyle='#fff';ctx.fillText('起',sx,sy+.4)
}

export function racePreview(game){
  const id=game.race,c=course(id),canvas=document.createElement('canvas')
  canvas.className='pl-route';canvas.lang='zh-CN';canvas.setAttribute('role','img')
  canvas.setAttribute('aria-label',`${c.name}，${Math.round(c.length)} 米，途经${c.landmarks.map(p=>p.name).join('、')}`)
  canvas.style.aspectRatio='5 / 3';canvas.style.maxWidth='100%'
  draw(canvas,id,250,150)
  if(typeof ResizeObserver!=='undefined'){
    const observer=new ResizeObserver(([{contentRect:{width,height}}])=>{
      if(!canvas.isConnected){observer.disconnect();return}
      draw(canvas,id,width,height)
    })
    observer.observe(canvas)
  }
  return canvas
}
