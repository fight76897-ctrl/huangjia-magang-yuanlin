// Run with node tests/actors/toon-wardrobe.mjs. No build or game source transforms.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'

const root=fileURLToPath(new URL('../../',import.meta.url)),out=join(root,'local/renders/toon/wardrobe')
const devices=[{id:'desktop',width:1440,height:900,touch:false},{id:'touch390',width:390,height:844,touch:true}]
const report={started:new Date().toISOString(),devices:[],errors:[]}
const path=name=>join(out,name)
const png=data=>Buffer.from(data.slice(data.indexOf(',')+1),'base64')
const id2=n=>String(n+1).padStart(2,'0')

// Inspect the raw WebGL image, excluding all HTML controls, icons and captions.
function inspect(buffer){
  const {data,width,height}=PNG.sync.read(buffer),tones=new Set()
  const thumb=new Uint8Array(128*160*3)
  let dark=0,bright=0,lo=255,hi=0,j=0
  for(let y=0;y<160;y++)for(let x=0;x<128;x++){
    const i=4*(Math.floor((y+.5)*height/160)*width+Math.floor((x+.5)*width/128))
    const r=data[i],g=data[i+1],b=data[i+2],l=(r*3+g*6+b)/10
    thumb[j++]=r;thumb[j++]=g;thumb[j++]=b
    if(data[i+3]<200)continue
    tones.add((r>>3)*1024+(g>>3)*32+(b>>3))
    if(l<145)dark++
    if(l>190)bright++
    lo=Math.min(lo,l);hi=Math.max(hi,l)
  }
  return {thumb,metrics:{width,height,tones:tones.size,dark,bright,contrast:Math.max(0,Math.round(hi-lo)),sha256:createHash('sha256').update(buffer).digest('hex')}}
}
function difference(a,b,region=1){
  const size=128*Math.round(160*region)
  let changed=0
  for(let i=0;i<size*3;i+=3){
    if(Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))>30)changed++
  }
  return Number((changed/size).toFixed(5))
}

// Build contact sheets only from the stored screenshots, at their original aspect ratios.
async function sheet(page,device,kind,title,groups){
  const rows=[]
  for(const [i,group] of groups.entries()){
    const items=[]
    for(const item of group){
      const images=[]
      for(const file of item.files)images.push('data:image/png;base64,'+(await readFile(path(file))).toString('base64'))
      items.push({name:item.name,images})
    }
    rows.push({label:i?'B  女生':'A  男生',items})
  }
  const url=await page.evaluate(async({rows,kind,title,device})=>{
    const hair=kind==='hair',cols=hair?6:['outfits','rotation','changes'].includes(kind)?4:5,pad=36,gap=12,w=hair?308:296,h=hair?192:352
    const canvas=document.createElement('canvas'),ink='#133d38'
    canvas.width=pad*2+cols*(w+gap)-gap
    canvas.height=104+rows.reduce((v,row)=>v+62+Math.ceil(row.items.length/cols)*(h+52),0)+20
    const c=canvas.getContext('2d')
    c.fillStyle='#f8faf9';c.fillRect(0,0,canvas.width,canvas.height)
    c.fillStyle=ink;c.fillRect(0,0,canvas.width,90)
    c.fillStyle='white';c.font='bold 32px Microsoft YaHei, sans-serif';c.fillText(title,pad,57)
    c.textAlign='right';c.font='20px Arial, sans-serif';c.fillStyle='#d4e9e3'
    c.fillText(`SHUNDE EXPLORER    /    ${device.width} × ${device.height}    /    ${device.touch?'TOUCH':'DESKTOP'}`,canvas.width-pad,54)
    c.textAlign='left';c.imageSmoothingQuality='high'
    let y=104
    for(const row of rows){
      c.fillStyle=ink;c.font='bold 25px Microsoft YaHei, sans-serif';c.fillText(row.label,pad,y+38)
      y+=62
      for(const [i,item] of row.items.entries()){
        const x=pad+(i%cols)*(w+gap),top=y+Math.floor(i/cols)*(h+52),slot=w/item.images.length
        c.fillStyle='#e5e9e8';c.fillRect(x,top,w,h)
        for(const [j,url] of item.images.entries()){
          const im=new Image();im.src=url;await im.decode()
          const scale=Math.min((slot-2)/im.width,h/im.height),iw=scale*im.width,ih=scale*im.height
          c.drawImage(im,x+j*slot+(slot-iw)/2,top+(h-ih)/2,iw,ih)
        }
        c.fillStyle='#287568';c.font='bold 18px Consolas, monospace';c.fillText(String(i+1).padStart(2,'0'),x+3,top+h+28)
        c.fillStyle=ink;c.font='19px Microsoft YaHei, sans-serif';c.fillText(item.name,x+38,top+h+28,w-40)
      }
      y+=Math.ceil(row.items.length/cols)*(h+52)
    }
    return canvas.toDataURL('image/png')
  },{rows,kind,title,device})
  const file=`${device.id}-${kind}.png`
  await writeFile(path(file),png(url));return file
}

async function verify(browser,base,device){
  const {id,width,height,touch}=device
  const context=await browser.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch,deviceScaleFactor:touch?2:1})
  const page=await context.newPage(),result={...device,shots:[],sets:[],atlases:[],errors:[]}
  report.devices.push(result)
  const $=s=>page.locator(s)
  const fail=message=>{result.errors.push(message);console.error(id,message)}
  const check=(ok,message)=>{if(!ok)fail(message)}
  page.on('pageerror',e=>fail(e.stack||e.message))
  page.on('console',m=>{if(m.type()==='error')fail(m.text().slice(0,400))})
  page.on('response',r=>{if(r.status()>=400)fail(`${r.status()} ${r.url().slice(0,160)}`)})
  page.setDefaultTimeout(12000)
  const tick=(ms=0)=>page.evaluate(delay=>new Promise(done=>{
    const start=performance.now()
    function step(now){if(now-start>=delay)requestAnimationFrame(()=>done());else requestAnimationFrame(step)}
    requestAnimationFrame(step)
  }),ms)
  const ready=async()=>{
    await $('#load[hidden]').waitFor({state:'attached',timeout:120000});await tick()
    assert.equal(await page.evaluate(()=>innerWidth),width)
    await page.evaluate(()=>{
      window.wardrobePointers=new Set()
      document.addEventListener('pointerdown',e=>{if(e.isTrusted)window.wardrobePointers.add(e.pointerType)},true)
    })
  }
  async function hit(selector){
    const el=$(selector)
    if(touch&&selector.startsWith('#fit')){
      // Sticky stage and footer bound the usable scrolling area on a phone.
      await el.evaluate(node=>{
        if(!node.closest('.fitControls'))return
        const box=node.getBoundingClientRect(),dialog=document.querySelector('#overlay')
        const top=document.querySelector('#fitStage').getBoundingClientRect().bottom
        const bottom=document.querySelector('#fitting footer').getBoundingClientRect().top
        if(box.top<top||box.bottom>bottom)dialog.scrollTop+=box.top+box.height/2-(top+bottom)/2
      })
    }
    if(touch)await el.tap();else await el.click()
  }
  async function screenshot(name){
    await tick()
    const file=`${id}-${name}.png`
    const shot=await page.screenshot({path:path(file),scale:'css'})
    const {metrics}=inspect(shot)
    check(metrics.tones>50,`${file} blank UI`)
    const overflow=await page.evaluate(()=>[...document.querySelectorAll('#overlay[open],#fitting,.fitControls,.fitTools')]
      .filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>[e.id||e.className,e.clientWidth,e.scrollWidth]))
    check(!overflow.length,`${file} overflow ${JSON.stringify(overflow)}`)
    result.shots.push(file)
  }
  const memory=()=>page.evaluate(()=>Object.fromEntries(JSON.parse(localStorage.getItem('smu:encounters:v2')||'[]')))
  const closet=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('smu:closet:1')||'[]'))
  const draft=()=>page.evaluate(()=>{
    const get=id=>document.querySelector('#fit-'+id)
    const obj=Object.fromEntries(['hair','layer','design','outer','lower','shoe','bag'].map(k=>[k,Number(get(k).value)]))
    for(const k of ['hairTint','tint','pantsTint'])obj[k]=Number(document.querySelector(`[data-color="${k}"][aria-pressed="true"]`)?.value??0)
    obj.access=[...document.querySelectorAll('.fitExtras input:checked:not(#fit-helmet)')].reduce((mask,b)=>mask|(1<<Number(b.value)),0)
    obj.helmet=Number(get('helmet').checked);return obj
  })
  async function enter(from,sex,documentEntry=true){
    if(from==='pause')await hit('#pause')
    else{await hit('#roomTools');await hit('.arrange summary');assert.equal(await $('.arrange[open] #characterLook').count(),1)}
    assert.match(await $('#characterLook').innerText(),/角色外观/)
    if(documentEntry)await screenshot(from+'-entry')
    await hit('#characterLook');await $('#fitPreview').waitFor({state:'visible'});await tick(120)
    assert.equal(await $('#fitPreview').count(),1)
    if(documentEntry)await screenshot(`${sex}-editor`)
    result.pointerEvents=await page.evaluate(()=>[...window.wardrobePointers])
    assert(result.pointerEvents.includes(touch?'touch':'mouse'),`Pointer events: ${result.pointerEvents}`)
    if(result.errors.length)throw Error(result.errors[0])
  }
  const names=key=>$('#fit-'+key+' option').allTextContents()
  const pick=async(key,i)=>{
    const el=$('#fit-'+key)
    await el.selectOption({index:i});assert.equal(await el.evaluate(e=>e.selectedIndex),i)
  }
  const grab=async(file,ms=40)=>{
    if(ms===0)await page.clock.runFor(16)
    else await tick(ms)
    const url=await $('#fitPreview').evaluate(c=>{
      const gl=c.getContext('webgl2')
      if(!gl||gl.isContextLost()||c.width<160||c.height<200)throw Error('Unavailable WebGL preview')
      return c.toDataURL('image/png')
    })
    const raw=png(url),{thumb,metrics}=inspect(raw)
    if(file)await writeFile(path(file),raw)
    assert(metrics.tones>=35&&metrics.dark>=120&&metrics.bright>=250&&metrics.contrast>90,`${file} empty canvas ${JSON.stringify(metrics)}`)
    return {file,thumb,metrics}
  }
  async function identity(female){
    await hit('#hudMenu');await hit('#college');await hit('#gender'+Number(female));await hit('#later')
    await $('#overlay').waitFor({state:'hidden'});assert.equal((await memory()).female,female)
  }
  async function dorm(){
    await hit('#hudMenu');await hit('#directory');await hit('#site9');await hit('#floor3');await hit('#room2')
    await page.waitForFunction(()=>document.querySelector('#place').textContent.includes('303 宿舍'))
    await $('#roomTools').waitFor({state:'visible'})
  }

  try{
    await page.clock.install()
    await page.goto(base);await ready()
    const {fields,designNames,looks}=await page.evaluate(async()=>{
      const {fields,designNames}=await import('/src/actors/wardrobe/character-look.js')
      const {looks}=await import('/src/actors/wardrobe/character-editor.js')
      return {fields,designNames,looks}
    })
    assert.equal(looks.length,16)
    assert.equal(new Set(designNames).size,14)
    for(const female of [false,true]){
      const sex=female?'female':'male',prefix=`${id}/${sex}`,from=female?'dorm':'pause'
      const log={sex,from,hair:[],outfits:[],motions:[],rotation:[],persistence:{}}
      result.sets.push(log);await mkdir(path(prefix),{recursive:true})
      await identity(female)
      if(female)await dorm()
      await enter(from,sex)
      await hit('#fit-reset');assert.deepEqual(await draft(),fields)
      const hair=await names('hair'),sets=await names('set'),poses=await names('motion')
      assert.equal(new Set(hair).size,6)
      assert.deepEqual(hair,female?['高马尾','低马尾','丸子头','齐肩短发','柔顺长直发','微卷披肩发']:['自然蓬松中分','清爽碎发','三七侧分','蓬松微卷','运动短发','清爽露额'])
      assert.deepEqual(sets,[...looks.map(([name])=>name),'自由搭配'])
      assert.deepEqual(await names('design'),designNames)
      assert.deepEqual(poses,['站立','步行','慢跑','奔跑','自行车'])
      await hit('#fit-zoom');await screenshot(sex+'-head')
      const pairs=[]
      for(const [view,turns] of [['front',0],['side',2]]){
        for(let j=0;j<turns;j++)await hit('#fit-rotate')
        for(const [i,name] of hair.entries()){
          await pick('hair',i)
          const capture=await grab(`${prefix}/hair-${id2(i)}-${view}.png`)
          const item=log.hair[i]??={name,files:[]}
          item.files.push(capture.file);item[view]=capture.metrics
          pairs[i]??={};pairs[i][view]=capture.thumb
        }
      }
      for(const [i,pair] of pairs.entries()){
        const diff=pairs.map((q,j)=>i===j?1:Math.max(difference(pair.front,q.front,.77),difference(pair.side,q.side,.77)))
        log.hair[i].minChange=Math.min(...diff)
        check(log.hair[i].minChange>.002,`${prefix} similar hair ${i} and ${diff.indexOf(log.hair[i].minChange)}`)
      }
      for(let j=0;j<6;j++)await hit('#fit-rotate')
      await hit('#fit-zoom');await hit('#fit-reset')
      // Advance one frame per still so idle weight shifts cannot mimic a change of outfit or angle.
      await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now()+1000)))
      const refs=[]
      for(const [i,[name,changes]] of looks.entries()){
        await pick('set',i);assert.deepEqual(await draft(),{...fields,...changes},name)
        const {file,metrics,thumb}=await grab(`${prefix}/outfit-${id2(i)}.png`,0)
        const minChange=Math.min(1,...refs.map(ref=>difference(ref,thumb)))
        check(minChange>.003,`${prefix} visually unchanged preset ${name}`)
        refs.push(thumb);log.outfits.push({name,files:[file],metrics,minChange})
      }
      await hit('#fit-reset');assert.deepEqual(await draft(),fields)
      let front
      for(let i=0;i<8;i++){
        const {file,metrics,thumb}=await grab(`${prefix}/angle-${i*45}.png`,0)
        if(!i)front=thumb
        const delta=difference(thumb,front);if(i)check(delta>.01,`${prefix} no rotation at ${i*45}`)
        log.rotation.push({name:`${i*45}°`,files:[file],metrics,delta});await hit('#fit-rotate')
      }
      const back=await grab(`${prefix}/angle-360.png`,0)
      await page.clock.resume()
      log.rotationResidual=difference(back.thumb,front)
      check(log.rotationResidual<.075,`${prefix} failed full rotation`)
      await hit('#fit-rotate')
      for(const [i,name] of poses.entries()){
        await pick('motion',i)
        const a=await grab(`${prefix}/pose-${id2(i)}.png`,340)
        const b=await grab(`${prefix}/pose-${id2(i)}-next.png`,195)
        const moving=difference(a.thumb,b.thumb)
        if(i)check(moving>.008,`${prefix} frozen ${name} ${moving}`)
        log.motions.push({name,files:[a.file],next:b.file,metrics:a.metrics,moving})
        if(i===4)await screenshot(sex+'-bike')
      }
      await pick('motion',0);await tick(360)
      console.log(id,sex,'previewed',hair.length,'haircuts,',looks.length,'presets and',poses.length,'poses')

      const slot=Number(female)
      await pick('slot',slot);assert(await $('#fit-load').isDisabled())
      await pick('set',2);await pick('hair',hair.length-1)
      await hit('#fit-helmet');await hit('#fit-store')
      const saved=await draft();assert.deepEqual((await closet())[slot],saved)
      assert.equal(await $('#fit-status').innerText(),'已保存')
      const before=await grab(`${prefix}/saved.png`);await screenshot(sex+'-save')
      // Keep the random colour combination reproducible for this click only.
      await $('#fit-shuffle').evaluate((button,seed)=>{
        const random=Math.random
        button.addEventListener('click',()=>{Math.random=()=>(seed=seed*16807%2147483647)/2147483647},{capture:true,once:true})
        button.addEventListener('click',()=>{Math.random=random},{once:true})
      },female?97:5317)
      await hit('#fit-shuffle');const random=await draft()
      assert.notDeepEqual(random,saved)
      const shuffled=await grab(`${prefix}/random.png`)
      await hit('#fit-reset');assert.deepEqual(await draft(),fields)
      const reset=await grab(`${prefix}/reset.png`)
      await hit('#fit-load');assert.deepEqual(await draft(),saved)
      const restored=await grab(`${prefix}/restored.png`)
      log.changes=[before,shuffled,reset,restored].map((frame,i)=>({name:['保存方案','隨機穿搭','恢復模板','讀回方案'][i],files:[frame.file],metrics:frame.metrics}))
      const shuffledDelta=difference(before.thumb,shuffled.thumb),resetDelta=difference(before.thumb,reset.thumb),restoreDelta=difference(before.thumb,restored.thumb)
      check(shuffledDelta>.015&&resetDelta>.015&&restoreDelta<Math.min(shuffledDelta,resetDelta),`${prefix} unexpected save/shuffle/restore pixels`)
      log.persistence={slot,saved,random,shuffledDelta,resetDelta,restoreDelta}
      await hit('#fit-apply');await $('#overlay').waitFor({state:'hidden'});await tick(120)
      const m=await memory()
      for(const key in saved)assert.equal(m[key],saved[key],`Applied ${key}`)
      await screenshot(sex+'-applied')
      await enter(from,sex,false);assert.deepEqual(await draft(),saved)
      await hit('#fit-reset');await hit('#fit-cancel')
      await $(female?'.arrange summary':'#resume').waitFor({state:'visible'})
      await hit('#close');await tick()
      const unchanged=await memory()
      for(const key in saved)assert.equal(unchanged[key],saved[key],`Cancel changed ${key}`)
      log.persistence.cancelPreserved=true
    }
    const expected=result.sets[1].persistence.saved
    await enter('pause','female',false)
    await pick('slot',2);assert(await $('#fit-load').isDisabled())
    await hit('#fit-reset');await pick('layer',1);await pick('design',9);await pick('lower',1);await pick('shoe',2);await pick('bag',3)
    await hit('#fitting [data-color="hairTint"][value="2"]')
    await hit('#fitting [data-color="tint"][title="珊瑚红"]')
    await hit('#fitting [data-color="pantsTint"][title="松绿"]')
    await hit('#fitting .fitExtras input[value="0"]');await hit('#fit-store')
    const third=await draft()
    assert.deepEqual(third,{...fields,layer:1,design:9,lower:1,shoe:2,bag:3,hairTint:2,tint:0xea7866,pantsTint:0x254942,access:3})
    result.custom=third;await screenshot('custom-slot')
    await hit('#fit-cancel');await hit('#resume');await tick()
    await page.reload();await ready();await enter('pause','female',false)
    assert.equal((await memory()).female,true);assert.deepEqual(await draft(),expected)
    await pick('slot',2);await hit('#fit-load');assert.deepEqual(await draft(),third)
    await grab(`${id}/custom-loaded.png`)
    await pick('slot',1);await hit('#fit-reset');await hit('#fit-load');assert.deepEqual(await draft(),expected)
    await screenshot('reloaded');result.reloaded=true
    await hit('#fit-reset');await hit('#fit-apply');await tick()
    const resetMemory=await memory()
    for(const key in fields)assert.equal(resetMemory[key],fields[key],`Restore ${key}`)
    assert.deepEqual(await closet(),[...result.sets.map(s=>s.persistence.saved),third])
    result.resetPreservedSlots=true
    for(const [kind,title] of [['hair','髮型  /  正面與側面'],['outfits','穿搭  /  十六套預設'],['motions','姿態  /  動作切換'],['rotation','轉身  /  360° 預覽'],['changes','穿搭方案  /  存取對照']]){
      result.atlases.push(await sheet(page,device,kind,title,result.sets.map(s=>s[kind])))
    }
  }catch(e){
    fail(e.stack||String(e));await page.screenshot({path:path(id+'-failure.png'),scale:'css'}).catch(()=>{})
  }finally{await context.close()}
}

await mkdir(out,{recursive:true})
const cache=await mkdtemp(path('.vite-'))
let server,browser
try{
  server=await createServer({root,configFile:false,cacheDir:cache,logLevel:'error',optimizeDeps:{entries:['src/core/main.js']},
    server:{host:'127.0.0.1',port:0,hmr:false,watch:null,forwardConsole:false}})
  await server.listen()
  browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
  for(const device of devices)await verify(browser,server.resolvedUrls.local[0],device)
}catch(e){report.errors.push(e.stack||String(e))}
finally{
  await browser?.close();await server?.close()
  if(dirname(resolve(cache))===resolve(out))await rm(cache,{recursive:true,force:true,maxRetries:3})
  report.passed=report.devices.length===devices.length&&!report.errors.length&&report.devices.every(d=>!d.errors.length)
  await writeFile(path('checks.json'),JSON.stringify(report,null,2))
}
assert(report.passed,`Wardrobe checks failed. Details: ${path('checks.json')}`)
console.log('Wardrobe passed on both devices.',out)
