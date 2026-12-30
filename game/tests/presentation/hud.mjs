import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {revealHud} from './hud-helper.mjs'

mkdirSync('local/renders/deep',{recursive:true})
const server=await createServer({configFile:false,logLevel:'silent',cacheDir:'node_modules/.vite-hud',server:{port:0,host:'127.0.0.1',hmr:false}})
let browser
try{
  await server.listen()
  browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
  for(const [width,height] of [[1280,800],[390,844]]){
    const mobile=width<500,page=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile})
    // Chrome can still expose the host touchscreen with hasTouch:false on Windows.
    if(!mobile)await page.addInitScript(()=>Object.defineProperty(navigator,'maxTouchPoints',{get:()=>0}))
    const errors=[],click=s=>mobile?page.tap(s):page.click(s),device=mobile?'mobile':'desktop'
    const shot=async label=>{
      await page.waitForTimeout(260)
      await page.screenshot({path:`local/renders/deep/hud-${device}-${label}.jpg`,quality:89})
    }
    const mode=id=>page.waitForFunction(id=>document.querySelector('#transport').dataset.mode===id,id)
    const center=async selector=>{
      const {x,y,width:w,height:h}=await page.locator(selector).boundingBox()
      return {x:x+w/2,y:y+h/2}
    }
    page.on('pageerror',e=>{if(!errors.length){console.error(e.message);errors.push(e.message)}})
    page.on('console',m=>{if(m.type()==='error')console.error(m.text())})
    await page.goto(server.resolvedUrls.local[0])
    await page.waitForSelector('#load[hidden]',{state:'attached',timeout:60000})
    await page.waitForSelector('.hud-ready',{state:'attached'})
    page.setDefaultTimeout(8000)
    await mode('walk');await shot('explore')
    assert.equal(await page.isVisible('#stick'),mobile)
    assert(!await page.isVisible('#college'));assert(!await page.isVisible('#speed'))
    await click('#miniMap');await page.waitForSelector('#bigmap canvas')
    await click('.guideRow[data-key="13"] .guideRoute');await page.waitForSelector('#miniDistance')
    assert.match(await page.textContent('#miniDistance'),/^\d+ 米$/)
    assert(await page.isVisible('.miniPin.destination.edge'))
    await click('#miniMap');await click('#clearDestination');await click('#close')
    await page.waitForSelector('#miniDistance',{state:'hidden'})
    await click('#hudMenu');await shot('menu')
    await click('#hudSettings');await shot('settings')
    assert(!await page.isChecked('#showSpeed'));assert(await page.isChecked('#cameraMotion'))
    for(const key of ['#showClock','#shoulder','#cameraMotion','#autoQuality','#showSpeed']){
      const before=await page.isChecked(key);await click(key);assert.notEqual(await page.isChecked(key),before);await click(key)
    }
    await click('#hudBack');await click('#hudHide');assert(!await page.isVisible('#hudBar'))
    assert(!await page.isVisible('#miniMap'))
    if(mobile)await page.touchscreen.tap(150,240)
    else await page.keyboard.press('F2')
    await page.waitForSelector('#hudBar');assert(await page.isVisible('#mapDisc'))
    await revealHud(page,'#directory');await click('#directory')
    await page.waitForSelector('#findSite');await click('#close');await page.waitForSelector('#overlay',{state:'hidden'})
    await click('#transport');await click('#ride-bike');await mode('bike')
    await page.waitForSelector('#rideWheel',{state:'hidden'})
    await page.keyboard.press('b');await mode('walk')
    if(mobile){
      const session=await page.context().newCDPSession(page)
      const touch=(type,point)=>session.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:point?[point]:[]})
      for(const cancel of [false,true]){
        const start=await center('#transport');await touch('Start',start)
        await page.waitForSelector('.ride-fan #ride-scooter');await page.waitForTimeout(230)
        await touch('Move',await center('#ride-scooter'));await page.waitForSelector('#ride-scooter[aria-pressed=true]')
        if(cancel)await touch('Move',start)
        else await shot('fan')
        await touch('End');await mode('scooter');await page.waitForSelector('#rideWheel',{state:'hidden'})
      }
    }else{
      await page.keyboard.down('b');await page.waitForSelector('.ride-circle #ride-board');await page.waitForTimeout(200)
      const p=await center('#ride-board');await page.mouse.move(p.x,p.y);await shot('wheel')
      await page.keyboard.up('b');await mode('board')
      await page.keyboard.down('b');await page.waitForSelector('.choosing-ride',{state:'attached'});await page.keyboard.press('Escape');await page.keyboard.up('b')
      await page.waitForSelector('#rideWheel',{state:'hidden'});await mode('board');assert(!await page.isVisible('#overlay'))
    }
    await page.goto(server.resolvedUrls.local[0]+'#lecture');await page.locator('#place').filter({hasText:'4102'}).waitFor()
    assert.equal(await page.innerText('#miniRoom'),'春华堂四栋・1楼・4102 教室')
    assert(!await page.isVisible('#mapDisc'))
    await page.keyboard.down('b');await page.waitForTimeout(240);await page.keyboard.up('b');assert(!await page.isVisible('#rideWheel'))
    await shot('inside');assert.deepEqual(errors,[]);console.log(device,'HUD passed');await page.close()
  }
}finally{await browser?.close();await server.close()}
