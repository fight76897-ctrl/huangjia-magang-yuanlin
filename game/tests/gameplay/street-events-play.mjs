import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {PNG} from 'pngjs'

const out='local/test-output/street-events'
mkdirSync(out,{recursive:true})
const probe={name:'street-events-probe',enforce:'pre',
  transform(source,id){
    if(!id.endsWith('/src/core/main.js'))return
    assert(source.includes('openStop(firstStop)'))
    return source.replace('openStop(firstStop)',`openStop(firstStop)
      window.invites=quests.street
      window.streetGame={state,scene,ui,mp,hero,garage,quests,renderer,camera,world,ground,changeMode,
        get m(){return quests.current},get t(){return t},
        go(x,z,yaw=0){clear();pos.set(x,ground(x,z),z);state.yaw=heading=yaw;pitch=.19;hero.root.rotation.y=-yaw;lastHud=-1;state.near=null},
        travelTo(target,speed=2){
          const a=pos.clone(),n=Math.max(1,Math.ceil(a.distanceTo(target)/(speed*.05)))
          for(let i=1;i<=n&&quests.current;i++){
            pos.lerpVectors(a,target,i/n);pos.y=ground(pos.x,pos.z)
            quests.current.update(t+.05*i,.05,speed)
          }
          lastHud=-1
        },
        clean(){return !invites.active&&!quests.current&&!scene.getObjectByName('StreetEncounter')&&!state.ride},
        object(name){return scene.getObjectByName(name)}
      }
      Object.assign(state,{hour:10,timeScale:0,syncClock:false,quality:2,chosenQuality:2,autoQuality:false,crowdDensity:.15,trafficDensity:.15,weather:0,rain:0})`)
  }}
const server=await createServer({configFile:false,logLevel:'error',plugins:[probe],cacheDir:out+'/vite-events',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false,forwardConsole:false},optimizeDeps:{entries:['src/core/main.js']}})
let browser,page
const errors=[],report=[]
try{
  await server.listen()
  browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
  page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});page.setDefaultTimeout(18000)
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text())}})
  await page.goto(server.resolvedUrls.local[0]+'#guard')
  await page.waitForFunction(()=>window.streetGame&&document.querySelector('#load[hidden]'),null,{timeout:120000})
  const tick=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
  const shot=async name=>{
    await tick()
    const image=PNG.sync.read(await page.screenshot({path:`${out}/${name}.png`}))
    const colors=new Set();for(let i=0;i<image.data.length-4;i+=288)colors.add(image.data.readUInt32BE(i))
    assert(colors.size>120,name+' blank')
    const info=await page.evaluate(()=>{
      const el=document.querySelector('#interact'),card=document.querySelector('#mission')
      return {label:el.hidden?'':el.textContent,mission:streetGame.m?.id,calls:streetGame.renderer.info.render.calls,
        overflow:[card,el].some(n=>!n.hidden&&n.scrollWidth>n.clientWidth+2),modal:!!document.querySelector('dialog[open]')}
    })
    assert(!info.overflow&&!info.modal&&info.calls>0,JSON.stringify(info));report.push({name,colors:colors.size,...info})
  }
  const prepare=async(id,z=-120)=>{
    await page.evaluate(({id,z})=>{
      const {state,go,ui}=streetGame
      if(!streetGame.clean())throw Error('not idle before offer')
      ui.clearNotice();Object.assign(state,{weather:id==='umbrella'?4:0,rain:id==='umbrella'?.8:0,raining:id==='umbrella'})
      go(27,z);if(!invites.offer(id)||invites.offer('bike'))throw Error('offer rejected or multiple events: '+id)
    },{id,z})
    await page.waitForFunction(()=>streetGame.state.near&&streetGame.state.near===invites.prompt())
    assert(await page.evaluate(()=>!streetGame.m&&!streetGame.state.paused&&document.querySelector('#mission').hidden))
  }
  const accept=async(id,key=false)=>{
    if(key)await page.keyboard.press('e');else await page.tap('#interact')
    await page.waitForFunction(id=>streetGame.m?.streetId===id,id)
    assert(await page.evaluate(()=>!invites.offer('bike')&&!document.querySelector('dialog[open]')))
  }
  const tap=async label=>{
    await page.waitForFunction(s=>streetGame.state.near?.label===s,label)
    await page.tap('#interact');await tick()
  }
  const clean=async text=>{
    await page.waitForFunction(()=>streetGame.clean()&&document.querySelector('#mission').hidden)
    if(text)assert((await page.innerText('#campusNotice')).includes(text))
  }
  const save=()=>page.evaluate(()=>[localStorage.getItem('smu:delivery:1'),localStorage.getItem('smu:commerce:v1'),localStorage.getItem('smu:parking:2'),
    [...new Map(JSON.parse(localStorage.getItem('smu:encounters:v2')||'[]'))].filter(([k])=>/^(unsigned:|dinner:|care|trust|named:|met:)/.test(k))])
  await page.evaluate(()=>streetGame.state.memory.set('phone:hello',true))
  const before=await save()
  await page.evaluate(()=>{
    const {state,go,ui,quests}=streetGame;go(27,-120)
    quests.delivery.gift();invites.update(1,200)
    if(invites.offer('exam')||quests.current?.id!=='gift')throw Error('existing task interrupted')
    quests.current.cancel();state.near={label:'交谈'};if(invites.offer('cat'))throw Error('overrode prompt')
    state.near=null
    const random=Math.random
    try{Math.random=()=>.62;invites.update(2,200)}finally{Math.random=random}
    const stale=invites.prompt()
    if(stale?.label!=='帮忙追回单车')throw Error('no scheduled invitation')
    ui.dinner.overview();stale.act();invites.update(3,.05)
    if(!streetGame.clean()||!document.querySelector('#banquet')||invites.offer('exam'))throw Error('dinner interrupted')
    ui.close();window.oldOffer=stale
  })
  await page.waitForFunction(()=>!streetGame.state.paused)
  await page.evaluate(()=>{oldOffer.act();if(!streetGame.clean())throw Error('stale event accepted')})
  await prepare('cat');await shot('cat-offer');await accept('cat')
  await page.evaluate(()=>streetGame.travelTo(streetGame.m.goal));await tap('放下落叶')
  assert(await page.evaluate(()=>!!streetGame.object('StreetLeaf')&&!!streetGame.object('StreetCat').getObjectByName('Mantle')))
  await page.evaluate(()=>{const q=streetGame.state.pos.clone();q.set(27,0,-120);streetGame.travelTo(q)})
  await shot('cat-steps-aside');await clean('路让出来了');console.log('Blocked and stale offers; touch cat invitation, leaf, withdrawal and actual rig passed')
  assert.match(await page.innerText('#campusNotice'),/路让出来了.*\n达成成就 · 搭把手/)
  assert.equal(await page.evaluate(()=>streetGame.state.progress.xp),15)
  await page.screenshot({path:out+'/street-reward.jpg',quality:78})
  await prepare('umbrella');await accept('umbrella')
  await page.waitForFunction(()=>streetGame.object('StreetHost_umbrella').position.distanceTo(streetGame.state.pos)<1)
  assert(await page.evaluate(()=>streetGame.hero.root.getObjectByName('Umbrella')?.visible&&!streetGame.object('StreetHost_umbrella').getObjectByName('Umbrella')?.visible))
  await page.waitForFunction(()=>!document.querySelector('.ph-banner:not([hidden])'))
  await shot('umbrella');await page.evaluate(()=>streetGame.travelTo(streetGame.m.goal));await clean('一页也没湿')
  await page.setViewportSize({width:844,height:390})
  await prepare('bike');await accept('bike');await shot('bike-moving')
  await page.evaluate(()=>{
    const {state,m}=streetGame
    for(let i=0;i<120&&!m.prompt();i++){
      const target=m.goal.clone(),length=target.distanceTo(state.pos)
      state.pos.lerp(target,Math.min(1,.32/length));m.update(streetGame.t+i*.05,.05,6.4)
    }
    if(!m.prompt())throw Error('no catch prompt after closing the gap')
  })
  await tap('喊住骑车的同学');await page.evaluate(()=>{streetGame.travelTo(streetGame.m.goal,2.5)})
  await tap('确认单车归还');await clean('原来的单车');console.log('Shared umbrella, moving cycle, turn and owner confirmation passed')
  await prepare('misdelivery');await accept('misdelivery')
  for(const [name,label] of [['StreetRedBag','核对橙扣餐袋'],['StreetBlueBag','核对蓝扣餐袋']]){
    await page.evaluate(name=>{
      const at=streetGame.object(name).position,spot=at.clone()
      spot.x-=1.45;spot.z+=1.9;streetGame.travelTo(spot,7)
    },name)
    await page.waitForFunction(label=>streetGame.state.near?.label===label,label)
    await shot(name==='StreetRedBag'?'other-order':'matching-order')
    await tap(label)
    if(name==='StreetRedBag')assert(await page.evaluate(()=>!!streetGame.object('StreetRedBag')&&!!streetGame.object('StreetBlueBag')))
  }
  await page.evaluate(()=>streetGame.travelTo(streetGame.m.goal,7));await tap('交还 26 号外卖');await clean('小禾')
  await prepare('misdelivery');await accept('misdelivery');await page.tap('#mission button');await page.tap('#mission button');await clean('这次先到这里')
  assert.deepEqual(await save(),before);console.log('Wrong bag, correct receipt, cancellation, no commerce/parking/cat changes passed')
  await page.setViewportSize({width:1280,height:800})
  await prepare('exam');await accept('exam',true);await shot('exam-wait')
  assert(await page.evaluate(()=>streetGame.changeMode('scooter')))
  await page.waitForFunction(()=>streetGame.m?.bar.label.includes('已上车')&&!streetGame.garage.busy(streetGame.t))
  const mounted=await page.evaluate(()=>{
    const p=streetGame.object('StreetExamGuest')
    return {id:streetGame.garage.active.id,helmet:p.userData.helmet,gap:p.position.distanceTo(streetGame.state.pos),net:streetGame.mp.carpool.passengers.length}
  })
  assert(mounted.helmet&&Math.abs(mounted.gap-.47)<.01&&mounted.net===0,JSON.stringify(mounted))
  await page.evaluate(()=>{streetGame.state.yaw=1.17})
  await shot('exam-seat');await page.evaluate(()=>streetGame.travelTo(streetGame.m.goal,7));await clean('赶上了')
  assert.deepEqual(await page.evaluate(()=>[streetGame.state.mode,streetGame.garage.active.id,streetGame.mp.carpool.passengers.length]),['scooter',mounted.id,0])
  console.log('E acceptance, actual garage scooter, pillion seat, destination stop and unchanged driver passed')
  assert.deepEqual(errors,[]);writeFileSync(`${out}/touch.json`,JSON.stringify({report,mounted,errors},null,2)+'\n')
}catch(e){
  if(page){console.error((await page.locator('body').innerText()).slice(-800));await page.screenshot({path:out+'/failure.png'})}
  throw e
}finally{await browser?.close();await server.close()}
