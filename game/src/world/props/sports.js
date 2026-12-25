import * as T from 'three'
import {paint} from '../../shared/utils/draw.js'
import {bounds,fields,stands} from '../map/layout.js'
import {apronMargins,basketballAprons,courtFencing,courtOffset} from './court-fencing.js'

const pi=Math.PI,white=0xf8f6e9,steel=0x475d62,green=0x1a675b,orange=0xda6029
// Nominal coordinates are for line drawings only. Outdoor extents come from the map.
const sizes={basketball:[15,28],soccer:[68,105],tennis:[10.97,23.77],badminton:[6.1,13.4],volleyball:[9,18],pool:[25,50]}
const courtRed='#a95751',courtGreen='#53846c'

function surface(kind,wood=false){
  const [w,d]=sizes[kind],a=w/2,b=d/2
  const map=paint(kind==='soccer'?1536:768,kind==='soccer'?2304:1536,(c,W,H)=>{
    c.translate(W/2,H/2);c.scale(W/w,H/d)
    c.fillStyle={basketball:wood?'#af5541':courtGreen,tennis:'#497799',badminton:'#338069',volleyball:'#518269',pool:'#59bcd0',soccer:'#40814c'}[kind]
    c.fillRect(-a,-b,w,d)
    if(wood){
      for(let j=0;j<100;j++)for(let i=-1;i<12;i++){
        c.fillStyle=['#deb175','#dda968','#e6be88','#e2b57b'][(i*7+j*3+8)%4]
        c.fillRect(i*1.5-a+(j%2)*.75,j*.28-b,1.495,.276)
      }
    }
    if(kind==='soccer')for(let i=0;i<14;i+=2){c.fillStyle='#498d55';c.fillRect(-a,i*7.5-b,w,7.5)}
    c.strokeStyle='#fffdf0';c.lineWidth=kind==='soccer'?.145:.062
    const line=(x,y,u,v)=>{c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()}
    const arc=(x,y,r,start=0,end=2*pi)=>{c.beginPath();c.arc(x,y,r,start,end);c.stroke()}
    const spot=(x,y,r)=>{c.beginPath();c.arc(x,y,r,0,2*pi);c.fillStyle='#fffdf0';c.fill()}
    // BV1Sm41197KE, 01:49.4: red centre discs and keys on a green playing surface.
    if(kind==='basketball'&&!wood){
      c.beginPath();c.arc(0,0,1.8,0,2*pi);c.fillStyle=courtRed;c.fill()
    }
    if(kind!=='pool')line(-a,0,a,0)
    if(kind==='basketball')arc(0,0,1.8)
    if(kind==='soccer'){arc(0,0,9.15);spot(0,0,.2)}
    for(const s of [-1,1]){
      c.save();c.scale(1,s);c.translate(0,-b)
      if(kind==='basketball'){
        c.fillStyle=wood?'#227466':courtRed;c.fillRect(-2.45,0,4.9,5.8);c.strokeRect(-2.45,0,4.9,5.8)
        arc(0,5.8,1.8,0,pi);c.setLineDash([.21,.15]);arc(0,5.8,1.8,pi,2*pi);c.setLineDash([])
        const corner=Math.acos(6.6/6.75)
        arc(0,1.575,6.75,corner,pi-corner);arc(0,1.575,1.25,0,pi)
        for(const side of [-1,1]){
          line(side*6.6,0,side*6.6,1.575+6.75*Math.sin(corner))
          for(const y of [1.75,2.6,3.48,4.37])line(side*2.45,y,side*2.63,y)
        }
      }else if(kind==='soccer'){
        c.strokeRect(-20.16,0,40.32,16.5);c.strokeRect(-9.16,0,18.32,5.5)
        spot(0,11,.19);const angle=Math.asin(5.5/9.15);arc(0,11,9.15,angle,pi-angle)
        arc(-a,0,1,0,pi/2);arc(a,0,1,pi/2,pi)
      }else if(kind==='tennis'){
        for(const x of [-4.115,4.115])line(x,0,x,b)
        line(-4.115,b-6.4,4.115,b-6.4);line(0,b-6.4,0,b);line(0,0,0,.17)
      }else if(kind==='badminton'){
        for(const x of [-2.59,2.59])line(x,0,x,b)
        line(-a,.76,a,.76);line(-a,b-1.98,a,b-1.98);line(0,0,0,b-1.98)
      }else if(kind==='volleyball'){
        c.fillStyle='#65967d';c.fillRect(-a,b-3,w,2.96);line(-a,b-3,a,b-3)
      }else{
        c.strokeStyle='#235374';c.lineWidth=.23
        for(let i=0;i<8;i++){
          const x=(i-3.5)*w/8
          line(x,2,x,b);line(x-1,2,x+1,2)
        }
      }
      c.restore()
    }
    const pad=c.lineWidth*.62;c.strokeRect(-a+pad,-b+pad,w-2*pad,d-2*pad)
  })
  return new T.MeshStandardMaterial({map,roughness:wood?.48:.9})
}

function equipment(k){
  const {box,cyl,mesh,beam,wall}=k
  const grid=paint(128,128,c=>{
    c.fillStyle='#fffdf5'
    for(let i=0;i<128;i+=16){c.fillRect(i,0,2.5,128);c.fillRect(0,i,128,2.5)}
  })
  grid.wrapS=grid.wrapT=T.RepeatWrapping
  const fabric=color=>new T.MeshStandardMaterial({map:grid,color,alphaTest:.35,side:T.DoubleSide})
  const net=fabric(white),dark=fabric(0x25373b),iron=new T.MeshStandardMaterial({color:orange})
  const ring=new T.TorusGeometry(.229,.014,7,28).rotateX(pi/2)
  const basket=new T.CylinderGeometry(.215,.131,.41,18,1,true)
  basket.attributes.uv.applyMatrix3(new T.Matrix3().makeScale(2,1))
  function panel(w,h,dip=0){
    const g=new T.PlaneGeometry(w,h,dip?24:1,1),{position:p,uv}=g.attributes
    for(let i=0;i<p.count;i++){
      const u=uv.getX(i),v=uv.getY(i)
      p.setY(i,p.getY(i)-4*dip*u*(1-u)*v);uv.setXY(i,u*w/.62,v*h/.62)
    }
    return g
  }
  function hoop(s,end){
    k.scenery?.('hoop')
    const post=s*(end+.54),board=s*(end-1.2),rim=s*(end-1.575)
    box(green,0,.15,post,.79,.3,.75);wall(0,post,.74,.76,1.82)
    box(0x226b65,0,1.04,post,.34,1.8,.37);box(steel,0,2.36,post,.17,1.45,.18)
    beam(steel,[0,2,post],[0,3.04,board],.14,true)
    box(steel,0,3.06,(post+board)/2,.17,.15,Math.abs(post-board))
    for(const side of [-1,1])beam(steel,[0,2.66,post],[side*.65,3.62,board],.04)
    box(white,0,3.475,board,1.8,1.05,.072)
    wall(0,board,1.8,.1,1.05,2.95)
    wall(0,(post+board)/2,.17,Math.abs(post-board),.15,2.985)
    for(const [w,h,y,c] of [[1.78,1.03,3.475,green],[.59,.45,3.27,orange]])for(const side of [-1,1]){
      box(c,side*(w/2-.023),y,board-s*.041,.046,h,.012)
      box(c,0,y+side*(h/2-.023),board-s*.041,w,.046,.012)
    }
    box(orange,0,3.03,board-.1*s,.18,.055,.21)
    mesh(ring,iron,0,3.05,rim).name='Athletics_Hoop'
    mesh(basket,net,0,2.842,rim,false).name='Athletics_BasketNet'
    k.scenery?.(null)
  }
  function goal(s,end){
    k.scenery?.('goal')
    const z=end*s
    for(const side of [-1,1]){
      const x=side*3.66
      cyl(white,x,1.22,z,.06,2.44);wall(x,z,.13,.14,2.44)
      beam(white,[x,2.44,z],[x,2.44,z+s*1.65],.036)
      beam(white,[x,2.44,z+s*1.65],[x,.03,z+s*1.65],.036)
      mesh(panel(1.65,2.44),net,x,1.22,z+s*.825,false).rotateY(pi/2)
      wall(x,z+s*.825,.06,1.65,2.44)
    }
    cyl(white,0,2.44,z,.06,7.44,[0,0,pi/2]);wall(0,z+s*1.65,7.32,.06,2.44)
    mesh(panel(7.32,2.44),net,0,1.22,z+s*1.65,false)
    mesh(panel(7.32,1.65),net,0,2.44,z+s*.825,false).rotateX(pi/2)
    wall(0,z+s*.825,7.32,1.65,.1,2.39)
    k.scenery?.(null)
  }
  function courtNet(kind,w){
    k.scenery?.('net')
    const tennis=kind==='tennis',volley=kind==='volleyball'
    const [top,h,dip]=tennis?[1.07,1.035,.156]:volley?[2.35,1,0]:[1.55,.76,.026]
    const length=w+(tennis?1.8:volley?1.4:0)
    for(const s of [-1,1]){
      const x=s*length/2
      cyl(green,x,top/2,0,.052,top);cyl(steel,x,.09,0,.15,.18);wall(x,0,.19,.19,top)
      if(volley){
        box(white,s*w/2,top-.5,0,.052,1,.042)
        for(let i=0;i<8;i++)cyl(i%2?white:0xc13734,s*w/2,top+.05+i*.1,0,.014,.1)
      }
    }
    mesh(panel(length,h,dip),volley?net:dark,0,top-h/2,0,false).name='Athletics_'+kind+'_Net'
    const at=u=>[u*length/2,top-dip*(1-u*u),0],n=dip?12:1
    for(let i=0;i<n;i++)beam(white,at(2*i/n-1),at(2*(i+1)/n-1),.049,true)
    if(tennis)box(white,0,.457,0,.05,.914,.04)
    wall(0,0,length,.052,top)
    k.scenery?.(null)
  }
  return {hoop,goal,courtNet}
}

export function onBasketballApron(x,z,pad=0){
  return basketballAprons.some(b=>x>=b.left-pad&&x<=b.right+pad&&z>=b.top-pad&&z<=b.bottom+pad)
}

// The red run-offs link whole rows in the aerial footage (01:46-01:50).
function courtAprons(k){
  function pave({x,z,w,d},color){
    k.local(x,z,1,1,1,()=>{
      // Below paths and court lines, above the grass. No raised kerbs at crossings.
      k.box(color,0,-.048,0,w,.024,d,null,false)
      for(const s of [-1,1]){
        k.box(0xc1bdac,s*(w/2+.15),-.048,0,.3,.024,d+.6,null,false)
        k.box(0xc1bdac,0,-.048,s*(d/2+.15),w,.024,.3,null,false)
        k.box(0x626967,s*(w/2+.14),-.036,0,.11,.005,d,null,false)
      }
    },0,'Athletics_Aprons')
  }
  for(const area of basketballAprons)pave(area,courtRed)
  for(const [kind,padX,padZ,color] of [['volleyball',2.8,1.65,courtRed],
    ['tennis',...apronMargins.tennis,courtGreen],['badminton',...apronMargins.badminton,courtGreen]]){
    const area=bounds(fields.filter(f=>f.kind===kind&&!f.estimated).flatMap(f=>f.ring))
    pave({...area,w:area.w+padX*2,d:area.d+padZ*2},color)
  }
}

// track-00.png shows a dark open truss above a red fascia. Match the existing
// cantilever chords in courts.js, leaving the seating and stair profiles intact.
function standTrim(k,{x,z,yaw,depth,length,section,blocks,step},index){
  const front=-depth/2,back=depth/2,half=length/2,bays=Math.round(length/8.1)
  const {box,beam}=k,clay=0xbf553d,cap=0xe5ddcb
  k.local(x,z,1,1,1,()=>{
    box(clay,front+.21,8.16,0,.09,.43,length+.58)
    box(cap,front+.21,8.39,0,.14,.08,length+.61)
    box(0x613b34,front+.29,7.93,0,.22,.08,length+.56)
    for(let i=0;i<=bays;i++){
      const v=-half+.16+(length-.32)*i/bays
      const joint=(u,top)=>[u,top?8.62-.5*(back-.36-u)/(depth-1.46):6.5+1.57*(back-.36-u)/(depth-2.51),v]
      for(let j=0;j<5;j++){
        const a=back-1.5-j*2.15
        beam(0x576562,joint(a,j%2===0),joint(a-2.15,j%2!==0),.105,true)
      }
      box(cap,back-.36,6.43,v,.65,.22,.57)
    }
    for(let i=0;i<blocks;i++){
      const v=-half+section*(i+.5),u=front+step/2
      box(clay,u-.024,.445,v,.055,.43,section-1.76)
      box(cap,u-.046,.649,v,.1,.07,section-1.76)
    }
    // Recesses stay on the solid end walls, behind the oblique handrails.
    for(const side of [-1,1]){
      const v=side*half
      for(const [u,w,top] of [[front+7.87,2.28,2.49],[front+10.28,2.54,3.32],[back-2.34,4.66,4.56]]){
        box(clay,u,top/2,v,w,top,.072)
        box(0x302f30,u,1.19,v+side*.05,w-.42,2.05,.055)
        box(cap,u,top-.09,v+side*.06,w,.14,.12)
      }
    }
  },yaw,'Stand_'+(index+1))
}

export function sportsFields(k){
  courtAprons(k)
  courtFencing(k)
  stands.forEach((stand,i)=>{
    k.building?.('annex:stand'+(i+1));standTrim(k,stand,i);k.building?.(null)
  })
  const mats=new Map(),gear=equipment(k)
  for(const court of fields){
    const {id,ring:[a,b,c],kind}=court
    const length=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1])
    const ab=length(a,b),bc=length(b,c),w=Math.min(ab,bc),d=Math.max(ab,bc),edge=ab<bc?a:c
    const yaw=Math.atan2(edge[1]-b[1],edge[0]-b[0])
    if(!mats.has(kind))mats.set(kind,surface(kind))
    k.local((a[0]+c[0])/2+courtOffset(court),(a[1]+c[1])/2,1,1,1,()=>{
      const field=k.mesh(new T.PlaneGeometry(w,d).rotateX(-pi/2),mats.get(kind),0,-.008,0,false)
      field.name=`Athletics_${kind}_${id}`;field.userData.fieldId=id
      if(kind==='pool'){
        for(let i=-3;i<=3;i++){
          const x=i*w/8
          k.box(i%2?0xf6bf45:0xf7f6ea,x,.052,0,.105,.105,d-8)
          for(const s of [-1,1])k.box(0xc64a43,x,.052,s*(d/2-2),.105,.105,4)
        }
      }else if(kind==='basketball')for(const s of [-1,1])gear.hoop(s,d/2)
      else if(kind==='soccer')for(const s of [-1,1])gear.goal(s,d/2)
      else gear.courtNet(kind,w)
    },yaw,'Athletics_'+kind)
  }
}

export function arenaInterior(k,{room,width=18,depth=24}){
  const {box,wall,mesh,beam,cyl}=k
  if(room==='社团活动室'){
    k.local(0,0,1,1,1,()=>{
      box(0x955b38,0,1.99,-depth+.23,6.47,2.38,.14)
      box(0x226259,0,1.99,-depth+.31,6.24,2.16,.065)
      k.sign('体育社团',0,2.66,-depth+.39,2.28,.45,0,true)
      for(const side of [-1,1]){
        const x=side*width*.5
        for(const z of [-2,1.5]){
          box(0xdbb178,x,.79,z,2.62,.09,1.09);wall(x,z,2.62,1.09,.85)
          for(const s of [-1,1]){
            box(steel,x+s*1.1,.37,z,.083,.74,.87)
            box(green,x+s*.63,.28,z+.96,.51,.56,.53);wall(x+s*.63,z+.96,.51,.53,.56)
            box(green,x+s*.63,.72,z+1.18,.51,.46,.072)
          }
          box(white,x,.849,z,.34,.021,.24)
        }
        for(let j=0;j<4;j++){
          const u=side*(width-1.11-j*.78)
          box(steel,u,1.02,-depth+.7,.76,2.04,.65)
          box(0x83a99c,u,1.02,-depth+.36,.69,1.95,.036)
          for(let i=0;i<3;i++)box(steel,u,1.68+i*.06,-depth+.33,.44,.023,.025)
        }
        wall(side*(width-2.28),-depth+.7,3.12,.76,2.04)
      }
    },0,'Arena_Club')
    return
  }
  if(room!=='主球场'&&room)return
  const scale=Math.min(1,(width-1.32)/14,(depth-1)/7.5)
  const gear=equipment(k),zone='Arena_Interior'
  // The touchline faces the entrance. Both basket supports are outside the walk-in axis.
  k.local(0,0,1,1,1,()=>{
    const floor=mesh(new T.PlaneGeometry(15*scale,28*scale).rotateX(-pi/2),surface('basketball',true),0,.024,0,false)
    floor.name='Arena_CentreCourt'
    for(const s of [-1,1])gear.hoop(s,14*scale)
  },pi/2,zone)
  if(width<16||depth<15)return
  const glow=new T.MeshStandardMaterial({color:white,emissive:0xfff8dc,emissiveIntensity:1.3})
  k.local(0,0,1,1,1,()=>{
    box(0x26736b,0,.009,0,width*2-.34,.017,depth*2-.34,null,false)
    for(let i=-3;i<=3;i++){
      const z=i*(depth-2)/3
      for(const y of [8.87,10.39])box(steel,0,y,z,width*2-.26,.16,.16)
      for(let j=-8;j<8;j++){
        const a=(width-.2)/8
        beam(steel,[j*a,j%2?8.87:10.39,z],[(j+1)*a,j%2?10.39:8.87,z],.108,true)
      }
      for(const s of [-1,1]){
        box(0xddd7c5,s*(width-.38),4.53,z,.49,9.06,.55)
        for(const x of [4,11]){
          box(steel,s*x,8.65,z,2.65,.23,.79)
          mesh(new T.BoxGeometry(2.56,.064,.71),glow,s*x,8.51,z,false)
        }
      }
    }
    for(const side of [-1,1]){
      for(let i=-8;i<=8;i++){
        const z=i*(depth-1.85)/8
        box(0xa7cccf,side*(width-.18),5.61,z,.087,3.25,2.43)
        for(const y of [4.01,5.67,7.23])box(steel,side*(width-.25),y,z,.09,.068,2.46)
      }
      for(const s of [-1,1]){
        const x=side*8.66
        const rows=Math.min(8,Math.floor((depth-11)/.95))
        for(let i=0;i<rows;i++){
          const z=s*(depth-1.46-(rows-1-i)*.95),y=.37+i*.39
          box(0xbbb8aa,x,y/2,z,13.45,y,.96)
          box(white,x,y,z-s*.427,13.45,.036,.076)
          for(let j=-10;j<=10;j++){
            const u=x+j*.586,hue=i===3?0xe2ae52:side<0?0x236878:0x835044
            box(hue,u,y+.19,z,.54,.11,.47)
            box(hue,u,y+.388,z+s*.215,.54,.42,.084)
          }
        }
        wall(x,s*(depth-.985-rows*.475),13.45,rows*.95,rows*.39+.57)
        const seat=side*6.7
        box(0xdfb280,seat,.45,s*9.75,5.4,.12,.49)
        wall(seat,s*9.75,5.4,.49,.52)
        for(const u of [-2.35,0,2.35])box(steel,seat+u,.22,s*9.75,.088,.44,.4)
      }
      const x=side*12.56
      for(const z of [-10.14,-9.71]){
        for(const i of [-1,1])cyl(steel,x+i*1.06,.59,z,.036,1.17)
        for(const y of [.27,.76])box(steel,x,y,z,2.19,.07,.065)
      }
      for(const y of [.39,.88])for(let j=-3;j<=3;j++)k.orb(orange,x+j*.29,y,-9.925,.128,.128,.128)
      wall(x,-9.925,2.2,.5,1.16)
    }
    const board=paint(768,256,(c,w,h)=>{
      c.fillStyle='#142527';c.fillRect(0,0,w,h);c.textAlign='center'
      c.fillStyle='#fff9e6';c.font='bold 39px Microsoft YaHei,sans-serif'
      c.fillText('主队',138,61);c.fillText('综合馆',384,61);c.fillText('客队',630,61)
      c.fillStyle='#ffb74b';c.font='bold 104px monospace';c.fillText('00',138,190);c.fillText('00',630,190)
      c.fillStyle='#ff6749';c.font='bold 74px monospace';c.fillText('10:00',384,179)
    })
    box(steel,0,6.72,-depth+.34,8.32,2.9,.35)
    mesh(new T.PlaneGeometry(8,2.66),new T.MeshStandardMaterial({map:board,emissiveMap:board,emissive:white,emissiveIntensity:.46}),0,6.72,-depth+.53,false).name='Arena_Scoreboard'
  },0,zone)
}
