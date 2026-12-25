import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
import manifest from '../../src/presentation/audio/audio.json' with {type:'json'}
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {specialCode} from '../../src/gameplay/interaction/campus-rules.js'

const dir='local/test-output/special-entry'
mkdirSync(dir,{recursive:true})
const path=process.env.OFFLINE_HTML||'dist/index.html'
const source=readFileSync(path,'utf8')
for(const clip of manifest.sfx)assert(source.includes(readFileSync('src/presentation/audio/'+clip.file).toString('base64')),clip.id)
for(const file of ['aggregate','broken-brick','blast-cloud'])assert(source.includes(readFileSync(`src/gameplay/demolition/${file}.png`).toString('base64')),file)
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader','--mute-audio']})
const page=await browser.newPage({offline:true,viewport:{width:1280,height:720}}),errors=[]
page.setDefaultTimeout(45000)
page.on('pageerror',e=>{if(!errors.includes(e.message))errors.push(e.message)})
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,360))})
try{
  await page.addInitScript(()=>{
    window.edits=[];window.samples=[];window.loops=[]
    const start=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args){
      if(this.buffer&&args.length===3&&!this.loop){window.edits.push(this.playbackRate.value);window.samples.push(+this.buffer.duration.toFixed(3))}
      if(this.loop&&this.loopEnd)window.loops.push(this.loopEnd)
      return start.call(this,...args)
    }
  })
  await page.goto(pathToFileURL(path).href+'#north',{timeout:90000})
  await page.waitForSelector('#load[hidden]',{state:'attached',timeout:90000})
  const snap=name=>page.screenshot({path:`${dir}/${name}.png`})
  const type=text=>page.keyboard.type(text,{delay:36})
  const button='#startDemolition',bar='.dm-arsenal button:visible'
  async function code(value){
    await page.keyboard.press('Enter');await page.fill('#dm-console input',value);await page.keyboard.press('Enter')
    await page.waitForSelector('#courtPad:visible')
  }
  await page.keyboard.press('u');await page.waitForSelector('#handset[open]')
  await page.keyboard.press('u');await page.waitForSelector('#handset',{state:'hidden'})
  await page.keyboard.press('Escape');await page.click('#secret')
  await page.locator('#secretCode').focus();await type(specialCode)
  assert.equal(await page.inputValue('#secretCode'),specialCode)
  assert.equal(await page.locator(button).count(),0,'typing in a form must not launch the round')
  await page.click('#close');await page.waitForSelector('#overlay',{state:'hidden'})
  await type(specialCode);await page.waitForSelector('#demolitionWarning')
  assert.equal(await page.locator('#demolitionHud,#handset[open]').count(),0)
  assert.equal(await page.evaluate(()=>document.activeElement.id),'cancelDemolition')
  await snap('warning');await page.click('#cancelDemolition')
  await page.waitForSelector('#overlay',{state:'hidden'})
  await page.keyboard.press('u');await page.waitForSelector('#handset[open]')
  await type(specialCode.slice(1));await page.click(button)
  await page.waitForSelector(bar);assert.equal(await page.locator(bar).count(),5)
  assert.equal(await page.getAttribute('#demolitionHud','data-mode'),'foot')
  assert.equal(await page.locator(bar+':disabled').count(),4)
  await code('THUGSTOOLS')
  for(let i=0;i<5;i++){
    await page.keyboard.press(String(i+1))
    const selected=page.locator(bar).nth(i)
    assert.equal(await selected.getAttribute('aria-pressed'),'true')
    assert.equal(await page.textContent('.dm-charge b'),await selected.getAttribute('aria-label'))
  }
  await code('PANZER');assert.equal(await page.locator(bar).count(),1)
  await page.keyboard.press('r');await page.keyboard.press('Digit4')
  assert.equal(await page.textContent('.dm-charge b'),'坦克炮')
  await page.click(bar);await page.keyboard.press('x')
  await page.waitForFunction(()=>edits.includes(.5));await snap('firing')
  await page.waitForFunction(()=>samples.includes(1.3)&&samples.includes(3.36)&&loops.includes(57.6))
  await page.waitForFunction(()=>document.querySelector('.dm-charge progress').position===1)
  await code('BIGBANG');await page.waitForFunction(()=>samples.includes(1.382))
  await code('LEAVEMEALONE')
  await page.keyboard.press('Escape');await page.waitForSelector('#demolitionHud',{state:'detached'})
  assert.equal(await page.getAttribute('#sound','title'),'关闭音效')
  await page.click('#sound');const muted=await page.evaluate(()=>edits.length)
  await type(specialCode);await page.click(button);await page.waitForSelector(bar)
  await page.keyboard.press('x');await page.waitForFunction(()=>document.querySelector('.dm-charge progress').position<1)
  await page.waitForFunction(()=>document.querySelector('.dm-charge progress').position===1)
  assert.equal(await page.evaluate(()=>edits.length),muted,'muted clip played')
  await page.keyboard.press('Escape');await page.waitForSelector('#demolitionHud',{state:'detached'})
  assert.deepEqual(errors,[])
  console.log('Phone key, text field, both direct entry timings, consent, five handheld slots, tank shell, existing sound playback and mute passed')
}catch(error){
  console.error(errors,(await page.locator('body').innerText()).slice(-440))
  await page.screenshot({path:`${dir}/failed.png`});throw error
}finally{await browser.close()}
