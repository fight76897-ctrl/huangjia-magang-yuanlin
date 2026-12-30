// Orienteering on the campus as it stands: control flags at real corners, no
// painted line on the ground, only a needle, a clue and your own choice of way.
// Two courses are run in order, one is a hunt for points against the clock.
import * as T from 'three'
import {Capsule} from 'three/addons/math/Capsule.js'
import {ground,canStep,trackPoint} from '../../world/map/layout.js'
import {routeBetween} from '../../world/map/routes.js'
import {gaitPhase} from '../../actors/animation/avatar-gait.js'
import {gaitSpeeds} from '../../physics/movement/motion.js'
import {modelFor} from '../../actors/npc/named-actors.js'
import {profiles} from '../../narrative/characters/named-profiles.js'
import {torch} from '../../actors/npc/torch.js'
import {taunt} from '../../narrative/events/taunts.js'

const [sx,sz]=trackPoint(-57,3.1)
export const courses=[
  {id:'east',name:'东区短线',prize:[120,50,20],start:[sx,sz],rivals:[['黄子轩',.90],['欧阳',.83],['小邱',.70]],
    text:'六个点，按顺序打。绕过楼，还是从草地斜穿？自己选。',
    points:[[461,-157,'听得见发球的声音，却在球场外面'],[437,-262,'篮球架背后，投丢的球都滚到这里'],[449,-428,'云吞面的香味从这扇门飘出来'],[338,-420,'下午茶开得最早的那栋，西边的墙角'],[381,-508,'蛋挞常蹲的门口，再往东几步'],[470,-318,'回程别走原路，中间那片空地有一个']]},
  {id:'hunt',name:'环湖积分赛',prize:[200,90,30],limit:300,start:[-4.9,-334],rivals:[['黄子轩',.86],['夜跑阿飞',.90],['许多多',.72]],
    text:'五分钟内自由打点，越远分越高。超时每秒扣两分，记得回来。',
    points:[[5.6,-470,'紫荆开得最满的圆坛',10],[-28,-512,'图书馆西侧，还书箱旁边',20],[64,-300,'春华堂的下课铃在头顶',10],[-96,-262,'秋实堂东边的路口',20],[-238,-268,'解剖楼外，走路会不自觉放轻',30],[146,-356,'长椅上总有两个人的那座亭子',20],[178,-489,'抬头是塔，低头是水',30],[196,-60,'车最多、人最少的广场',30],[7,-222,'大道正中，两排树最整齐的地方',10],[88,-420,'湖边第一阵风吹到的地方',20]]},
  {id:'night',name:'夜间定向',night:true,prize:[260,120,40],start:[sx,sz],rivals:[['夜跑阿飞',.95],['黄子轩',.89],['老白',.74]],
    text:'晚上七点后开放。只有手电和点标上的反光，保安看见会照你一下。',
    points:[[419,-300,'白天很吵，晚上只剩虫声'],[340,-402,'食堂后厨的灯，最后一个熄'],[404,-520,'宿舍楼之间，有人在晾衣服'],[452,-448,'宵夜的队伍排到这里'],[478,-344,'球场的灯照不到的一角'],[466,-196,'网球场的铁网在风里响'],[438,-92,'综合馆门前最后一级台阶']]}
]
const key='smu:orient:1'
export function orientRecords(storage){
  const data={}
  try{storage??=localStorage;const saved=JSON.parse(storage.getItem(key))
    for(const c of courses){const v=saved?.[c.id];data[c.id]={best:Number.isFinite(v?.best)&&v.best>0?v.best:null,place:[1,2,3,4].includes(v?.place)?v.place:null,wins:Number.isSafeInteger(v?.wins)&&v.wins>0?v.wins:0}}
  }catch{}
  for(const c of courses)data[c.id]??={best:null,place:null,wins:0}
  return {data,add(c,value,place){
    const r=data[c.id],fresh=r.best==null||(c.limit?value>r.best:value<r.best);if(fresh)r.best=value
    r.place=Math.min(r.place??4,place);if(place===1)r.wins++
    try{storage?.setItem(key,JSON.stringify(data))}catch{}
    return fresh
  }}
}
export function polyline(points){
  const d=[0];for(let i=1;i<points.length;i++)d.push(d[i-1]+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]))
  return {length:d.at(-1),at(s){
    s=Math.max(0,Math.min(d.at(-1),s));let i=1;while(i<d.length-1&&d[i]<s)i++
    const a=points[i-1],b=points[i]??a,u=(s-d[i-1])/((d[i]-d[i-1])||1)
    return {x:a[0]+(b[0]-a[0])*u,z:a[1]+(b[1]-a[1])*u,yaw:Math.atan2(b[0]-a[0],a[1]-b[1])}
  }}
}
// Best order for the points hunt: nearest value per metre while there is time to get back.
export function plan(points,start,speed,limit,dist){
  const left=points.map((p,i)=>i),order=[];let at=start,time=0
  for(;;){
    let best=null
    for(const i of left){
      const go=dist(at,points[i])/speed,home=dist(points[i],start)/speed
      if(time+go+home+4>limit)continue
      const worth=points[i][3]/(go+6);if(!best||worth>best.worth)best={i,go,worth}
    }
    if(!best)return order
    order.push(best.i);time+=best.go;at=points[best.i];left.splice(left.indexOf(best.i),1)
  }
}

function flagMesh(){
  // The usual lantern: three square sides, white above, orange below the diagonal.
  const pos=[],color=[],h=.36,r=.21,o=new T.Color(0xff6a1a),w=new T.Color(0xfdfcf6)
  for(let i=0;i<3;i++){
    const a=i*2*Math.PI/3,b=a+2*Math.PI/3,A=[Math.sin(a)*r,Math.cos(a)*r],B=[Math.sin(b)*r,Math.cos(b)*r]
    const tri=(c,...v)=>{for(const [p,y] of v){pos.push(p[0],y,p[1]);color.push(c.r,c.g,c.b)}}
    tri(w,[A,h],[B,h],[A,0]);tri(o,[B,h],[B,0],[A,0])
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(color,3));g.computeVertexNormals();return g
}
function plate(text){
  const c=document.createElement('canvas');c.width=c.height=96;const g=c.getContext('2d')
  g.fillStyle='#fff';g.beginPath();g.arc(48,48,44,0,7);g.fill();g.strokeStyle='#c8431b';g.lineWidth=7;g.stroke()
  g.fillStyle='#8f2f12';g.font='bold 46px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(text,48,51)
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;return map
}

export function orienteering(kit){
  const {scene,state,ui,memory,api,world}=kit,book=orientRecords(),cap=new Capsule(new T.Vector3(),new T.Vector3(),.42)
  const open=c=>!c.night||state.hour>=19||state.hour<5
  const free=(x,z)=>{const y=ground(x,z);cap.start.set(x,y+.46,z);cap.end.set(x,y+1.5,z);return canStep(x,z,x,z)&&!world?.capsuleIntersect(cap)}
  // Nearest open spot on the untouched map that a runner can reach.
  function snap(x,z,from){
    for(let r=0;r<16;r+=.8)for(let i=0;i<(r?14:1);i++){
      const u=x+Math.cos(i*.449)*r,v=z+Math.sin(i*.449)*r
      if(!free(u,v)||!free(u+.9,v)||!free(u,v+.9))continue
      if(!from)return [u,v]
      const way=routeBetween(from,[u,v]);if(way.length>1)return [u,v]
    }
    return null
  }
  const laid=new Map()
  function lay(c){
    if(laid.has(c.id))return laid.get(c.id)
    const start=snap(...c.start)??c.start,list=[]
    for(const [x,z,clue,value] of c.points){const at=snap(x,z,start);if(at)list.push([...at,clue,value])}
    const out={start,list};laid.set(c.id,out);return out
  }
  function begin(c,{onEnd}={}){
    if(!open(c))return ui.notice('夜间定向晚上七点到凌晨五点开放。')
    if(!kit.available('定向越野'))return
    kit.phone.close()
    const {start,list}=lay(c),hunt=!!c.limit,group=new T.Group();group.name='OrienteeringCourse';scene.add(group)
    const post=new T.CylinderGeometry(.018,.018,1.35,8),steel=new T.MeshStandardMaterial({color:0x4b5257,roughness:.6}),cloth=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.8,emissive:0x6a2c10,emissiveIntensity:c.night?.9:.12}),shape=flagMesh()
    const pillar=new T.CylinderGeometry(.28,.28,26,14,1,true).translate(0,13,0),glow=new T.MeshBasicMaterial({color:0xff8a3c,transparent:true,opacity:.17,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,fog:false})
    const flags=list.map(([x,z],i)=>{
      const root=new T.Group();root.position.set(x,ground(x,z),z)
      const p=new T.Mesh(post,steel);p.position.y=.675;const f=new T.Mesh(shape,cloth);f.position.y=.86;f.castShadow=true
      const box=new T.Mesh(new T.BoxGeometry(.11,.05,.07),new T.MeshStandardMaterial({color:0xd3202b}));box.position.y=1.37
      const sign=new T.Sprite(new T.SpriteMaterial({map:plate(hunt?String(list[i][3]):String(i+1)),depthWrite:false}));sign.position.y=1.78;sign.scale.setScalar(.42)
      const beam=new T.Mesh(pillar,glow);root.add(p,f,box,sign,beam);group.add(root)
      return {root,sign,beam,box,done:false}
    })
    const travelled=new Map(),leg=(a,b)=>{const k=a.slice(0,2).join()+'|'+b.slice(0,2).join();if(!travelled.has(k)){const way=routeBetween(a.slice(0,2),b.slice(0,2));travelled.set(k,way.length>1?way:[a.slice(0,2),b.slice(0,2)])}return travelled.get(k)}
    const far=(a,b)=>{const w=leg(a,b);let s=0;for(let i=1;i<w.length;i++)s+=Math.hypot(w[i][0]-w[i-1][0],w[i][1]-w[i-1][1]);return s}
    const pace=gaitSpeeds.sprint
    const field=c.rivals.map(([name,skill],i)=>{
      const v=pace*skill*(1+Math.min(.05,book.data[c.id].wins*.012))
      const order=hunt?plan(list,start,v*.94,c.limit,far):list.map((p,k)=>k)
      const stops=[start,...order.map(k=>list[k]),start],points=[start.slice(0,2)],marks=[]
      let total=0
      for(let k=1;k<stops.length;k++){const w=leg(stops[k-1],stops[k]);points.push(...w.slice(1));total+=far(stops[k-1],stops[k]);marks.push([total,k<=order.length?order[k-1]:-1])}
      // The people themselves, with whatever they never put down.
      const profile=profiles.find(p=>p.name===name),{appearance:a,height}=profile,k=height/1.76,npc={root:new T.Group(),profile,phase:i,seed:i*.7,speed:0,range:0}
      npc.root.name='Orienteer';npc.root.scale.set(k*a.build,k,k*a.build);scene.add(npc.root);npc.model=modelFor(npc);npc.busy=name==='欧阳'?'read':name==='小邱'?'snack':name==='老白'?'tea':'jog'
      return {name,v,line:polyline(points),marks,npc,s:-1.4-i*1.3,next:0,rest:0,score:0,done:null,phase:i,side:(i-1)*.7,speed:0}
    })
    const crowd=state.crowdDensity,twins=kit.named.people.filter(p=>field.some(r=>r.name===p.profile.name))
    for(const p of twins)p.away=true
    api.changeMode('walk')
    const first=list[0],yaw=Math.atan2(first[0]-start[0],start[1]-first[1])
    api.travel({x:start[0]-Math.sin(yaw)*2.2+Math.cos(yaw)*1.4,z:start[1]+Math.cos(yaw)*2.2+Math.sin(yaw)*1.4,yaw,pitch:.12,field:true})
    state.crowdDensity=Math.min(crowd,.5);state.hold=true;state.run=true
    const lamp=c.night?torch(scene,'OrienteerTorch'):null
    let phase='count',timer=3.6,time=0,next=0,score=0,got=0,spoken=4,place=field.length+1,focus=null,rush=0
    const target=()=>hunt?(focus!=null&&!flags[focus].done?focus:null):next<list.length?next:null
    const home=()=>hunt?target()==null:next>=list.length
    function choose(step=1){
      const left=list.map((p,i)=>i).filter(i=>!flags[i].done);if(!left.length){focus=null;return}
      const by=i=>Math.atan2(list[i][0]-state.pos.x,state.pos.z-list[i][1]);left.sort((a,b)=>by(a)-by(b))
      const k=left.indexOf(focus);focus=k<0?left.sort((a,b)=>Math.hypot(list[a][0]-state.pos.x,list[a][1]-state.pos.z)-Math.hypot(list[b][0]-state.pos.x,list[b][1]-state.pos.z))[0]:left[(k+step+left.length)%left.length]
      kit.call(`${list[focus][3]} 分点`,list[focus][2],2.2)
    }
    function show(){flags.forEach((f,i)=>{f.beam.visible=!f.done&&(hunt||i===next);f.sign.material.opacity=f.done?.35:1;f.box.material.color.setHex(f.done?0x2fae6a:0xd3202b)})}
    show()
    const mission={id:'orient',icon:'Compass',title:c.name,color:0xff8a3c,foot:true,
      get pace(){return rush>0?1.18:1},
      get goal(){const i=target(),p=i==null?start:list[i];return {x:p[0],z:p[1]}},
      // No line on the ground: finding the way is the sport.
      get path(){return []},
      get goalLabel(){const i=target();return i==null?'终点':hunt?`${list[i][3]} 分点 · ${kit.touch()?'点这里换点':'R 换点'}`:`${i+1} 号点`},
      get elapsed(){return hunt?undefined:time},get clock(){return hunt?Math.max(0,c.limit-time):undefined},
      get bar(){return hunt?{label:`${score} 分 · 打了 ${got} 个`,text:true}:{label:`第 ${place} / ${field.length+1} 名 · ${list[Math.min(next,list.length-1)][2]}`,text:true}},
      tap(){if(hunt)choose()},
      key(code){if(hunt&&code==='KeyR'){choose();return true}return false},
      update(t,dt,speed){
        if(phase==='count'){
          timer-=dt;const n=Math.ceil(timer-.6)
          if(n<spoken&&n>=1){spoken=n;kit.call(String(n),c.text);ui.chime(520,.16,.1)}
          if(timer<=.6){phase='run';state.hold=false;kit.call('出发！',hunt?'先选一个点':list[0][2],2);ui.chime(1040,.4,.12);if(hunt)choose()}
        }else time+=dt
        rush=Math.max(0,rush-dt)
        const {pos}=state
        if(phase==='run'){
          for(const [i,f] of flags.entries()){
            if(f.done||!hunt&&i!==next)continue
            if(Math.hypot(list[i][0]-pos.x,list[i][1]-pos.z)>2.3)continue
            f.done=true;got++;score+=list[i][3]??0;next=hunt?next:next+1;rush=3.2
            ui.chime(1568,.1,.1);ui.chime(1568,.1,.1);kit.pop(list[i][0],f.root.position.y+1.2,list[i][1],[0xff8a3c,0xffffff,0x2fae6a])
            if(hunt){focus=null;if(flags.some(f=>!f.done)&&time<c.limit-8)choose();kit.call(`+${list[i][3]} 分`,'点标给了口气，冲三秒',1.4)}
            else kit.call(`打卡 ${next}/${list.length}`,next<list.length?list[next][2]:'最后一段，冲刺回起点！',2.4)
            show()
          }
          if(home()&&Math.hypot(start[0]-pos.x,start[1]-pos.z)<3&&(!hunt||got>0))return finish()
          if(hunt&&time>=c.limit&&time-dt<c.limit)kit.call('时间到','每晚一秒扣两分，快回起点',2.4)
          if(hunt&&time>c.limit+45)return finish()
        }
        runners(t,dt)
        if(!hunt){
          const mine=progress();place=1+field.filter(r=>r.done!=null||r.next>next||r.next===next&&r.marks[r.next]&&r.marks[r.next][0]-r.s<mine).length
        }
        lamp?.update(t,dt,{root:kit.hero.root,seed:0,range:99},ground)
      },
      prompt:()=>null,damage(){},
      caught(){end();ui.notice('定向中止：先处理保安那边。')},
      cancel(){end();ui.notice('已退出定向越野。')}}
    const progress=()=>{const i=target(),p=i==null?start:list[i];return Math.hypot(p[0]-state.pos.x,p[1]-state.pos.z)*1.18}
    function runners(t,dt){
      for(const [k,r] of field.entries()){
        let v=0
        if(phase==='run'&&r.done==null&&r.rest<=0){
          // Nerves and hills: nobody runs a perfectly even race.
          v=r.v*(1+.05*Math.sin(t*.31+k*2))*(hunt?1:1-Math.max(-.05,Math.min(.06,(r.next-next)*.03)))
          r.s+=v*dt
          const m=r.marks[r.next]
          if(m&&r.s>=m[0]){r.next++;if(m[1]>=0){r.score+=list[m[1]][3]??0;r.rest=.9}else{r.done=time;r.score-=Math.max(0,Math.ceil(time-(c.limit??1e9)))*2}}
        }else if(r.rest>0)r.rest-=dt
        r.speed+=(v-r.speed)*(1-Math.exp(-7*dt))
        const at=r.line.at(Math.max(0,r.s)),{root}=r.npc
        const off=r.side*Math.min(1,.4+Math.abs(r.s)*.1),back=Math.min(0,r.s),x=at.x+Math.cos(at.yaw)*off-Math.sin(at.yaw)*-back,z=at.z+Math.sin(at.yaw)*off+Math.cos(at.yaw)*-back
        const turn=Math.atan2(Math.sin(-at.yaw-root.rotation.y),Math.cos(-at.yaw-root.rotation.y))
        root.rotation.y=phase==='count'?-at.yaw:root.rotation.y+turn*(1-Math.exp(-8*dt));root.position.set(x,ground(x,z),z)
        root.visible=Math.hypot(x-state.pos.x,z-state.pos.z)<120&&!(r.done!=null&&time-r.done>6)
        r.phase+=gaitPhase(r.speed*dt,r.speed)
        if(root.visible){Object.assign(r.npc,{phase:r.phase,speed:r.speed,range:Math.hypot(x-state.pos.x,z-state.pos.z)});r.npc.model?.update(t,r.npc.busy,false)}
      }
    }
    function end(){
      state.hold=state.run=false;state.crowdDensity=crowd;for(const p of twins)p.away=false
      for(const r of field)r.npc.root.removeFromParent()
      lamp?.hide();lamp?.lamp.removeFromParent();lamp?.pool.removeFromParent()
      group.removeFromParent();for(const f of flags){f.sign.material.map.dispose();f.sign.material.dispose();f.box.material.dispose()}
      kit.clear(mission)
    }
    function finish(){
      const late=hunt?Math.max(0,Math.ceil(time-c.limit)):0,mine=hunt?Math.max(0,score-late*2):time
      const table=[...field.map(r=>({name:r.name,value:hunt?r.score+(r.done==null?0:0):r.done??time+Math.max(1.2,(r.line.length-r.s)/r.v)})),{name:'你',value:mine,me:true}].sort((a,b)=>hunt?b.value-a.value:a.value-b.value)
      const rank=table.findIndex(r=>r.me)+1,won=rank===1,fresh=book.add(c,mine,rank),prize=c.prize[rank-1]??0,text=v=>hunt?v+' 分':`${Math.floor(v/60)}:${(v%60).toFixed(1).padStart(4,'0')}`
      if(prize)kit.account.earn(`${c.name} · 第 ${rank} 名`,prize)
      // The club event keeps its own record in the diary.
      const count=id=>memory.get('clubTrail'+id)||0,points=hunt?mine:Math.max(10,Math.round(400-time))
      memory.set('clubTrail',points);memory.set('clubTrailPlays',count('Plays')+1);if(won)memory.set('clubTrailWins',count('Wins')+1);else memory.set('clubTrailLosses',count('Losses')+1)
      memory.set('clubTrailBest',Math.max(points,count('Best')))
      state.progress?.award('trail',{won})
      let gift=''
      if(won&&!kit.gear.data.owned.shoes){kit.gear.add('shoes');gift='黄子轩把一双定向跑鞋塞给你：步行和跑步快 8%，已经穿上了。'}
      else if(won&&c.night&&!kit.gear.data.owned.torch){kit.gear.add('torch');gift='夜跑阿飞把头灯送给你：晚上自动亮起。'}
      else if(won){kit.gear.add('coffee');gift='奖品：一杯冰美式，喝了能多跑一阵。'}
      end();ui.chime(won?1319:784,.5,.12);if(won)kit.celebrate();onEnd?.({kind:'clubTrail',won,score:points})
      const loser=!won&&taunt('clubTrail',count('Losses'))
      ui.panel('orient','Flag',c.name,`<p class="speech">${won?'第一个冲过终点！':hunt?`打了 ${got} 个点，${mine} 分${late?`（迟到扣 ${late*2} 分）`:''}。`:`第 ${rank} 名完赛。`}</p>${loser?`<p class="mi-tease"><b>${table[0].name}</b>${loser}</p>`:''}
        <table class="mi-bill">${table.map((r,i)=>`<tr${r.me?' class="me"':''}><td>${i+1}. ${r.name}</td><td>${text(r.value)}</td></tr>`).join('')}<tr><th>奖金</th><th>¥${prize}</th></tr></table>
        ${gift?`<p class="note">${gift}</p>`:''}${fresh?`<p class="note">新的个人最好成绩：${text(mine)}</p>`:''}<div class="foot">${ui.cmd('mi-stop','Check','收好指北针')}${ui.cmd('mi-next','RotateCcw','再跑一次',true)}</div>`)
      document.querySelector('#overlay').className='compact'
      document.querySelector('#mi-stop').onclick=ui.close
      document.querySelector('#mi-next').onclick=()=>{ui.close();begin(c,{onEnd})}
      if(c.id==='east'&&won)kit.tell({from:'黄子轩',icon:'Compass',text:'短线你拿下了。环湖积分赛敢来吗？五分钟，自己排路线，那才叫动脑子。',action:'races',label:'看看赛事'},'orient:hunt')
    }
    mission.debug={list,start,field,flags,get next(){return next},get score(){return score}}
    kit.begin(mission)
  }
  return {begin,open,book,courses,lay}
}
