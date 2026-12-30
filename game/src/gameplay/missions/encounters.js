// Small things that happen to you on the way somewhere. One at a time, only
// while walking outdoors with nothing else going on, and never twice in a row.
import {standTall} from '../../actors/wardrobe/stature.js'
import * as T from 'three'
import {ground,canStep} from '../../world/map/layout.js'
import {gaitPhase} from '../../actors/animation/avatar-gait.js'
import {modelFor} from '../../actors/npc/named-actors.js'
import {stranger} from '../../actors/npc/campus-couples.js'
import {streetEvents,streetIds} from './street-events.js'

export const landmarks=[['图书馆',6,-493],['行政楼',3,-378],['春华堂',60,-277],['秋实堂',-99,-286],['综合馆',432,-37],['如意坊',447,-435],['陶然轩',351,-425],['凌云塔',174,-503],['北大门',2,4],['春草园',374,-505],['田径场',560,-211]]
// Which way a place lies for somebody looking along `yaw`.
export function side(yaw,dx,dz){
  const a=Math.atan2(dx,-dz)-yaw,b=Math.atan2(Math.sin(a),Math.cos(a))
  return Math.abs(b)<Math.PI/4?'前面':Math.abs(b)>Math.PI*3/4?'后面':b>0?'右手边':'左手边'
}
const asks=[
  {id:'way',text:(who,place)=>`“${who}，打扰一下！${place}往哪边走？我导航转了三圈，它自己都晕了。”`},
  {id:'arm',text:who=>`“${who}，能借你胳膊练个量血压吗？明天技能考试，我室友已经被我勒出印子了。”`,choices:[['伸出胳膊',{pay:12,say:'“一百一八、七十六，教科书级别！太谢谢了，这杯豆浆钱你拿着。”'}],['“我怕疼。”',{say:'“懂了，白大衣高血压。那我再去找室友。”'}]]},
  {id:'card',text:()=>'地上躺着一张饭卡，照片上的人笑得很灿烂，余额 ¥53.20。',thing:true,choices:[['交给失主',{pay:20,say:'失主从食堂一路跑过来，喘着说：“救命恩人！里面是我这周的叉烧饭。”硬塞给你 ¥20。'}],['先去刷一顿',{fine:15,say:'刚拐弯，广播就响了：“请捡到饭卡的同学……监控很清楚。”你把卡送了回去，还赔了一瓶水。'}]]},
  {id:'quiz',text:who=>`“${who}，校园街访！一句话形容你的专业。答得好有奖。”`,choices:[['“头发换绩点。”',{pay:15,say:'“太真实了！这条能上热门。”'}],['“学不死，就往死里学。”',{pay:15,say:'摄像的同学笑得镜头都在抖。'}],['“还行吧。”',{say:'“好的……谢谢。下一位！”'}]]},
  {id:'feed',text:()=>'一只橘猫坐在路中间，挡住去路，盯着你的口袋。',thing:true,choices:[['给它一根火腿肠 · ¥3',{cost:3,say:'它吃完，蹭了蹭你的裤脚，留下一撮毛当收据。'}],['“我也没吃呢。”',{say:'它翻了个白眼。真的翻了。'}]]},
  {id:'petition',text:who=>`“${who}，签个名吧！我们联名申请把早八改成早十。”`,choices:[['签！签两遍！',{say:'名单上第一个名字是毕老师。你揉了揉眼睛，真的是。',pay:0}],['“早八使人清醒。”',{say:'全场安静了三秒。有人小声说：“欧阳派来的吧。”'}]]}
]
const mornings={id:'eight',place:['春华堂一栋',59,-249]}

export function encounters(kit){
  const {scene,state,ui,memory,account}=kit
  const events=streetEvents(kit)
  let wait=70+Math.random()*50,last='',actor=null,eight=-1
  const title=()=>kit.hero.female??state.memory.get('female')?'学姐':'学长'
  const idle=()=>state.mode==='walk'&&!state.inside&&!state.aerial&&!state.photo&&!state.quiet&&!kit.phone.shown&&kit.available('街头事件',true)
  function leave(){if(actor)actor.off=true}
  function talk(e,extra){
    state.paused=true
    const who=title(),place=e.id==='way'?extra:null
    let choices=e.choices
    if(place){
      const right=side(state.yaw,place[1]-state.pos.x,place[2]-state.pos.z)
      choices=['前面','右手边','后面','左手边'].map(way=>[way,way===right?{pay:10,say:`“谢谢${who}！”走出十步又跑回来，塞给你一颗大白兔和 ¥10。`}:{say:`对方朝${way}走了。五分钟后，你收到校园墙推送：“谁把新生指到湖边去了？”（其实在${right}。）`}])
    }
    ui.panel('encounter',e.thing?'Footprints':'Hand',e.thing?'路上':'路过的同学',`<p class="speech">${e.text(who,place?.[0])}</p><div class="foot">${choices.map(([label],i)=>ui.cmd('en-'+i,'ChevronRight',label,!i)).join('')}</div>`)
    document.querySelector('#overlay').className='compact'
    choices.forEach(([,r],i)=>{document.querySelector('#en-'+i).onclick=()=>{
      if(r.cost&&!account.spend('路上 · 火腿肠',r.cost))return ui.notice('口袋里连三块钱都没有。')
      if(r.pay)account.earn('路上的小事',r.pay);if(r.fine)account.spend('赔一瓶水',Math.min(r.fine,account.total()))
      memory.set('met:'+e.id,(memory.get('met:'+e.id)||0)+1);ui.close();ui.notice(r.say);ui.chime(r.pay?1047:520,.15,.07);leave()
    }})
  }
  // Somebody comes up to you from ahead, or something lies on the path.
  function appear(e){
    for(let i=0;i<9;i++){
      const a=state.yaw+(i%2?-1:1)*Math.ceil(i/2)*.3,d=e.thing?5:13,x=state.pos.x+Math.sin(a)*d,z=state.pos.z-Math.cos(a)*d
      let clear=true;for(let u=0;u<1&&clear;u+=.08)clear=canStep(state.pos.x+(x-state.pos.x)*u,state.pos.z+(z-state.pos.z)*u,state.pos.x+(x-state.pos.x)*(u+.08),state.pos.z+(z-state.pos.z)*(u+.08))&&kit.free(state.pos.x+(x-state.pos.x)*(u+.08),state.pos.z+(z-state.pos.z)*(u+.08))
      if(!clear)continue
      if(e.thing)return void talk(e)
      const {appearance,tint}=stranger(Math.random()<.5?0:1,Math.random()<.5),root=new T.Group(),p={root,profile:{id:'passer'+Math.random(),tint,appearance:{...appearance,bag:0x4a5b6b}},phase:0,seed:Math.random()*9,speed:0,range:0}
      root.name='Passer';standTall(root,appearance.face,appearance.female,appearance.height);root.position.set(x,ground(x,z),z);scene.add(root);p.model=modelFor(p)
      actor={p,e,asked:false,off:false,life:0,extra:landmarks.filter(l=>Math.hypot(l[1]-state.pos.x,l[2]-state.pos.z)>60).sort(()=>Math.random()-.5)[0]};return
    }
  }
  function walk(t,dt){
    const {p,e}=actor,{root}=p,dx=state.pos.x-root.position.x,dz=state.pos.z-root.position.z,d=Math.hypot(dx,dz);actor.life+=dt
    let v=0
    if(!actor.off){
      if(d>1.7)v=Math.min(2.1,(d-1.5)*2)
      else if(!actor.asked){actor.asked=true;p.greet=true;if(idle()&&!state.near)talk(e,actor.extra);else actor.off=true}
      if(actor.life>14||d>24)actor.off=true
    }
    const s=actor.off?-1:1,ux=dx/(d||1)*s,uz=dz/(d||1)*s
    if(actor.off)v=1.5
    p.speed+=(v-p.speed)*(1-Math.exp(-7*dt))
    const x=root.position.x+ux*p.speed*dt,z=root.position.z+uz*p.speed*dt
    if(canStep(root.position.x,root.position.z,x,z)){root.position.set(x,ground(x,z),z);p.phase+=gaitPhase(p.speed*dt,p.speed)}
    const want=Math.atan2(-ux,-uz),turn=Math.atan2(Math.sin(want-root.rotation.y),Math.cos(want-root.rotation.y));root.rotation.y+=turn*(1-Math.exp(-7*dt))
    p.range=d;p.talking=actor.asked&&!actor.off;p.model?.update(t,'listen',false)
    if(actor.off&&(d>22||actor.life>40)){root.removeFromParent();actor=null}
  }
  // Ten to eight: run for the lecture.
  function morning(){
    const [name,x,z]=mornings.place,day=Math.floor(memory.get('days')||0)
    if(eight===day||!(state.hour>=7.55&&state.hour<7.85)||!idle())return
    eight=day;kit.tell({from:'课代表',icon:'Bell',text:`还有几分钟打铃！${name}，毕老师今天要点名。跑！`,action:'races',label:'知道了'})
    const total=Math.max(38,Math.hypot(x-state.pos.x,z-state.pos.z)*1.35/5.6);let left=total
    const mission={id:'eight',icon:'Bell',title:'冲早八',color:0xffd27a,goal:{x,z},goalLabel:name,get clock(){return left},bar:{label:'打铃前跑进教学楼门口',text:true},
      update(t,dt){
        left-=dt
        if(Math.hypot(x-state.pos.x,z-state.pos.z)<5){kit.clear(mission);kit.account.earn('全勤奖',35);memory.set('eight:won',(memory.get('eight:won')||0)+1);kit.gear.add('coffee');ui.chime(1319,.4,.1);ui.notice('踩着铃声进门。毕老师推了推眼镜：“心率 160，坐下，正好讲窦性心动过速。” 全勤奖 ¥35，外加一杯冰美式。')}
        else if(left<=0){kit.clear(mission);ui.chime(196,.5,.1);ui.notice('铃响了。毕老师的声音从窗户飘出来：“没来的同学，下节课请给大家讲讲昏迷评分。”')}
      },prompt:()=>null,damage(){},caught(){kit.clear(mission)},cancel(){kit.clear(mission);ui.notice('你决定“身体不适”。群里已经有十一个人身体不适。')}}
    kit.begin(mission)
  }
  return {
    try(id){const ask=asks.find(a=>a.id===id);if(ask&&!actor&&!events.active&&idle())appear(ask)},
    offer:id=>!actor&&events.offer(id),prompt:events.prompt,get active(){return !!actor||events.active},
    update(t,dt){
      events.update(t,dt)
      if(events.active)return
      if(actor)return walk(t,dt)
      if(!idle()||state.near)return // never in front of somebody or something the player is about to use
      morning()
      if(kit.mission())return
      wait-=dt
      if(wait>0)return
      wait=95+Math.random()*90
      const list=[...asks.map(a=>a.id),...streetIds].filter(id=>id!==last&&(id!=='umbrella'||state.raining))
      const id=list[Math.floor(Math.random()*list.length)],ask=asks.find(a=>a.id===id)
      if(ask){last=id;appear(ask)}
      else if(events.offer(id))last=id
    }}
}
