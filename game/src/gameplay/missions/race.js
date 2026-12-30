// Races on the real campus roads. The player drives with the ordinary controls,
// rivals follow the same line with their own nerve and mistakes.
import * as T from 'three'
import {ground,pathTo,mixPoint} from '../../world/map/layout.js'
import {raceTaunt} from '../../narrative/events/taunts.js'
import {profiles} from '../../narrative/characters/named-profiles.js'
import {rider} from '../../vehicles/traffic/traffic.js'
import {carDriver} from '../../vehicles/car/car-driver.js'
import {bodyStyle} from '../../vehicles/car/car-models.js'
import {speeds} from '../../physics/movement/motion.js'
import tracks from './tracks.json' with {type:'json'}

export const races=[
  {id:'avenue',name:tracks.avenue.name,mode:'scooter',laps:1,prize:[160,70,30],rivals:[['阿杰',1.01],['方晓彤',.93],['周予安',.84]],text:'沿清辉路驶向图书馆，经文化广场绕过凌云塔，从虹桥横跨景湖。'},
  {id:'dorms',name:tracks.dorms.name,mode:'bike',laps:1,prize:[140,60,25],rivals:[['黄子轩',.985],['陈宇航',.91],['苏晴',.80]],text:'从如意坊出发，穿过四园书院区，沿运动场和得月桥折返。'},
  {id:'ring',name:tracks.ring.name,mode:'car',laps:1,prize:[320,140,60],rivals:[['车队阿凯',.94],['小林',.86],['罗师兄',.79]],text:'从北门沿珠江大道出发，绕过体育馆、桃李路和湿地公园，环校一周。'},
  {id:'night',track:'ring',name:'深夜外环大奖赛',mode:'car',laps:2,night:true,prize:[680,300,120],rivals:[['车队阿凯',.99],['夜跑阿飞',.95],['小林',.90]],text:'校园外环两圈。晚上十点到凌晨两点开放，要先在外环赛拿过第一。'}
]
const modeNames={scooter:'小电驴',bike:'自行车',car:'小汽车'}
export const vehicleName=mode=>modeNames[mode]
const cache=new Map()
const distance=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1])
// Each leg names a campus road and optionally its inclusive first/last vertices.
// Split the opening straight at the finish line and round junctions inside the asphalt.
function centreline({roads,start}){
  const line=[]
  for(const leg of roads){
    const [id,first=0,last]=leg.via?[]:leg
    const points=leg.via??pathTo(id).points,end=last??points.length-1,step=first>end?-1:1
    for(let i=first;i!==end+step;i+=step){
      if(!line.length||distance(line.at(-1),points[i])>.25)line.push(points[i])
    }
  }
  if(distance(line[0],line.at(-1))<.01)line.pop()
  // Survey junctions can contain several nearly collinear points less than a metre apart.
  // Give each turn a tangent on each side, shortened in proportion on consecutive bends.
  for(let i=line.length-1;i>0;i--){
    const a=line[i-1],b=line[i],c=line[(i+1)%line.length]
    if(distance(a,b)+distance(b,c)-distance(a,c)<.055)line.splice(i,1)
  }
  const bends=line.map((b,i)=>{
    const a=line.at(i-1),c=line[(i+1)%line.length]
    const inYaw=Math.atan2(b[1]-a[1],b[0]-a[0]),outYaw=Math.atan2(c[1]-b[1],c[0]-b[0])
    const turn=Math.atan2(Math.sin(outYaw-inYaw),Math.cos(outYaw-inYaw))
    return {turn,inYaw,trim:6.2*Math.tan(Math.abs(turn)/2)}
  })
  const p=[mixPoint(line[0],line[1],start/distance(line[0],line[1]))]
  for(let i=1;i<=line.length;i++){
    const a=line[i-1],b=line[i%line.length],c=line[(i+1)%line.length]
    const {turn,inYaw,trim}=bends[i%line.length]
    if(trim<.05){p.push(b);continue}
    const scale=Math.min(1,.99*distance(a,b)/(trim+bends[i-1].trim),.99*distance(b,c)/(trim+bends[(i+1)%line.length].trim))
    const from=mixPoint(b,a,trim*scale/distance(a,b)),radius=Math.sign(turn)*6.2*scale
    const steps=Math.ceil(Math.abs(turn)*7)
    for(let j=0;j<=steps;j++){
      const yaw=inYaw+turn*j/steps
      p.push([from[0]+radius*(Math.sin(yaw)-Math.sin(inYaw)),from[1]+radius*(Math.cos(inYaw)-Math.cos(yaw))])
    }
  }
  return p
}
export function course(id){
  if(id==='night')id='ring'
  if(cache.has(id))return cache.get(id)
  const p=centreline(tracks[id]),n=p.length,d=[0]
  for(let i=0;i<n;i++)d.push(d[i]+distance(p[i],p[(i+1)%n]))
  const length=d[n]
  function segment(s){
    let lo=0,hi=n
    while(hi-lo>1){const mid=(lo+hi)>>1;if(d[mid]<=s)lo=mid;else hi=mid}
    return lo
  }
  function at(s,out={}){
    s=((s%length)+length)%length
    const lo=segment(s)
    const a=p[lo],b=p[(lo+1)%n],u=(s-d[lo])/(d[lo+1]-d[lo]||1)
    out.x=a[0]+(b[0]-a[0])*u;out.z=a[1]+(b[1]-a[1])*u
    out.yaw=Math.atan2(b[0]-a[0],a[1]-b[1]);return out
  }
  // Fastest speed that the bend ahead allows at a given side grip.
  const bend=Array.from({length:Math.ceil(length/4)},(_,i)=>{
    const a=at(i*4-7).yaw,b=at(i*4+7).yaw
    return Math.abs(Math.atan2(Math.sin(b-a),Math.cos(b-a)))/14
  })
  const curve=s=>bend[Math.floor((((s%length)+length)%length)/4)%bend.length]
  // Progress near a known place, so that crossing roads never confuse it.
  function locate(x,z,near){
    let best=near,range=Infinity
    const start=near==null?0:near-26,end=near==null?length:near+46
    let lap=Math.floor(start/length)*length,i=segment(start-lap)
    while(lap+d[i]<end){
      const a=p[i],b=p[(i+1)%n],dx=b[0]-a[0],dz=b[1]-a[1],len=d[i+1]-d[i],s=lap+d[i]
      const u=T.MathUtils.clamp(((x-a[0])*dx+(z-a[1])*dz)/len,Math.max(0,start-s),Math.min(len,end-s))
      const r=(a[0]+dx*u/len-x)**2+(a[1]+dz*u/len-z)**2
      if(r<range){range=r;best=s+u}
      if(++i===n){i=0;lap+=length}
    }
    return {s:best,off:Math.sqrt(range)}
  }
  const landmarks=tracks[id].landmarks.map(([name,x,z])=>{
    const {s,off}=locate(x,z),point=at(s)
    return {name,s,x:point.x,z:point.z,off}
  }).sort((a,b)=>a.s-b.s)
  // Pin named gates to their closest point, then subdivide the longer stretches.
  const gates=[]
  let previous=0
  for(const {name,s} of [...landmarks,{s:length}]){
    if(name&&(s-previous<44||length-s<44))continue
    const count=Math.ceil((s-previous)/135)
    for(let i=1;i<count;i++)gates.push({s:previous+(s-previous)*i/count})
    gates.push({s,name});previous=s
  }
  const c={name:tracks[id].name,length,at,curve,locate,points:p,landmarks,gates,marks:gates.length}
  cache.set(id,c);return c
}
export const clockText=s=>{const tenths=Math.round(s*10);return `${Math.floor(tenths/600)}:${(tenths%600/10).toFixed(1).padStart(4,'0')}`}

// Short-course times stay in the original save. Keep placings and unlocks across layouts.
const key='smu:race:2'
export function records(storage){
  const data={}
  try{
    storage??=localStorage
    const saved=JSON.parse(storage.getItem(key)),legacy=saved?null:JSON.parse(storage.getItem('smu:race:1'))
    for(const r of races){
      const v=(saved??legacy)?.[r.id]
      data[r.id]={best:saved&&v?.best>0&&Number.isFinite(v.best)?v.best:null,place:Number.isInteger(v?.place)&&v.place>=1&&v.place<=8?v.place:null,wins:Number.isSafeInteger(v?.wins)&&v.wins>0?v.wins:0}
    }
  }catch{}
  for(const r of races)data[r.id]??={best:null,place:null,wins:0}
  return {data,
    add(id,time,place){
      const r=data[id],fresh=!r.best||time<r.best
      if(fresh)r.best=time
      r.place=Math.min(r.place??8,place);if(place===1)r.wins++
      try{storage?.setItem(key,JSON.stringify(data))}catch{}
      return fresh
    },
    // A time without a placing, from a race between friends.
    time(id,time){
      const r=data[id],fresh=!r.best||time<r.best
      if(fresh){r.best=time;try{storage?.setItem(key,JSON.stringify(data))}catch{}}
      return fresh
    }}
}

// Rivals who live on campus race in their own clothes.
const strangers={
  '车队阿凯':{tint:0x26242b,appearance:{female:false,hair:2,layer:4,lower:1,bag:null,skin:0xe4b699,face:4,age:24,accessories:['cap','watch']}},
  '罗师兄':{tint:0x3f5c7a,appearance:{female:false,hair:1,layer:6,lower:1,bag:null,skin:0xecc2a4,face:14,age:27,accessories:['watch']}},
  '周予安':{tint:0xf0e6d2,appearance:{female:false,hair:4,layer:3,lower:1,bag:null,skin:0xf1cbb0,face:7,age:21,accessories:['glasses']}},
  '方晓彤':{tint:0xe5a68d,appearance:{female:true,hair:3,layer:3,lower:1,bag:null,skin:0xf8d8c6,face:11,age:20,accessories:['watch']}}
}
const who=name=>profiles.find(p=>p.name===name)??strangers[name]
function paintedCar(scene,source,color,own=0x25b8a0,name=''){
  const root=new T.Group(),car=source.clone(true),from=new T.Color(own),to=new T.Color(color),c=new T.Color(),wheels=[]
  car.visible=true;car.position.setScalar(0);car.rotation.set(0,0,0);car.scale.setScalar(1)
  // Rivals drive the coupé, whatever body the player has on.
  bodyStyle(car,3)
  car.traverse(o=>{
    if(/Axle$/.test(o.name))wheels.push(o)
    if(o.name==='BrakeLamps'||o.name==='ReverseLamps'||o.name==='TurnSignal'||o.name==='RoofRails'||o.name==='SportLip')o.visible=o.name==='SportLip'
    if(!o.isMesh||!o.geometry.attributes.color)return
    const old=o.geometry.attributes.color,next=old.clone()
    let changed=false
    for(let i=0;i<old.count;i++){
      c.fromBufferAttribute(old,i)
      if(Math.abs(c.r-from.r)+Math.abs(c.g-from.g)+Math.abs(c.b-from.b)<1e-4){next.setXYZ(i,to.r,to.g,to.b);changed=true}
    }
    if(changed){o.geometry=o.geometry.clone();o.geometry.setAttribute('color',next)}
  })
  root.add(car);scene.add(root)
  const driver=carDriver(car,who(name))
  let before=null,pace=0
  return {root,pose(distance,t,range,bend=0){
    for(const w of wheels)w.rotation.x=-distance/.296
    const step=before&&t>before.t?(distance-before.d)/(t-before.t):pace,gas=before&&t>before.t?(step-pace)/(t-before.t)/3+.25:.25
    pace=step;before={t,d:distance}
    driver.update(t,bend,gas,range)
  }}
}
const paints=[0xd8472f,0xf0b429,0x5a6bd6,0x459d58,0xac58bc,0x319bbd,0xe374a0]
export function configuredRace(base,options){
  const chosen=options?.mode
  const mode=!base.night&&Object.hasOwn(modeNames,chosen)?chosen:base.mode
  return {...base,mode,custom:mode!==base.mode}
}
export function gridSlot(slot,mode){
  return {s:-7-Math.floor(slot/2)*5.5,lane:(slot%2?-1:1)*(mode==='car'?1.25:1)}
}

// A shared seed and fixed clock give each friend the same computer finish times,
// including when the host leaves or the local driver finishes before the field.
export function computerField(race,players,seed=0,wins=0,decide){
  const c=course(race.track??race.id),total=c.length*race.laps,{max:top,accel}=speeds[race.mode]
  const names=[...new Set([race,...races].flatMap(r=>r.rivals.map(([name])=>name)))]
  const drivers=players.map((p,slot)=>({...p,slot})).filter(p=>p.bot).map((p,i)=>{
    const {s,lane}=gridSlot(p.slot,race.mode),skill=race.rivals[i]?.[1]??(.82+.03*(i-3))
    return {id:p.id,slot:p.slot,name:p.name??names[i],color:p.color??paints[i],profile:names[i],s,lane,want:lane,v:0,push:0,done:null,
      skill:skill+Math.min(.05,wins*.012),wave:((Number.isFinite(seed)?seed:0)%1009)/161+i*2.4}
  })
  const hz=60,dt=1/hz,lane=gridSlot(0,race.mode).lane,car=race.mode==='car'
  const width=car?1.83:.85,spacing=car?4.6:2.1
  let frame=0,remaining=drivers.length
  function advance(seconds,progress){
    const end=Math.floor(seconds*hz)
    while(remaining&&frame<end){
      frame++
      for(const r of drivers){
        if(r.done!=null)continue
        const ahead=Math.max(c.curve(r.s+r.v*.55),c.curve(r.s+r.v*.95),c.curve(r.s+3))
        // Only a solo race adjusts the pace to the local driver.
        const rubber=progress==null?1:1-T.MathUtils.clamp((r.s-progress)/900,-.055,.07)
        const limit=Math.min(top*r.skill*rubber*(1+.025*Math.sin(frame*dt*.7+r.wave)),Math.sqrt((race.mode==='car'?9.4:7.2)/Math.max(ahead,.0009))*(.86+.16*r.skill))
        r.v+=T.MathUtils.clamp(limit-r.v,-9*dt,accel*.92*dt*(1.2-.55*(r.v/top)**2))
        // Stay in formation until clear of the grid. Never change lanes into a parallel row.
        for(const q of drivers){
          const gap=q.s-r.s
          if(q===r||q.done!=null||gap<=0||gap>spacing+6||Math.abs(q.lane-r.lane)>=width)continue
          if(r.s>0&&r.want===r.lane&&r.v>q.v+.2&&(!decide||decide(r.slot,frame))&&!drivers.some(b=>b!==r&&b.done==null&&
            Math.abs(b.s-r.s)<spacing+2&&(Math.abs(b.lane+r.want)<width||b.want===-r.want)))r.want=-r.want
          if(gap<spacing)r.v=Math.min(r.v,q.v)
        }
        r.push*=Math.exp(-3.4*dt)
        r.lane=T.MathUtils.clamp(r.lane+T.MathUtils.clamp(r.want-r.lane,-2.1*dt,2.1*dt)+r.push*dt,-lane,lane)
        r.s+=r.v*dt
        if(r.s>=total){r.done=frame*dt-(r.s-total)/r.v;r.s=total;remaining--}
      }
    }
  }
  return {drivers,advance}
}

export function racing(kit){
  const {scene,state,hero,ui,api,memory=state.memory}=kit,book=records()
  const open=race=>!race.night||book.data.ring.wins>0&&(state.hour>=22||state.hour<2)
  function why(race){
    if(!race.night)return ''
    return !book.data.ring.wins?`先在“${tracks.ring.name}”拿一次第一`:state.hour>=22||state.hour<2?'':'晚上 22:00 开放'
  }
  function begin(base,versus=null,options={}){
    const race=versus?base:configuredRace(base,options)
    if(!open(race)||!kit.available('比赛'))return false
    if(kit.rules.banned){ui.notice(`禁驾还剩 ${kit.rules.banned} 秒，先等一等。`);return false}
    kit.phone.close()
    const c=course(race.track??race.id),total=c.length*race.laps,o={}
    const seats=Number.isInteger(options.seats)?T.MathUtils.clamp(options.seats,2,8):4
    const slot=versus?.slot??seats-1,{s:start,lane:offset}=gridSlot(slot,race.mode),lane=Math.abs(offset)
    const crowd=state.crowdDensity,cars=state.trafficDensity
    // A parked vehicle from a save can block a grid slot. Keep the other lane free.
    let progress=start
    const placed=[start,start-22,start-27.5].some(s=>{
      progress=s;c.at(s,o)
      api.travel({x:o.x+Math.cos(o.yaw)*offset,z:o.z+Math.sin(o.yaw)*offset,yaw:o.yaw,pitch:.1,field:true})
      return api.changeMode(race.mode)
    })
    if(!placed){ui.notice('起点被挡住了，稍后再试。');return false}
    state.crowdDensity=Math.min(crowd,.28);state.trafficDensity=0;state.run=state.racing=true
    const factory=race.mode==='car'&&kit.garage.previewCar?.()
    const car=race.mode==='car'&&(factory||hero.root.getObjectByName('PlayerCar'))
    const road=versus?.road??options.road,seed=versus?0:Math.floor(Math.random()*1009)
    const ai=versus?.ai??computerField(race,Array.from({length:seats-1},()=>({bot:true})),seed,book.data[race.id].wins,road?.decisions(seed))
    const field=ai.drivers
    for(const [i,r] of field.entries()){
      r.model=car?paintedCar(scene,car,r.color,factory?0x25b8a0:kit.garage.active?.color,r.profile):rider(scene,2*(i%4)+(race.mode==='bike'?1:0),who(r.profile))
      r.hull={active:true,x:o.x,y:0,z:o.z,vx:0,vz:0,speed:0,l:car?2.1:.9,w:car?.9:.4,horn:1.3}
    }
    if(state.hull)state.hull.others=field.map(r=>r.hull)
    let phase=versus?'wait':'count',timer=3.6,time=0,next=1,penalty=0,wrong=0,still=0,place=slot+1,spoken=4,called=false,missed=false
    let prevX=state.pos.x,prevZ=state.pos.z
    const {marks,gates}=c
    const distanceAt=n=>n===0?0:Math.floor((n-1)/marks)*c.length+gates[(n-1)%marks].s
    state.hold=true
    const order=()=>versus?versus.place(progress):1+field.filter(r=>r.done!=null||r.s>progress||r.s===progress&&r.slot<slot).length
    // Intersect this frame's movement with the actual arch, in the forward direction.
    function crossed(x,z){
      c.at(distanceAt(next),o)
      const dx=Math.sin(o.yaw),dz=-Math.cos(o.yaw)
      const before=(prevX-o.x)*dx+(prevZ-o.z)*dz,after=(x-o.x)*dx+(z-o.z)*dz
      if(before>=0||after< -1e-6||after<=before)return false
      const t=-before/(after-before),u=prevX+(x-prevX)*t-o.x,v=prevZ+(z-prevZ)*t-o.z
      return Math.abs(v*dx-u*dz)<=4.35
    }
    function showGates(){
      const i=(next-1)%marks,lap=Math.floor((next-1)/marks)+1,final=next===marks*race.laps
      const text=final?'终点 FINISH':i===marks-1?`第 ${lap+1} 圈`:`${gates[i].name??'检查点'} ${i+1}/${marks-1}`
      c.at(distanceAt(next),o);kit.gates.place(0,o.x,o.z,o.yaw,{text,color:final?'#a5341f':'#1f6d63',tint:final?0xff8b5e:0xffd27a})
      if(!final){c.at(distanceAt(next+1),o);kit.gates.place(1,o.x,o.z,o.yaw,{color:'#3b5a58',tint:0x9fd8cd})}else kit.gates.place(1,0,0,0,{on:false})
    }
    showGates()
    const mission={id:'race',icon:'Trophy',title:race.name,color:0xffd27a,course:c,
      roadPaused:road?.tick,
      get progress(){return T.MathUtils.clamp(progress,0,total)},
      get goal(){c.at(distanceAt(next),o);return {x:o.x,z:o.z}},
      get goalLabel(){return `第 ${place} / ${versus?versus.size():field.length+1} 名`},
      get path(){
        const list=[[state.pos.x,state.pos.z]]
        if(missed){c.at(distanceAt(next)-6,o);list.push([o.x,o.z]);return list}
        const end=Math.min(progress+80,distanceAt(next)+30,total)
        for(let s=progress+4;s<end;s+=4){c.at(s,o);list.push([o.x,o.z])}
        if(total-progress<80){c.at(total,o);list.push([o.x,o.z])}
        return list
      },
      get elapsed(){return time+penalty},
      get bar(){return {label:race.laps>1?`第 ${Math.min(race.laps,Math.floor(Math.max(0,progress)/c.length)+1)}/${race.laps} 圈`:'赛程',value:Math.max(0,progress)/total,color:'#f0b341'}},
      update(t,dt,speed){
        if(phase==='wait'){
          if(versus.go())phase='count'
          else if(!called){called=true;kit.call('等好友到场…','',8)}
        }
        if(phase==='count'){
          timer=versus?3.6-versus.elapsed():timer-dt
          const n=Math.ceil(timer-.6)
          if(n<spoken&&n>=1){spoken=n;kit.call(String(n),race.text);ui.chime(520,.16,.1)}
          if(timer<=.6){phase='run';state.hold=false;kit.call('出发！','',.9);ui.chime(1040,.4,.12)}
        }else if(phase==='run')time=versus?versus.elapsed()-3:time+dt
        const {pos}=state
        if(phase==='run'){
          ai.advance(time,versus?null:progress)
          const found=c.locate(pos.x,pos.z,progress),target=distanceAt(next)
          if(found.off>=24||state.mode!==race.mode||found.s<progress-.05&&speed>2)wrong+=dt
          else wrong=Math.max(0,wrong-dt*2)
          if(found.off<24)progress=Math.min(found.s,target+16)
          if(state.mode===race.mode&&Math.abs(progress-target)<17&&crossed(pos.x,pos.z)){
            next++;ui.chime(880,.12,.09);ui.chime(1175,.14,.08)
            if(next>marks*race.laps)return finish()
            missed=false;showGates()
          }else if(progress>target+5&&!missed){missed=true;kit.call('漏了检查点','回到拱门前再通过',1.5)}
          else if(progress<target-3)missed=false
          still=speed<.7?still+dt:0
          if(wrong>7||still>3.5){
            const lost=wrong>7
            progress=lost?distanceAt(next-1)+2:Math.min(progress,distanceAt(next)-6)
            if(lost)penalty+=5
            wrong=still=0;missed=false;c.at(progress,o);kit.place(o.x,o.z,o.yaw);api.changeMode(race.mode);state.run=true
            kit.call('回到赛道',lost?'加时 5 秒':'',1.3)
          }
          prevX=pos.x;prevZ=pos.z
        }
        rivals(t,dt)
        if(versus){versus.report(progress);bumps()}
        const now=order()
        if(now!==place){if(phase==='run'&&time>2)ui.chime(now<place?1180:440,.14,.07);place=now}
      },
      prompt:()=>null,
      damage(type){if(type==='person'&&phase==='run'){penalty+=3;kit.call('+3 秒','撞到同学',1)}},
      caught(){quest?.cancel();end();versus?.leave();ui.notice('比赛中止：被保安拦下了。')},
      cancel(){quest?.cancel();end();versus?.leave();ui.notice('已退出比赛。')},
      // The others are home and the time for stragglers has run out.
      timeUp(){quest?.cancel();end()}}
    const quest=options.quest
    if(quest){
      Object.assign(mission,{questId:quest.id,title:quest.title,tap:quest.tap})
      // A results-screen rematch is a regular race, not another quest settlement.
      options={...options,quest:undefined}
    }
    // Each game pushes only its own ride off a friend it overlaps.
    function bumps(){
      if(phase!=='run'||state.mode==='walk')return
      const reach=race.mode==='car'?2.1:1
      for(const q of versus.others()){
        const dx=state.pos.x-q.x,dz=state.pos.z-q.z,d=Math.hypot(dx,dz)
        if(d>=reach||d<.01)continue
        kit.shove(dx/d,dz/d,(reach-d)*.3);kit.bump(.975)
      }
    }
    function rivals(t,dt){
      const {pos}=state
      for(const r of field){
        if(r.done!=null){r.hull.active=false;r.model.root.visible=false;continue}
        c.at(r.s,o)
        const dx=pos.x-o.x,dz=pos.z-o.z,along=dx*Math.sin(o.yaw)-dz*Math.cos(o.yaw),across=dx*Math.cos(o.yaw)+dz*Math.sin(o.yaw)
        // Overtake the player on the free side instead of driving through.
        if(!versus&&r.s>0&&along>0&&along<9&&r.v>state.speed*.92&&Math.abs(across-r.lane)<1.9&&
          !field.some(q=>q!==r&&q.done==null&&Math.abs(q.s-r.s)<6&&Math.abs(q.lane+r.want)<1.9))r.want=across>0?-lane:lane
        const wide=race.mode==='car'?1.72:.86,long=race.mode==='car'?3.5:1.8
        if(phase==='run'&&Math.abs(along)<long&&Math.abs(across-r.lane)<wide&&state.mode!=='walk'){
          const s=Math.sign(across-r.lane)||1
          if(!versus){r.push-=s*2.6;r.v*=.965}
          kit.bump(.93)
          kit.shove(Math.cos(o.yaw)*s,Math.sin(o.yaw)*s,(wide-Math.abs(across-r.lane))*.6)
        }
        const {root}=r.model,x=o.x+Math.cos(o.yaw)*r.lane,z=o.z+Math.sin(o.yaw)*r.lane
        const turn=Math.atan2(Math.sin(-o.yaw-root.rotation.y),Math.cos(-o.yaw-root.rotation.y))
        root.position.set(x,ground(x,z),z);Object.assign(r.hull,{x,y:root.position.y,z,speed:r.v,vx:Math.sin(o.yaw)*r.v,vz:-Math.cos(o.yaw)*r.v});root.rotation.y=phase==='run'?root.rotation.y+turn*(1-Math.exp(-7*dt)):-o.yaw
        const range=Math.hypot(x-pos.x,z-pos.z);root.visible=range<170
        // Turning left raises the yaw of the car, as it does for the player.
        r.model.pose(r.s,t,range,turn*3.2)
        if(r.model.frame)r.model.frame.rotation.z=T.MathUtils.clamp(turn*r.v*.09,-.32,.32)
      }
    }
    function end(){
      road?.stop()
      state.hold=state.run=state.racing=false;if(state.hull)state.hull.others=null;state.crowdDensity=crowd;state.trafficDensity=cars
      for(const r of field)r.model.root.removeFromParent()
      kit.gates.hide();kit.clear(mission)
    }
    function finish(){
      if(versus){
        const result=time+penalty
        memory.set('race:runs',(memory.get('race:runs')||0)+1)
        if(!race.custom)book.time(race.id,result)
        end();ui.chime(1319,.5,.12);versus.finish(result)
        return
      }
      ai.advance(Infinity,total)
      const result=time+penalty,finished=field.map(r=>({name:r.name,time:r.done}))
      const table=[...finished,{name:'你',time:result,me:true}].sort((a,b)=>a.time-b.time),rank=table.findIndex(r=>r.me)+1
      quest?.finish()
      const fresh=!race.custom&&book.add(race.id,result,rank),prize=race.prize[rank-1]??0
      if(prize)kit.account.earn(`${race.name} · 第 ${rank} 名`,prize)
      memory.set('race:runs',(memory.get('race:runs')||0)+1);if(rank===1)memory.set('race:wins',(memory.get('race:wins')||0)+1)
      const xp=state.progress?.award('race',{won:rank===1})??0
      end();ui.chime(rank===1?1319:784,.5,.12);if(rank===1)kit.celebrate()
      ui.panel('race','Trophy',race.name,`<p class="speech">${rank===1?'冲线第一！':rank===2?'就差一点点，第二名。':rank===3?'站上领奖台了，不过……':'这回没进前三。'}</p>${rank>1?`<p class="mi-tease"><b>${table[0].name}</b>${raceTaunt(table[0].name,memory.get('race:runs'))}</p>`:''}
        <table class="mi-bill">${table.map((r,i)=>`<tr${r.me?' class="me"':''}><td>${i+1}. ${r.name}</td><td>${clockText(r.time)}</td></tr>`).join('')}${penalty?`<tr><td>含加时</td><td>${penalty} 秒</td></tr>`:''}<tr><th>奖金</th><th>¥${prize}</th></tr></table>
        ${fresh?`<p class="note">新的个人最好成绩：${clockText(result)}</p>`:''}<div class="foot">${ui.cmd('mi-stop','Check','结束')}${ui.cmd('mi-next','RotateCcw','再跑一次',true)}</div>`)
      document.querySelector('#overlay').className='compact'
      document.querySelector('#mi-stop').onclick=ui.close
      document.querySelector('#mi-next').onclick=()=>{ui.close();begin(base,null,options)}
      if(road){
        const buttons=document.querySelector('#mi-next').parentElement
        road.result({place:rank,seconds:result,xp,root:buttons.parentElement,buttons})
      }
      if(!race.custom&&race.id==='ring'&&rank===1)kit.tell({from:'车队阿凯',icon:'Trophy',text:'可以啊。晚上十点以后敢不敢再来一圈？灯一开，才叫比赛。',action:'races',label:'看看赛事'},'race:night')
    }
    rivals(0,0)
    kit.begin(mission)
    road?.start(()=>mission.cancel())
    return true
  }
  return {book,begin,open,why}
}
