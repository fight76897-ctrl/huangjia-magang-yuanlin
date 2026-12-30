import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {createServer} from 'vite'
import {chromium} from 'playwright'

// Use the real phone and settlements. Only movement, the calendar and the frame loop are controlled.
export async function check(plugins=[],out='local/test-output/phase3-today'){
  mkdirSync(out,{recursive:true})
  const probe={name:'today-play',enforce:'pre',transform(code,id){
    if(id.endsWith('/src/gameplay/missions/missions.js'))return code.replace('chat?.attach(phone)','window.todayTest=kit.today;chat?.attach(phone)')
    if(!id.endsWith('/src/core/main.js'))return
    const anchor='renderer.setAnimationLoop(frame)'
    assert.equal(code.split(anchor).length,2)
    return code.replace(anchor,`{
      Object.assign(state,{quality:0,autoQuality:false,timeScale:0,syncClock:false,hour:10.5,speed:0})
      load.hidden=true
      window.qa={state,memory,ui,quests,place,rhythm,sites,openStop,
        get m(){return quests.current},
        step(){
          t+=.12;rhythm.update(t,.12);quests.update(t,.12,0);proximity()
          state.near=quests.prompt()??state.near;ui.update(t,0)
        },
        position(){
          const p=this.m?.goal
          if(!p)throw Error('Missing goal: '+this.m?.goalLabel)
          place(p.x,p.z,0);state.speed=0;this.step()
        },
        book(){return [state.progress.xp,quests.account.total(),quests.account.data.history.length]},
        open(){state.first=true;quests.phone.open('today')}
      }
    }`)
  }}
  const server=await createServer({configFile:false,logLevel:'error',cacheDir:out+'/vite',plugins:[...plugins,probe],
    server:{host:'127.0.0.1',port:0,watch:null,hmr:false,forwardConsole:false},optimizeDeps:{entries:['src/core/main.js']}})
  let browser,page,stage='boot'
  const errors=[]
  try{
    await server.listen();browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader','--mute-audio']})
    page=await browser.newPage({viewport:{width:1100,height:720},hasTouch:true,timezoneId:'Asia/Shanghai',reducedMotion:'reduce'})
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,250))})
    page.setDefaultTimeout(8000)
    await page.addInitScript(()=>localStorage.setItem('smu:sound-enabled:1','off'))
    const date=iso=>page.clock.setFixedTime(new Date(iso))
    await date('2026-12-29T16:01:00Z')
    const ready=async()=>{
      await page.waitForFunction(()=>window.qa||document.querySelector('#load.failed'),null,{timeout:90000})
      assert.deepEqual(errors,[]);assert(await page.evaluate(()=>!!window.todayTest))
      await page.evaluate(()=>{qa.openStop('guard');qa.state.first=true;qa.step()})
    }
    const open=async()=>{await page.evaluate(()=>qa.open());await page.waitForSelector('#handset[open] #phone-today')}
    const idle=()=>page.waitForFunction(()=>!qa.state.paused&&!document.querySelector('dialog[open]'))
    const go=id=>page.locator(`[data-go="${id}"]`).tap()
    const shot=name=>page.screenshot({path:`${out}/${name}.png`})
    const book=()=>page.evaluate(()=>qa.book())
    await page.goto(server.resolvedUrls.local[0]+'#room303',{waitUntil:'domcontentloaded',timeout:90000});await ready()
    stage='home, blank save and responsive screens'
    assert.deepEqual(await page.evaluate(()=>[qa.quests.delivery.job.data.done,qa.quests.delivery.job.data.chapter,qa.state.progress.xp]),[0,0,0])
    await page.keyboard.press('u');await page.tap('button[data-app=today]')
    assert.match(await page.innerText('[data-section=story]'),/再完成 1 单配送/)
    assert.equal(await page.locator('[data-section=daily] [data-go]').count(),3)
    assert.equal(await page.locator('[data-section=people] [data-go]').count(),2)
    assert.equal(await page.evaluate(()=>todayTest.tasks()[0].day),20261230)
    for(const [width,height] of [[1100,720],[390,844],[844,390],[320,568]]){
      await page.setViewportSize({width,height})
      assert(await page.locator('#phone-today').evaluate(root=>[root.parentElement,root,...root.querySelectorAll('.td-row,button')]
        .every(el=>el.scrollWidth<=el.clientWidth+1)&&[...root.querySelectorAll('button')].every(b=>b.offsetHeight>=44)),String(width))
      await shot(`phone-${width}`)
    }
    await page.setViewportSize({width:390,height:844})
    stage='main link, normal order, real receipt'
    await page.locator('[data-go=main]').press('Enter')
    await page.getByRole('button',{name:'接单',exact:true}).first().tap();await idle()
    assert.equal(await page.evaluate(()=>qa.m.id),'delivery')
    await open();await go('spot-club')
    assert.match(await page.innerText('#phone-today [role=status]'),/当前任务/)
    assert.equal(await page.evaluate(()=>qa.m.id),'delivery');await go('main');await idle()
    await page.evaluate(()=>{qa.position();qa.position()});await page.tap('#interact')
    await page.tap('#mi-stop');await idle()
    assert.equal(await page.evaluate(()=>qa.quests.delivery.job.data.done),1)
    stage='claim, double click and reload'
    await open();const before=await book(),task=await page.evaluate(()=>todayTest.tasks()[0]);assert(task.ready)
    await page.locator('[data-claim]').scrollIntoViewIfNeeded();await shot('reward')
    await page.locator('[data-claim]').evaluate(b=>{b.click();b.click()})
    const paid=[before[0]+task.xp,before[1]+task.coins,before[2]+1]
    assert.deepEqual(await book(),paid);assert.equal(await page.locator('.td-paid').count(),1)
    await page.reload({waitUntil:'domcontentloaded',timeout:90000});await ready();await open()
    assert.equal(await page.locator('[data-claim]').count(),0);assert.deepEqual(await book(),paid)
    stage='first chapter at the actual kitchen, route and conflicting mission'
    await go('main');await idle()
    assert.deepEqual(await page.evaluate(()=>{
      qa.step();const {m,sites,memory}=qa,p=sites[14]
      return [m.order.story,m.order.index,m.order.kitchen,memory.get('order:phase'),Math.hypot(m.goal.x-p.x,m.goal.z-p.z)<7,qa.state.goalPath?.length>1]
    }),[true,0,14,1,true,true])
    await page.evaluate(()=>{qa.state.waypoint={target:{x:6,z:25,label:'我的标记'}}});await open()
    await go('daily-trail-one');assert.match(await page.innerText('#phone-today [role=status]'),/当前任务/)
    await go('main');await idle();assert.equal(await page.evaluate(()=>qa.state.waypoint.target.label),'我的标记')
    await page.evaluate(()=>{qa.position();qa.m.cancel();qa.openStop('room303');qa.state.waypoint={target:{x:6,z:25,label:'门外'}}})
    stage='indoor route stays intact'
    assert(await page.evaluate(()=>!!qa.state.inside));await open();await go('spot-club')
    assert.match(await page.innerText('#phone-today [role=status]'),/建筑/)
    assert.equal(await page.evaluate(()=>qa.state.waypoint.target.label),'门外')
    await page.evaluate(()=>{qa.quests.phone.close();qa.openStop('guard');qa.state.hour=17.5;qa.step()})
    stage='all three live stands'
    for(const [id,word] of [['club','光影社'],['books','书架'],['sweets','糖水']]){
      await open();await go('spot-'+id);await idle()
      const labels=await page.evaluate(()=>{
        const p=qa.state.waypoint.target,labels=[];qa.place(p.x,p.z,0);qa.step()
        qa.rhythm.offer((at,range,label)=>labels.push(label));return labels
      })
      assert(labels.some(v=>v.includes(word)),id+': '+labels)
    }
    stage='character chain, resume and conflict'
    await open();const person=await page.evaluate(()=>todayTest.states().people.find(p=>p.available)?.id);assert(person)
    await go('person-'+person);await idle();assert.equal(await page.evaluate(()=>qa.m?.questId),person)
    await open();await go('main');assert.match(await page.innerText('#phone-today [role=status]'),/当前任务/)
    await go('person-'+person);await idle();await page.evaluate(()=>qa.m.cancel());await open();await go('person-'+person);await idle()
    assert.equal(await page.evaluate(()=>qa.m?.questId),person);await page.evaluate(()=>qa.m.cancel())
    stage='party lobby and real orienteering finish'
    await open();await go('daily-party-one');await page.tap('#partyLobby[open] .pl-close');await idle()
    await open();await go('daily-trail-one');await idle()
    assert.equal(await page.evaluate(()=>qa.m?.id),'orient')
    await page.evaluate(()=>{qa.m.update(0,3.2,0);for(let i=0;i<20&&qa.m;i++)qa.position()})
    await page.tap('#mi-stop');await idle();await open();assert.equal(await page.locator('[data-claim=trail-one]').count(),1)
    stage='calendar rollover with the handset open and stale claim'
    const saved=await book();await page.evaluate(()=>{window.oldReward=document.querySelector('[data-claim]')})
    await date('2026-12-30T16:01:00Z');await page.evaluate(()=>{todayTest.tick();window.oldReward.click()})
    assert.equal(await page.innerText('.td-date b'),'12月31日');assert.deepEqual(await book(),saved)
    assert(await page.evaluate(()=>todayTest.tasks().every(t=>!t.count&&!t.claimed)))
    stage='race list and street event at the player'
    await date('2027-01-02T05:00:00Z');await page.evaluate(()=>todayTest.tick())
    await go('daily-race-one');await page.waitForSelector('#handset .ph-device[data-app=races]')
    await page.evaluate(()=>{qa.quests.phone.close();qa.openStop('guard');qa.place(27,-142,0);qa.step()})
    await open();await go('daily-help-one');await idle()
    assert(await page.evaluate(()=>qa.quests.street.active&&!!qa.quests.street.prompt()))
    await page.evaluate(()=>qa.quests.street.prompt().act());assert(await page.evaluate(()=>!!qa.m?.streetId))
    assert.deepEqual(errors,[])
    console.log('PASS: blank save to chapter 1, daily payout and reload, midnight, three stands, character resume, party, trail, races and street; 4 viewports')
  }catch(error){
    console.error(stage,errors,await page?.evaluate(()=>({mission:window.qa?.m?.title,goal:window.qa?.m?.goalLabel,
      near:window.qa?.state.near?.label,paused:window.qa?.state.paused,text:document.body.innerText.slice(-520)})).catch(()=>null))
    await page?.screenshot({path:out+'/failure.png',timeout:5000}).catch(()=>{});throw error
  }finally{await browser?.close();await server.close()}
}
if(resolve(process.argv[1])===import.meta.filename)await check()
