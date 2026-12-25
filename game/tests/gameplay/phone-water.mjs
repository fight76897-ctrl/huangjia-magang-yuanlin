import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {campusMaps} from '../../src/gameplay/party/games/campus-maps.js'
import {manual} from '../../src/presentation/phone/manual.js'

const map='select[name=waterMap]',seats='select[name=waterSeats]'
assert.equal(campusMaps[0].id,'hong')
const help=manual.find(entry=>entry.title.includes('经典水战'))
for(const {name} of campusMaps)assert(help.body.includes(name),name)

// Exercise the real registry and handset, recording requests at the mission boundary.
const fixture=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" href="data:,"><main id="game"><button id="phone"></button></main><dialog id="overlay"></dialog>
<script type="module">
  import '/src/presentation/ui/style.css'
  import '/src/presentation/ui/hud.css'
  import {phoneApps} from '/src/presentation/phone/phone-apps.js'
  import {createPhone} from '/src/presentation/phone/phone.js'
  import {races} from '/src/gameplay/missions/race.js'
  import {courses} from '/src/gameplay/missions/orienteering.js'
  const state={hour:11,memory:new Map([['shootout:plays',2]])},box={unread:0,rows:[],watch(){}}
  const calls=[],book={data:Object.fromEntries([...races,...courses].map(c=>[c.id,{}]))}
  const apps=phoneApps({state,box,mission:()=>state.task,race:{book,why(){}},orient:{book,open:()=>true},
    events:{status:()=>({on:false})},fight:{begin:(...args)=>calls.push(args)},raceFriends:id=>calls.push(id)})
  const phone=createPhone({state,box,apps,clear(){},chime(){},place:()=>'虹桥'})
  window.probe={state,phone,calls}
</script>`
const vite=await createServer({configFile:false,publicDir:false,cacheDir:'local/test-output/phone-study/water-vite',logLevel:'error',
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null,forwardConsole:false},optimizeDeps:{entries:['src/presentation/phone/phone-apps.js']}})
let browser
try{
  await vite.listen()
  const url=vite.resolvedUrls.local[0]+'water-menu.html'
  browser=await chromium.launch({channel:process.env.BROWSER||'chrome'})
  for(const [width,height] of [[1280,760],[390,844],[320,568],[667,375],[568,320]]){
    const mobile=width<900,errors=[],page=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'})
    page.setDefaultTimeout(10000)
    page.on('pageerror',e=>errors.push(e.message))
    await page.route(url,r=>r.fulfill({contentType:'text/html;charset=utf-8',body:fixture}))
    const press=selector=>mobile?page.tap(selector):page.click(selector)
    try{
      await page.goto(url);await page.waitForFunction(()=>!!window.probe)
      await press('#phone');await press('.ph-app[data-app=races]')
      const options=s=>page.locator(s+' option').evaluateAll(nodes=>nodes.map(o=>[o.value,o.textContent]))
      assert.deepEqual(await options(map),campusMaps.map(m=>[m.id,m.name]))
      assert.deepEqual(await options(seats),[1,2,3,4].map(n=>[String(2*n),`${n}v${n}`]))
      assert.equal(await page.inputValue(map),'hong');assert.equal(await page.inputValue(seats),'8')
      await press('.ph-hero .ph-go');await press('#water-start')
      const expected=['shootout',['hong',8]]
      for(const {id} of campusMaps){
        await page.selectOption(map,id)
        for(const n of [2,4,6,8]){
          await page.selectOption(seats,String(n));await press('#water-start');expected.push([id,n])
        }
      }
      assert.deepEqual(await page.evaluate(()=>probe.calls),expected)
      await page.selectOption(map,'library')
      await page.locator('.ph-water-options').evaluate(el=>el.scrollIntoView({block:'center'}))
      const issues=await page.evaluate(()=>{
        const card=document.querySelector('.ph-water'),panel=card.closest('.ph-body'),problems=[]
        const controls=[...card.querySelectorAll('select,button')]
        const bounds=card.getBoundingClientRect(),bar=document.querySelector('.ph-bar').getBoundingClientRect()
        if(panel.scrollWidth>panel.clientWidth+1||card.scrollWidth>card.clientWidth+1)problems.push('horizontal overflow')
        if(panel.getBoundingClientRect().bottom>bar.top+1)problems.push('home bar')
        for(const [i,element] of controls.entries()){
          const b=element.getBoundingClientRect()
          if(b.width<44||b.height<44||b.left<bounds.left||b.right>bounds.right)problems.push(element.name||element.id)
          for(const prev of controls.slice(0,i)){
            const a=prev.getBoundingClientRect()
            if(a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top)problems.push('overlap')
          }
        }
        return problems
      })
      assert.deepEqual(issues,[])
      await page.screenshot({path:`local/test-output/phone-study/${width}-water.png`})
      await page.evaluate(()=>{probe.state.task={title:'环校赛'};probe.phone.open('races')})
      assert(await page.isDisabled('#water-start'));assert(await page.isDisabled('.ph-hero .ph-go'))
      assert.deepEqual(errors,[]);console.log(`${width}x${height}: 16 combinations, default, shootout and active mission OK`)
    }finally{await page.close()}
  }
}finally{await browser?.close();await vite.close()}
