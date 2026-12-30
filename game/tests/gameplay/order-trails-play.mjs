import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'

const output=process.env.TRAIL_OUT||'local/test-output/order-trails'
mkdirSync(output,{recursive:true})
const hooks={name:'order-trail-probe',enforce:'pre',
  transform(source,id){
    if(id.endsWith('/src/gameplay/missions/missions.js')){
      assert(source.includes('kit.chat=chat'))
      return source.replace('kit.chat=chat',`kit.chat=chat
        window.missionTools=kit;window.orderProbe=kit.story.trails`)
    }
    if(!id.endsWith('/src/core/main.js'))return
    assert(source.includes('openStop(firstStop)'))
    return source.replace('openStop(firstStop)',`openStop(firstStop)
      window.trailGame={state,scene,world,renderer,quests,lens,camera,security,ui,mp,ground,
        get t(){return t},go(x,z,yaw=0){clear();state.yaw=heading=yaw;pitch=.13;hero.root.rotation.y=-yaw;pos.set(x,ground(x,z),z);lastHud=-1},
        blocked(x,z){const y=ground(x,z);return !!world.capsuleIntersect(new Capsule(new T.Vector3(x,y+.36,z),new T.Vector3(x,y+1.43,z),.335))}}
      Object.assign(state,{timeScale:0,syncClock:false,autoQuality:false,crowdDensity:1,quality:2,weather:0,rain:0})`)
  }}
const server=await createServer({configFile:false,logLevel:'error',plugins:[hooks],cacheDir:output+'/vite',
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null,forwardConsole:false},optimizeDeps:{entries:['src/core/main.js']}})
let browser,page
const errors=[]
try{
  await server.listen()
  browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
  page=await browser.newPage({viewport:{width:1280,height:800},hasTouch:true});page.setDefaultTimeout(18000)
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
  page.on('console',m=>{if(m.type()==='error'){console.error(m.text());errors.push(m.text())}})
  await page.goto(server.resolvedUrls.local[0]+'#guard')
  const ready=()=>page.waitForFunction(()=>window.trailGame&&document.querySelector('#load[hidden]'),null,{timeout:120000})
  const tick=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
  await ready();await tick()
  const routes=await page.evaluate(()=>{
    const out=[],{blocked,ground,security}=trailGame
    for(const [a,b] of [[[1.7,13.6],[11.3,32]],[[27,-99],[27,-130]],[[27,-130],[27,-165]],[[27,-165],[26.5,-202]],
      [[-24.9,-152],[-25,-160]],[[-25,-160],[-25.7,-209]],[[238.6,-344.1],[255.385,-347.98]],[[33.5,-413],[34,-428]],[[34,-428],[34,-439]]]){
      const count=Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])*5),obstacles=[]
      for(let j=0;j<=count;j++){
        const x=a[0]+(b[0]-a[0])*j/count,z=a[1]+(b[1]-a[1])*j/count
        if(blocked(x,z))obstacles.push([x,z,ground(x,z)])
      }
      out.push({a,b,samples:count+1,obstacles})
    }
    return {out,guards:security.guards.map(g=>g.root.name)}
  })
  writeFileSync(output+'/campus.json',JSON.stringify(routes,null,2)+'\n')
  console.log('World capsule contacts',routes.out.map(s=>s.obstacles.length),routes.guards)
  assert(!routes.out.some(s=>s.obstacles.length),'check campus.json')
  assert(routes.guards.includes('NightPatrol2'))
  async function shot(name){
    await tick()
    const {data}=PNG.sync.read(await page.screenshot({path:`${output}/${name}.png`}))
    const colors=new Set();for(let i=0;i<data.length-4;i+=272)colors.add(data.readUInt32BE(i))
    assert(colors.size>120,`${name}: blank canvas`)
    assert(await page.evaluate(()=>[...document.querySelectorAll('dialog[open],#modal button,#mission:not([hidden])')].every(e=>e.scrollWidth<=e.clientWidth+2)),name+' overflow')
  }
  // Run the real mission manager and input prompts. Drive the longer walks in
  // bounded simulation steps so this test is independent of browser frame rate.
  async function setup(){await page.evaluate(()=>{
    const {state,go,quests,ground,scene,security}=trailGame,kit=missionTools
    window.checks={done:JSON.parse(sessionStorage.getItem('trail-test')||'[]'),get m(){return quests.current},
      start(index,hour,x,z,yaw=0){
        const job=kit.delivery.job
        Object.assign(job.data,{chapter:index,done:2*index+1});state.hour=hour
        go(x,z,yaw)
        return orderProbe.begin(index,()=>{
          if(quests.current)throw Error('onDone before clear')
          this.done.push(index);sessionStorage.setItem('trail-test',JSON.stringify(this.done))
          const order=kit.delivery.story()
          if(order?.ready&&!kit.delivery.accept(order))throw Error('delivery rejected')
        })
      },
      step(x,z,dt=.05){state.pos.set(x,ground(x,z),z);this.m.update(trailGame.t,dt)},
      walk(x,z){
        const a=state.pos.clone(),n=Math.ceil(Math.hypot(x-a.x,z-a.z)/.24)
        for(let i=1;i<=n&&this.m?.id==='order-trail';i++)this.step(a.x+(x-a.x)*i/n,a.z+(z-a.z)*i/n)
      },
      patrolPhase(phase){
        const g=security.guards[2],time=trailGame.t
        g.root.visible=false;g.rejoining=false;g.last=time
        g.delay=time-(phase+2-2*.53)*g.len/1.21
        security.update(time,state)
        return g
      },
      clean(){return !scene.children.some(o=>o.name.startsWith('Trail')||o.name==='RaceGate'&&o.visible)},
      stop(){this.m?.cancel()}
    }
  })}
  await setup()
  const start=async(...args)=>{assert(await page.evaluate(a=>checks.start(...a),args));await tick()}
  const prompt=async(text,touch=true)=>{
    await page.waitForFunction(text=>trailGame.state.near?.label===text,text)
    if(touch)await page.tap('#interact');else await page.keyboard.press('e')
    await tick()
  }
  async function delivery(index){
    await page.waitForFunction(i=>checks.m?.id==='delivery'&&checks.m.order.index===i,index)
    const result=await page.evaluate(()=>{
      const {state}=trailGame
      return {done:checks.done.slice(),clean:checks.clean(),chapter:missionTools.delivery.job.data.chapter,
        original:state.memory.get('unsigned:photo'),goal:checks.m.goalLabel}
    })
    assert.equal(result.done.at(-1),index);assert.equal(result.chapter,index);assert(result.clean)
    assert.equal(result.original,undefined);assert.match(result.goal,/陶然轩/)
    await page.evaluate(()=>{checks.stop();trailGame.ui.clearNotice()});await tick()
    await page.waitForFunction(()=>!document.querySelector('#missionCall span').textContent)
  }
  await start(0,10,1.7,13.6);await delivery(0)
  await start(1,10,1.7,15.3);await shot('card');await prompt('查看失物卡',false)
  assert(await page.evaluate(()=>trailGame.scene.getObjectByName('TrailTapeCase')?.visible))
  await page.evaluate(()=>{checks.stop();if(!checks.clean())throw Error('stale recorder')})
  await page.reload();await ready();await setup();await tick()
  assert.equal(await page.evaluate(()=>orderProbe.info(1).step),1)
  await start(1,10,11.3,32);await prompt('拾起蓝色带盒');await delivery(1)
  console.log('Direct delivery and card-to-case resume passed')
  await start(2,17,27,-99);await prompt('开始计时')
  await page.waitForFunction(()=>!document.querySelector('#missionCall span').textContent);await shot('relay')
  await page.evaluate(()=>checks.m.update(trailGame.t,36))
  await page.waitForSelector('#trail-retry');await shot('retry');await page.tap('#trail-retry')
  await page.waitForFunction(()=>!trailGame.state.paused);await prompt('开始计时')
  await page.evaluate(()=>{checks.walk(27,-130);checks.walk(27,-165);checks.walk(26.5,-202)})
  await delivery(2);console.log('Real timed gates, timeout, retry and cleanup passed')
  await start(3,16,-24.9,-152,.22);await prompt('开始走位');await shot('rehearsal')
  await page.evaluate(()=>{
    const actor=trailGame.scene.getObjectByName('TrailRehearsal')
    if(!actor?.visible||!actor.getObjectByName('Skull'))throw Error('rehearsal actor not rendered')
    for(let i=0;i<180&&checks.m;i++)checks.m.update(trailGame.t+i*.05,.05)
  })
  await page.waitForSelector('#trail-retry');await page.tap('#trail-retry')
  await page.waitForFunction(()=>!trailGame.state.paused);await prompt('开始走位')
  await page.evaluate(()=>{
    const actor=trailGame.scene.getObjectByName('TrailRehearsal')
    for(let i=0;i<720&&checks.m?.id==='order-trail';i++){
      const at=actor.position;trailGame.state.pos.set(at.x,at.y,at.z+8)
      checks.m.update(trailGame.t+i*.05,.05)
    }
  })
  await delivery(3);console.log('Actual moving rig, lost contact and complete rehearsal passed')
  await page.setViewportSize({width:390,height:844})
  await start(4,15,238.6,-344.1,1.34);await prompt('拍下得月桥')
  await page.waitForSelector('#ph-shutter')
  const capture=async correct=>{
    await page.evaluate(correct=>{
      const c=trailGame.camera;c.position.set(236,2,-344)
      if(correct)c.lookAt(255.385,1.48,-347.98);else c.lookAt(210,1,-344)
    },correct)
    await tick();await page.tap('#ph-shutter');await page.waitForSelector('#ph-review:not([hidden]) img')
    await page.locator('#ph-review img').evaluate(img=>img.decode())
    assert.equal(await page.evaluate(()=>orderProbe.info(4).done),correct)
    assert.equal(await page.evaluate(()=>checks.m.id),'order-trail')
    await shot(correct?'photo':'wrong-direction');await page.tap('#ph-back')
  }
  await capture(false);await capture(true);await page.tap('#photography #close');await delivery(4)
  console.log('Two actual JPEG exposures, wrong and correct heading, review and delivery passed')
  await page.setViewportSize({width:844,height:390})
  await start(5,22,33.5,-413)
  await page.waitForFunction(()=>trailGame.security.guards[2].root.visible)
  await prompt('观察夜巡');await shot('night')
  await page.evaluate(()=>{
    const guard=checks.patrolPhase(1.98).root
    if(Math.abs(guard.position.z+420.74)>.02)throw Error('night patrol inbound phase not set')
    checks.m.update(trailGame.t,1)
  })
  await page.waitForSelector('#trail-retry');await page.tap('#trail-retry');await page.waitForFunction(()=>!trailGame.state.paused)
  await page.evaluate(()=>{checks.patrolPhase(.62)})
  await prompt('观察夜巡')
  const patrolTravel=await page.evaluate(()=>{
    const {security,state,ground}=trailGame,g=security.guards[2]
    // Start on the outbound leg of the existing route and then let the real
    // patrol system advance at its normal pace as the courier crosses.
    let time=trailGame.t
    checks.patrolPhase(.62)
    const z=g.root.position.z
    if(Math.abs(z+442.94)>.02)throw Error('night patrol outbound phase not set')
    for(const [x,end] of [[34,-428],[34,-439]]){
      const a=state.pos.clone(),n=Math.ceil(Math.hypot(x-a.x,end-a.z)/.24)
      for(let j=1;j<=n;j++){
        const px=a.x+(x-a.x)*j/n,pz=a.z+(end-a.z)*j/n
        state.pos.set(px,ground(px,pz),pz);security.update(time+=.05,state)
        if(!checks.m)throw Error(`Unexpected alert at ${px}, ${pz} with officer at ${g.root.position.z}`)
        checks.m.update(time,.05)
      }
    }
    g.delay-=time-trailGame.t;g.last=trailGame.t
    return z-g.root.position.z
  })
  assert(patrolTravel>5)
  await prompt('取回录音笔')
  assert.deepEqual(await page.evaluate(()=>checks.done),[0,1,2,3,4,5])
  assert(await page.evaluate(()=>!checks.m&&checks.clean()&&orderProbe.info(5).done))
  await shot('recording');await start(5,15,34,-439);await delivery(5)
  assert(await page.evaluate(()=>{
    const log=new Map(JSON.parse(localStorage.getItem('smu:encounters:v2')))
    return [1,2,3,4,5].every(i=>log.get(`trail:${i}:done`)===true)&&!log.has('unsigned:photo')
  }))
  console.log('Real night patrol rig, detection, retry, recording and next-day delivery passed')
  assert.deepEqual(errors,[])
}catch(e){
  if(page){console.error((await page.locator('body').innerText()).slice(-900));await page.screenshot({path:output+'/failure.png'})}
  throw e
}finally{await browser?.close();await server.close()}
