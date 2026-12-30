import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {cpus,totalmem,platform,release} from 'node:os'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'
import {pressHud} from '../presentation/hud-helper.mjs'
import {bank} from '../../src/gameplay/shopping/commerce-catalog.js'
import {saveKey} from '../../src/gameplay/economy/commerce-wallet.js'
import {demand,district} from '../../src/actors/npc/crowds-routes.js'

const file=process.env.NPC_HTML||'dist/index.html'
const out=process.env.NPC_OUTPUT||`local/test-output/npc-qa/offline/${new Date().toISOString().replace(/[:.]/g,'-')}`
mkdirSync(out,{recursive:true})
const sha=data=>createHash('sha256').update(data).digest('hex')
const html=readFileSync(file,'utf8'),bytes=Buffer.byteLength(html)
const assets=[...html.matchAll(/data:application\/gzip;base64,([A-Za-z0-9+/=]+)/g)].map(m=>sha(gunzipSync(Buffer.from(m[1],'base64'))))
const source=process.env.NPC_SOURCE||'src/actors/assets'
const model=sha(readFileSync(join(source,'hero-toon.glb')))
const report={file,sha256:sha(html),bytes,source,model,assets,host:{os:platform()+' '+release(),cpu:cpus()[0].model,ramGiB:totalmem()/2**30},runs:[]}
assert(bytes<100_000_000,'Single-file release must be smaller than 100 MB')
for(const name of ['hero-toon','herd','felines'])assert(assets.includes(sha(readFileSync(join(source,name+'.glb')))),`Embedded ${name} differs from source`)

// Wrap only the live loop call, preserving the boot guard and subsequent warm-up.
const tail=html.slice(html.lastIndexOf('powerPreference:'))
const hooks=[...tail.matchAll(/([\w$]+)\.setAnimationLoop\((?!null\))[\w$]+\)/g)]
const context=tail.match(/([\w$]+)=[\w$]+\(\{state:([\w$]+),renderer:([\w$]+),scene:([\w$]+),camera:([\w$]+),hero:([\w$]+),world:([\w$]+),clear:[\w$]+,travel:([\w$]+),sites:([\w$]+)(?:,launch:[\w$]+\.launch)?\}\)/)
const actors=tail.match(/npcs:\(\)=>\[\.\.\.([\w$]+)\.people,([\w$]+)\.group/)
const shadows=tail.match(/([\w$]+)=[\w$]+\(\{renderer:[\w$]+,scene:[\w$]+,state:[\w$]+,hero:[\w$]+,floorAt:/)?.[1]
const enter=tail.match(/overview:\(\)=>[\w$]+\.open\(\),resize:[\w$]+,enter:([\w$]+)/)?.[1]
assert(hooks.length===1&&context&&actors&&shadows&&enter,'Release probe no longer matches the entry point')
const [hook]=hooks
assert.equal(hook[1],context[3],'Animation loop must belong to the game renderer')
const keys=['aerial','state','renderer','scene','camera','hero','world','travel','sites']
const refs=keys.map((k,i)=>`${k}:${context[i+1]}`).join(',')
const instrumentation=`window.qa={${refs},named:${actors[1]},students:${actors[2]},shadows:${shadows},enter:${enter}}`
const probe=pathToFileURL(file).href+'?npc-probe'
const idx=html.length-tail.length+hook.index
const body=html.slice(0,idx)+`(${instrumentation},${hook[0]})`+html.slice(idx+hook[0].length)
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader','--enable-precise-memory-info']})
report.browser=browser.version()
const record=()=>writeFileSync(`${out}/regression-D.json`,JSON.stringify(report,null,2)+'\n')
async function run(width,height){
  const mobile=width<500,errors=[],mode=mobile?'touch-viewport':'desktop'
  const result={mode,width,height,errors,shots:[],density:[],passed:false};report.runs.push(result)
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,hasTouch:mobile,offline:true})
  page.setDefaultTimeout(45000)
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text().slice(0,500));console.error(errors.at(-1))}})
  page.on('request',r=>{if(/^(https?|wss?):/.test(r.url()))errors.push(r.url())})
  const press=pressHud(page,mobile),closed=()=>page.waitForSelector('#overlay',{state:'hidden'})
  const tick=(n=2)=>page.evaluate(async n=>{while(n-->0)await new Promise(requestAnimationFrame)},n)
  async function ready(){
    await page.waitForSelector('#load[hidden]',{state:'attached',timeout:120000})
    assert.equal(await page.evaluate(()=>navigator.onLine),false)
    assert.deepEqual(errors,[])
  }
  async function loadProbe(reload=false){
    // Each navigation gets one in-memory file: response. The original page is never intercepted.
    await page.route(url=>url.href===probe,r=>r.fulfill({contentType:'text/html; charset=utf-8',body}),{times:1})
    if(reload)await page.reload({timeout:120000})
    else await page.goto(probe+'#guard',{timeout:120000})
    await ready();await page.waitForFunction(()=>!!window.qa)
  }
  async function shot(name){
    await tick()
    const path=`${mode}-${name}.png`,png=PNG.sync.read(await page.screenshot({path:`${out}/${path}`}))
    const colors=new Set()
    for(let i=0;i<png.data.length;i+=428)colors.add(png.data.readUInt32BE(i))
    assert(colors.size>120,name+' blank')
    result.shots.push(path);assert.deepEqual(errors,[]);record()
  }
  async function go(x,z,hour=10){
    await page.evaluate(({x,z,hour})=>{
      const {state,travel}=qa
      Object.assign(state,{hour,timeScale:0,syncClock:false,autoQuality:false,quiet:false,quality:2,crowdDensity:1,curfew:false})
      travel({x,z,yaw:0})
    },{x,z,hour});await tick(3)
  }
  try{
    // First exercise the unmodified release and persist a complete wardrobe.
    await page.goto(pathToFileURL(file).href+'#guard',{timeout:120000});await ready()
    await press('#college');await press(mobile?'#gender1':'#gender0');await press('#characterLook')
    assert.equal(await page.locator('#fit-hair option').count(),6)
    for(const [key,value] of [['hair',5],['layer',3],['bag',1],['shoe',2]])await page.selectOption('#fit-'+key,String(value))
    await press('#fit-store');await shot('wardrobe');await press('#fit-apply');await closed()
    await page.reload({timeout:120000});await ready();await press('#college');await press('#characterLook')
    const values=()=>page.evaluate(()=>Object.fromEntries(['hair','layer','bag','shoe'].map(k=>[k,+document.getElementById('fit-'+k).value])))
    result.saved=await values();assert.deepEqual(result.saved,{hair:5,layer:3,bag:1,shoe:2})
    await press('#fit-reset');await press('#fit-load');assert.deepEqual(await values(),result.saved)
    await press('#fit-apply');await closed()
    console.log(mode,'release wardrobe saved, reloaded and restored')
    await loadProbe()
    await go(10.3,21.24)
    await page.waitForFunction(()=>qa.state.near?.label.includes('王叔'))
    await press('#interact');await press('#named-hello');await shot('resident')
    assert.equal(await page.evaluate(()=>qa.state.memory.get('named:wang:hello')),1)
    await press('#close');await closed()
    await go(60,-239,8)
    for(const hour of [8,21,2]){
      // A clock change and the next crowd update occur on different frames.
      const expected=demand(district(60,-239),hour,2,0,1)
      await page.evaluate(hour=>qa.state.hour=hour,hour)
      await page.waitForFunction(({hour,expected})=>qa.state.hour===hour&&qa.students.stats.target===expected&&
        qa.students.stats.visible===expected&&qa.students.people.every(p=>!p.root.visible||!p.leaving&&p.alpha===1),{hour,expected})
      const data=await page.evaluate(()=>({hour:qa.state.hour,...qa.students.stats,shadows:{...qa.shadows.stats},
        camera:qa.camera.position.toArray(),position:qa.state.pos.toArray()}))
      assert.equal(data.visible,expected)
      result.density.push(data);await shot('hour-'+hour)
      assert(data.shadows.players>0&&data.shadows.skins>0)
    }
    const [morning,evening,night]=result.density
    assert(morning.nearby>evening.nearby&&evening.nearby>night.nearby)
    await go(10.3,21.24,10);await tick(12)
    result.performance=await page.evaluate(async()=>{
      const r=qa.renderer,gl=r.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info')
      const times=[],calls=[],triangles=[],mean=arr=>arr.reduce((a,b)=>a+b,0)/arr.length
      for(let i=0;i<=120;i++){
        times.push(await new Promise(requestAnimationFrame));calls.push(r.info.render.calls);triangles.push(r.info.render.triangles)
      }
      const ms=times.slice(1).map((v,i)=>v-times[i]).sort((a,b)=>a-b)
      return {frames:ms.length,meanMs:mean(ms),fps:1000/mean(ms),p95Ms:ms[Math.ceil(.95*ms.length)-1],calls:mean(calls),triangles:mean(triangles),
        gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):null,buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],quality:qa.state.quality,
        heapMiB:performance.memory?.usedJSHeapSize/1048576,...r.info.memory,glError:gl.getError()}
    })
    assert.equal(result.performance.glError,0);console.log(mode,'fps',result.performance.fps)
    await page.evaluate(()=>location.hash='auntie');await page.waitForFunction(()=>qa.state.inside?.shop)
    await page.evaluate(()=>{qa.state.pos.set(0,0,.36)})
    await page.keyboard.down('w')
    try{await page.waitForFunction(()=>qa.state.pos.z<-.45);await tick(12)}finally{await page.keyboard.up('w')}
    await tick(4)
    result.counter=await page.evaluate(()=>{
      const root=qa.state.inside.scene.getObjectByName('Shopkeeper'),skins=[]
      root.traverseVisible(o=>{if(o.isSkinnedMesh&&o.castShadow&&o.receiveShadow)skins.push(o.name)})
      return {playerZ:qa.state.pos.z,position:root.position.toArray(),skins,badge:!!root.getObjectByName('NameBadge')}
    })
    assert(result.counter.playerZ>=-.66&&result.counter.playerZ<-.4&&result.counter.badge)
    assert.deepEqual(result.counter.position,[0,0,-2.14]);assert(result.counter.skins.includes('FaceF'))
    await shot('shop');await press('#roomTools')
    await page.locator('#modal button').filter({hasText:'方便食品'}).first().click()
    await press('#cm-take');await press('#add-fish');await press('#cm-go');await closed()
    await press('#roomTools');await page.locator('#modal button').filter({hasText:'收银台'}).first().click()
    await press('#cm-next');await press('#pay-bank');await shot('receipt')
    const wallet=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),saveKey)
    const purchase=await wallet();assert.equal(purchase.bag.fish,1);assert(purchase.bank<2000)
    await press('#close');await closed()
    await page.evaluate(bank=>qa.enter(qa.sites[24],bank),bank);await tick(3)
    await press('#roomTools');await page.locator('#modal button').filter({hasText:'ATM · 取款'}).first().click()
    await press('[data-amount="500"]');await shot('bank');await press('#cm-submit');await closed()
    const after=await wallet();assert.equal(after.cash,purchase.cash+500);assert.equal(after.bank,purchase.bank-500)
    result.wallet={cash:after.cash,bank:after.bank,fish:after.bag.fish}
    await go(22.3,-82.3);await press('#overview');await page.waitForFunction(()=>qa.state.aerial&&qa.aerial.active)
    await page.waitForFunction(()=>qa.camera.position.y>100);await tick(12);await shot('aerial')
    await page.keyboard.press('Escape');await page.waitForFunction(()=>!qa.state.aerial)
    const start=await page.evaluate(()=>qa.state.pos.z)
    await page.keyboard.down('w')
    try{await page.waitForFunction(z=>qa.state.pos.z<z-1,start)}finally{await page.keyboard.up('w')}
    result.distance=start-await page.evaluate(()=>qa.state.pos.z);await shot('roam')
    await loadProbe(true);assert.deepEqual(await wallet(),after)
    assert.equal(await page.evaluate(()=>qa.state.memory.get('named:wang:hello')),1)
    result.passed=true;console.log(mode,'offline regression D passed')
  }catch(error){
    result.failure=error.message;await page.screenshot({path:`${out}/${mode}-failure.png`}).catch(()=>{});throw error
  }finally{record();await page.close()}
}
try{
  for(const [w,h] of [[1280,720],[390,844]])if(!process.env.NPC_WIDTH||+process.env.NPC_WIDTH===w)await run(w,h)
}finally{await browser.close()}
