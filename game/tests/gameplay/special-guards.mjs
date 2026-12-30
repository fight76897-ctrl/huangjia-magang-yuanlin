// Exercise the application's real pursuit, round and flight loop in an in-memory page.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {build} from 'vite'
import {viteSingleFile} from 'vite-plugin-singlefile'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'
import {compressModels} from '../../tools/build/offline-game.mjs'
import {specialCode} from '../../src/gameplay/interaction/campus-rules.js'

const out='local/test-output/special-guards',report=[]
mkdirSync(out,{recursive:true})
const probe={name:'special-guards',enforce:'pre',transform(code,id){
  if(id.endsWith('/src/core/main.js'))return code.replace('openStop(firstStop)',`
    window.campus={T,scene,camera,renderer,pursuit,state,hero,get s(){return session?.stage},
      tick(){session.update(t+=1/60,1/60)},near(g){
        const p=g.root.position.clone();p.x+=.45
        return pursuit.update(t,0,{pos:p,mode:'walk',hour:state.hour,yaw:state.yaw},1).caught
      },draw(eye=camera){sky(t,pos,dusk,state,heading);renderer.render(scene,eye)}}
    openStop(firstStop)`)
  if(id.endsWith('/demolition/session.js'))return code.replace('stage:{map,effects,tank',`stage:{map,effects,tank,flight,ray,ground,
    alarm(){alertAt=time},get wanted(){return Number.isFinite(alertAt)},get damage(){return damage},get contact(){return bystanders.contact(ray,10)}`)
}}
const {output}=await build({configFile:false,publicDir:false,cacheDir:out+'/vite',logLevel:'error',plugins:[probe,viteSingleFile()],
  build:{write:false,outDir:out,emptyOutDir:false}})
const html=compressModels(output.find(f=>f.fileName==='index.html').source)

function prepare(){
  const {T,s,renderer,camera,pursuit,state,draw,tick,near}=campus,g=pursuit.guards[0],root=g.root
  renderer.setAnimationLoop(null)
  const check=(ok,message)=>{if(!ok)throw Error(message)}
  const run=n=>{while(n-->0)tick()}
  const clean=()=>!s.wanted&&s.damage===0&&pursuit.guards.every(a=>!a.root.visible&&!a.flight&&!a.down&&!a.nav.blast&&!a.nav.retry&&!a.nav.hold)
  const standing=root.scale.clone()
  function dispatch(){
    check(clean(),'pursuit not clean before alert')
    s.alarm();run(2)
    check(root.visible&&g.pursuer&&g.model&&root.getObjectByName('SecurityBandL'),'no real uniformed pursuer')
    const p=s.ray.at(5.7,root.position);p.y=s.ground(p.x,p.z)
    g.previous.copy(p);root.rotation.y=Math.atan2(p.x-state.pos.x,p.z-state.pos.z)
    run(2);draw()
    check(s.contact>4&&s.contact<6&&s.phase==='play','unclear path to pursuer '+s.contact)
    return {name:root.name,contact:s.contact,position:p.toArray()}
  }
  function launch(){
    tick()
    const active=s.flight.shots.filter(q=>q.body.visible)
    check(active.length===1&&!g.down,'expected one projectile before contact')
    const q=active[0]
    for(let i=0;i<12&&q.body.visible;i++)tick()
    check(!q.body.visible&&g.down&&g.nav.blast&&g.flight&&s.damage>0,'projectile did not launch the pursuing guard')
    check(Math.hypot(q.end.x-root.position.x,q.end.z-root.position.z)<1,'wrong contact')
    check(!near(g)&&!g.nav.hold&&s.phase==='play','guard arrested while knocked down')
    const flight=g.flight
    while(flight.elapsed<.58&&g.flight===flight)tick()
    check(root.visible&&flight.air>1.3&&s.phase==='play','missing visible airborne pose')
    draw()
    return {air:flight.air,travel:flight.travel,kind:q.weapon.kind,parts:flight.parts.length,position:root.position.toArray()}
  }
  function closeup(){
    const eye=camera.clone(false),p=root.getObjectByName('Pelvis').getWorldPosition(new T.Vector3())
    eye.fov=38;eye.position.copy(p).add(new T.Vector3(-3.9,.45,4.3));eye.lookAt(p.x,p.y-(camera.aspect<1?.18:.55),p.z)
    eye.updateProjectionMatrix();eye.updateMatrixWorld();draw(eye)
    return p.toArray()
  }
  function land(){
    const f=g.flight
    for(let i=0;i<100&&!f.grounded;i++)tick()
    check(f.grounded&&root.visible&&g.down&&!near(g)&&!g.nav.hold&&s.phase==='play','downed pursuer caught player on landing')
    check(Math.abs(root.position.y-s.ground(root.position.x,root.position.z))<.01,'incorrect landing height')
    draw();return {peak:f.peak,travel:f.travel,landed:f.landed,position:root.position.toArray()}
  }
  // Keep one unobstructed side view through the entire fade, alongside the normal camera.
  const sideEye=camera.clone(false)
  function side(start=false){
    if(start){
      const p=root.position
      sideEye.fov=42;sideEye.position.copy(p).add(new T.Vector3(-4.4,2.2,4.3));sideEye.lookAt(p.x,p.y+.8,p.z)
      sideEye.updateProjectionMatrix();sideEye.updateMatrixWorld()
    }
    draw(sideEye)
  }
  function shrink(){
    run(24);check(root.visible&&root.scale.y<standing.y*.8&&g.down&&!near(g),'missing non-catching shrink')
    side();return root.scale.y/standing.y
  }
  function retire(){
    const f=g.flight
    for(let i=0;i<25&&root.visible;i++)tick()
    const delay=f.elapsed-f.landed,retry=g.nav.retry
    check(delay>=.66&&delay<.69&&!root.visible&&!g.nav.blast&&!g.flight&&!g.down&&root.scale.equals(standing),'bad retirement '+delay)
    check(retry===5&&!near(g),'retired pursuer still active')
    draw();return {delay,retry}
  }
  function reinforce(){
    run(295);check(!root.visible&&s.phase==='play','early reinforcement')
    let frames=295
    while(!root.visible&&frames<310){tick();frames++}
    check(root.visible&&frames>=300&&frames<=302&&!g.down&&root.scale.equals(standing),'reinforcement missing or stale pose')
    check(near(g),'upright guard failed the near-contact control')
    return frames/60
  }
  function exitState(){
    return {wanted:s.wanted,damage:s.damage,noContact:s.contact===Infinity,scaleRestored:root.scale.equals(standing),
      noFixtures:!state.brokenFixtures&&!state.flightPosition,noGroup:!campus.scene.getObjectByName('DemolitionRound')&&!campus.scene.getObjectByName('DemolitionBystanders')}
  }
  window.test={dispatch,launch,closeup,land,side,shrink,retire,reinforce,run,clean,exitState,standing}
  check(state.specialRound&&s.phase==='play'&&clean(),'special mode entry')
}

const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader','--mute-audio']})
try{
  for(const touch of [false,true]){
    const label=touch?'touch':'desktop',viewport=touch?{width:412,height:892}:{width:1440,height:900}
    const page=await browser.newPage({viewport,isMobile:touch,hasTouch:touch}),row={label,viewport,errors:[],images:[]}
    report.push(row);page.setDefaultTimeout(30000)
    if(!touch)await page.addInitScript(()=>Object.defineProperty(navigator,'maxTouchPoints',{value:0}))
    page.on('pageerror',e=>row.errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')row.errors.push(m.text().slice(0,400))})
    await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:html}))
    const click=selector=>touch?page.tap(selector):page.click(selector)
    const nav=name=>click(`#demolitionHud nav [aria-label="${name}"]`)
    async function checkHeader(){
      const gaps=await page.evaluate(()=>{
        const box=s=>document.querySelector(s).getBoundingClientRect(),header=box('#demolitionHud header')
        return {notice:box('#demolitionHud header span').height,nav:box('#demolitionHud nav').left-header.right,
          below:box(innerWidth<=900?'.dm-charge':'#dm-case-open').top-header.bottom}
      })
      assert(gaps.notice>0&&gaps.nav>=0&&gaps.below>=0,`hidden warning or overlapping HUD: ${JSON.stringify(gaps)}`)
      return gaps
    }
    async function confirm(name){
      await nav(name)
      assert.equal(await page.innerText('#dm-pause:modal #dm-confirm-action'),name==='重新开始'?'确认重新开始':'确认退出')
      assert(await page.evaluate(()=>{
        const guard=campus.pursuit.guards[0],elapsed=guard.flight?.elapsed
        test.run(10)
        return campus.state.specialRound&&guard.flight?.elapsed===elapsed
      }),'round advanced before confirmation')
      await click('#dm-confirm-action')
    }
    async function shot(name){
      const file=`${label}-${name}.png`,image=PNG.sync.read(await page.screenshot({path:`${out}/${file}`})),colors=new Set()
      for(let i=0;i<image.data.length;i+=192)colors.add(image.data.readUInt32BE(i))
      assert(colors.size>220,'blank '+file);row.images.push(file)
    }
    const cdp=touch&&await page.context().newCDPSession(page)
    async function fire(mouse=false){
      if(touch)await click('#courtPad .cp-actions button.main')
      else if(mouse)await page.mouse.click(viewport.width/2,viewport.height/2)
      else await page.keyboard.press('x')
      const result=await page.evaluate(()=>test.launch())
      if(mouse&&!touch){await page.evaluate(()=>document.exitPointerLock?.());await page.waitForFunction(()=>!document.pointerLockElement)}
      return result
    }
    async function alert(){
      if(touch){
        const drag=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
        const p={x:viewport.width/2,y:viewport.height*.4,id:1}
        await drag('touchStart',p);await drag('touchMove',{...p,y:p.y+57});await drag('touchEnd')
        await page.evaluate(()=>test.run(22))
      }else{
        await page.keyboard.down('PageDown');await page.evaluate(()=>test.run(22));await page.keyboard.up('PageDown')
      }
      return page.evaluate(()=>test.dispatch())
    }
    try{
      await page.goto('https://special-guards.test/#north',{timeout:100000})
      await page.waitForSelector('#load[hidden]',{state:'attached',timeout:100000})
      const ordinary=()=>page.evaluate(()=>({pos:campus.state.pos.toArray(),wallet:localStorage.getItem('smu:commerce:v1'),fleet:localStorage.getItem('smu:parking:2')}))
      const before=await ordinary()
      await click('#pause');await click('#secret');await page.fill('#secretCode',specialCode);await click('#applyCode');await click('#startDemolition')
      await page.waitForSelector('#demolitionHud[data-mode="foot"]');await page.evaluate(prepare)
      row.header=await checkHeader()
      if(touch){await page.setViewportSize({width:320,height:640});row.narrow=await checkHeader()}
      await click('#dm-open-pause')
      assert(await page.locator('#dm-pause:modal #dm-resume:focus').count())
      await click('#dm-request-restart')
      assert(await page.locator('#dm-pause:modal #dm-resume:focus').count())
      await page.evaluate(()=>campus.draw());await shot('confirm')
      await page.keyboard.press('Escape')
      assert(await page.evaluate(()=>!campus.state.paused&&campus.state.specialRound&&!document.querySelector('dialog[open]')),'Escape leaked out of confirmation')
      if(touch)await page.setViewportSize(viewport)
      row.guard=await alert();await shot('chase');row.launch=await fire();await shot('airborne')
      row.pelvis=await page.evaluate(()=>test.closeup());await shot('closeup')
      row.landing=await page.evaluate(()=>test.land());await shot('landed')
      await page.evaluate(()=>test.side(true));await shot('side-landed')
      row.relativeScale=await page.evaluate(()=>test.shrink());await shot('side-shrinking')
      row.retired=await page.evaluate(()=>test.retire());await shot('gone')
      await page.evaluate(()=>test.side());await shot('side-gone')
      row.reinforcement=await page.evaluate(()=>test.reinforce())
      await nav('神秘代码');await click('#dm-console [data-code="LEAVEMEALONE"]');await click('#dm-console form button')
      await page.waitForSelector('#courtPad:visible')
      assert(await page.evaluate(()=>{test.run(310);return test.clean()}),'clear alert did not persist')
      assert.equal(await page.innerText('#demolitionHud header small'),'模拟中')
      row.cleared=true
      await confirm('重新开始');await alert();await fire(true);await confirm('重新开始')
      assert(await page.evaluate(()=>{test.run(10);return test.clean()&&campus.pursuit.root.scale.equals(test.standing)&&!campus.s.flight.shots.some(q=>q.body.visible)}),'restart during flight')
      row.restarted=true
      await alert();await fire();await confirm('退出特殊模式')
      row.exit=await page.evaluate(()=>test.exitState())
      assert(await page.evaluate(()=>!campus.s&&!campus.state.specialRound&&campus.hero.root.visible&&test.clean()&&!document.querySelector('#demolitionHud,#courtPad')),'exit during flight')
      assert.deepEqual(row.exit,{wanted:false,damage:0,noContact:true,scaleRestored:true,noFixtures:true,noGroup:true})
      assert.deepEqual(await ordinary(),before);row.cleanup=true
      console.log(label,row.guard,row.launch,row.landing,row.retired,'reinforcement',row.reinforcement)
    }catch(e){row.errors.push(e.message);console.error(label,e.stack);await page.screenshot({path:`${out}/${label}-failed.png`}).catch(()=>{})}
    finally{await page.close();writeFileSync(`${out}/report.json`,JSON.stringify(report,null,2))}
  }
}finally{await browser.close()}
assert.deepEqual(report.flatMap(r=>r.errors),[])
console.log('Special guards PASS',out)
