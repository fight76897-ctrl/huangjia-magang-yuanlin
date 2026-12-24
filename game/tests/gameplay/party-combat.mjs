// Real stage, controls and social handlers with a deterministic clock and loopback transport.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {build} from 'vite'
import {chromium} from 'playwright'

const folder='local/test-output/party-c',entry='combat-probe.js'
mkdirSync(folder,{recursive:true})
const [{output}]=await build({configFile:false,cacheDir:folder+'/vite',publicDir:false,logLevel:'error',plugins:[{
  name:'combat-probe',enforce:'pre',resolveId:id=>id.endsWith(entry)?id:null,load:id=>id.endsWith(entry)?`
    import * as T from 'three'
    import {createStage} from '/src/gameplay/party/stage.js'
    import {createInteractions} from '/src/gameplay/social/interactions.js'
    import {student,prepareAvatar} from '/src/actors/player/people.js'
    import {campusSocial} from '/src/actors/npc/campus-social.js'
    import {punchPhase,punchStrike,punchTime} from '/src/actors/animation/upper-body.js'
    import brawl from '/src/gameplay/party/games/brawl.js'
    import shootout from '/src/gameplay/party/games/shootout.js'
    import * as rifle from '/src/gameplay/party/games/rifle-rules.js'
    window.combat={T,createStage,createInteractions,student,prepareAvatar,campusSocial,punchPhase,punchStrike,punchTime,brawl,shootout,rifle}
  `:null
}],build:{write:false,lib:{entry,formats:['es'],fileName:'combat-probe'}}})

const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
const errors=[]
async function setup(touch=false){
  const page=await browser.newPage({viewport:touch?{width:390,height:844}:{width:1200,height:720},isMobile:touch,hasTouch:touch})
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',r=>{
    const path=new URL(r.request().url()).pathname
    if(path==='/')return r.fulfill({contentType:'text/html',body:`<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><style>body{margin:0}*{box-sizing:border-box}[hidden]{display:none!important}canvas{display:block}</style><body class=playing><main id=game><canvas id=scene></canvas></main><script type=module src=/test.js></script>`})
    if(path==='/test.js')return r.fulfill({contentType:'text/javascript;charset=utf-8',body:output.find(f=>f.isEntry).code})
    return r.abort()
  })
  await page.goto('https://combat.test/')
  assert.deepEqual(errors,[])
  await page.addStyleTag({content:output.filter(f=>f.fileName.endsWith('.css')).map(f=>f.source).join('\n')})
  await page.evaluate(()=>{
    const {T,createStage,student}=combat
    window.check=(test,why)=>{if(!test)throw Error(why)}
    window.key=(code,type='keydown')=>window.dispatchEvent(new KeyboardEvent(type,{code}))
    window.tap=code=>{key(code);key(code,'keyup')}
    window.round=({n=2,game={},rules={},peer=false,guest=false,draw=false,mode='ffa'}={})=>{
      const scene=new T.Scene(),camera=new T.PerspectiveCamera(63,innerWidth/innerHeight,.1,250)
      const results=[],awards=[],events=[],messages=[]
      const hero=draw?student(scene,0xffffff,0x275777,true):{root:new T.Group(),animate(){},fall(){}}
      const players=Array.from({length:n},(_,i)=>({id:'p'+i,name:'Player '+i,bot:i!==0&&!(i===1&&(peer||guest))}))
      const config={authority:'p0',selfId:guest?'p1':'p0',sid:'round',seed:42,players,options:{seats:n,mode}}
      const net={position:()=>null,send:(d,to)=>messages.push([to,structuredClone(d)])}
      let pitch=0
      const kit={hero,camera,scene,state:{yaw:0},chime(){},finish(){},notice(){},pitch:()=>pitch,setPitch:v=>pitch=v,account:{earn:(_,n)=>awards.push(n)}}
      const session=createStage(kit,{name:'Test',create:()=>({spawn:i=>({x:0,z:-5*i}),floor:()=>0,bot:()=>({x:0,z:0}),...rules}),...game},config,net,{result:v=>{results.push(v);return 'confirmed'}})
      const S=session.stage,send=S.emit
      S.emit=e=>{events.push(structuredClone(e));send(e)}
      const step=(dt=1/60)=>session.update(S.now+dt,dt)
      const run=(s,fps=60)=>{for(let i=0;i<Math.round(s*fps);i++)step(1/fps)}
      const count=e=>events.filter(v=>v.e===e).length
      S.now=3.5;step()
      return {S,scene,camera,step,run,count,results,awards,events,messages,net,dispose:session.dispose}
    }
  })
  return page
}

function shooting(){
  const {shootout,rifle}=combat,pool=rifle.spawnPool(null)
  check(pool.length>50,'campus spawn pool is too small')
  const duel=round({game:shootout,peer:true}),[a,b]=duel.S.actors,G=duel.S.game
  b.pos.copy(a.pos);b.pos.z-=16
  const trace=world=>rifle.trace(world,a,[a,b],0,0).victim
  check(!trace(null),'new spawn exposed')
  G.tick(rifle.protection)
  check(!trace({rayIntersect:()=>({distance:5})})&&trace(null)===b,'obstructed shot or missed sight line')
  const fire=()=>G.special(a,{op:'fire',yaw:0,pitch:0})
  for(let i=0;i<4;i++){fire();fire();G.tick(.13)}
  check(a.score===1&&a.data.ammo[0]===26&&b.data.hp===0,'automatic shot cadence or points')
  G.special(a,{op:'reload'});fire();G.tick(1.6)
  check(a.data.ammo[0]===30&&b.data.out>0,'reload or early respawn')
  G.tick(1.5)
  check(b.data.hp===100&&b.data.safe>0&&b.pos.distanceTo(a.pos)>12,'random respawn')
  const first=b.pos.clone()
  G.tick(2);G.special(a,{op:'switch',index:1})
  const aim=Math.atan2(a.pos.x-b.pos.x,a.pos.z-b.pos.z)
  G.special(a,{op:'fire',yaw:aim,pitch:Math.atan2(a.pos.y-b.pos.y+.4,Math.hypot(a.pos.x-b.pos.x,a.pos.z-b.pos.z))})
  check(a.score===2&&a.data.ammo[1]===4&&b.data.out>0,'sniper or duplicate scoring')
  G.tick(3.01);check(b.pos.distanceTo(first)>12,'respawn repeated at last position')
  G.tick(180);check(duel.results.join()==='1'&&duel.S.ranking[0]===a,'duel winner')
  duel.dispose()
  const reports=[]
  for(const [n,mode] of [[5,'ffa'],[8,'4v4']]){
    const r=round({game:shootout,n,mode}),{S}=r
    for(const player of S.actors){
      player.isSelf=false;player.bot=true;player.person.animate=player.person.fall=()=>{}
    }
    S.spark=S.feed=()=>{}
    r.run(181,20)
    const scores=S.actors.map(p=>p.score),kills=scores.reduce((x,y)=>x+y,0)
    const end=r.events.find(e=>e.e==='end')
    check(S.phase==='over'&&S.ranking.length===n&&kills>0&&r.count('spawn')>0,'round ended without respawns')
    check(kills===r.events.filter(e=>e.e==='shot'&&e.hp===0).length,'knockdown count')
    if(mode==='ffa')check(S.ranking[0].score===Math.max(...scores),'individual score')
    else{
      const totals=[0,0];S.actors.forEach(p=>totals[p.data.team]+=p.score)
      check(totals[0]===totals[1]?end.draw:end.winners.length===4&&end.winners.every(id=>S.byId(id).data.team===Number(totals[1]>totals[0])),'team totals')
    }
    reports.push({mode,n,kills,respawns:r.count('spawn')});r.dispose()
  }
  return {spawns:pool.length,reports}
}

function movement(){
  const {punchPhase,punchStrike,punchTime}=combat,report=[]
  check(punchPhase(punchStrike).k===1&&punchPhase(punchTime)===null,'strike and pose timing')
  for(const fps of [20,30,60,120]){
    const r=round({n:3}),[a,b,c]=r.S.actors
    b.pos.z=-2.8;c.pos.z=-1.65
    tap('ShiftLeft');r.run(.3,fps)
    check(!a.down&&!b.down&&c.down>0&&c.push.z<0&&r.count('hit')===1&&r.count('whiff')===0,'first contact, one tackle '+fps)
    check(!a.dash&&!a.tackle&&!r.S.dashStart(a,0),'cancel drive on contact '+fps)
    const stop=a.pos.z
    r.run(1.5,fps);check(r.S.canAct(c)&&!c.down&&r.count('hit')===1,'stand up '+fps)
    r.dispose()
    const miss=round(),me=miss.S.self
    tap('ShiftLeft');miss.run(.3,fps)
    check(miss.count('whiff')===1&&!miss.count('hit')&&me.stun>0&&me.pos.z< -2.75&&me.pos.z> -2.9,'dash range '+fps)
    check(!miss.S.punchStart(me),'whiff recovery '+fps)
    report.push({fps,stop,miss:me.pos.z})
    miss.run(.55,fps);check(miss.S.canAct(me)&&miss.S.punchStart(me),'unstuck '+fps);miss.dispose()
    const walk=round({rules:{bot:()=>({x:0,z:1})}})
    key('KeyW');walk.run(1.4,fps);key('KeyW','keyup')
    check(!walk.count('hit')&&!walk.S.actors.some(a=>a.down||a.stun||a.hits),'walking into each other '+fps)
    walk.dispose()
  }
  const jab=round({n:3}),[a,b,c]=jab.S.actors
  b.pos.z=-1.4;c.pos.set(.8,0,.15)
  tap('KeyR');tap('KeyR');jab.run(.1)
  check(!b.hits&&a.punches===1,'early or repeated punch')
  jab.run(.05);check(b.hits===1&&!c.hits&&jab.count('hit')===1,'front hit at extension')
  jab.run(.22);tap('KeyR');tap('KeyJ');jab.run(.12)
  check(a.punches===2&&a.side==='L','single buffered punch')
  jab.S.hit(a,b,{down:1});jab.run(.25)
  check(!a.striking&&jab.count('hit')===2,'interrupt windup')
  jab.dispose()
  const combo=round(),[p,q]=combo.S.actors
  for(let i=0;i<3;i++){
    check(combo.S.hit(q,p,{force:0,up:0}),'S.hit '+i)
    if(i<2)combo.run(.3)
  }
  check(q.down===1.5&&q.hits===0,'third hit knockdown')
  combo.run(1.55);q.pos.z=-1;tap('KeyR');combo.run(.15)
  check(combo.count('hit')===3&&combo.S.canAct(q),'get-up grace')
  combo.dispose()
  return report
}

function contacts(){
  for(const [x,z] of [[0,.75],[.76,-1.7],[.74,0]]){
    const r=round();r.S.actors[1].pos.set(x,0,z);tap('ShiftLeft');r.run(.35)
    check(!r.count('hit')&&r.count('whiff')===1,'grazing or rear tackle');r.dispose()
  }
  const wall=round({rules:{collide:({pos})=>{if(Math.abs(pos.z+.75)<.34)pos.z=pos.z>-.75?-.41:-1.09}}})
  wall.S.actors[1].pos.z=-1.25
  tap('KeyR');wall.run(.55);tap('ShiftLeft');wall.run(.35,20)
  check(!wall.count('hit')&&wall.count('whiff')===1&&wall.S.self.pos.z>=-.411,'attack through cover')
  wall.dispose()
  const evade=round(),[me,foe]=evade.S.actors
  foe.pos.z=-2;evade.S.dashStart(foe,Math.PI);key('KeyD');tap('KeyC');key('KeyD','keyup');evade.run(.35)
  check(me.pos.x>1.4&&!me.down&&!me.hits&&evade.count('whiff')===1,'directional dodge')
  tap('KeyC');check(!me.dash,'dodge cooldown');evade.dispose()
  const locked=round({peer:true,rules:{protected:a=>a.index===1}}),[by,seat]=locked.S.actors
  seat.pos.z=-.75;locked.S.receive(seat.id,{t:'act',a:'dash',x:20,y:0,z:10,yaw:0})
  tap('ShiftLeft');locked.run(.35)
  check(!locked.S.hit(seat,by)&&!locked.S.punchStart(seat)&&!locked.S.dashStart(seat,0),'seat lock')
  check(seat.pos.z===-.75&&!seat.pos.x&&!seat.down&&!locked.count('hit'),'displaced a sitter');locked.dispose()
}

function network(){
  const guest=round({guest:true})
  guest.S.self.pos.z=2.3;tap('ShiftLeft')
  const dash=guest.messages.find(([,d])=>d.a==='dash')[1]
  guest.dispose()
  const host=round({peer:true}),[me,other]=host.S.actors
  other.pos.z=2.3;host.S.receive('p1',dash);host.S.receive('p1',dash);host.run(.3)
  check(other.dashes===1&&me.down>0&&host.count('hit')===1,'guest charge on authority')
  host.S.receive('p1',{...dash,a:'punch',x:100,seq:2})
  host.S.receive('p1',{...dash,a:'punch',x:100,seq:3})
  check(other.punches===1&&other.pos.x===0,'repeat punch or position warp')
  host.run(.2);check(host.count('hit')===1,'punch on grounded target')
  host.S.end([other,me],{note:'score 3 to 1'})
  check(host.results.join()===String(-1)&&host.awards.length===1,'loss')
  const end=host.messages.find(([,d])=>d.ev?.e==='end')[1]
  host.dispose()
  let ends=0
  const receiver=round({guest:true,rules:{apply(ev){if(ev.e==='end')ends++}}})
  receiver.S.receive('p0',end);receiver.S.receive('p0',end)
  check(receiver.results.join()==='1'&&receiver.awards.length===1&&ends===1,'double settlement')
  const summary=document.querySelector('.pt-card p').textContent
  check(summary.includes('score 3 to 1')&&summary.includes('confirmed'),'lost note or stake result')
  receiver.dispose()
  for(const winners of [true,false]){
    const r=round(),{S}=r
    S.game.hud=()=>({order:[...S.actors].reverse()});r.step()
    check(document.querySelector('.pt-roster li span').textContent==='Player 1'&&S.actors[0]===S.self,'HUD order changed actor order')
    S.end(S.actors,winners?{winners:S.actors}:{draw:true})
    check(r.results.join()==='0'&&r.awards.join()==='40'&&document.querySelector('.pt-card h3').textContent.includes('平局'),'draw callback')
    r.dispose()
  }
  let shots=0,views=0,aim=0,protectedSteps=0
  const fps=round({game:{firstPerson:true,mouse:{punch:0}},rules:{
    protected:a=>a.down>0,camera(){views++},aimBy(x,y,touch){if(touch)aim+=x+y},
    press(a,id){if(id==='punch')shots++;return true},simulate(a,intent,dt){
      if(!a.down)return false
      protectedSteps++;a.down=Math.max(0,a.down-dt);return true
    },collide(a){a.pos.x=Math.min(a.pos.x,.35)}
  }})
  const {S}=fps,canvas=document.querySelector('#scene')
  const press=(type,pointerType='mouse',x=50)=>canvas.dispatchEvent(new PointerEvent(type,{bubbles:true,button:0,pointerType,pointerId:1,clientX:x,clientY:40}))
  S.self.down=.3;press('pointerdown');press('pointerup');fps.run(.35)
  check(!shots&&protectedSteps&&S.self.down===0,'down shooting or frozen respawn')
  S.respawn(S.self,{x:0,z:0});S.self.data.safe=1.5
  press('pointerdown');press('pointerup');press('pointerdown','touch');press('pointermove','touch',60);press('pointerup','touch')
  key('KeyD');fps.run(.3);key('KeyD','keyup')
  check(shots===1&&views>10&&aim===10&&S.self.pos.x<=.35,'FPS fire, camera, aim or collision')
  check(!S.punchStart(S.self)&&!S.dashStart(S.self,0)&&!S.self.punches,'FPS melee')
  S.end(S.actors,{note:'0 : 0'});check(fps.results.join()==='0','FPS all tied');fps.dispose()

  const live=round({game:combat.shootout,peer:true}),[player,rival]=live.S.actors
  const shot=()=>{press('pointerdown');press('pointerup')}
  const from=rival.pos.toArray(),to=player.pos.toArray()
  live.S.emit({e:'shot',by:rival.id,id:player.id,from,to,hp:0,score:1,weapon:0,ammo:20})
  shot();live.run(1.5)
  check(live.S.game.protected(player)&&live.count('shot')===1&&!player.down,'FPS firing before respawn')
  live.run(1.6);check(!live.S.game.protected(player)&&player.data.safe>0,'missing FPS spawn protection')
  shot();check(live.count('shot')===2&&player.data.safe===0&&!player.punches,'safe spawn must allow left click')
  live.dispose()
}

function roam(){
  const {T,createInteractions}=combat
  const scene=new T.Scene(),hero={root:new T.Group()},npc={root:new T.Group(),knockDown:()=>{hits++;return true}}
  const friend={id:'other',root:new T.Group(),ready:true,mode:'walk',info:{}}
  const remotes=new Map([[friend.id,friend]]);remotes.list=()=>[friend]
  const sent=[],mp={active:true,remotes,handle:f=>receive=f,on(){},send:(kind,data)=>sent.push({kind,...data}),name:()=>friend.id}
  let t=0,hits=0,falls=0,stops=0,receive,wall=false,moving=false,axis={x:1,z:0}
  const state={yaw:0,mode:'walk'},pos=hero.root.position
  scene.add(hero.root,npc.root,friend.root);npc.root.position.z=-1.3;friend.root.position.z=5
  const world={rayIntersect:()=>wall?{distance:.32}:false}
  const social=createInteractions({state,hero,world,scene,mp,people:()=>[[npc]],rules:{count:0,brawl(){}},api:{
    free:()=>state.mode==='walk'&&!state.fall&&!state.activity,moving:()=>moving,moveInput:()=>axis,
    stand(x,z,yaw){stops++;pos.set(x,0,z);hero.root.rotation.y=yaw},push(dx,dz){pos.x+=dx;pos.z+=dz},
    sound(){},notice(){},shake(){},isGuard:()=>false,knockOver(){falls++;state.fall=true}
  }})
  const run=n=>{for(let i=0;i<n;i++){social.update(t+=.01,.01);social.after(t)}}
  const hurt=id=>receive({from:'other',kind:'social',data:{t:'hit',id,dx:0,dz:1,side:'L'}})
  for(const code of ['KeyW','KeyW','KeyA','KeyA','ShiftLeft','ShiftRight','KeyC','KeyF','KeyE'])check(!social.key(code,false),'movement swallowed '+code)
  run(10);check(pos.length()===0&&!hits&&!falls,'passive contact')
  moving=true;social.click();run(12);check(!hits,'early hit');run(2);check(hits===1&&!stops,'moving jab')
  run(22);social.click();social.click();run(27);check(hits===2,'buffered jab')
  wall=true;run(30);social.click();run(50);check(hits===2,'fist goes through wall')
  social.key('KeyL',false);run(26);check(pos.length()===0,'dodge goes through wall')
  wall=false;run(95);friend.root.position.z=-1.1
  social.key('KeyL',false);run(8);hurt(1);run(15)
  check(pos.x>1.2&&!sent.some(m=>m.t==='contact'),'dodge rejected remote punch')
  pos.set(0,0,0);friend.root.position.z=-1.1;npc.root.visible=false
  social.click();run(15)
  const hit=sent.find(m=>m.t==='hit');check(hit&&!scene.children.some(o=>o.isSprite),'unconfirmed punch')
  const confirm=()=>receive({from:'other',kind:'social',data:{t:'contact',id:hit.id}})
  confirm();confirm();check(scene.children.filter(o=>o.isSprite).length===1,'one confirmed effect')
  for(const id of [2,2,3,4]){hurt(id);run(28)}
  check(falls===1&&sent.filter(m=>m.t==='contact').length===3,'three distinct punches')
  state.fall=false;hurt(5);check(sent.filter(m=>m.t==='contact').length===3,'stand-up grace')
  state.mode='car';check(!social.key('KeyL',false)&&!social.punch(),'vehicle keys')
  state.mode='walk';state.activity='fps';check(!social.punch()&&!social.key('KeyL',false),'session keys')
  social.cancel()
}

async function couplePunches(){
  const {T,createInteractions,campusSocial,prepareAvatar}=combat
  await prepareAvatar()
  const scene=new T.Scene(),life=campusSocial(scene,null),hero={root:new T.Group()}
  const pos=hero.root.position,state={pos,mode:'walk',hour:12,racing:true},reports=[]
  const mp={active:false,handle(){},on(){}},rules={count:0,brawl:n=>reports.push(n)}
  const social=createInteractions({state,hero,scene,mp,people:()=>[life.coupleTargets],rules,api:{
    free:()=>true,moving:()=>false,stand(x,z,yaw){hero.root.rotation.y=yaw},sound(){},notice(){},shake(){},isGuard:()=>false
  }})
  let t=0
  const step=n=>{for(let i=0;i<n;i++){
    social.update(t+=1/60,1/60);life.update(t,1/60,state);social.after(t)
  }}
  const face=person=>{
    const yaw=person.root.rotation.y
    pos.copy(person.root.position).addScaledVector(new T.Vector3(-Math.sin(yaw),0,-Math.cos(yaw)),1.15)
    hero.root.rotation.y=yaw+Math.PI
  }
  pos.set(91,0,-346);step(1)
  const [a,b]=life.walking.people
  face(b);social.click();step(9)
  check(b.down&&b.flight.stage==='stumble'&&!a.down&&!a.palm.userData.clasp,'walking punch target')
  check(reports.join()==='3'&&!life.coupleTargets.includes(b),'rule count or target during flight')
  pos.set(91,0,-346);step(140);check(!b.flight&&a.palm.userData.clasp===1,'release after punch')
  face(b);social.click();step(9)
  check(b.flight?.fallen&&!a.flight&&reports.join()==='3,3','strong follow up or collateral hit')
  state.quiet=true;step(1);check(!life.coupleTargets.length&&!b.flight,'hidden reaction')
  social.click();step(45);check(reports.length===2,'hidden strike')
  state.quiet=false;pos.set(30,0,-344)
  const date=life.dates[0]
  date.place({x:30,z:-345,y:.45,yaw:0,length:2.6});step(1)
  const [l,r]=date.people
  face(l);social.punch();step(8)
  check(l.recoil&&!l.down&&!r.recoil&&!r.down,'seated reaction target')
  const anchors=date.people.map(p=>p.root.position.clone())
  for(let i=0;i<28;i++){
    step(1)
    check(date.people.every((p,j)=>p.root.position.equals(anchors[j])),'seated reaction moved someone')
  }
  check(reports.join()==='3,3,3','seated social penalty')
  step(55);check(!l.recoil&&life.coupleTargets.includes(l)&&date.phase==='seated','seated recovery')
  date.group.visible=false;check(!life.coupleTargets.includes(l)&&!life.coupleTargets.includes(r),'culled targets')
}

async function capture(page,touch){
  const result=await page.evaluate(async touch=>{
    const {T,prepareAvatar,brawl}=combat
    await prepareAvatar()
    const canvas=document.querySelector('#scene'),renderer=new T.WebGLRenderer({canvas,preserveDrawingBuffer:true})
    renderer.setSize(innerWidth,innerHeight)
    const r=round({game:brawl,n:5,draw:true}),{scene,camera,S}=r
    scene.background=new T.Color(0x217587)
    scene.add(new T.HemisphereLight(0xffffee,0xaccbdc,2.3))
    const sun=new T.DirectionalLight(0xffefcf,1.6);sun.position.set(3,7,-3);scene.add(sun)
    const pixels=()=>{
      renderer.render(scene,camera)
      const gl=renderer.getContext(),out=new Uint8Array(innerWidth*innerHeight*4)
      gl.readPixels(0,0,innerWidth,innerHeight,gl.RGBA,gl.UNSIGNED_BYTE,out);return out
    }
    const start=pixels(),p=S.self.pos.clone(),stick=document.querySelector('.cp-stick'),box=stick.getBoundingClientRect()
    const button=document.querySelector('button[aria-label="闪避"]'),rect=button.getBoundingClientRect()
    if(touch){
      check(rect.left>box.right&&rect.bottom<=innerHeight,'touch layout')
      stick.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',pointerId:1,clientX:box.right,clientY:box.y+box.height/2}))
      button.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',pointerId:2}))
    }else{key('KeyD');tap('KeyC')}
    r.run(.13)
    const end=pixels(),colors=new Set()
    let changed=0
    for(let i=0;i<end.length;i+=48){
      colors.add((end[i]<<16)+(end[i+1]<<8)+end[i+2])
      if(Math.abs(start[i]-end[i])+Math.abs(start[i+1]-end[i+1])>16)changed++
    }
    const point=S.self.pos.clone().project(camera)
    check(S.self.dash?.evade&&p.distanceTo(S.self.pos)>1&&Math.abs(point.x)<.85&&Math.abs(point.y)<.85,'dodge or framing')
    check(changed>80&&colors.size>50,'empty canvas')
    window.cleanup=()=>{r.dispose();renderer.dispose()}
    return {touch,colors:colors.size,changed}
  },touch)
  await page.screenshot({path:`${folder}/evade-${touch?'mobile':'desktop'}.png`})
  await page.evaluate(()=>cleanup());await page.close()
  console.log(result)
}

try{
  const page=await setup()
  await page.evaluate(couplePunches)
  console.log('Couple punches, individual recovery, hidden targets, seated recoil and campus consequences passed')
  const report=await page.evaluate(movement)
  await page.evaluate(contacts)
  await page.evaluate(network)
  console.log('Campus shootout',await page.evaluate(shooting))
  await page.evaluate(roam)
  if(process.argv.includes('--capture'))for(const touch of [false,true])await capture(await setup(touch),touch)
  assert.deepEqual(errors,[])
  writeFileSync(folder+'/combat.json',JSON.stringify(report,null,2))
  console.table(report)
  console.log('Movement, timing, knockdowns, protection, remote actions, FPS, results and roaming passed')
}finally{await browser.close()}
