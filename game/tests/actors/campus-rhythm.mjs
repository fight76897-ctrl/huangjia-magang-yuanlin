import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {navigationPage} from '../world/navigation-page.mjs'
import {rhythmChecks} from './rhythm-rules.mjs'

// Observe the instance owned by boot(). Never construct a second crowd or add another offer.
const serve=await navigationPage({probe:{name:'campus-rhythm-check',enforce:'pre',transform(code,id){
  if(!id.endsWith('/src/core/main.js'))return
  const anchor='renderer.setAnimationLoop(frame)'
  assert.equal(code.split(anchor).length,2,'Missing frame hook')
  return `import {roads as auditRoads} from '../world/map/layout.js'\n`+code.replace(anchor,`{
    Object.assign(state,{hour:17.6,weather:0,syncClock:false,timeScale:0,autoQuality:false,quiet:false,crowdDensity:1})
    memory.set('phone:hello');load.hidden=true;prev=0
    window.g={state,world,scene,sites,garage,ground,roads:auditRoads,nearPath,Capsule,T,ui,quests,travel,rhythm,small,
      frame:()=>frame(prev+1000/30)}
  }`)
}}})
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
try{
  for(const touch of [false,true]){
    const page=await browser.newPage({offline:true,serviceWorkers:'block',isMobile:touch,hasTouch:touch,deviceScaleFactor:1,
      viewport:touch?{width:390,height:844}:{width:960,height:540}})
    const errors=[],hit=selector=>touch?page.tap(selector):page.click(selector)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))})
    page.setDefaultTimeout(12000)
    await page.addInitScript(touch=>{
      if(!touch)Object.defineProperty(navigator,'maxTouchPoints',{get:()=>0})
      localStorage.setItem('smu:sound-enabled:1','off')
      let seed=76543;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
    },touch)
    const url=await serve(page)
    await page.goto(url+'#room303',{timeout:120000,waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>window.g||document.querySelector('#load.failed'),null,{timeout:120000})
    assert.deepEqual(errors,[])
    assert.equal(await page.evaluate(()=>g.small),touch)
    assert.equal(await page.evaluate(()=>g.scene.children.filter(o=>o.name==='CampusRhythm').length),1)
    const frames=()=>page.evaluate(async()=>{for(let i=0;i<6;i++){await new Promise(requestAnimationFrame);g.frame()}})
    const go=async(x,z,yaw,hour)=>{
      await page.evaluate(v=>{g.travel(v);g.state.hour=v.hour},{x,z,yaw,hour});await frames()
    }
    const interact=async()=>{if(touch)await hit('#interact');else await page.keyboard.press('e');await page.waitForSelector('#overlay[open]')}
    const close=async(id='#close')=>{await hit(id);await page.waitForFunction(()=>!g.state.paused);await frames()}
    const balances=()=>page.evaluate(()=>{const a=g.ui.commerce.account;return {total:a.total(),rows:a.data.history.length,
      carts:a.data.carts,mission:g.quests.current?.id??null,meal:g.state.meal??null,orders:g.quests.delivery.job.data}})
    try{
      await go(449.5,-425.44,Math.PI,18.4)
      assert.match(await page.innerText('#interact'),/糖水夜档/)
      await page.evaluate(()=>g.quests.delivery.gift());await frames()
      const before=await balances();assert.equal(before.mission,'gift')
      await interact();await hit('#rhythm-treat-0');await hit('#back');await close()
      assert.deepEqual(await balances(),before)
      for(const [index,price] of [[0,6],[1,4]]){
        const b=await balances()
        await interact();await hit('#rhythm-treat-'+index);await hit('#rhythm-pay');await close('#rhythm-done')
        assert.deepEqual(await balances(),{...b,total:b.total-price,rows:b.rows+1})
      }
      await page.evaluate(()=>{const a=g.ui.commerce.account.data;a.bank=a.card=a.cash=0})
      const poor=await balances();await interact();await hit('#rhythm-treat-1');await hit('#rhythm-pay')
      assert.match(await page.innerText('#rhythm-receipt'),/余额不足/);await close();assert.deepEqual(await balances(),poor)
      await page.evaluate(()=>g.quests.current.cancel())
      for(const [x,z,hour,label] of [[52.5,-265.36,16.6,/光影社/],[13,-490.36,14.6,/交换书架/]]){
        await go(x,z,0,hour);assert.match(await page.innerText('#interact'),label)
        const saved=await balances();await interact();await hit('#rhythm-story-0')
        assert((await page.innerText('#modal .speech')).length>10)
        await hit('#back');await hit('#rhythm-story-1');await close();assert.deepEqual(await balances(),saved)
      }
      const checks=await page.evaluate(rhythmChecks)
      assert.deepEqual(checks.failures,[]);assert.deepEqual(errors,[])
      console.log(touch?'touch':'desktop','campus rhythm: three spots, payment, two school exits, weather, crowd limits and traffic passed')
    }finally{await page.close()}
  }
}finally{await browser.close()}
