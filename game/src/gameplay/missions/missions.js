// Runs one task at a time and lends every task the same tools: a beacon, arrows
// on the ground, a card on the HUD, the wallet and the phone.
import * as T from 'three'
import {createElement,Navigation2,X,Zap,Megaphone,HatGlasses,Soup,Trophy,Gift,Radar,PartyPopper,ShieldCheck,Droplets,Compass,Bell} from 'lucide'
import {createPhone,el} from '../../presentation/phone/phone.js'
import {today} from '../../presentation/phone/today.js'
import {featureHints} from '../../presentation/phone/feature-hints.js'
import {iconOf,phoneApps} from '../../presentation/phone/phone-apps.js'
import {navigator as routes} from '../../world/map/routes.js'
import {beacon,deliveryBox,fireworks,gates,rainbow,sparks,trailMarks} from './mission-scene.js'
import {deliveries} from './delivery.js'
import {mainStory} from './main-story.js'
import {racing} from './race.js'
import {friendRace} from './friend-race.js'
import {campusEvents} from './events.js'
import {waterFight} from './water-fight.js'
import {gearStore,wraps} from './props.js'
import {createWrapShop} from '../shopping/wrap-shop.js'
import {carModel} from '../../vehicles/car/car-models.js'
import {inbox} from './inbox.js'
import {orienteering} from './orienteering.js'
import {toys} from './toys.js'
import {encounters} from './encounters.js'
import {phoneHand} from './phone-hand.js'
import {createDrift} from '../../vehicles/drift.js'
import {createRadio} from '../../presentation/audio/radio.js'
import {characterQuests,questStyle} from '../quests/chains.js'
import '../quests/quests.css'
import './missions.css'

const icon=glyph=>createElement(glyph,{'aria-hidden':'true'})
const marks={Soup,Trophy,Gift,Radar,PartyPopper,ShieldCheck,Droplets,Compass,Bell}
export function missions({scene,world,state,hero,camera,named,actors,ui,api,garage,rules,place,chat,raceFriends}){
  const fitCar=(style,lit)=>garage.setStyle(questStyle(state.memory,style),state.quality,lit)
  const {memory}=state,account=ui.commerce.account,gear=gearStore(undefined,fitCar,()=>state.progress?.level??1),box=inbox()
  const light=beacon(scene),arrows=trailMarks(scene),bag=deliveryBox(hero),arches=gates(scene),ribbon=rainbow(scene),dust=sparks(scene,420,.26),show=fireworks(scene,{chime:ui.chime,event:ui.audio.event})
  const drift=createDrift({scene,state,hero,ui,flames:dust})
  const radio=createRadio(state)
  const route=routes(),customRoute=routes(),target={x:0,z:0}
  let current=null,phone,carrying=false,boost=0,horn=0,lastRoute=null,routeAt=-Infinity,now=0,hooked=null

  // ----------------------------------------------------------------- the HUD
  const game=document.querySelector('#game')
  const card=el('aside',{id:'mission','aria-label':'当前任务',hidden:true}),title=el('span'),mark=el('i',{class:'mi-icon'}),quit=el('button',{title:'放弃任务','aria-label':'放弃任务',onclick:()=>leave()},icon(X))
  const needle=icon(Navigation2),far=el('b'),label=el('span'),time=el('time'),bar=el('div',{class:'mi-bar'}),barLabel=el('span'),meter=el('i')
  bar.append(barLabel,meter);card.append(el('header',{},mark,title,time,quit),el('div',{class:'mi-way'},needle,far,label),bar)
  const shout=el('div',{id:'missionCall',role:'status'}),words=el('span'),small=el('small');shout.append(words,small)
  const tools=el('div',{id:'gadgets',hidden:true})
  const gadget=(name,glyph,run)=>{const n=el('em'),b=el('button',{class:'glass',title:name,'aria-label':name,onclick:()=>{run();b.blur()}},icon(glyph),n);tools.append(b);return {b,n}}
  const nitro=gadget('氮气冲刺',Zap,()=>useNitro()),honk=gadget('按喇叭',Megaphone,()=>useHorn()),hat=gadget('戴上伪装帽',HatGlasses,()=>useCap())
  game.append(card,shout,tools)
  let quitAt=0,hideCall
  function leave(){
    if(!current)return
    // A second tap confirms, so a thumb cannot throw away a race.
    if(performance.now()-quitAt>2600){quitAt=performance.now();return ui.notice('再点一次放弃这个任务。')}
    quitAt=0;current.cancel()
  }
  const kit={scene,world,state,hero,camera,named,actors,ui,api,garage,rules,memory,account,gear,box,place,
    gates:arches,get phone(){return phone},mission:()=>current,touch:()=>document.body.classList.contains('hud-touch'),
    available(what,silent=false){
      // A scheduled invitation may not pre-empt a dinner, a phone screen or another interaction.
      if(silent&&(state.paused||state.ride||state.meal||state.eating||state.phoneOpen||state.crowdFocus||state.hold||state.wheelOpen||state.emote||state.grabbed||named.companion||document.getElementById('overlay').open))return false
      if(current){if(!silent)ui.notice(`先完成或放弃“${current.title}”，再开始${what}。`);return false}
      if(rules.wanted){if(!silent)ui.notice('先甩掉保安再说。');return false}
      if(state.activity||state.fall||state.air||state.boat||state.swim||state.lookout||state.deck||state.seat||state.rest){if(!silent)ui.notice('先回到地面站稳，再开始'+what+'。');return false}
      return true
    },
    begin(mission){
      current=mission;lastRoute=null;routeAt=-Infinity;quitAt=0
      mark.replaceChildren(icon(marks[mission.icon]??Trophy));title.textContent=mission.title;card.hidden=false;draw()
    },
    clear(mission){
      if(current!==mission)return
      mission.dispose?.()
      if(mission.id==='race'){
        boost=0;state.nitro=false;state.tune=1;drift.reset()
        nitro.b.hidden=true;tools.hidden=honk.b.hidden&&hat.b.hidden
      }
      current=null;card.hidden=true;light.hide();arrows.hide();lastRoute=null
    },
    pack(on){carrying=on;if(!on)bag.hide()},
    call(text,sub='',seconds=1.5){
      words.textContent=text;small.textContent=sub;shout.classList.remove('pop');void shout.offsetWidth;shout.classList.add('pop')
      clearTimeout(hideCall);hideCall=setTimeout(()=>{words.textContent=small.textContent=''},seconds*1000)
    },
    tell(message,once){const m=box.push(message,once);if(m)phone.banner(m,iconOf)},
    pop(x,y,z,colors){dust.burst(x,y,z,26,3.4,colors,.7,5)},
    free:(x,z)=>api.free(x,z),
    bump(kept){api.bump(kept)},
    shove(x,z,d){const a=state.pos.x+x*d,b=state.pos.z+z*d;if(api.free(a,b)){state.pos.x=a;state.pos.z=b}},
    celebrate(){show.launch(now,state.pos)},
    firework(){
      if(state.inside||state.deck?.gallery)return ui.notice('室内不能放烟花，先到室外。')
      if(!gear.take('firework'))return
      phone.close();show.launch(now,state.pos);ui.notice(state.night>.4?'抬头看！':'白天也能放，不过晚上更好看。')
    },
    wrap(mode,i){kit.chains.clearWrap(mode);gear.paint(mode,i);if(mode==='scooter')garage.repaint(mode,wraps[i][1])},
    // The body of the player's own car. Changing it needs both feet on the ground.
    carBody(id){
      if(garage.active?.id==='car')return false
      gear.useBody(id);return true
    }}
  kit.raceFriends=game=>{phone.close();raceFriends?.(game)}
  const delivery=kit.delivery=deliveries(kit)
  const story=kit.story=mainStory(kit)
  const race=kit.race=racing(kit),events=kit.events=campusEvents(kit),fight=kit.fight=waterFight(kit),orient=kit.orient=orienteering(kit),toybox=kit.toys=toys(kit),street=encounters(kit)
  const hand=phoneHand({hero,camera,world,state,scene})
  const shop=createWrapShop(kit,()=>now)
  kit.chat=chat
  const chains=kit.chains=characterQuests(kit)
  kit.street=street
  kit.today=today(kit)
  const hints=featureHints(kit)
  phone=createPhone({state,box,hand,apps:phoneApps(kit),clear:api.clear,sound:ui.sound,place:()=>document.querySelector('#place').textContent,extra:()=>chat?.unread??0})
  chat?.attach(phone)
  if(gear.data.wrap.scooter)garage.repaint('scooter',wraps[gear.data.wrap.scooter][1])
  fitCar(gear.data.style,gear.has('glow'))
  chains.restoreWraps()

  // ------------------------------------------------------------------ gadgets
  const driving=()=>['car','scooter','bike','board'].includes(state.mode)&&!state.tank
  const canBoost=()=>state.racing&&current?.id==='race'&&!state.ride&&!state.tank&&['car','scooter'].includes(state.mode)
  function useNitro(){
    if(!canBoost()||state.hold||boost>0)return false
    // What drifting filled goes first; bought bottles last a little longer.
    if(drift.take()){boost=2.5;ui.chime(300,.5,.08,1500);return true}
    if(!gear.take('nitro')){ui.notice(state.mode==='car'||state.mode==='scooter'?'没有氮气了：漂移可以攒，手机商城也有卖。':'没有氮气瓶了，手机商城有卖。');return true}
    boost=3;ui.chime(300,.5,.08,1500);return true
  }
  function useHorn(){
    if(state.mode==='walk'||state.mode==='board'||!gear.has('horn'))return false
    if(horn>1.1)return true
    horn=1.7;ui.sound(state.mode==='bike'?'bikeBell':'horn',state.pos);return true
  }
  function useCap(){
    if(!rules.wanted)return false
    const result=rules.slip(state)
    if(result==='near'){ui.notice('保安离得太近，帽子骗不过他。拉开 10 米再戴。');return true}
    if(!gear.take('cap'))return false
    if(result==='gone')ui.notice('保安从你身边走过去了，没认出来。')
    return true
  }
  function key(code){
    if(current?.key?.(code,now))return true
    if(current?.fps)return ['KeyF','KeyP','KeyQ','KeyV','KeyH','KeyM','KeyG','KeyB','KeyT'].includes(code)||/^Digit/.test(code)
    if(code==='KeyU'){phone.toggle();return true}
    if(code==='KeyN')return useNitro()
    if(code==='KeyK')return useHorn()
    return radio.key(code)
  }

  // --------------------------------------------------------------- every frame
  const clock=s=>{const n=Math.max(0,Math.ceil(s));return `${Math.floor(n/60)}:${String(n%60).padStart(2,'0')}`}
  function guide(t){
    const goal=current?.goal
    if(!goal||state.inside&&Math.abs((goal.y??state.pos.y)-state.pos.y)>6){light.hide();lastRoute=null;return null}
    if(Math.hypot(goal.x-target.x,goal.z-target.z)>3||!lastRoute){target.x=goal.x;target.z=goal.z;routeAt=-Infinity}
    if(state.inside)return light.hide(),{remaining:Math.hypot(goal.x-state.pos.x,goal.z-state.pos.z)}
    const path=current.path
    if(path){light.hide();return {path,remaining:Math.hypot(goal.x-state.pos.x,goal.z-state.pos.z)}}
    light.show(goal.x,goal.z,current.color)
    if(t-routeAt>.35){
      routeAt=t
      // Same object until the goal really moves, so the search is not repeated.
      if(!hooked||hooked.x!==target.x||hooked.z!==target.z)hooked={...target}
      lastRoute=route(state.pos,hooked)
    }
    return {path:lastRoute?.path,remaining:lastRoute?.remaining??Math.hypot(goal.x-state.pos.x,goal.z-state.pos.z)}
  }
  // Keep estimating the task independently. The minimap and the single trail share the detour.
  function trail(t){
    if(state.inside)return arrows.hide()
    const {pos,waypoint}=state
    if(waypoint){
      const {target}=waypoint
      if(Math.hypot(target.x-pos.x,target.z-pos.z)<=3){
        state.waypoint=null;customRoute(pos,null);ui.notice('已到达目的地')
      }else if(waypoint.at==null||t-waypoint.at>.12||Math.hypot(pos.x-waypoint.x,pos.z-waypoint.z)>4.5){
        waypoint.way=customRoute(pos,target);waypoint.at=t;waypoint.x=pos.x;waypoint.z=pos.z
      }
    }
    const path=state.waypoint?state.waypoint.way?.path:state.goalPath
    if(!path||path.length<2)return arrows.hide()
    arrows.lay([[pos.x,pos.z],...path.slice(1)],t,state.waypoint?0x1664e6:current.color)
  }
  let way=null,drawAt=-1
  function draw(){
    if(!current)return
    const {goal,bar:b,clock:left,signal}=current
    if(goal){
      const bearing=Math.atan2(goal.x-state.pos.x,state.pos.z-goal.z)-state.yaw
      needle.style.display='';needle.style.rotate=bearing+'rad';far.textContent=way?Math.round(way.remaining)+' 米':''
    }else{needle.style.display='none';far.textContent=signal!=null?'▮'.repeat(Math.max(1,Math.round(signal*5)))+'▯'.repeat(5-Math.max(1,Math.round(signal*5))):''}
    label.textContent=current.goalLabel??''
    time.textContent=left!=null?clock(left):current.elapsed!=null?clock(current.elapsed):'';time.classList.toggle('late',left!=null&&left<15)
    bar.hidden=!b||!!b.text&&!b.label
    if(b){barLabel.textContent=b.label;meter.hidden=!!b.text;if(!b.text){meter.style.setProperty('--v',Math.max(0,Math.min(1,b.value))*100+'%');meter.style.setProperty('--c',b.color)}}
  }
  function update(t,dt,speed){
    now=t
    if(!canBoost())boost=0
    if(boost>0){boost=Math.max(0,boost-dt);if(driving())dust.emit(state.pos.x-Math.sin(-hero.root.rotation.y)*(state.mode==='car'?1.8:.9),state.pos.y+.32,state.pos.z+Math.cos(hero.root.rotation.y)*(state.mode==='car'?1.8:.9),(Math.random()-.5)*2,Math.random()*1.4,(Math.random()-.5)*2,Math.random()<.5?0x66ccff:0xffb14d,.42,-1)}
    state.nitro=boost>0&&canBoost()
    drift.update(dt,speed,boost)
    horn=Math.max(0,horn-dt)
    garage.wrapLighting(state.night,state.quality)
    toybox.update(t,dt);street.update(t,dt)
    state.tune=(gear.has('motor')&&state.mode==='scooter'?1.18:1)*(garage.active?.id==='car'&&state.mode==='car'?carModel(gear.data.body).speed:1)*(boost>0?1.42:drift.kicking?1.22:1)*(state.mode==='walk'&&!state.swim?toybox.pace*(current?.pace??1):1)
    state.hull.horn=horn>0?1.5:0;state.spring=gear.has('spring')
    chains.update()
    current?.update(t,dt,speed)
    way=guide(t)
    const at=current?.goal;state.goalMark=at?{x:at.x,z:at.z}:null
    state.goalPath=way?.path
    trail(t)
    if(carrying)bag.update(state)
    light.update(t,camera.position);dust.update(dt);show.update(t,dt)
    ribbon.update(t,state.pos,-hero.root.rotation.y,speed,gear.has('trail')&&!state.inside&&state.mode!=='walk'&&!state.tank)
    events.watch(dt)
    if(t-drawAt>.09||t<drawAt){
      drawAt=t;draw();phone.tick();radio.tick(t)
      kit.today.tick();hints.tick(t)
      const drive=driving()
      const bottles=gear.count('nitro')+(state.mode==='car'||state.mode==='scooter'?drift.stock:0)
      nitro.b.hidden=!canBoost()||!bottles;nitro.n.textContent=bottles
      honk.b.hidden=!drive||state.mode==='board'||!gear.has('horn');honk.n.hidden=true
      hat.b.hidden=!rules.wanted||!gear.count('cap');hat.n.textContent=gear.count('cap')
      tools.hidden=nitro.b.hidden&&honk.b.hidden&&hat.b.hidden
    }
  }
  card.addEventListener('click',e=>{if(!e.target.closest('button'))current?.tap?.()})
  return {update,key,phone,hand,chains,account,gear,box,delivery,story,race,events,fight,orient,toys:toybox,street,drift,
    friendRace:(id,config,net,done)=>friendRace({kit,id,config,net,done,chime:ui.chime}),
    get current(){return current},
    prompt:()=>current?current.prompt?.()??null:shop.prompt()??(state.near?null:street.prompt()),
    damage:(type,v)=>current?.damage?.(type,v),
    caught(){current?.caught?.()},
    salute:t=>current?.salute?.(t),
    welcome(){
      if(memory.get('phone:hello'))return
      memory.set('phone:hello')
      kit.tell({from:'校园生活台',icon:'Bell',text:`${kit.touch()?'点右上角手机':'按 U 打开手机'}，在“今天”点主线的“带我去”。送完第一单，再回来找红书签。`,app:'today',action:'today',label:'打开今天'})
    }}
}
