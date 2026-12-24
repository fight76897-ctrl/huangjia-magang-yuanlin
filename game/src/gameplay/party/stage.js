// One party game on screen: the players, how they move, hit and fall, the
// camera, the panel, and keeping friends' screens in step. The inviter's game
// decides what happens; everybody moves their own character.
import * as T from 'three'
import {student,gaitPhase,fallDuration} from '../../actors/player/people.js'
import {punchPhase,punchPose,punchStrike,punchTime} from '../../actors/animation/upper-body.js'
import {sanitize} from '../../actors/wardrobe/character-editor.js'
import {makeTextSprite} from '../multiplayer/remote-players.js'
import {courtPad} from '../sports/court/court-pad.js'
import {shapes,seeded} from './arena.js'
import './party.css'

const {clamp}=T.MathUtils
export const RUN=4.8
const GRAVITY=18,JUMP=6.2,RADIUS=.36,REACH=1.75
// A dash is a short lunge: fast, straight, and costly when it hits nobody.
const DASH=11,DASH_TIME=.25,DASH_WAIT=2.6,WHIFF=.65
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
  const dashes=game.dash??'tackle'

  // ---------------------------------------------------------------- the players
  for(const [index,p] of config.players.entries()){
    const a={...p,index,pos:new T.Vector3(),move:new T.Vector3(),push:new T.Vector3(),vy:0,yaw:0,speed:0,phase:index*1.7,
      alive:true,outAt:0,down:0,downTotal:1,stun:0,hits:0,hitAt:-9,invuln:0,punches:0,punchAt:-9,striking:false,side:'R',fallSide:1,
      ground:true,jumpH:0,score:0,flag:0,data:{},person:null,tag:null,goal:null,think:S.rng(),skill:.85+S.rng()*.3,
      dash:null,dashAt:-9,dashes:0,tackle:null,leanAt:-9,aimYaw:0,aimUntil:-9}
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
    ...(dashes?[action('dash','冲刺','Shift',['ShiftLeft','ShiftRight','KeyL'])]:[])
  ],{hint:{keys:(game.keys??'WASD 移动 · 空格 跳 · 左键或 R 朝鼠标处出拳 · Shift 冲刺扑人，扑空会踉跄 · 右键拖动或 Q/E 转视角').split(' · ').join('\n'),
    touch:game.touch??'摇杆移动 · 拖动画面转视角'}})
  pad.listen(id=>press(id),id=>release(id))
  pad.show(true)
  document.querySelector('#courtPad')?.classList.add('party')
  const turning=new Set()
  on(window,'keydown',e=>{if(e.code==='KeyQ'||e.code==='KeyE'){e.preventDefault();turning.add(e.code)}})
  on(window,'keyup',e=>turning.delete(e.code))
  on(window,'blur',()=>turning.clear())

  // ------------------------------------------------------- aiming with a mouse
  // The left button hits toward the pointer, the right one turns the view (or,
  // clicked without dragging, uses the second action).
  const canvas=document.querySelector('#scene')
  const ray=new T.Raycaster(),ndc=new T.Vector2(),level=new T.Plane(new T.Vector3(0,1,0),0),point=new T.Vector3()
  let pointer=null,mouseUser=false,clicking=false,right=null,canvasRect=null
  on(window,'resize',()=>{canvasRect=null})
  on(window,'pointermove',e=>{if(e.pointerType==='mouse')pointer={x:e.clientX,y:e.clientY}})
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
    const p=mouseUser&&S.cursor()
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
  S.meter=(...v)=>pad.meter(...v)
  S.setBlind=(on,words='')=>{if(blind!==on){blind=on;veil.hidden=!on}if(on)text(veil.firstElementChild,words)}
  S.feed=words=>{
    const line=document.createElement('li');line.className='pt-feed';line.textContent=words
    roster.after(line);setTimeout(()=>line.remove(),2600)
  }

  // ---------------------------------------------------------------- actions
  function canAct(a){return S.phase==='play'&&a.alive&&a.down<=0&&a.stun<=0&&!a.held}
  S.canAct=canAct
  function startPunch(a){
    if(!canAct(a)||S.now-a.punchAt<.55||G.noPunch?.(a))return false
    a.punchAt=S.now;a.punches++;a.striking=true;a.side=a.punches%2?'R':'L'
    if(a.isSelf)chime(200,.07,.04,120)
    return true
  }
  S.punchStart=startPunch
  function startDash(a,yaw){
    if(!dashes||!canAct(a)||a.fixed||a.local&&!a.ground||S.now-a.dashAt<DASH_WAIT)return false
    a.dashAt=a.leanAt=S.now;a.dashes++;a.yaw=yaw;a.aimUntil=-9
    const dx=-Math.sin(yaw),dz=-Math.cos(yaw)
    a.dash={until:S.now+DASH_TIME,dx,dz}
    if(authority&&dashes==='tackle')a.tackle={at:S.now,x:a.pos.x,z:a.pos.z,dx,dz}
    if(a.isSelf)chime(240,.14,.06,90)
    return true
  }
  S.dashStart=startDash
  // The player lunges the way they are running, else the way they look.
  function dash(a){
    const s=pad.stick,yaw=state.yaw,x=Math.cos(yaw)*s.x-Math.sin(yaw)*s.z,z=Math.sin(yaw)*s.x+Math.cos(yaw)*s.z
    const heading=Math.hypot(x,z)>.2?yawOf(x,z):S.aim()??a.yaw
    if(startDash(a,heading)&&!authority)S.send({t:'act',a:'dash',yaw:heading,x:a.pos.x,y:a.pos.y,z:a.pos.z},config.authority)
  }
  function press(id){
    const a=S.self
    if(S.phase==='over')return
    if(!a.alive){if(id==='punch')spectate++;return}
    if((id==='punch'||id==='special')&&canAct(a)){
      const yaw=S.aim()
      if(yaw!=null){a.yaw=a.aimYaw=yaw;a.aimUntil=S.now+punchTime}
    }
    if(G.press?.(a,id))return
    if(S.phase!=='play')return
    if(id==='jump'){a.wantJump=true;return}
    if(id==='dash')return dash(a)
    if(id==='punch'){
      if(!startPunch(a))return
      if(!authority)S.send({t:'act',a:'punch',yaw:a.yaw,x:a.pos.x,y:a.pos.y,z:a.pos.z},config.authority)
      return
    }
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
  S.emit=ev=>{apply(ev);S.send({t:'ev',ev})}
  S.hit=(target,by,{force=7,up=3,stun=.35,down,dir,quiet}={})=>{
    if(!authority||!target.alive||target.invuln>0)return false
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
  S.end=(rank,{note='',winners,rewards}={})=>{
    if(!authority||S.phase==='over')return
    S.emit({e:'end',rank:rank.map(a=>a.id),note,winners:winners?.map(a=>a.id),rewards})
  }
  // Last one standing wins; the earlier somebody dropped out, the lower they rank.
  S.standings=(score=a=>a.score)=>[...S.alive().sort((a,b)=>score(b)-score(a)),...[...S.outs].reverse()]
  S.survive=(left=1,note='')=>{if(S.alive().length<=left)S.end(S.standings(),{note});return S.phase==='over'}

  function apply(ev){
    const a=ev.id!=null?S.byId(ev.id):null
    if(ev.e==='hit'&&a){
      a.stun=ev.stun;a.invuln=.25;a.fallSide=ev.side
      if(ev.down>0){a.down=a.downTotal=ev.down}
      if(a.local){a.push.x=ev.px;a.push.z=ev.pz;a.vy=Math.max(a.vy,ev.vy);a.ground=false;a.dash=null}
      if(!ev.quiet){spark(a.pos.x,a.pos.y+1.25,a.pos.z,ev.down>0?'砰！':'啪！');if(a.isSelf||ev.by===S.self.id)chime(ev.down>0?120:170,.12,.1,70)}
    }else if(ev.e==='out'&&a&&a.alive){
      a.alive=false;a.outAt=S.now;S.outs.push(a);a.down=a.downTotal=Math.max(a.down,1.6)
      spark(a.pos.x,a.pos.y+1.6,a.pos.z,'淘汰')
      if(a.isSelf){S.shout('你被淘汰了',ev.why||'点 J 换个人看','bad');chime(330,.4,.12,110);spectate=0}
      else S.feed(`${a.name} 淘汰了${ev.why?' · '+ev.why:''}`)
    }else if(ev.e==='spawn'&&a){
      a.pos.set(ev.x,ev.y,ev.z);a.yaw=ev.yaw;a.vy=0;a.push.set(0,0,0);a.move.set(0,0,0);a.down=a.stun=0;a.invuln=1;a.ground=true
      a.net=null;a.teleport=S.now;a.dash=a.tackle=null
      if(a.isSelf)snapped=false
    }else if(ev.e==='shout'){
      if(!ev.to||ev.to===S.self.id)S.shout(ev.title,ev.sub,ev.tone)
      if(ev.beep)chime(...ev.beep)
    }else if(ev.e==='whiff'&&a){
      a.stun=Math.max(a.stun,WHIFF)
      if(a.local){a.dash=null;a.move.multiplyScalar(.25)}
      spark(a.pos.x,a.pos.y+1.5,a.pos.z,'扑空')
      if(a.isSelf)chime(130,.2,.08,70)
    }else if(ev.e==='splash'){
      spark(ev.x,(G.waterY??-1.3),ev.z,'扑通！');chime(160,.3,.1,80)
    }else if(ev.e==='end')finish(ev)
    G.apply?.(ev,a)
  }

  function finish(ev){
    S.phase='over';overAt=S.now;S.ranking=ev.rank.map(S.byId).filter(Boolean)
    S.setBlind(false);pad.meter(null)
    const self=S.self,place=S.ranking.indexOf(self),team=ev.winners?.includes(self.id)
    const reward=ev.rewards?.[self.id]??(ev.winners?(team?100:20):([120,60,30][place]??10))
    kit.account.earn('派对游戏 · '+game.name,reward)
    const won=ev.winners?team:place===0
    S.shout(won?'胜利！':ev.winners?'惜败':`第 ${place+1} 名`,ev.note,won?'good':'')
    chime(won?784:392,.3,.12,won?1568:220)
    card.innerHTML=''
    const h=document.createElement('h3');h.textContent=(won?'胜利 · ':'结束 · ')+game.name
    const p=document.createElement('p');p.textContent=(ev.note?ev.note+' · ':'')+`到账 ¥${reward}`
    const list=document.createElement('ol')
    for(const [i,a] of S.ranking.entries()){
      const li=document.createElement('li');li.className=a.isSelf?'me':''
      const dot=document.createElement('i');dot.style.background=css(a.color)
      const name=document.createElement('span');name.textContent=a.isSelf?'我':a.name
      const mark=document.createElement('em');mark.textContent=ev.winners?(ev.winners.includes(a.id)?'胜':''):i<3?['冠军','亚军','季军'][i]:''
      li.append(dot,name,mark);list.append(li)
    }
    const row=document.createElement('div')
    const again=document.createElement('button');again.type='button';again.className='main'
    again.textContent=authority?'再来一局':'等房主开下一局';again.disabled=!authority
    again.onclick=()=>{again.disabled=true;done.again?.()}
    const exit=document.createElement('button');exit.type='button';exit.textContent='返回校园';exit.onclick=()=>kit.finish()
    row.append(again,exit);card.append(h,p,list,row);card.dataset.show='result'
  }

  // ---------------------------------------------------------------- movement
  function simulate(a,intent,dt){
    // Somebody out of the game who fell off stays where they landed, out of sight.
    if(!a.alive&&G.killY!=null&&a.pos.y<G.killY-3){a.vy=0;a.speed=0;return}
    if(G.simulate?.(a,intent,dt))return
    const frozen=a.down>0||a.held
    if(a.down>0)a.down=Math.max(0,a.down-dt)
    if(a.stun>0)a.stun-=dt
    const k=frozen||!a.alive?0:a.stun>0?.3:1
    const speed=RUN*(G.speedOf?.(a)??1),tx=intent.x*speed*k,tz=intent.z*speed*k
    const f=Math.min(1,(a.ground?13:3.5)*dt)
    const lunge=!frozen&&a.dash&&S.now<a.dash.until?a.dash:null
    if(lunge){a.move.x=lunge.dx*DASH;a.move.z=lunge.dz*DASH}
    else{a.move.x+=(tx-a.move.x)*f;a.move.z+=(tz-a.move.z)*f}
    const drag=Math.exp(-(a.ground?4.2:.9)*dt);a.push.x*=drag;a.push.z*=drag
    if(intent.jump&&a.ground&&!frozen&&!lunge&&a.stun<=0){a.vy=JUMP*(G.jumpOf?.(a)??1);a.ground=false;if(a.isSelf)chime(380,.08,.03,620)}
    a.vy=Math.max(-22,a.vy-GRAVITY*dt)
    const px=a.pos.x,pz=a.pos.z,py=a.pos.y
    a.pos.x+=(a.move.x+a.push.x)*dt;a.pos.z+=(a.move.z+a.push.z)*dt;a.pos.y+=a.vy*dt
    G.collide?.(a,px,pz,dt)
    const floor=G.floor(a.pos.x,a.pos.z,Math.max(py,a.pos.y),a)
    if(floor!=null&&a.pos.y<=floor+.001&&a.vy<=0){a.pos.y=floor;a.vy=0;a.ground=true}
    else if(floor!=null&&a.ground&&a.vy<=0&&a.pos.y-floor<.3){a.pos.y=floor;a.vy=0}
    else a.ground=false
    a.jumpH=floor==null?0:Math.max(0,a.pos.y-floor)
    a.speed=Math.hypot(a.pos.x-px,a.pos.z-pz)/Math.max(dt,1e-3)
    if(frozen||lunge)return
    // Somebody aiming keeps facing that way while running another.
    if(intent.face!=null)a.yaw=turnTo(a.yaw,intent.face,dt*16)
    else if(a.aimUntil>S.now)a.yaw=a.aimYaw
    else if(intent.x||intent.z)a.yaw=turnTo(a.yaw,yawOf(intent.x,intent.z),dt*13)
  }

  // Somebody on another screen: follow what that screen says.
  function follow(a,dt){
    const n=a.bot?a.net:net.position(a.id)
    if(a.down>0)a.down=Math.max(0,a.down-dt)
    if(a.stun>0)a.stun-=dt
    if(!n||!a.alive&&S.now-a.outAt>1.6)return
    if(a.teleport&&S.now-a.teleport<.4)return
    if(a.held)return
    const px=a.pos.x,pz=a.pos.z
    want.set(n.x,n.y,n.z)
    if(a.pos.distanceToSquared(want)>36)a.pos.copy(want)
    else a.pos.lerp(want,1-Math.exp(-13*dt))
    a.yaw=turnTo(a.yaw,n.yaw,dt*12)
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
      const mine=a.local&&!a.fixed,theirs=b.local&&!b.fixed
      if(!a.alive||!b.alive||a.held||b.held||!mine&&!theirs||Math.abs(a.pos.y-b.pos.y)>1.2)continue
      const dx=b.pos.x-a.pos.x,dz=b.pos.z-a.pos.z,d=Math.hypot(dx,dz),gap=(G.radius??RADIUS)*2-d
      if(gap<=0)continue
      const nx=d>1e-4?dx/d:1,nz=d>1e-4?dz/d:0,both=mine&&theirs?.5:1
      // Somebody on another screen is shown where they were a moment ago. Never
      // walk into them, but only ease away otherwise, or the two screens end up
      // shoving each other across the floor.
      const room=(who,other,sign)=>other.local?gap*both
        :Math.min(gap,Math.max(0,sign*((who.pos.x-who.fromX)*nx+(who.pos.z-who.fromZ)*nz))+1.2*dt)
      if(mine){const k=room(a,b,1);a.pos.x-=nx*k;a.pos.z-=nz*k}
      if(theirs){const k=room(b,a,-1);b.pos.x+=nx*k;b.pos.z+=nz*k}
    }
  }

  function strike(a){
    const f=facing(a)
    let best=null,score=Infinity
    for(const b of S.actors){
      if(b===a||!b.alive||b.invuln>0||b.held||G.friendly?.(a,b))continue
      const dx=b.pos.x-a.pos.x,dz=b.pos.z-a.pos.z,d=Math.hypot(dx,dz)
      if(d>(G.reach??REACH)||Math.abs(b.pos.y-a.pos.y)>1.3)continue
      const front=d<.3?1:(dx*f.x+dz*f.z)/d
      if(front<.3)continue
      const s=d-front
      if(s<score){score=s;best=b}
    }
    if(G.punch?.(a,best))return
    if(best)S.hit(best,a,{dir:f,force:G.punchForce??6.5})
  }

  // Sweep the path a lunge has covered: the first body on it goes down.
  function tackles(){
    for(const a of S.actors){
      const t=a.tackle
      if(!t)continue
      if(!a.alive||a.down>0||a.held){a.tackle=null;continue}
      const age=S.now-t.at,reach=Math.min(age,DASH_TIME)*DASH+.35
      const found=S.actors.find(b=>{
        if(b===a||!b.alive||b.invuln>0||b.held||G.friendly?.(a,b)||Math.abs(b.pos.y-a.pos.y)>1.2)return false
        const x=b.pos.x-t.x,z=b.pos.z-t.z,along=x*t.dx+z*t.dz
        if(along<-.2||along>reach+.45)return false
        const s=Math.max(0,Math.min(along,reach))
        return Math.hypot(x-t.dx*s,z-t.dz*s)<.85
      })
      if(found){
        a.tackle=null
        if(!G.punch?.(a,found))S.hit(found,a,{dir:{x:t.dx,z:t.dz},force:G.tackleForce??8,up:3.2,down:G.tackleDown??1.1})
      }else if(age>DASH_TIME+.06){a.tackle=null;if(!G.noWhiff)S.emit({e:'whiff',id:a.id})}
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
    root.position.copy(a.pos);root.rotation.set(lean<1&&a.down<=0?-.8*Math.sin(Math.PI*lean):0,a.yaw,0,'YXZ')
    if(G.animate?.(a,dt))return
    const v=a.down>0?0:Math.min(a.speed,RUN*1.35)
    if(v>.05)a.phase+=gaitPhase(v*dt,v)
    const full=a.isSelf||!a.bot
    if(a.down>0)a.person.fall(S.now,(1-a.down/a.downTotal)*fallDuration,a.fallSide,false)
    else a.person.animate(S.now,a.phase,v,false,a.jumpH,false,false,false,null,full?{forward:1,lateral:0,vertical:a.vy}:null)
    if(!full)a.person.detail?.(S.now,camera.position.distanceTo(a.pos))
    const age=S.now-a.punchAt
    if(age<punchTime){
      const ph=punchPhase(age)
      if(ph)punchPose(a.person.avatar?.model||root.getObjectByName('CampusAvatar'),root,a.side,ph.w,ph.k)
    }
    a.tag.position.set(a.pos.x,a.pos.y+(a.down>0?1.15:2.08),a.pos.z)
    G.decorate?.(a,dt)
  }

  function look(dt){
    if(turning.size)state.yaw+=(turning.has('KeyE')?1:-1)*dt*2.2
    let target=S.self
    if(!target.alive){
      const alive=S.alive()
      if(alive.length)target=alive[spectate%alive.length]
    }
    if(G.camera?.(camera,dt,target))return
    const p=clamp(kit.pitch(),G.minPitch??.12,1.2),D=(G.camDist??8)*(camera.aspect<.83?1.3:1)
    focus.set(target.pos.x,Math.max(G.camFloor??-1e9,target.pos.y)+1.2,target.pos.z)
    want.set(focus.x-Math.sin(state.yaw)*Math.cos(p)*D,focus.y+Math.sin(p)*D,focus.z+Math.cos(state.yaw)*Math.cos(p)*D)
    if(!snapped){camera.position.copy(want);snapped=true}
    else camera.position.lerp(want,1-Math.exp(-12*dt))
    camera.lookAt(focus)
  }

  function panel(){
    const h=G.hud?.()??{}
    text(info,h.info??'')
    if(dashes){const left=DASH_WAIT-(S.now-S.self.dashAt);S.label('dash',left>0?`冲刺 ${Math.ceil(left)}`:'冲刺')}
    text(timeText,h.time!=null?`${Math.floor(Math.max(0,h.time)/60)}:${String(Math.floor(Math.max(0,h.time)%60)).padStart(2,'0')}`:'')
    const rows=S.actors.map(a=>[a,h.tag?.(a)??(a.alive?'':'出局')])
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
    return {t:'s',c:round(S.time),ph:S.phase,
      a:S.actors.map(a=>[a.bot?round(a.pos.x):0,a.bot?round(a.pos.y):0,a.bot?round(a.pos.z):0,a.bot?round(a.yaw):0,a.bot?round(a.speed):0,
        round(a.down),a.punches,a.alive?1:0,a.score,a.flag,a.dashes]),
      g:G.pack?.()}
  }
  function unpack(d){
    // Glide toward the authority's clock so that moving hazards do not jump.
    if(Math.abs(d.c-S.time)<.6)S.time+=(d.c-S.time)*.2;else S.time=d.c
    if(S.phase==='intro'&&d.ph==='play')S.now=Math.max(S.now,3.5)
    d.a.forEach(([x,y,z,yaw,v,down,punches,alive,score,flag,lunges],i)=>{
      const a=S.actors[i];if(!a)return
      if(a.bot)a.net={x,y,z,yaw,v}
      if(!a.isSelf){
        if(punches>a.punches){a.punchAt=S.now;a.side=punches%2?'R':'L'}
        a.punches=punches;a.flag=flag
        if(lunges>a.dashes){a.dashes=lunges;a.leanAt=S.now}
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
      if(d.t!=='act')return
      if(d.a==='flag'){a.flag=d.v|0;return}
      if(Number.isFinite(d.x)){a.pos.set(d.x,d.y,d.z);a.yaw=+d.yaw||0}
      if(d.a==='punch'){a.punchAt=-9;startPunch(a)}
      // Their own screen keeps the cooldown; allow for a late message.
      else if(d.a==='dash'){if(S.now-a.dashAt>DASH_WAIT-.6)a.dashAt=-99;startDash(a,a.yaw)}
      else if(d.a==='special')G.special?.(a,d.v)
      return
    }
    if(from!==config.authority)return
    if(d.t==='s')unpack(d)
    else if(d.t==='ev')apply(d.ev)
    else if(d.t==='abort'){kit.notice('房主结束了这局游戏。');kit.finish()}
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
  kit.setPitch(G.pitch??.42)

  // Explain the game while the countdown runs.
  card.innerHTML=`<h3></h3><small></small><p></p><em></em>`
  card.querySelector('h3').textContent=game.name
  card.querySelector('small').textContent='参考：'+game.ref
  card.querySelector('p').textContent=G.rules??game.brief
  card.dataset.show='intro'

  function update(t,dt){
    if(leaving)return
    dt=Math.min(dt,.05)
    S.now+=dt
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

    for(const a of S.actors){
      if(a.invuln>0)a.invuln-=dt
      if(!a.local){follow(a,dt);continue}
      let intent={x:0,z:0,jump:false}
      if(a.isSelf){
        if(S.phase==='play'&&a.alive){
          const s=pad.stick,yaw=state.yaw
          intent.x=Math.cos(yaw)*s.x-Math.sin(yaw)*s.z
          intent.z=Math.sin(yaw)*s.x+Math.cos(yaw)*s.z
          intent.jump=!!a.wantJump||pad.held('jump')
          intent.stick=s
          G.input?.(a,intent)
        }
        a.wantJump=false
      }else if(S.phase==='play'&&a.alive){
        intent=G.bot(a,dt)??intent
        if(intent.punch)startPunch(a)
        if(intent.dash!=null)startDash(a,intent.dash)
        if(intent.special)G.special?.(a,intent.special)
      }
      a.fromX=a.pos.x;a.fromZ=a.pos.z
      simulate(a,intent,dt)
    }
    // Friends watching see my walking speed, not the one from before the round.
    state.speed=S.self.speed
    separate(dt)
    if(authority&&S.phase==='play'){
      tackles()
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
