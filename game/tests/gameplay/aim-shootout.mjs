// Run the real missions, first-person models, input handlers and render loop
// with a stepped clock. Inspection hooks exist only in this local Vite server.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {PNG} from 'pngjs'

const out='local/test-output/aim-shootout'
mkdirSync(out,{recursive:true})
const probe={name:'shootout-inspection',enforce:'pre',transform(code,id){
  if(id.endsWith('/src/core/main.js'))return `
    import {createStage as aimStage} from '../gameplay/party/stage.js'
    import aimGame from '../gameplay/party/games/shootout.js'
    import {entrance as aimEntrance,hong as aimBridge,ground as aimGround,wet as aimWet,tower as aimTower} from '../world/map/layout.js'
    import {Capsule as AimCapsule} from 'three/addons/math/Capsule.js'
    import {accessible as aimAccessible} from '../world/map/routes.js'
    `+code.replace('openStop(firstStop)',`
    window.qa={T,scene,camera,hero,state,renderer,quests,follow,finish,world,place,aimBridge,aimGround,aimWet,aimAccessible,aimTower,AimCapsule,library:aimEntrance(1),
      get stage(){return session?.stage},get pitch(){return pitch},set pitch(v){pitch=v},
      party(seats=2){return partyLaunch(kit=>aimStage(kit,aimGame,{seed:33,sid:'aim',authority:'a',selfId:'a',options:{map:'library',mode:seats===8?'4v4':'1v1',seats},
        players:Array.from({length:seats},(_,i)=>({id:String.fromCharCode(97+i),team:i%2,name:i?'Rival '+i:'Me'}))},{position:()=>null,send(){}},{}))},
      update(dt){session.update(t+=dt,dt)}}
    openStop(firstStop)`)
  if(id.endsWith('/missions/water-fight.js'))return code.replace('kit.begin(mission);hud()',`
    window.waterTest={me,shots,gun,model,bots,all,fly,mission,taps,banks,map,respawn,obstacle,get phase(){return phase}}
    kit.begin(mission);hud()`)
}}
const server=await createServer({configFile:false,cacheDir:out+'/vite',plugins:[probe],logLevel:'error',
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null,forwardConsole:false}})

function setup(){
  const {T,camera,scene,state,hero,renderer}=qa,canvas=document.querySelector('#scene')
  renderer.setAnimationLoop(null)
  window.check=(value,msg)=>{if(!value)throw Error(msg)}
  window.closeTo=(a,b,msg,eps=1e-6)=>check(Math.abs(a-b)<eps,`${msg}: ${a} vs ${b}`)
  window.draw=()=>{camera.updateMatrixWorld();renderer.render(scene,camera)}
  window.delta=(x,y)=>canvas.dispatchEvent(new MouseEvent('mousemove',{bubbles:true,movementX:x,movementY:y}))
  window.verify=(selector)=>{
    const mark=document.querySelector(selector).getBoundingClientRect(),view=canvas.getBoundingClientRect()
    closeTo(mark.x+mark.width/2,view.x+view.width/2,'crosshair x',.6)
    closeTo(mark.y+mark.height/2,view.y+view.height/2,'crosshair y',.6)
    const dir=camera.getWorldDirection(new T.Vector3())
    closeTo(Math.cos(hero.root.rotation.y+state.yaw),1,'body yaw')
    closeTo(Math.atan2(dir.x,-dir.z),Math.atan2(Math.sin(state.yaw),Math.cos(state.yaw)),'camera yaw')
    closeTo(dir.y,-Math.sin(qa.pitch),'camera pitch')
  }
  window.failedLock=()=>{
    window.attempts=0
    canvas.requestPointerLock=()=>{attempts++;return Promise.reject(new Error('test: unavailable'))}
  }
  window.unlock=()=>document.exitPointerLock?.()
  window.startParty=()=>{
    qa.party();const s=qa.stage,origin=s.self.pos,enemy=s.actors[1],emit=s.emit
    window.events=[];s.emit=e=>{if(e.e==='shot')events.push(e);emit(e)}
    s.now=3.51;qa.update(.017);s.time=10
    const x=qa.library.x,z=qa.library.z+38
    origin.set(x,0,z);enemy.pos.set(x,0,z-15);state.yaw=0;qa.pitch=.033
    s.self.data.safe=enemy.data.safe=0
    window.step=(n=1,dt=1/60)=>{for(let i=0;i<n;i++)qa.update(dt);draw()}
    window.centerRival=()=>{
      const d=13
      enemy.pos.set(origin.x+Math.sin(state.yaw)*d,origin.y+.55-d*Math.tan(qa.pitch),origin.z-Math.cos(state.yaw)*d)
    }
    window.shotCheck=()=>{
      const event=events.at(-1),hit=new T.Vector3().fromArray(event.to).project(camera)
      check(event.id==='b','missed visible rival '+JSON.stringify(event))
      check(s.actors[1].data.hp===event.hp&&event.hp===(event.weapon===0?75:0),'shot did not apply damage')
      check(event.ammo===(event.weapon===0?29:4),'shot did not consume one round')
      closeTo(hit.x,0,'rifle impact x');closeTo(hit.y,0,'rifle impact y')
      verify('.rf-cross');return {hp:event.hp,ammo:event.ammo}
    }
    window.jumpCheck=()=>{
      s.respawn(enemy,{x,y:0,z:z-9,yaw:Math.PI})
      const count=events.length
      s.receive('b',{t:'act',a:'special',x,y:.79,z:z-9,yaw:Math.PI,v:{op:'fire',yaw:Math.PI,pitch:.12}})
      const shot=events.at(-1)
      check(events.length===count+1&&shot.by==='b','jump shot unavailable')
      closeTo(shot.from[1],.79+1.55,'replicated jump height')
    }
    step();verify('.rf-cross')
  }
  window.startWater=()=>{
    qa.quests.fight.begin()
    const w=waterTest
    window.checkBanks=()=>{
      const {map,all,taps,banks}=waterTest
      const ray=new T.Ray(),body=new qa.AimCapsule(new T.Vector3(),new T.Vector3(),1)
      let minView=Infinity,minTower=Infinity
      function valid(p,team){
        const [x,z]=map.ends[team]
        check(Math.hypot(p.x-x,p.z-z)<=29.01&&!qa.aimWet(p.x,p.z)&&qa.aimAccessible(p.x,p.z),`invalid ${map.id} shore ${team}`)
        if(map.id==='tower'){
          const [u,v]=map.ends[1-team],y=qa.aimGround(p.x,p.z)
          minTower=Math.min(minTower,Math.hypot(p.x-qa.aimTower[0],p.z-qa.aimTower[1]))
          body.start.set(p.x,y+1.01,p.z);body.end.set(p.x,y+1.43,p.z)
          check(!qa.world.capsuleIntersect(body),'tower wall too close')
          ray.origin.set(p.x,y+1.59,p.z);ray.direction.set(u-p.x,0,v-p.z).normalize()
          minView=Math.min(minView,qa.world.rayIntersect(ray)?.distance??Infinity)
          check(minTower>=16&&minView>=7,`tower clearance ${minTower}/${minView}`)
        }
      }
      for(const a of all)valid(a.p,a.team)
      taps.forEach((p,i)=>valid(p,Math.floor(i/2)))
      banks.forEach((pool,i)=>pool.forEach(p=>valid(p,i)))
      return {map:map.id,count:all.length,banks:banks.map(pool=>pool.length),...(map.id==='tower'?{minView,minTower}:{})}
    }
    check(w.map.id==='hong'&&w.all.length===8,'default Hongqiao teams')
    const [[ax,az],[bx,bz]]=qa.aimBridge.points
    const home=state.pos.clone(),yaw=Math.atan2(bx-home.x,home.z-bz)
    closeTo(state.yaw,yaw,'view across bridge');checkBanks()
    let clock=0
    window.tick=(n=1,dt=1/60)=>{
      for(let i=0;i<n;i++)w.mission.update(clock+=dt,dt,0)
      qa.follow(dt);draw()
    }
    tick(65,.05);check(w.phase==='run','water countdown')
    for(const b of w.bots){b.out=60;b.npc.root.visible=false}
    const foe=w.bots.find(a=>a.team===1)
    window.placeFoe=(distance=10)=>{
      const p=state.pos
      foe.out=foe.safe=foe.speed=foe.wet=0;foe.goal=null;foe.think=foe.fire=50
      foe.npc.root.visible=true;foe.p.set(p.x+Math.sin(state.yaw)*distance,0,p.z-Math.cos(state.yaw)*distance)
      foe.p.y=qa.aimGround(foe.p.x,foe.p.z)
    }
    window.resetWater=()=>{
      qa.place(home.x,home.z,yaw);qa.pitch=-.038
      placeFoe();tick(6);verify('.fp-mark')
    }
    window.checkJet=(dt=1/60)=>{
      const s=w.shots.find(q=>q.by===w.me)
      check(s,'missing player jet')
      const muzzle=new T.Vector3(0,0,-.48).applyMatrix4(w.gun.matrixWorld)
      closeTo(muzzle.distanceTo(new T.Vector3(s.x,s.y,s.z)),0,'nozzle origin')
      const count=w.me.tank
      for(let i=0;i<160&&w.shots.includes(s);i++)w.fly(dt)
      const point=new T.Vector3(s.x,s.y,s.z).project(camera)
      closeTo(point.x,0,'jet x',.002);closeTo(point.y,0,'jet y',.005)
      check(foe.wet===11,'water hit wrong target '+foe.wet)
      verify('.fp-mark');return {tank:count,wet:foe.wet,projected:[point.x,point.y]}
    }
    window.cover=()=>{
      tick(100)
      const dir=new T.Vector3(bx-ax,0,bz-az).normalize(),side=new T.Vector3(-dir.z,0,dir.x)
      const ray=new T.Ray(),hit=new T.Vector3()
      let found=false
      for(const sign of [1,-1])for(let i=4;i<34&&!found;i+=.2){
        ray.origin.set(ax,0,az).addScaledVector(dir,i);ray.origin.y=qa.aimGround(ray.origin.x,ray.origin.z)+.74
        ray.direction.copy(side).multiplyScalar(sign)
        const d=qa.world.rayIntersect(ray)?.distance
        if(!(d>2&&d<4.4))continue
        ray.at(d-.51,hit);qa.place(hit.x,hit.z,Math.atan2(ray.direction.x,-ray.direction.z));qa.pitch=.92
        ray.origin.copy(state.pos);ray.origin.y+=1.59
        ray.direction.multiplyScalar(Math.cos(qa.pitch));ray.direction.y=-Math.sin(qa.pitch)
        const obstruction=qa.world.rayIntersect(ray)?.distance
        found=obstruction>0&&obstruction<.89
      }
      check(found,'no near Hongqiao railing')
      placeFoe(3.15);tick(6)
    }
    window.coverCheck=()=>{
      tick()
      const s=w.shots.find(q=>q.by===w.me)
      check(s,'missing cover jet');w.fly(.08)
      check(!w.shots.includes(s)&&foe.wet===0,'jet went through close cover')
      check(Math.hypot(s.x-state.pos.x,s.z-state.pos.z)<.58,'impact behind cover')
      resetWater()
    }
    resetWater()
  }
}

function teamLayout(){
  const header=document.querySelector('#partyHud header'),score=header.querySelector('p')
  const bar=document.querySelector('.rf-bar'),range=document.createRange(),problems=[]
  range.selectNodeContents(score)
  const lines=new Set(Array.from(range.getClientRects(),r=>Math.round(r.top))).size
  const controls=['#partyHud header','.rf-bar','.rf-cross','.pt-players','.pt-roster','.pt-exit','.rf-tools button','.cp-actions button','.cp-stick']
  const rects=[]
  for(const selector of controls)for(const el of document.querySelectorAll(selector)){
    const r=el.getBoundingClientRect()
    if(!r.width||!r.height)continue
    const name=el.getAttribute('aria-label')||selector
    if(r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5)problems.push(`${name} out of viewport`)
    if(el.textContent.trim()&&(el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1))problems.push(`${name} text overflow`)
    if(el.matches('button,.cp-stick')&&!el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))problems.push(`${name} blocked`)
    for(const [other,box] of rects){
      const dx=Math.min(box.right,r.right)-Math.max(box.left,r.left),dy=Math.min(box.bottom,r.bottom)-Math.max(box.top,r.top)
      if(dx>.5&&dy>.5)problems.push(`${other} overlaps ${name} by ${dx.toFixed(1)} x ${dy.toFixed(1)}`)
    }
    rects.push([name,r])
  }
  const buttons=[...document.querySelectorAll('.rf-tools button,.cp-actions button')]
  check(buttons.length===5&&buttons.every(b=>b.getBoundingClientRect().width>=40),'missing or small action')
  check(qa.stage.actors.length===8&&document.querySelectorAll('.pt-roster li').length===8,'missing 4v4 roster')
  check(score.textContent.includes('橙 48 : 44 蓝')&&score.textContent.includes('你在橙队'),'missing team score '+score.textContent)
  verify('.rf-cross')
  return {viewport:`${innerWidth}x${innerHeight}`,lines,score:score.textContent,ammo:bar.textContent,
    gap:bar.getBoundingClientRect().top-header.getBoundingClientRect().bottom,problems}
}

async function checkTeamHud(page,snap){
  const results=[]
  await page.evaluate(()=>{
    qa.party(8)
    const s=qa.stage
    s.now=3.51;qa.update(.017);s.time=12
    s.actors.forEach(a=>{a.score=a.data.team===0?12:11;a.data.safe=0})
    s.self.pos.set(qa.library.x,0,qa.library.z+38);qa.state.yaw=0;qa.pitch=.033
    step()
  })
  for(const [width,height] of [[320,568],[390,844],[568,320],[640,360],[720,360],[844,390]]){
    await page.setViewportSize({width,height})
    await page.waitForFunction(([w,h])=>innerWidth===w&&innerHeight===h&&Math.abs(qa.camera.aspect-w/h)<.001,[width,height])
    await page.evaluate(()=>step(95))
    const layout=await page.evaluate(teamLayout)
    await snap(`4v4-${layout.viewport}`)
    const states=[layout]
    if(await page.locator('.pt-players').isVisible()){
      await page.tap('.pt-players')
      assert(await page.locator('.pt-roster.expanded').isVisible())
      states.push(await page.evaluate(teamLayout))
      await page.tap('.pt-players')
    }
    await page.tap('.rf-tools button:first-child');await page.evaluate(()=>step())
    const swapped=await page.evaluate(teamLayout)
    assert.notEqual(swapped.ammo,layout.ammo,'touch weapon switch')
    await page.tap('.rf-tools button:last-child');await page.evaluate(()=>step())
    assert.equal(await page.getAttribute('.rf-tools button:last-child','aria-pressed'),'true')
    const scoped=await page.evaluate(teamLayout)
    const ammo=await page.evaluate(()=>qa.stage.self.data.ammo[qa.stage.self.data.weapon])
    await page.tap('.cp-actions button.main');await page.evaluate(()=>step())
    assert.equal(await page.evaluate(()=>qa.stage.self.data.ammo[qa.stage.self.data.weapon]),ammo-1,'touch fire')
    await page.tap('.rf-tools button:last-child');await page.evaluate(()=>step())
    await page.tap('.cp-actions button:nth-child(3)');await page.evaluate(()=>step())
    const reload=await page.evaluate(teamLayout)
    assert.match(reload.ammo,/换弹/)
    await page.tap('.cp-actions button:nth-child(2)');await page.evaluate(()=>step())
    assert(await page.evaluate(()=>qa.stage.self.vy>0),'touch jump')
    states.push(swapped,scoped,reload)
    layout.problems=[...new Set(states.flatMap(r=>r.problems))]
    layout.gap=Math.min(...states.map(r=>r.gap))
    layout.states=states.length
    console.log('4v4',layout);results.push(layout)
    await page.evaluate(()=>step(148))
  }
  await page.evaluate(()=>qa.finish())
  for(const row of results){
    assert.deepEqual(row.problems,[],row.viewport+' '+row.problems.join(', '))
    assert(row.gap>=4,`${row.viewport} score/health gap ${row.gap}px`)
    if(row.viewport.startsWith('320x')||row.viewport.startsWith('390x'))assert.equal(row.lines,2,'expected a wrapped team score')
  }
  return results
}

async function checkPage(browser,mobile){
  const name=mobile?'touch':'desktop',errors=[],report={name}
  const viewport=mobile?{width:390,height:844}:{width:1200,height:750}
  const page=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile})
  if(!mobile)await page.addInitScript(()=>Object.defineProperty(navigator,'maxTouchPoints',{value:0}))
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  page.on('console',e=>{if(e.type()==='error'){errors.push(e.text().slice(0,420));console.error(errors.at(-1))}})
  const cdp=await page.context().newCDPSession(page)
  const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{id:1,x,y}]})
  async function finger(selector,dx=0,dy=0){
    const r=await page.locator(selector).boundingBox();assert(r,selector)
    const x=r.x+r.width/2,y=r.y+r.height/2
    await touch('touchStart',x,y)
    if(dx||dy)await touch('touchMove',x+dx,y+dy)
    await touch('touchEnd')
  }
  async function snap(label){
    const data=await page.screenshot({path:`${out}/${name}-${label}.png`}),image=PNG.sync.read(data)
    const colors=new Set()
    for(let i=0;i<image.data.length;i+=224)colors.add(image.data.readUInt32BE(i))
    assert(colors.size>150,'blank '+label);assert.deepEqual(errors,[])
  }
  const press=async selector=>{if(mobile)await finger(selector);else await page.mouse.down()}
  const release=async()=>{if(!mobile)await page.mouse.up()}
  try{
    await page.goto(server.resolvedUrls.local[0]+'#north',{timeout:90000})
    await page.waitForSelector('#load[hidden]',{state:'attached',timeout:90000})
    await page.evaluate(setup);await page.evaluate(()=>startParty())
    await snap('rifle')
    if(mobile){
      await finger('#scene',32,-12)
      await page.evaluate(()=>{closeTo(qa.state.yaw,32*.0048,'touch turn',.006);step();verify('.rf-cross')})
    }else{
      await page.mouse.move(600,375)
      await page.evaluate(()=>{const a=qa.state.yaw,p=qa.pitch;delta(40,-12);closeTo(qa.state.yaw-a,40*.00235,'mouse hover');closeTo(qa.pitch-p,-12*.00235,'mouse pitch')})
      await page.mouse.down({button:'right'})
      await page.waitForFunction(()=>document.pointerLockElement===document.querySelector('#scene'),null,{timeout:4500})
      await page.evaluate(()=>{const a=qa.state.yaw;delta(20,0);closeTo(qa.state.yaw-a,20*.00235*.65,'rifle zoom sensitivity');step()})
    }
    await page.evaluate(()=>{centerRival();step()})
    await press('.cp-actions button.main');await release()
    report.rifle=await page.evaluate(()=>{step();check(events.length===1,'duplicate fire');return shotCheck()})
    await snap('hit')
    if(!mobile){
      await page.mouse.up({button:'right'});await page.evaluate(()=>{step(12);unlock()})
      await page.waitForFunction(()=>!document.pointerLockElement)
      await page.evaluate(()=>{failedLock();step()})
    }
    await page.keyboard.press('2');await page.evaluate(()=>step(18))
    await snap('sniper')
    if(mobile)await page.tap('.rf-tools button:last-child')
    else await page.mouse.down({button:'right'})
    await page.evaluate(()=>{
      step();check(document.querySelector('.rf-screen.scope'),'scope missing')
      if(!navigator.maxTouchPoints){const a=qa.state.yaw;delta(-15,0);closeTo(qa.state.yaw-a,-15*.00235*.3,'sniper zoom sensitivity')}
      centerRival();step();verify('.rf-cross')
    })
    await snap('scope');await press('.cp-actions button.main');await release()
    report.sniper=await page.evaluate(()=>{step();check(events.length===2,'sniper cadence');return shotCheck()})
    if(!mobile){
      await page.mouse.up({button:'right'});await page.keyboard.press('1');await page.evaluate(()=>step(100))
      await page.mouse.down();await page.evaluate(()=>{const n=events.length;window.dispatchEvent(new Event('blur'));step(25);check(n===events.length&&attempts>0,'party release')})
      await page.mouse.up()
    }
    await page.evaluate(()=>{jumpCheck();qa.finish();check(!document.querySelector('#scene.mouse-aim'),'party mouse leak');delete document.querySelector('#scene').requestPointerLock;startWater()})
    await snap('water')
    if(mobile){
      const yaw=await page.evaluate(()=>qa.state.yaw)
      await finger('#scene',20,9)
      await page.evaluate(yaw=>{closeTo(qa.state.yaw-yaw,.0072*20,'canvas touch',.009);resetWater()},yaw)
    }else{
      await page.mouse.move(600,375)
      await page.evaluate(()=>{const a=qa.state.yaw,p=qa.pitch;delta(24,-10);closeTo(qa.state.yaw-a,24*.00235,'water hover');closeTo(qa.pitch-p,-10*.00235,'water pitch');resetWater()})
    }
    await press('.fp-fire')
    if(!mobile)await page.waitForFunction(()=>!!document.pointerLockElement,null,{timeout:4500})
    await page.evaluate(()=>{if(!navigator.maxTouchPoints)delta(34,5);placeFoe();tick()})
    await release();report.jet=await page.evaluate(()=>checkJet(1/30))
    await page.evaluate(()=>{tick(6);unlock()})
    await page.waitForFunction(()=>!document.pointerLockElement)
    if(!mobile){
      await page.evaluate(()=>{failedLock();resetWater();delta(-24,3);placeFoe(14)})
      await page.mouse.down();await page.mouse.up();await page.evaluate(()=>tick())
      report.fallback=await page.evaluate(()=>{check(attempts>0,'no lock attempt');return checkJet(.05)})
      await page.mouse.down();await page.evaluate(()=>{tick(8);const tank=waterTest.me.tank;window.dispatchEvent(new Event('blur'));tick(25);check(tank===waterTest.me.tank,'spray after blur')});await page.mouse.up()
    }else{
      const yaw=await page.evaluate(()=>qa.state.yaw)
      await finger('.fp-fire',18,-12)
      await page.evaluate(a=>{closeTo(qa.state.yaw-a,.0068*18,'water thumb',.009);tick()},yaw)
    }
    await page.evaluate(()=>cover());await press('.fp-fire');await release()
    await page.evaluate(()=>{coverCheck();waterTest.me.tank=48;tick(6)
      const glass=waterTest.gun.getObjectByName('Water reservoir'),level=waterTest.gun.getObjectByName('Water level')
      check(glass.material.transparent&&glass.material.opacity<.5,'opaque tank')
      closeTo(level.scale.y,.4,'water level')
    })
    await press('.fp-fire');await page.evaluate(()=>{tick();tick(3)});await release()
    await snap('spray')
    report.locations=await page.evaluate(()=>{
      const rows=[]
      for(const id of ['library','tower','lake','hong'])for(const n of [2,4,6,8]){
        qa.quests.current.cancel();qa.quests.fight.begin(id,n)
        const w=waterTest,info=checkBanks()
        check(info.map===id&&info.count===n&&w.all.filter(a=>a.team===1).length===n/2,'team size '+id)
        if(id==='tower'){
          qa.follow(.02);qa.camera.updateMatrixWorld()
          const ray=new qa.T.Ray(qa.camera.position.clone(),qa.camera.getWorldDirection(new qa.T.Vector3()))
          info.openingView=qa.world.rayIntersect(ray)?.distance??Infinity
          check(info.openingView>=7,'tower camera faces wall')
        }
        const prev=w.all.map(a=>a.p.clone())
        for(const a of w.all)a.out=.01
        w.mission.update(0,.02,0);checkBanks()
        check(w.all.every((a,i)=>a.safe>0&&a.p.distanceTo(prev[i])>3.9),'respawn '+id)
        w.me.tank=0;w.me.p.copy(w.taps[0]);w.mission.update(.04,.02,0);check(w.me.tank>0,'refill '+id)
        if(id==='hong'&&n===2){
          const [[x,z],[u,v]]=qa.aimBridge.points,p=w.bots[0].p
          const [start]=w.banks[1];p.copy(start);w.me.p.copy(w.banks[0][0])
          const initial=Math.hypot(p.x-x,p.z-z)
          for(let i=1;i<=330;i++)w.mission.update(i*.05,.05,0)
          info.advance=initial-Math.hypot(p.x-x,p.z-z)
          check(info.advance>30&&Math.hypot(p.x-u,p.z-v)>25,'bridge approach '+info.advance)
        }
        rows.push(info)
      }
      return rows
    })
    await page.evaluate(()=>{
      qa.quests.current.cancel();const yaw=qa.state.yaw;delta(24,12)
      check(!document.querySelector('#scene.mouse-aim,#fpsLayer,#partyHud')&&qa.state.yaw===yaw,'input leak')
    })
    if(mobile)report.hud=await checkTeamHud(page,snap)
    assert.deepEqual(errors,[]);console.log(name,report.rifle,report.sniper,report.jet,report.locations.length,'map/team combinations',report.locations.find(r=>r.advance));return report
  }catch(e){await page.screenshot({path:`${out}/${name}-failed.png`});throw e}
  finally{await page.close()}
}
let browser
try{
  await server.listen()
  browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader','--mute-audio']})
  const results=[]
  for(const mobile of [false,true])results.push(await checkPage(browser,mobile))
  writeFileSync(`${out}/report.json`,JSON.stringify(results,null,2)+'\n')
}finally{await browser?.close();await server.close()}
