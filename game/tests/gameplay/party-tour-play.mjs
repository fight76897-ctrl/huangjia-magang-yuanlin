// From game/: node tests/gameplay/party-tour-play.mjs
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

export async function run(overlay,base=resolve('local/test-output/party-tour')){
  const out=join(base,'play-'+new Date().toISOString().replace(/[:.]/g,'-'))
  mkdirSync(out,{recursive:true})
  for(const key of ['TEMP','TMP','TMPDIR'])process.env[key]=out
  const {build}=await import('vite'),{chromium}=await import('playwright')
  const entry='tour-probe.js',probe={name:'party-tour-test',enforce:'pre',
    resolveId:id=>id.endsWith(entry)?id:null,load:id=>id.endsWith(entry)?`
      import * as T from 'three'
      import '/src/presentation/ui/style.css'
      import {createParty} from '/src/gameplay/party/party.js'
      import {createProgress} from '/src/gameplay/progression/progress.js'
      import {createStage,colors} from '/src/gameplay/party/stage.js'
      import {createContest} from '/src/gameplay/party/contest.js'
      import {partyGames,games} from '/src/gameplay/party/games/index.js'
      import {journal,eligible,levels,cupGames} from '/src/gameplay/party/tour.js'
      import {roundUI} from '/src/gameplay/party/tour-ui.js'
      import {seeded} from '/src/shared/utils/random.js'
      import {student,prepareAvatar} from '/src/actors/player/people.js'
      window.modules={T,createParty,createProgress,createStage,createContest,partyGames,games,journal,eligible,levels,cupGames,colors,roundUI,seeded,student,prepareAvatar}
    `:null}
  const [{output}]=await build({configFile:false,envFile:false,publicDir:false,cacheDir:join(out,'cache'),logLevel:'error',
    plugins:[overlay,probe].filter(Boolean),build:{write:false,emptyOutDir:false,outDir:out,
      lib:{entry,formats:['es'],fileName:'tour'},rollupOptions:{output:{codeSplitting:false}}}})
  const script=output.find(f=>f.isEntry).code,css=output.filter(f=>f.fileName.endsWith('.css')).map(f=>f.source).join('\n')
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--disable-background-networking','--disable-sync','--enable-unsafe-swiftshader']})
  const errors=[],report={errors,arenas:[],screens:[]}
  const url='https://party.test/'
  async function pageFor(mobile=false,id='me',peer=null){
    const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1366,height:768},hasTouch:mobile,isMobile:mobile,
      serviceWorkers:'block',deviceScaleFactor:1,offline:true})
    p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
    p.setDefaultTimeout(8000)
    await p.route('**/*',route=>{
      const path=route.request().url()
      if(path===url)return route.fulfill({contentType:'text/html',body:`<!doctype html><html lang=zh-CN><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><body class='${mobile?'hud-touch':''}'><main id=game><canvas id=scene></canvas></main><script type=module src=/game.js></script>`})
      if(path===url+'game.js')return route.fulfill({contentType:'application/javascript;charset=utf-8',body:script})
      return route.abort()
    })
    await p.goto(url);await p.addStyleTag({content:css})
    await p.evaluate(setup,{id,peer})
    return p
  }
  function setup({id,peer}){
    const {T,createParty,createStage,partyGames,games,eligible,colors,roundUI,journal,seeded,student,prepareAvatar}=window.modules
    const check=(ok,label)=>{if(!ok)throw Error(label)}
    Math.random=seeded(2406)
    const memory=new Map(),events={},sent=[],xp=[],money=[],state={memory,yaw:0}
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,innerWidth/innerHeight,.1,500)
    scene.background=new T.Color(0xb8dae6)
    scene.add(new T.HemisphereLight(0xfffafa,0xe8f1ff,2))
    const sun=new T.DirectionalLight(0xffe9d1,2);sun.position.set(4,12,3);scene.add(sun)
    const account={earn:(...args)=>money.push(args),spend:()=>true,total:()=>9000}
    const progress=window.modules.createProgress({memory,state,notice(){},now:()=>1798603200000})
    const award=progress.award
    progress.award=(type,o)=>{const n=award(type,o);xp.push([type,o,n]);return n}
    let receive,session,pitch=0,renderer
    function finish(){session?.dispose();session=null;document.body.classList.remove('playing')}
    const hero={root:new T.Group(),animate(){},fall(){}}
    const kit={state,scene,camera,hero,chime(){},notice(){},pitch:()=>pitch,setPitch:v=>pitch=v,account,finish}
    const mp={active:!!peer,room:{role:id==='guest'?'guest':'host',selfId:id,peers:[{id:'host',host:true},{id:'guest'}]},
      friends:()=>peer?[{id:peer}]:[],name:i=>i,open(){},remotes:{setHidden(){},get(){}},
      handle(fn){receive=fn},on(k,fn){events[k]=fn},send(kind,data,to){sent.push(structuredClone({kind,from:id,data,to}))}}
    const party=createParty({mp,progress,memory,account,finish,name:()=>id,ready:()=>true,look:()=>null,notice(){},chime(){},
      launch(make){check(!session,'overlapping sessions');document.body.classList.add('playing');return session=make(kit)},
      compete(){return session={update(){},dispose(){}}},drive(game,config,net,done,options){window.testRoad=options?.road??done?.road}})
    const light=S=>{
      for(const a of S.actors){a.isSelf=false;a.bot=true;a.local=true;a.person={root:new T.Group(),animate(){},fall(){}}}
      S.spark=S.feed=S.shout=()=>{}
    }
    function arena({id,level,n,seed}){
      const game=partyGames.find(g=>g.id===id)
      const players=Array.from({length:n},(_,index)=>({id:'p'+index,name:'选手'+index,bot:index!==0,color:colors[index]}))
      const config={sid:'test',selfId:'p0',authority:'p0',game:id,seed,players,options:{level,seats:n,stake:0}}
      const result=[],closed=[],done={result:win=>result.push(win),closed:()=>closed.push(1),xp:4}
      const round={config,game};roundUI(round,journal(new Map()),done,()=>{})
      const running=createStage(kit,game,config,{send(){},position(){}},done),S=running.stage
      light(S)
      let ticks=0,moved=false
      const positions=S.actors.map(a=>a.pos.clone())
      while(S.phase!=='over'&&ticks<5000){
        running.update(++ticks*.05,.05)
        if(ticks%30===0)for(const [i,a] of S.actors.entries()){
          check(Number.isFinite(a.pos.x+a.pos.y+a.pos.z+a.speed+a.score),id+' non-finite state')
          if(positions[i].distanceTo(a.pos)>.3)moved=true
        }
      }
      check(moved&&S.phase==='over'&&ticks>70&&result.length===1,id+' '+level+' did not finish: '+ticks+' '+S.phase)
      check(S.ranking.length===n&&new Set(S.ranking).size===n,id+' incomplete ranking')
      check(document.querySelector('.tour-xp')?.textContent==='本局声望 +4',id+' wrong xp')
      const row={id,level,seed,n,ticks,seconds:+S.time.toFixed(2),rank:S.ranking.map(a=>a.id),scores:S.ranking.map(a=>+a.score.toFixed(3))}
      running.dispose();check(closed.length===1&&!document.querySelector('#partyHud,#courtPad'),'leaked '+id)
      return row
    }
    async function art(){
      if(!renderer){
        await prepareAvatar()
        kit.hero=student(scene,0xfff9ea,0x244357,true)
        renderer=new T.WebGLRenderer({canvas:document.querySelector('#scene'),preserveDrawingBuffer:true,antialias:true})
        renderer.setSize(innerWidth,innerHeight,false)
      }
      renderer.render(scene,camera)
      const gl=renderer.getContext(),rgba=new Uint8Array(innerWidth*innerHeight*4)
      gl.readPixels(0,0,innerWidth,innerHeight,gl.RGBA,gl.UNSIGNED_BYTE,rgba)
      let colors=new Set(),hash=0
      for(let i=0;i<rgba.length;i+=64){const rgb=rgba[i]*65536+rgba[i+1]*256+rgba[i+2];colors.add(rgb);hash=(hash*31+rgb)|0}
      return {colors:colors.size,hash,calls:renderer.info.render.calls}
    }
    const step=(n=1)=>{for(let i=0;i<n;i++)session?.update(i*.05,.05)}
    const stage=()=>party.current.session.stage
    const end=(bots=true)=>{
      const S=stage()
      if(bots)light(S)
      else for(const a of S.actors)a.person={root:new T.Group(),animate(){},fall(){}}
      for(let i=0;i<5000&&S.phase!=='over';i++)step()
      check(S.phase==='over','cup stalled')
      return {id:party.current.game.id,index:party.current.config.options.cup?.index,xp:party.current.xp,awards:xp.length,
        order:S.ranking.map(a=>a.id),points:party.current.cupResult?.next.points}
    }
    const singleAward=()=>{
      const calls=[],done={result(win,completed){calls.push([win,completed]);return 'receipt'},xp:0}
      const round={game:games.find(g=>g.id==='race-ring'),config:{options:{},authority:id,selfId:id,players:[{id}]}}
      roundUI(round,journal(memory),done,()=>{})
      done.result(0,false);done.result(1);done.tour.record([id],123)
      check(JSON.stringify(calls)==='[[0,false]]'&&!memory.has('party:race-ring:played'),'incomplete round awarded')
    }
    window.qa={party,stage,step,finish,end,arena,art,light,xp,money,memory,sent,receive,events,singleAward,progress,
      get active(){return !!session},get id(){return party.current?.game.id}}
  }
  const capture=async(p,label)=>{
    const file=label+'.png'
    await p.screenshot({path:join(out,file)})
    report.screens.push(file)
  }
  try{
    console.log('Evidence',out)
    const p=await pageFor()
    await p.evaluate(()=>qa.singleAward())
    const ids=await p.evaluate(()=>modules.cupGames)
    for(const level of ['easy','normal','hard']){
      for(const id of ids){
        const opts={id,level,n:4,seed:71}
        const row=await p.evaluate(o=>qa.arena(o),opts)
        if(level==='normal')assert.deepEqual(await p.evaluate(o=>qa.arena(o),opts),row)
        report.arenas.push(row)
      }
      console.log(level,ids.length,'AI arenas completed from countdown')
    }
    await p.close()
    await exercise({pageFor,capture,report})
    assert.deepEqual(errors,[])
    report.passed=true
  }catch(error){report.failure=error.stack;throw error}
  finally{await browser.close();writeFileSync(join(out,'results.json'),JSON.stringify(report,null,2)+'\n')}
}

async function exercise({pageFor,capture,report}){
  for(const mobile of [false,true]){
    const page=await pageFor(mobile),label=mobile?'touch':'desktop'
    const tap=s=>mobile?page.tap(s):page.click(s)
    await page.evaluate(()=>qa.party.open())
    assert.equal(await page.locator('.pl-card').count(),28)
    assert.equal(await page.locator('.tour-star').count(),27)
    assert.equal(await page.locator('[data-game=shootout] .tour-meta').count(),0)
    await capture(page,label+'-lobby')
    await tap('[data-game=colors] .tour-star');await tap('[data-filter=favorites]')
    assert.deepEqual(await page.locator('.pl-card').evaluateAll(rows=>rows.map(r=>r.dataset.game)),['colors'])
    await page.evaluate(()=>qa.art());await tap('.tour-random')
    assert.equal(await page.evaluate(()=>qa.id),'colors')
    await page.evaluate(()=>{qa.step(2);return qa.art()});await capture(page,label+'-tutorial')
    await tap('.tour-guide button:first-child');await page.evaluate(()=>qa.step(85))
    const before=await page.evaluate(()=>qa.art());assert(before.colors>45&&before.calls>20,JSON.stringify(before))
    await tap('.tour-help')
    assert(await page.evaluate(()=>{const t=qa.stage().time;qa.step(10);return qa.stage().time===t}))
    await tap('.tour-guide button:first-child');await page.evaluate(()=>qa.step(18))
    const after=await page.evaluate(()=>qa.art());assert.notEqual(before.hash,after.hash)
    await capture(page,label+'-play');report[label]={before,after}
    const completed=await page.evaluate(()=>qa.end(false));assert.equal(completed.xp,15);assert.equal(completed.awards,1)
    await page.locator('.tour-result button.main').waitFor({state:'visible'})
    await capture(page,label+'-result');await tap('.tour-result button.main')
    assert(await page.evaluate(()=>qa.id==='colors'&&qa.stage().phase==='intro'&&qa.xp.length===1&&document.querySelector('.tour-guide').hidden))
    await tap('.pt-exit');await page.evaluate(()=>qa.party.open());await tap('[data-filter=recent]')
    assert.equal(await page.locator('.pl-card').first().getAttribute('data-game'),'colors')
    await tap('[data-filter=all]')
    await tap('[data-game=rps] button:not(.tour-star)')
    await tap('#partyTable .tour-guide button:first-child')
    await page.evaluate(()=>qa.step(2))
    const remaining=await page.locator('.tb-time').textContent()
    await tap('.tb-help');await page.evaluate(()=>qa.step(24))
    assert.equal(await page.locator('.tb-time').textContent(),remaining)
    await tap('.tour-guide button:first-child')
    await page.getByRole('button',{name:'提示',exact:true}).click()
    await capture(page,label+'-table')
    await page.evaluate(()=>{
      for(let t=0;t<16000&&qa.stage().phase!=='over';t++){
        const action=document.querySelector('.tb-actions .hand:not(:disabled)')
        if(action)action.click()
        qa.step()
      }
    })
    assert.equal(await page.evaluate(()=>qa.stage().phase),'over')
    await page.locator('.tour-result button.main').waitFor({state:'visible'})
    assert.equal(await page.evaluate(()=>qa.xp.length),2)
    await tap('.tour-result .tour-action')
    assert(await page.evaluate(()=>qa.id!=='rps'&&qa.id!=='shootout'&&qa.xp.length===2))
    await page.evaluate(()=>qa.finish())
    await page.evaluate(()=>qa.party.solo('hex'))
    await page.evaluate(()=>{qa.step(80);qa.stage().out(qa.stage().self,'test');qa.step(3)})
    const target=await page.locator('#partyHud header small').textContent()
    await tap('.tour-watch');await page.evaluate(()=>qa.step())
    assert.notEqual(await page.locator('#partyHud header small').textContent(),target)
    await tap('.tour-speed')
    assert(await page.evaluate(()=>{const t=qa.stage().time;qa.step();return Math.abs(qa.stage().time-t-.2)<1e-6}))
    await page.evaluate(()=>qa.finish())
    if(mobile){
      await page.evaluate(()=>qa.party.open())
      await page.selectOption('[aria-label="派对杯赛程"]','5')
      await page.selectOption('[aria-label="AI 难度"]','hard')
      await tap('.tour-begin');report.soloCup=[]
      for(let i=0;i<5;i++){
        const stage=await page.evaluate(()=>qa.end())
        assert.equal(stage.index,i);assert.equal(stage.awards,i+3)
        assert.equal(stage.xp,i<3?15:3.75)
        report.soloCup.push(stage)
        if(i<4)await page.evaluate(()=>document.querySelector('.tour-result button.main').click())
      }
      assert.equal(new Set(report.soloCup.map(r=>r.id)).size,5)
      await page.locator('.tour-podium').waitFor({state:'visible'})
      await capture(page,'touch-podium')
      assert.equal(await page.evaluate(()=>qa.progress.xp),82.5)
      assert(await page.evaluate(()=>[...qa.memory].every(([k,v])=>!k.startsWith('party:')||Number.isFinite(v))))
    }
    await page.close()
  }
  const sport=await pageFor(true)
  await sport.clock.install({time:new Date('2026-12-30T12:00:00Z')})
  report.sports=[]
  for(const id of await sport.evaluate(()=>modules.games.filter(g=>g.contest).map(g=>g.id))){
    await sport.evaluate(id=>qa.party.solo(id),id)
    await sport.tap('#contestHud .tour-guide button:first-child')
    await sport.clock.fastForward(4000)
    if(!report.sports.length){
      await sport.tap('#contestHud .tour-help')
      const time=await sport.locator('#contestHud header span').textContent()
      await sport.clock.fastForward(9000)
      assert.equal(await sport.locator('#contestHud header span').textContent(),time)
      await sport.tap('#contestHud .tour-guide button:first-child')
    }
    await sport.evaluate(()=>qa.stage().versus.report({score:500,text:'500 分',done:true}))
    await sport.clock.fastForward(80000)
    const event=await sport.evaluate(()=>({phase:qa.stage().phase,rows:qa.stage().rows.map(p=>[p.id,p.score,p.done]),
      xp:qa.party.current.xp,totalCalls:qa.xp.length,label:document.querySelector('#contestResult .tour-xp')?.textContent}))
    assert(await sport.locator('#contestHud header span').evaluate(e=>e.scrollWidth<=e.clientWidth+1&&
      e.getBoundingClientRect().right<=e.closest('header').getBoundingClientRect().right+1),id+' clock overflow')
    assert.equal(event.phase,'over',id);assert(event.rows.every(r=>r[2]),id)
    assert.equal(event.totalCalls,report.sports.length+1);assert.equal(event.label,`本局声望 +${event.xp}`)
    report.sports.push({id,...event})
    if(report.sports.length===1)await capture(sport,'touch-pk')
    await sport.evaluate(()=>{qa.stage().close();qa.finish()})
  }
  await sport.evaluate(()=>qa.party.solo('pk-sprint'));await sport.clock.fastForward(65000)
  assert.deepEqual(await sport.evaluate(()=>[qa.stage().phase,qa.xp.length,qa.progress.xp]),['over',7,82.5])
  await sport.evaluate(()=>{qa.stage().close();qa.finish()})
  report.roadAdapter=await sport.evaluate(()=>{
    const tests=[]
    for(const game of modules.games.filter(g=>g.race)){
      qa.party.solo(game.id)
      const api=window.testRoad,root=document.createElement('section'),buttons=document.createElement('div')
      root.append(buttons);api.start(()=>api.stop());api.tick(4)
      document.querySelector('.tour-road .tour-help').click()
      if(!api.tick(.1))throw Error('road review did not pause')
      document.querySelector('.tour-road .tour-guide button').click()
      if(api.tick(.1))throw Error('road review did not resume')
      api.stop()
      const finish={place:2,seconds:58.24,xp:12,root,buttons}
      api.result(finish);api.result(finish)
      if(root.querySelectorAll('.tour-report').length!==1||qa.memory.get('party:'+game.id+':played')!==1)throw Error('Duplicate road result')
      tests.push({id:game.id,summary:root.textContent})
    }
    if(qa.xp.length!==7)throw Error('Road UI must not issue XP')
    return tests
  })
  await sport.close()
  const host=await pageFor(false,'host','guest'),guest=await pageFor(false,'guest','host')
  const drain=p=>p.evaluate(()=>qa.sent.splice(0))
  const deliver=(p,packets)=>p.evaluate(batch=>{for(const item of batch)qa.receive(item)},packets)
  const send=async(a,b)=>deliver(b,await drain(a))
  await guest.evaluate(()=>qa.party.open());assert(await guest.isDisabled('.tour-begin'));await guest.click('.pl-close')
  await host.evaluate(()=>qa.party.open());await host.click('.tour-begin');await send(host,guest)
  await guest.getByRole('button',{name:'加入',exact:true}).click();await send(guest,host)
  const initial=await drain(host),bad=structuredClone(initial)
  bad.find(m=>m.data.t==='start').data.config.options.cup.order[1]='shootout'
  await deliver(guest,bad);assert.equal(await guest.evaluate(()=>qa.active),false)
  await deliver(guest,initial);report.dualCup=[]
  for(let i=0;i<3;i++){
    const meta=await host.evaluate(()=>qa.party.current.config.options.cup)
    assert.deepEqual(await guest.evaluate(()=>qa.party.current.config.options.cup),meta)
    assert.equal(meta.index,i)
    await guest.evaluate(()=>qa.step(72))
    const a=await host.evaluate(()=>qa.end(false))
    const messages=await drain(host),final=messages.find(m=>m.data.ev?.e==='end')
    assert(final,'host did not send a result')
    await deliver(guest,[...messages,final])
    const b=await guest.evaluate(()=>({id:qa.id,points:qa.party.current.cupResult?.next.points,order:qa.stage().ranking?.map(a=>a.id),
      xp:qa.party.current.xp,index:qa.party.current.config.options.cup.index,awards:qa.xp.length}))
    assert.deepEqual(b,a);assert.equal(a.awards,i+1);assert.equal(a.xp,15)
    assert(await guest.isDisabled('.tour-result button.main'));report.dualCup.push(a)
    if(i<2){
      await host.evaluate(()=>document.querySelector('.tour-result button.main').click())
      const packets=await drain(host),forged=structuredClone(packets)
      forged.find(m=>m.data.t==='start').data.config.options.cup.points[0]++
      await deliver(guest,forged);assert.equal(await guest.evaluate(()=>qa.party.current.config.options.cup.index),i)
      await deliver(guest,packets)
    }
  }
  for(const p of [host,guest]){
    assert.equal(await p.locator('.tour-podium>span').count(),4)
    assert.equal(await p.evaluate(()=>qa.progress.xp),45)
    await p.evaluate(()=>qa.finish())
  }
  await host.evaluate(()=>qa.party.open('bomb'))
  await host.selectOption('[data-game=bomb] [name=seats]','2')
  await host.selectOption('[data-game=bomb] [name=stake]','10')
  await host.locator('[data-game=bomb]').getByRole('button',{name:/邀请好友/}).click()
  await host.getByRole('button',{name:'同意 10 游戏币并邀请'}).click();await send(host,guest)
  await guest.getByRole('button',{name:'同意 10 游戏币并加入'}).click();await send(guest,host);await send(host,guest)
  await guest.evaluate(()=>qa.step(72));await host.evaluate(()=>qa.end(false));await send(host,guest)
  for(const p of [host,guest]){
    assert.deepEqual(await p.evaluate(()=>[qa.party.current.xp,qa.progress.xp,qa.xp.length]),[0,45,4])
    assert.equal(await p.locator('.tour-xp').textContent(),'本局声望 +0')
    await p.close()
  }
  report.wagerXP=0
  console.log('PASS desktop, touch, pause, spectating, 5-round solo and 3-round dual cups, duplicate events and wager XP')
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await run()
