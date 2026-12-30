// From game/: node tests/gameplay/special-offline.mjs (or set OFFLINE_HTML=../MGCollege.html).
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {specialCode} from '../../src/gameplay/interaction/campus-rules.js'

const html=process.env.OFFLINE_HTML||'dist/index.html'
const hash=()=>createHash('sha256').update(readFileSync(html)).digest('hex')
const sha256=hash(),out=`local/test-output/special-offline/${sha256.slice(0,12)}`
// Only the archived three-weapon release may omit the selection bar.
const legacy=sha256==='c3dbd933326e8a12b9de8b5bf176b455f4e004c40eb1647cd1d5c8cfffe26b1f'
const mounted=legacy||sha256==='47ebe808b9820508db4be8513a02efa254fa06b36685bb8c58159fbffd72f5fd'
const initial=mounted?0:2
const previousCode='unaaaaaaxie'
const archived=mounted||sha256==='e1f98f019614f3e2d65d7cc7750b48a7d10b7979b53ed558a1b937d169e2d6d3'
const code=archived?previousCode:specialCode
const weapons=['坦克炮','火箭弹','速射炮','弹跳球炮','脉冲炮','分裂弹'].slice(0,legacy?3:6)
const saves={
  'smu:commerce:v1':JSON.stringify({bank:1867,cash:263,card:70,bag:{water:1},carts:{},history:[]}),
  'smu:parking:2':JSON.stringify([['board',200,-62,0],['car',218,-62,.4],['bike',236,-62,0],['scooter',254,-62,0]])
}
mkdirSync(out,{recursive:true})

// Observe the unmodified file's screen passes. Shadow and reflection passes use an FBO.
// Timestamps measure WebGL submission intervals, not GPU execution or display scanout.
function observe({mobile,saves}){
  if(window!==top||location.protocol!=='file:')return
  if(!mobile)Object.defineProperty(navigator,'maxTouchPoints',{value:0})
  for(const [key,value] of Object.entries(saves))localStorage.setItem(key,value)
  const qa=window.specialQA={frames:[],shots:[],events:[],buttons:[]},views=new WeakSet()
  addEventListener('dm-select',e=>qa.events.push(e.detail),true)
  addEventListener('pointerdown',e=>{
    const button=e.target.closest('.dm-arsenal button')
    if(button&&e.isTrusted)qa.buttons.push([button.getAttribute('aria-label'),e.pointerType])
  },true)
  const gl=WebGL2RenderingContext.prototype,{bindFramebuffer,clear,getUniformLocation,uniformMatrix4fv}=gl
  let screen=true,previous=1,lastFrame=-1
  gl.bindFramebuffer=function(target,buffer){
    if(this.canvas.id==='scene'&&target!==this.READ_FRAMEBUFFER)screen=buffer===null
    return bindFramebuffer.call(this,target,buffer)
  }
  gl.clear=function(mask){
    if(screen&&this.canvas.id==='scene'&&(mask&this.COLOR_BUFFER_BIT)&&document.timeline.currentTime!==lastFrame){
      lastFrame=document.timeline.currentTime
      const now=performance.now(),progress=document.querySelector('.dm-charge progress')
      if(progress&&progress.position<previous-.4&&!document.querySelector('.dm-charge span').textContent.includes('蓄力')){
        qa.shots.push({at:now,weapon:document.querySelector('.dm-charge b').textContent})
      }
      previous=progress?.position??1
      qa.frames.push(now)
    }
    return clear.call(this,mask)
  }
  // Recover the camera origin from the view matrix for movement and reset assertions.
  gl.getUniformLocation=function(program,name){
    const location=getUniformLocation.call(this,program,name)
    if(location&&name==='viewMatrix')views.add(location)
    return location
  }
  gl.uniformMatrix4fv=function(location,transpose,m,...rest){
    if(screen&&views.has(location)&&this.canvas.id==='scene'){
      qa.camera=[0,4,8].map(i=>-m[i]*m[12]-m[i+1]*m[13]-m[i+2]*m[14])
    }
    return uniformMatrix4fv.call(this,location,transpose,m,...rest)
  }
}

async function measure(page,burst=false){
  const start=await page.evaluate(()=>specialQA.frames.length)
  await page.waitForFunction(({start,burst})=>{
    const {frames,shots}=specialQA
    return frames.length>start+30&&frames.at(-1)-frames[start]>=1500&&
      (!burst||shots.filter(s=>s.at>=frames[start]).length>=3)
  },{start,burst})
  const {frames,shots,buffer}=await page.evaluate(start=>{
    const frames=specialQA.frames.slice(start),canvas=document.querySelector('#scene')
    return {frames,shots:specialQA.shots.filter(s=>s.at>=frames[0]),buffer:[canvas.width,canvas.height]}
  },start)
  const ms=frames.slice(1).map((t,i)=>t-frames[i]),sorted=ms.toSorted((a,b)=>a-b)
  const round=n=>Math.round(n*100)/100,pct=p=>round(sorted[Math.ceil(p*ms.length)-1])
  assert(ms.every(n=>n>0));assert(burst?shots.every(s=>s.weapon===weapons[2]):!shots.length)
  return {buffer,shots:shots.length,n:ms.length,meanMs:round((frames.at(-1)-frames[0])/ms.length),
    medianMs:pct(.5),p95Ms:pct(.95),intervalsMs:ms.map(round)}
}

async function play(browser,row){
  const {mobile,viewport,label,errors}=row
  const page=await browser.newPage({viewport,offline:true,isMobile:mobile,hasTouch:mobile})
  page.setDefaultTimeout(18000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,400))})
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
  await page.addInitScript(observe,{mobile,saves})
  const press=button=>mobile?page.tap(button):page.click(button)
  async function confirm(name,label){
    await press(`#demolitionHud nav [aria-label="${name}"]`)
    if(archived)return
    assert.equal(await page.innerText('#dm-pause:modal #dm-confirm-action'),label)
    assert.equal(await page.evaluate(()=>document.activeElement.id),'dm-resume')
    await press('#dm-confirm-action')
  }
  const cdp=mobile?await page.context().newCDPSession(page):null
  // Chromium applies the extra touch session's network state on navigation too.
  if(cdp)await cdp.send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
  const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
  const center=async selector=>{
    const b=await page.locator(selector).boundingBox();assert(b,selector)
    return {x:b.x+b.width/2,y:b.y+b.height/2}
  }
  const tick=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  const camera=()=>page.evaluate(()=>specialQA.camera)
  const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]))
  const screenshot=name=>page.screenshot({path:`${out}/${label}-${name}.jpg`,quality:88})
  async function scene(name){
    const pixels=await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>{
      const c=document.createElement('canvas'),src=document.querySelector('#scene')
      c.width=144;c.height=Math.round(c.width*src.height/src.width)
      const ctx=c.getContext('2d');ctx.drawImage(src,0,0,c.width,c.height)
      resolve(new Set(new Uint32Array(ctx.getImageData(0,0,c.width,c.height).data.buffer)).size)
    })))
    row.colors[name]=pixels;assert(pixels>180,`${name}: blank scene (${pixels} colors)`)
    await screenshot(name)
  }
  async function checkSaves(phase){
    const actual=await page.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)])),Object.keys(saves))
    assert.deepEqual(actual,saves,`${phase}: wallet or parked vehicles changed`)
    row.savesChecked.push(phase)
  }
  async function warning(first){
    await press('#pause');await press('#secret')
    if(first){
      await page.fill('#secretCode',code.replace('a',''));await press('#applyCode')
      assert.match(await page.innerText('#codeMessage'),/无效/)
      if(code===specialCode){
        await page.fill('#secretCode',previousCode);await press('#applyCode')
        assert.match(await page.innerText('#codeMessage'),/无效/)
        assert.equal(await page.locator('#demolitionWarning').count(),0)
      }
    }
    await page.fill('#secretCode',code);assert.equal(await page.inputValue('#secretCode'),code)
    if(first)await screenshot('code')
    await press('#applyCode')
    const text=await page.innerText('#demolitionWarning')
    assert.match(text,/免责声明/);assert.match(text,/虚构/);assert.match(text,/请勿模仿/)
    assert.equal(await page.locator('#demolitionHud').count(),0)
    if(first)await screenshot('warning')
  }
  const fire='.cp-actions button.main',swap='.cp-actions button[aria-label="切换"]'
  const command=async value=>{
    if(mobile)await press('#demolitionHud [aria-label="神秘代码"]')
    else await page.keyboard.press('Enter')
    await page.waitForSelector('#dm-console[open]')
    if(mobile)await press(`#dm-console button[data-code="${value}"]`)
    else await page.fill('#dm-console input',' '+value.toLowerCase()+' ')
    if(mobile)await press('#dm-console form button');else await page.keyboard.press('Enter')
    await page.waitForSelector('#courtPad:visible');await tick()
  }
  async function study(){
    if(mobile)await press('#demolitionHud [aria-label="医学题库"]');else await page.keyboard.press('u')
    await page.waitForSelector('#handset[open] #pm-start')
    assert.equal(await page.isVisible('#courtPad'),false)
    await press('#handset [data-course="histology"]');await press('#pm-start')
    await press('#handset .pm-answer');await page.waitForSelector('#pm-feedback:not([hidden])')
    assert.match(await page.innerText('#pm-feedback'),/原创练习/)
    await screenshot('phone');await press('#pm-close');await tick()
    await page.waitForSelector('#courtPad:visible')
    assert.equal(await page.getAttribute('#demolitionHud','data-mode'),'foot')
    assert.equal(await page.evaluate(()=>specialQA.shots.length),0)
    await checkSaves('study')
  }
  const hold=async()=>mobile?touch('touchStart',await center(fire)):page.keyboard.down('x')
  const release=()=>mobile?touch('touchEnd'):page.keyboard.up('x')
  async function selected(i){
    const name=await page.innerText('.dm-charge b');assert.equal(name,weapons[i]);row.selected.push(name)
    if(!legacy){
      assert.equal(await page.getAttribute('#demolitionHud','data-weapon'),String(i))
      assert.equal(await page.locator('.dm-arsenal button[aria-pressed=true]').getAttribute('aria-label'),name)
    }
  }
  async function arsenal(){
    const bar=page.locator('.dm-arsenal button')
    assert.equal(await bar.count(),legacy?0:6)
    await selected(initial)
    if(legacy)return
    if(!mounted){
      assert.equal(await page.locator('.dm-arsenal button:visible:disabled').count(),4)
      await study();await command('THUGSTOOLS')
      assert.equal(await page.locator('.dm-arsenal button:visible:enabled').count(),5)
    }
    row.controls=await page.evaluate(()=>{
      const controls=document.querySelectorAll('#demolitionHud header,#demolitionHud nav button,.dm-arsenal button,.dm-charge,.cp-stick,.cp-actions button')
      return [...controls].filter(el=>el.checkVisibility()&&el.offsetWidth).map(el=>{
        const {x,y,width:w,height:h}=el.getBoundingClientRect()
        const name=el.getAttribute('aria-label')||el.className||el.tagName
        const reachable=!el.matches('button,.cp-stick')||el.contains(document.elementFromPoint(x+w/2,y+h/2))
        return {name,x,y,w,h,reachable}
      })
    })
    for(const [i,c] of row.controls.entries()){
      assert(c.reachable&&c.x>=0&&c.y>=0&&c.x+c.w<=viewport.width+1&&c.y+c.h<=viewport.height+1,c.name)
      for(const b of row.controls.slice(0,i))assert(c.x+c.w<=b.x+1||b.x+b.w<=c.x+1||c.y+c.h<=b.y+1||b.y+b.h<=c.y+1,`${c.name} overlaps ${b.name}`)
    }
    const order=[1,2,3,4,5,0]
    for(const i of order){
      if(!mounted&&!i){
        await command('PANZER');assert.equal(await page.locator('.dm-arsenal button:visible').count(),1)
        assert.equal(await page.isVisible(swap),false)
      }
      const button=bar.nth(i)
      assert.equal(await button.getAttribute('aria-label'),weapons[i])
      if(mobile)await button.tap();else await button.click()
      await selected(i)
    }
    row.arsenal=await page.evaluate(()=>({events:specialQA.events,buttons:specialQA.buttons}))
    assert.deepEqual(row.arsenal.events,order)
    assert.deepEqual(row.arsenal.buttons,order.map(i=>[weapons[i],mobile?'touch':'mouse']))
    assert.equal(await page.evaluate(()=>specialQA.shots.length),0)
  }
  async function select(i){
    if(!mounted&&i===0){await command('PANZER');return selected(0)}
    if(!mounted&&await page.getAttribute('#demolitionHud','data-mode')==='tank'){
      if(mobile)await press('#demolitionHud [aria-label="返回步行"]');else await page.keyboard.press('f')
      await tick()
    }
    if(mobile)await press(swap);else await page.keyboard.press(`Digit${mounted?i+1:i}`)
    await selected(i)
  }
  async function single(i){
    const n=await page.evaluate(()=>specialQA.shots.length)
    if(i===4){
      await hold()
      try{
        await page.waitForFunction(()=>document.querySelector('.dm-charge span').textContent.includes('蓄力')&&document.querySelector('.dm-charge progress').position>.85)
        assert.equal(await page.evaluate(()=>specialQA.shots.length),n)
        await scene('charging')
      }finally{await release()}
    }else if(mobile)await press(fire);else await page.keyboard.press('x')
    await page.waitForFunction(n=>specialQA.shots.length>n&&document.querySelector('.dm-charge progress').position===1,n)
    assert.deepEqual(await page.evaluate(n=>specialQA.shots.slice(n).map(s=>s.weapon),n),[weapons[i]])
  }
  try{
    await page.goto(pathToFileURL(html).href+'#north',{timeout:90000})
    await page.waitForSelector('#load[hidden]',{state:'attached',timeout:90000})
    await page.waitForSelector('#transport[data-mode="walk"]');await tick()
    row.webgl=await page.evaluate(()=>{
      const gl=document.querySelector('#scene').getContext('webgl2'),ext=gl.getExtension('WEBGL_debug_renderer_info')
      const renderer=gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER)
      return {renderer,unmasked:!!ext,software:/swiftshader|llvmpipe|softpipe|software|basic render|\bwarp\b/i.test(renderer),
        offline:!navigator.onLine,touch:matchMedia('(pointer:coarse)').matches}
    })
    assert(row.webgl.offline);assert.equal(row.webgl.touch,mobile)
    console.log(label,row.webgl.renderer)
    await checkSaves('roam');await scene('roam');row.roam=await measure(page)
    await warning(true);await press('#cancelDemolition');await page.waitForSelector('#overlay',{state:'hidden'})
    assert.equal(await page.locator('#demolitionHud,#courtPad.demolition').count(),0);await checkSaves('cancel')
    await warning(false);await press('#startDemolition');await page.waitForSelector('#demolitionHud');await tick()
    assert.equal(await page.innerText('.dm-charge b'),weapons[initial]);assert.equal(await page.isVisible('.cp-stick'),mobile)
    const score=()=>page.innerText('#demolitionHud output')
    row.start={camera:await camera(),score:await score()};assert(row.start.camera)
    await scene('start');await arsenal()
    // Tilt down onto open ground. No named wall, building or particular amount of damage is required.
    const x=viewport.width/2,y=viewport.height*.36
    if(mobile){await touch('touchStart',{x,y});await touch('touchMove',{x,y:y+110});await touch('touchEnd')}
    else{await page.mouse.move(x,y);if(mounted)await page.mouse.down();await page.mouse.move(x,y+110,{steps:4});if(mounted)await page.mouse.up()}
    await tick();row.idle=await measure(page)
    await single(0);await select(1);await single(1);await select(2)
    await hold()
    try{
      row.burst=await measure(page,true)
      await scene('burst')
    }finally{await release()}
    await page.waitForFunction(()=>document.querySelector('.dm-charge progress').position===1)
    row.impact=await page.innerText('.dm-charge span');row.alert=await page.innerText('#demolitionHud header small')
    assert.match(row.impact+' '+row.alert,/破损|受损|倒塌|倒下|保安/)
    await checkSaves('burst')
    const origin=await camera()
    if(mobile){
      const stick=await center('.cp-stick');await touch('touchStart',stick);await touch('touchMove',{...stick,y:stick.y-48})
    }else await page.keyboard.down('w')
    try{
      await page.waitForFunction(a=>Math.hypot(specialQA.camera[0]-a[0],specialQA.camera[2]-a[2])>1.5,origin)
      row.travel=distance(origin,await camera());await scene('moving')
    }finally{if(mobile)await touch('touchEnd');else await page.keyboard.up('w')}
    for(let i=3;i<weapons.length;i++){await select(i);await single(i)}
    row.shots=await page.evaluate(()=>specialQA.shots)
    assert.deepEqual([...new Set(row.shots.map(s=>s.weapon))],weapons)
    await select(0);await select(1)
    if(!mounted){
      await command('LEAVEMEALONE');assert.equal(await page.innerText('#demolitionHud header small'),'模拟中')
      await command('BIGBANG');assert.match(await page.innerText('.dm-charge span'),/引爆 \d+ 辆汽车/)
      await scene('cars');await checkSaves('cars')
      await command('JUMPJET');assert.equal(await page.getAttribute('#demolitionHud','data-mode'),'jet')
      await scene('jet');await checkSaves('jet')
    }
    await confirm('重新开始','确认重新开始');await tick()
    row.reset={camera:await camera(),score:await score(),weapon:await page.innerText('.dm-charge b')}
    assert(distance(row.start.camera,row.reset.camera)<.1,'reset did not return to the original view')
    assert.equal(row.reset.score,row.start.score);assert.equal(row.reset.weapon,weapons[initial])
    assert.equal(await page.innerText('#demolitionHud header small'),'模拟中')
    assert.equal(await page.locator('.dm-charge progress').evaluate(p=>p.position),1)
    await selected(initial);await scene('reset');await checkSaves('reset')
    await confirm('退出特殊模式','确认退出');await page.waitForSelector('#demolitionHud',{state:'detached'})
    await page.waitForSelector('#pause');await tick()
    assert.equal(await page.locator('#courtPad,body.playing,#overlay[open]').count(),0)
    assert.equal(await page.getAttribute('#transport','data-mode'),'walk')
    await checkSaves('exit');await scene('exit');await press('#pause');await press('#resume')
    assert.equal(await page.evaluate(()=>navigator.onLine),false)
    assert.deepEqual(errors,[])
    console.log(label,'OK',row.shots.length,'shots, median/p95 ms',...['roam','idle','burst'].map(k=>[k,row[k].medianMs,row[k].p95Ms]))
  }catch(error){
    row.failure=error.message;await screenshot('failed').catch(()=>{});throw error
  }finally{await page.close()}
}

const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader','--mute-audio']})
const report={html,sha256,browser:browser.version(),code,weapons,saves,intervals:'Main WebGL canvas color clears, milliseconds',runs:[]}
const failures=[]
try{
  for(const mobile of [false,true]){
    const row={mobile,label:mobile?'mobile':'desktop',viewport:mobile?{width:390,height:844}:{width:1280,height:720},
      savesChecked:[],colors:{},selected:[],errors:[]}
    report.runs.push(row)
    try{await play(browser,row)}catch(error){failures.push(error);console.error(row.label,error)}
    finally{writeFileSync(`${out}/report.json`,JSON.stringify(report,null,2)+'\n')}
  }
  console.log(`${out}/report.json`)
  assert.equal(hash(),sha256,'Offline HTML changed during the test')
  if(failures.length)throw new AggregateError(failures,'Special mode offline regression')
}finally{await browser.close()}
