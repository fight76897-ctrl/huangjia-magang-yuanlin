// Things that only happen under the right conditions. Each one announces itself
// on the phone and can be left at any time.
import * as T from 'three'
import {part} from '../../actors/avatar/avatar-mesh.js'
import {ground,walkable} from '../../world/map/layout.js'
import {accessible} from '../../world/map/routes.js'
import {fieldViews} from '../../world/map/places.js'
import {mouseLook} from '../interaction/mouse-look.js'

export const capsules=[
  {id:'bridge',at:'deyueLake',clue:'塔影最完整的那座小桥。蹲在桥面正中间，抬头就是塔尖。',text:'“2019 届的我们在这里站了一排。请替我们看一眼，塔影还在不在。”'},
  {id:'gate',at:'screen',clue:'进门先看见它，正面写着校名，背面写着来历。',text:'“报到那天，我爸在这儿给我拍了十七张照片，只有一张没闭眼。”'},
  {id:'garden',at:'garden',clue:'有人在这里种番茄，也有人在这里种小白菜。',text:'“第一次发现，白大褂底下的手也会长茧。”'},
  {id:'wish',at:'wish',clue:'山坡上红牌子最多的地方。',text:'“当年许的愿是别挂科。现在的愿望是，想回来再挂一次牌。”'},
  {id:'stands',at:'stands',clue:'坐在这里，能看见整条跑道的灯一盏盏熄掉。',text:'“体测一千米，我是最后一个。全班站在终点喊我的名字，喊得比我喘得还厉害。”'},
  {id:'library',at:'library',clue:'占座的人，早上七点五十五分站的地方。',text:'“那年冬天的热豆浆，是坐我对面的同学带的。后来她成了我太太。”'},
  {id:'dock',at:'swans',clue:'两只黑的，常常一前一后。',text:'“毕业那天它们也在。没有来送我们，只顾着自己游。”'},
  {id:'tower',at:'lingyun',clue:'全校风最大的地方，正对着它的广场。',text:'“老师说，站得高，看得远。我站上来，只看见饭堂在冒烟。”'}
]
const riddle=id=>capsules.find(c=>c.id===id)
export const eventList=[
  {id:'envelopes',name:'午间红包雨',when:'每天 12:00 到 13:00，室外',icon:'Gift',colors:['#e8503a','#b5301f']},
  {id:'surge',name:'雨夜外卖加价',when:'下雨时接单加价，晚上更高',icon:'CloudRain',colors:['#4f7fae','#2c4c74']},
  {id:'capsule',name:'寻找时光胶囊',when:'晚上 19:00 以后，每晚一封',icon:'Radar',colors:['#7a5cc0','#452f80']},
  {id:'balloons',name:'礼炮打气球',when:'召唤出坦克之后',icon:'PartyPopper',colors:['#e58a3a','#b0531d']},
  {id:'calm',name:'安全驾驶挑战',when:'被保安拦下一次之后',icon:'ShieldCheck',colors:['#3d8f6b','#1f5b45']},
  {id:'rush',name:'抢课大作战',when:'每天 8:00 到 9:00，在手机上抢',icon:'MousePointerClick',colors:['#2f7fd0','#1c4c8c']}
]

export function campusEvents(kit){
  const {scene,state,ui,api,camera,garage}=kit,{memory}=state
  const found=()=>capsules.filter(c=>memory.get('capsule:'+c.id)).length
  const seed=()=>Math.floor(memory.get('days')||0)
  let lastHour=state.hour,tankSeen=false,caught=memory.get('security:caught')||0,since=0

  // ---------------------------------------------------------------- envelopes
  const paperArt=({block,line})=>{
    block(0xd8342b,0,0,0,.24,.36,.02,.012);block(0xb8231d,0,.115,.0,.242,.012,.024);block(0xf6c65b,0,.02,.012,.095,.095,.006,.02)
    line(0xb8231d,[0,-.012,.016],[0,.05,.016],.006);line(0xb8231d,[-.024,.03,.016],[.024,.03,.016],.005)
  }
  function envelopes(){
    if(!kit.available('红包雨')||state.inside)return ui.notice('先到室外来，红包雨在头顶上。')
    kit.phone.close();api.changeMode('walk')
    const list=[];let time=40,next=0,count=0,money=0
    const mission={id:'envelopes',icon:'Gift',title:'红包雨',color:0xff8b5e,goal:null,goalLabel:'跑起来接红包',get clock(){return time},
      get bar(){return {label:`接到 ${count} 个 · ¥${money}`,text:true}},
      update(t,dt){
        time-=dt;next-=dt
        const {pos}=state
        if(next<=0&&time>3){
          next=.24
          const a=Math.random()*7,r=2+Math.random()*13,x=pos.x+Math.cos(a)*r,z=pos.z+Math.sin(a)*r
          if(walkable(x,z)&&accessible(x,z)){
            const gold=Math.random()<.09,mesh=part(scene,'mission:envelope',paperArt)
            mesh.name='RedEnvelope';mesh.scale.setScalar(gold?1.7:1.15);mesh.position.set(x,ground(x,z)+9+Math.random()*4,z)
            list.push({mesh,gold,spin:Math.random()*7,floor:ground(x,z)+.34,rest:0})
          }
        }
        for(let i=list.length-1;i>=0;i--){
          const e=list[i],p=e.mesh.position
          if(p.y>e.floor){p.y=Math.max(e.floor,p.y-3.3*dt);p.x+=Math.sin(t*2+e.spin)*.5*dt}else e.rest+=dt
          e.mesh.rotation.set(.35*Math.sin(t*1.7+e.spin),t*1.6+e.spin,.3*Math.cos(t*1.4+e.spin))
          if(Math.hypot(p.x-pos.x,p.z-pos.z)<1.25&&p.y-pos.y<2.1){
            const value=e.gold?20+Math.floor(Math.random()*9):1+Math.floor(Math.random()*6)
            count++;money+=value;ui.sound?.(e.gold?'reward':'cash',{volume:.45});kit.pop(p.x,p.y,p.z,e.gold?[0xffd45a,0xfff3c4]:[0xff6a4d,0xffd45a]);e.mesh.removeFromParent();list.splice(i,1)
          }else if(e.rest>6){e.mesh.removeFromParent();list.splice(i,1)}
        }
        if(time<=0){stop();if(money)kit.account.earn('午间红包雨',money);kit.call(`¥${money}`,`接到 ${count} 个红包`,2.2);memory.set('envelopes:best',Math.max(money,memory.get('envelopes:best')||0))}
      },
      prompt:()=>null,cancel(){stop();if(money)kit.account.earn('午间红包雨',money)}}
    function stop(){for(const e of list)e.mesh.removeFromParent();kit.clear(mission)}
    kit.begin(mission);kit.call('红包雨！','四十秒，能接多少接多少')
  }

  // ----------------------------------------------------------------- capsules
  const tin=({line,block})=>{
    line(0x7a6cc8,[0,-.16,0],[0,.16,0],.095,.095,20);line(0xe6def9,[0,.15,0],[0,.19,0],.1,.1,20);line(0xe6def9,[0,-.19,0],[0,-.15,0],.1,.1,20)
    block(0xf7d68a,0,0,.094,.09,.12,.01,.01)
  }
  function capsuleToday(){return capsules.find(c=>!memory.get('capsule:'+c.id))??null}
  function hunt(){
    const c=capsuleToday()
    if(!c||!kit.available('寻找时光胶囊'))return
    kit.phone.close()
    const [,[vx,vz],yaw]=fieldViews[c.at],spot={x:vx+2.2*Math.sin(yaw),z:vz-2.2*Math.cos(yaw)}
    if(!accessible(spot.x,spot.z)){spot.x=vx;spot.z=vz}
    const mesh=part(scene,'mission:capsule',tin);mesh.name='TimeCapsule';mesh.position.set(spot.x,ground(spot.x,spot.z)+.28,spot.z)
    let ping=0,range=999
    const mission={id:'capsule',icon:'Radar',title:'时光胶囊',color:0xb79cff,goal:null,hidden:spot,
      get goalLabel(){return state.inside?'先到室外':range<9?'就在附近！':range<30?'信号很强':range<80?'信号变强了':range<200?'有一点信号':'信号微弱'},
      get bar(){return {label:c.clue,text:true}},get signal(){return Math.max(.04,Math.min(1,1-Math.log(Math.max(4,range)/4)/Math.log(180)))},
      update(t,dt){
        range=state.inside?999:Math.hypot(state.pos.x-spot.x,state.pos.z-spot.z);ping-=dt
        mesh.rotation.y=t*.9;mesh.position.y=ground(spot.x,spot.z)+.3+.05*Math.sin(t*2);mesh.visible=range<80
        if(ping<=0&&range<90){ping=Math.max(.22,range/42);ui.sound?.('notify',{volume:.26,length:.1})}
      },
      prompt:()=>range<2.6&&state.mode==='walk'?{label:'打开时光胶囊',icon:'PackageOpen',act:openIt}:null,
      cancel(){mesh.removeFromParent();kit.clear(mission)}}
    function openIt(){
      mesh.removeFromParent();kit.clear(mission);memory.set('capsule:'+c.id);memory.set('capsules',found());kit.account.earn('时光胶囊',60);ui.sound?.('cash')
      const all=found()===capsules.length
      if(all)kit.gear.add('trail')
      ui.panel('capsule','PackageOpen',`时光胶囊 · ${found()}/${capsules.length}`,`<p class="speech">${c.text}</p><p class="note">胶囊里还夹着 ¥60 的旧饭票，食堂照样收。${all?'八封都找齐了，获得“彩虹尾迹”。':''}</p><div class="foot">${ui.cmd('mi-done','Check','收进日记',true)}</div>`)
      document.querySelector('#overlay').className='compact';document.querySelector('#mi-done').onclick=ui.close
    }
    kit.begin(mission);ui.notice('手机开始搜索信号。越靠近，响得越快。')
  }

  // ----------------------------------------------------------------- balloons
  function balloons(){
    if(!state.tank)return ui.notice('先召唤坦克：在室外输入 panzer。')
    if(!kit.available('礼炮打气球'))return
    kit.phone.close()
    const colors=[0xf05a4a,0xf6b73c,0x4fb6e8,0x7cc96b,0xc686e8],list=[],aim=new T.Vector3(),from=new T.Vector3(),to=new T.Vector3()
    const center=state.pos.clone();let time=75,hits=0,combo=0,comboAt=-9
    const canvas=document.querySelector('#scene'),mark=document.createElement('div')
    mark.className='salute-sight';document.querySelector('#game').append(mark)
    const look=mouseLook(canvas,(dx,dy)=>api.turn(dx*.00235,dy*.00235,'mouse'),{
      enabled:()=>state.tank&&!state.paused&&!state.aerial&&!state.wheelOpen&&!state.activity
    })
    for(let i=0;i<20;i++){
      const a=i*2.399,r=20+((i*37)%26),x=center.x+Math.cos(a)*r,z=center.z+Math.sin(a)*r
      const mesh=part(scene,'mission:balloon'+i%5,({egg,line})=>{egg(colors[i%5],0,0,0,.72,.9,.72);egg(0xffffff,-.26,.34,.44,.1,.16,.06);egg(colors[i%5],0,-.92,0,.1,.08,.1);line(0xf4efe2,[0,-.95,0],[.05,-2.2,0],.012)})
      mesh.name='SaluteBalloon';list.push({mesh,x,z,y:ground(center.x,center.z)+4+((i*53)%90)/10,phase:i})
    }
    const mission={id:'balloons',icon:'PartyPopper',title:'礼炮打气球',color:0xf6b73c,goal:null,get goalLabel(){return `剩 ${list.length} 个气球`},get clock(){return time},
      mouseAim:look,
      view(pitch){
        const angle=T.MathUtils.clamp(.21-pitch,-.32,1.02)
        camera.rotation.set(angle,-state.yaw,0,'YXZ')
        camera.position.set(0,2.19,-.83).applyAxisAngle(T.Object3D.DEFAULT_UP,-state.yaw).add(state.pos)
        camera.updateMatrixWorld()
      },
      get bar(){return {label:`命中 ${hits}`,value:hits/20,color:'#f0b341'}},
      update(t,dt){
        time-=dt
        for(const b of list){b.mesh.position.set(b.x+Math.sin(t*.5+b.phase)*1.4,b.y+Math.sin(t*.9+b.phase*2)*.5,b.z+Math.cos(t*.43+b.phase)*1.4);b.mesh.rotation.z=.09*Math.sin(t+b.phase)}
        if(!state.tank){ui.notice('下了坦克，气球都飘走了。');return done()}
        if(time<=0||!list.length)done()
      },
      prompt:()=>null,
      salute(t){
        camera.getWorldPosition(from);camera.getWorldDirection(aim)
        let got=0
        for(let i=list.length-1;i>=0;i--){
          to.copy(list[i].mesh.position).sub(from)
          const range=to.length(),along=to.dot(aim),miss=Math.sqrt(Math.max(0,range*range-along*along))
          // The shower of confetti opens like a cone.
          if(along>0&&range<75&&miss<1.5+along*.075){const p=list[i].mesh.position;kit.pop(p.x,p.y,p.z,[0xffffff,0xf6b73c,0xf05a4a]);list[i].mesh.removeFromParent();list.splice(i,1);got++}
        }
        if(!got){combo=0;return}
        combo=t-comboAt<6?combo+1:1;comboAt=t;hits+=got;ui.chime(660+90*combo,.18,.12)
        kit.call(got>1?`一炮 ${got} 个！`:combo>1?`连中 ${combo}`:'命中','',.8)
      },
      cancel:()=>done(true)}
    function done(quiet){
      look.dispose();mark.remove()
      for(const b of list)b.mesh.removeFromParent()
      kit.clear(mission)
      const money=hits*8+(hits>=20?80:0)
      if(money)kit.account.earn('礼炮打气球',money)
      memory.set('balloons:best',Math.max(hits,memory.get('balloons:best')||0))
      if(!quiet)kit.call(`${hits} / 20`,`奖金 ¥${money}`,2.4)
    }
    kit.begin(mission);kit.call('气球升空',kit.touch()?'拖动画面瞄准，点礼花按钮开炮':'移动鼠标瞄准，按 X 或点左键开炮')
  }

  // --------------------------------------------------------------- calm drive
  function calm(){
    if(!kit.available('安全驾驶'))return
    kit.phone.close()
    const need=900;let metres=0,last=null
    const mission={id:'calm',icon:'ShieldCheck',title:'安全驾驶挑战',color:0x7be0ad,goal:null,get goalLabel(){return state.mode==='walk'?'先骑车或开车':'别碰到人，也别撞墙'},
      get bar(){return {label:`${Math.floor(metres)} / ${need} 米`,value:metres/need,color:'#7be0ad'}},
      update(t,dt,speed){
        const {pos}=state
        if(last&&!state.inside&&state.mode!=='walk'&&state.mode!=='board'&&!state.tank){const d=Math.hypot(pos.x-last.x,pos.z-last.z);if(d<4)metres+=d}
        last={x:pos.x,z:pos.z}
        if(metres>=need){
          kit.clear(mission);kit.account.earn('安全驾驶奖',120);memory.set('calm:done',(memory.get('calm:done')||0)+1);memory.set('unsigned:favor');ui.sound?.('cash')
          kit.tell({from:'王叔',icon:'ShieldCheck',text:'九百米，一个人都没碰着，好！以后真被拦下来，登记我给你办快一点。禁驾从 30 秒减到 15 秒。'});kit.call('通过！','奖金 ¥120',2)
        }
      },
      prompt:()=>null,
      damage(type){if(type==='scrape')return;if(metres>20){kit.call('重新开始',type==='person'?'碰到同学了':'撞上了',1.3);ui.sound?.('error')}metres=0},
      caught(){kit.clear(mission)},cancel(){kit.clear(mission)}}
    kit.begin(mission);ui.notice('连续行驶 900 米，不碰人、不撞墙。撞一次就从头来。')
  }

  // ------------------------------------------------------------ what is on now
  function status(id){
    const h=state.hour
    if(id==='envelopes')return {on:h>=12&&h<13&&memory.get('envelopes:day')!==seed(),note:memory.get('envelopes:day')===seed()?'今天的已经下过了':memory.get('envelopes:best')?`最好成绩 ¥${memory.get('envelopes:best')}`:'',run:()=>{memory.set('envelopes:day',seed());envelopes()}}
    if(id==='surge')return {on:!!state.raining,note:state.raining?'正在加价':'现在没下雨',run:()=>kit.phone.open('orders'),label:'去接单'}
    if(id==='capsule')return {on:(h>=19||h<5)&&!!capsuleToday(),note:`已找到 ${found()} / ${capsules.length}`,run:hunt,done:!capsuleToday()}
    if(id==='balloons')return {on:!!state.tank,note:memory.get('balloons:best')?`最好成绩 ${memory.get('balloons:best')} / 20`:'',run:balloons}
    if(id==='calm')return {on:(memory.get('security:caught')||0)>0,note:memory.get('calm:done')?`通过 ${memory.get('calm:done')} 次`:'',run:calm}
    return {on:h>=8&&h<9&&memory.get('rush:day')!==seed(),note:memory.get('rush:day')===seed()?'今天已经抢过':memory.get('rush:best')?`最快 ${(memory.get('rush:best')/1000).toFixed(1)} 秒`:'',run:()=>kit.phone.open('rush')}
  }
  function watch(dt){
    since+=dt
    if(since<.5)return
    since=0
    const h=state.hour,crossed=at=>lastHour<at&&h>=at&&h-lastHour<3
    if(h<lastHour-12)memory.set('days',seed()+1)
    if(crossed(8))kit.tell({from:'教务系统',icon:'MousePointerClick',text:'本轮选课八点开放，九点关闭。想上的课，手要快。',action:'rush',label:'去抢课'},'rush:'+seed())
    if(crossed(12))kit.tell({from:'学生会',icon:'Gift',text:'中午十二点，校园上空有红包雨。到室外来，四十秒，接到多少算多少！',action:'envelopes',label:'去接红包'},'envelopes:'+seed())
    if(crossed(19)&&capsuleToday())kit.tell({from:'校友会',icon:'Radar',text:`今晚的时光胶囊：${capsuleToday().clue}`,action:'capsule',label:'开始寻找'},'capsule:'+capsuleToday().id)
    if(state.raining&&!memory.get('surge:told')){memory.set('surge:told');kit.tell({from:'马岗外卖',icon:'CloudRain',text:'下雨了，订单加价三成五。路滑，提前一点刹车。',action:'orders',label:'看看订单'})}
    if(!state.raining)memory.set('surge:told',false)
    if(state.tank&&!tankSeen){tankSeen=true;kit.tell({from:'学生会',icon:'PartyPopper',text:'我们看见坦克了！二十个气球马上升空，敢不敢用礼炮试试？',action:'balloons',label:'接受挑战'})}
    const now=memory.get('security:caught')||0
    if(now>caught){caught=now;kit.tell({from:'王叔',icon:'ShieldCheck',text:'登记完了。心里不服气？连续开九百米不碰人，我给你发奖。',action:'calm',label:'接受挑战'},'calm:'+now)}
    lastHour=h
  }
  return {status,watch,found,riddle,run:id=>status(id).run()}
}
