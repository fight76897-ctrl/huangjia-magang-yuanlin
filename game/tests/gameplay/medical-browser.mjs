import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'
import {cards} from '../../src/gameplay/study/medical-cards.js'
import {pressHud} from '../presentation/hud-helper.mjs'

const dir='local/test-output/medical-practice'
const probe={name:'medical-visit',enforce:'pre',transform(code,id){
  if(!id.endsWith('/src/core/main.js'))return
  return code.replace('openStop(firstStop)',`window.medVisit={state,ui,render:()=>renderer.render(scene,camera),approach(){
    const teacher=named.people.find(p=>p.id==='prof-bi')
    pos.copy(teacher.root.position);pos.z+=.81;lastHud=-1;proximity()
  }};Object.assign(state,{hour:10,syncClock:false,weather:0,timeScale:0,crowdDensity:1});openStop(firstStop)`)
}}
const server=await createServer({configFile:false,plugins:[probe],logLevel:'error',cacheDir:'node_modules/.vite-medical-practice',
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null,forwardConsole:false},optimizeDeps:{entries:['src/core/main.js']}})
let browser
try{
  await server.listen();mkdirSync(dir,{recursive:true})
  browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
  for(const [width,height] of [[1280,800],[390,844]]){
    const mobile=width<500,page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile})
    page.setDefaultTimeout(16000)
    const errors=[],press=pressHud(page,mobile),read=key=>page.evaluate(k=>medVisit.state.memory.get(k),key)
    page.on('pageerror',e=>{console.error(e.stack);errors.push(e.message)})
    page.on('request',req=>{if(/^https?:/.test(req.url())&&!req.url().startsWith(server.resolvedUrls.local[0]))errors.push(req.url())})
    const ready=()=>page.waitForFunction(()=>window.medVisit&&document.querySelector('#load[hidden]'),null,{timeout:120000})
    const journal=async()=>{if(mobile)await press('#journal');else await page.keyboard.press('j');await press('#journal-med')}
    const close=async()=>{await press('#close');await page.waitForFunction(()=>!medVisit.state.paused)}
    const shot=async name=>{
      const overflow=await page.evaluate(()=>[...document.querySelectorAll('dialog[open],#modal,.med-deck,.med-question,#modal button,#modal .head h2')]
        .filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>el.id||el.className))
      assert.deepEqual(overflow,[],name+' overflow')
      const png=PNG.sync.read(await page.screenshot({path:`${dir}/${name}-${width}.png`}))
      assert(new Set(png.data).size>100,name+' blank')
    }
    const answer=async good=>{
      const prompt=await page.innerText('.med-question .speech'),card=cards.find(c=>c.prompt===prompt)
      assert(card,prompt)
      const button=page.getByRole('button',{name:good?card.answer:card.choices[1],exact:true})
      if(mobile)await button.tap();else await button.click()
      assert(await button.isDisabled());assert.equal(await read('med:'+card.id),good?1:-1)
      const feedback=await page.innerText('#med-feedback');assert(feedback.includes(card.answer)&&feedback.includes(card.why))
      return card
    }
    if(mobile)await page.addInitScript(()=>{
      if(!localStorage.getItem('smu:encounters:v2'))localStorage.setItem('smu:encounters:v2',JSON.stringify([['med:0',1],['exam',1],['exam:failures',2],['exam:retaken',false],['teaching',true]]))
    })
    await page.goto(server.resolvedUrls.local[0]+'#anatomy');await ready()
    assert(await page.evaluate(()=>{
      medVisit.render()
      const ctx=document.createElement('canvas').getContext('2d');ctx.drawImage(document.querySelector('#scene'),0,0,96,64)
      return new Set(new Uint32Array(ctx.getImageData(0,0,96,64).data.buffer)).size>40
    }),'blank campus canvas')
    if(mobile)assert.equal(await read('med:phys-pace'),1)
    await journal();await shot('deck')
    assert.equal(await page.locator('.med-deck').evaluate(el=>getComputedStyle(el).display),'grid')
    for(const [w,h] of [[320,640],[667,375],[width,height]]){
      await page.setViewportSize({width:w,height:h});await shot('layout-'+w)
    }
    for(const y of [1,2]){
      await press('#med-year-'+y);assert(await page.isVisible('#med-reset'));assert.equal(await page.locator('#med-start').count(),0)
    }
    await press('#med-reset');await press('#med-count-24');assert.match(await page.innerText('.med-start'),/24 题/)
    await press('#med-single');await page.selectOption('#med-subject','解剖学')
    assert.match(await page.innerText('.med-start'),/本轮 6 题/);await press('#med-start')
    const wrong=await answer(false);await press('#med-source');await shot('source')
    assert.match(await page.innerText('#med-details'),/原版题库/)
    await close();await journal();await press('#med-retry');await press('#med-start')
    assert.equal((await answer(true)).id,wrong.id);await press('#med-next');await press('#med-done')
    assert(await page.isVisible('#med-reset'));assert.equal(await read('med:anatomy-pass'),undefined)
    await press('#med-reset');await press('#med-lab');await page.waitForFunction(()=>!medVisit.state.paused)
    assert.equal(await page.evaluate(()=>medVisit.state.inside.room),'2F 局解实验室')
    await page.evaluate(()=>medVisit.approach());await page.waitForFunction(()=>medVisit.state.near?.label.includes('毕老师'))
    await press('#interact');await press('#named-lesson');await shot('lesson')
    await press('#med-bank');await press('#med-anatomy')
    const missed=[]
    for(let i=0;i<6;i++){
      const card=await answer(i>=2)
      if(i<2)missed.push(card)
      assert.equal(await read('med:anatomy-pass'),undefined);await press('#med-next')
    }
    await shot('score');assert.equal(await read('med:anatomy-pass'),true);assert.equal(await read('med:rounds'),2)
    await press('#med-review');await shot('review')
    const rows=await page.locator('.med-review article').allTextContents()
    assert.equal(rows.length,2)
    for(const [i,card] of missed.entries()){
      for(const text of [card.prompt,card.choices[1],card.answer,card.why])assert(rows[i].includes(text))
      assert.equal(await read('med:'+card.id),-1)
    }
    await press('#med-score');assert.equal(await read('med:rounds'),2)
    await press('#med-review');await press('#med-redo')
    const retried=[]
    for(const card of missed){
      retried.push((await answer(true)).id);await press('#med-next')
    }
    assert.deepEqual(retried.sort(),missed.map(card=>card.id).sort())
    assert.equal(await page.locator('#med-review').count(),0)
    assert.equal(await read('med:rounds'),3)
    await close();await page.reload();await ready()
    assert.equal(await read('med:anatomy-pass'),true);assert.equal(await read('med:rounds'),3)
    for(const [key,value] of [['exam',1],['exam:failures',2],['exam:retaken',false],['teaching',true]])assert.equal(await read(key),mobile?value:undefined)
    await page.evaluate(()=>medVisit.ui.lesson());await page.waitForSelector('.med-deck');await press('#back')
    assert.match(await page.innerText('#modal'),/毕老师的粉笔/)
    assert.deepEqual(errors,[]);await page.close();console.log('Medical notebook, journal, teacher, retry, persisted isolated progress passed',width)
  }
}finally{await browser?.close();await server.close()}
