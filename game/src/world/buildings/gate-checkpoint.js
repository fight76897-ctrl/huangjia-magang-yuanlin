import * as T from 'three'
import {OBB} from 'three/addons/math/OBB.js'
import {gateIsland,gateRails} from '../map/layout.js'

const frame=0x273436,edge=0x586262,silver=0xb6bfbc,red=0xc12e28,white=0xf4f2e9
const armName=side=>side<0?'NorthGate_Barrier_East':'NorthGate_Barrier_West'

// The normal rounded bumper probe misses car corners when grazing the low dividers.
const carBox=new OBB(),curbs=[gateIsland,...gateRails].map(({x,z,half,depth})=>
  new OBB(new T.Vector3(x,0,z),new T.Vector3(half,.5,depth)))
export function checkpointClear(x,z,yaw,vehicle){
  if(Math.abs(z-gateIsland.z)>10||Math.abs(x-gateIsland.x)>10)return true
  const c=Math.cos(yaw),s=Math.sin(yaw)
  carBox.center.set(x,0,z)
  carBox.halfSize.set(vehicle.width/2+.03,.5,vehicle.length/2+.03)
  carBox.rotation.set(c,0,-s,0,1,0,s,0,c)
  return !curbs.some(curb=>carBox.intersectsOBB(curb))
}

function booth({box,cyl,mesh,wall}){
  const {half,depth}=gateIsland
  box(0x6b6c67,0,.067,0,half*2,.134,depth*2)
  box(0x9b9e96,0,.142,0,half*2-.08,.028,depth*2-.08)
  // Keep the rounded car probe at bumper height outside the full equipment island.
  wall(0,0,half*2,depth*2,.83)
  for(const s of [-1,1]){
    for(let i=-3;i<=3;i++)box(i%2?red:white,s*half,.069,i*.622,.018,.124,.622)
    for(let i=-2;i<=2;i++)box(i%2?white:red,i*.44,.069,s*depth,.44,.124,.018)
  }
  // Window mullions, sliding shutter, projecting sill and folded stainless panels.
  const glass=new T.MeshStandardMaterial({color:0x336b62,roughness:.21,transparent:true,opacity:.54,depthWrite:false})
  mesh(new T.BoxGeometry(1.39,1.234,1.832),glass,0,1.77,0,false).name='NorthGate_CenterBooth'
  box(silver,0,.649,0,1.4,.98,1.84)
  wall(0,0,1.49,1.94,2.61)
  for(const s of [-1,1]){
    for(const t of [-1,1])box(frame,s*.706,1.34,t*.93,.075,2.385,.075)
    box(edge,0,.66,s*.928,.034,.9,.018)
    box(frame,s*.702,1.325,.025,.064,2.313,.057)
    box(frame,.22*s,1.783,s*.926,.044,1.255,.036)
    box(frame,0,2.214,s*.93,1.409,.036,.049)
    box(frame,s*.704,2.214,0,.046,.036,1.86)
    box(silver,.23*s,1.406,s*.963,.023,.25,.04)
    box(0x97a3a2,s*.74,1.104,.474,.28,.042,.842)
    for(let j=-2;j<=2;j++)box(0x7c8b8a,s*.708,.655+j*.049,-.532,.022,.019,.377)
  }
  for(const y of [.224,1.124,2.41])box(frame,0,y,0,1.455,.079,1.881)
  box(frame,0,2.487,0,1.881,.128,2.344)
  box(0x77817e,0,2.566,0,1.936,.038,2.393)
  box(0x25302e,0,2.6,0,1.954,.036,2.417)
  // A slim desk, monitor, thermos and chair are visible through the tinted panes.
  box(0xb29c79,0,1.163,.606,1.36,.043,.516)
  box(frame,-.22,1.27,.578,.056,.193,.083)
  box(0x202c30,-.22,1.436,.571,.527,.304,.067)
  box(0x69989b,-.22,1.436,.536,.478,.254,.01)
  cyl(0xeadab4,.418,1.316,.589,.05,.265);cyl(edge,.418,1.46,.589,.053,.035)
  box(0x3b4748,.057,1.236,-.522,.468,.451,.097)
  for(const s of [-1,1])box(frame,s*.29,2.649,-.12,.082,.063,.526)
  box(0xe4e6df,0,2.957,-.12,.866,.571,.422)
  box(0x39a6b1,.294,3.137,.102,.154,.092,.019)
  const axis=[Math.PI/2,0,0]
  cyl(edge,-.116,2.961,.099,.25,.032,axis);cyl(0x202f36,-.116,2.961,.12,.224,.019,axis)
  for(let i=-4;i<=4;i++){
    const l=2*Math.sqrt(.224**2-(i*.048)**2)
    box(0x7a898b,-.116,2.961+i*.048,.137,l,.009,.012)
    box(edge,-.116+i*.048,2.961,.143,.008,l,.008)
    box(0x788582,0,2.962+i*.047,-.338,.72,.023,.018)
  }
  cyl(0x5c7376,-.116,2.961,.153,.048,.023,axis)
}

function separators(k){
  const taper=new T.CylinderGeometry(.86*Math.SQRT1_2,Math.SQRT1_2,1,4).rotateY(Math.PI/4)
  for(const r of gateRails){
    const u=r.x-gateIsland.x,v=r.z-gateIsland.z,span=r.depth*2-.51
    for(let i=0;i<=6;i++){
      const z=v+span*(i/6-.5)
      for(let j=0;j<3;j++){
        const size=.86**j
        k.instance(taper,j===1?white:red,u,.09+j*.18,z,2*r.half*size,.18,.51*size)
      }
      k.box(0x9c211f,u,.542,z,.304,.037,.373)
    }
    for(const y of [.186,.369])k.box(0xd8d8d0,u,y,v,.043,.047,span)
    k.wall(u,v,r.half*2,r.depth*2,.56)
  }
}

// Each boom is one vertex-coloured mesh. Its origin remains the motor spindle in Blender.
function armGeometry(side,length){
  const geo=new T.BoxGeometry(length,.128,.094,32,1,1).translate(side*length/2,0,0).toNonIndexed()
  const p=geo.attributes.position,colors=[],tone=new T.Color()
  for(let i=0;i<p.count;i+=3){
    const u=side*(p.getX(i)+p.getX(i+1)+p.getX(i+2))/3
    tone.setHex(u<.24?frame:u>length-.14||Math.floor(u/length*32)%4===2?red:white)
    for(let j=0;j<3;j++)colors.push(tone.r,tone.g,tone.b)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  return geo
}

export function gateCheckpoint(k){
  const {x,z}=gateIsland,{box,cyl,mesh,wall}=k
  k.local(x,z,1,1,1,()=>{
    booth(k);separators(k)
    const enamel=new T.MeshStandardMaterial({vertexColors:true,roughness:.38})
    for(const r of gateRails){
      const s=r.side,u=.899*s,v=s*1.5
      box(0x35474f,u,.689,v,.346,1.073,.432)
      box(0x648896,u,.634,v+s*.223,.245,.865,.025)
      box(frame,u,1.233,v,.375,.071,.464)
      box(0x9ce7d2,u,1.139,v+s*.224,.238,.04,.032)
      wall(u,v,.366,.452,1.275)
      const spindle=v+s*.289
      cyl(0x182123,u,1.023,spindle,.14,.167,[Math.PI/2,0,0])
      cyl(silver,u,1.023,spindle+s*.09,.069,.05,[Math.PI/2,0,0])
      mesh(armGeometry(s,Math.abs(r.x-x)-1.01),enamel,u,1.023,spindle).name=armName(s)
      box(frame,-u,.942,v,.15,1.583,.147)
      box(0x14212b,-u,1.71,v,.211,.256,.362)
      cyl(0x708784,-u,1.701,v+s*.188,.063,.053,[Math.PI/2,0,0])
      cyl(0x182d36,-u,1.701,v+s*.22,.042,.015,[Math.PI/2,0,0])
      wall(-u,v,.211,.36,1.84)
    }
  },0,'NorthGate_Checkpoint')
}

export function gateController(scene){
  const arms=gateRails.map(({side})=>({side,mesh:scene.getObjectByName(armName(side)),hold:0,lift:0}))
  function sense(pos,speed=0){
    const dx=pos.x-gateIsland.x
    if(Math.abs(dx)<.65||Math.abs(dx)>5.55||pos.y>4)return
    const arm=arms[dx<0?0:1]
    if(Math.abs(pos.z-arm.mesh.position.z)<6.5+Math.min(28,Math.abs(speed)*.65))arm.hold=.85
  }
  return (dt,state,remotes)=>{
    if(!state.inside){
      sense(state.pos,state.speed)
      if(remotes?.count)for(const a of remotes.values()){
        if(!a.inside&&(a.root.visible||a.tank?.root.visible))sense(a.root.position,a.speed)
      }
    }
    for(const arm of arms){
      if(!arm.hold&&!arm.lift)continue
      arm.lift=T.MathUtils.clamp(arm.lift+(arm.hold?dt/.62:-dt/1.15),0,1)
      arm.hold=Math.max(0,arm.hold-dt)
      arm.mesh.rotation.z=arm.side*1.485*T.MathUtils.smoothstep(arm.lift,0,1)
    }
  }
}
