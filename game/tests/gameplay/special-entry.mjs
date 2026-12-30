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
  const warning='虚构模拟 · 请勿模仿',hud='#demolitionHud',menu='#dm-pause:modal'
  const nav=name=>page.click(`${hud} nav [aria-label="${name}"]`)
  const focus=()=>page.evaluate(()=>document.activeElement.id)
  async function prompt(label){
    await page.waitForSelector(menu)
    assert.equal(await focus(),'dm-resume')
    assert.equal(await page.innerText(`${menu} strong`),warning)
    assert.equal(await page.isVisible('#courtPad'),false)
    assert.equal(await page.locator('#overlay[open],#handset[open],#dm-console[open]').count(),0)
    if(label)assert.equal(await page.innerText('#dm-confirm-action'),label)
    else assert.equal(await page.locator('#dm-confirm-action').count(),0)
  }
  async function resumed(mode,unlocked){
    await page.waitForSelector('#courtPad:visible')
    assert.equal(await page.locator('dialog[open]').count(),0)
    assert.equal(await page.getAttribute(hud,'data-mode'),mode)
    assert.equal(await page.getAttribute(hud,'data-unlocked'),String(unlocked))
  }
  async function exited(){
    await page.waitForSelector(hud,{state:'detached'})
    assert.equal(await page.locator('#dm-pause,#courtPad,#overlay[open]').count(),0)
  }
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
  assert.equal(await page.innerText('#demolitionWarning strong'),warning)
  assert.match(await page.innerText('#demolitionWarning'),/安全提示与免责声明/)
  assert.equal(await page.locator('#demolitionHud,#handset[open]').count(),0)
  assert.equal(await page.evaluate(()=>document.activeElement.id),'cancelDemolition')
  await snap('warning');await page.click('#cancelDemolition')
  await page.waitForSelector('#overlay',{state:'hidden'})
  await page.keyboard.press('u');await page.waitForSelector('#handset[open]')
  await type(specialCode.slice(1));await page.click(button)
  await page.waitForSelector(bar);assert.equal(await page.locator(bar).count(),5)
  assert.equal(await page.getAttribute('#demolitionHud','data-mode'),'foot')
  assert.equal(await page.innerText('#demolitionHud header span'),warning)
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
  await page.keyboard.down('Escape');await page.keyboard.down('Escape');await page.keyboard.up('Escape')
  await prompt()
  for(const key of ['u','x','f','r','Digit1'])await page.keyboard.press(key)
  await prompt()
  await page.keyboard.press('Shift+Tab');assert(await page.locator(`${menu} summary:focus`).count())
  await page.keyboard.press('Enter')
  assert.match(await page.innerText(`${menu} details[open]`),/与学校无隶属关系/)
  await snap('pause');await page.keyboard.press('Tab');assert.equal(await focus(),'dm-resume')
  await page.keyboard.press('Escape');await resumed('tank',true)
  await nav('退出特殊模式');await prompt('确认退出')
  await page.keyboard.press('Enter');await resumed('tank',true)
  await nav('重新开始');await prompt('确认重新开始')
  await page.keyboard.press('Escape');await resumed('tank',true)
  await page.keyboard.press('Escape');await prompt()
  await page.keyboard.press('Tab');assert.equal(await focus(),'dm-request-restart')
  await page.keyboard.press('Enter');await prompt('确认重新开始')
  assert.equal(await page.getAttribute(hud,'data-mode'),'tank')
  await page.keyboard.press('Shift+Tab');assert.equal(await focus(),'dm-confirm-action')
  await page.keyboard.press('Enter');await resumed('foot',false)
  assert.equal(await page.locator(bar+':disabled').count(),4)
  await page.keyboard.press('Escape');await prompt()
  await page.click('#dm-request-exit');await prompt('确认退出')
  await page.click('#dm-confirm-action');await exited()
  assert.equal(await page.getAttribute('#sound','title'),'关闭音效')
  await page.click('#sound');const muted=await page.evaluate(()=>edits.length)
  await type(specialCode);await page.click(button);await page.waitForSelector(bar)
  await page.keyboard.press('x');await page.waitForFunction(()=>document.querySelector('.dm-charge progress').position<1)
  await page.waitForFunction(()=>document.querySelector('.dm-charge progress').position===1)
  assert.equal(await page.evaluate(()=>edits.length),muted,'muted clip played')
  await page.setViewportSize({width:320,height:640})
  const note=page.locator('#demolitionHud header span')
  assert(await note.isVisible());assert.equal(await note.innerText(),warning)
  assert(await note.evaluate(el=>{
    const rect=node=>node.getBoundingClientRect(),box=rect(el),header=rect(el.closest('header'))
    return box.left>=header.left&&box.right<=header.right&&header.right<=rect(document.querySelector('#demolitionHud nav')).left&&
      header.bottom<=rect(document.querySelector('.dm-charge')).top
  }),'narrow warning overlaps controls')
  await nav('退出特殊模式');await prompt('确认退出')
  assert(await page.locator(menu).evaluate(el=>el.scrollWidth<=el.clientWidth&&el.clientHeight<=innerHeight))
  await snap('exit-narrow');await page.click('#dm-resume');await resumed('foot',false)
  await nav('退出特殊模式');await page.click('#dm-confirm-action');await exited()
  assert.deepEqual(errors,[])
  console.log('Phone key, text field, both direct entry timings, consent, five handheld slots, tank shell, existing sound playback, mute, pause, restart and exit passed')
}catch(error){
  console.error(errors,(await page.locator('body').innerText()).slice(-440))
  await page.screenshot({path:`${dir}/failed.png`});throw error
}finally{await browser.close()}
