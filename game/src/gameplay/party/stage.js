// One party game on screen: the players, how they move, hit and fall, the
// camera, the panel, and keeping friends' screens in step. The inviter's game
// decides what happens; everybody moves their own character.
import * as T from 'three'
import {createElement,ScanEye,MousePointer2,Users} from 'lucide'
import {student,gaitPhase,fallDuration} from '../../actors/player/people.js'
import {punchPhase,punchPose,punchStrike,punchTime,punchCooldown,punchBuffer,tilt as leanChest} from '../../actors/animation/upper-body.js'
import {sanitize} from '../../actors/wardrobe/character-editor.js'
import {makeTextSprite} from '../multiplayer/remote-players.js'
import {courtPad} from '../sports/court/court-pad.js'
import {shapes,seeded} from './arena.js'
import {botDriver,eligible} from './tour.js'
import {guide,watchTools} from './tour-ui.js'
import './party.css'

const {clamp}=T.MathUtils
export const RUN=4.8
const GRAVITY=18,JUMP=6.2,RADIUS=.36,REACH=1.75
// A dash is a short lunge: fast, straight, and costly when it hits nobody.
const DASH=11.8,DASH_TIME=.24,DASH_WAIT=2.6,WHIFF=.46
const STEP_TIME=.18,STEP_WAIT=1.15,STEP_SPEED=9
export const colors=[0xef5b5b,0x4d8ef0,0xf3b23c,0x4fb46a,0xa06be0,0x27bcbc,0xf07ab0,0x97a355]
const css=c=>'#'+c.toString(16).padStart(6,'0')
const round=v=>Math.round(v*100)/100
export const turnTo=(from,to,step)=>{
  const d=Math.atan2(Math.sin(to-from),Math.cos(to-from))
  return from+clamp(d,-step,step)
}
// Characters face the way root.rotation.y turns them, as everywhere else.
export const yawOf=(x,z)=>Math.atan2(-x,-z)
export const facing=a=>({x:-Math.sin(a.yaw),z:-Math.cos(a.yaw)})
export const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)

export function createStage(kit,game,config,net,done){
  const {state,hero,camera,scene,chime}=kit
  const authority=config.authority===config.selfId
  const group=new T.Group();group.name='PartyArena';scene.add(group)
  const art=shapes(group),listeners=[]
  const on=(node,type,fn,options)=>{node.addEventListener(type,fn,options);listeners.push(()=>node.removeEventListener(type,fn,options))}
  const S={config,authority,group,art,rng:seeded(config.seed),chime,now:0,time:0,phase:'intro',actors:[],self:null,outs:[],ranking:null,
    camera,state,kit}
  const focus=new T.Vector3(),want=new T.Vector3(),sparks=[]
  let lastSent=0,shownCount=0,spectate=0,snapped=false,overAt=0,leaving=false,G=null,blind=false
  // 'tackle' knocks over whoever it meets, 'dodge' only moves, false has none.
  const dashes=game.dash??(game.firstPerson?false:'tackle')
  const melee=!game.firstPerson,canSidestep=melee&&dashes==='tackle'
  let buffered=null,actionId=0,revision=0,lastSnapshot=0,lastEvent=0

  // ---------------------------------------------------------------- the players
  for(const [index,p] of config.players.entries()){
    const a={...p,index,pos:new T.Vector3(),move:new T.Vector3(),push:new T.Vector3(),vy:0,yaw:0,speed:0,phase:index*1.7,
      alive:true,outAt:0,down:0,downTotal:1,stun:0,hits:0,hitAt:-9,invuln:0,punches:0,punchAt:-9,striking:false,side:'R',fallSide:1,
      ground:true,jumpH:0,score:0,flag:0,data:{},person:null,tag:null,goal:null,think:S.rng(),skill:.85+S.rng()*.3,
      dash:null,dashAt:-9,dashes:0,tackle:null,leanAt:-9,aimYaw:0,aimUntil:-9,
      stepAt:-9,guardUntil:-9,flinchAt:-9,missAt:-9,lastAction:0}
    a.isSelf=p.id===config.selfId
    a.local=a.isSelf||(!!p.bot&&authority)
    a.color=p.color??colors[index%colors.length]
    if(a.isSelf)a.person=hero
    else if(!p.bot&&p.look){
      a.person=student(group,0xfffbef,0x22475b,true)
      const data=a.person.root.getObjectByName('Portrait').userData,female=!!p.look.female
      data.setGender(female);Object.assign(data,sanitize(p.look,female))
    }else a.person=student(group,a.color,0x22475b,false,p.variant??index)
    a.tag=makeTextSprite(a.isSelf?'我':a.name,css(a.color),'#fff',26,16,7);group.add(a.tag)
    a.labelSize=a.tag.scale.clone()
    S.actors.push(a)
  }
  S.self=S.actors.find(a=>a.isSelf)
  S.byId=id=>S.actors.find(a=>a.id===id)
  S.alive=()=>S.actors.filter(a=>a.alive)
  S.index=a=>a.index
  // Everybody else in this round who is a person on another screen.
  const others=()=>config.players.filter(p=>!p.bot&&p.id!==config.selfId).map(p=>p.id)
  S.send=(data,to)=>{for(const id of to?[to]:others())net.send({...data,sid:config.sid},id)}

  // ---------------------------------------------------------------- the panel
  const hud=document.createElement('section');hud.id='partyHud'
  hud.classList.toggle('pt-five',!!(canSidestep&&game.buttons?.special))
  hud.innerHTML=`<header><b></b><span class="pt-time"></span><p></p></header><ol class="pt-roster"></ol>
    <button type="button" class="pt-exit">退出</button><div class="pt-tint"></div><div class="pt-blind" hidden><b></b></div><div class="pt-card"></div>`
  document.body.append(hud)
  const el=s=>hud.querySelector(s)
  const title=el('header b'),timeText=el('.pt-time'),info=el('header p'),roster=el('.pt-roster'),card=el('.pt-card'),veil=el('.pt-blind')
  const text=(node,value)=>{if(node.textContent!==value)node.textContent=value}
  title.textContent=game.name
  el('.pt-exit').onclick=()=>kit.finish()

  const touch=matchMedia('(pointer:coarse)').matches||document.body.classList.contains('hud-touch')
  S.touch=touch
  const action=(id,name,key,code,main)=>({id,name,key:game.keyNames?.[id]??key,code:game.codes?.[id]??code,main,button:game.mouse?.[id]})
  const pad=courtPad([
    action('punch',game.buttons?.punch??'出拳',touch?'J':'左键 / R',['KeyR','KeyJ'],true),
    action('jump',game.buttons?.jump??'跳','空格',['Space']),
    ...(game.buttons?.special?[action('special',game.buttons.special,touch?'K':'右键 / F',['KeyF','KeyK'])]:[]),
    ...(dashes?[action('dash','冲刺','Shift',['ShiftLeft','ShiftRight','KeyL'])]:[]),
    ...(canSidestep?[action('evade','闪避','C',['KeyC'])]:[])
  ],{hint:{keys:(game.keys??'WASD 移动 · 空格 跳 · 左键或 R 朝鼠标处出拳 · Shift 冲刺扑人，扑空会踉跄 · 右键拖动或 Q/E 转视角').split(' · ').join('\n'),
    touch:game.touch??'摇杆移动 · 拖动画面转视角'}})
  pad.listen(id=>press(id),id=>release(id))
  pad.show(true)
  document.querySelector('#courtPad')?.classList.add('party')
  const turning=new Set()
  let wideView=false,mouseLook=true,zoom=1,range=0,angle=0,tilt=0,offset=0,edge=0,lastTurn=-10
  const surfaceView=['hex','colors','territory','spinner','brawl'].includes(game.id)
  const rosterButton=document.createElement('button')
  const rosterCount=document.createElement('span')
  rosterButton.type='button';rosterButton.className='pt-players';rosterButton.title='参赛名单'
  rosterButton.setAttribute('aria-label','参赛名单');rosterButton.setAttribute('aria-expanded','false')
  rosterButton.append(createElement(Users,{'aria-hidden':'true'}),rosterCount);hud.append(rosterButton)
  rosterButton.onclick=()=>{
    rosterButton.setAttribute('aria-expanded',String(roster.classList.toggle('expanded')));rosterButton.blur()
  }
  const tools=document.createElement('div')
  tools.className='pt-view'
  tools.hidden=!!game.firstPerson
  hud.append(tools)
  function tool(id,icon,title,pressed,run){
    const button=document.createElement('button')
    button.type='button';button.id=id;button.title=title
    button.setAttribute('aria-label',title);button.setAttribute('aria-pressed',String(pressed))
    button.append(createElement(icon,{'aria-hidden':'true'}))
    button.onclick=()=>{button.blur();button.setAttribute('aria-pressed',String(run()))}
    tools.append(button)
    return button
  }
  const wide=tool('partyOverview',ScanEye,'切换近景和广角跟随 (H)',false,()=>{
    edge=offset=0;zoom=1;wideView=!wideView
    return wideView
  })
  const followMouse=tool('partyMouseLook',MousePointer2,'鼠标移动转向 (中键)',true,()=>{edge=0;return mouseLook=!mouseLook})
  function turn(dx,dy){
    if(G.view){offset=Math.atan2(Math.sin(offset+dx),Math.cos(offset+dx));lastTurn=S.now}
    else state.yaw+=dx
    kit.setPitch(clamp(kit.pitch()+dy,G.minPitch??.10,.83))
  }
  on(window,'keydown',e=>{
    if(e.isComposing||e.ctrlKey||e.metaKey||e.altKey||e.target.closest?.('input,textarea,select'))return
    if(!game.firstPerson&&e.code==='KeyH'&&!e.repeat)wide.click()
    if(e.code==='KeyQ'||e.code==='KeyE'){e.preventDefault();turning.add(e.code)}
  })
  on(window,'keyup',e=>turning.delete(e.code))
  on(window,'blur',()=>{turning.clear();edge=0;buffered=null})

  // ------------------------------------------------------- aiming with a mouse
  // The left button hits toward the pointer, the right one turns the view (or,
  // clicked without dragging, uses the second action).
  const canvas=document.querySelector('#scene')
  const ray=new T.Raycaster(),ndc=new T.Vector2(),level=new T.Plane(new T.Vector3(0,1,0),0),point=new T.Vector3()
  let pointer=null,mouseUser=false,clicking=false,right=null,canvasRect=null,drag=null
  const fingers=new Map()
  const separation=()=>{const [a,b]=fingers.values();return Math.hypot(b.x-a.x,b.y-a.y)}
  function scale(factor){
    zoom=clamp(zoom*factor,.76,1.38)
  }
  on(window,'resize',()=>{canvasRect=null;edge=0})
  on(canvas,'wheel',e=>{
    if(game.firstPerson||e.ctrlKey||e.metaKey)return
    e.preventDefault();scale(Math.exp(clamp(e.deltaY*(e.deltaMode?16:1)*.0012,-.4,.4)))
  },{passive:false})
  on(canvas,'pointerdown',e=>{
    edge=0
    if(game.firstPerson&&e.pointerType==='mouse')return
    if(e.pointerType==='mouse'){
      if(e.button===1){e.preventDefault();followMouse.click();return}
      if(e.button!==2||game.mouse)return
    }else fingers.set(e.pointerId,{x:e.clientX,y:e.clientY})
    try{canvas.setPointerCapture(e.pointerId)}catch{}
    drag={id:e.pointerId,x:e.clientX,y:e.clientY}
  })
  on(canvas,'pointermove',e=>{
    const {clientX:x,clientY:y,pointerId:id}=e
    if(game.firstPerson&&e.pointerType==='mouse')return
    if(e.pointerType==='mouse'){pointer={x,y};mouseUser=true}
    if(fingers.has(id)){
      const before=fingers.size===2?separation():0
      fingers.set(id,{x,y})
      if(before&&!game.firstPerson){scale(before/Math.max(1,separation()));return}
    }
    if(drag?.id===id){
      const k=e.pointerType==='mouse'?.0051:.0072
      if(game.firstPerson)G.aimBy(x-drag.x,y-drag.y,true)
      else turn((x-drag.x)*k,(y-drag.y)*k*.75)
      drag.x=x;drag.y=y
      if(right&&Math.hypot(x-right.x,y-right.y)>=6)right=null
    }else if(mouseLook&&e.pointerType==='mouse'&&!e.buttons&&S.phase!=='over'){
      // Leave the middle of the screen steady for aiming. At the edge, keep
      // turning even when the pointer has run out of desktop space.
      const r=canvasRect??=canvas.getBoundingClientRect(),u=(x-r.left)/r.width*2-1,v=(y-r.top)/r.height*2-1
      const gain=T.MathUtils.smoothstep(Math.abs(u),.18,.8)
      turn(clamp(e.movementX,-90,90)*.0038*gain,clamp(e.movementY,-70,70)*.0022*T.MathUtils.smoothstep(Math.abs(v),.28,.86))
      edge=Math.sign(u)*T.MathUtils.smoothstep(Math.abs(u),.88,1)
    }
  })
  on(canvas,'pointerleave',()=>{edge=0})
  const endDrag=e=>{
    fingers.delete(e.pointerId)
    if(drag?.id===e.pointerId||fingers.size){
      const [next]=fingers.keys()
      drag=next==null?null:{id:next,...fingers.get(next)}
    }
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture'])on(canvas,event,endDrag)
  on(window,'blur',()=>{drag=right=null;fingers.clear()})
  if(!game.mouse){
    on(canvas,'pointerdown',e=>{
      if(e.pointerType!=='mouse')return
      pointer={x:e.clientX,y:e.clientY}
      if(e.button===0){e.preventDefault();mouseUser=clicking=true;press('punch')}
      else if(e.button===2)right={x:e.clientX,y:e.clientY,at:performance.now()}
    })
    on(window,'pointerup',e=>{
      if(e.button===0&&clicking){clicking=false;release('punch')}
      else if(e.button===2&&right){
        if(game.buttons?.special&&Math.hypot(e.clientX-right.x,e.clientY-right.y)<6&&performance.now()-right.at<300){press('special');release('special')}
        right=null
      }
    })
    on(window,'blur',()=>{clicking=false;right=null})
  }
  // Where the pointer is on the level the player stands on.
  S.cursor=()=>{
    if(!pointer)return null
    const r=canvasRect??=canvas.getBoundingClientRect()
    if(!r.width||!r.height)return null
    ndc.set((pointer.x-r.left)/r.width*2-1,1-(pointer.y-r.top)/r.height*2)
    camera.updateMatrixWorld();ray.setFromCamera(ndc,camera)
    level.constant=-(S.self.pos.y+1)
    // Pointing over the horizon: far along the same heading.
    return ray.ray.intersectPlane(level,point)??point.copy(ray.ray.direction).setY(0).normalize().multiplyScalar(30).add(S.self.pos)
  }
  // The way somebody playing with a mouse wants to face; null without one.
  S.aim=()=>{
    const p=!game.mouse&&mouseUser&&S.cursor()
    if(!p)return null
    const dx=p.x-S.self.pos.x,dz=p.z-S.self.pos.z
    return Math.hypot(dx,dz)>.25?yawOf(dx,dz):null
  }

  S.shout=(a,b='',tone='')=>pad.shout(a,b,tone)
  S.label=(id,name)=>pad.label(id,name)
  S.lit=(id,v)=>pad.lit(id,v)
  S.held=id=>pad.held(id)
  S.hint=value=>pad.hint(value)
  const tint=el('.pt-tint')
  let wash=0
  S.tint=v=>{const next=Math.round(clamp(v,0,1)*20)/20;if(next!==wash)tint.style.opacity=wash=next}
  S.meter=(value,from,to,x,y)=>pad.meter(value,from,to,x,innerWidth<=560?innerHeight-192:y)
  S.setBlind=(on,words='')=>{if(blind!==on){blind=on;veil.hidden=!on}if(on)text(veil.firstElementChild,words)}
  S.feed=words=>{
    const line=document.createElement('li');line.className='pt-feed';line.textContent=words
    roster.after(line);setTimeout(()=>line.remove(),2600)
  }

  // ---------------------------------------------------------------- actions
  function canAct(a){return S.phase==='play'&&a.alive&&a.down<=0&&a.stun<=0&&!a.held&&!G.protected?.(a)}
  S.canAct=canAct
  function startPunch(a,yaw=a.yaw){
    if(!melee||!canAct(a)||a.dash||a.fixed||G.noPunch?.(a)||!Number.isFinite(yaw))return false
    if(S.now-a.punchAt<punchCooldown-(a.local?0:.06))return false
    a.yaw=a.aimYaw=yaw;a.aimUntil=S.now+punchStrike+.065
    a.punchAt=S.now;a.punches++;a.striking=true;a.side=a.punches%2?'R':'L'
    if(a.isSelf)chime(200,.07,.04,120)
    return true
  }
  S.punchStart=startPunch
  function startDash(a,yaw,evade=false){
    if(!dashes||!canAct(a)||a.fixed||a.local&&!a.ground||a.dash||!Number.isFinite(yaw))return false
    if(evade&&!canSidestep||melee&&S.now-a.punchAt<punchStrike+.065)return false
    if(evade?S.now-a.stepAt<STEP_WAIT:S.now-a.dashAt<DASH_WAIT-(a.local?0:.1))return false
    if(evade)a.stepAt=S.now
    else{a.dashAt=a.leanAt=S.now;a.dashes++;a.yaw=yaw}
    a.aimUntil=-9;a.striking=false
    if(a.isSelf)buffered=null
    const dx=-Math.sin(yaw),dz=-Math.cos(yaw)
    a.dash={remaining:evade?STEP_TIME:DASH_TIME,dx,dz,evade,at:S.now}
    if(authority&&canSidestep&&!evade)a.tackle=a.dash
    if(a.isSelf&&!evade)chime(240,.14,.06,90)
    return true
  }
  S.dashStart=startDash
  function sendAction(a,kind,yaw){
    if(!authority)S.send({t:'act',a:kind,seq:++actionId,yaw,x:a.pos.x,y:a.pos.y,z:a.pos.z},config.authority)
  }
  function moveYaw(){
    const s=pad.stick,yaw=state.yaw,x=Math.cos(yaw)*s.x-Math.sin(yaw)*s.z,z=Math.sin(yaw)*s.x+Math.cos(yaw)*s.z
    return Math.hypot(x,z)>.2?yawOf(x,z):null
  }
  function swing(a,yaw){
    if(startPunch(a,yaw)){buffered=null;sendAction(a,'punch',yaw)}
    else if(melee&&canAct(a)&&!a.dash&&!G.noPunch?.(a)&&S.now-a.punchAt>=punchCooldown-punchBuffer){
      buffered={yaw,until:S.now+punchBuffer}
    }
  }
  function press(id){
    if(lesson?.showing){lesson.hide();return}
    const a=S.self
    if(S.phase==='over')return
    if(!a.alive){if(id==='punch')spectate++;return}
    if(G.protected?.(a))return
    if(melee&&id==='special'&&canAct(a)){
      const yaw=S.aim()
      if(yaw!=null){a.yaw=a.aimYaw=yaw;a.aimUntil=S.now+punchTime}
    }
    if(G.press?.(a,id))return
    if(S.phase!=='play')return
    if(id==='jump'){a.wantJump=true;return}
    if(id==='dash'||id==='evade'){
      const evade=id==='evade',heading=moveYaw()??(evade?a.yaw+Math.PI:S.aim()??a.yaw)
      if(startDash(a,heading,evade))sendAction(a,id,heading)
      return
    }
    if(id==='punch'&&melee)return swing(a,S.aim()??moveYaw()??a.yaw)
    if(id==='special'){
      if(authority)G.special?.(a)
      else S.send({t:'act',a:'special',yaw:a.yaw,x:a.pos.x,y:a.pos.y,z:a.pos.z,v:G.specialValue?.(a)},config.authority)
    }
  }
  function release(id){G.release?.(S.self,id)}
  // Something only this screen knows happened to its player: tell the rules.
  S.report=v=>{
    const a=S.self
    if(authority)G.special?.(a,v)
    else S.send({t:'act',a:'special',yaw:a.yaw,x:a.pos.x,y:a.pos.y,z:a.pos.z,v},config.authority)
  }
  // Small facts this screen decides about its own player, such as firing.
  S.setFlag=v=>{
    if(S.self.flag===v)return
    S.self.flag=v
    if(!authority)S.send({t:'act',a:'flag',v},config.authority)
  }

  // ------------------------------------------------------- what the rules say
  S.emit=ev=>{apply(ev);S.send({t:'ev',ev,rev:++revision})}
  S.hit=(target,by,{force=7,up=3,stun=.35,down,dir,quiet}={})=>{
    if(!authority||!target.alive||target.invuln>0||G.protected?.(target))return false
    let dx=dir?.x??target.pos.x-by.pos.x,dz=dir?.z??target.pos.z-by.pos.z
    const d=Math.hypot(dx,dz)||1;dx/=d;dz/=d
    if(down===undefined){
      // A few quick hits in a row put anybody on the floor.
      if(S.time-target.hitAt>4)target.hits=0
      target.hits++;target.hitAt=S.time
      down=0
      if(target.hits>=3){down=1.5;target.hits=0;force*=1.35}
    }
    S.emit({e:'hit',id:target.id,by:by?.id,px:round(dx*force),pz:round(dz*force),vy:up,stun,down,side:S.rng()<.5?-1:1,quiet})
    return true
  }
  S.out=(a,why='')=>{if(authority&&a.alive&&S.phase!=='over')S.emit({e:'out',id:a.id,why})}
  S.respawn=(a,at)=>{if(authority)S.emit({e:'spawn',id:a.id,x:round(at.x),y:round(at.y??0),z:round(at.z),yaw:round(at.yaw??a.yaw)})}
  S.end=(rank,{note='',winners,rewards,draw}={})=>{
    if(!authority||S.phase==='over')return
    // Survival games rank by elimination, even when every score is zero.
    draw??=winners?.length===rank.length||!!game.firstPerson&&!winners?.length&&rank.every(a=>a.score===rank[0].score)
    S.emit({e:'end',rank:rank.map(a=>a.id),scores:rank.map(a=>a.score),note,winners:winners?.map(a=>a.id),rewards,draw})
  }
  // Last one standing wins; the earlier somebody dropped out, the lower they rank.
  S.standings=(score=a=>a.score)=>[...S.alive().sort((a,b)=>score(b)-score(a)),...[...S.outs].reverse()]
  S.survive=(left=1,note='')=>{if(S.alive().length<=left)S.end(S.standings(),{note});return S.phase==='over'}

  function interrupt(a){
    a.dash=a.tackle=null;a.striking=a.wantJump=false
    a.leanAt=a.stepAt=a.aimUntil=-9
    if(a.isSelf)buffered=null
  }
  function apply(ev){
    if(ev.e==='end'&&(S.phase==='over'||leaving))return
    const a=ev.id!=null?S.byId(ev.id):null
    if(ev.e==='hit'&&a){
      if(G.protected?.(a))return
      interrupt(a)
      a.stun=ev.stun;a.invuln=.25;a.fallSide=ev.side;a.flinchAt=S.now
      if(ev.down>0){a.down=a.downTotal=ev.down;a.guardUntil=S.now+ev.down+.28}
      if(a.local){a.move.multiplyScalar(.18);a.push.x=ev.px;a.push.z=ev.pz;a.vy=Math.max(a.vy,ev.vy);a.ground=false}
      if(!ev.quiet){spark(a.pos.x,a.pos.y+1.25,a.pos.z,ev.down>0?'砰！':'啪！');if(a.isSelf||ev.by===S.self.id)chime(ev.down>0?120:170,.12,.1,70)}
    }else if(ev.e==='out'&&a&&a.alive){
      interrupt(a);a.alive=false;a.outAt=S.now;S.outs.push(a);a.down=a.downTotal=Math.max(a.down,1.6)
      spark(a.pos.x,a.pos.y+1.6,a.pos.z,'淘汰')
      if(a.isSelf){S.shout('你被淘汰了',ev.why||'点 J 换个人看','bad');chime(330,.4,.12,110);spectate=0}
      else S.feed(`${a.name} 淘汰了${ev.why?' · '+ev.why:''}`)
    }else if(ev.e==='spawn'&&a){
      a.pos.set(ev.x,ev.y,ev.z);a.yaw=ev.yaw;a.vy=0;a.push.set(0,0,0);a.move.set(0,0,0);a.down=a.stun=0;a.invuln=1;a.ground=true
      interrupt(a);a.net=null;a.teleport=S.now;a.hits=0;a.guardUntil=a.missAt=a.flinchAt=a.punchAt=-9
      if(a.isSelf)snapped=false
    }else if(ev.e==='shout'){
      if(!ev.to||ev.to===S.self.id)S.shout(ev.title,ev.sub,ev.tone)
      if(ev.beep)chime(...ev.beep)
    }else if(ev.e==='whiff'&&a){
      if(!melee||!a.alive||a.held||a.down>0||G.protected?.(a))return
      interrupt(a);a.missAt=S.now;a.stun=Math.max(a.stun,WHIFF)
      if(a.local)a.move.multiplyScalar(.25)
      spark(a.pos.x,a.pos.y+1.5,a.pos.z,'扑空')
      if(a.isSelf)chime(130,.2,.08,70)
    }else if(ev.e==='contact'&&a){
      if(!melee||!a.alive||a.held||a.down>0||G.protected?.(a))return
      a.dash=a.tackle=null;a.move.multiplyScalar(.2)
      if((authority||a.local)&&Number.isFinite(ev.x)&&Number.isFinite(ev.z)&&flat(a.pos,ev)<3)moveAcross(a,ev.x-a.pos.x,ev.z-a.pos.z,0)
    }else if(ev.e==='splash'){
      spark(ev.x,(G.waterY??-1.3),ev.z,'扑通！');chime(160,.3,.1,80)
    }else if(ev.e==='end')finish(ev)
    G.apply?.(ev,a)
    if(a&&(a.held||G.protected?.(a)))interrupt(a)
  }

  function finish(ev){
    S.phase='over';overAt=S.now;S.ranking=ev.rank.map(S.byId).filter(Boolean)
    S.ranking.forEach((a,i)=>{if(Number.isFinite(ev.scores?.[i]))a.score=ev.scores[i]})
    S.setBlind(false);pad.meter(null)
    const self=S.self,place=S.ranking.indexOf(self),team=ev.winners?.includes(self.id)
    const draw=!!ev.draw||S.ranking.every(a=>ev.winners?.includes(a.id))
    const reward=ev.rewards?.[self.id]??(draw?40:ev.winners?(team?100:20):([120,60,30][place]??10))
    if(!config.options?.stake)kit.account.earn('派对游戏 · '+game.name,reward)
    const won=ev.winners?team:place===0
    const settlement=done.result?.(draw?0:won?1:-1)
    if(tour){
      lesson.finish();watch(false,false);fast=false
      const stat=['hex','spinner','brawl','chairs','bomb'].includes(game.id)?S.actors.length-place:self.score
      tour.record(ev.rank,stat,ev.winners,draw)
    }
    S.shout(draw?'平局':won?'胜利！':ev.winners?'惜败':`第 ${place+1} 名`,ev.note,!draw&&won?'good':'')
    if(!draw)chime(won?784:392,.3,.12,won?1568:220)
    card.innerHTML=''
    const h=document.createElement('h3');h.textContent=(draw?'平局 · ':won?'胜利 · ':'结束 · ')+game.name
    const p=document.createElement('p');p.textContent=[ev.note,!config.options?.stake&&`到账 ¥${reward}`,!done.receipt&&settlement].filter(Boolean).join('\n')
    const list=document.createElement('ol')
    for(const [i,a] of S.ranking.entries()){
      const li=document.createElement('li');li.className=a.isSelf?'me':''
      const dot=document.createElement('i');dot.style.background=css(a.color)
      const name=document.createElement('span');name.textContent=a.isSelf?'我':a.name
      const mark=document.createElement('em');mark.textContent=draw?'平局':ev.winners?(ev.winners.includes(a.id)?'胜':''):i<3?['冠军','亚军','季军'][i]:''
      if(game.firstPerson)mark.textContent=[mark.textContent,`${a.score} 次击倒`].filter(Boolean).join(' · ')
      if(tour)mark.textContent=[mark.textContent,a.score?String(+a.score.toFixed(1)):a.alive?'在场':'淘汰'].filter(Boolean).join(' · ')
      li.append(dot,name,mark);list.append(li)
    }
    const row=document.createElement('div')
    const again=document.createElement('button');again.type='button';again.className='main'
    again.textContent=authority?'再来一局':'等房主开下一局';again.disabled=!authority
    again.onclick=()=>{again.disabled=true;done.again?.()}
    const exit=document.createElement('button');exit.type='button';exit.textContent='返回校园';exit.onclick=()=>kit.finish()
    row.append(again,exit);card.append(h,p,done.receipt??'',list,row);card.dataset.show='result'
    tour?.result(card,row)
  }

  // ---------------------------------------------------------------- movement
  function moveAcross(a,dx,dz,dt){
    const n=G.collide?Math.max(1,Math.ceil(Math.hypot(dx,dz)/.16)):1
    for(let i=0;i<n;i++){
      const x=a.pos.x,z=a.pos.z
      a.pos.x+=dx/n;a.pos.z+=dz/n
      G.collide?.(a,x,z,dt/n)
    }
  }
  // Reuse the arena's own boundaries, including crates, gates and the hub.
  const probe={pos:new T.Vector3()}
  function clearPath(a,p){
    if(!G.collide)return true
    probe.data=a.data
    const n=Math.ceil(flat(a.pos,p)/.15)
    for(let i=1;i<n;i++){
      const x=a.pos.x+(p.x-a.pos.x)*i/n,z=a.pos.z+(p.z-a.pos.z)*i/n
      probe.pos.set(x,a.pos.y,z);G.collide(probe,x,z,0)
      if(Math.hypot(probe.pos.x-x,probe.pos.z-z)>.015)return false
    }
    return true
  }
  function simulate(a,intent,dt){
    // Somebody out of the game who fell off stays where they landed, out of sight.
    if(!a.alive&&G.killY!=null&&a.pos.y<G.killY-3){a.vy=0;a.speed=0;return}
    const px=a.pos.x,pz=a.pos.z,py=a.pos.y
    const protectedNow=G.protected?.(a)
    if(protectedNow||a.held||a.down>0)interrupt(a)
    // Protected players still run the game's seat lock or respawn clock.
    if(G.simulate?.(a,intent,dt)||protectedNow){
      if(!protectedNow&&!a.held&&(px!==a.pos.x||pz!==a.pos.z))G.collide?.(a,px,pz,dt)
      return
    }
    const frozen=a.down>0||a.held
    if(a.down>0)a.down=Math.max(0,a.down-dt)
    if(a.stun>0)a.stun=Math.max(0,a.stun-dt)
    const k=frozen||!a.alive?0:a.stun>0?.3:1
    const speed=RUN*(G.speedOf?.(a)??1),tx=(intent.x??0)*speed*k,tz=(intent.z??0)*speed*k
    const f=1-Math.exp(-(a.ground?(tx||tz?21:28):4.5)*dt)
    const lunge=a.dash
    a.move.x+=(tx-a.move.x)*f;a.move.z+=(tz-a.move.z)*f
    const drag=Math.exp(-(a.ground?4.2:.9)*dt);a.push.x*=drag;a.push.z*=drag
    if(intent.jump&&a.ground&&!frozen&&!lunge&&a.stun<=0){a.vy=JUMP*(G.jumpOf?.(a)??1);a.ground=false;if(a.isSelf)chime(380,.08,.03,620)}
    a.vy=Math.max(-22,a.vy-GRAVITY*dt)
    a.pos.y+=a.vy*dt
    if(lunge){
      const span=Math.min(dt,lunge.remaining),distance=span*(lunge.evade?STEP_SPEED:DASH)
      moveAcross(a,lunge.dx*distance,lunge.dz*distance,span)
      const progress=(a.pos.x-px)*lunge.dx+(a.pos.z-pz)*lunge.dz
      lunge.span=span;lunge.remaining-=span
      if(progress<distance*.55||lunge.remaining<1e-6){lunge.remaining=0;a.dash=null}
    }else moveAcross(a,(a.move.x+a.push.x)*dt,(a.move.z+a.push.z)*dt,dt)
    const floor=G.floor(a.pos.x,a.pos.z,Math.max(py,a.pos.y),a)
    if(floor!=null&&a.pos.y<=floor+.001&&a.vy<=0){a.pos.y=floor;a.vy=0;a.ground=true}
    else if(floor!=null&&a.ground&&a.vy<=0&&a.pos.y-floor<.3){a.pos.y=floor;a.vy=0}
    else a.ground=false
    a.jumpH=floor==null?0:Math.max(0,a.pos.y-floor)
    a.speed=Math.hypot(a.pos.x-px,a.pos.z-pz)/Math.max(dt,1e-3)
    if(frozen||lunge)return
    // Somebody aiming keeps facing that way while running another.
    if(a.aimUntil>S.now)a.yaw=a.aimYaw
    else if(intent.face!=null)a.yaw=turnTo(a.yaw,intent.face,dt*16)
    else if(intent.x||intent.z)a.yaw=turnTo(a.yaw,yawOf(intent.x,intent.z),dt*17)
  }

  // Somebody on another screen: follow what that screen says.
  function follow(a,dt){
    if(G.protected?.(a)){interrupt(a);G.simulate?.(a,{},dt);return}
    // On the host, resolve a peer's short dash against the same obstacles as a local one.
    if(authority&&a.dash&&melee){simulate(a,{},dt);return}
    const n=a.bot?a.net:net.position(a.id)
    if(a.down>0)a.down=Math.max(0,a.down-dt)
    if(a.stun>0)a.stun-=dt
    if(!n||!a.alive&&S.now-a.outAt>1.6)return
    if(a.teleport&&S.now-a.teleport<.4)return
    if(a.held)return
    const px=a.pos.x,pz=a.pos.z
    want.set(n.x,n.y,n.z)
    if(a.pos.distanceToSquared(want)>36)a.pos.copy(want)
    else{
      const k=1-Math.exp(-13*dt)
      a.pos.y+=(want.y-a.pos.y)*k
      moveAcross(a,(want.x-px)*k,(want.z-pz)*k,dt)
    }
    a.yaw=a.aimUntil>S.now?a.aimYaw:turnTo(a.yaw,n.yaw,dt*12)
    const speed=Math.hypot(a.pos.x-px,a.pos.z-pz)/Math.max(dt,1e-3)
    a.speed+=(Math.min(speed,(n.v??speed)+2)-a.speed)*Math.min(1,dt*10)
    const floor=G.floor(a.pos.x,a.pos.z,a.pos.y+.05,a)
    a.jumpH=floor==null?0:Math.max(0,a.pos.y-floor)
    a.ground=a.jumpH<.05
    a.vy=a.ground?0:(a.pos.y-py(a))/Math.max(dt,1e-3)
    a.lastY=a.pos.y
  }
  const py=a=>a.lastY??a.pos.y

  function separate(dt){
    const list=S.actors
    for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
      const a=list[i],b=list[j]
      // Somebody seated or strapped in stays where they are.
      const mine=a.local&&!a.fixed&&!G.protected?.(a),theirs=b.local&&!b.fixed&&!G.protected?.(b)
      if(!a.alive||!b.alive||a.held||b.held||!mine&&!theirs||Math.abs(a.pos.y-b.pos.y)>1.2)continue
      const dx=b.pos.x-a.pos.x,dz=b.pos.z-a.pos.z,d=Math.hypot(dx,dz),gap=(G.radius??RADIUS)*2-d
      if(gap<=0)continue
      const nx=d>1e-4?dx/d:1,nz=d>1e-4?dz/d:0,both=mine&&theirs?.5:1
      // Somebody on another screen is shown where they were a moment ago. Never
      // walk into them, but only ease away otherwise, or the two screens end up
      // shoving each other across the floor.
      const room=(who,other,sign)=>other.local?gap*both
        :Math.min(gap,Math.max(0,sign*((who.pos.x-who.fromX)*nx+(who.pos.z-who.fromZ)*nz))+1.2*dt)
      if(mine){const k=room(a,b,1);moveAcross(a,-nx*k,-nz*k,dt)}
      if(theirs){const k=room(b,a,-1);moveAcross(b,nx*k,nz*k,dt)}
    }
  }

  function vulnerable(a,b){
    return b!==a&&b.alive&&b.invuln<=0&&b.down<=0&&!b.held&&!b.fixed&&S.now>=b.guardUntil&&
      S.now-b.stepAt>=STEP_TIME&&!G.protected?.(b)&&!G.friendly?.(a,b)
  }
  function strike(a){
    if(!melee||!canAct(a)||G.noPunch?.(a)||a.fixed)return
    const f=facing(a)
    let best=null,score=Infinity
    for(const b of S.actors){
      if(!vulnerable(a,b))continue
      const dx=b.pos.x-a.pos.x,dz=b.pos.z-a.pos.z,d=Math.hypot(dx,dz)
      if(d>(G.reach??REACH)||Math.abs(b.pos.y-a.pos.y)>1.3)continue
      const front=(dx*f.x+dz*f.z)/(d||1)
      if(front<.5||Math.abs(dx*f.z-dz*f.x)>.86)continue
      const s=d-front*1.25
      if(s<score&&clearPath(a,b.pos)){score=s;best=b}
    }
    if(G.punch?.(a,best))return
    if(best)S.hit(best,a,{dir:f,force:G.punchForce??6.5})
  }

  // First contact of two moving bodies over this frame, before crowd separation.
  // A blocked charge, glancing contact or movement away from us isn't a tackle.
  function contactTime(a,b,t,dt){
    const x=b.fromX-a.fromX,z=b.fromZ-a.fromZ,dx=a.pos.x-a.fromX,dz=a.pos.z-a.fromZ
    const vx=dx-(b.pos.x-b.fromX),vz=dz-(b.pos.z-b.fromZ),v2=vx*vx+vz*vz
    const closing=x*vx+z*vz,disc=closing*closing-v2*(x*x+z*z-.78*.78)
    if(closing<=0||disc<0||v2<1e-9)return Infinity
    const u=Math.max(0,(closing-Math.sqrt(disc))/v2)
    if(u>1)return Infinity
    const nx=x-vx*u,nz=z-vz*u,d=Math.hypot(nx,nz)
    if(d<.01||nx*t.dx+nz*t.dz<.6*d||nx*dx+nz*dz<5*d*t.span||nx*vx+nz*vz<2.2*d*dt)return Infinity
    return u
  }
  function tackles(dt){
    for(const a of S.actors){
      const t=a.tackle
      if(!t)continue
      if(!canAct(a)||a.fixed||!t.span){interrupt(a);continue}
      let found=null,first=Infinity
      for(const b of S.actors){
        if(!vulnerable(a,b)||Math.abs(b.pos.y-a.pos.y)>1.2)continue
        const u=contactTime(a,b,t,dt)
        if(u<first&&clearPath(a,b.pos)){found=b;first=u}
      }
      if(found){
        S.emit({e:'contact',id:a.id,x:round(a.fromX+(a.pos.x-a.fromX)*first),z:round(a.fromZ+(a.pos.z-a.fromZ)*first)})
        if(!G.punch?.(a,found))S.hit(found,a,{dir:{x:t.dx,z:t.dz},force:G.tackleForce??8.8,up:3.6,down:G.tackleDown??1.1})
      }else if(!t.remaining){a.tackle=null;if(!G.noWhiff)S.emit({e:'whiff',id:a.id})}
    }
  }

  // ---------------------------------------------------------------- drawing
  function spark(x,y,z,words){
    const s=makeTextSprite(words,'rgba(255,214,70,.95)','#5a2b00',34,14,6)
    s.position.set(x,y,z);group.add(s);sparks.push({s,at:S.now,y})
  }
  S.spark=spark
  function animate(a,dt){
    const root=a.person.root
    const gone=!a.alive&&S.now-a.outAt>1.6
    root.visible=!gone&&!G.hidden?.(a)
    a.tag.visible=root.visible&&!G.hideTag?.(a)&&kit.state.nameTags!==false
    if(gone)return
    // Lunging leans the whole body forward.
    const lean=(S.now-a.leanAt)/.32
    root.position.copy(a.pos);root.rotation.set(melee&&lean<1&&a.down<=0?-.8*Math.sin(Math.PI*lean):0,a.yaw,0,'YXZ')
    if(G.animate?.(a,dt))return
    const v=a.down>0?0:Math.min(a.speed,RUN*1.35)
    if(v>.05)a.phase+=gaitPhase(v*dt,v)
    const full=a.isSelf||!a.bot
    if(a.down>0)a.person.fall(S.now,(1-a.down/a.downTotal)*fallDuration,a.fallSide,false)
    else a.person.animate(S.now,a.phase,v,false,a.jumpH,false,false,false,null,full?{forward:1,lateral:0,vertical:a.vy}:null)
    if(!full)a.person.detail?.(S.now,camera.position.distanceTo(a.pos))
    const age=S.now-a.punchAt
    if(melee&&a.down<=0&&!a.held&&!G.protected?.(a)){
      const flinch=(S.now-a.flinchAt)/.27,miss=(S.now-a.missAt)/WHIFF,step=(S.now-a.stepAt)/.23
      if(flinch<1||miss<1||step<1||age<punchTime){
        const model=a.person.avatar?.model||root.getObjectByName('CampusAvatar')
        if(model&&flinch<1)leanChest(model,root,'Chest',-.32*Math.sin(Math.PI*flinch),a.fallSide*.13*Math.sin(Math.PI*flinch))
        else if(model&&miss<1)leanChest(model,root,'Chest',.48*Math.sin(Math.PI*miss),.14*Math.sin(2*Math.PI*miss))
        else if(model&&step<1)leanChest(model,root,'Chest',.38*Math.sin(Math.PI*step))
        else if(age<punchTime){const ph=punchPhase(age);if(ph)punchPose(model,root,a.side,ph.w,ph.k)}
      }
    }
    a.tag.position.set(a.pos.x,a.pos.y+(a.down>0?1.15:2.08),a.pos.z)
    G.decorate?.(a,dt)
  }

  function look(dt){
    if(game.firstPerson){
      G.camera(camera,dt)
      return
    }
    const spin=Number(turning.has('KeyE'))-Number(turning.has('KeyQ'))+edge
    if(spin&&!blind&&S.phase!=='over')turn(spin*dt*2.2,0)
    let target=S.self
    if(!target.alive){
      const alive=S.alive()
      if(alive.length)target=alive[spectate%alive.length]
    }
    const view=G.view?.(target)
    if(view){
      if(S.now-lastTurn>1.8)offset=T.MathUtils.damp(offset,0,3,dt)
      state.yaw=view.yaw+offset
    }
    // Anchor the view to the player, keeping the feet and the next landing in
    // frame independently of map size. Only part of a jump reaches the camera.
    const portrait=camera.aspect<.83,damp=T.MathUtils.damp
    const fov=(portrait?69:60)+(wideView?6:0)
    const nextFov=snapped?damp(camera.fov,fov,10,dt):fov
    if(Math.abs(camera.fov-nextFov)>.005){camera.fov=nextFov;camera.updateProjectionMatrix()}
    const tan=Math.tan(camera.fov*Math.PI/360),pitch=clamp(kit.pitch()+(wideView?.13:0),.12,.88)
    const dist=(view?9.6:surfaceView?5.65:5.85)*(wideView?1.38:1)*zoom
    angle=snapped?turnTo(angle,state.yaw,(view?4.3:10)*dt):state.yaw
    range=snapped?damp(range,dist,10,dt):dist
    tilt=snapped?damp(tilt,pitch,12,dt):pitch
    const height=Math.max(G.camFloor??-1e9,target.pos.y-Math.min(1.2,target.jumpH)*.68)+(view?.68:.9)
    want.set(target.pos.x,height,target.pos.z)
    if(!snapped||focus.distanceToSquared(want)>36)focus.copy(want)
    else{
      focus.x=damp(focus.x,want.x,24,dt);focus.z=damp(focus.z,want.z,24,dt)
      focus.y=damp(focus.y,want.y,9,dt)
    }
    const boom=tilt+Math.atan(tan*(portrait?.19:.215)),back=Math.cos(boom)*range
    camera.position.set(focus.x-Math.sin(angle)*back,focus.y+Math.sin(boom)*range,focus.z+Math.cos(angle)*back)
    camera.rotation.set(-tilt,-angle,0,'YXZ');snapped=true
    for(const a of S.actors)if(a.tag.visible){
      const pixels=a.isSelf?17:13
      const height=pixels*camera.position.distanceTo(a.tag.position)*2*tan/innerHeight
      a.tag.scale.copy(a.labelSize).multiplyScalar(clamp(height/a.labelSize.y,1,17))
      a.tag.center.y=.16
    }
  }

  function panel(){
    const h=G.hud?.()??{}
    text(info,h.info??'')
    if(tour){
      const alive=S.alive(),observing=!S.self.alive&&S.phase==='play',allow=canFast()
      if(!allow)fast=false
      watch(observing&&alive.length>1,allow)
      const target=observing?alive[spectate%alive.length]:S.self
      const focus=observing?`观战 ${target?.name??''}${fast?' · 4 倍':''}`:tour.goal
      const value=target&&target.score?` · ${+target.score.toFixed(1)} 分`:''
      text(summary,`${tour.label?tour.label+' · ':''}${focus}${value} · 剩 ${alive.length}/${S.actors.length}`)
    }
    if(dashes){const left=DASH_WAIT-(S.now-S.self.dashAt);S.label('dash',left>0?`冲刺 ${Math.ceil(left)}`:'冲刺')}
    if(canSidestep){const left=STEP_WAIT-(S.now-S.self.stepAt);S.label('evade',left>0?`闪避 ${Math.ceil(left)}`:'闪避')}
    text(timeText,h.time!=null?`${Math.floor(Math.max(0,h.time)/60)}:${String(Math.floor(Math.max(0,h.time)%60)).padStart(2,'0')}`:'')
    if(tour&&S.phase==='intro')text(timeText,`${Math.max(0,Math.ceil(3.5-S.now))} 秒`)
    else if(tour&&h.time==null)text(timeText,`已过 ${Math.floor(S.time)} 秒`)
    const rows=(h.order??S.actors).map(a=>[a,h.tag?.(a)??(a.alive?'':'出局')])
    text(rosterCount,`${rows.filter(([a])=>a.alive).length}/${rows.length}`)
    const key=rows.map(([a,t])=>a.id+':'+t+a.alive).join('|')
    if(roster.dataset.key===key)return
    roster.dataset.key=key
    roster.replaceChildren(...rows.map(([a,tag])=>{
      const li=document.createElement('li');li.className=(a.alive?'':'out')+(a.isSelf?' me':'')
      const dot=document.createElement('i');dot.style.background=css(a.color)
      const name=document.createElement('span');name.textContent=a.isSelf?'我':a.name
      const em=document.createElement('em');em.textContent=tag
      li.append(dot,name,em);return li
    }))
  }

  // ---------------------------------------------------------------- network
  function pack(){
    return {t:'s',rev:++revision,c:round(S.time),ph:S.phase,
      a:S.actors.map(a=>[a.bot?round(a.pos.x):0,a.bot?round(a.pos.y):0,a.bot?round(a.pos.z):0,a.bot?round(a.yaw):0,a.bot?round(a.speed):0,
        round(a.down),a.punches,a.alive?1:0,a.score,a.flag,a.dashes,
        round(Math.min(1,S.now-a.punchAt)),round(Math.min(1,S.now-a.stepAt)),round(Math.min(1,S.now-a.leanAt))]),
      g:G.pack?.()}
  }
  function unpack(d){
    // Glide toward the authority's clock so that moving hazards do not jump.
    if(Math.abs(d.c-S.time)<.6)S.time+=(d.c-S.time)*.2;else S.time=d.c
    if(S.phase==='intro'&&d.ph==='play')S.now=Math.max(S.now,3.5)
    d.a.forEach(([x,y,z,yaw,v,down,punches,alive,score,flag,lunges,pAge=0,sAge=1,dAge=0],i)=>{
      const a=S.actors[i];if(!a)return
      if(a.bot)a.net={x,y,z,yaw,v}
      if(!a.isSelf){
        if(punches>a.punches){a.punchAt=S.now-pAge;a.side=punches%2?'R':'L';a.punches=punches}
        a.flag=flag
        if(lunges>a.dashes){a.dashes=lunges;a.leanAt=S.now-dAge}
        if(sAge<.23)a.stepAt=S.now-sAge
        if(down>a.down+.15){a.down=down;a.downTotal=Math.max(down,1.5)}
      }
      a.score=score
      if(!alive&&a.alive)apply({e:'out',id:a.id})
    })
    if(d.g!==undefined)G.unpack?.(d.g)
  }

  S.receive=(from,d)=>{
    if(authority){
      const a=S.byId(from)
      if(!a||a.bot)return
      if(d.t==='leave')return S.drop(from)
      if(d.t!=='act'||G.protected?.(a))return
      if(d.a==='flag'){a.flag=d.v|0;return}
      if(d.a==='special'){
        if([d.x,d.y,d.z].every(Number.isFinite)&&(!game.firstPerson||flat(a.pos,d)<2.4&&Math.abs(d.y-a.pos.y)<1.5)){
          if(game.firstPerson){
            moveAcross(a,d.x-a.pos.x,d.z-a.pos.z,0)
            // A jump can put the firing eye above cover between position packets.
            if(d.v?.op==='fire'){
              const base=G.floor(a.pos.x,a.pos.z,a.pos.y,a)
              if(base!=null)a.pos.y=clamp(d.y,base,base+JUMP*JUMP/(2*GRAVITY))
            }
          }
          else a.pos.set(d.x,d.y,d.z)
          if(Number.isFinite(d.yaw))a.yaw=d.yaw
        }
        G.special?.(a,d.v);return
      }
      if(!melee||!canAct(a)||!Number.isFinite(d.yaw)||!['punch','dash','evade'].includes(d.a))return
      if(d.seq!=null){
        if(!Number.isSafeInteger(d.seq)||d.seq<=a.lastAction)return
        a.lastAction=d.seq
      }
      const started=d.a==='punch'?startPunch(a,d.yaw):startDash(a,d.yaw,d.a==='evade')
      if(started&&Number.isFinite(d.x)&&Number.isFinite(d.z)&&flat(a.pos,d)<2.4&&clearPath(a,d)){
        moveAcross(a,d.x-a.pos.x,d.z-a.pos.z,0)
      }
      return
    }
    if(from!==config.authority||S.phase==='over')return
    // Validate the whole snapshot before updating the shared clock and scores.
    // Event-only actions such as a respawn can still arrive after a newer snapshot.
    if(d.t==='s'){
      if(d.rev!=null){
        if(!Number.isSafeInteger(d.rev)||d.rev<=Math.max(lastSnapshot,lastEvent))return
        lastSnapshot=d.rev
      }
      unpack(d)
    }else if(d.t==='ev'){
      if(d.rev!=null){
        if(!Number.isSafeInteger(d.rev)||d.rev<=lastEvent)return
        lastEvent=d.rev
      }
      apply(d.ev)
    }else if(d.t==='abort'){kit.notice('房主结束了这局游戏。');kit.finish()}
  }
  // A friend closed the game: a computer player takes over for them.
  S.drop=id=>{
    const a=S.byId(id)
    if(!a||a.bot||!authority)return
    a.bot=true;a.local=true;a.name+='（AI）';a.flag=0
    S.feed(`${a.name} 接手了`)
  }

  // ---------------------------------------------------------------- the round
  G=game.create(S)
  S.game=G
  // The controls stay up through the countdown and the first moments.
  let hinting=true
  pad.hint()
  const spawns=S.actors.map((a,i)=>G.spawn(i,S.actors.length,a))
  if(G.waterY==null&&G.killY!=null)G.waterY=G.killY+1
  S.actors.forEach((a,i)=>{
    const s=spawns[i]
    a.pos.set(s.x,s.y??G.floor(s.x,s.z,100,a)??0,s.z);a.yaw=s.yaw??0
  })
  state.yaw=-S.self.yaw
  kit.setPitch(game.firstPerson?0:surfaceView?.42:game.id==='red'?.23:G.view?.29:.32)

  // Explain the game while the countdown runs.
  card.innerHTML=`<h3></h3><small></small><p></p><em></em>`
  card.querySelector('h3').textContent=game.name
  card.querySelector('small').textContent='参考：'+game.ref
  card.querySelector('p').textContent=G.rules??game.brief
  card.dataset.show='intro'
  const tour=eligible(game.id)?done.tour:null
  const choose=eligible(game.id)&&config.options?.level?botDriver(config.seed,config.options.level):null
  let lesson,watch,summary,fast=false
  const canFast=()=>authority&&S.phase==='play'&&!S.self.alive&&S.alive().length>0&&S.alive().every(a=>a.bot)
  if(tour){
    hud.classList.add('tour-arena')
    summary=document.createElement('small');el('header').append(summary)
    lesson=guide(hud,game,tour,G.rules,tools,kit.finish)
    watch=watchTools(tools,()=>{spectate++;snapped=false},()=>fast=canFast()&&!fast)
    card.querySelector('p').textContent=tour.goal
    card.querySelector('small').textContent=tour.label
    card.classList.add('tour-countdown')
  }

  function evadeCharge(a,intent){
    if(!canSidestep||!canAct(a)||a.dash||!a.ground||S.now-a.stepAt<STEP_WAIT||intent.jump||!(intent.x||intent.z))return false
    for(const other of S.actors){
      const t=other.tackle
      if(!t||other===a||a.noticed===t||S.now-t.at<.08||G.friendly?.(other,a))continue
      const dx=a.pos.x-other.pos.x,dz=a.pos.z-other.pos.z,along=dx*t.dx+dz*t.dz,side=dx*t.dz-dz*t.dx
      if(along<.85||along>2.7||Math.abs(side)>.72)continue
      a.noticed=t
      if(S.rng()>.36*a.skill)continue
      for(const sign of [side<0?-1:1,side<0?1:-1]){
        const x=a.pos.x+t.dz*sign*2,z=a.pos.z-t.dx*sign*2
        if(G.floor(x,z,a.pos.y,a)!=null&&clearPath(a,{x,z}))return startDash(a,yawOf(x-a.pos.x,z-a.pos.z),true)
      }
    }
    return false
  }
  function update(t,dt){
    if(leaving)return
    lesson?.tick(dt)
    if(lesson?.paused)return
    const steps=fast&&canFast()?4:1
    for(let i=0;i<steps;i++){
      step(t,dt)
      if(S.phase==='over'||leaving)break
    }
  }
  function step(t,dt){
    // A slow renderer must not stretch the countdown. Keep movement steps bounded.
    S.now+=Math.min(dt,S.phase==='intro'?.12:.05)
    dt=Math.min(dt,.05)
    if(S.phase==='intro'){
      const left=Math.ceil(3.5-S.now)
      card.querySelector('em')&&text(card.querySelector('em'),left>0?`${left} 秒后开始`:'')
      if(left!==shownCount&&left>0&&left<=3){shownCount=left;S.shout(String(left));chime(520,.12,.1)}
      if(S.now>=3.5){
        S.phase='play';delete card.dataset.show;S.shout('开始！','', 'good');chime(880,.25,.14,1320)
        G.start?.()
      }
    }else if(S.phase==='play')S.time+=dt
    if(hinting&&(S.phase==='over'||S.time>7)){hinting=false;pad.hint('')}

    // Apply keyboard turns before movement, firing and the replicated pose.
    if(game.firstPerson&&S.phase!=='over'&&!G.protected?.(S.self)){
      state.yaw+=(Number(turning.has('KeyE'))-Number(turning.has('KeyQ')))*dt*2.2
      S.self.yaw=-state.yaw
    }
    for(const a of S.actors){
      a.fromX=a.pos.x;a.fromZ=a.pos.z
      if(a.invuln>0)a.invuln-=dt
      if(!a.local){follow(a,dt);continue}
      let intent={x:0,z:0,jump:false}
      if(a.isSelf){
        if(S.phase==='play'&&a.alive&&!G.protected?.(a)){
          if(buffered){
            if(buffered.until+.05<S.now||!canAct(a)||a.dash)buffered=null
            else if(S.now-a.punchAt>=punchCooldown)swing(a,buffered.yaw)
          }
          const s=pad.stick,yaw=state.yaw
          intent.x=Math.cos(yaw)*s.x-Math.sin(yaw)*s.z
          intent.z=Math.sin(yaw)*s.x+Math.cos(yaw)*s.z
          intent.jump=!!a.wantJump||pad.held('jump')
          intent.stick=s
          G.input?.(a,intent)
        }
        a.wantJump=false
      }else if(S.phase==='play'&&a.alive&&!G.protected?.(a)){
        intent=(choose?choose(a,dt,(actor,elapsed)=>G.bot(actor,elapsed)):G.bot(a,dt))??intent
        if(!evadeCharge(a,intent)){
          if(intent.punch)startPunch(a,intent.face??a.yaw)
          if(intent.dash!=null)startDash(a,intent.dash)
          if(intent.special)G.special?.(a,intent.special)
        }
      }
      simulate(a,intent,dt)
    }
    // Friends watching see my walking speed, not the one from before the round.
    state.speed=S.self.speed
    if(authority&&S.phase==='play'&&canSidestep)tackles(dt)
    separate(dt)
    if(authority&&S.phase==='play'){
      for(const a of S.actors){
        if(a.striking&&S.now-a.punchAt>=punchStrike){a.striking=false;if(a.alive)strike(a)}
        if(a.alive&&G.killY!=null&&a.pos.y<G.killY){
          if(G.fell)G.fell(a)
          else S.out(a,'掉下去了')
        }
      }
      G.tick?.(dt)
    }
    G.local?.(dt)
    G.render?.(dt)
    for(const a of S.actors)animate(a,dt)
    // A name plate right in front of the lens would fill the screen.
    for(const a of S.actors)if(a.tag.visible&&camera.position.distanceToSquared(a.tag.position)<20)a.tag.visible=false
    for(let i=sparks.length-1;i>=0;i--){
      const p=sparks[i],age=S.now-p.at
      p.s.position.y=p.y+age*.9;p.s.material.opacity=Math.max(0,1-age/.8)
      if(age>.8){p.s.removeFromParent();p.s.material.map.dispose();p.s.material.dispose();sparks.splice(i,1)}
    }
    look(dt)
    panel()
    if(authority&&S.now-lastSent>=(net.slow?.()? .2:.09)){lastSent=S.now;S.send(pack())}
  }

  function dispose(){
    if(leaving)return
    leaving=true
    if(S.phase!=='over'&&others().length)S.send({t:authority?'abort':'leave'},authority?undefined:config.authority)
    for(const off of listeners)off()
    pad.dispose();hud.remove()
    for(const a of S.actors){
      a.tag.material.map.dispose();a.tag.material.dispose()
      if(!a.isSelf)a.person.root.removeFromParent()
    }
    for(const p of sparks){p.s.material.map.dispose();p.s.material.dispose()}
    G.dispose?.()
    art.dispose()
    hero.root.visible=true;hero.root.rotation.x=hero.root.rotation.z=0;hero.root.rotation.order='XYZ'
    done.closed?.()
  }

  return {own:true,aims:!game.mouse,stage:S,update,press(){},dispose}
}
