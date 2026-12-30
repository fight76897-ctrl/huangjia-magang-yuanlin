import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {build} from 'vite'
import {viteSingleFile} from 'vite-plugin-singlefile'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'
import {compressModels} from '../../tools/build/offline-game.mjs'
import {backupKey,parseSave} from '../../src/gameplay/settings/save-data.js'

export async function play(plugins=[],out='local/test-output/phase3-saves'){
  mkdirSync(out,{recursive:true})
  const probe={name:'save-lifecycle',enforce:'pre',transform(code,id){
    if(!id.endsWith('/src/core/main.js'))return
    assert(code.includes('openStop(firstStop)'))
    return code.replace('openStop(firstStop)',`state.timeScale=0;state.autoQuality=false;memory.set('phone:hello',true)
      window.saves={state,quests,garage,renderer,get pitch(){return pitch},get yaw(){return state.yaw}}
      openStop(firstStop)`)
  }}
  const built=await build({configFile:false,publicDir:false,cacheDir:out+'/vite',plugins:[...plugins,probe,viteSingleFile()],logLevel:'error',
    build:{write:false,outDir:out,emptyOutDir:false}})
  const html=compressModels(built.output.find(f=>f.fileName==='index.html').source),url='https://saves.test/'
  const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',downloadsPath:out+'/downloads',args:['--enable-unsafe-swiftshader']})
  const report=[]
  try{
    for(const touch of [true,false]){
      const device=touch?'touch':'desktop',errors=[],result={device,errors};report.push(result)
      const ctx=await browser.newContext({offline:true,hasTouch:touch,isMobile:touch,acceptDownloads:true,deviceScaleFactor:1,
        viewport:touch?{width:390,height:844}:{width:1280,height:800}})
      await ctx.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:html}):r.abort())
      await ctx.addInitScript(()=>{
        window.tapEvents=[]
        for(const type of ['pointerdown','pointerup','pointercancel','touchend','click'])addEventListener(type,e=>{
          tapEvents.push([type,e.pointerId,e.target.closest?.('button')?.id??e.target.id,e.clientX,e.clientY,Math.round(performance.now())]);if(tapEvents.length>16)tapEvents.shift()
        },true)
        if(location.hostname!=='saves.test'||sessionStorage.testSeed)return
        sessionStorage.testSeed='1'
        localStorage.setItem('other-site','not a game key')
        localStorage.setItem('smu.freeThrows.best5','2')
        localStorage.setItem('smu:sound-enabled:1','off')
        localStorage.setItem('smu:encounters:v2',JSON.stringify([['rep:xp',2310],['vehicle:durability:car',67],['base:room',303],['phone:hello',true]]))
        localStorage.setItem('smu:gear:1',JSON.stringify({count:{nitro:6},bodies:{suv:true},body:'suv',wraps:{3:true},wrap:{car:3,scooter:0}}))
        localStorage.setItem('smu:commerce:v1',JSON.stringify({cash:245,bank:1301,card:61,bag:{},carts:{},history:[]}))
        localStorage.setItem('smu:diary:1',JSON.stringify([{title:'测试',text:'第一行\n第二行 <b>原样保留</b>'}]))
        localStorage.setItem('smu:desk:maps:2','读书卡片')
        localStorage.setItem('smu:future:1','unknown raw value')
      })
      const p=await ctx.newPage(),click=selector=>touch?p.tap(selector):p.click(selector)
      p.setDefaultTimeout(20000)
      p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
      p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,500))})
      const ready=async()=>{
        await p.waitForSelector('#load[hidden]',{state:'attached',timeout:90000})
        await p.waitForFunction(()=>window.saves?.renderer.info.render.calls>0&&!saves.state.paused)
      }
      const show=async()=>{
        if(touch)await click('#pause');else await p.keyboard.press('Escape')
        await p.waitForSelector('#saveSettings',{timeout:4000});await click('#saveSettings');await p.waitForSelector('#mgc-saves')
      }
      const progress=()=>p.evaluate(()=>{
        const {state,quests,garage}=saves
        return {xp:state.progress.xp,level:state.progress.level,durability:state.memory.get('vehicle:durability:car'),room:state.memory.get('base:room'),
          wallet:quests.account.total(),style:quests.gear.data.style,nitro:quests.gear.count('nitro'),prefs:state.controls,
          diary:localStorage.getItem('smu:diary:1'),notes:localStorage.getItem('smu:desk:maps:2'),future:localStorage.getItem('smu:future:1'),
          parking:[...garage.parked.values()].map(v=>[v.id,v.x,v.z,v.yaw])}
      })
      const snapshot=()=>p.evaluate(()=>Object.entries(localStorage).sort(([a],[b])=>a.localeCompare(b)))
      const take=async title=>{
        const check=await p.evaluate(()=>{
          const d=document.querySelector('#overlay'),rect=d.getBoundingClientRect()
          const errors=[...d.querySelectorAll('button,label,output,h2,h3')].filter(b=>b.clientWidth&&b.scrollWidth>b.clientWidth+2).map(b=>b.id||b.tagName)
          if(rect.left<0||rect.right>innerWidth+1||d.scrollWidth>d.clientWidth+1)errors.push('dialog width')
          return errors
        })
        assert.deepEqual(check,[],title)
        const image=PNG.sync.read(await p.screenshot({path:`${out}/${device}-${title}.png`,animations:'disabled'}))
        let colors=new Set();for(let i=0;i<image.data.length;i+=212)colors.add(image.data.readUInt32BE(i))
        assert(colors.size>120,title+' blank')
      }
      const upload=async raw=>{
        const choice=p.waitForEvent('filechooser');await click('#mgc-import')
        await (await choice).setFiles({name:'自动测试.json',mimeType:'application/json',buffer:Buffer.from(raw)})
      }
      const confirm=async()=>{
        const nav=p.waitForEvent('framenavigated',{predicate:f=>f===p.mainFrame(),timeout:30000});await click('#mgc-confirm');await nav;await ready()
      }
      try{
        await p.goto(url+'#parking');await ready();await show()
        for(const [id,n] of [['mouse',145],['touch',65]]){
          await p.locator('#mgc-'+id).fill(''+n)
        }
        await click('#mgc-invertY');await take('settings')
        if(touch){
          await p.setViewportSize({width:844,height:390});await take('landscape');await p.setViewportSize({width:390,height:844})
          await p.waitForFunction(()=>innerWidth===390&&innerHeight===844)
        }
        await click('#close');await p.waitForFunction(()=>!saves.state.paused)
        const pose=()=>p.evaluate(()=>[saves.yaw,saves.pitch]),initial=await pose()
        if(touch){
          const cdp=await ctx.newCDPSession(p)
          for(const [type,x,y] of [['touchStart',160,300],['touchMove',200,330],['touchEnd',200,330]]){
            await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y,id:0}]})
            await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())))
          }
          await cdp.detach()
        }else{await p.mouse.move(580,350);await p.mouse.down();await p.mouse.move(620,380);await p.mouse.up()}
        const final=await pose(),rate=touch?.0072*.65:.0051*1.45
        result.delta=final.map((v,i)=>v-initial[i])
        assert(Math.abs(result.delta[0]-40*rate)<.0001&&Math.abs(result.delta[1]+30*rate*.75)<.0001,JSON.stringify(result.delta))
        const frame=await p.evaluate(()=>saves.renderer.info.render.frame)
        await p.waitForFunction(n=>saves.renderer.info.render.frame>n+4,frame)
        // A deliberately different saved slot detects stale pagehide writes from the old garage.
        await p.evaluate(()=>localStorage.setItem('smu:parking:2',JSON.stringify([['car',218,-75,.54]])))
        await show();const before=await progress(),download=p.waitForEvent('download');await click('#mgc-export')
        const file=await download;assert.match(file.suggestedFilename(),/^MGCollege-save-.*\.json$/)
        const raw=readFileSync(await file.path(),'utf8'),entries=parseSave(raw).entries
        result.keys=entries.map(([k])=>k);assert(!result.keys.includes(backupKey));assert(!raw.includes('not a game key'))
        const untouched=await snapshot()
        for(const [bad,expected] of [['{','格式'],[raw.replace('unknown raw value','corruption'),'校验失败']]){
          await upload(bad);await p.waitForFunction(word=>document.querySelector('#mgc-message').textContent.includes(word),expected)
          assert.deepEqual(await snapshot(),untouched);assert(!await p.locator('#mgc-confirm').count())
        }
        await take('bad')
        await p.evaluate(()=>{
          if(location.hostname!=='saves.test')throw Error('Not in the isolated test')
          for(const k of Object.keys(localStorage))if(k.startsWith('smu:'))localStorage.removeItem(k)
        })
        const empty=await snapshot();assert(!empty.some(([k])=>k.startsWith('smu:')))
        await upload(raw);await p.waitForSelector('#mgc-review');assert.deepEqual(await snapshot(),empty)
        await take('confirm');await click('#mgc-cancel');assert.deepEqual(await snapshot(),empty)
        await upload(raw);await p.waitForSelector('#mgc-review');await confirm()
        const after=await progress();assert.deepEqual(after,{...before,parking:[['car',218,-75,.54]]})
        const restored=await snapshot();assert.deepEqual(restored.filter(([k])=>!k.startsWith('smu:')&&k!==backupKey),empty)
        assert.deepEqual(parseSave(new Map(restored).get(backupKey),{backup:true}).entries,[])
        for(const [k,value] of entries)assert.equal(new Map(restored).get(k),value,'Raw value drift: '+k)
        result.restored=after
        await show();await click('#mgc-reset');assert.deepEqual((await progress()).prefs,{mouse:100,touch:100,invertY:false})
        await upload(raw);await p.waitForSelector('#mgc-review');await confirm()
        await show();await take('backup')
        const copy=p.waitForEvent('download');await click('#mgc-export-copy')
        const copyData=parseSave(readFileSync(await (await copy).path(),'utf8'))
        assert(!copyData.entries.some(([k])=>k===backupKey));assert.equal(JSON.parse(new Map(copyData.entries).get('smu:controls:1')).mouse,100)
        await click('#mgc-revert');await p.waitForSelector('#mgc-review');await confirm()
        const prior=await progress();assert.deepEqual(prior,{...after,prefs:{mouse:100,touch:100,invertY:false}})
        result.backupRestored=true;assert.deepEqual(errors,[]);console.log(device,entries.length,'keys, real download, bad file, cancel, clear/import/reload, backup, restore, camera deltas',result.delta)
      }catch(e){await p.screenshot({path:`${out}/${device}-failure.png`});console.error((await p.locator('body').innerText()).slice(-400));console.error(await p.evaluate(()=>tapEvents));throw e}
      finally{await ctx.close()}
    }
  }finally{writeFileSync(out+'/play.json',JSON.stringify(report,null,2));await browser.close()}
}
if(import.meta.url===pathToFileURL(process.argv[1]??'').href)await play()
