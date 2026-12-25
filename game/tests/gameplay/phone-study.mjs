import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {questionBank} from '../../src/gameplay/study/medical-cards.js'
import {memoryKey} from '../../src/gameplay/study/medical-bank.js'
import {phoneQuestions} from '../../src/gameplay/study/phone-questions.js'

const out='local/test-output/phone-study',report=[]
mkdirSync(out,{recursive:true})
const bank=new Map([...questionBank,...phoneQuestions].map(q=>[q.id,q]))
const wallet=JSON.stringify({bank:1654,cash:306,card:240,history:[]})
const lookup='smu:encounters:v2'
// Only the surrounding campus is omitted. Use the actual app registry, phone, CSS and save adapter.
const fixture=`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,">
  <main id="game"><button id="phone"></button></main><dialog id="overlay"></dialog>
  <script type="module">
    import '/src/presentation/ui/style.css'
    import '/src/presentation/ui/hud.css'
    import {phoneApps} from '/src/presentation/phone/phone-apps.js'
    import {createPhone} from '/src/presentation/phone/phone.js'
    import {memories} from '/src/narrative/memories/encounters.js'
    const state={memory:memories(),hour:10.5},box={unread:1,watch(){},rows:[{from:'马岗 One',text:'欢迎回到校园。'}]}
    const apps=phoneApps({state,box,events:{status:()=>({on:false})}})
    const phone=createPhone({state,apps,box,chime(){},clear(){},place:()=>'北门'})
    window.studyProbe={state,phone}
  </script></html>`
const vite=await createServer({configFile:false,publicDir:false,cacheDir:out+'/vite',logLevel:'error',
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null,forwardConsole:false},
  optimizeDeps:{entries:['src/presentation/phone/phone-apps.js']}})
let browser
try{
  await vite.listen()
  const root=vite.resolvedUrls.local[0],url=root+'phone-study.html'
  browser=await chromium.launch({channel:process.env.BROWSER||'chrome'})
  for(const [width,height] of [[1280,760],[390,844],[320,568],[667,375],[568,320]]){
    const mobile=width<900,page=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'})
    const row={width,height,answers:0,layouts:[],errors:[]};report.push(row)
    page.setDefaultTimeout(9500)
    page.on('pageerror',e=>{row.errors.push(e.message);console.error(e)})
    page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(root))row.errors.push(r.url())})
    page.on('response',r=>{if(r.status()>=400)row.errors.push([r.status(),r.url()])})
    await page.route(url,r=>r.fulfill({contentType:'text/html;charset=utf-8',body:fixture}))
    await page.addInitScript(({lookup,wallet})=>{
      if(!localStorage.getItem(lookup)){
        localStorage.setItem(lookup,JSON.stringify([['med:0',1],['med:anatomy:4',-1],['exam',1],['study',true]]))
        localStorage.setItem('smu:commerce:v1',wallet)
      }
    },{lookup,wallet})
    const press=s=>mobile?page.tap(s):page.click(s)
    const option=(key,value)=>press(`[data-key="${key}"][data-value="${value}"]`)
    const course=id=>press(`[data-course="${id}"]`)
    const saved=key=>page.evaluate(k=>studyProbe.state.memory.get(k),key)
    const closed=()=>page.waitForFunction(()=>!studyProbe.phone.shown&&!studyProbe.state.paused&&!studyProbe.state.phoneOpen)
    const close=async()=>{await press('#pm-close');await closed()}
    const ready=()=>page.waitForFunction(()=>!!window.studyProbe)
    async function swipeUp(){
      const cdp=await page.context().newCDPSession(page)
      const {x,y,width,height}=await page.locator('.ph-body').boundingBox()
      const touch=(type,ratio)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:ratio?[{x:x+width/2,y:y+height*ratio}]:[]})
      try{
        await touch('touchStart',.91)
        for(let i=1;i<=8;i++)await touch('touchMove',.91-.1*i)
        await touch('touchEnd');await page.waitForFunction(()=>document.querySelector('.ph-body').scrollTop>12)
      }finally{await cdp.detach()}
    }
    const open=async special=>{
      await page.evaluate(s=>{studyProbe.state.specialRound=s;if(s)studyProbe.phone.open('medical')},special)
      if(!special){await press('#phone');await press('.ph-app[data-app=medical]')}
      await page.waitForSelector('.pm-deck')
      assert.equal(await page.innerText('.ph-page h2'),'医学题库')
      assert.equal(await page.evaluate(()=>studyProbe.state.paused),true)
    }
    async function check(name){
      const view=await page.evaluate(()=>{
        const device=document.querySelector('.ph-device'),panel=device.querySelector('.ph-body,.ph-home')
        const issues=[]
        for(const node of [device,panel,...panel.querySelectorAll('button,h3,p,a,small,.pm-progress')]){
          if(node.offsetWidth&&node.scrollWidth>node.clientWidth+2)issues.push(`${node.id||node.className} overflow`)
        }
        const buttons=[...panel.querySelectorAll('button:not([hidden])')].filter(n=>n.offsetWidth)
        for(const [i,b] of buttons.entries()){
          const a=b.getBoundingClientRect()
          for(const c of buttons.slice(0,i)){
            const r=c.getBoundingClientRect()
            if(Math.min(r.right,a.right)-Math.max(a.left,r.left)>1&&Math.min(r.bottom,a.bottom)-Math.max(a.top,r.top)>1)issues.push(`${b.textContent}/${c.textContent}`)
          }
        }
        const rect=device.getBoundingClientRect()
        if(rect.top<0||rect.left<0||rect.right>innerWidth+1||rect.bottom>innerHeight+1)issues.push('phone outside viewport')
        if(panel.getBoundingClientRect().bottom>device.querySelector('.ph-bar').getBoundingClientRect().top+1)issues.push('content behind home bar')
        const next=panel.querySelector('#pm-next:not([hidden])')
        if(next){
          const b=next.getBoundingClientRect(),r=panel.getBoundingClientRect()
          if(b.top<r.top-1||b.bottom>r.bottom+1)issues.push('next button clipped after feedback')
        }
        return {issues,visibleHeight:panel.clientHeight,contentHeight:panel.scrollHeight,scroll:panel.scrollTop}
      })
      row.layouts.push({name,...view})
      await page.screenshot({path:`${out}/${width}-${name}.png`})
      assert.deepEqual(view.issues,[],`${width} ${name} ${view.issues}`)
      return view
    }
    async function answer(right,shot){
      const id=await page.getAttribute('.pm-quiz','data-question'),card=bank.get(id)
      assert(card,id);assert.equal(await page.textContent('#pm-question'),card.prompt??card.question)
      const expected=card.answer??card.options.find(o=>o.id===card.correctId).text
      const choices=await page.locator('.pm-answer span').allTextContents()
      assert.deepEqual(choices.toSorted(),(card.choices??card.options.map(o=>o.text)).toSorted())
      assert(!await page.isVisible('#pm-next'));assert(!await page.isVisible('#pm-feedback'))
      const i=choices.findIndex(text=>(text===expected)===right)
      await press(`.pm-answer:nth-child(${i+1})`)
      assert.equal(await page.locator('.pm-answer:enabled').count(),0)
      assert.equal(await page.innerText('.pm-answer.correct span'),expected)
      assert.equal(await page.locator('.pm-answer.incorrect').count(),Number(!right))
      assert.equal(await page.textContent('#pm-feedback p'),card.why||card.explanation||'原文未附解析')
      assert.equal(await saved(memoryKey(card)),right?1:-1)
      if(card.source?.url){
        assert.equal(await page.getAttribute('.pm-sources a','href'),card.source.url)
        assert.equal(await page.textContent('.pm-sources a'),card.source.title)
      }else if(card.year==='original')assert.match(await page.innerText('.pm-sources'),/校园日记/)
      if(shot)await check(shot)
      row.answers++;return id
    }
    try{
      await page.goto(url);await ready();await press('#phone');await check('home')
      assert(await page.locator('.ph-app[data-app=play]').evaluate(b=>{
        b.scrollIntoView({block:'nearest'})
        const r=b.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.bottom-6)
        return b.contains(hit)
      }),'last home icon is not reachable')
      const grid=await page.locator('.ph-grid .ph-app').evaluateAll(els=>els.map(el=>el.dataset.app))
      assert(grid.slice(0,4).includes('medical'));assert(grid.includes('journal'))
      await press('.ph-app[data-app=medical]');const deck=await check('deck')
      if(deck.contentHeight>deck.visibleHeight){
        if(mobile)await swipeUp()
        await page.locator('#pm-start').scrollIntoViewIfNeeded();const scrolled=await check('deck-bottom')
        assert(scrolled.scroll>0,'cannot scroll the question bank')
      }
      assert.equal(await page.textContent('#pm-stats strong'),String(bank.size))
      assert.equal(await saved('med:phys-pace'),1);assert.equal(await saved('med:anatomy-radius'),-1)
      for(const c of ['phys','chem','histology','path','mechanism','anatomy'])assert(await page.isVisible(`[data-course=${c}]`))
      await option('mode','wrong');await press('#pm-start')
      assert.equal(await answer(true),'anatomy-radius');await press('#pm-next');await press('#pm-done')
      assert(await page.isDisabled('#pm-start'))
      await option('mode','single');await course('histology');await option('count',12);await press('#pm-start')
      assert.equal(await page.innerText('#pm-index'),'1 / 12');await check('question')
      const wrong=await answer(false,'explanation');assert(wrong.startsWith('phone-histology-'))
      await close();await page.reload();await ready();assert.equal(await saved('med:'+wrong),-1)
      await open(true);await option('mode','wrong');await course('phys');assert(await page.isDisabled('#pm-start'))
      await course('histology');await press('#pm-start');assert.equal(await answer(true),wrong)
      await press('#pm-next');assert.equal(await page.textContent('#pm-score'),'1 / 1')
      await press('#pm-done');await press('.ph-page>header button:first-child');await closed()
      await open(false);assert.equal(await saved('med:'+wrong),1)
      await option('mode','mixed');const total=width===1280?24:width===390?12:6
      await option('count',total);await press('#pm-start')
      const ids=[]
      for(let i=0;i<total;i++){
        assert.equal(await page.innerText('#pm-index'),`${i+1} / ${total}`)
        ids.push(await answer(i!==0));await press('#pm-next')
      }
      assert.equal(new Set(ids).size,total);assert.equal(await page.innerText('#pm-score'),`${total-1} / ${total}`)
      await check('score');await press('#pm-redo');assert.equal(await answer(true),ids[0]);await press('#pm-next')
      assert.equal(await page.innerText('#pm-score'),'1 / 1');await press('#pm-again');await press('.ph-page>header button:first-child')
      await press('.ph-page>header button:first-child');await page.waitForSelector('.ph-home');await press('.ph-bar');await closed()
      await open(true);await close()
      assert.equal(await saved('med:rounds'),4);assert.equal(await saved('med:anatomy-pass'),undefined)
      assert.equal(await saved('exam'),1);assert.equal(await saved('study'),true)
      assert.equal(await page.evaluate(()=>localStorage.getItem('smu:commerce:v1')),wallet)
      assert.deepEqual(row.errors,[]);console.log(`${width}x${height}: ${row.answers} answers, normal and special, progress, retries and wallet OK`)
    }catch(error){
      row.failure=error.message;console.error(row.errors);await page.screenshot({path:`${out}/${width}-failed.png`});throw error
    }finally{await page.close();writeFileSync(`${out}/report.json`,JSON.stringify(report,null,2)+'\n')}
  }
}finally{await browser?.close();await vite.close()}
