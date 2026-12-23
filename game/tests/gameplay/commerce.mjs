import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'
import {bank,market,seven} from '../../src/gameplay/shopping/commerce-catalog.js'
import {saveKey} from '../../src/gameplay/economy/commerce-wallet.js'
import {revealHud} from '../presentation/hud-helper.mjs'

// Expose only positioning and inspection helpers in the development server.
// Door entry, interactions, payments and item use go through the game's own UI.
const probe={name:'commerce-test',enforce:'pre',transform(code,id){
  if(id.endsWith('/src/core/main.js'))return code.replace('openStop(firstStop)',`window.cmTest={
    state,hero,ui,sites,travel,commerceDoors,shopDoor,proximity,renderer,camera,scene,
    orbit(yaw,distance){state.yaw=yaw;camDist=distance},
    go(x,z,yaw=0){pos.set(x,0,z);heading=state.yaw=yaw;hero.root.rotation.y=-yaw;proximity()},
    blocked(x,z){const cap=new Capsule(new T.Vector3(x,.35,z),new T.Vector3(x,1.42,z),.335)
      return !!(state.inside?.world||world).capsuleIntersect(cap)}
  };openStop(firstStop)`)
}}
const server=await createServer({configFile:false,plugins:[probe],logLevel:'error',cacheDir:join(tmpdir(),'smu-commerce-vite'),
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null},optimizeDeps:{entries:['src/core/main.js']}})
let browser
try{
  await server.listen()
  mkdirSync('local/renders/deep',{recursive:true})
  browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
  const page=await browser.newPage({viewport:{width:1280,height:800},hasTouch:true}),errors=[]
  page.setDefaultTimeout(30000)
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  page.on('console',m=>{if(m.type()==='error'){console.error(m.text());errors.push(m.text())}})
  await page.goto(server.resolvedUrls.local[0])
  const loaded=()=>page.waitForSelector('#load[hidden]',{state:'attached',timeout:90000})
  const tick=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
  const save=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),saveKey)
  const click=id=>page.locator('#'+id).click()
  const closed=()=>page.waitForFunction(()=>!cmTest.state.paused)
  async function shot(name){
    await tick()
    const image=PNG.sync.read(await page.screenshot({path:`local/renders/deep/commerce-${name}.png`}))
    const colors=new Set()
    for(let i=0;i<image.data.length;i+=388)colors.add(image.data.readUInt32BE(i))
    assert(colors.size>150,`${name} blank`)
    assert(await page.evaluate(()=>{const d=document.querySelector('dialog[open]');return !d||d.scrollWidth<=d.clientWidth+1}),name+' overflow')
    console.log(name,colors.size)
  }
  async function visit(room){
    await closed()
    const label=await page.evaluate(room=>{
      const g=cmTest,door=g.commerceDoors.find(p=>p.room===room)||g.shopDoor
      g.travel({...door,yaw:Math.PI});g.proximity();return g.state.near?.label
    },room)
    assert(label?.includes(room.replace(/^一楼\s*/,'')),`${room} / ${label}`)
    await page.keyboard.press('e');await tick()
    const info=await page.evaluate(()=>{
      const g=cmTest,h=g.state.inside
      if(!h)return {near:g.state.near?.label}
      const points=h.locations.filter(p=>p.kind==='commerce')
      return {name:h.room,blocked:points.filter(p=>g.blocked(p.x,p.z)).map(p=>[p.label,p.x,p.z]),
        spawn:g.blocked(0,h.spawnZ),guide:g.blocked(...h.guidePos),points:points.length}
    })
    console.log(info);assert.equal(info.name,room);assert.deepEqual(info.blocked,[]);assert(!info.spawn&&!info.guide)
  }
  async function interact(key){
    await closed()
    const result=await page.evaluate(key=>{
      const g=cmTest,p=g.state.inside.locations.find(p=>p.kind==='commerce'&&(p.section===key||p.action===key))
      if(!p)throw Error('Missing '+key)
      g.go(p.x,p.z,p.yaw);return [p.label,g.state.near?.label]
    },key)
    assert.equal(...result);await page.keyboard.press('e');await page.waitForSelector('.cm')
  }
  await loaded()
  await visit(bank);await shot('bank')
  await interact('withdraw');await page.fill('#cm-amount','-5');await click('cm-submit')
  assert.match(await page.textContent('#cm-status'),/正整数/)
  await page.click('[data-amount="500"]');await shot('atm')
  await page.evaluate(()=>cmTest.orbit(-.98,2.55));await click('cm-submit');await closed()
  assert.equal((await save()).cash,700)
  await page.waitForFunction(()=>cmTest.state.handsBusy&&cmTest.hero.root.getObjectByName('Commerce cash')?.scale.x>.93)
  await shot('cash')
  await page.waitForFunction(()=>!cmTest.state.handsBusy)
  await interact('deposit');await page.fill('#cm-amount','37');await click('cm-submit')
  assert.equal((await save()).cash,663)
  await interact('history');assert.match(await page.textContent('#cm-log'),/存款/)
  await page.click('[data-tab="card"]');await page.click('[data-amount="100"]');await click('cm-submit');await click('close')
  await visit(market);await shot('komart');await interact('basket');await click('cm-take')
  assert(await page.evaluate(()=>cmTest.state.handsBusy))
  await interact('basket');await click('cm-cancel');await closed()
  assert.equal(await page.evaluate(()=>cmTest.state.handsBusy),false)
  await interact('basket');await click('cm-take')
  await interact('drinks');await page.click('[data-more="water"]');await click('add-water');await click('add-cola');await click('cm-cart');await click('del-cola');await click('cm-next')
  await interact('sport');await click('add-ball');await click('cm-go')
  await interact('study');await click('add-phones');await click('cm-go')
  await interact('checkout');await shot('cart');await click('cm-next');await click('pay-card')
  assert.match(await page.textContent('#cm-status'),/不足/)
  await click('pay-cash');assert.equal((await save()).cash,450)
  assert.equal(await page.evaluate(()=>cmTest.state.handsBusy),false)
  await click('cm-bag');await click('use-ball');await closed();await tick()
  assert(await page.evaluate(()=>cmTest.hero.root.getObjectByName('Commerce ball')?.visible))
  await (await revealHud(page,'#bag')).click();await click('use-phones');await closed();await tick()
  assert(await page.evaluate(()=>cmTest.state.handsBusy&&cmTest.hero.root.getObjectByName('Commerce phones')?.visible))
  for(const item of ['ball','phones']){
    await page.keyboard.press('i');await click('use-'+item);await closed();await tick()
    assert.equal(await page.evaluate(()=>cmTest.state.handsBusy),item==='ball')
  }
  await page.keyboard.press('i');await click('use-water');await closed();assert.equal((await save()).bag.water,1)
  assert.equal(await page.evaluate(()=>cmTest.state.handsBusy),true)
  await page.waitForFunction(()=>!cmTest.state.handsBusy)
  await visit(seven);await shot('seven');await interact('quick');await click('cm-take');await click('add-fish');await click('cm-go')
  await interact('checkout');await click('cm-next');await click('pay-card');assert.equal((await save()).card,92)
  await click('cm-bag');await click('use-fish');await closed();assert(await page.evaluate(()=>cmTest.state.eating))
  await page.setViewportSize({width:390,height:844})
  await visit(market);await interact('fresh');await page.tap('#cm-take');await page.tap('#add-bread');await shot('mobile-shelf');await click('cm-go')
  await interact('checkout');await click('cm-next');await shot('mobile-payment');await page.tap('#pay-bank')
  const before=await save();assert.equal(before.bank,1431);assert.equal(before.bag.bread,1)
  await page.reload();await loaded();await page.keyboard.press('i');await page.waitForSelector('#use-bread')
  assert.deepEqual(await save(),before);await shot('mobile-bag');assert.deepEqual(errors,[])
  console.log('Commerce browser flow passed')
}finally{await browser?.close();await server.close()}
