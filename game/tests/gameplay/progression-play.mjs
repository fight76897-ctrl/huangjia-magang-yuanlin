import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {navigationPage} from '../world/navigation-page.mjs'
const serve=await navigationPage({probe:{name:'reputation',enforce:'pre',transform(code,id){
  if(id.endsWith('/src/core/main.js'))return code.replace('openStop(firstStop)',`memory.set('phone:hello');window.rep={state,ui};openStop(firstStop)`)
}}})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
  const p=await browser.newPage({hasTouch:true,viewport:{width:390,height:844}}),errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.addInitScript(()=>{if(!localStorage.getItem('smu:encounters:v2'))localStorage.setItem('smu:encounters:v2',JSON.stringify([['delivery:done',4],['study',true]]))})
  await p.goto(await serve(p)+'#ruyi')
  for(let run=0;run<2;run++){
    await p.waitForSelector('#load[hidden]',{state:'attached',timeout:75000})
    await p.keyboard.press('j');await p.tap('#journal-reputation')
    assert.equal(await p.locator('[data-badge]').count(),30)
    assert.equal(await p.evaluate(()=>rep.state.progress.xp),run?105:0)
    await p.tap('#rep-done');assert(await p.locator('[data-badge]:visible').count()>=2)
    if(run)break
    await p.tap('#rep-all');await p.evaluate(()=>{const a=rep.state.progress.award;a('delivery',{stars:5});a('chapter',{id:1})})
    await p.waitForSelector('.rep-notice');assert.equal(await p.innerText('#rep-xp'),'105 XP')
    await p.evaluate(()=>{document.querySelector('#overlay').scrollTop=0})
    await p.screenshot({path:'local/test-output/phase3-journal/03-journal.jpg',quality:78});await p.reload()
  }
  await p.tap('#back');await p.waitForSelector('#journal-main');assert.deepEqual(errors,[])
}finally{await browser.close()}
