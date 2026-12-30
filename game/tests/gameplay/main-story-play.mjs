import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {navigationPage} from '../world/navigation-page.mjs'
import {pressHud} from '../presentation/hud-helper.mjs'

const dir='local/test-output/main-story'
mkdirSync(dir,{recursive:true})
const serve=await navigationPage({probe:{name:'order-diary',enforce:'pre',transform(code,id){
  if(!id.endsWith('/src/core/main.js'))return
  return code.replace('openStop(firstStop)',`window.storyGame={state,quests,place,named,openStop}
    memory.set('phone:hello');state.timeScale=0;state.hour=10;state.syncClock=false;openStop(firstStop)`)
}}})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
const page=await browser.newPage({viewport:{width:1280,height:800},hasTouch:true}),errors=[]
page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
page.setDefaultTimeout(15000)
try{
  await page.addInitScript(()=>{
    if(!localStorage.getItem('smu:delivery:1'))localStorage.setItem('smu:delivery:1',JSON.stringify({chapter:0,done:1}))
  })
  const url=await serve(page),ready=()=>page.waitForSelector('#load[hidden]',{state:'attached',timeout:75000})
  await page.goto(url+'#guard');await ready()
  const phase=n=>page.waitForFunction(n=>storyGame.state.memory.get('order:phase')===n,n)
  const idle=()=>page.waitForFunction(()=>!storyGame.state.paused&&!storyGame.quests.story.film.playing)
  const journal=async touch=>{
    await idle()
    if(touch)await pressHud(page,true)('#journal');else await page.keyboard.press('j')
    await pressHud(page,touch)('#journal-main')
    await page.waitForSelector('#storyNext')
    assert(await page.locator('#orderJournal').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  }
  const shot=name=>page.screenshot({path:`${dir}/${name}.jpg`,type:'jpeg',quality:84})
  await journal(false);assert.match(await page.innerText('#storyHint'),/陶然轩.*林知夏/)
  await page.click('#storyNext');await page.waitForSelector('#orderShot button');await shot('opening')
  await page.keyboard.press('Escape');await phase(1);await idle()
  await page.waitForFunction(()=>storyGame.state.goalMark&&storyGame.state.goalPath?.length>1)
  await page.click('#mission button');await page.click('#mission button');await phase(0)
  await page.setViewportSize({width:390,height:844})
  await journal(true);await page.tap('#storyNext');await phase(1)
  await page.evaluate(()=>{const {quests,place}=storyGame,{x,z}=quests.current.goal;place(x,z,0)})
  await phase(2)
  const read=()=>page.evaluate(()=>{
    const {state,quests}=storyGame
    return [quests.account.total(),quests.delivery.job.data.done,state.memory.get('order:pay'),state.memory.get('order:food')]
  })
  await page.evaluate(()=>storyGame.quests.damage('wall',5))
  const before=await read();assert(before[3]<100)
  await page.reload();await ready();await journal(true)
  assert.match(await page.innerText('#storyNext'),/继续配送/);await shot('continue')
  await page.tap('#storyNext');await idle();assert.deepEqual(await read(),before)
  await page.evaluate(()=>{storyGame.state.hour=12})
  await page.waitForFunction(()=>!storyGame.quests.current.goal&&!storyGame.state.goalMark)
  await journal(true);assert.match(await page.innerText('#storyNext'),/等到 16:00/)
  await page.tap('#storyNext');await idle()
  assert.equal(await page.evaluate(()=>storyGame.state.hour),16);assert.deepEqual(await read(),before)
  await page.evaluate(()=>storyGame.openStop('study'))
  await page.waitForFunction(()=>storyGame.named.people.find(p=>p.id==='lin-zhixia').root.visible)
  await page.evaluate(()=>{
    const p=storyGame.named.people.find(p=>p.id==='lin-zhixia').root.position
    storyGame.state.pos.set(p.x+1.25,p.y,p.z)
  })
  await page.waitForFunction(()=>storyGame.state.near?.label==='把餐交给林知夏')
  await page.tap('#interact');await phase(3);await page.waitForSelector('#mi-choice0');await shot('reply')
  const paid=await read();assert(paid[0]>before[0]);assert.equal(paid[1],before[1]+1)
  await page.tap('#overlay #close');await idle();await page.reload();await ready();await journal(true)
  assert.match(await page.innerText('#storyNext'),/继续交谈/)
  await page.tap('#storyNext');await page.tap('#mi-choice1');await page.tap('#mi-done')
  await page.tap('#orderShot button');await idle();assert.deepEqual(await read(),paid)
  await journal(true);assert.match(await page.innerText('#orderJournal'),/第 2 章[\s\S]*广播站师姐/)
  await shot('diary');await page.tap('#storyNext');await page.waitForSelector('.ph-page .ph-card')
  assert(await page.evaluate(()=>storyGame.state.phoneOpen&&storyGame.state.paused))
  assert.deepEqual(errors,[]);console.log('Desktop intro, touch abandon, carried order, reply reload, single payment and phone passed')
}catch(e){
  await page.screenshot({path:`${dir}/failure.png`})
  console.error(await page.evaluate(()=>[document.body.innerText.slice(-520),window.storyGame?.state.near?.label]))
  throw e
}finally{await browser.close()}
