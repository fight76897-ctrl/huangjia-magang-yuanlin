// On foot: a punch at whoever is in front, the friendlier things that the other
// player has to agree to first, and the struggle when a guard gets a hand on you.
import * as T from 'three'
import {punchPhase,punchPose,punchStrike,punchTime,punchCooldown,punchBuffer,tilt} from '../../actors/animation/upper-body.js'
import {pairActs,pairPose,lieInArms,carriedPose,cradleHeight} from '../../actors/animation/pair-poses.js'
import './interactions.css'

const remarks=['同学：“喂！你干嘛打我？”','同学：“有话好好说啊！”','同学：“你哪个班的？”','同学：“我要告诉辅导员！”','同学：“我书都撒了……”']
const pickKeys={shake:'1',hug:'2',carry:'3',kiss:'4'}
const asking={shake:'想和你握手',hug:'想抱抱你',carry:'想把你公主抱起来',kiss:'想亲你一下'}
const num=(v,fallback=0)=>Number.isFinite(v)?v:fallback
// A guard's grip: tap faster than it drains, within the time.
const grip={time:3.2,start:.15,tap:.11,drain:.2}
const dodgeTime=.2,dodgeWait=1.1

function sticker(draw){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128
  draw(canvas.getContext('2d'))
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
  return new T.SpriteMaterial({map,transparent:true,depthWrite:false})
}
const star=()=>sticker(c=>{
  c.translate(64,64);c.beginPath()
  for(let i=0;i<16;i++){const r=i%2?30:60,a=i*Math.PI/8;c.lineTo(r*Math.cos(a),r*Math.sin(a))}
  c.closePath();c.fillStyle='#ffd34d';c.fill();c.lineWidth=5;c.strokeStyle='#d2461f';c.stroke()
  c.font="700 44px 'Microsoft YaHei','PingFang SC','Noto Sans SC',sans-serif"
  c.fillStyle='#8a2410';c.textAlign='center';c.textBaseline='middle';c.fillText('砰',0,3)
})
const heart=()=>sticker(c=>{
  c.beginPath();c.moveTo(64,110)
  c.bezierCurveTo(6,70,10,20,42,20);c.bezierCurveTo(54,20,62,28,64,38)
  c.bezierCurveTo(66,28,74,20,86,20);c.bezierCurveTo(118,20,122,70,64,110)
  c.fillStyle='#ff5d84';c.fill();c.lineWidth=5;c.strokeStyle='#fff';c.stroke()
})

export function createInteractions({state,hero,scene,world,mp,people,rules,api}){
  const pos=hero.root.position,combos=new WeakMap(),bursts=[]
  const ray=new T.Ray(),contacts=new Map(),received=new WeakMap(),before=pos.clone(),travel=new T.Vector3()
  let dodge=null,dodgeAt=-9,swingAt=-9,queued=false,guardUntil=-9
  const starArt=star(),love=new T.Sprite(heart());love.visible=false;love.scale.setScalar(.42)
  let now=0,punch=null,side='R',seq=0,pending=null,incoming=null,hits=[],flinch=null,menu=false,struggle=null,shade=null

  // ------------------------------------------------------------------- screen
  const game=document.querySelector('#game')
  function panel(id,html){
    const el=document.createElement('div')
    el.id=id;el.hidden=true;el.innerHTML=html
    // A clicked button must not keep the focus, or Space would press it again.
    el.onpointerdown=e=>e.preventDefault()
    game.append(el);return el
  }
  const bar=panel('socialBar','<button data-do="punch">出拳<kbd>左键</kbd></button><button data-do="evade">闪避<kbd>L</kbd></button><button data-do="menu">互动<kbd>G</kbd></button>')
  const evade=bar.querySelector('[data-do=evade]')
  const list=panel('socialMenu',Object.entries(pairActs).map(([k,a])=>`<button data-pick="${k}">${a.label}<kbd>${pickKeys[k]}</kbd></button>`).join('')+'<button data-do="close" aria-label="关闭">×</button>')
  const askBox=panel('socialAsk','<span></span><button data-answer="yes">好呀<kbd>E</kbd></button><button data-answer="no">不要<kbd>N</kbd></button>')
  const hold=panel('struggle','<b>保安抓住你了！</b><span>连按空格，挣脱！</span><progress max="1" value="0"></progress><button>挣脱</button>')
  bar.onclick=e=>{
    const what=e.target.closest('button')?.dataset.do
    if(what==='punch')swing()
    if(what==='evade')sidestep()
    if(what==='menu')menu=true
  }
  list.onclick=e=>{
    const button=e.target.closest('button')
    if(!button)return
    if(button.dataset.pick)choose(button.dataset.pick)
    else menu=false
  }
  askBox.onclick=e=>{
    const reply=e.target.closest('button')?.dataset.answer
    if(reply)answer(reply==='yes')
  }
  // Fingers tap faster than clicks are reported, so count the press itself.
  hold.lastElementChild.onpointerdown=e=>{e.preventDefault();tap()}

  // ------------------------------------------------------------------ targets
  function clear(dx,dz,range,height=1.16){
    const walls=state.inside?.world??world
    if(!walls?.rayIntersect)return true
    ray.origin.set(pos.x,pos.y+height,pos.z);ray.direction.set(dx,0,dz)
    const wall=walls.rayIntersect(ray)
    return !wall||wall.distance>=range
  }
  function around(root,reach,facing,out){
    const p=root.position,dx=p.x-pos.x,dz=p.z-pos.z,d=Math.hypot(dx,dz)
    if(d>reach||d<.05||Math.abs(p.y-pos.y)>.9)return false
    const ry=hero.root.rotation.y,dot=(-Math.sin(ry)*dx-Math.cos(ry)*dz)/d
    if(dot<facing||facing>0&&!clear(dx/d,dz/d,d))return false
    out.d=d;out.dot=dot;out.dx=dx/d;out.dz=dz/d;out.score=d-dot*.5
    return true
  }
  const standing=a=>a.ready&&a.root.visible&&a.mode==='walk'&&!a.info.pa&&!a.info.sw&&!a.info.bt&&!a.info.tk&&!a.fall&&a.info.em?.[0]!=='carry'
  const hitProbe={d:0,dot:0,dx:0,dz:0,score:0}
  function nearFriend(reach,facing){
    if(!mp.active)return null
    let best=null,bestScore=Infinity,bestD=0,bestDot=0,bestDx=0,bestDz=0
    for(const a of mp.remotes.values()){
      if(!standing(a)||!around(a.root,reach,facing,hitProbe)||hitProbe.score>=bestScore)continue
      best=a;bestScore=hitProbe.score;bestD=hitProbe.d;bestDot=hitProbe.dot;bestDx=hitProbe.dx;bestDz=hitProbe.dz
    }
    return best?{d:bestD,dot:bestDot,dx:bestDx,dz:bestDz,score:bestScore,friend:best}:null
  }
  function nearPerson(reach,facing){
    const room=state.inside?.scene||scene
    let best=null,bestScore=Infinity,bestD=0,bestDot=0,bestDx=0,bestDz=0
    for(const group of people())for(const p of group){
      if(!p.knockDown||!p.root.visible||p.down||p.seated&&!p.seatedPunch)continue
      if(!around(p.root,reach,facing,hitProbe)||hitProbe.score>=bestScore)continue
      // Crowd stand-ins belong to the campus; everyone else to the scene they are in.
      let top=p.root;while(top.visible&&top.parent)top=top.parent
      if(!top.visible||top!==room&&(state.inside||top!==p.root))continue
      best=p;bestScore=hitProbe.score;bestD=hitProbe.d;bestDot=hitProbe.dot;bestDx=hitProbe.dx;bestDz=hitProbe.dz
    }
    return best?{d:bestD,dot:bestDot,dx:bestDx,dz:bestDz,score:bestScore,npc:best}:null
  }
  function target(reach,facing){
    const friend=nearFriend(reach,facing),person=nearPerson(reach,facing)
    return friend&&(!person||friend.score<=person.score+.25)?friend:person
  }

  // -------------------------------------------------------------------- punch
  const ready=()=>api.free()&&!state.emote&&!struggle
  function cancelMotion(){punch=flinch=dodge=null;queued=false;contacts.clear()}
  function sidestep(){
    if(!ready()||state.deck||menu||now-dodgeAt<dodgeWait||now-swingAt<punchStrike+.055)return
    const input=api.moveInput?.(),{x=0,z=0}=input??{},length=Math.hypot(x,z),yaw=state.yaw
    const moving=!input&&api.moving()&&travel.lengthSq()>.01
    const dx=length>.2?(Math.cos(yaw)*x-Math.sin(yaw)*z)/length:moving?travel.x:Math.sin(hero.root.rotation.y)
    const dz=length>.2?(Math.sin(yaw)*x+Math.cos(yaw)*z)/length:moving?travel.z:Math.cos(hero.root.rotation.y)
    dodgeAt=now;dodge={dx,dz,progress:0};punch=flinch=null;queued=false
  }
  // This runs before the normal walking contact sample. Dodge travel and a
  // friend's shove never add to the speed used to knock pedestrians over.
  function displace(dx,dz,distance){
    if(state.deck||distance<=0)return
    const n=Math.ceil(distance/.1),step=distance/n
    for(let i=0;i<n;i++){
      const x=pos.x,z=pos.z
      if(!clear(dx,dz,step+.34)||!clear(dx,dz,step+.34,.52))break
      api.push(dx*step,dz*step)
      if((pos.x-x)*dx+(pos.z-z)*dz<step*.5)break
    }
  }
  function swing(){
    if(!ready())return false
    if(dodge||flinch&&now-flinch.start<.1)return true
    if(now-swingAt<punchCooldown){if(now-swingAt>=punchCooldown-punchBuffer)queued=true;return true}
    // A stationary player can turn a little. Never reset a moving controller.
    const mark=!api.moving()&&target(1.72,.52)
    if(mark)api.stand(pos.x,pos.z,Math.atan2(-mark.dx,-mark.dz))
    swingAt=now;queued=false
    side=side==='R'?'L':'R'
    punch={side,start:now,struck:false};menu=false
    if(mp.active)mp.send('punch',{side})
    return true
  }
  function strike(){
    const hit=target(1.72,.55)
    if(!hit)return
    const {dx,dz}=hit,at=(hit.friend||hit.npc).root.position
    if(hit.friend){
      const id=++seq
      contacts.set(id,{to:hit.friend.id,dx,dz,at:now})
      mp.send('social',{t:'hit',id,dx,dz,side:punch.side},hit.friend.id)
      return
    }else{
      const p=hit.npc,last=combos.get(p),n=last&&now-last.at<9?last.n+1:1
      const force=n>1?3.9:2.3
      if(!p.knockDown(now,punch.side==='R'?1:-1,{impactSpeed:force,force,normal:{x:dx,z:dz},dx,dz,mode:'walk',punch:true}))return
      combos.set(p,{n,at:now})
      const guard=api.isGuard(p)
      rules.brawl(guard?6:3,now)
      if(!guard&&rules.count<9)api.notice(remarks[Math.floor(Math.random()*remarks.length)])
    }
    impact(at,dx,dz)
  }
  function impact(at,dx,dz){
    const sprite=new T.Sprite(starArt.clone())
    sprite.position.set(at.x-dx*.25,at.y+1.42,at.z-dz*.25)
    ;(state.inside?.scene||scene).add(sprite)
    bursts.push({sprite,born:now})
    api.sound('thud',at);api.shake(.22)
  }
  // A friend's fist: a shove each time, and the third in a row puts you down.
  function hurt(from,data){
    const friend=mp.remotes.get(from)
    if(!friend||!standing(friend)||!api.free()||state.fall||struggle||dodge||now<guardUntil)return
    const p=friend.root.position,x=pos.x-p.x,z=pos.z-p.z,d=Math.hypot(x,z)
    if(d>2.35||Math.abs(p.y-pos.y)>1.2||d>.01&&!clear(-x/d,-z/d,d))return
    const length=Math.hypot(num(data.dx),num(data.dz,1))||1
    const dx=num(data.dx)/length,dz=num(data.dz,1)/length,way=data.side==='L'?-1:1
    if(d>.4&&dx*x+dz*z<d*.3)return
    if(Number.isSafeInteger(data.id)){
      if(data.id<=(received.get(friend)??0))return
      received.set(friend,data.id);mp.send('social',{t:'contact',id:data.id},from)
    }
    guardUntil=now+.23;end(true);punch=null;queued=false
    hits=hits.filter(at=>now-at<5);hits.push(now)
    const name=mp.name(from)
    if(hits.length>=3){
      hits=[];flinch=null
      api.knockOver({side:way,dx,dz,force:4.2,mode:'walk',playerMode:'walk'})
      mp.send('social',{t:'down',dx,dz,side:way})
      api.notice(`被${name}打倒了！爬起来点左键还手`)
    }else{
      flinch={start:now,side:way}
      displace(dx,dz,.24);api.shake(.4)
      if(hits.length===1)api.notice(`${name} 打了你一拳，点左键还手`)
    }
    api.sound('thud',pos)
  }

  // --------------------------------------------------------- things for two
  function choose(act){
    menu=false
    if(!ready())return
    const hit=nearFriend(2.8,-1)
    if(!hit)return api.notice('朋友走远了，靠近一点再试。')
    pending={id:++seq,act,to:hit.friend.id,at:now}
    mp.send('social',{t:'ask',act,id:pending.id},pending.to)
    api.notice(`向${hit.friend.name}发出「${pairActs[act].label}」邀请…`)
  }
  function asked(from,{act,id}){
    if(!Object.hasOwn(pairActs,act))return
    if(!ready()||incoming)return mp.send('social',{t:'no',id,why:'busy'},from)
    incoming={from,act,id,at:now}
    askBox.firstElementChild.textContent=`${mp.name(from)} ${asking[act]}`
    api.chime(700)
  }
  function answer(yes){
    const q=incoming
    if(!q)return
    incoming=null
    const a=mp.remotes.get(q.from)
    const dx=a?a.root.position.x-pos.x:0,dz=a?a.root.position.z-pos.z:0,d=Math.hypot(dx,dz)
    if(!yes||!a?.root.visible||d>4||!ready()){
      mp.send('social',{t:'no',id:q.id,why:yes?'far':'no'},q.from)
      if(yes)api.notice('现在不方便，下次吧。')
      return
    }
    const ry=hero.root.rotation.y,ux=d>.05?dx/d:-Math.sin(ry),uz=d>.05?dz/d:-Math.cos(ry),{gap}=pairActs[q.act]
    // Stay put and turn round; whoever asked steps up to the right distance.
    api.stand(pos.x,pos.z,Math.atan2(-ux,-uz))
    mp.send('social',{t:'yes',id:q.id,act:q.act,x:pos.x+ux*gap,z:pos.z+uz*gap},q.from)
    begin(q.act,'b',q.from)
  }
  function agreed(from,{act,id,x,z}){
    if(!pending||pending.id!==id||pending.to!==from||pending.act!==act)return
    pending=null
    const a=mp.remotes.get(from)
    if(!a||!ready()){mp.send('social',{t:'end'},from);return}
    const at=a.root.position
    if(act!=='carry'&&Number.isFinite(x)&&Number.isFinite(z))api.stand(x,z,Math.atan2(x-at.x,z-at.z))
    else api.stand(pos.x,pos.z,Math.atan2(pos.x-at.x,pos.z-at.z))
    begin(act,'a',from)
  }
  function begin(act,role,partner){
    state.emote={act,role,with:partner,start:now,lock:true}
    cancelMotion();menu=false
    api.chime(act==='kiss'?880:620)
    if(act==='carry'){
      api.notice(role==='a'?'抱起来啦！走两步试试，按 E 放下。':'被公主抱啦！按 E 下来。')
      if(role==='b')shade=hero.root.children.find(o=>o.isMesh&&o.geometry.type==='PlaneGeometry')
    }
  }
  function end(tell=true){
    const e=state.emote
    if(!e)return
    state.emote=null
    if(tell)mp.send('social',{t:'end'},e.with)
    if(e.act==='carry'&&e.role==='b')setDown(e.with)
  }
  function setDown(holder){
    const a=mp.remotes.get(holder)
    if(shade)shade.visible=true
    const ry=a?a.root.rotation.y:state.yaw
    hero.root.rotation.set(0,ry,0)
    if(a?.root.visible){
      const at=a.root.position
      api.land(at.x-Math.sin(ry)*.8,at.z-Math.cos(ry)*.8,at,ry)
    }else api.land(pos.x,pos.z,{x:pos.x,y:pos.y-cradleHeight,z:pos.z},ry)
  }

  // ----------------------------------------------------------------- struggle
  function grab(officer){
    end(true);cancelMotion();menu=false
    if(incoming)answer(false)
    struggle={officer,start:now,value:grip.start}
    state.grabbed=true
    api.sound('whistle',pos)
  }
  function tap(){
    if(!struggle)return
    struggle.value=Math.min(1,struggle.value+grip.tap)
    api.shake(.12)
  }
  function release(){struggle=null;state.grabbed=false;hold.hidden=true}
  // Returns the officer when the grip held.
  function wrestle(dt){
    const s=struggle
    if(!rules.wanted){release();return}
    if(s.value>=1){
      const at=s.officer.root.position,dx=at.x-pos.x,dz=at.z-pos.z,d=Math.hypot(dx,dz)||1
      s.officer.knockDown?.(now,1,{impactSpeed:3.9,force:3.9,normal:{x:dx/d,z:dz/d},dx:dx/d,dz:dz/d,mode:'walk'})
      rules.breakFree(now);release()
      api.notice('挣脱了！快跑！')
      api.sound('thud',pos)
    }else if(now-s.start>grip.time){
      release();return s.officer
    }else s.value=Math.max(0,s.value-grip.drain*dt)
  }

  // ---------------------------------------------------------------- per frame
  // Before movement: timers, and whether what two people are doing still holds.
  function update(t,dt){
    now=t
    for(const [id,hit] of contacts)if(t-hit.at>.8)contacts.delete(id)
    if(state.fall)guardUntil=t+.32
    if(!ready())cancelMotion()
    if(queued&&t-swingAt>=punchCooldown){
      queued=false
      if(t-swingAt<punchCooldown+.13)swing()
    }
    if(dodge){
      const u=Math.min(1,(t-dodgeAt)/dodgeTime),progress=1-(1-u)**2
      displace(dodge.dx,dodge.dz,1.22*(progress-dodge.progress))
      dodge.progress=progress
      if(u>=1)dodge=null
    }
    before.copy(pos)
    if(pending&&t-pending.at>12){pending=null;api.notice('对方没有回应。')}
    if(incoming&&t-incoming.at>11)answer(false)
    const e=state.emote
    if(e){
      const age=t-e.start,spec=pairActs[e.act],a=mp.active?mp.remotes.get(e.with):null
      const done=spec.time&&age>spec.time
      const away=!a||age>.8&&(!a.root.visible||e.act!=='carry'&&a.root.position.distanceTo(pos)>2.4)
      // The other one stopped, and the message about it never arrived.
      const dropped=age>2&&(!spec.time||age<spec.time-.6)&&a&&a.info.em?.[3]!==mp.room.selfId
      if(done||away||dropped||!api.holds()||e.act!=='carry'&&age>.8&&api.moving())end(!done)
      else e.lock=e.act==='carry'?e.role==='b':age<.8
    }
    if(struggle)return wrestle(dt)
  }
  // After the friends have moved and been drawn: lay the poses over this player.
  function after(t){
    now=t
    travel.subVectors(pos,before).setY(0).normalize()
    if((punch||dodge||flinch)&&!ready())cancelMotion()
    const model=hero.avatar?.model||hero.root.getObjectByName('CampusAvatar')
    const e=state.emote
    if(e){
      const a=mp.remotes.get(e.with),age=t-e.start
      if(e.act==='carry'&&e.role==='b'){
        if(a){
          if(shade)shade.visible=false
          hero.root.rotation.set(0,a.root.rotation.y,0)
          hero.animate(t,0,0,false,0,false,false,false,null,{forward:1,lateral:0})
          lieInArms(hero.root,a.root.position,a.root.rotation.y)
          carriedPose(model,a.root.rotation.y)
        }
      }else pairPose(model,hero.root,e.act,e.role,age)
    }
    if(punch){
      const age=t-punch.start,phase=punchPhase(age)
      if(phase)punchPose(model,hero.root,punch.side,phase.w,phase.k)
      if(!punch.struck&&age>=punchStrike){punch.struck=true;strike()}
      if(age>punchTime)punch=null
    }
    if(dodge&&model){
      const u=Math.sin(Math.PI*(t-dodgeAt)/dodgeTime),ry=hero.root.rotation.y
      tilt(model,hero.root,'Chest',.27*u,.35*u*(dodge.dx*Math.cos(ry)-dodge.dz*Math.sin(ry)))
    }
    if(flinch){
      const u=(t-flinch.start)/.36
      if(u>1)flinch=null
      else if(model)tilt(model,hero.root,'Chest',-.3*Math.sin(u*Math.PI),.14*flinch.side*Math.sin(u*Math.PI))
    }
    effects(t)
    screen()
  }
  function effects(t){
    for(let i=bursts.length-1;i>=0;i--){
      const {sprite,born}=bursts[i],age=t-born
      if(age>.32){sprite.removeFromParent();sprite.material.dispose();bursts.splice(i,1);continue}
      sprite.scale.setScalar(.34+age*1.3);sprite.material.opacity=1-age/.32
    }
    // A heart over a kiss, whoever it is between.
    let pair=null
    const e=state.emote
    if(e?.act==='kiss'){const a=mp.remotes.get(e.with);if(a)pair=[pos,a.root.position,t-e.start]}
    else if(mp.active)for(const a of mp.remotes.list()){
      const em=a.info.em
      if(em?.[0]!=='kiss'||em[1]!=='a'||!a.root.visible)continue
      const b=mp.remotes.get(em[3])
      if(b?.root.visible){pair=[a.root.position,b.root.position,em[2]];break}
    }
    love.visible=!!pair&&pair[2]>.7
    if(!love.visible)return
    const world=state.inside?.scene||scene
    if(love.parent!==world)world.add(love)
    const [from,to,age]=pair
    love.position.set((from.x+to.x)/2,from.y+2.42+Math.min(.3,(age-.7)*.18),(from.z+to.z)/2)
  }
  function screen(){
    const can=ready()
    const friend=can?nearFriend(2.8,-1):null
    const someone=friend||(can?nearPerson(1.7,0):null)
    if(!friend)menu=false
    bar.hidden=menu||!someone
    evade.hidden=!!state.deck
    evade.disabled=now-dodgeAt<dodgeWait
    bar.lastElementChild.hidden=!friend
    list.hidden=!menu
    askBox.hidden=!incoming
    hold.hidden=!struggle
    if(struggle)hold.querySelector('progress').value=struggle.value
  }

  // ------------------------------------------------------------------ controls
  // As in GTA: left click or R to hit; G for what two people do together.
  function key(code,repeat){
    if(struggle){
      if(code!=='Space')return false
      if(!repeat)tap()
      return true
    }
    if(incoming&&['KeyE','KeyY','KeyN'].includes(code)){if(!repeat)answer(code!=='KeyN');return true}
    if(menu){
      const act=Object.keys(pickKeys).find(k=>'Digit'+pickKeys[k]===code)
      if(act){if(!repeat)choose(act);return true}
      if(code==='KeyG'||code==='KeyX'||code==='Escape'){if(!repeat)menu=false;return true}
    }
    if((code==='KeyG'||code==='KeyX')&&ready()&&nearFriend(2.8,-1)){menu=true;return true}
    if(code==='KeyL'&&ready()&&state.mode==='walk'&&!state.deck&&!menu){if(!repeat)sidestep();return true}
    return false
  }
  // A left click that is not a drag. On foot it throws a punch, target or not.
  function click(){
    if(struggle){tap();return true}
    return swing()
  }
  function cancel(){end(true);cancelMotion();menu=false;release()}
  // What the walk-up prompt offers while two people are attached.
  function prompt(){
    const e=state.emote
    if(e?.act!=='carry')return null
    return {label:e.role==='a'?`放下${mp.name(e.with)}`:'下来',act:()=>end(true)}
  }

  mp.handle(({from,kind,data})=>{
    if(kind==='punch'){mp.remotes.punch(from,data?.side,now);return true}
    if(kind!=='social')return false
    const t=data?.t
    if(t==='hit')hurt(from,data)
    else if(t==='contact'){
      const hit=contacts.get(data.id),friend=mp.remotes.get(from)
      if(hit?.to===from&&friend&&now-hit.at<=.8&&ready()){
        contacts.delete(data.id);impact(friend.root.position,hit.dx,hit.dz)
      }
    }
    else if(t==='down')mp.remotes.fall(from,{dx:data.dx,dz:data.dz,side:data.side,force:4.2})
    else if(t==='ask')asked(from,data)
    else if(t==='yes')agreed(from,data)
    else if(t==='no'){
      if(pending&&pending.to===from&&pending.id===data.id){
        pending=null;api.notice(data.why==='busy'?'对方现在不方便。':data.why==='far'?'对方那边没接上。':'对方婉拒了。')
      }
    }else if(t==='end'){if(state.emote?.with===from)end(false)}
    return true
  })
  mp.on('gone',({id})=>{
    if(pending?.to===id)pending=null
    if(incoming?.from===id)incoming=null
  })
  mp.on('reset',()=>{end(false);contacts.clear();pending=incoming=null;hits=[]})

  return {update,after,key,click,punch:swing,cancel,grab,prompt,get struggling(){return !!struggle},get asking(){return !!incoming}}
}
