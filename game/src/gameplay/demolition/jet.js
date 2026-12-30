import * as T from 'three'
import {joint,part} from '../../actors/avatar/avatar-mesh.js'
import {boundary,contains,ground,segmentDistance} from '../../world/map/layout.js'
import {gearHeight,parkedPitch,touchdown} from './landing.js'

const {clamp,damp}=T.MathUtils
const radius=6.5,ceiling=115
const angle=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a))
const inside=(x,z)=>contains(boundary,x,z)&&boundary.every((p,i)=>segmentDistance(x,z,p,boundary[(i+1)%boundary.length])>=radius)

const armor=0x51503c,olive=0x66644c,edge=0x393a30,black=0x1c2020,metal=0x77776b,rubber=0x20211f
const glass=0x29373a,blue=0x536669,sky=0x899692,mark=0xb8a775,tip=0x393a34
const sides=[-1,1]

// Each facet keeps its own normals so the bevels stay legible in the chase camera.
function panel(add,color,points,reverse=false,paint){
  const geo=new T.BufferGeometry(),faces=[]
  geo.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3))
  for(let i=1;i<points.length-1;i++)faces.push(0,i,i+1)
  geo.setIndex(reverse?faces.reverse():faces);geo.computeVertexNormals()
  add(color,geo,undefined,null,undefined,paint)
}

// Hard-edged sections from nose to tail: z, lateral centre, half width, floor, roof, paint.
function fairing(add,base,stations){
  let prev
  for(const [z,x,w,b,t,c=base] of stations){
    const h=t-b
    const ring=[[-.69,1],[.69,1],[1,.78],[1,.18],[.72,0],[-.72,0],[-1,.18],[-1,.78]]
      .map(([u,v])=>[x+w*u,b+h*v,z])
    if(!prev)panel(add,c,ring)
    else for(let i=0;i<8;i++){
      const j=(i+1)%8
      panel(add,c,[prev[i],ring[i],ring[j],prev[j]])
    }
    prev=ring
  }
  panel(add,base,prev,true)
}

// Shared canopy stations keep the glass, armoured sills and pillars in contact.
const cabin=[[-3.21,.505,.295,.44,.51],[-2.89,.609,.287,.46,.841],[-2.21,.668,.316,.432,1.164],
  [-1.81,.671,.375,.438,1.195],[-1.21,.663,.482,.427,1.427],[-.62,.619,.542,.406,1.431],[-.37,.591,.563,.399,1.327]]
const sill=(s,[z,x,y])=>[s*x,y,z]
const roof=(s,[z,,,x,y])=>[s*x,y,z]
function cabinFrame({add,line,block}){
  for(const s of sides){
    for(let i=1;i<cabin.length;i++){
      const a=cabin[i-1],b=cabin[i]
      line(olive,sill(s,a),sill(s,b),.054)
      line(edge,roof(s,a),roof(s,b),.047)
      const foot=p=>[s*p[1],.04,p[0]]
      panel(add,armor,[foot(a),sill(s,a),sill(s,b),foot(b)],s<0)
    }
    for(const i of [0,1,3,5,6]){
      const r=i===3?.053:.039
      line(edge,sill(s,cabin[i]),roof(s,cabin[i]),r)
    }
    for(const z of [-2.1,-.97]){
      const x=s*.68,y=z< -2?.241:.364
      block(black,x,y,z,.05,.054,.244,.011)
      line(metal,[x*1.025,y,z-.08],[x*1.025,y,z+.08],.013)
    }
  }
  for(const i of [0,1,2,3,4,5,6])line(edge,roof(-1,cabin[i]),roof(1,cabin[i]),i===3?.062:.035)
  for(const i of [3,5,6])panel(add,armor,[roof(-1,cabin[i-1]),roof(-1,cabin[i]),roof(1,cabin[i]),roof(1,cabin[i-1])])
  line(black,[-.32,.55,-3.19],[.3,.683,-3.054],.016)
  line(black,[.23,.491,-3.23],[-.125,.59,-3.151],.014)
}

function glazing({add,egg}){
  const pane=(a,b,c,d,flip=false)=>{
    const at=(p,q,t)=>p.map((v,i)=>v+(q[i]-v)*t)
    const layers=[[0,glass],[.26,0x38474a],[.34,0x435456],[.36,blue],[.84,sky],[1,blue]]
    for(let i=1;i<layers.length;i++){
      const [u,low]=layers[i-1],[v,high]=layers[i]
      panel(add,glass,[at(a,d,u),at(a,d,v),at(b,c,v),at(b,c,u)],flip,[low,high,high,low])
    }
  }
  for(let i=1;i<cabin.length;i++){
    const a=cabin[i-1],b=cabin[i]
    for(const s of sides)pane(sill(s,a),sill(s,b),roof(s,b),roof(s,a),s<0)
    if(i===1||i===2||i===4)pane(roof(-1,a),roof(1,a),roof(1,b),roof(-1,b))
  }
  panel(add,glass,[sill(-1,cabin[0]),roof(-1,cabin[0]),roof(1,cabin[0]),sill(1,cabin[0])])
  for(const s of sides)egg(s<0?0xa44839:0x618977,s*3.036,.091,.313,.045,.044,.089)
}

function undercarriage({line,add,block}){
  const tire=(x,y,z,r)=>{
    add(rubber,new T.TorusGeometry(r*.745,r*.255,8,24),new T.Vector3(x,y,z),[0,Math.PI/2,0])
    const hub=(c,w,a)=>line(c,[x-w*r,y,z],[x+w*r,y,z],r*a,r*a,16)
    hub(black,.214,.565);hub(edge,.248,.447);hub(metal,.257,.307);hub(black,.269,.21);hub(armor,.29,.12)
    for(let i=0;i<24;i++){
      const a=i*Math.PI/12
      block(0x272925,x,y+r*.984*Math.cos(a),z+r*.984*Math.sin(a),.21*r,.036*r,.079*r,0,[a,0,0])
    }
  }
  for(const s of sides){
    const x=s*1.035
    line(edge,[s*.51,-.32,-1.28],[x,-1.306,-1.54],.066,.093)
    line(metal,[s*.79,-.84,-1.415],[x,-1.312,-1.54],.046,.051)
    line(black,[s*.41,-.44,-2.23],[x,-1.31,-1.54],.041,.053)
    line(black,[s*.69,-.706,-1.39],[s*.67,-.51,-.86],.035)
    line(armor,[s*.9,-1.31,-1.54],[s*1.2,-1.31,-1.54],.088)
    tire(s*1.14,-1.31,-1.54,.343)
    line(edge,[s*.103,.286,4.48],[s*.065,-.193,4.801],.032)
    line(black,[s*.065,-.193,4.801],[s*.072,-.441,4.867],.028)
  }
  line(black,[0,.231,4.001],[0,-.202,4.801],.037)
  tire(0,-.442,4.866,.198)
}

function powerplant({add,block,line},s){
  const x=s*1.039
  fairing(add,armor,[[-.54,x,.31,.26,.94],[-.37,x,.435,.191,1.104,olive],[.68,x,.464,.178,1.104],
    [.72,x,.465,.178,1.105,edge],[1.39,x,.442,.237,1.065],[1.71,x,.394,.279,.997,edge]])
  line(edge,[x,.638,-.475],[x,.638,-.619],.33,.359,18)
  line(black,[x,.638,-.614],[x,.638,-.638],.28,.283,18)
  line(armor,[x,.638,-.629],[x,.638,-.847],.154,.194,14)
  line(edge,[x,.638,-.845],[x,.638,-.878],.118,.148,14)
  for(let j=0;j<9;j++){
    const a=j*Math.PI*2/9
    block(0x3a3a33,x+.222*Math.cos(a),.638+.222*Math.sin(a),-.644,.109,.024,.04,0,[0,0,a+.33])
  }
  fairing(add,black,[[1.62,x,.36,.298,.963],[2.056,x*1.035,.362,.516,.977]])
  for(let i=0;i<3;i++)block(metal,x*1.035,.595+i*.145,2.056,.521,.031,.042,0,[-.29,0,0])
  for(let j=0;j<6;j++){
    block(edge,s*1.5,.597,.043+.093*j,.03,.22,.041,0,[-.19,0,0])
    block(black,x,1.11,.027+.109*j,.465,.017,.062)
  }
  for(const z of [-.25,.699,1.29]){
    const u=s*(z<0?1.478:z>1?1.49:1.507)
    block(edge,u,.626,z,.016,.538,.028)
    for(const y of [.405,.854])line(metal,[u,y,z],[u+s*.014,y,z],.019,.019,6)
  }
  line(black,[x,1.062,.93],[x,1.241,1.065],.023)
  line(black,[x,1.241,1.065],[x,1.241,1.541],.023)
  line(black,[x,1.241,1.541],[x,1.006,1.566],.023)
}

function hardpoints({add,block,line},s){
  const x=s*2.42,y=-.466
  block(armor,s*1.837,.117,-.15,2.372,.155,.96,.032,[0,-s*.096,-s*.056])
  block(edge,s*2.985,.048,-.039,.135,.185,1.056,.018)
  line(olive,[s*.848,.222,-.726],[s*2.949,.095,-.51],.044,.066)
  for(const a of [1.63,2.42]){
    const u=s*a
    fairing(add,edge,[[-.671,u,.087,-.146,.12],[-.418,u,.119,-.30,.102],[.193,u,.103,-.28,.115],[.368,u,.069,-.098,.101]])
  }
  line(armor,[x,y,-1.23],[x,y,.681],.304,.313,18)
  for(const [z,c] of [[-1.22,edge],[-.907,olive],[.349,edge],[.599,olive]])line(c,[x,y,z],[x,y,z+.058],.32,.32,18)
  line(black,[x,y,.67],[x,y,.712],.241,.249,18)
  line(metal,[x,y,-1.227],[x,y,-1.262],.312,.311,24)
  for(const [r,n] of [[0,1],[.118,6],[.23,12]])for(let j=0;j<n;j++){
    const a=j*Math.PI*2/n,px=x+Math.cos(a)*r,py=y+Math.sin(a)*r
    line(0x121610,[px,py,-1.261],[px,py,-1.273],.052,.052,8)
  }
  // The inner rails and outer drum have deliberately different silhouettes.
  block(black,s*1.63,-.464,-.066,.526,.065,1.217,.015)
  for(const offset of [-.128,.128])for(const h of [-.337,-.593]){
    const u=s*(1.63+offset)
    line(black,[u,h,.584],[u,h,-1.345],.087,.097,10)
    line(edge,[u,h,-1.344],[u,h,-1.46],.038,.087,10)
    for(const z of [-1.268,-.843])line(mark,[u,h,z],[u,h,z+.032],.092,.092,10)
    for(const a of [-.786,.786])block(edge,u,h,.309,.037,.265,.242,0,[0,0,a])
  }
}

function fuselage(draw){
  const {add,block,line,loft,egg}=draw
  fairing(add,armor,[[-3.923,0,.258,-.297,.109],[-3.47,0,.477,-.415,.336],[-3.2,0,.52,-.441,.464],
    [-2.896,0,.613,-.51,.28],[-2.21,0,.682,-.561,.299],[-1.81,0,.68,-.64,.36],[-.62,0,.635,-.689,.537],
    [-.372,0,.617,-.678,.602],[-.363,0,.617,-.675,1.332],[.32,0,.738,-.65,1.239],[1.416,0,.673,-.471,1.056],
    [2.22,0,.414,-.137,.758],[3.663,0,.259,.136,.694],[4.9,0,.155,.325,.731],[5.37,0,.129,.42,.713,edge]])
  cabinFrame(draw)
  loft(armor,[[.489,.156,.491,4.861],[.85,.134,.382,5.063],[1.739,.098,.306,5.368],
    [2.09,.092,.213,5.404,0,olive],[2.131,.089,.195,5.405,0,edge]],8,.36)
  block(armor,0,.342,4.292,2.994,.095,.632,.019)
  block(edge,0,.343,4.555,3.002,.09,.148,.016,[-.123,0,0])
  line(black,[0,.928,1.366],[0,.747,3.723],.041,.065)
  line(black,[0,.747,3.723],[0,.781,4.876],.032,.041)
  line(black,[0,.73,3.649],[0,1.823,3.879],.009,.017)
  for(let i=0;i<6;i++)block(edge,0,1.221-.023*i,.484+.122*i,.735,.062,.061,0,[.164,0,0])
  for(const s of sides){
    const u=s*.707
    fairing(add,armor,[[-3.489,s*.379,.097,-.367,-.078],[-3.105,s*.487,.148,-.42,.098,olive],
      [-2.409,s*.579,.188,-.525,.169],[-1.252,s*.639,.185,-.548,.233],[-.071,s*.64,.188,-.556,.248],[.891,s*.627,.129,-.396,.211,edge]])
    for(const z of [-2.424,-1.308,-.62]){
      const x=z< -2?s*.765:s*.825
      block(edge,x,-.17,z,.018,.385,.019)
      for(const h of [-.338,-.026])line(metal,[x,h,z],[x+.015*s,h,z],.012,.012,6)
    }
    for(let j=0;j<4;j++)block(black,s*.831,-.087,-.518+j*.091,.025,.224,.049,0,[-.12,0,0])
    block(edge,u,.707,-.078,.058,.429,.236,.019)
    for(let j=0;j<3;j++)block(olive,u*1.036,.588+.121*j,-.067,.052,.037,.219,0,[.16,0,0])
    block(edge,s*.135,1.55,5.302,.029,.705,.093,0,[.287,0,0])
    block(olive,s*.874,.391,4.248,.047,.026,.531)
    line(black,[s*.419,.081,-3.451],[s*.491,.087,-3.921],.017,.029)
    powerplant(draw,s);hardpoints(draw,s)
    line(metal,[s*.291,1.099,.391],[s*.11,1.681,.1],.019,.027)
    line(edge,[s*.286,1.131,-.25],[s*.142,1.567,.064],.045,.069)
    line(black,[s*.267,-.488,-2.453],[s*.145,-.79,-2.82],.032,.054)
  }
  for(const [y,h,r,c] of [[1.21,1.4,.359,edge],[1.39,1.457,.274,black],[1.451,1.756,.109,metal],
    [1.556,1.615,.321,edge],[1.738,1.902,.232,black],[1.897,1.998,.148,olive],[1.99,2.041,.185,edge]]){
    line(c,[0,y,.11],[0,h,.11],r,r,16)
  }
  // Stacked sight housings and recessed, differently sized objective lenses.
  egg(edge,0,.026,-3.764,.456,.342,.369)
  line(black,[-.414,-.131,-3.939],[.414,-.131,-3.939],.26,.26,16)
  for(const s of sides){
    const x=.19*s,r=s>0?.148:.184
    egg(armor,s*.392,-.131,-3.939,.101,.246,.246)
    line(metal,[x,-.138,-4.093],[x,-.138,-4.208],r,r,16)
    line(black,[x,-.138,-4.205],[x,-.138,-4.234],r*.913,r*.937,16)
    egg(s>0?0x283838:0x222820,x,-.138,-4.229,r*.73,r*.73,.053)
    egg(0x899589,x-.039,-.078,-4.268,.028,.017,.009)
  }
  block(armor,0,.245,-3.943,.476,.214,.322,.036)
  block(black,0,.252,-4.103,.319,.106,.024,.008)
  for(let i=-1;i<=1;i++)block(blue,i*.091,.251,-4.118,.075,.072,.017)
}

function airframe(group){
  const root=joint(group,'JumpJet'),body=joint(root,'JetBank')
  part(body,'rotorcraft:body',fuselage).name='Armoured fuselage and rocket pods'
  part(body,'rotorcraft:gear',undercarriage).name='Landing gear'
  const glow=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
  part(body,'rotorcraft:canopy',glazing,glow).name='Tandem canopy'
  const main=joint(body,'Main rotor',0,2.225,.11),tail=joint(body,'Tail rotor',.247,1.155,5.37)
  part(main,'rotorcraft:blades',({block,line})=>{
    line(black,[0,-.261,0],[0,.087,0],.155,.125,14)
    line(edge,[0,-.099,0],[0,.056,0],.343,.321,12)
    line(black,[0,.065,0],[0,.129,0],.196,.189,14)
    line(olive,[0,.127,0],[0,.155,0],.167,.179,12)
    for(let j=0;j<4;j++){
      const a=j*Math.PI/2,c=Math.cos(a),s=Math.sin(a)
      line(edge,[0,0,0],[c*.987,0,s*.987],.088,.107)
      const strip=(color,d,len,w,h=.047)=>block(color,d*c,0,d*s,len,h,w,0,[.06,-a,0,'YXZ'])
      strip(black,3.17,4.97,.282);strip(tip,5.67,.36,.284,.053)
      strip(edge,.874,.488,.307,.114);strip(olive,.669,.105,.312,.14)
      strip(metal,1.087,.073,.319,.119)
      line(metal,[c*.192,-.601,s*.192],[c*.534-s*.108,-.052,s*.534+c*.108],.019)
      line(black,[c*.243,.047,s*.243],[c*.828-s*.148,.091,s*.828+c*.148],.029)
      line(edge,[c*.873,.012,s*.873],[c*.828-s*.148,.091,s*.828+c*.148],.027)
    }
  })
  part(tail,'rotorcraft:tail',({block,line})=>{
    line(edge,[-.396,0,0],[.116,0,0],.136,.109,12)
    line(metal,[.114,0,0],[.145,0,0],.074,.079,10)
    for(let j=0;j<4;j++){
      const a=j*Math.PI/2+(j%2)*.275
      for(const [d,len,color] of [[.47,.9,black],[.944,.148,tip]])block(color,0,d*Math.cos(a),d*Math.sin(a),.053,len,.145,0,[a,0,0])
    }
  })
  const chin=joint(body,'Chin turret',0,-.795,-2.812)
  part(chin,'rotorcraft:cannon',({block,line})=>{
    line(edge,[-.232,0,0],[.232,0,0],.154,.154,12)
    block(black,0,.012,.042,.272,.23,.657,.034)
    line(black,[0,0,-.12],[0,0,-1.555],.054,.095,12)
    for(const [z,r] of [[-.24,.118],[-.51,.092],[-1.431,.069]])line(edge,[0,0,z],[0,0,z-.117],r,r,12)
    line(0x121612,[0,0,-1.55],[0,0,-1.559],.038,.037,12)
    for(const s of sides)line(edge,[s*.119,.078,.173],[s*.067,-.057,-.531],.022)
  })
  const muzzle=joint(chin,'Gun muzzle',0,0,-1.578)
  const pods=sides.map(s=>joint(body,'Rocket hardpoint',s*2.42,-.466,-1.31))
  return {root,body,main,tail,chin,muzzle,pods,glow}
}

// Query an overhead column of the round's octree. A small local cache covers
// the rotor disc, lookahead and camera even while circling a rooftop.
function clearance(map){
  const box=new T.Box3(),triangles=[],cache=new Map(),cell=2.5,pad=radius+cell/2
  let revision=-1
  return (x,z)=>{
    const count=map.fallen.size
    if(count!==revision||cache.size>512){cache.clear();revision=count}
    const i=Math.round(x/cell),j=Math.round(z/cell),key=i*2048+j
    if(cache.has(key))return cache.get(key)
    x=i*cell;z=j*cell
    let height=Math.max(10,ground(x,z)+7)
    box.min.set(x-pad,3,z-pad);box.max.set(x+pad,ceiling+5,z+pad)
    triangles.length=0;map.collision.getBoxTriangles(box,triangles)
    for(const tri of triangles){
      if(map.fallen.has(tri.structure))continue
      const top=Array.isArray(tri.structure)?tri.structure[2]:Math.max(tri.a.y,tri.b.y,tri.c.y)
      if(top+6>height&&box.intersectsTriangle(tri))height=top+6
    }
    cache.set(key,height);return height
  }
}

export function createJet({group,map,camera,small,garage}){
  const {root,body,main,tail,chin,muzzle,pods,glow}=airframe(group)
  const position=root.position,velocity=new T.Vector3(),eye=new T.Vector3(),origin=new T.Vector3()
  let nextPod=0
  const saved={eye:new T.Vector3(),rotation:new T.Quaternion()}
  let active=false,disposed=false,time=0,heading=0,follow=0,tilt=0,thrust=0,raise=0,viewStep=0,floor
  const site=touchdown(map,garage,radius)
  let settled=false,automatic=false,blocked=false,padHeight=null,lastProbe=-1,spin=1
  const parked=()=>!active&&root.visible
  const near=pos=>parked()&&Math.hypot(pos.x-position.x,pos.z-position.z)<5.6
  root.visible=false

  function launch(pos,yaw){
    if(disposed||active)return false
    const point=pos.clone()
    // A walker can be closer to the fence than the rotor tips allow.
    if(!inside(pos.x,pos.z)){
      let found=false
      for(let r=2;r<=24&&!found;r+=2)for(let i=0;i<16;i++){
        const x=pos.x+r*Math.sin(i*Math.PI/8),z=pos.z-r*Math.cos(i*Math.PI/8)
        if(inside(x,z)){point.set(x,pos.y,z);found=true;break}
      }
      if(!found)return false
    }
    const test=clearance(map)
    point.y=Math.max(pos.y+17,test(point.x,point.z)+4)
    if(point.y>ceiling)return false
    position.copy(point);floor=test
    settled=automatic=blocked=false;lastProbe=-1;padHeight=null;spin=1
    saved.eye.copy(camera.position);saved.rotation.copy(camera.quaternion);saved.fov=camera.fov
    time=tilt=thrust=raise=0;heading=follow=yaw;velocity.setScalar(0);viewStep=null
    root.rotation.y=-yaw;body.rotation.set(0,0,0);body.position.y=0;nextPod=0
    main.rotation.y=tail.rotation.x=chin.rotation.x=0
    active=root.visible=true
    view()
    return true
  }

  function land(){
    if(!active||settled)return false
    automatic=!automatic;blocked=false
    if(!automatic)velocity.y=0
    return automatic
  }
  function dismount(pos){
    if(!active||!settled)return false
    const spot=site.exit(position,heading)
    if(!spot)return false
    pos.copy(spot);active=false;spin=0;restoreCamera()
    return true
  }
  function board(pos){
    if(!near(pos))return false
    saved.eye.copy(camera.position);saved.rotation.copy(camera.quaternion);saved.fov=camera.fov
    active=true;follow=heading;viewStep=null;tilt=raise=0;view()
    return true
  }
  function blocks(x,z){
    if(!parked())return false
    const c=Math.cos(heading),s=Math.sin(heading),dx=x-position.x,dz=z-position.z
    const u=Math.abs(dx*c+dz*s),v=dz*c-dx*s
    return u<1.19&&v>-4.6&&v<5.7||u<3.22&&v>-2.46&&v<1.62
  }

  function update(dt,stick,yaw,elevation=0,boost=false,vertical=0){
    if(!active||dt<=0)return
    dt=Math.min(.1,dt);time+=dt;viewStep=dt
    const moving=Math.hypot(stick.x,stick.z)>.05
    if(vertical>0||moving)automatic=false
    if(vertical>0)settled=false
    if(automatic)vertical=-1
    if(settled){
      follow+=angle(follow,yaw)*(1-Math.exp(-9*dt))
      spin=Math.max(0,spin-dt);main.rotation.y+=14*dt*spin;tail.rotation.x-=25*dt*spin
      return
    }
    spin=1
    const turn=angle(heading,yaw),change=clamp(turn*(1-Math.exp(-10*dt)),-4.4*dt,4.4*dt)
    heading+=change;follow+=angle(follow,heading)*(1-Math.exp(-9*dt))
    tilt=damp(tilt,clamp(elevation,-1.05,.85),16,dt)
    const c=Math.cos(heading),s=Math.sin(heading),speed=boost?43:25
    const scale=padHeight!=null?0:speed/Math.max(1,Math.hypot(stick.x,stick.z))
    velocity.x=damp(velocity.x,(c*stick.x-s*stick.z)*scale,8,dt)
    velocity.z=damp(velocity.z,(s*stick.x+c*stick.z)*scale,8,dt)
    const v=Math.hypot(velocity.x,velocity.z),p=position
    const here=floor(p.x,p.z)
    if(moving||vertical>=0)blocked=false
    if(vertical<0&&!moving&&v<.35&&padHeight==null&&here<=10.01&&time-lastProbe>.25){
      lastProbe=time;padHeight=site.inspect(p.x,p.z);blocked=padHeight==null
      if(!blocked)velocity.x=velocity.z=0
    }
    if(vertical<0&&here>10.01&&!moving)blocked=true
    if(automatic&&blocked){automatic=false;velocity.y=0;vertical=0}
    // Lock lateral travel below the cruise floor; lifting away must never snap
    // the helicopter back to ten metres in one frame.
    if(padHeight!=null&&moving)vertical=1
    velocity.y=damp(velocity.y,clamp(vertical,-1,1)*(boost?21:14),9,dt)
    if(padHeight!=null)velocity.y=Math.max(velocity.y,-Math.min(14,1.1+1.9*(p.y-padHeight)))
    const dx=velocity.x*dt,dz=velocity.z*dt
    let x=p.x+dx,z=p.z+dz
    if(!inside(x,z)){
      if(inside(x,p.z)){z=p.z;velocity.z=0}
      else if(inside(p.x,z)){x=p.x;velocity.x=0}
      else{x=p.x;z=p.z;velocity.x=velocity.z=0}
    }
    const next=floor(x,z)
    let avoid=next
    // Ease up before crossing a roof. A sudden turn may still require a brief hover.
    if(v>1)for(let d=5;d<=v*.9+5;d+=5){
      const ahead=floor(x+velocity.x*d/v,z+velocity.z*d/v)
      avoid=Math.max(avoid,ahead-.38*d)
    }
    const wanted=clamp(p.y+velocity.y*dt,padHeight??here,ceiling)
    if(padHeight!=null){
      p.y=wanted
      if(p.y<=padHeight){settled=true;automatic=false;velocity.setScalar(0);tilt=thrust=0}
      if(p.y>=here&&vertical>=0)padHeight=null
    }else{
      p.y=Math.min(ceiling,Math.max(wanted,Math.min(avoid,p.y+24*dt)))
      if(p.y>=next){p.x=x;p.z=z}
      if(p.y<=here&&velocity.y<0)velocity.y=0
    }
    if(p.y>=ceiling&&velocity.y>0)velocity.y=0
    thrust=damp(thrust,Math.min(1,(v+Math.abs(velocity.y)*.55)/43),6,dt)
    root.rotation.y=-heading
    body.rotation.z=damp(body.rotation.z,clamp(-change/dt*.19-stick.x*.3,-.69,.69),6,dt)
    body.rotation.x=damp(body.rotation.x,tilt*.11+velocity.y*.006+stick.z*.16,6,dt)
    body.position.y=.105*Math.sin(time*2.8)*(1-thrust)
    if(padHeight!=null){
      const airborne=T.MathUtils.smoothstep(p.y-padHeight,0,3.5)
      body.rotation.x=T.MathUtils.lerp(parkedPitch,body.rotation.x,airborne)
      body.rotation.z*=airborne;body.position.y*=airborne
    }
    main.rotation.y+=dt*(14+thrust*5);tail.rotation.x-=dt*(25+thrust*8)
  }

  function view(){
    if(!active)return
    const portrait=camera.aspect<.85,fov=portrait?64:55
    if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
    const angle=clamp(.38-tilt*.85,-.23,1.19)
    // Pull back progressively as the rotor disc turns broadside to the sight.
    const dive=T.MathUtils.smoothstep(angle,0,1.105)
    const range=Math.max(small?21:19.5,18.4+10.7*dive,
      7.35/(camera.aspect*Math.tan(fov*Math.PI/360)))+thrust*(2.3-2.2*dive)
    const s=Math.sin(follow),c=Math.cos(follow),p=position
    const pitch=Math.max(.05,angle+.25),back=range*Math.cos(pitch)
    // The padded columns see a roof early enough to ease up before it blocks the view.
    let needed=0
    for(let d=back+3;d>radius;d-=4){
      const h=floor(p.x-s*d,p.z+c*d)-p.y
      if(h>0)needed=Math.max(needed,Math.atan2(h,d)-pitch)
    }
    raise=viewStep==null?needed:damp(raise,needed,needed>raise?13:3.5,viewStep)
    viewStep=0
    const a=Math.min(1.44,pitch+raise),distance=range*Math.cos(a)
    eye.set(p.x-s*distance,p.y+range*Math.sin(a),p.z+c*distance)
    const low=1-T.MathUtils.smoothstep(p.y-ground(p.x,p.z),gearHeight,10)
    camera.position.copy(eye);camera.rotation.set(-angle-low*(a-angle-.1),-follow,0,'YXZ');camera.updateMatrixWorld()
    chin.rotation.x=-angle-body.rotation.x;chin.rotation.y=heading-follow
  }

  function aim(ray){
    if(!active)return
    camera.getWorldDirection(ray.direction)
    const depth=origin.subVectors(position,camera.position).dot(ray.direction)
    ray.origin.copy(camera.position).addScaledVector(ray.direction,depth)
  }
  function restoreCamera(){
    camera.position.copy(saved.eye);camera.quaternion.copy(saved.rotation);camera.fov=saved.fov
    camera.updateProjectionMatrix();camera.updateMatrixWorld()
  }
  function reset(){
    if(active)restoreCamera()
    active=root.visible=settled=automatic=blocked=false;floor=padHeight=null
  }
  function dispose(){
    if(disposed)return
    reset();disposed=true;root.removeFromParent();glow.dispose()
  }
  return {launch,land,dismount,board,near,blocks,update,view,aim,muzzle,reset,dispose,get rocketMuzzle(){return pods[nextPod]},
    get landed(){return settled},get landing(){return automatic},get blocked(){return blocked},get heading(){return heading},
    get parked(){return parked()},get altitude(){return Math.max(0,position.y-ground(position.x,position.z)-gearHeight)},
    cyclePod(){nextPod=1-nextPod},get active(){return active},get position(){return position}}
}
