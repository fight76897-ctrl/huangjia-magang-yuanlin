// Small things that make a room somebody's: posters, plants, a sleeping cat, a
// coat rack, a fish tank. Each room draws its own few from the list, only where
// nothing else stands and nobody has to walk.
import * as T from 'three'
import {paint} from '../../shared/utils/draw.js'
import {gearStore} from '../../gameplay/missions/props.js'

const sides=[-1,1]
const posters=[
  ['生理生化','必有一挂','（挂科的挂）','#f6d86b','#7a2b16'],['病理病生','九死一生','活着的请举手','#2c3d52','#ffe7a8'],['今日不宜','说“今天真闲”','值班室 宣','#c8402e','#fff3d6'],
  ['早八','使人清醒','也使人窦性心动过速','#5fa7a0','#ffffff'],['戴口罩','洗手','别摸脸','#e9f3f5','#1f5f7a'],['无偿献血','五楼报名','献完送牛奶','#d94a4a','#ffffff'],
  ['206 块骨头','背完了吗','没有','#f3ead6','#3c3026'],['失物招领','听诊器一副','脑子若干','#fff7df','#8a3a1c'],['社团招新','什么都不会','也可以来','#7d5fb0','#ffe9b8'],
  ['肝','只有一个','请省着用','#8a3b2e','#ffdcb0'],['考研倒计时','? ? ? 天','先睡一觉','#26354f','#9fd6ff'],['心电图夏令营','第一课','别把导联夹自己','#eaf6ee','#26724a'],
  ['食堂新品','折耳根拿铁','勇者免单','#f0a94a','#5a2510'],['校园歌手赛','报名截止','昨天','#e76f8c','#fff'],['解剖楼','请勿喧哗','老师们在休息','#e7e3da','#4a4f55'],['羽毛球约战','找小姚','输了请喝水','#3e8f6a','#fdf6d8']
]
function poster(k,i,x,y,z,yaw,w=.74,h=1.02){
  const [a,b,c,ground,ink]=posters[i%posters.length]
  const map=paint(296,408,(g,W,H)=>{
    g.fillStyle=ground;g.fillRect(0,0,W,H);g.strokeStyle=ink;g.lineWidth=5;g.strokeRect(14,14,W-28,H-28)
    g.fillStyle=ink;g.textAlign='center';g.textBaseline='middle'
    const fit=(text,size,y)=>{g.font=`bold ${size}px sans-serif`;const s=Math.min(size,size*(W-52)/g.measureText(text).width);g.font=`bold ${s}px sans-serif`;g.fillText(text,W/2,y)}
    fit(a,60,H*.27);fit(b,50,H*.47);g.fillRect(W*.3,H*.59,W*.4,4);fit(c,28,H*.70)
    g.globalAlpha=.85;g.lineWidth=5;g.beginPath();g.moveTo(34,H*.86);for(const [u,v] of [[.28,0],[.33,-.03],[.38,.02],[.42,-.09],[.47,.06],[.52,0],[.66,0],[.72,-.03],[.78,0]])g.lineTo(W*u,H*(.86+v));g.lineTo(W-34,H*.86);g.stroke()
  })
  k.mesh(new T.PlaneGeometry(w,h),new T.MeshLambertMaterial({map}),x,y,z,false).rotation.y=yaw
}
const at=(x,z,yaw)=>(u,v)=>[x+Math.cos(yaw)*u+Math.sin(yaw)*v,z-Math.sin(yaw)*u+Math.cos(yaw)*v]
// Every piece faces +z before it is turned by yaw. size: half width, half depth, height.
const pieces={
  fern:{size:[.36,.36,1.5],draw({box,cyl,orb},x,z,yaw,r){const pot=[0xd8d2c4,0x3d5a66,0xc9673f][r%3];cyl(pot,x,.24,z,.25,.48);cyl(0x5a3b28,x,.49,z,.24,.02);for(let i=0;i<13;i++){const a=i*2.4;orb(i%3?0x4f8a4d:0x79ab57,x+Math.sin(a)*.20,.85+(i%5)*.12,z+Math.cos(a)*.20,.055,.40,.13,[.62*Math.cos(a),0,-.62*Math.sin(a)])}}},
  cactus:{size:[.24,.24,1.2],draw({cyl,orb},x,z){cyl(0xc77b4a,x,.17,z,.19,.34);orb(0x3f7f52,x,.72,z,.11,.42,.11);orb(0x3f7f52,x+.17,.78,z,.06,.17,.06);orb(0x3f7f52,x-.16,.66,z,.06,.14,.06);orb(0xf07fa0,x,1.15,z,.05,.035,.05)}},
  coats:{size:[.32,.32,1.8],draw({box,cyl,orb},x,z,yaw,r){cyl(0x6d4a31,x,.9,z,.024,1.8);cyl(0x6d4a31,x,.02,z,.24,.04);for(let i=0;i<3;i++){const a=i*2.1+r,u=x+Math.sin(a)*.17,v=z+Math.cos(a)*.17;orb(0xf4f6f6,u,1.12,v,.15,.47,.085,[0,a,0]);orb(0xf4f6f6,u,1.52,v,.17,.09,.09,[0,a,0])}cyl(0x20262b,x+.10,1.42,z+.21,.018,.30)}},
  tank:{size:[.62,.28,1.25],draw(k,x,z,yaw,r,ctx){const {box,cyl,orb}=k,p=at(x,z,yaw);box(0x4a3a2f,x,.36,z,1.16,.72,.44,[0,yaw,0]);box(0x2a2f33,x,1.23,z,1.10,.05,.40,[0,yaw,0])
      const water=k.mesh(new T.BoxGeometry(1.06,.48,.36),new T.MeshStandardMaterial({color:0x7cc6dc,transparent:true,opacity:.45,roughness:.15}),x,.97,z,false);water.rotation.y=yaw;box(0xd9c08a,x,.75,z,1.04,.05,.34,[0,yaw,0])
      for(let i=0;i<4;i++){const [u,v]=p(-.4+i*.27,-.08);orb(0x3f8f55,u,.90,v,.025,.13+.03*(i%2),.025)}
      const fish=[0xf27a2a,0xffd257,0xe8453a].map((color,i)=>{const g=new T.Group(),m=new T.MeshLambertMaterial({color});g.add(new T.Mesh(new T.SphereGeometry(.035,10,8).scale(1.5,1,.55),m));const t=new T.Mesh(new T.ConeGeometry(.026,.05,4).rotateZ(-Math.PI/2),m);t.position.x=-.066;g.add(t);k.mesh(new T.BufferGeometry(),m,0,-9,0,false);g.userData.phase=i*2.1;ctx.scene.add(g);return g})
      ctx.updates.push(t=>fish.forEach((g,i)=>{const a=t*(.45+.1*i)+g.userData.phase,u=.36*Math.sin(a),[X,Z]=p(u,.06*Math.sin(a*1.7));g.position.set(X,.93+.08*Math.sin(a*.8+i)+.04*i,Z);g.rotation.y=yaw+(Math.cos(a)>0?0:Math.PI)+.15*Math.sin(t*9+i)}))}},
  bags:{size:[.55,.5,.7],draw({orb},x,z,yaw,r){const c=[0xd9704a,0x4a86a8,0xe0b13f,0x7d5fb0];orb(c[r%4],x-.2,.27,z,.40,.29,.38);orb(c[r%4],x-.2,.50,z-.14,.30,.23,.20);orb(c[(r+1)%4],x+.36,.20,z+.16,.28,.21,.27)}},
  board:{size:[.8,.28,1.9],draw(k,x,z,yaw,r){const {box}=k;for(const s of sides){const [u,v]=at(x,z,yaw)(s*.68,0);box(0x8b9499,u,.95,v,.04,1.9,.04,[0,yaw,0]);box(0x8b9499,u,.05,v,.05,.05,.5,[0,yaw,0])}
      const text=[['今日目标：','活着下课'],['肝 → 肾 → 我','（都快不行了）'],['复习进度','▮▯▯▯▯▯▯ 8%'],['谁拿了我的红笔','扣你一次早八']][r%4]
      const map=paint(512,320,(g,W,H)=>{g.fillStyle='#fbfcfa';g.fillRect(0,0,W,H);g.strokeStyle='#9aa5a9';g.lineWidth=10;g.strokeRect(5,5,W-10,H-10);g.fillStyle='#24506e';g.textAlign='center';g.font='bold 52px sans-serif';g.fillText(text[0],W/2,96,W-50);g.fillStyle='#c2412d';g.fillText(text[1],W/2,176,W-50);g.strokeStyle='#2f9a62';g.lineWidth=5;g.beginPath();g.moveTo(40,256);for(let i=0;i<4;i++){const o=40+i*108;g.lineTo(o+24,256);g.lineTo(o+34,244);g.lineTo(o+44,256);g.lineTo(o+54,204);g.lineTo(o+64,280);g.lineTo(o+74,256);g.lineTo(o+104,256)}g.stroke()})
      const [u,v]=at(x,z,yaw)(0,.022);k.mesh(new T.PlaneGeometry(1.32,.82),new T.MeshLambertMaterial({map}),u,1.36,v,false).rotation.y=yaw;box(0xdfe4e4,x,1.36,z,1.36,.86,.03,[0,yaw,0])}},
  heart:{size:[.27,.27,1.4],draw({box,cyl,orb},x,z){box(0xf1efe8,x,.45,z,.44,.9,.44);cyl(0x2b2f33,x,.93,z,.13,.05);orb(0xb8323a,x,1.14,z,.13,.17,.11,[0,0,.4]);orb(0x3f6ca6,x-.05,1.26,z,.07,.08,.07);cyl(0xc23a40,x+.03,1.34,z,.032,.17,[0,0,-.25]);cyl(0x4e78b0,x-.06,1.33,z,.025,.13,[0,0,.3])}},
  cat:{size:[.36,.3,.35],draw(k,x,z,yaw,r,ctx){const {orb,cyl}=k,c=[0xe09a4a,0x3a3a40,0xe9e2d4][r%3];cyl(0x9a6f56,x,.05,z,.34,.10);cyl(0xe8d9c4,x,.11,z,.29,.03);const g=new T.Group(),m=new T.MeshLambertMaterial({color:c}),add=(sx,sy,sz,px,py,pz)=>{const o=new T.Mesh(new T.SphereGeometry(1,14,10),m);o.scale.set(sx,sy,sz);o.position.set(px,py,pz);o.castShadow=true;g.add(o);return o};const body=add(.21,.105,.16,0,.10,0);add(.085,.075,.08,.17,.10,.09);add(.14,.03,.03,-.06,.05,.17);for(const s of sides){const e=new T.Mesh(new T.ConeGeometry(.028,.05,4),m);e.position.set(.17+s*.04,.18,.09);g.add(e)}g.position.set(x,.12,z);ctx.scene.add(g);ctx.updates.push(t=>{body.scale.y=.105+.008*Math.sin(t*1.9)})}},
  bins:{size:[.5,.25,.9],draw({box},x,z,yaw){[0x2f7fc1,0x3d9a57,0x6b7378].forEach((c,i)=>{const [u,v]=at(x,z,yaw)((i-1)*.32,0);box(c,u,.38,v,.28,.76,.34,[0,yaw,0]);box(0x20262b,u,.79,v,.29,.05,.35,[0,yaw,0])})}},
  parcels:{size:[.45,.35,.8],draw({box},x,z,yaw,r){[[0,.17,0,.62,.34,.42],[-.08,.46,.02,.42,.24,.34],[.16,.66,0,.26,.16,.24]].forEach(([u,y,v,w,h,d],i)=>{const [a,b]=at(x,z,yaw)(u,v);box(i===1?0xd4a870:0xc79a62,a,y,b,w,h,d,[0,yaw+(i-1)*.12,0]);box(0xe9dfc8,a,y+h/2+.002,b,w*.98,.004,.06,[0,yaw+(i-1)*.12,0])})}},
  guitar:{size:[.25,.22,1.1],draw({orb,box,cyl},x,z,yaw,r){const c=[0xb5642f,0x26303a,0xd8a24a][r%3];orb(c,x,.32,z,.21,.20,.055,[.12,yaw,0]);orb(c,x,.56,z-.02,.155,.15,.05,[.12,yaw,0]);cyl(0x1c1512,x,.46,z+.045,.05,.01,[Math.PI/2,0,0]);box(0x5a3a24,x,.90,z-.07,.045,.58,.025,[.12,yaw,0]);box(0x2b2f33,x,.04,z,.34,.05,.30,[0,yaw,0])}},
  umbrellas:{size:[.2,.2,.95],draw({cyl,orb},x,z,yaw,r){cyl(0x4b5257,x,.25,z,.17,.5);const c=[0xd9443a,0x2f6fb0,0xf0c04a,0x3d8f6a];for(let i=0;i<4;i++){const a=i*1.6+r;cyl(c[i],x+Math.sin(a)*.07,.52,z+Math.cos(a)*.07,.028,.62,[.1*Math.cos(a),0,-.1*Math.sin(a)])}}}
}
const wants={lab:['heart','coats','board','cactus','bins','fern'],clinic:['tank','fern','heart','bins','umbrellas'],food:['bins','fern','umbrellas','cat','parcels'],office:['fern','coats','tank','parcels','cactus'],
  dorm:['parcels','cat','umbrellas','guitar','bags'],staff:['tank','fern','coats','cat'],fitness:['fern','bins','bags'],class:['board','bags','fern','cat','guitar','parcels','umbrellas','cactus','bins'],kitchen:['cactus','bins']}

// Random comparisons depend on the engine's sort implementation. Draw once per swap.
function shuffled(source,rand){
  const list=source.slice()
  for(let i=list.length-1;i>0;i--){
    const j=Math.floor(rand()*(i+1)),item=list[i]
    list[i]=list[j];list[j]=item
  }
  return list
}

export function decorate(k,ctx){
  const {width:W,depth:D,room,roomType,doors,seats,locations,panes=[],footprints=[],teaching,court,library,shop,bath,site,theme}=ctx
  if(court||shop||bath||!theme)return
  let h=2166136261;for(const c of `${room}#${site.id}#${ctx.floor}`)h=Math.imul(h^c.charCodeAt(0),16777619)
  const rand=()=>{h=Math.imul(h^h>>>15,2246822519);h^=h>>>13;return (h>>>0)/4294967296}
  if(ctx.dorm)return dorm(k,ctx,rand)
  const [gx,gz]=ctx.guidePos,used=[]
  const busy=(x,z,a,b)=>{
    if(Math.abs(x)+a>W-.12||Math.abs(z)+b>D-.12)return true
    // A teacher and a student can pass each other all the way up to the front wall.
    if(teaching&&Math.abs(x)<1.05+a)return true
    if(Math.hypot(x-gx,z-gz)<1.5||Math.abs(x)<1.25&&z>D-4.8)return true
    for(const d of doors)if(Math.hypot(x-(d.x??99),z-(d.z??99))<1.35+a)return true
    for(const q of [...seats,...locations])if(Math.hypot(x-(q.x??99),z-(q.z??99))<.62+Math.max(a,b))return true
    for(const q of [...footprints,...used])if(Math.abs(x-q.x)<a+q.w/2+.14&&Math.abs(z-q.z)<b+q.d/2+.14)return true
    return false
  }
  // Along the four walls, corners first.
  const spots=[]
  for(const sx of sides)for(const sz of sides)spots.push([sx,sz*(D-.62),'x',0],[sx*(W-.62),sz,'z',0])
  for(let z=-D+1.6;z<D-1.4;z+=1.1)for(const s of sides)spots.push([s,z,'x',1])
  for(let x=-W+1.6;x<W-1.4;x+=1.1)for(const s of sides)spots.push([x,s,'z',1])
  const list=shuffled(wants[roomType]??wants[site.type]??wants.class,rand),count=Math.round(3+rand()*2)
  let placed=0
  for(const name of list){
    if(placed>=count)break
    const {size:[a,b,tall],draw}=pieces[name],order=shuffled(spots,rand).sort((p,q)=>p[3]-q[3])
    for(const [p,q,axis] of order){
      const s=axis==='x'?p:q,yaw=axis==='x'?-s*Math.PI/2:s>0?Math.PI:0,x=axis==='x'?s*(W-.2-b):p*(Math.abs(p)===1?W-.3-a:1),z=axis==='x'?(Math.abs(q)>D-1?Math.sign(q)*(D-.3-a):q):s*(D-.2-b),[wx,wz]=axis==='x'?[b,a]:[a,b]
      if(busy(x,z,wx,wz))continue
      draw(k,x,z,yaw,Math.floor(rand()*12),ctx);k.wall(x,z,wx*2,wz*2,tall);used.push({x,z,w:wx*2,d:wz*2});placed++;break
    }
  }
  // Posters only on bare wall: away from windows, doors, boards and signs.
  let n=Math.floor(rand()*posters.length),hung=0
  for(const s of sides)for(let z=-D+.9;z<D-.7;z+=.98){
    if(hung>=(teaching?4:6))break
    if(panes.some(p=>Math.abs(p.x-s*W)<.6&&Math.abs(p.z-z)<p.w/2+.5&&p.y-p.h/2<2.3))continue
    if(footprints.some(q=>q.h>1.3&&Math.abs(q.x-s*W)<q.w/2+.45&&Math.abs(q.z-z)<q.d/2+.42)||doors.some(d=>Math.abs((d.x??99)-s*W)<1&&Math.abs((d.z??99)-z)<1.4))continue
    poster(k,n++,s*(W-.105),1.72+.05*Math.sin(z*7),z,-s*Math.PI/2);hung++
  }
  if(!teaching&&roomType!=='food'&&roomType!=='lobby')entrance(k,ctx,n)
}
// Either side of the way out as well.
function entrance(k,ctx,n){
  const {width:W,depth:D,doors,footprints}=ctx
  for(const s of sides)for(let x=2.5;x<W-1.9;x+=1.02){
    if(doors.some(d=>Math.abs((d.x??99)-s*x)<1.5&&Math.abs((d.z??99)-D)<1.5)||footprints.some(q=>q.h>1.2&&Math.abs(q.z-D)<q.d/2+.5&&Math.abs(q.x-s*x)<q.w/2+.5))continue
    poster(k,n++,s*x,1.74+.04*Math.sin(x*5),D-.105,Math.PI)
  }
}
function dorm(k,ctx,rand){
  const {box,cyl,orb}=k,{ceiling}=ctx,gear=gearStore(),n=Math.floor(rand()*posters.length)
  // A rug in the aisle and the taste of whoever lives here.
  const rug=[['#d9704a','#f4e3c4'],['#3f6f8f','#e7eef2'],['#7d5fb0','#efe6f7'],['#4b7f5a','#e9efdc'],['#c94f62','#fbe9e6']][Math.floor(rand()*5)],style=Math.floor(rand()*3)
  const map=paint(192,384,(c,W,H)=>{c.fillStyle=rug[1];c.fillRect(0,0,W,H);c.fillStyle=rug[0];if(style===0)for(let y=0;y<H;y+=48)c.fillRect(0,y,W,24);else if(style===1){for(let y=0;y<4;y++)for(let x=0;x<2;x++){c.beginPath();c.moveTo(x*96+48,y*96+8);c.lineTo(x*96+88,y*96+48);c.lineTo(x*96+48,y*96+88);c.lineTo(x*96+8,y*96+48);c.fill()}}else{c.lineWidth=16;c.strokeStyle=rug[0];c.strokeRect(18,18,W-36,H-36);c.beginPath();c.ellipse(W/2,H/2,44,96,0,0,7);c.fill()}})
  k.mesh(new T.PlaneGeometry(1.15,2.3).rotateX(-Math.PI/2),new T.MeshLambertMaterial({map}),0,.012,.35,false)
  for(const s of sides)poster(k,n+(s>0?5:0),s*1.62,1.62,-2.775,0,.42,.58)
  if(gear.has('anatomy'))poster(k,6,-1.62*1,2.32,-2.77,0,.5,.62)
  if(gear.has('lights')||rand()<.3){
    const glow=[0xffd27a,0xffb0c4,0x9fdcff].map(color=>new T.MeshBasicMaterial({color})),g=new T.SphereGeometry(.018,8,6)
    for(const s of sides)for(let i=0;i<26;i++){const z=2.62-i*.21;k.mesh(g,glow[i%3],s*1.585,2.06-.05*Math.abs(Math.sin(i*.9)),z,false)}
  }
  if(gear.has('neon')){
    const map=paint(768,224,(c,W,H)=>{c.clearRect(0,0,W,H);c.textAlign='center';c.textBaseline='middle';c.font='bold 150px sans-serif';c.shadowColor='#ff4f9a';c.shadowBlur=36;c.fillStyle='#ff86bb';for(let i=0;i<3;i++)c.fillText('不挂科',W/2,H/2+6);c.shadowBlur=0;c.fillStyle='#fff1f7';c.font='bold 144px sans-serif';c.globalAlpha=.75;c.fillText('不挂科',W/2,H/2+6)})
    const sign=k.mesh(new T.PlaneGeometry(1.35,.40),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}),-1.55,2.36,1.5,false);sign.rotation.y=Math.PI/2;sign.name='DormNeon'
    const light=new T.PointLight(0xff5fa8,2.2,4.2,1.6);light.position.set(-.9,2.2,1.5);ctx.scene.add(light);ctx.updates.push((t,dt,state={})=>{light.intensity=.5+2.6*(state.night??0)+.06*Math.sin(t*31)})
  }
  if(gear.has('beanbag')){orb(0xe07a4a,.62,.22,-2.18,.42,.24,.38);orb(0xd96f3e,.62,.37,-2.36,.34,.25,.17);k.wall(.62,-2.18,.6,.6,.5)}
}
