// Races on the real campus roads. The player drives with the ordinary controls,
// rivals follow the same line with their own nerve and mistakes.
import * as T from 'three'
import {ground} from '../../world/map/layout.js'
import {raceTaunt} from '../../narrative/events/taunts.js'
import {profiles} from '../../narrative/characters/named-profiles.js'
import {rider} from '../../vehicles/traffic/traffic.js'
import {carDriver} from '../../vehicles/car/car-driver.js'
import {bodyStyle} from '../../vehicles/car/car-models.js'
import {speeds} from '../../physics/movement/motion.js'
import tracks from './tracks.json' with {type:'json'}

export const races=[
  {id:'avenue',name:'南方大道绕圈赛',mode:'scooter',laps:2,prize:[160,70,30],rivals:[['阿杰',1.01],['方晓彤',.93],['周予安',.84]],text:'小电驴入门赛。直道长，进弯前松一下油门。'},
  {id:'dorms',name:'宿舍区单车绕圈赛',mode:'bike',laps:3,prize:[140,60,25],rivals:[['黄子轩',.985],['陈宇航',.91],['苏晴',.80]],text:'四个直角弯，谁刹车早谁吃亏。'},
  {id:'ring',name:'马岗大环线',mode:'car',laps:1,prize:[320,140,60],rivals:[['车队阿凯',.94],['小林',.86],['罗师兄',.79]],text:'两千四百米，沿湖一整圈。'},
  {id:'night',track:'ring',name:'深夜环湖大奖赛',mode:'car',laps:2,night:true,prize:[680,300,120],rivals:[['车队阿凯',.99],['夜跑阿飞',.95],['小林',.90]],text:'晚上十点到凌晨两点开放，要先在大环线拿过第一。'}
]
const modeNames={scooter:'小电驴',bike:'自行车',car:'小汽车'}
export const vehicleName=mode=>modeNames[mode]
const cache=new Map()
export function course(id){
  if(cache.has(id))return cache.get(id)
  const p=tracks[id],n=p.length,d=[0]
  for(let i=0;i<n;i++)d.push(d[i]+Math.hypot(p[(i+1)%n][0]-p[i][0],p[(i+1)%n][1]-p[i][1]))
  const length=d[n]
  function at(s,out={}){
    s=((s%length)+length)%length
    let lo=0,hi=n
    while(hi-lo>1){const mid=(lo+hi)>>1;if(d[mid]<=s)lo=mid;else hi=mid}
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
    const o={}
    for(let s=near-26;s<=near+46;s+=2){at(s,o);const r=(o.x-x)**2+(o.z-z)**2;if(r<range){range=r;best=s}}
    for(const s of [best-1,best+1]){at(s,o);const r=(o.x-x)**2+(o.z-z)**2;if(r<range){range=r;best=s}}
    return {s:best,off:Math.sqrt(range)}
  }
  const c={length,at,curve,locate,points:p};cache.set(id,c);return c
}
export const clockText=s=>`${Math.floor(s/60)}:${(s%60).toFixed(1).padStart(4,'0')}`

const key='smu:race:1'
export function records(storage){
  const data={}
  try{
    storage??=localStorage
    const saved=JSON.parse(storage.getItem(key))
    for(const r of races){
      const v=saved?.[r.id]
      data[r.id]={best:v?.best>0&&Number.isFinite(v.best)?v.best:null,place:[1,2,3,4].includes(v?.place)?v.place:null,wins:Number.isSafeInteger(v?.wins)&&v.wins>0?v.wins:0}
    }
  }catch{}
  for(const r of races)data[r.id]??={best:null,place:null,wins:0}
  return {data,
    add(id,time,place){
      const r=data[id],fresh=!r.best||time<r.best
      if(fresh)r.best=time
      r.place=Math.min(r.place??4,place);if(place===1)r.wins++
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
const paints=[0xd8472f,0xf0b429,0x5a6bd6]

export function racing(kit){
  const {scene,state,hero,ui,api,memory=state.memory}=kit,book=records()
  const open=race=>!race.night||book.data.ring.wins>0&&(state.hour>=22||state.hour<2)
  function why(race){
    if(!race.night)return ''
    return !book.data.ring.wins?'先在“马岗大环线”拿一次第一':state.hour>=22||state.hour<2?'':'晚上 22:00 开放'
  }
  // With "versus" the rivals are friends: no computer drivers, a place on the
  // grid, and a start that everybody shares. Answers whether the race began.
  function begin(race,versus){
    if(!open(race)||!kit.available('比赛'))return false
    if(kit.rules.banned){ui.notice(`禁驾还剩 ${kit.rules.banned} 秒，先等一等。`);return false}
    kit.phone.close()
    const c=course(race.track??race.id),total=c.length*race.laps,lane=race.mode==='car'?1.9:1.15,o={}
    const top=speeds[race.mode].max,accel=speeds[race.mode].accel
    const crowd=state.crowdDensity,cars=state.trafficDensity
    c.at(0,o)
    const side=[Math.cos(o.yaw),Math.sin(o.yaw)]
    // Grid: alone, behind on the outside; with friends, two abreast in the order they joined.
    const back=versus?7+Math.floor(versus.slot/2)*5.5:13,offset=versus&&versus.slot%2?-lane:lane
    c.at(-back,o)
    // A tree or a kerb on one side of the grid: take the other, or the middle.
    const placed=[offset,-offset,0].some(x=>{
      api.travel({x:o.x+side[0]*x,z:o.z+side[1]*x,yaw:o.yaw,pitch:.1,field:true})
      return api.changeMode(race.mode)
    })
    if(!placed){ui.notice('起点被挡住了，稍后再试。');return false}
    state.crowdDensity=Math.min(crowd,.28);state.trafficDensity=0;state.run=state.racing=true
    const car=race.mode==='car'&&hero.root.getObjectByName('PlayerCar')
    const field=(versus?[]:race.rivals).map(([name,skill],i)=>{
      const model=car?paintedCar(scene,car,paints[i],kit.garage.active?.color,name):rider(scene,race.mode==='scooter'?[0,2,4][i]:[1,3,5][i],who(name))
      model.root.visible=true
      return {name,skill:skill+Math.min(.05,book.data[race.id].wins*.012),model,s:-3-i*4.2,v:0,lane:(i%2?1:-1)*lane,want:(i%2?1:-1)*lane,off:0,push:0,wave:Math.random()*9,done:null,
        // What walkers see coming. A race is loud, so they notice early.
        hull:{active:true,x:o.x,y:0,z:o.z,vx:0,vz:0,speed:0,l:car?2.1:.9,w:car?.9:.4,horn:1.3}}
    })
    if(state.hull)state.hull.others=field.map(r=>r.hull)
    let phase=versus?'wait':'count',timer=3.6,time=0,progress=-back,last=-back,next=1,penalty=0,wrong=0,still=0,place=versus?1:4,spoken=4,called=false
    const marks=Math.max(5,Math.round(c.length/110)),gap=c.length/marks
    state.hold=true
    const order=()=>versus?versus.place(progress):1+field.filter(r=>r.done!=null||r.s>progress).length
    function showGates(){
      const s=next*gap,lap=Math.floor((next-1)/marks)+1,final=next===marks*race.laps
      c.at(s,o);kit.gates.place(0,o.x,o.z,o.yaw,{text:final?'终点 FINISH':next%marks===0?`第 ${lap+1} 圈`:`检查点 ${((next-1)%marks)+1}/${marks-1}`,color:final?'#a5341f':'#1f6d63',tint:final?0xff8b5e:0xffd27a})
      if(next<marks*race.laps){c.at(s+gap,o);kit.gates.place(1,o.x,o.z,o.yaw,{color:'#3b5a58',tint:0x9fd8cd})}else kit.gates.place(1,0,0,0,{on:false})
    }
    showGates()
    const mission={id:'race',icon:'Trophy',title:race.name,color:0xffd27a,
      get goal(){c.at(next*gap,o);return {x:o.x,z:o.z}},
      get goalLabel(){return `第 ${place} / ${versus?versus.size():field.length+1} 名`},
      get path(){const list=[[state.pos.x,state.pos.z]];for(let s=progress+7;s<Math.min(progress+80,next*gap+30);s+=7){c.at(s,o);list.push([o.x,o.z])}return list},
      get elapsed(){return time+penalty},
      get bar(){return {label:race.laps>1?`第 ${Math.min(race.laps,Math.floor(Math.max(0,progress)/c.length)+1)}/${race.laps} 圈`:'赛程',value:Math.max(0,progress)/total,color:'#f0b341'}},
      update(t,dt,speed){
        if(phase==='wait'){
          if(versus.go())phase='count'
          else if(!called){called=true;kit.call('等好友到场…','',8)}
        }
        if(phase==='count'){
          timer-=dt
          const n=Math.ceil(timer-.6)
          if(n<spoken&&n>=1){spoken=n;kit.call(String(n),race.text);ui.chime(520,.16,.1)}
          if(timer<=.6){phase='run';state.hold=false;kit.call('出发！','',.9);ui.chime(1040,.4,.12)}
        }else if(phase==='run')time+=dt
        const {pos}=state
        if(phase==='run'){
          const found=c.locate(pos.x,pos.z,progress)
          if(found.off<24)progress=found.s
          if(found.off>70||state.mode==='walk'&&speed<.1)wrong+=dt;else wrong=Math.max(0,wrong-dt*2)
          if(progress<last-1.5&&speed>2){wrong+=dt*1.5}
          last=progress
          if(wrong>7){wrong=0;c.at((next-1)*gap+2,o);kit.place(o.x,o.z,o.yaw);api.changeMode(race.mode);progress=(next-1)*gap+2;penalty+=5;kit.call('回到赛道','加时 5 秒',1.3)}
          // Wedged between a wall and a tree: back onto the road, no penalty beyond the lost time.
          still=speed<.7?still+dt:0
          if(still>3.5){still=0;c.at(progress,o);kit.place(o.x,o.z,o.yaw);api.changeMode(race.mode);state.run=true;kit.call('回到赛道','',.8)}
          c.at(next*gap,o)
          if(progress>=next*gap-3.5&&Math.hypot(pos.x-o.x,pos.z-o.z)<13){
            next++;ui.chime(880,.12,.09);ui.chime(1175,.14,.08)
            if(next>marks*race.laps)return finish()
            showGates()
          }else if(progress>next*gap+16){progress=next*gap+16;kit.call('漏了检查点','回头穿过拱门',1)}
        }
        rivals(t,dt)
        if(versus){versus.report(progress);bumps()}
        const now=order()
        if(now!==place){if(phase==='run'&&time>2)ui.chime(now<place?1180:440,.14,.07);place=now}
      },
      prompt:()=>null,
      damage(type){if(type==='person'&&phase==='run'){penalty+=3;kit.call('+3 秒','撞到同学',1)}},
      caught(){end();versus?.leave();ui.notice('比赛中止：被保安拦下了。')},
      cancel(){end();versus?.leave();ui.notice('已退出比赛。')},
      // The others are home and the time for stragglers has run out.
      timeUp(){end()}}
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
        if(phase==='run'){
          const ahead=Math.max(c.curve(r.s+r.v*.55),c.curve(r.s+r.v*.95),c.curve(r.s+3))
          // Keep the field together: a little slower in front, a little quicker behind.
          const gapNow=r.s-progress,rubber=1-Math.max(-.055,Math.min(.07,gapNow/900))
          const limit=Math.min(top*r.skill*rubber*(1+.025*Math.sin(t*.7+r.wave)),Math.sqrt((race.mode==='car'?9.4:7.2)/Math.max(ahead,.0009))*(.86+.16*r.skill))
          r.v+=Math.max(-9*dt,Math.min(accel*.92*dt*(1.2-.55*(r.v/top)**2),limit-r.v))
          if(r.done!=null)r.v=Math.max(0,r.v-6*dt)
        }
        for(const q of field)if(q!==r){const d=q.s-r.s;if(d>0&&d<7&&Math.abs(q.lane-r.lane)<1.4)r.want=q.lane>0?-lane:lane}
        c.at(r.s,o)
        const dx=pos.x-o.x,dz=pos.z-o.z,along=dx*Math.sin(o.yaw)-dz*Math.cos(o.yaw),across=dx*Math.cos(o.yaw)+dz*Math.sin(o.yaw)
        // Overtake the player on the free side instead of driving through.
        if(along>0&&along<9&&r.v>state.speed*.92&&Math.abs(across-r.lane)<1.9)r.want=across>0?-lane:lane
        const wide=race.mode==='car'?1.72:.86,long=race.mode==='car'?3.5:1.8
        if(Math.abs(along)<long&&Math.abs(across-r.lane)<wide&&state.mode!=='walk'){
          const s=Math.sign(across-r.lane)||1
          r.push-=s*2.6;r.v*=.965;kit.bump(.93)
          kit.shove(Math.cos(o.yaw)*s,Math.sin(o.yaw)*s,(wide-Math.abs(across-r.lane))*.6)
        }
        r.push*=Math.exp(-3.4*dt)
        r.lane+=Math.max(-2.1*dt,Math.min(2.1*dt,r.want-r.lane))+r.push*dt
        r.lane=Math.max(-3.1,Math.min(3.1,r.lane))
        r.s+=r.v*dt
        if(r.done==null&&r.s>=total)r.done=time
        c.at(r.s,o)
        const {root}=r.model,x=o.x+Math.cos(o.yaw)*r.lane,z=o.z+Math.sin(o.yaw)*r.lane
        const turn=Math.atan2(Math.sin(-o.yaw-root.rotation.y),Math.cos(-o.yaw-root.rotation.y))
        root.position.set(x,ground(x,z),z);Object.assign(r.hull,{x,y:root.position.y,z,speed:r.v,vx:Math.sin(o.yaw)*r.v,vz:-Math.cos(o.yaw)*r.v});root.rotation.y=phase==='run'?root.rotation.y+turn*(1-Math.exp(-7*dt)):-o.yaw
        const range=Math.hypot(x-pos.x,z-pos.z);root.visible=range<170&&(r.done==null||r.v>.3)
        // Turning left raises the yaw of the car, as it does for the player.
        r.model.pose(r.s,t,range,turn*3.2)
        if(r.model.frame)r.model.frame.rotation.z=T.MathUtils.clamp(turn*r.v*.09,-.32,.32)
      }
    }
    function end(){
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
      const result=time+penalty,finished=field.map(r=>({name:r.name,time:r.done??time+Math.max(.6,(total-r.s)/Math.max(6,r.v))}))
      const table=[...finished,{name:'你',time:result,me:true}].sort((a,b)=>a.time-b.time),rank=table.findIndex(r=>r.me)+1
      const fresh=book.add(race.id,result,rank),prize=race.prize[rank-1]??0
      if(prize)kit.account.earn(`${race.name} · 第 ${rank} 名`,prize)
      memory.set('race:runs',(memory.get('race:runs')||0)+1);if(rank===1)memory.set('race:wins',(memory.get('race:wins')||0)+1)
      end();ui.chime(rank===1?1319:784,.5,.12);if(rank===1)kit.celebrate()
      ui.panel('race','Trophy',race.name,`<p class="speech">${rank===1?'冲线第一！':rank===2?'就差一点点，第二名。':rank===3?'站上领奖台了，不过……':'这回没进前三。'}</p>${rank>1?`<p class="mi-tease"><b>${table[0].name}</b>${raceTaunt(table[0].name,memory.get('race:runs'))}</p>`:''}
        <table class="mi-bill">${table.map((r,i)=>`<tr${r.me?' class="me"':''}><td>${i+1}. ${r.name}</td><td>${clockText(r.time)}</td></tr>`).join('')}${penalty?`<tr><td>含加时</td><td>${penalty} 秒</td></tr>`:''}<tr><th>奖金</th><th>¥${prize}</th></tr></table>
        ${fresh?`<p class="note">新的个人最好成绩：${clockText(result)}</p>`:''}<div class="foot">${ui.cmd('mi-stop','Check','结束')}${ui.cmd('mi-next','RotateCcw','再跑一次',true)}</div>`)
      document.querySelector('#overlay').className='compact'
      document.querySelector('#mi-stop').onclick=ui.close
      document.querySelector('#mi-next').onclick=()=>{ui.close();begin(race)}
      if(race.id==='ring'&&rank===1)kit.tell({from:'车队阿凯',icon:'Trophy',text:'可以啊。晚上十点以后敢不敢再来一圈？灯一开，才叫比赛。',action:'races',label:'看看赛事'},'race:night')
    }
    kit.begin(mission)
    return true
  }
  return {book,begin,open,why}
}
