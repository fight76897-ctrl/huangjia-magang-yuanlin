import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {createServer} from 'vite'

const out='local/test-output/phase3-clock'
mkdirSync(out,{recursive:true})
// Keep the frame clock still between actual room packets so even a transient local jump fails.
const probe={name:'guest-clock',enforce:'pre',transform(code,id){
  if(id.endsWith('/src/gameplay/multiplayer/webrtc-room.js')){
    const anchor='iceServers=DEFAULT_ICE,signalFactory=openMqttSignal'
    assert(code.includes(anchor))
    return code.replace(anchor,'iceServers=[],signalFactory=null')+'\nwindow.clockHost=createRoomManager()'
  }
  if(!id.endsWith('/src/core/main.js'))return
  const anchor='renderer.setAnimationLoop(frame)'
  assert.equal(code.split(anchor).length,2)
  return code.replace(anchor,`{load.hidden=true;state.timeScale=0;state.hour=12
    window.g={state,mp,ui,quests,aerial,openStop,getUp,advanceTime}}`)
}}
const server=await createServer({configFile:false,logLevel:'error',cacheDir:out+'/vite',plugins:[probe],
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false,forwardConsole:false},optimizeDeps:{entries:['src/core/main.js']}})
let browser,page
try{
  await server.listen()
  browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
  page=await browser.newPage({viewport:{width:1180,height:760},hasTouch:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>localStorage.setItem('smu:delivery:1',JSON.stringify({chapter:0,done:1})))
  await page.goto(server.resolvedUrls.local[0]+'#room303',{timeout:120000})
  await page.waitForFunction(()=>!!window.g,null,{timeout:120000})
  page.setDefaultTimeout(10000)
  const clock=()=>page.evaluate(()=>[g.state.hour,g.state.syncClock,g.state.timeScale])
  const tick=()=>page.evaluate(()=>g.advanceTime(g.state,1/60))
  const close=async()=>{
    await page.evaluate(()=>{g.quests.phone.close();g.ui.close();g.ui.clearNotice()})
    await page.waitForFunction(()=>!g.state.paused)
  }
  const waitButton=async()=>{
    await page.evaluate(()=>g.quests.story.journal())
    assert.equal((await page.innerText('#storyNext')).trim(),'等到 16:00')
  }
  const blocked=async(selector,action=()=>page.tap(selector))=>{
    const before=await clock()
    const panel=()=>page.evaluate(()=>[document.querySelector('dialog[open]')?.id,g.state.paused])
    const previous=await panel()
    await page.evaluate(()=>g.ui.clearNotice())
    await action()
    assert.deepEqual(await clock(),before,selector)
    assert.deepEqual(await panel(),previous,selector)
    const notice=page.locator('#campusNotice')
    assert.equal(await notice.textContent(),'联机时时间由房主控制',selector)
    assert(await notice.isVisible(),selector)
    assert(await notice.evaluate(el=>el.closest('dialog')===document.querySelector('dialog[open]')),selector)
  }
  const packet=async(h,sc=false)=>{
    await page.evaluate(({h,sc})=>clockHost.sendWorld({h,sc,w:0}),{h,sc})
    await page.waitForFunction(({h,sc})=>g.state.hour===h&&g.state.syncClock===sc,{h,sc})
  }
  await page.evaluate(()=>g.ui.roomTools())
  await page.click('#life-rest');await close()
  assert.deepEqual(await clock(),[13,false,0])
  assert.equal(await page.evaluate(()=>g.state.memory.get('base:hour')),13)
  await page.evaluate(async()=>{
    g.getUp();await g.mp.room.joinRoom(await clockHost.createRoom('房主'),'访客')
  })
  await page.waitForFunction(()=>g.mp.room.peers.length===2&&clockHost.peers.length===2)
  await packet(12,true)
  await waitButton();await blocked('#storyNext')
  await page.screenshot({path:out+'/journal.png'})
  await packet(12.25,true);await blocked('#storyNext');await close()
  assert.equal(await tick(),12.25,'local device time must not replace the host clock')
  await page.setViewportSize({width:390,height:844})
  await page.evaluate(()=>{g.state.first=true;g.quests.phone.open('orders')})
  await blocked('#handset .ph-letter button');await page.screenshot({path:out+'/phone.png'});await close()
  await page.setViewportSize({width:1180,height:760})
  await page.evaluate(()=>{g.state.first=false;g.ui.roomTools()})
  await blocked('#life-rest');await close()
  assert.deepEqual(await page.evaluate(()=>[!!g.state.rest,g.state.memory.get('base:hour')]),[false,13])
  await page.evaluate(()=>{g.openStop('guard');g.ui.journal()})
  await blocked('#resumeDorm');assert(!await page.evaluate(()=>!!g.state.inside));await close()
  await page.evaluate(()=>g.ui.shortcut('weather'))
  for(const button of ['#envMoment4','#envRate0','#envRate3','#env-syncClock'])await blocked(button)
  await blocked('#env-hour',()=>page.locator('#env-hour').press('ArrowRight'))
  assert.equal(await page.inputValue('#env-hour'),'735');assert(await page.isChecked('#env-syncClock'))
  await close()
  await page.evaluate(()=>g.aerial.open());await page.click('#ov-light')
  await blocked('#ov-hour',()=>page.locator('#ov-hour').press('Home'))
  assert.equal(await page.inputValue('#ov-hour'),'735')
  await packet(12.5);await page.click('#ov-close');assert.deepEqual(await clock(),[12.5,false,0])
  await page.evaluate(()=>{g.state.timeScale=5})
  assert.equal(await tick(),12.5,'guest speed must not advance a paused host clock')
  await blocked('#time',()=>page.evaluate(()=>document.getElementById('time').click()))
  await blocked('KeyT',()=>page.keyboard.press('t'))
  await page.evaluate(()=>{clockHost.setSyncWorld(false);clockHost.sendWorld({h:23,w:0});g.ui.shortcut('weather')})
  await blocked('#env-syncClock');assert(!await page.isChecked('#env-syncClock'))
  assert.deepEqual(await clock(),[12.5,false,5]);await close()
  await page.evaluate(()=>clockHost.setSyncWorld(true));await packet(12.75)
  await page.evaluate(()=>g.quests.delivery.accept(g.quests.delivery.story()))
  assert.equal(await page.evaluate(()=>g.quests.current?.id),'delivery')
  await waitButton();await blocked('#storyNext')
  assert.equal(await page.evaluate(()=>g.state.memory.get('order:phase')),1)
  await page.evaluate(()=>{g.mp.session.leave();clockHost.leave()})
  await page.click('#storyNext');assert.deepEqual(await clock(),[16,false,5]);await close()
  await page.keyboard.press('t');assert.deepEqual(await clock(),[17.75,false,5])
  assert(await tick()>17.75)
  await page.evaluate(async()=>{
    g.quests.current.cancel();await g.mp.room.createRoom('房主');g.ui.shortcut('weather')
  })
  await page.click('#env-syncClock');assert(await page.isChecked('#env-syncClock'))
  await page.click('#envRate0');assert(!await page.isChecked('#env-syncClock'))
  await page.click('#envRate2');await page.click('#envMoment1');await close()
  assert.deepEqual(await clock(),[12,false,5])
  await waitButton();await page.click('#storyNext');assert.deepEqual(await clock(),[16,false,5])
  await page.evaluate(()=>g.mp.session.leave())
  assert.deepEqual(errors,[])
  console.log('Guest wait, phone, active order, dorm, settings, overview, HUD/T, sync, pause, leave and host controls passed')
}catch(error){
  await page?.screenshot({path:out+'/failure.png',timeout:5000}).catch(()=>{})
  throw error
}finally{await browser?.close();await server.close()}
