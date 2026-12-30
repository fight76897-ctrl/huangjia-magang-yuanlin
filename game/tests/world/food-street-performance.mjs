// From game/: node tests/world/food-street-performance.mjs [--clock=compare] [--backend=default] [--view=desktop]
import assert from 'node:assert/strict'
import {existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync} from 'node:fs'
import {join, relative, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'
import {PNG} from 'pngjs'
import {compressModels, sha256} from '../../tools/build/offline-game.mjs'

const {values:options}=parseArgs({options:{
  clock:{type:'string',default:'native'},backend:{type:'string',default:'swiftshader'},
  view:{type:'string',default:'both'},live:{type:'boolean',default:false}
}})
assert(['native','legacy','restored','compare'].includes(options.clock))
assert(['default','swiftshader'].includes(options.backend))
assert(['both','desktop','mobile'].includes(options.view))
assert(!options.live||options.clock==='native','Live sampling requires the native clock')
const root=realpathSync('.')
assert.equal(root,realpathSync(fileURLToPath(new URL('../../',import.meta.url))),'Run from game/')
function directory(path){
  if(!existsSync(path))mkdirSync(path)
  assert.equal(realpathSync(path),resolve(path),'Unexpected output link: '+path)
  return resolve(path)
}
for(const dir of ['local','local/temp','local/test-output'])directory(dir)
const tmp=directory('local/temp/phase3-food'),base=directory('local/test-output/phase3-food')
const dest=directory(join(base,new Date().toISOString().replace(/[:.]/g,'-')))
for(const k of ['TEMP','TMP','TMPDIR'])process.env[k]=tmp
const write=(file,data)=>writeFileSync(join(dest,file),data,{flag:'wx'})
const json=(file,data)=>write(file+'.json',JSON.stringify(data,null,2)+'\n')
console.log(relative(root,dest))

const fixture={id:24,room:'二楼小吃街',floor:2,seed:0x25c68fa,clock:'2026-12-30T04:00:00.000Z',
  hz:30,entry:24,walk:18,settle:60,samples:90,fadeMs:700,
  state:{timeScale:0,syncClock:false,hour:12,weather:0,season:1,quiet:false,crowdDensity:1,trafficDensity:1,
    autoQuality:false,run:false,first:false,shoulder:false,cameraMotion:false},
  outfit:{hair:0,hairTint:0,layer:0,outer:0,lower:0,shoe:0,bag:0,access:2,tint:0,pantsTint:0,helmet:1,design:0}}
const views=[{key:'desktop',width:960,height:540,mobile:false,quality:2,people:8},
  {key:'mobile',width:390,height:844,mobile:true,quality:1,people:6}]
const clocks=options.clock==='compare'?['legacy','restored','native']:[options.clock]
const sources={}
const plugin={name:'food-street-timing',enforce:'pre',transform(code,id){
  const file=relative(root,id.split('?')[0]).replaceAll('\\','/')
  if(file.startsWith('src/')&&/\.(js|css|json)$/.test(file))sources[file]=sha256(readFileSync(file))
  if(file!=='src/core/main.js')return
  function hook(anchor,change){
    assert.equal(code.split(anchor).length,2,'Review changed probe anchor: '+anchor)
    code=code.replace(anchor,()=>change)
  }
  hook('initEnvironment(state,small)',`{
    Object.assign(state,window.food.state,{quality:window.food.view.quality})
    initEnvironment(state,small)
  }`)
  hook('openStop(firstStop)',`{
    const f=window.food
    Object.assign(state,f.state,{quality:f.view.quality,chosenQuality:f.view.quality})
    memory.set('phone:hello',true);gender(false);applyLook(f.outfit);resize()
    window.foodSeed(f.seed+f.id);enter(sites[f.id],f.room,f.floor)
  }`)
  hook('renderer.setAnimationLoop(frame)',`{
    prev=0
    window.foodProbe={state,renderer,camera,hero,residents,host,named,small,look,three:T.REVISION,
      start:window.foodNow(),warm:small,film:()=>quests.story.film.playing,
      input:()=>({pitch,joyX,joyZ,drag:!!drag,t}),step:()=>frame(prev+1000/window.food.hz),
      live:now=>frame(now),reset:now=>{prev=now-1000/window.food.hz}}
  }`)
  hook('finally(()=>mirror.dispose())','finally(()=>{mirror.dispose();window.foodProbe.warm=true})')
  return {code,map:null}
}}

// Capture browser APIs BEFORE Playwright can install a timer shim. Fixed calendar time
// alone must not substitute a timer queue for the compositor's frame callbacks.
function install(f){
  window.food=f
  window.foodNow=performance.now.bind(performance)
  window.originalNow=performance.now
  window.originalRaf=requestAnimationFrame
  if(f.mode==='native'){
    const date=Date.parse(f.clock)
    window.Date=new Proxy(Date,{
      construct:(D,args)=>Reflect.construct(D,args.length?args:[date]),apply:D=>new D(date).toString(),
      get:(D,k)=>k==='now'?()=>date:D[k]})
  }
  if(!f.view.mobile)Object.defineProperty(navigator,'maxTouchPoints',{get:()=>0,configurable:true})
  window.foodSeed=seed=>{
    let s=seed>>>0
    Math.random=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)
  }
  window.foodSeed(f.seed)
}

async function prepare(){
  const f=window.food,p=window.foodProbe,{renderer:r,state:s,small}=p,v=f.view
  const gl=r.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info'),h=s.inside
  if(h?.site.id!==f.id||h.room!==f.room||h.floor!==f.floor||p.hero.root.parent!==h.scene)throw Error('Wrong interior')
  if(small!==v.mobile||matchMedia('(pointer:coarse)').matches!==v.mobile||!!navigator.maxTouchPoints!==v.mobile||
    innerWidth!==v.width||innerHeight!==v.height||gl.drawingBufferWidth!==v.width||gl.drawingBufferHeight!==v.height||
    gl.getContextAttributes().antialias===v.mobile||devicePixelRatio!==1)throw Error('Device settings drift')
  const scheduler={rafPatched:requestAnimationFrame!==window.originalRaf,nowPatched:performance.now!==window.originalNow,
    driver:f.mode==='legacy'?'playwright':'browser',date:Date.now(),original:String(window.originalRaf),current:String(requestAnimationFrame)}
  if(!scheduler.original.includes('[native code]')||scheduler.rafPatched!==(f.mode!=='native')||
    scheduler.nowPatched!==(f.mode!=='native')||scheduler.date!==Date.parse(f.clock))throw Error('Clock mismatch: '+JSON.stringify(scheduler))
  p.raf=f.mode==='legacy'?requestAnimationFrame:window.originalRaf
  p.room=h
  p.step()
  await document.fonts.ready
  const textures=new Set()
  h.scene.traverse(o=>{
    for(const mat of [o.material].flat())if(mat)for(const tex of Object.values(mat)){
      if(tex?.isTexture&&!tex.isRenderTargetTexture)textures.add(tex)
    }
  })
  const pending=()=>[...textures].some(t=>!t.image?.width||!t.image?.height)
  while(!p.warm||pending()||window.foodNow()-p.start<f.fadeMs){
    if(window.foodNow()-p.start>90000)throw Error('Room warm-up failed')
    await new Promise(resolve=>setTimeout(resolve,25))
  }
  const render=r.render
  r.render=function(scene,camera){
    const start=window.foodNow()
    const result=render.call(this,scene,camera)
    p.renderMs+=window.foodNow()-start
    p.passes++
    if(scene!==h.scene||camera!==p.camera)p.wrongView=true
    return result
  }
  return {scheduler,three:p.three,readyMs:window.foodNow()-p.start,textures:textures.size,
    backend:gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER),aa:gl.getContextAttributes().antialias,
    buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],shadowSize:h.scene.getObjectByName('RoomKey').shadow.mapSize.x}
}

async function advance(phase){
  const p=window.foodProbe,f=window.food,{renderer:r,state:s,camera,room:h}=p,canvas=r.domElement
  const sample=phase==='samples',rows=[],issues=new Set(),info=r.info.render,gl=r.getContext()
  const people=()=>[p.host,...p.residents.people,...(h.commercePeople??[]),...p.named.people]
    .filter(a=>a.root.visible&&(a.root.parent===h.scene||h.namedGroup&&a.root.parent===h.namedGroup))
  const pose=()=>({player:s.pos.toArray(),yaw:s.yaw,eye:camera.position.toArray(),rotation:camera.quaternion.toArray(),
    speed:s.speed,fov:camera.fov,visible:p.hero.root.visible,...p.input(),look:p.look(),
    people:people().map(a=>({id:a.root.name,position:a.root.position.toArray(),activity:a.activity}))})
  const active=()=>!document.querySelector('#load').hidden||document.querySelector('#overlay').open||
    !!document.querySelector('#orderShot')||p.film()||canvas.getAnimations().some(a=>a.playState==='running'||a.pending)||
    getComputedStyle(canvas).opacity!=='1'
  let start,last,transitionFrames=0
  // The last callback closes the 90th interval. Its step is not paired with a previous interval.
  for(let i=0;i<f[phase]+Number(sample);i++){
    const stamp=await new Promise(resolve=>p.raf.call(window,resolve))
    const at=window.foodNow(),clockAt=performance.now()
    if(last){
      last.intervalMs=at-last.at
      last.clockIntervalMs=clockAt-last.clockAt
      last.outsideStepMs=last.intervalMs-last.stepMs
      rows.push(last)
    }
    if(sample&&f.live&&i===0)p.reset(stamp)
    const frame=info.frame
    p.passes=0;p.renderMs=0;p.wrongView=false
    const begin=window.foodNow()
    if(sample&&f.live)p.live(stamp)
    else p.step()
    const stepMs=window.foodNow()-begin
    last={i,at,clockAt,stamp,stepMs,renderMs:p.renderMs,jsMs:stepMs-p.renderMs,calls:info.calls,triangles:info.triangles}
    if(info.frame===frame||!info.calls||!info.triangles||p.passes!==1||p.wrongView)issues.add('Stale or unexpected render')
    if(active())transitionFrames++
    if(s.inside!==h||s.paused||document.hidden||s.activity||s.mode!=='walk'||s.fall||s.raining||
      s.quality!==f.view.quality||s.chosenQuality!==f.view.quality||Object.entries(f.state).some(([k,v])=>s[k]!==v))issues.add('Game state drift')
    if(sample){
      if(i===0)start=pose()
      const cast=people()
      if(cast.length!==f.view.people||cast.some((a,j)=>a.root.name!==start.people[j]?.id||a!==p.host&&!a.model))issues.add('NPC drift')
      if(camera.position.distanceToSquared({x:start.eye[0],y:start.eye[1],z:start.eye[2]})>1e-9||
        camera.quaternion.toArray().some((v,j)=>Math.abs(v-start.rotation[j])>1e-5)||s.yaw!==start.yaw||
        s.pos.toArray().some((v,j)=>Math.abs(v-start.player[j])>1e-5)||camera.fov!==start.fov||s.speed>.001||!p.hero.root.visible)issues.add('Camera/player drift')
    }
  }
  if(transitionFrames||!document.querySelector('#place').textContent.includes(f.room))issues.add('Transition or HUD mismatch')
  if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)issues.add('WebGL failure')
  if(Object.entries(f.outfit).some(([k,v])=>p.look()[k]!==v))issues.add('Outfit drift')
  // Read pixels only after the last measured interval, while the buffer still exists.
  return {start,end:pose(),transitionFrames,issues:[...issues],rows:sample?rows:undefined,
    png:sample?canvas.toDataURL('image/png').split(',')[1]:undefined}
}

async function controls(page,mobile){
  if(!mobile)return {
    down:()=>page.keyboard.down('w'),up:()=>page.keyboard.up('w'),
    async turn(){
      await page.mouse.move(470,240);await page.mouse.down({button:'right'})
      await page.mouse.move(432,252);await page.mouse.up({button:'right'})
    }
  }
  const stick=page.locator('#stick')
  await stick.waitFor({state:'visible'})
  const box=await stick.boundingBox(),cx=box.x+box.width/2,cy=box.y+box.height/2
  const cdp=await page.context().newCDPSession(page)
  const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]})
  return {
    async down(){await touch('touchStart',cx,cy);await touch('touchMove',cx,box.y+3)},
    up:()=>touch('touchEnd'),
    async turn(){await touch('touchStart',185,340);await touch('touchMove',147,352);await touch('touchEnd')}
  }
}

function summarize(rows){
  const metrics={}
  for(const k of ['intervalMs','clockIntervalMs','stepMs','renderMs','jsMs','outsideStepMs','calls','triangles']){
    const a=rows.map(r=>r[k]).sort((x,y)=>x-y),n=a.length
    assert(n===fixture.samples&&a.every(v=>Number.isFinite(v)&&v>=-1e-6),k)
    metrics[k]={p50:(a[n/2-1]+a[n/2])/2,p95:a[Math.ceil(.95*n)-1],max:a.at(-1),mean:a.reduce((x,y)=>x+y,0)/n}
  }
  return {...metrics,over1s:rows.filter(r=>r.intervalMs>=1000).map(r=>r.i),over500ms:rows.filter(r=>r.intervalMs>=500).length}
}

function image(name,bytes,view){
  const {width,height,data}=PNG.sync.read(bytes),colors=new Set()
  let filled=0
  for(let i=0;i<data.length;i+=4){
    const color=data.readUInt32BE(i)>>>8
    if(color&&data[i+3])filled++
    colors.add(color)
  }
  write(name+'.png',bytes)
  assert(width===view.width&&height===view.height&&filled>width*height*.3&&colors.size>150,'Blank or misframed: '+name)
  return {file:name+'.png',filled,colors:colors.size,sha256:sha256(bytes),rgba:sha256(data)}
}

const {build,version:vite}=await import('vite'),{viteSingleFile}=await import('vite-plugin-singlefile')
const {chromium}=await import('playwright')
const {output}=await build({configFile:false,envFile:false,publicDir:false,cacheDir:join(tmp,'vite'),logLevel:'error',
  plugins:[plugin,viteSingleFile()],build:{write:false,emptyOutDir:false,outDir:tmp}})
const html=compressModels(output.find(o=>o.fileName==='index.html').source)
const url='https://food-street.test/'
const args=['--disable-background-networking','--disable-component-update','--disable-sync','--disable-breakpad',
  '--host-resolver-rules=MAP * ~NOTFOUND']
if(options.backend==='swiftshader')args.push('--enable-unsafe-swiftshader','--use-angle=swiftshader')
const browser=await chromium.launch({channel:'chrome',headless:true,args})
const report={options,fixture,args,chrome:browser.version(),node:process.version,vite,platform:process.platform,
  htmlSha256:sha256(html),testSha256:sha256(readFileSync(fileURLToPath(import.meta.url))),
  sourceSha256:sha256(JSON.stringify(Object.entries(sources).sort())),records:[],failures:[]}
async function run(view,mode){
  const key=view.key+'-'+mode,issues=[],images={},phases={}
  const ctx=await browser.newContext({viewport:{width:view.width,height:view.height},deviceScaleFactor:1,
    isMobile:view.mobile,hasTouch:view.mobile,locale:'zh-CN',timezoneId:'Asia/Shanghai',offline:true,serviceWorkers:'block'})
  try{
    await ctx.addInitScript(install,{...fixture,view,mode,live:options.live})
    await ctx.route('**/*',r=>{
      if(r.request().url()===url)return r.fulfill({body:html,contentType:'text/html'})
      issues.push('Unexpected request: '+new URL(r.request().url()).pathname.slice(0,160));return r.abort()
    })
    await ctx.routeWebSocket('**/*',ws=>{issues.push('Unexpected WebSocket');ws.close()})
    const page=await ctx.newPage()
    page.on('pageerror',e=>{issues.push(e.message);console.error(e.message)})
    page.on('console',m=>{if(m.type()==='error'||m.text().includes('Stale Blender bake'))issues.push(m.text().slice(0,300))})
    if(mode!=='native')await page.clock.setFixedTime(new Date(fixture.clock))
    await page.goto(url+'#ruyi2f',{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>window.foodProbe||document.querySelector('#load.failed'),null,{timeout:75000})
    assert(await page.evaluate(()=>!!window.foodProbe),issues.join('; '))
    const env=await page.evaluate(prepare)
    console.log(key,env.backend)
    if(options.backend==='swiftshader'&&!/SwiftShader/.test(env.backend))issues.push('Unexpected renderer')
    let input
    for(const phase of ['entry','walk','settle','samples']){
      const {png,issues:errors,...result}=await page.evaluate(advance,phase)
      phases[phase]=result
      issues.push(...errors.map(e=>phase+': '+e))
      if(phase==='entry'||phase==='walk')images[phase]=image(key+'-'+phase,await page.screenshot({scale:'css'}),view)
      if(phase==='entry'){
        input=await controls(page,view.mobile)
        await input.down()
      }else if(phase==='walk'){
        await input.up();await input.turn()
      }
      if(png)images.scene=image(key+'-scene',Buffer.from(png,'base64'),view)
    }
    const entry=phases.entry.end,walk=phases.walk.end,settled=phases.settle.end
    if(images.entry.rgba===images.walk.rgba||walk.speed<=.1||entry.player[2]-walk.player[2]<=.1||
      view.mobile&&walk.joyZ>=-.95||settled.drag||settled.joyX||settled.joyZ||settled.speed>=.001||
      Math.abs(settled.yaw-entry.yaw)<=.04||settled.pitch<=entry.pitch)issues.push('Input did not move, turn and settle')
    const stats=summarize(phases.samples.rows)
    if(mode!=='legacy'&&stats.over1s.length)issues.push('Native RAF interval >= 1000 ms')
    const record={key,view,mode,env,stats,images,issues}
    json(key,{...record,phases})
    report.records.push(record)
    console.log(key,'p95 (interval/step/render/non-render JS)',...['intervalMs','stepMs','renderMs','jsMs'].map(k=>stats[k].p95.toFixed(2)),
      'mean',stats.intervalMs.mean.toFixed(2),'over1s',stats.over1s,issues)
    report.failures.push(...issues.map(e=>key+': '+e))
  }finally{await ctx.close()}
}
try{
  for(const view of views.filter(v=>options.view==='both'||options.view===v.key)){
    for(const mode of clocks)await run(view,mode)
    const group=report.records.filter(r=>r.view.key===view.key)
    for(const r of group.slice(1)){
      if(r.images.scene.rgba!==group[0].images.scene.rgba||r.stats.calls.mean!==group[0].stats.calls.mean||
        r.stats.triangles.mean!==group[0].stats.triangles.mean)report.failures.push(r.key+': unmatched render workload or image')
    }
  }
}catch(error){report.failures.push(String(error.stack??error));throw error}
finally{
  await browser.close()
  report.changed=Object.keys(sources).filter(k=>!existsSync(k)||sha256(readFileSync(k))!==sources[k])
  if(report.changed.length)report.failures.push('Source changed during run: '+report.changed.join(', '))
  json('report',report)
}
assert.deepEqual(report.failures,[])
