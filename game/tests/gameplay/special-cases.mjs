// node tests/gameplay/special-cases.mjs [--ui]
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {caseBook,caseFiles} from '../../src/gameplay/demolition/round-cases.js'

assert.deepEqual(caseFiles.map(f=>f.id),['lost','patrol','landing'])
for(const hz of [20,30,60,120]){
  const book=caseBook(),pos=new Vector3(),dt=1/hz
  let launches=0,closures=0
  const launch=()=>{launches++;return true}
  function advance(n,mode,speed=0,landed=false){
    for(let i=0;i<n;i++){
      pos.z-=speed*dt
      if(book.update(dt,mode,pos,landed))closures++
    }
  }
  assert(!book.select('unknown',launch));advance(hz,'foot',4);assert.equal(book.current,null)
  assert(book.select('lost',launch));assert.equal(launches,0)
  advance(hz,'tank',7);advance(1,'foot');assert.equal(book.current.metres,0)
  advance(hz,'foot',4);assert(Math.abs(book.current.metres-4)<1e-8)
  const prior=book.current
  assert(!book.select('patrol',()=>false));assert.equal(book.current,prior)
  book.suspend();pos.x=100;advance(1,'foot');pos.x=-30;advance(1,'foot')
  assert(Math.abs(book.current.metres-4)<1e-8,'Reposition credited')
  advance(5*hz,'foot',4);assert.equal(book.current.metres,24)
  advance(hz,'foot');advance(1,'foot',4);assert.equal(book.current.seconds,0)
  advance(2*hz-1,'foot');assert.equal(closures,0)
  advance(1,'foot');advance(2*hz,'foot');assert.equal(closures,1);assert(book.current.done)
  assert(!book.select('lost',launch));assert.equal(launches,0)

  assert(book.select('patrol',launch));pos.set(800,41,500);advance(hz,'jet',30)
  pos.y=9;advance(hz,'jet',30);pos.y=20;advance(hz,'jet',30,true)
  advance(hz,'foot',4);advance(hz,'tank',10);advance(1,'jet');pos.z+=100;advance(1,'jet')
  assert.equal(book.current.metres,0,'Out-of-band, grounded, wrong vehicle or teleport credited')
  pos.y=10;advance(hz*2,'jet',30);pos.y=40;advance(hz*2-1,'jet',30)
  assert(!book.current.done);advance(1,'jet',30);assert.equal(closures,2)
  assert.equal(book.current.metres,120);assert.equal(launches,1)

  assert(book.select('landing',launch));pos.y=2;advance(3*hz,'jet',0,true)
  pos.y=8;advance(hz,'jet');pos.y=7;advance(1,'jet');assert.equal(book.current.seconds,0)
  pos.y=17;advance(hz*2,'jet');advance(1,'jet',0,true);assert.equal(closures,2,'Premature touchdown')
  advance(2*hz+1,'jet');assert.equal(book.current.seconds,2)
  advance(1,'foot',0,true);assert.equal(closures,2,'Leaving the aircraft is not a landing')
  advance(2*hz+1,'jet');pos.y=1.49;advance(hz,'jet');assert.equal(closures,2,'Height alone is not a landing')
  advance(1,'jet',0,true);advance(hz,'jet',0,true);assert.equal(closures,3)
  assert.equal(launches,2);assert.deepEqual([...book.closed],['lost','patrol','landing'])
  book.reset();assert.equal(book.current,null);assert.equal(book.closed.size,0)
  assert(book.select('lost',launch));advance(hz,'foot',4);assert(book.select('landing',launch))
  assert.equal(book.current.metres,0);assert.equal(book.current.seconds,0)
  book.abandon();assert.equal(book.current,null);assert.equal(book.closed.size,0)
  assert(book.select('patrol',launch));book.update(0,'jet',pos,false);book.update(NaN,'jet',pos,false)
  book.update(dt,'jet',null,false);book.update(dt,'jet',{x:Infinity,y:15,z:0},false)
  assert.equal(book.current.metres,0);assert.equal(book.closed.size,0)
  console.log(hz+' Hz: three independent cases, launch failure, interruptions, switch, abandonment and reset passed')
}

// A high plateau and the landing gear both raise world Y without raising clearance.
{
  const book=caseBook(),pos=new Vector3(0,67,0)
  const fly=(height,landed=false)=>{pos.x+=1;return book.update(.1,'jet',pos,landed,height)}
  assert(book.select('patrol',()=>true))
  for(const y of [0,9.99,10,10,40,40,40.01,40,41])fly(y)
  assert.equal(book.current.metres,3,'Both endpoints must be inside the clearance band')
  pos.y=20;fly(4);fly(4);assert.equal(book.current.metres,3)
  assert(book.select('landing',()=>true))
  pos.y=69
  for(let i=0;i<30;i++)fly(7.99)
  assert.equal(book.current.seconds,0)
  for(let i=0;i<21;i++)fly(8)
  assert.equal(book.current.seconds,2)
  book.suspend();assert(fly(0,true));assert(!fly(0,true))
  console.log('Explicit clearance, inclusive limits, gear height and touchdown after pause passed')
}

// Optional isolated HUD. No session, game entry, saved profile or output files.
if(process.argv.includes('--ui')){
  const {build}=await import('vite'),{chromium}=await import('playwright'),{readFileSync}=await import('node:fs')
  const bundle=await build({configFile:false,publicDir:false,logLevel:'error',build:{write:false,emptyOutDir:false,
    lib:{entry:'src/gameplay/demolition/round-cases.js',name:'CaseUI',formats:['iife']}}})
  const script=(Array.isArray(bundle)?bundle[0]:bundle).output.find(f=>f.isEntry).code
  const css=['presentation/ui/style','gameplay/sports/court/court-pad','gameplay/demolition/round-confirm',
    'gameplay/demolition/round-cases','gameplay/demolition/session'].map(f=>readFileSync('src/'+f+'.css','utf8')).join('\n')
  const markup=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <body class="playing"><section id="demolitionHud" data-mode="foot">
    <header><div><b><button id="dm-open-pause">特殊模式</button></b><span>虚构模拟 · 请勿模仿</span></div>
    <output>受损 0　倒塌 0　倒树 0　物件 0</output><small>模拟中</small></header>
    <nav><button>重开</button><button>题库</button><button>菜单</button><button id="dm-leave">降落</button><button>退出</button></nav>
    <div class="dm-charge"><b>直升机</b><progress></progress><span>降落中 120 m</span></div>
    <div class="dm-sight"></div><div class="dm-end" hidden></div></section>
    <section id="courtPad" class="demolition rotorcraft"><div class="cp-stick"></div></section>`
  const browser=await chromium.launch({channel:process.env.BROWSER||'chrome'})
  try{
    for(const [width,height] of [[1280,720],[390,844],[320,568],[568,320],[844,390]]){
      const touch=width<1000,errors=[]
      const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,offline:true})
      page.setDefaultTimeout(4000);page.on('pageerror',e=>errors.push(e.message))
      await page.route('**/*',r=>r.fulfill({body:markup,contentType:'text/html'}))
      await page.goto('https://cases.test/');await page.addStyleTag({content:css});await page.addScriptTag({content:script})
      await page.evaluate(()=>{
        const panel=document.querySelector('#demolitionHud'),p={x:0,y:75,z:0}
        const stats=window.stats={pause:0,resume:0,launch:0,escaped:0,leaked:0,allow:false,fly:false}
        window.cases=CaseUI.roundCases(panel,{
          pause(){if(!stats.allow)return false;stats.pause++;return true},
          resume(){stats.resume++;document.activeElement?.blur()},launch(){stats.launch++;return stats.fly}
        })
        window.advance=(n,mode,dx,height,landed=false)=>{
          for(let i=0;i<n;i++){p.x+=dx;cases.update(.1,mode,p,landed,height)}
        }
        window.addEventListener('keydown',e=>{
          if(e.code==='Escape')stats.escaped++
          if(e.code==='KeyK')cases.open()
        })
        for(const type of ['keydown','keyup','click','pointerdown','cancel'])panel.addEventListener(type,e=>{
          if(e.target.closest?.('#dm-cases'))stats.leaked++
        })
      })
      const click=s=>touch?page.tap(s):page.click(s),button='#dm-case-open',dialog='#dm-cases'
      const choose=id=>click(`[data-case="${id}"]`)
      const layout=async()=>assert.deepEqual(await page.evaluate(()=>{
        const a=document.querySelector('#dm-case-open'),r=a.getBoundingClientRect(),issues=[]
        const d=document.querySelector('#dm-cases')
        if(r.width<44||r.height<44||r.x<0||r.bottom>innerHeight||r.right>innerWidth||(!d.open&&!a.contains(document.elementFromPoint(r.x+10,r.y+15))))issues.push('button')
        for(const b of document.querySelectorAll('#demolitionHud header,nav button,.dm-charge,.dm-sight,.cp-stick')){
          const s=b.getBoundingClientRect()
          if(s.width&&s.height&&r.right>s.left&&r.left<s.right&&r.bottom>s.top&&r.top<s.bottom)issues.push(b.className||b.tagName)
        }
        if(d.open&&(d.scrollWidth>d.clientWidth||d.getBoundingClientRect().bottom>innerHeight))issues.push('dialog')
        return issues
      }),[],`HUD overlap at ${width}x${height}`)
      await layout();assert.equal(await page.locator('output').count(),1)
      assert.equal(await page.innerText('nav button:first-child'),'重开');assert.equal(await page.innerText('nav button:last-child'),'退出')
      assert.equal(await page.evaluate(()=>cases.open()),false)
      await page.evaluate(()=>{stats.allow=true});await click(button);await layout()
      assert(await page.evaluate(()=>document.querySelector('#dm-cases').matches(':modal')&&!cases.open()))
      await page.keyboard.press('k');await page.keyboard.press('Escape');assert(!await page.isVisible(dialog))
      await page.keyboard.press('k');await choose('lost');await page.evaluate(()=>advance(11,'foot',.4))
      const partial=await page.innerText(button);assert.match(partial,/步行/)
      await click(button);await page.evaluate(()=>advance(30,'foot',.4));await choose('patrol');await click('.dc-confirm')
      assert.match(await page.innerText('#dm-cases p'),/无法起飞/);assert.equal(await page.innerText(button),partial)
      assert(await page.evaluate(()=>document.activeElement.closest('#dm-cases')!==null))
      await page.keyboard.press('Escape');assert(!await page.isVisible(dialog))
      await page.focus(button);await page.keyboard.press('Enter');assert(await page.isVisible(dialog))
      await page.evaluate(()=>{stats.fly=true});await choose('patrol');await layout();await page.keyboard.press('Escape')
      assert.equal(await page.innerText(button),partial);assert.equal(await page.evaluate(()=>stats.launch),1)
      await click(button);await choose('patrol');await click('.dc-confirm');await page.evaluate(()=>advance(2,'jet',1,9.9))
      assert.match(await page.innerText(button),/离地 10/);await layout()
      await page.evaluate(()=>advance(41,'jet',3,20));assert.match(await page.innerText(button),/已结案/)
      await click(button);assert(await page.isDisabled('[data-case="patrol"]'));await choose('landing')
      await page.evaluate(()=>advance(25,'jet',0,7));assert.match(await page.innerText(button),/升至离地 8/)
      await page.evaluate(()=>advance(21,'jet',0,8));assert.match(await page.innerText(button),/等待平安着陆/)
      await page.evaluate(()=>advance(1,'jet',0,0,true));assert.match(await page.innerText(button),/已结案/)
      await click(button);await choose('lost');await page.evaluate(()=>advance(2,'foot',.4));await click(button)
      await click('.dc-drop');await click('.dc-back');await click('.dc-drop');await click('.dc-confirm')
      assert.match(await page.innerText(button),/已结 2\/3/)
      await click(button);await choose('lost');await page.evaluate(()=>{advance(61,'foot',.4);advance(20,'foot',0)})
      await click(button);await layout();assert.equal(await page.locator('.dc-files button:disabled').count(),3)
      await page.evaluate(()=>document.querySelector('#dm-cases').dispatchEvent(new Event('cancel',{bubbles:true,cancelable:true})))
      assert(!await page.isVisible(dialog));await click(button);await page.evaluate(()=>cases.reset())
      assert.match(await page.innerText(button),/已结 0\/3/);await click(button);assert.equal(await page.locator('.dc-files button:disabled').count(),0)
      const result=await page.evaluate(()=>{cases.dispose();cases.dispose();return {...stats,opened:cases.open(),saved:localStorage.length}})
      assert.equal(result.pause,result.resume);assert.equal(result.launch,3);assert.equal(result.escaped,0);assert.equal(result.leaked,0)
      assert(!result.opened&&!result.saved);assert.equal(await page.locator('#dm-cases,#dm-case-open').count(),0)
      assert.deepEqual(errors,[]);console.log(width,height,'case HUD, modal, Escape, controls, progress and disposal passed')
      await page.close()
    }
  }finally{await browser.close()}
}
