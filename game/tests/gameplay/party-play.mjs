import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'

const folder='local/test-output/party-play',html=process.env.OFFLINE_HTML||'dist/index.html'
// Optional CPU-only regression. Exercise the lane policy through the real 60 Hz field on all three routes.
async function raceAI(){
  const {raceGames}=await import('../../src/gameplay/party/games/races.js')
  const {roadDecisions,levels}=await import('../../src/gameplay/party/tour.js')
  const {races,configuredRace,course,computerField}=await import('../../src/gameplay/missions/race.js')
  assert.deepEqual(raceGames.map(g=>g.race),['avenue','ring','dorms'])
  for(const game of raceGames){
    const base=races.find(r=>r.id===game.race),total=course(game.race).length*base.laps
    const modes=game.options.find(o=>o.id==='mode').values.map(([id])=>id)
    assert.deepEqual([...modes].sort(),['bike','car','scooter'])
    const counts={fields:0,finishers:0,decisions:0,changesAllowed:0},times=[]
    for(const mode of modes)for(const [level] of levels)for(const seed of [71,214])for(const solo of [true,false]){
      const race=configuredRace(base,{mode})
      for(const seats of solo?[2,4,8]:[3,4,8]){
        const players=Array.from({length:solo?seats-1:seats},(_,i)=>({id:'p'+i,bot:solo||i>=2}))
        const decide=roadDecisions(seed,level),label=`${game.id}/${mode}/${level}/${seed}/${solo?'solo':'friends'}/${seats}`
        const field=computerField(race,players,seed,0,(slot,frame)=>{
          const allowed=decide(slot,frame);counts.decisions++;counts.changesAllowed+=Number(allowed);return allowed
        })
        const replay=computerField(race,players,seed,0,roadDecisions(seed,level))
        assert.equal(field.drivers.length,seats-(solo?1:2),label)
        // Identical progress samples, split into different render intervals. Bound the horizon to catch stalls.
        for(let t=.5;t<=600&&field.drivers.some(d=>d.done==null);t+=.5){
          const progress=solo?Math.min(total,12*t):null
          field.advance(t,progress);replay.advance(t-.25,progress);replay.advance(t,progress)
        }
        assert.deepEqual(field.drivers,replay.drivers,label+' diverged')
        for(const d of field.drivers){
          assert(Number.isFinite(d.done)&&d.done>0&&Math.abs(d.s-total)<.001,label+' did not finish')
          times.push(d.done);counts.finishers++
        }
        counts.fields++
      }
    }
    assert(counts.changesAllowed>0&&counts.changesAllowed<counts.decisions,game.id+' did not exercise lane decisions')
    console.log(game.id,counts,'finish (s)',Math.min(...times).toFixed(2),Math.max(...times).toFixed(2))
  }
}
if(process.argv.includes('--race-ai-only')){await raceAI();process.exit(0)}
const fromSource=process.argv.includes('--source')
async function memoryPage(){
  const {build}=await import('vite')
  const {default:config}=await import('../../tools/build/vite.config.js')
  const {output}=await build({...config,configFile:false,envFile:false,logLevel:'error',
    build:{...config.build,write:false,emptyOutDir:false}})
  return Buffer.from(output.find(f=>f.fileName==='index.html').source)
}
const bytes=fromSource?await memoryPage():readFileSync(html)
const sha256=createHash('sha256').update(bytes).digest('hex')
console.log(fromSource?'In-memory offline page':html,bytes.length,sha256)
const sports={
  'pk-curl':['.fit-exit','.fit-keys button',3],
  'pk-pull':['.ex-exit','.ex-pull',1],
  'pk-throw':['.ft-exit','.ft-action',1],
  'pk-sprint':['.os-exit','.os-action',2],
  'pk-dragon':['.os-exit','.os-action',3],
  'pk-swim':['.cg-exit','.cg-actions button',3],
  'pk-dance':['.dance-exit','.rb-pad button',5]
}

// Observe the camera sent to WebGL, without transforming the offline game or relying
// on moving scenery to decide whether a gesture worked. Ignore the mirrored lake pass.
function observeTouch(){
  const gl=WebGL2RenderingContext.prototype,locate=gl.getUniformLocation,send=gl.uniformMatrix4fv,views=new WeakSet()
  const qa=window.partyTouch={downs:[]}
  gl.getUniformLocation=function(program,name){
    const result=locate.call(this,program,name)
    if(result&&name==='viewMatrix')views.add(result)
    return result
  }
  gl.uniformMatrix4fv=function(location,transpose,m,...rest){
    if(qa.measure&&views.has(location)&&this.canvas.id==='scene'&&m[6]>0){
      const [x,y,z]=[0,4,8].map(i=>-m[i]*m[12]-m[i+1]*m[13]-m[i+2]*m[14])
      qa.camera={yaw:Math.atan2(m[8],m[0]),x,y,z}
    }
    return send.call(this,location,transpose,m,...rest)
  }
  addEventListener('pointerdown',e=>{
    if(!e.isTrusted||e.pointerType!=='touch')return
    const el=e.target.closest('button,.cp-stick,#scene,#stick')
    if(el)qa.downs.push(el.getAttribute('aria-label')||el.id||el.innerText.trim()||el.className)
  },true)
}

function layout({type,phase}){
  const selectors={
    arena:'#partyHud header,.pt-exit,.pt-players,.pt-view button,.pt-roster,.cp-actions button,.cp-stick,.rf-tools button,.rf-bar,.pt-card[data-show=intro]',
    race:'#mission,#mission button,#nitroGauge,#gadgets button,#stick,#actions button,#speed,#interact,#hudBar button,.tour-road>.tour-help',
    // A hand intentionally fans cards over one another. Check its full touch area against the other regions.
    table:'#partyTable header,.tb-help,.tb-exit,.tb-seats,.tb-center,.tb-actions button,.tb-hand',
    sport:'#contestHud,#contestHud>.tour-help,#contestCount,#fitnessGame h2,#fitnessGame button,.fit-panel,#exerciseGame button,.ex-count,.ex-panel,#basketballGame button,.ft-score,.ft-info,#outdoorSport h2,#outdoorSport button,.os-score,.os-meter,.note-lane,#clubGame header>div,#clubGame button,.cg-score,.cg-brief,.cg-meter,#danceGame button,.dance-title,.dance-score,.rb-keys,.rb-bar'
  }
  const nodes=[...document.querySelectorAll(selectors[type])].filter(el=>el.checkVisibility({opacityProperty:true,visibilityProperty:true})&&el.offsetWidth&&el.offsetHeight)
  const issues=[],boxes=[]
  const round=v=>Math.round(v*10)/10
  for(const [i,el] of nodes.entries()){
    const {left,top,right,bottom,width,height}=el.getBoundingClientRect()
    const id=el.id||el.getAttribute('aria-label')||el.className||el.tagName
    const text=el.tagName==='BUTTON'&&el.innerText.trim()
    const name=text&&text!==id?`${id} ${text}`:id
    const control=el.matches('button,.cp-stick,#stick')
    const b={name,x:round(left),y:round(top),w:round(width),h:round(height),control}
    if(left<-.6||top<-.6||right>innerWidth+.6||bottom>innerHeight+.6)issues.push(`${name} outside viewport`)
    if(control&&!el.disabled){
      const hit=document.elementFromPoint(left+width/2,top+height/2)
      if(!hit||!el.contains(hit))issues.push(`${name} occluded by ${hit?.id||hit?.className||hit?.tagName}`)
    }
    for(const [j,a] of boxes.entries()){
      if(nodes[j].contains(el)||el.contains(nodes[j]))continue
      const w=Math.min(right,a.x+a.w)-Math.max(left,a.x),h=Math.min(bottom,a.y+a.h)-Math.max(top,a.y)
      if(w>1&&h>1)issues.push(`${a.name} / ${name} overlap ${round(w)} x ${round(h)}`)
    }
    boxes.push(b)
  }
  if(Math.abs(visualViewport.scale-1)>.01||document.documentElement.scrollWidth>innerWidth+1)issues.push('page zoomed or wider than viewport')
  return {phase,boxes,issues}
}

async function gestures(p,frames,snap){
  const cdp=await p.context().newCDPSession(p)
  const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
  const center=async selector=>{const b=await p.locator(selector).boundingBox();assert(b,selector);return {x:b.x+b.width/2,y:b.y+b.height/2}}
  async function stick(selector,{boost=false,held}={}){
    const origin=await center(selector),finger={...origin,id:1}
    const second=boost?[{...await center('.cp-actions button.main'),id:2}]:[]
    await touch('touchStart',finger,...second)
    try{
      await touch('touchMove',{...finger,y:finger.y-43},...second)
      // A fixed frame count gives a much shorter gesture on high refresh displays.
      await p.evaluate(()=>new Promise(resolve=>{
        const start=performance.now()
        function tick(){if(performance.now()-start>=350)resolve();else requestAnimationFrame(tick)}
        requestAnimationFrame(tick)
      }))
      const knob=await center(selector+' > :first-child')
      assert(origin.y-knob.y>16,`${selector} thumb did not move`)
      if(boost)assert.deepEqual(await p.evaluate(()=>partyTouch.downs.slice(-2)),['cp-stick','加速'])
      await held?.()
      return origin.y-knob.y
    }finally{
      await touch('touchEnd');await frames(2)
      const knob=await center(selector+' > :first-child')
      assert(Math.hypot(knob.x-origin.x,knob.y-origin.y)<1.5,`${selector} thumb did not recenter`)
    }
  }
  async function camera(){
    const read=async()=>{await frames(18);return p.evaluate(()=>partyTouch.camera)}
    const start=await read();assert(start,'No camera view matrix')
    await touch('touchStart',{x:165,y:419,id:1});await touch('touchMove',{x:270,y:419,id:1});await touch('touchEnd')
    const turned=await read(),delta=turned.yaw-start.yaw
    assert(Math.atan2(Math.sin(delta),Math.cos(delta))>.4,'Single-finger drag did not turn the camera')
    await snap('touch-turn')
    const fingers=r=>[{x:195-r,y:390,id:1},{x:195+r,y:390,id:2}]
    async function pinch(from,to){
      await touch('touchStart',...fingers(from));await touch('touchMove',...fingers(to));await touch('touchEnd')
      return read()
    }
    const near=await pinch(60,130);await snap('touch-near')
    const far=await pinch(130,60);await snap('touch-far')
    assert(near.y<turned.y-.15&&far.y>near.y+.4,'Pinch did not change camera range in both directions')
    assert(Math.abs(far.yaw-turned.yaw)<.05,'Pinch rotated the camera')
    await frames(18)
    const before=await read(),thumb=await stick('.cp-stick'),after=await read()
    const travel=(after.x-before.x)*Math.sin(before.yaw)-(after.z-before.z)*Math.cos(before.yaw)
    assert(travel>.12,'Stick did not move the follow camera forward')
    await p.evaluate(()=>{partyTouch.measure=false})
    return {start,turned,near,far,thumb,travel}
  }
  return {stick,camera,close:()=>cdp.detach()}
}

const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader','--mute-audio']})
try{
  assert(!(process.argv.includes('--mobile-only')&&process.argv.includes('--desktop-only')),'Choose one viewport or run both')
  for(const [width,height] of [[1366,768],[390,844]]){
    const mobile=width<500,errors=[]
    if(!mobile&&process.argv.includes('--mobile-only'))continue
    if(mobile&&process.argv.includes('--desktop-only'))continue
    const out=`${folder}/${mobile?'mobile':'desktop'}/${sha256.slice(0,12)}${fromSource?'-source':''}`
    mkdirSync(out,{recursive:true})
    const p=await browser.newPage({offline:true,viewport:{width,height},isMobile:mobile,hasTouch:mobile})
    if(mobile)await p.addInitScript(observeTouch)
    p.setDefaultTimeout(25000)
    p.on('pageerror',e=>{errors.push(e.message);console.error(e)})
    const press=selector=>mobile?p.tap(selector):p.click(selector)
    const frames=n=>p.evaluate(async n=>{while(n-->0)await new Promise(requestAnimationFrame)},n)
    async function snap(name){
      const png=PNG.sync.read(await p.screenshot({path:`${out}/${width}-${name}.png`}))
      const colors=new Set()
      for(let i=0;i<png.data.length;i+=400)colors.add(png.data.readUInt32BE(i))
      assert(colors.size>140,`${name} blank`)
      return png.data
    }
    async function lobby(){await press('#hudMenu');await press('#party');await p.waitForSelector('#partyLobby[open]')}
    const input=mobile?await gestures(p,frames,snap):null
    const report={html:fromSource?'in-memory':html,sha256,width,height,games:[],issues:[],errors}
    const save=()=>writeFileSync(`${out}/report.json`,JSON.stringify(report,null,2)+'\n')
    async function audit(row,phase){
      const result=await p.evaluate(layout,{type:row.type,phase})
      assert(result.boxes.some(b=>b.control),`${row.id} ${phase}: no touch controls`)
      row.layouts.push(result)
      if(result.issues.length){
        console.error(row.id,phase,result.issues)
        report.issues.push({id:row.id,phase,issues:result.issues})
        await snap(`${row.id}-${phase}-issue`)
      }
    }
    async function tapActions(selector,count){
      const buttons=p.locator(selector+':visible')
      assert.equal(await buttons.count(),count,selector)
      const start=await p.evaluate(()=>partyTouch.downs.length)
      for(let i=0;i<count;i++)await buttons.nth(i).tap()
      const taps=await p.evaluate(start=>partyTouch.downs.slice(start),start)
      assert.equal(taps.length,count,`${selector} trusted touch events`)
      return taps
    }
    async function sport(row){
      const {id}=row,[exit,keys,count]=sports[id]
      await p.waitForSelector(exit)
      if(['pk-curl','pk-pull','pk-throw'].includes(id)){
        await audit(row,'countdown')
        await p.waitForFunction(()=>document.querySelector('#contestHud header span').textContent.includes(':'))
        await frames(2);await audit(row,'start');await snap(id+'-start')
        await p.waitForFunction(()=>!document.querySelector('#contestCount').textContent)
      }else if(id==='pk-sprint'||id==='pk-dragon'){
        await audit(row,'countdown')
        await p.waitForFunction(()=>!/^\d$/.test(document.querySelector('.os-controls strong').textContent))
      }
      await frames(3);await audit(row,'play');await snap(id)
      row.taps=await tapActions(keys,count)
      await press(exit)
    }
    try{
      const url=fromSource?'https://party-play.test/':pathToFileURL(html).href
      if(fromSource)await p.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:bytes}):r.abort())
      else assert.equal(createHash('sha256').update(readFileSync(html)).digest('hex'),sha256,'Offline page changed during test')
      await p.goto(url+'#gate',{timeout:90000})
      await p.waitForSelector('#load[hidden]',{state:'attached',timeout:90000})
      await lobby()
      const games=await p.locator('.pl-card').evaluateAll(cards=>cards.map(c=>({
        id:c.dataset.game,counts:[...c.querySelectorAll('select[name=seats] option')].map(o=>Number(o.value))
      })))
      assert.equal(new Set(games.map(g=>g.id)).size,28)
      for(const game of games)assert.deepEqual(game.counts,[2,3,4,5,6,7,8],game.id)
      assert(await p.locator('.pl-body').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
      assert(await p.locator('.pl-nav').evaluate(el=>{
        const nav=el.getBoundingClientRect(),header=el.previousElementSibling.getBoundingClientRect()
        return nav.top>=header.bottom-1&&nav.width>=header.width-1&&nav.bottom<=el.nextElementSibling.getBoundingClientRect().top+1
      }),'category bar overlaps the title or game cards')
      await snap('lobby')
      await press('.pl-nav button:nth-child(2)');await frames(3)
      assert.equal(await p.getAttribute('.pl-nav button:nth-child(2)','aria-current'),'true')
      const routes=await p.locator('canvas.pl-route').evaluateAll(nodes=>nodes.map(c=>{
        const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data
        return new Set(new Uint32Array(pixels.buffer)).size
      }))
      assert.equal(routes.length,3);assert(routes.every(n=>n>80),'empty route preview')
      await snap('routes')
      await press('.pl-nav button:first-child')
      const counts={shootout:8,territory:6,crown:4,zone:5,colors:7,flag:8,bomb:8,red:3,prop:6,carball:7,chairs:2,landlord:8,gomoku:5,spinner:4,hex:8,brawl:5,uno:7,rps:6}
      const first=mobile?['brawl','territory',...Object.keys(sports),'race-avenue','carball','shootout']:Object.keys(counts)
      const order=[...first,...games.map(g=>g.id).filter(id=>!first.includes(id))]
      assert.equal(order.length,28)
      for(const [i,id] of order.entries()){
        if(i)await lobby()
        const card=`.pl-card[data-game="${id}"]`,count=mobile&&(id==='brawl'||sports[id])?8:counts[id]??(i%7+2)
        const seats=card+' select[name=seats]'
        if(id==='shootout'){
          assert.deepEqual(await p.locator(card+' select[name=map] option').allTextContents(),['图书馆广场','凌云塔','景湖西岸','虹桥两岸'])
          await p.selectOption(card+' select[name=map]',mobile?'hong':'library')
          await p.selectOption(card+' select[name=mode]','4v4')
          assert.equal(await p.inputValue(seats),'8')
          await p.selectOption(seats,'5');assert.equal(await p.inputValue(card+' select[name=mode]'),'ffa')
          await p.selectOption(card+' select[name=mode]','4v4')
        }
        if(id==='prop')await p.selectOption(card+' select[name=role]','hide')
        await p.selectOption(seats,String(count))
        // Three skips uploads for unchanged matrices, so start listening before entering the arena.
        if(mobile)await p.evaluate(id=>{partyTouch.downs.length=0;partyTouch.measure=id==='territory'},id)
        await press(card+' button:not(.tour-star)')
        const race=id.startsWith('race-'),contest=id.startsWith('pk-'),table=['gomoku','landlord','rps','uno'].includes(id)
        const panel=race?'#mission':contest?'#contestHud':table?'#partyTable':'#partyHud'
        const row={id,count,type:race?'race':contest?'sport':table?'table':'arena',layouts:[]}
        report.games.push(row)
        await p.waitForSelector(panel)
        if(race){
          await p.waitForFunction(n=>document.querySelector('#mission').textContent.includes('/ '+n+' 名'),count)
          await frames(5);await snap(id)
          const quit=p.locator('#mission button[aria-label="放弃任务"]')
          if(mobile){
            await audit(row,'countdown')
            await p.waitForFunction(()=>/^\d+:\d\d$/.test(document.querySelector('#mission time').textContent)&&document.querySelector('#mission time').textContent!=='0:00')
            row.thumb=await input.stick('#stick',{held:async()=>{await audit(row,'play');await snap(id+'-driving')}})
            await quit.tap();await quit.tap()
          }else await quit.dblclick()
          await p.waitForSelector('#mission',{state:'hidden'})
        }else{
          const list=table?'.tb-seats':contest?'#contestHud ol':'.pt-roster'
          await p.waitForFunction(([s,n])=>document.querySelectorAll(s+' li').length===n,[list,count])
          if(!table&&!contest){
            if(mobile){
              await p.waitForSelector('#partyHud .pt-card[data-show=intro]')
              await frames(4);await audit(row,'intro')
              if(await p.locator('.cp-actions button:visible').count()===5)await snap(id+'-intro')
            }
            await p.waitForSelector('#partyHud .pt-card[data-show=intro]',{state:'hidden',timeout:45000})
            await frames(7)
            if(mobile){
              await audit(row,'play')
              assert(await p.isVisible('#courtPad .cp-stick'),id)
              if(id==='territory'){row.camera=await input.camera();await audit(row,'gestures')}
              if(id==='brawl'){
                await snap(id)
                row.thumb=await input.stick('.cp-stick')
                row.taps=await tapActions('.cp-actions button',5)
                assert.deepEqual(row.taps,['出拳','跳','抓/扔','冲刺','闪避'])
                await press('.pt-players');await p.waitForSelector('.pt-roster.expanded')
                await audit(row,'roster');await snap(id+'-roster');await press('.pt-players')
                await p.waitForSelector('.pt-roster',{state:'hidden'})
              }
              if(id==='spinner'||id==='chairs')await snap(id)
            }
            if(id==='bomb'){
              await p.waitForFunction(()=>Array.from(document.querySelectorAll('.pt-roster em')).filter(e=>e.textContent==='💣').length===1)
              const start=await snap('bomb')
              if(!mobile){
                await p.mouse.move(width/2,height/2);await p.mouse.move(width*.81,height*.63,{steps:9})
                await p.mouse.wheel(0,320);await frames(12)
                assert(!start.equals(await snap('mouse-look')))
                await p.keyboard.press('h')
              }else await press('#partyOverview')
              assert.equal(await p.getAttribute('#partyOverview','aria-pressed'),'true')
              await frames(13);assert(!start.equals(await snap('overview')))
            }else if(id==='carball'){
              if(mobile){
                row.thumb=await input.stick('.cp-stick',{boost:true})
                await press('#partyOverview');await frames(16)
              }else{
                await p.keyboard.down('w');await p.keyboard.down('Shift');await frames(16)
                await p.keyboard.up('Shift');await p.keyboard.up('w');await p.keyboard.press('v');await frames(16)
              }
              await snap(id)
            }else if(id==='shootout'){
              assert((await p.innerText('#partyHud header')).includes(mobile?'虹桥两岸':'图书馆广场'))
              await snap(id)
              assert.match(await p.textContent('.rf-bar em'),/步枪/)
              if(mobile)await press('.rf-tools button:first-child')
              else await p.keyboard.press('Digit2')
              await frames(2)
              assert.match(await p.textContent('.rf-bar em'),/狙击枪/)
              await press('.rf-tools button:last-child');await p.waitForSelector('.rf-screen.scope');await snap('scope')
              await press('.rf-tools button:last-child');await frames(3)
              await press('#courtPad .cp-actions button.main');await frames(3)
              assert.match(await p.textContent('.rf-bar em'),/4 \/ 5/)
            }else if(['prop','red','hex','territory','zone','colors','crown','flag'].includes(id)){
              if(id==='hex'||id==='territory')await snap(id+'-follow')
              await press('#partyOverview');await frames(30);await snap(id)
            }
          }else if(table&&(mobile||['landlord','gomoku'].includes(id))){
            if(mobile){await frames(4);await audit(row,'play')}
            await snap(id)
          }
          if(mobile&&contest)await sport(row)
          else if(mobile)await press(table?'.tb-exit':'.pt-exit')
          else await p.keyboard.press('Escape')
          await p.waitForSelector(panel,{state:'detached'})
        }
        if(mobile)row.touches=await p.evaluate(()=>partyTouch.downs)
        row.exited=true;save()
        assert.deepEqual(errors,[])
        console.log(width,id,count,'entered, roster verified, exited')
      }
      if(mobile){
        console.log(`${report.games.length} games, ${report.issues.length} layout failures, ${errors.length} page errors. ${out}/report.json`)
        assert.equal(report.games.filter(g=>g.exited).length,28)
        assert.equal(report.games.filter(g=>g.type==='sport').length,7)
        assert.equal(report.issues.length,0,`Touch layout failed in ${report.issues.length} states. See ${out}/report.json`)
      }
    }catch(error){
      report.failure=error.message
      await p.screenshot({path:`${out}/${width}-failed.png`})
      console.error((await p.locator('body').innerText()).slice(-750),errors)
      throw error
    }finally{save();await input?.close();await p.close()}
  }
}finally{await browser.close()}
