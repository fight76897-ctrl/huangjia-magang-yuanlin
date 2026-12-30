import {Group,Ray,Vector3} from 'three'
import {deyue,ground} from '../../world/map/layout.js'
import {ambientPerson} from '../../actors/npc/named-actors.js'
import {gaitPhase} from '../../actors/animation/avatar-gait.js'
import {part} from '../../actors/avatar/avatar-mesh.js'
import {nextChapter} from '../../narrative/events/unsigned-orders.js'

const point=(x,z)=>({x,z})
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const atBridge=point(deyue.bounds.x,deyue.bounds.z)
const night=hour=>hour>=19||hour<6
const key=(i,field)=>`trail:${i}:${field}`
const relaySeconds=35
const locations=[
  [],[point(1.7,13.6),point(11.3,32)],
  [point(27,-99),point(27,-130),point(27,-165),point(26.5,-202)],
  [point(-24.9,-152),point(-25,-160),point(-25.7,-209)],
  [point(238.6,-344.1),atBridge],
  [point(33.5,-413),point(34,-428),point(34,-439)]
]
const stories=[
  ['红书签','Soup','去陶然轩取双皮奶。',''],
  ['空带盒','Radar','到北门内侧，查看旧失物卡。','空带盒上写着“早七点”。'],
  ['赶在哨声前','Trophy','到南方大道东侧，35 秒内依次通过三个标记。','场边的两声球响，接着是一声哨响。'],
  ['回头的排练员','Compass','到南方大道西侧，跟住橙衣排练员。她回头时停步。','排练员的拍号卡上圈出了第三个八拍。'],
  ['桥头空镜','Radar','站在清辉路一侧的得月桥头，朝桥心拍下桥面。','今天的桥已经拍下。去问谭穗，去年她站在哪里。'],
  ['推门的声音','ShieldCheck','19:00 至次日 06:00，在行政楼环湖步道避开巡逻，取回录音笔。','录音笔已收好。15:00 至 18:00 去秋实堂一栋五楼数字语音室找骆子言，雨天可到 21:00。']
]

// Journal reads never migrate saves, expose future clues or award unsigned:* flags.
export function trailInfo(index,memory){
  if(!Number.isInteger(index)||!stories[index])return null
  const [title,icon,brief,clue]=stories[index]
  const done=index===0||memory.get(key(index,'done'))===true
  const step=!done&&(index===1||index===5)&&memory.get(key(index,'step'))===1?1:0
  const hint=done&&clue?clue:step&&index===1?'沿北门巡逻道，找路边的蓝色带盒。':
    step?'夜里回到环湖步道中途标记，避开手电，取回录音笔。':brief
  return {index,title,icon,hint,clue:done?clue:'',step,done,nightOnly:index===5&&!done}
}

// Both the courier and the lens must be at the approach. Looking at the bridge
// from elsewhere (including a distant drone) is not the requested photograph.
export function bridgeInFrame(camera,pos){
  const [bank,center]=locations[4]
  if(!camera?.isPerspectiveCamera||!pos||distance(pos,bank)>5.5||Math.abs(pos.y-ground(pos.x,pos.z))>1.2)return false
  camera.updateWorldMatrix(true,false)
  const eye=camera.getWorldPosition(new Vector3()),height=eye.y-ground(eye.x,eye.z)
  if(distance(eye,bank)>10||height<.35||height>7)return false
  const forward=camera.getWorldDirection(new Vector3())
  const aim=new Vector3(center.x,ground(center.x,center.z)+.65,center.z)
  if(forward.dot(aim.clone().sub(eye).normalize())<.86)return false
  const inView=v=>{v.project(camera);return Math.abs(v.x)<=.94&&Math.abs(v.y)<=.92&&Math.abs(v.z)<=1}
  const [x,z]=deyue.points[0]
  return inView(aim)&&inView(new Vector3(x,ground(x,z)+.5,z))
}

// The rehearsal has two pauses. Its schedule is deterministic across frame rates.
export function rehearsalAt(seconds){
  const [,start,end]=locations[3],duration=34
  const turning=seconds>=10&&seconds<12||seconds>=23&&seconds<25
  const walked=seconds-Math.min(2,Math.max(0,seconds-10))-Math.min(2,Math.max(0,seconds-23))
  const u=Math.max(0,Math.min(1,walked/(duration-4)))
  return {x:start.x+(end.x-start.x)*u,z:start.z+(end.z-start.z)*u,turning,finished:seconds>=duration}
}

export function inPatrolSight(guard,pos,world){
  if(!guard?.root.visible||guard.down||guard.flight)return false
  const {position:p,rotation}=guard.root,dx=pos.x-p.x,dz=pos.z-p.z,d=Math.hypot(dx,dz)
  if(d>=11||Math.abs(p.y-pos.y)>1.6)return false
  if(d>1.8&&(-Math.sin(rotation.y)*dx-Math.cos(rotation.y)*dz)<Math.cos(1)*d)return false
  const ray=new Ray(new Vector3(p.x,p.y+1.35,p.z),new Vector3(dx,pos.y-p.y,dz).normalize())
  const wall=world?.rayIntersect?.(ray)
  return !wall||wall.distance>=d-.15
}

export {evidence as trailEvidence}
function evidence(scene,index,step,at){
  const paper=index===1&&!step,pen=index===5
  const root=new Group()
  root.name=pen?'TrailRecorder':paper?'TrailSlip':'TrailTapeCase'
  part(root,root.name,({block,line})=>{
    if(pen){
      block(0x254152,0,0,0,.16,.07,.36,.015)
      block(0x97d9c7,0,.04,-.055,.12,.012,.105)
      line(0xe85f41,[0,.037,.08],[0,.05,.08],.026,.026,10)
    }else{
      block(paper?0xfbf0cc:0x276494,0,0,0,.46,.055,.32,.015)
      block(paper?0xad5834:0xfbdfaa,0,.031,-.07,.36,.01,.05)
      for(const x of [-.09,.09])line(0x344755,[x,.03,.045],[x,.04,.045],.045,.045,14)
    }
  })
  root.position.set(at.x,ground(at.x,at.z)+.08,at.z);root.rotation.y=.35;scene.add(root)
  return root
}

export function orderTrails(kit){
  const {state,memory,ui,scene,api}=kit,info=index=>trailInfo(index,memory)
  let understudy
  function begin(index,onDone){
    const entry=info(index),job=kit.delivery?.job?.data
    if(!entry||typeof onDone!=='function'||!kit.available('订单插曲'))return false
    if(job&&(job.chapter!==index||!nextChapter(job.chapter,job.done)))return false
    if(entry.done)return onDone()!==false
    if(entry.nightOnly&&!night(state.hour)){
      ui.notice('19:00 至次日 06:00，去行政楼环湖步道取录音笔。');return false
    }
    if(index!==5&&kit.delivery?.story&&!kit.delivery.story()?.ready){ui.notice('收件人暂时不在，等下一次见面再来。');return false}
    const points=locations[index],{pos}=state
    let step=entry.step,phase='approach',closed=false,prop,actor,elapsed=0,risk=0,warning='',last,shot=false
    const localPath=[]
    const running=()=>phase==='active'
    const active=()=>!closed&&kit.mission()===mission
    const outdoors=()=>!state.inside&&!state.boat&&!state.swim&&!state.lookout&&!state.deck&&!state.ride&&!state.aerial
    const grounded=()=>outdoors()&&!state.air&&!state.fall&&!state.seat&&!state.rest&&!state.activity
    const near=(target,r)=>grounded()&&distance(pos,target)<=r&&Math.abs(pos.y-ground(target.x,target.z))<1.1
    const patrol=()=>kit.actors.find(p=>p.root.name==='NightPatrol2')
    function clearHint(){
      if(globalThis.document?.querySelector('#campusNotice')?.textContent===entry.hint)ui.clearNotice?.()
    }
    function end(){
      if(!active())return false
      closed=true;clearHint();prop?.removeFromParent();actor?.root.removeFromParent()
      if(index===2)kit.gates.hide()
      kit.clear(mission)
      return true
    }
    function complete(){
      if(!end())return
      memory.set(key(index,'done'),true)
      ui.sound?.(index===2?'whistle':'reward')
      if(index===5)kit.call('录音到手','15:00 至 18:00 · 秋实堂一栋五楼语音室',3)
      else if(index===2)kit.call('哨响！','三道门全部通过',1.6)
      onDone()
    }
    function fail(reason){
      if(!end())return
      if(kit.rules.wanted||state.activity||state.crowdFocus||state.paused||typeof document==='undefined'){
        ui.notice(reason+' 可从订单页重试。');return
      }
      const canRetry=index!==5||night(state.hour)
      ui.panel('order-trail','Flag',entry.title,`<p class="speech">${reason}</p><p class="note">${info(index).hint}</p>
        <div class="foot">${ui.cmd('trail-leave','Footprints','先逛逛')}${canRetry?ui.cmd('trail-retry','RotateCcw','再试一次',true):''}</div>`)
      document.querySelector('#overlay').className='compact'
      document.querySelector('#trail-leave').onclick=ui.close
      if(canRetry)document.querySelector('#trail-retry').onclick=e=>{
        if(!e.currentTarget.isConnected)return
        e.currentTarget.disabled=true;ui.close();begin(index,onDone)
      }
    }
    function checkpoint(){
      step=1;memory.set(key(index,'step'),1);ui.sound?.('confirm')
    }
    function placeGate(){
      const p=points[step]
      kit.gates.place(0,p.x,p.z,0,{text:['起点','第一拍','第二拍','终点 · 哨响'][step]})
    }
    function goal(){
      if(state.inside||shot||index===4&&state.crowdFocus)return null
      if(index===3&&actor)return actor.root.position
      return points[step]
    }
    function goalLabel(){
      if(state.inside)return '先回到室外'
      if(index===1)return step?'找蓝色带盒':'查看旧失物卡'
      if(index===2)return step?['','第一拍','第二拍','终点 · 哨响'][step]:'南方大道东侧起点'
      if(index===3)return !actor?'南方大道西侧':warning||'跟住橙衣排练员'
      if(index===4)return shot?'退出相机继续送餐':'得月桥 · 清辉路侧'
      return !running()?'夜巡集合点':warning||(step===1?'通过中途标记':'取回录音笔')
    }
    function bar(){
      if(index===2&&running())return {label:`已通过 ${step-1} / 3`,value:(step-1)/3,color:'#f7bf58'}
      if(index===3&&actor)return {label:`${Math.round(distance(pos,actor.root.position))} 米 · ${warning||'保持 5 至 14 米'}`,value:risk,color:'#ff8967'}
      if(index===5&&running())return {label:warning||'留意手电方向',value:risk,color:'#ff8967'}
      const text=['',step?'岗亭旁 · 蓝色带盒':'北门内侧 · 路边线索','35 秒 · 依次通过三道门','保持 5 至 14 米，回头时停步',
        warning||'朝桥心取景，拍下桥面','19:00 至次日 06:00'][index]
      return {label:state.mode!=='walk'&&index!==2?'先下车，再靠近':text,text:true}
    }
    function start(){
      if(index===5){
        if(!night(state.hour))return fail('天亮了，今晚再来。')
        if(!patrol()?.root.visible||state.quiet||state.crowdDensity===0){ui.notice('巡逻员不在视野内，请开启人群后再试。');return}
      }
      phase='active';last=pos.clone()
      if(index===2){step=1;placeGate();kit.call('出发！','35 秒内依次过门')}
      if(index===3){
        // Reuse one rig across retries. It is not a second named resident or a remote player.
        actor=understudy??=ambientPerson(scene,'TrailRehearsal',1,0xed782e)
        if(!actor.root.parent)scene.add(actor.root)
        actor.root.position.set(points[1].x,ground(points[1].x,points[1].z),points[1].z)
        actor.root.rotation.y=0;actor.root.visible=true;actor.phase=0;actor.floor=ground
        ui.notice('跟住小橙，保持 5 至 14 米，她回头时停步。')
      }
      if(index===5)step++
    }
    function prompt(){
      if(!active()||shot||state.crowdFocus||state.paused||state.mode!=='walk'&&index!==2)return null
      if(running()&&(index!==5||step!==2))return null
      const target=points[step],range=index===4?5.5:index===2?3.4:2.15
      if(!near(target,range))return null
      const label=['',step?'拾起蓝色带盒':'查看失物卡','开始计时','开始走位','拍下得月桥',running()?'取回录音笔':step?'从中途继续':'观察夜巡'][index]
      const icon=['','PackageOpen','Timer','Footprints','Camera','ScanEye'][index]
      const before=phase,mark=step
      return {label,icon,act(){
        if(!active()||shot||state.crowdFocus||state.paused||phase!==before||step!==mark||!near(target,range)||state.mode!=='walk'&&index!==2)return
        clearHint()
        if(index===1){
          if(step)return complete()
          checkpoint();prop.removeFromParent();prop=evidence(scene,index,step,points[step])
          return kit.call('失物卡','沿巡逻道，找路边的蓝色带盒。',2.8)
        }
        if(index===4){
          warning=''
          if(!api.photo?.())ui.notice('暂时不能拍照，站稳后再试。')
          return
        }
        if(index===5&&running()){
          if(!night(state.hour))return fail('天亮了，今晚再来。')
          const guard=patrol()
          if(!guard?.root.visible||guard.down||guard.flight||risk>0||inPatrolSight(guard,pos,kit.world)){
            ui.notice('等巡逻员走过、警觉消退再取。');return
          }
          return complete()
        }
        start()
      }}
    }
    function race(dt){
      elapsed+=dt
      if(elapsed>relaySeconds)return fail('哨声响了。再跑一次，这回从第一道门开始。')
      if(near(points[step],4)){
        if(step===3)return complete()
        kit.call(step===1?'第一拍':'第二拍',step===1?'继续往前':'下一道是终点',1)
        step++;placeGate();ui.sound?.('confirm')
      }
    }
    function tail(t,dt,moved){
      const pose=rehearsalAt(elapsed+=dt),{root}=actor,at=root.position
      const travel=distance(at,pose),range=distance(pos,pose)
      at.set(pose.x,ground(pose.x,pose.z),pose.z)
      root.rotation.y+=(Number(pose.turning)*Math.PI-root.rotation.y)*Math.min(1,dt*7)
      actor.speed=dt>0?travel/dt:0;actor.phase+=gaitPhase(travel,actor.speed)
      actor.pose(t,pose.turning?'listen':'walk',range,state.raining)
      const lost=range>14,close=range<5||pos.z<pose.z
      const seen=pose.turning&&moved>dt*.4
      warning=lost?'快跟上':close?'离得太近':pose.turning?'她回头了，停步':''
      risk=Math.max(0,risk+(lost?dt/3:close||seen?dt/1.45:-dt*1.4))
      if(risk>=1)return fail(lost?'小橙转过路口，跟丢了。':'小橙发现你了。她回头时，停下脚步。')
      if(pose.finished&&!lost&&!close)complete()
    }
    function sneak(dt){
      const guard=patrol()
      if(!guard?.root.visible||guard.down||guard.flight||state.quiet||state.crowdDensity===0){
        warning='等巡逻员到岗';return
      }
      const watched=inPatrolSight(guard,pos,kit.world)
      risk=Math.max(0,risk+(watched?dt/.95:-dt*1.3))
      warning=watched?'手电照过来了':risk?'等警觉消退':''
      if(risk>=1)return fail('手电照到了你的鞋尖。等巡逻员转身，再往前走。')
      if(step===1&&near(points[1],2.25)&&!watched){
        checkpoint();step=2
      }
    }
    function photo(camera){
      if(index!==4||!active()||shot||!grounded()||state.mode!=='walk')return false
      if(!bridgeInFrame(camera,pos)){
        warning='站在桥头，朝桥心和对岸拍';ui.notice('还差一点：站在清辉路一侧的桥头，把桥心和对岸都拍进来。')
        return false
      }
      // The camera owns its review and album controls. Hand off after it closes.
      shot=true;memory.set(key(index,'done'),true);ui.notice('桥面拍清楚了。退出相机后继续送餐。')
      return true
    }
    function update(t,dt){
      if(!active()||state.paused)return
      if(shot){
        if(!state.crowdFocus&&!globalThis.document?.body.classList.contains('photographing'))complete()
        return
      }
      if(index===5&&!night(state.hour))return fail('天亮了。已到的标记会保留，今晚再来。')
      if(prop)prop.visible=!state.inside&&distance(pos,prop.position)<65
      if(!running())return
      const moved=last.distanceTo(pos);last.copy(pos)
      if(!outdoors()||state.activity||moved>1.1+dt*25)return fail('离开了路线，请从标记处再试。')
      if(index!==2&&state.mode!=='walk')return fail('这一段需要步行。先下车，再试一次。')
      if(index===2)race(dt)
      if(index===3)tail(t,dt,moved)
      if(index===5)sneak(dt)
    }
    const mission={id:'order-trail',index,icon:entry.icon,title:entry.title,color:0xffc36b,
      // Keep the minimap pin but don't shine the mission column through the actor or the gates.
      get path(){const target=goal();return target&&(actor||index===2&&running()||distance(pos,target)<5)?localPath:null},
      get goal(){return goal()},get goalLabel(){return goalLabel()},get bar(){return bar()},
      get clock(){return index===2&&running()?Math.max(0,relaySeconds-elapsed):null},
      prompt,update,photo,cancel:end,caught:end}
    if(index===1)prop=evidence(scene,index,step,points[step])
    if(index===5)prop=evidence(scene,index,2,points[2])
    if(index===2)placeGate()
    kit.begin(mission);kit.phone.close()
    if(!near(points[step],5))ui.notice(entry.hint)
    return true
  }
  return {begin,info}
}
