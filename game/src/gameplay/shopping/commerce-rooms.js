import {standTall} from '../../actors/wardrobe/stature.js'
import * as T from 'three'
import {paint} from '../../shared/utils/draw.js'
import {ambientPerson} from '../../actors/npc/named-actors.js'
import {bank,market,available,sections} from './commerce-catalog.js'

const ink=0x233848,white=0xfffcf2,steel=0x88999d,red=0xa21e32,teal=0x126c68
const sides=[-1,1]

function point(ctx,action,label,x,z,section='',radius=1.6,yaw=0){
  const p={kind:'commerce',store:ctx.room,action,label,x,z,y:1.12,radius,section,yaw}
  ctx.locations.push(p)
  return p
}

function panel(k,text,sub,x,y,z,w,h,bg='#164d4b',angle=0){
  const map=paint(512,Math.max(56,Math.round(512*h/w)),(c,W,H)=>{
    c.fillStyle=bg;c.fillRect(0,0,W,H)
    c.textBaseline='middle';c.textAlign='center';c.fillStyle='#fffef8'
    c.font=`bold ${Math.min(94,H*(sub?.39:.66))}px Microsoft YaHei, sans-serif`
    c.fillText(text,W/2,H*(sub?.33:.5),W*.91)
    if(sub){
      c.fillStyle='#ffe1a3';c.font=`bold ${Math.min(48,H*.22)}px Microsoft YaHei, sans-serif`
      c.fillText(sub,W/2,H*.74,W*.93)
    }
  })
  const m=k.mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}),x,y,z,false)
  m.rotation.y=angle;m.name=text
}

function entry(ctx){
  // Retain the shell's door control, sliding animation and collision boundary.
  for(const leaf of ctx.scene.children){
    if(leaf.geometry?.type!=='BoxGeometry'||leaf.children.length!==2||leaf.position.z<ctx.depth-.4)continue
    Object.assign(leaf.material,{transparent:true,opacity:.42,depthWrite:false})
    leaf.material.color.setHex(0x8cc8cb)
    const [stripe,handle]=leaf.children
    stripe.material.color.setHex(ctx.room===bank?red:teal);stripe.scale.y=.11;stripe.position.y=0
    handle.position.z=-.065
  }
}

function banking(k,ctx){
  const {box,cyl,wall,mesh}=k,{solid,guidePos,chair,plant}=ctx
  guidePos.splice(0,2,2.49,-3.42)
  box(red,0,2.98,-4.48,8.76,.77,.32)
  panel(k,'中国银行  ·  自助银行','BANK OF CHINA     /     24h',0,2.99,-4.309,5.15,.73,'#9f1930')
  for(const [i,x] of [-2.73,-.81].entries()){
    const p=point(ctx,i?'deposit':'withdraw',i?'ATM · 存款':'ATM · 取款',x,-2.76,'',1.36)
    const z=-3.52
    solid(0xced6d8,x,-4.06,1.52,1.06,2.41)
    box(ink,x,1.54,z,1.32,1.21,.088)
    box(red,x,2.28,z,1.52,.29,.095)
    panel(k,i?'02   存取款':'01   取款','',x,2.28,z+.051,1.31,.245,'#a31b32')
    panel(k,i?'存款服务':'取款服务','校园钱包   /   虚拟币',x-.105,1.65,z+.048,.81,.52,'#154e65')
    for(let j=0;j<4;j++)for(const s of sides)box(steel,x-.105+s*.463,1.46+j*.12,z+.061,.071,.051,.045)
    box(ink,x,.974,z+.089,1.34,.12,.41)
    box(0x0e181f,x-.2,1.156,z+.076,.58,.132,.081)
    box(0x6af1ab,x-.2,1.18,z+.12,.41,.017,.009)
    box(0x4ac186,x+.454,1.319,z+.088,.194,.043,.105)
    p.slot={x:x-.2,y:1.143,z:z+.13}
    for(let r=0;r<4;r++)for(let j=0;j<3;j++)box(j===2&&r===0?teal:0xe1e6e7,x+.2+j*.085,1.044,z+.085+r*.055,.074,.023,.046)
    const key=mesh(new T.BoxGeometry(.07,.016,.045),new T.MeshBasicMaterial({color:0x85ff8c}),x+.37,1.064,z+.085,false)
    key.name='ATM key';key.visible=false
    p.press=()=>{key.visible=true}
    ctx.updates.push(()=>{key.visible=key.visible&&p.active===true})
    box(steel,x,.395,z+.016,1.335,.58,.056)
    for(let j=0;j<6;j++)box(ink,x,.26+j*.052,z+.047,.63,.021,.024)
    box(0xb32a3b,x,.012,-1.98,1.57,.019,.057,null,false)
  }
  for(const x of [-3.66,-1.77,.13]){
    solid(0xd4dfe0,x,-3.7,.084,1.72,1.14)
    box(0x859ca4,x,1.62,-3.71,.065,1.72,.072)
    mesh(new T.BoxGeometry(.047,.94,1.66),new T.MeshStandardMaterial({color:0x91b4bd,transparent:true,opacity:.4}),x,1.61,-3.71)
  }
  solid(0xd4ac86,2.42,-2.59,3.47,.82,1.03)
  box(white,2.42,1.053,-2.59,3.56,.083,.92)
  box(red,2.42,.84,-2.17,3.44,.071,.032)
  ctx.pc(1.34,-2.55)
  panel(k,'咨询服务','09:00 - 17:00',2.83,.54,-2.168,1.29,.51,'#813340')
  panel(k,'A 016     01 号窗口','综合服务    /    09:00 - 17:00',2.47,2.05,-4.59,2.98,.66,'#232733')
  point(ctx,'history','查询余额与明细',2.35,-1.53)
  for(const s of sides){
    const x=2.41+s*.79
    for(const z of [-.98,.81]){
      cyl(steel,x,.438,z,.036,.87);cyl(ink,x,.045,z,.157,.086);cyl(red,x,.864,z,.06,.105)
      wall(x,z,.22,.22,.92)
    }
    box(red,x,.86,-.08,.033,.084,1.79);wall(x,-.08,.058,1.75,.92)
  }
  for(const z of [.16,1.05,1.94])chair(-3.73,z,0x527581,Math.PI/2)
  panel(k,'校园服务','24 小时自助',-4.395,1.97,1.2,1.5,1.83,'#af3341',Math.PI/2)
  panel(k,'景湖畔','南医校园生活',4.394,1.99,1.45,1.51,1.91,'#267271',-Math.PI/2)
  for(const s of sides)plant(3.59*s,3.74)
}

function rack(k,ctx,x,z,category){
  const {box,cyl,orb}=k,stock=available(ctx.room,category)
  ctx.solid(ink,x,z,1.1,3.23,.18);k.wall(x,z,1.12,3.23,1.73)
  box(white,x,.92,z,.09,1.61,3.2)
  for(const s of sides){
    box(teal,x,1.01,z+s*1.582,1.13,1.7,.077)
    for(let j=0;j<5;j++){
      const y=.216+j*.356
      box(white,x+s*.292,y,z,.535,.05,3.14)
      box(0x318989,x+s*.565,y,z,.026,.063,3.15)
      for(let i=0;i<11;i++){
        const p=stock[(Math.floor(i/3)+j)%stock.length],u=x+s*.342,v=z+(i-5)*.277,c=p.color
        if(p.id==='bread')orb(0xde9148,u,y+.111,v,.14,.085,.108)
        else if(p.id==='ball'){
          orb(c,u,y+.155,v,.125,.125,.125)
          box(ink,u+s*.124,y+.16,v,.009,.17,.014)
        }else if(['drink','eat'].includes(p.action)){
          cyl(c,u,y+.146,v,.107,.24);cyl(white,u,y+.272,v,.111,.022);cyl(0xffdf99,u,y+.152,v,.109,.065)
        }else{
          box(c,u,y+.164,v,.269,.275,.222);box(white,u+s*.138,y+.188,v,.012,.104,.17)
          box(ink,u+s*.146,y+.191,v,.006,.027,.128)
        }
        if(i%3===1)box(0xffdc75,x+s*.581,y,v,.013,.057,.184)
      }
    }
    const yaw=s>0?Math.PI/2:-Math.PI/2
    panel(k,sections[category],stock.map(p=>p.name+' '+p.price+'元').join('  '),x+s*.056,1.995,z,3.18,.48,'#11665f',yaw)
    panel(k,sections[category],'',x,1.64,z+s*1.63,1.055,.306,'#11665f',s>0?0:Math.PI)
    point(ctx,'shelf',sections[category],x+s*(Math.abs(x)>5?1:1.31),z,category,1.72,-yaw)
  }
}

function komart(k,ctx){
  const {box,cyl,mesh}=k,{solid,guidePos}=ctx
  guidePos.splice(0,2,-4.35,3.92)
  for(const [x,z,c] of [[-2.83,1.47,'snacks'],[2.83,1.47,'fresh'],[-2.83,-3.2,'quick'],[2.83,-3.2,'study'],[-6.19,-.74,'daily'],[6.19,-.74,'sport']])rack(k,ctx,x,z,c)
  box(teal,0,3.21,-7.65,15.6,1.28,.3)
  panel(k,'可玛特超市','KOMART    /    如意坊',0,3.23,-7.48,5.51,1.09,'#126c68')
  const pane=new T.MeshStandardMaterial({color:0xb4e3ed,transparent:true,opacity:.19,depthWrite:false})
  for(let i=-3;i<=3;i++){
    const x=i*1.82
    solid(ink,x,-7.42,1.81,.71,2.47)
    box(0x91b6bb,x,1.29,-7.056,1.7,2.29,.065)
    for(let j=0;j<5;j++){
      const y=.21+j*.435
      box(white,x,y,-6.85,1.71,.038,.4)
      for(let a=-3;a<=3;a++){
        const u=x+a*.226,c=[0x9ccceb,0xc43c34,0xe9a52e,0x56c19a][(j+Math.abs(i))%4]
        cyl(c,u,y+.15,-6.86,.081,.265);cyl(white,u,y+.301,-6.86,.038,.048)
        cyl(0xfff1d0,u,y+.156,-6.86,.083,.077)
      }
    }
    mesh(new T.PlaneGeometry(1.76,2.38),pane,x,1.25,-6.608,false)
    for(const s of sides)box(ink,x+s*.874,1.23,-6.61,.06,2.46,.098)
    box(white,x+.712,1.22,-6.528,.045,.68,.078)
    k.wall(x,-6.83,1.82,.51,2.46)
  }
  solid(0xd3a071,-4.37,4.91,4.33,.79,.94)
  box(white,-4.37,.979,4.91,4.42,.082,.88)
  box(teal,-4.37,.62,5.318,4.31,.38,.03)
  panel(k,'收银台    01','CHECKOUT',-4.35,2.61,4.85,2.91,.677)
  for(const x of [-5.53,-3.17])cyl(ink,x,3.59,4.76,.018,1.91)
  box(ink,-5.3,1.266,4.9,.645,.481,.14)
  panel(k,'欢迎光临','',-5.3,1.26,4.977,.573,.34,'#2b5960')
  box(ink,-3.69,1.145,4.995,.35,.26,.26,[-.24,0,0]);box(red,-3.69,1.194,5.135,.254,.028,.026)
  box(ink,-3.09,1.065,4.94,.34,.097,.42);box(0x88c7ae,-3.09,1.12,4.94,.273,.025,.32)
  point(ctx,'checkout','收银台 · 扫码结账',-3.84,6.07,'',2)
  panel(k,'清凉一夏','冷饮 2 元起',-7.796,2.21,4.17,1.64,2.09,'#bf542d',Math.PI/2)
  panel(k,'运动专区','球拍 68 元',7.795,2.37,-.74,2.05,2.41,'#296793',-Math.PI/2)
}

function essentials(k,ctx){
  const {box,mesh}=k,large=ctx.room===market,x=large?5.28:5.73,z=large?4.77:5.78
  ctx.solid(0x438eaa,x,z,2.01,1.03,.78)
  for(let i=-3;i<=3;i++)for(const j of [-1,0,1])box([0xf3af65,0xebd2a1,0xee8193][j+1],x+i*.25,.839,z+j*.256,.222,.123,.207)
  mesh(new T.BoxGeometry(2,.037,.99),new T.MeshStandardMaterial({color:0x96e6ef,transparent:true,opacity:.34}),x,.92,z,false)
  for(const a of [-1,0,1])box(white,x+a*.988,.941,z,.038,.044,1.02)
  panel(k,'雪糕  4 元','',x,.448,z+.524,1.82,.44,'#217198')
  point(ctx,'shelf','雪糕冰柜',x,z+1.07,'ice',1.47)
  const bx=1.94,bz=5.98
  ctx.solid(ink,bx,bz,.85,.63,.15)
  for(let j=0;j<6;j++){
    const y=.23+j*.092
    box(teal,bx,y,bz,.72,.086,.51);box(0xf1ae45,bx,y+.046,bz,.74,.027,.54)
    for(let i=-4;i<=4;i++)box(ink,bx+i*.068,y,bz+.257,.026,.048,.008)
  }
  panel(k,'购物篮','',bx,.471,bz+.28,.681,.221)
  point(ctx,'basket','拿取购物篮',1.18,5.98,'',1.58)
  for(const u of [-5.32,0,5.32])point(ctx,'shelf','冷藏饮料',u,-5.89,'drinks',1.84)
  panel(k,'冷藏饮料','矿泉水 2 元    可乐 3 元    凉茶 5 元',0,2.304,-6.494,3.31,.412,'#1d5268')
}

export function commerceRoom(k,ctx){
  entry(ctx)
  if(ctx.room===bank){banking(k,ctx);return}
  if(ctx.room===market)komart(k,ctx)
  else{
    point(ctx,'checkout','收银台 · 扫码结账',.89,-.22,'',1.7)
    for(const [x,z,c] of [[-3.89,2.76,'snacks'],[3.89,2.76,'fresh'],[-3.89,-2.6,'quick'],[3.89,-2.6,'study']]){
      panel(k,sections[c],available(ctx.room,c).map(p=>p.name+' '+p.price).join('  '),x,1.51,z+1.8,1.02,.433)
      for(const s of sides)point(ctx,'shelf',sections[c],x+s*1.17,z,c,1.85,-s*Math.PI/2)
    }
    point(ctx,'shelf','日用百货',-6.22,2.76,'daily',1.28,-Math.PI/2)
    point(ctx,'shelf','冷藏饮料',6.21,-2.6,'drinks',1.28,Math.PI/2)
  }
  essentials(k,ctx)
  const shoppers=(ctx.room===market?[[4.32,1.02],[-4.26,-3.72]]:[[-2.86,1.8],[5.24,-3.91]]).map(([x,z],i)=>{
    const actor=ambientPerson(ctx.scene,'Ruyi shopper',i+9,i?0xe9ad67:0x8bb6c6)
    standTall(actor.root,i+9,actor.profile.appearance.female)
    actor.root.position.set(x,0,z)
    actor.root.rotation.y=Math.sign(x)*Math.PI/2
    ctx.updates.push((t,dt,state)=>{
      actor.root.visible=!state.quiet&&(state.crowdDensity??1)>(i?.65:.14)
      if(actor.root.visible){
        actor.pose(t,i?'watch':'check',state.pos?actor.root.position.distanceTo(state.pos):0)
      }
    })
    return actor
  })
  // Student geometry is shared with the outdoor pool, outside room ownership.
  ctx.commercePeople=shoppers
  return ()=>shoppers.forEach(a=>a.root.removeFromParent())
}
