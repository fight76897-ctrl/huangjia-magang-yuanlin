import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {lakeSteps,waterLevel,berthedBoats,ground,water,contains,nearPath,bridges,segmentDistance} from '../../world/map/layout.js'

const stair=lakeSteps[1],{length,tread,rise,sign}=stair
const {sin,cos,PI}=Math,{smoothstep:fade,lerp}=T.MathUtils
const period=60,wrap=t=>T.MathUtils.euclideanModulo(t,period)
const berths=berthedBoats.filter(({point:[x]})=>sign*(x-stair.x)>0).sort((a,b)=>a.point[1]-b.point[1])
const low=berths[0].point[1]+berths[0].length/2,high=berths[1].point[1]-berths[1].length/2
const channel=(low+high)/2-stair.z,lane=(high-low)*.22
const plumageScale=1.14

// Cross sections along local +Z. The two radii follow the profile normal
// and the transverse axis, so the same sweep can turn up into the neck.
function sweep(sections,n=14){
  const xyz=[],colors=[],indices=[]
  for(let i=0;i<sections.length;i++){
    const [z,y,w,h,tint,x=0]=sections[i],color=new T.Color(tint)
    const a=sections[Math.max(i-1,0)],b=sections[Math.min(i+1,sections.length-1)]
    const angle=Math.atan2(b[1]-a[1],b[0]-a[0])
    for(let j=0;j<n;j++){
      const t=2*PI*j/n,v=h*sin(t),k=i*n+j,next=i*n+(j+1)%n
      xyz.push(x+w*cos(t),y+v*cos(angle),z-v*sin(angle))
      colors.push(color.r,color.g,color.b)
      if(i)indices.push(k-n,next-n,k,next-n,next,k)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(indices);g.computeVertexNormals()
  return g
}

function plumage(){
  const ink=0x12151e,coal=0x242832,slate=0x505765
  const body=[sweep([[-.67,.16,0,0,ink],[-.49,.083,.143,.085,coal],[-.33,.027,.21,.15,coal],
    [-.16,0,.247,.205,ink],[.06,0,.258,.221,coal],[.23,.012,.229,.214,coal],
    [.35,.05,.175,.17,0x292932],[.43,.081,.112,.11,coal],[.469,.095,0,0,ink]],24)]
  const layers=[]
  for(const side of [-1,1]){
    for(let j=0;j<5;j++){
      const x=side*(.018+j*.03)
      body.push(sweep([[-.708+.025*j,.18-.01*j,0,0,slate,x],[-.57,.139,.036,.021,coal,x],
        [-.39,.114,.05,.04,ink,x*.84],[-.25,.09,0,0,ink,x*.6]],8))
    }
  }
  layers.push(sweep([[-.56,.146,0,0,coal,.13],[-.37,.146,.105,.069,ink,.147],
    [-.15,.101,.122,.11,coal,.143],[.04,.085,.107,.105,coal,.163],
    [.223,.093,.064,.066,coal,.16],[.29,.08,0,0,ink,.128]]))
  // Folded primaries, curled tertials and overlapping rows of coverts.
  for(let row=0;row<3;row++)for(let j=0;j<8;j++){
    const f=j/7,x=.05+.204*f,base=.199-.124*f*f+row*.014
    const z=.182*row+.09*f+.033*sin(j*2+row),tip=base+.122-.078*f-.048*row+.021*sin(4*j+row)
    const edge=[slate,0x626571,0x414756][(j+row)%3]
    layers.push(sweep([[-.57+z,tip,0,0,edge,x*.84],[-.54+z,lerp(tip,base,.38),.023,.011,slate,x*.89],
      [-.45+z,base+.023,.043,.021,coal,x],[-.33+z,base+.018,.048,.031,0x2e3039,x+.01],
      [-.215+z,base,.05,.039,coal,x*.96],[-.088+z,base-.06,0,0,ink,x*.75]],10))
  }
  layers.push(sweep([[-.549,.101,0,0,0xe0dbcd,.175],[-.41,.083,.036,.016,0xeee9db,.208],
    [-.26,.073,.041,.019,0xafaead,.215],[-.11,.08,0,0,ink,.218]],8))
  const spine=new T.CatmullRomCurve3([[0,0,.005],[0,.13,.076],[0,.255,.052],
    [0,.46,-.046],[0,.627,-.045],[0,.749,.031],[0,.77,.121]].map(p=>new T.Vector3(...p)))
  const neck=sweep(spine.getPoints(36).map(({z,y},i)=>{
    const r=.058+.076*(1-fade(i,0,16))+.005*fade(i,27,36)
    return [z,y,r,r*1.08,i<10?coal:0x1c1c23]
  }),16)
  const face=[sweep([[-.123,-.012,0,0,coal],[-.094,.006,.062,.072,coal],[-.046,.017,.079,.085,coal],
    [.018,.016,.082,.083,ink],[.076,.009,.069,.064,ink],[.12,-.016,.04,.039,ink],[.132,-.028,0,0,ink]],20),
    sweep([[.068,-.012,.049,.052,0xa01c22],[.096,-.022,.054,.051,0xe7382c],[.135,-.041,.045,.035,0xfa4339],
      [.19,-.059,.043,.024,0xe72d2c],[.192,-.06,.043,.024,0xfff2d9],[.222,-.067,.04,.021,0xfff6e6],
      [.224,-.067,.04,.021,0xdf3831],[.243,-.073,.032,.019,0xe94432],[.254,-.084,0,0,0x9a211c]],16)]
  for(const s of [-1,1]){
    const dot=(x,y,z,w,h,d,c)=>face.push(sweep([[-d+z,y,0,0,c,s*x],[z-.65*d,y,w*.8,h*.8,c,s*x],
      [z,y,w,h,c,s*x],[z+.65*d,y,w*.8,h*.8,c,s*x],[z+d,y,0,0,c,s*x]],10))
    dot(.076,.027,.035,.011,.016,.017,0xb85033)
    dot(.082,.027,.036,.008,.012,.012,0x050407)
    dot(.089,.032,.039,.002,.0036,.0036,0xfff5da)
    dot(.043,-.039,.146,.003,.005,.016,0x68151b)
    face.push(sweep([[.099,-.047,0,0,ink,s*.047],[.157,-.067,.002,.0025,ink,s*.04],
      [.206,-.076,.002,.002,ink,s*.037],[.246,-.084,0,0,ink,s*.024]],6))
  }
  const foot=sweep([[-.034,.022,0,0,ink],[-.009,.022,.023,.018,coal],[.088,.015,.068,.01,0x454046],
    [.124,.013,.063,.008,0x343037],[.133,.012,0,0,ink]],10)
  return {body:mergeGeometries(body),neck,head:mergeGeometries(face),wing:mergeGeometries(layers),foot}
}

// d runs from the plaza towards the lake. Both routes pass between the
// central two bollards, straighten through the bows, then fan out.
const slowStart=-2,slowEnd=8,slowdown=.8,delay=(slowEnd-slowStart)*slowdown
const speed=tread/2,turnAt=16+delay,backAt=turnAt+5.5,shore=-.75*tread
const radius=(backAt-turnAt)*speed/PI,outer=length+3*tread
const outAt=backAt+(outer-shore)/speed,inAt=period+turnAt-delay-(outer-shore)/speed
const swimTime=inAt-outAt,midSwim=(outAt+inAt)/2
// Ease down to one fifth speed in the gap between the boats. Carry the
// approach through the loop boundary and resume full speed before the steps.
function approach(t){
  const ramp=x=>x<=0?0:x<1?x*x/2:x-.5
  return t+delay-slowdown*(ramp(t-slowStart)-ramp(t-slowEnd))
}
function route(time,side){
  const t=wrap(time)
  let d,u
  if(t>outAt&&t<inAt){
    const a=PI*(t-outAt)/swimTime,s=sin(a)
    d=outer+speed*swimTime/PI*s+(.74+side*.48)*s*s
    u=side*lane+(1.45*sin(2*a)+side*.63)*s*s
  }else if(t>turnAt&&t<backAt){
    const a=(t-turnAt)*PI/(backAt-turnAt)
    d=shore-radius*sin(a)
    u=side*(1+radius*(1-cos(a)))
  }else{
    const back=t>=backAt&&t<=outAt
    d=shore+speed*(back?t-backAt:turnAt-approach(t>outAt?t-period:t))
    u=side*lerp(back?1+2*radius:1,lane,fade(d,.1,length-.18))
  }
  return {d,u:u+channel,phase:t}
}

const spline=points=>{
  const curve=new T.CatmullRomCurve3(points.map(([x,z])=>new T.Vector3(x,0,z)))
  curve.arcLengthDivisions=points.length*24
  return curve
}
const waterline=water[1].ring.filter(([x,z])=>Math.abs(x)<270&&z>=-621&&z<=-345)
const mouth=stair.at(outer,channel),straight=stair.at(outer+12,channel)
// These are bays of the connected east basin. The two halves of Jinghu are
// separated by the library and its forecourt, so never cut across the axis.
const bays=[[-93,-460],[-119,-463],[-164,-429],[-196,-408],[-210,-388],[-191,-378],
  [-150,-404],[-113,-411],[-95,-441],[-123,-479],[-161,-504],[-158,-531],
  [-127,-548],[-109,-564],[-95,-540],[-110,-507],[-123,-480],[-95,-458]]
function clearWater(x,z){
  return contains(waterline,x,z)&&contains(water[1].ring,x,z)&&
    !waterline.some((p,i)=>segmentDistance(x,z,p,waterline.at(i-1))<3.8)&&
    !bridges.some(b=>nearPath(b,x,z,3.8))
}
function lakeTrip(random){
  const reverse=random()<.5,phase=random()*PI*2
  let curve
  for(let attempt=0;attempt<5;attempt++){
    const jitter=attempt===4?0:4
    const points=bays.map(([x,z])=>[x+jitter*(2*random()-1),z+jitter*(2*random()-1)])
    if(reverse)points.reverse()
    curve=spline([mouth,straight,...points,straight,mouth])
    if(curve.getSpacedPoints(Math.ceil(curve.getLength())).every(p=>clearWater(p.x,p.z)))break
  }
  const average=.88+.12*random(),metres=curve.getLength(),duration=metres/average
  const p=new T.Vector3(),dir=new T.Vector3()
  function at(time,side){
    const t=T.MathUtils.clamp(time/duration,0,1)
    // Match the slow approach through the moorings at both ends. Exchange
    // sides in open water by swimming in tandem through the middle of the turn.
    const k=t-(1-speed/average)*sin(2*PI*t)/(2*PI)
    curve.getPointAt(k,p);curve.getTangentAt(k,dir)
    const fan=fade(Math.min(k,1-k)*metres,3,29)
    const width=lane+fan*(1.26+.54*sin(phase+time*.09)+.36*sin(time*.047))
    const angle=PI*fade(k,.54,.77),across=side*width*cos(angle),along=side*width*sin(angle)
    const x=p.x+dir.z*across+dir.x*along,z=p.z-dir.x*across+dir.z*along
    return {d:(x-stair.x)*sign,u:z-stair.z}
  }
  return {duration,at}
}

// The two lanes use different gaps between the bollards, rejoining on the
// grass beyond the granite apron. Stay clear of the planted beds and lamps.
function lawnPath(side,far){
  const start=stair.at(shore,channel+side),end=stair.at(shore,channel+side*(1+2*radius))
  const lane=side>0?[
    [-42.55,start[1]],[-42.2,-452],[-41.45,-445],[-41.4,-439],[-41.4,-431],[-41.6,-425],
    [-43.7,-421.6],[-47-far,-420],[-48.5-far,-418],[-46.6-far,-416.6],[-43.6,-418.3],
    [-41.45,-424],[-41.4,-432],[-41.4,-440],[-41.65,-445],[-42,-453.6],[-42.8,end[1]]
  ]:[
    [-42,-460],[-39.4,-460],[-37,-457],[-37,-447],[-37,-435],[-37.3,-426],
    [-39.6,-421.4],[-42.1-far,-419.4],[-42.25-far,-417.5],[-41.2,-416.7],[-37.4,-420],
    [-36.6,-429],[-36.8,-445],[-37,-457],[-38.6,-461.6],[-40.85,-462],[-42.7,end[1]]
  ]
  return spline([start,...lane,end])
}
function shoreTrip(random,arrival=inAt-period){
  const paths=[lawnPath(1,random()*3),lawnPath(-1,random()*1.3)]
  const moving=104+random()*16,pause=7+random()*11,stop=moving*(.473+random()*.018)
  const duration=turnAt-arrival+moving+pause+outAt-backAt
  const p=new T.Vector3(),dir=new T.Vector3()
  const ramp=t=>t<=0?0:t<1?t*t/2:t-.5
  function at(time,side){
    const t=time+arrival-turnAt
    if(t<=0)return route(time+arrival,side)
    if(t>=moving+pause)return route(backAt+t-moving-pause,side)
    const wait=t-stop-side*.82,q=(t-ramp(wait)+ramp(wait-pause))/moving
    const curve=paths[side>0?0:1],pace=1-fade(wait,0,1)+fade(wait,pause,pause+1)
    curve.getPointAt(q,p);curve.getTangentAt(q,dir)
    const travel=-shore+.185+q*(Math.round(curve.getLength()/(2*stride))*2-1)*stride
    return {d:(p.x-stair.x)*sign,u:p.z-stair.z,yaw:Math.atan2(dir.x,dir.z),travel,pace,phase:lerp(turnAt,backAt,q),land:true}
  }
  return {duration,at}
}

// Lift the breast ahead of an ascending riser and keep the tail clear on
// descent. The last slab is shallow enough to wade on before floating.
function support(d){
  let y=0
  for(const l of stair.levels)y-=rise*fade(d-l.depth+tread,.025,.46)
  return y
}
const floor=d=>stair.heightAt(stair.x+sign*d)
const stride=tread/4
function plant(leg,d,travel,back,walk,level,yaw){
  const dir=back?1:-1
  const phase=T.MathUtils.euclideanModulo(travel+stride/2+(leg.side>0?stride:0),stride*2)
  const start=stride/2-phase,swing=fade(phase,stride,2*stride)
  const from=floor(d+dir*start),to=floor(d+dir*(start+2*stride))
  const lift=fade(phase,stride,stride*1.15),land=fade(phase,stride*1.85,stride*2)
  const h=from+Math.max(0,to-from)*lift+Math.min(0,to-from)*land+.083*sin(PI*swing)
  // Hold the planted foot at a fixed depth on diagonal approaches too.
  const x=.109*leg.side,along=start+2*stride*swing
  const z=d<shore+.01?along:(dir*along-sign*x*cos(yaw))/(sign*sin(yaw))
  const tuck=fade(d,length+.36,length+.53)
  leg.foot.position.set(x,lerp(h-level+.002,-.19,tuck),lerp(z,-.25,1-walk))
  leg.foot.rotation.x=tuck*.72
}

function segment(mesh,x,y,z,endY,endZ){
  const dy=endY-y,dz=endZ-z
  mesh.position.set(x,y+dy*.5,z+dz*.5)
  mesh.rotation.x=Math.atan2(dz,dy)
  mesh.scale.y=Math.hypot(dy,dz)+.014
}

function makeWake(root,sample){
  const geometry=new T.RingGeometry(.946,1,48,1,.035,PI-.07).rotateX(-PI/2)
  const ripples=Array.from({length:4},()=>{
    const arc=new T.Mesh(geometry,new T.MeshBasicMaterial({color:0xc7eee4,transparent:true,depthWrite:false}))
    arc.name='Wake';arc.renderOrder=2;root.add(arc);return arc
  })
  return (t,side,night)=>{
    for(const [i,arc] of ripples.entries()){
      const age=T.MathUtils.euclideanModulo(t+i*.5,2),a=age/2
      const {d,u,land}=sample(t-age,side)
      if(land||d<=length+.12){arc.visible=false;continue}
      const p=sample(t-age+.05,side)
      const yaw=Math.atan2(sign*(p.d-d),p.u-u)
      arc.material.opacity=.64*fade(age,0,.22)*(1-a)**1.4*fade(d,length+.12,length+.83)*(1-night*.55)
      arc.visible=arc.material.opacity>.003
      if(!arc.visible)continue
      arc.position.set(stair.x+sign*d-root.position.x,waterLevel+.009-root.position.y,stair.z+u-root.position.z)
      arc.position.applyAxisAngle(T.Object3D.DEFAULT_UP,-root.rotation.y)
      arc.rotation.y=yaw-root.rotation.y
      arc.scale.set(.34+.58*a,1,.52+.52*a)
    }
  }
}

function swan(scene,shape,side,sample){
  const root=new T.Group(),material=new T.MeshStandardMaterial({vertexColors:true,roughness:.68})
  root.name=side>0?'Jinghu_BlackSwan_A':'Jinghu_BlackSwan_B'
  scene.add(root)
  function part(parent,geometry,name,mat=material){
    const m=new T.Mesh(geometry,mat)
    m.castShadow=m.receiveShadow=true;m.name=name;parent.add(m);return m
  }
  const body=part(root,shape.body,'Body'),neck=part(body,shape.neck,'Neck'),head=part(neck,shape.head,'Head')
  // Keep the root, foot plants and wake in campus metres.
  body.scale.setScalar(plumageScale)
  neck.position.set(0,.104,.281);head.position.set(0,.766,.12)
  const bone=new T.CylinderGeometry(.019,.024,1,8),grey=new T.MeshStandardMaterial({color:0x393439})
  const legs=[-1,1].map(side=>{
    const wing=part(body,shape.wing,'Wing');wing.scale.x=side
    return {side,wing,foot:part(root,shape.foot,'Foot'),shin:part(root,bone,'Shin',grey),thigh:part(root,bone,'Thigh',grey)}
  })
  const wake=makeWake(root,sample)
  let lastTime=-Infinity,avoid=0,attention=0
  function move(time,state){
    const now=time-(side>0?0:1.54),t=wrap(now),pose=sample(now,side),{d,u,phase,pace=1}=pose
    const back=phase>=backAt&&phase<outAt,turn=phase>turnAt&&phase<backAt
    const travel=pose.travel??(turn?lerp(-shore+.185,shore-.085+18*stride,(phase-turnAt)/(backAt-turnAt)):back?d-.085:-d+.185)
    // The lawn extends past the x coordinate of the steps. Only the access lane
    // uses depth across those steps to place the body and feet.
    const depth=pose.land?shore-.1:d,walk=1-fade(depth,length+.015,length+.53),clock=t*2*PI/period
    const wave=sin(clock*17+side),step=travel*PI/stride
    const x=stair.x+sign*d,z=stair.z+u,level=depth<0?ground(x,z):lerp(waterLevel,support(depth),walk)
    root.position.set(x,level,z)
    // Yield laterally on the treads without moving the player or entering
    // the collision octree. Return to the narrow channel before the posts.
    const dt=time-lastTime,p=state?.pos
    lastTime=time
    const range=p?Math.hypot(p.x-root.position.x,p.z-root.position.z):Infinity
    const interest=1-fade(range,2,5.6)
    attention=!p||dt<0||dt>.25?interest:T.MathUtils.damp(attention,interest,4,dt)
    if(!p||dt<0||dt>.25)avoid=0
    if(p&&depth<length&&dt>=0&&dt<=.25){
      const dx=Math.abs(root.position.x-p.x),dz=(p.z-root.position.z)*side
      const near=(1-fade(dx,.72,1.85))*(1-fade(Math.abs(dz),.72,1.32))
      const target=dz>.38&&Math.abs(u-channel)>1.15&&avoid<.1?-.68:1.08
      avoid=T.MathUtils.damp(avoid,target*near,5,dt)
      root.position.z+=side*avoid*(1-fade(depth,length-.74,length))*fade(d,-2.1,shore)*(1-fade(Math.abs(u),6,10))
    }
    if(pose.yaw!=null)root.rotation.y=pose.yaw
    else{
      const prev=sample(now-.04,side),next=sample(now+.04,side)
      root.rotation.y=Math.atan2(sign*(next.d-prev.d),next.u-prev.u)
    }
    const sway=.029*walk*pace*sin(step)
    body.position.set(sway,lerp(.122+.015*wave,.435+.015*pace*cos(2*step),walk),0)
    body.rotation.set(.018*wave+(2*fade(phase??0,turnAt,backAt)-1)*.065*walk,0,sway*1.65+.021*sin(13*clock)*(1-walk))
    const glance=sin(clock*7+side),stretch=fade(cos(4*clock+side),.77,1)
    const dip=fade(cos((t-midSwim)*6*PI/period+side*.34),.83,1)*fade(depth,outer,outer+1.3)+(1-pace)*(.56+.31*sin(now*1.8+side))
    neck.rotation.set(.065+.054*glance+.062*walk*pace*cos(2*step)+dip*1.12,.23*glance,-.07*sin(clock*4))
    head.rotation.set(.08*sin(19*clock)+dip*.21-body.rotation.x,.38*sin(clock*9+side)+.19*glance,-neck.rotation.z)
    if(attention>.001&&p){
      const bearing=Math.atan2(p.x-root.position.x,p.z-root.position.z)-root.rotation.y
      const turn=T.MathUtils.clamp(Math.atan2(sin(bearing),cos(bearing)),-1.15,1.15)*attention
      neck.rotation.y+=turn*.41;head.rotation.y+=turn*.52
      head.rotation.x-=.28*attention;neck.rotation.x-=.14*attention
    }
    for(const leg of legs){
      leg.wing.rotation.z=leg.side*(.024*wave+.22*stretch+.17*attention*(.5+.5*sin(6*t+side)))
      leg.foot.visible=leg.thigh.visible=leg.shin.visible=walk>0
      if(!walk)continue
      plant(leg,depth,travel,back,walk,level,root.rotation.y)
      if(pace<1){leg.foot.position.y=lerp(.002,leg.foot.position.y,pace);leg.foot.position.z*=pace}
      const {x,y,z}=leg.foot.position,hip=body.position.y-.122*plumageScale
      const high=fade(-y,.04,.19)
      const joint=Math.max(y+.052,lerp((y+hip)/2,hip*.66,high)),heel=lerp(z*.6-.063,z-.018,high)
      segment(leg.shin,x,y+.029,z,joint,heel)
      segment(leg.thigh,x,joint,heel,hip,-.038)
    }
    wake(now,side,state?.night??0)
  }
  return {root,move}
}

export function swanView(){
  const offset=.88,[x,z]=stair.at(length-1.68,channel-offset)
  return {x,z,yaw:Math.atan2(sign*3.14,-offset),pitch:.395}
}

export function blackSwans(scene,random=Math.random){
  const trips=[],shape=plumage(),birds=[swan(scene,shape,1,sample),swan(scene,shape,-1,sample)]
  let origin=0
  function add(trip,swim,start=trips.at(-1)?.end??0){
    trips.push({...trip,swim,start,end:start+trip.duration})
  }
  function sample(time,side){
    const part=trips.find(p=>time<=p.end)
    return part.at(time-part.start,side)
  }
  function update(t,state){
    const elapsed=t-origin
    while(elapsed+.1>=trips.at(-1).end){
      const swim=!trips.at(-1).swim
      add(swim?lakeTrip(random):shoreTrip(random),swim)
    }
    // Keep the preceding route until both birds and their trailing ripples have passed.
    while(trips.length>1&&elapsed>trips[0].end+4)trips.shift()
    for(const bird of birds)bird.move(elapsed,state)
  }
  function restart(t=0){
    origin=t;trips.length=0
    // An explicit visit retains the close-up, six treads and return to the observation point.
    add({duration:period,at:route},false);add(shoreTrip(random,0),false);update(t)
  }
  const first=lakeTrip(random)
  add(first,true,-first.duration*(.64+random()*.16));update(0)
  return {pair:birds.map(b=>b.root),update,focus:swanView,restart}
}
