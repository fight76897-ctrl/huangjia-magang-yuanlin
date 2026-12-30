import {chromium} from 'playwright'
import {PNG} from 'pngjs'
import {mkdirSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {revealHud} from '../presentation/hud-helper.mjs'
import {saveKey} from '../../src/gameplay/economy/commerce-wallet.js'

const url=new URL(process.env.OFFLINE_HTML||'dist/index.html',new URL('../../',import.meta.url)),html=readFileSync(url)
console.log('Offline HTML',createHash('sha256').update(html).digest('hex'),'handsBusy',html.includes('handsBusy'))
const legacy=process.argv.includes('--legacy')
const out='local/test-output/commerce-offline/'+(legacy?'legacy':'new')
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1366,height:800},offline:true}),errors=[]
  if(legacy)await page.addInitScript(key=>{
    if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify({bank:100000,cash:1000,card:0,history:[]}))
  },saveKey)
  page.setDefaultTimeout(18000)
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
  const click=s=>page.click(s)
  const hud=async s=>(await revealHud(page,s)).click()
  const save=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),saveKey)
  const closed=()=>page.waitForSelector('#overlay',{state:'hidden'})
  const ready=()=>page.waitForSelector('#load[hidden]',{state:'attached',timeout:70000})
  async function shot(name){
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
    const png=PNG.sync.read(await page.screenshot({path:`${out}/${name}.png`}))
    const colors=new Set()
    for(let i=0;i<png.data.length;i+=404)colors.add(png.data.readUInt32BE(i))
    assert(colors.size>150,name+' blank');console.log(name,colors.size)
  }
  async function room(name){
    await closed();await hud('#directory')
    if(await page.locator('#site24').count())await click('#site24')
    await page.locator('#modal button').filter({hasText:name}).first().click()
    await closed();await page.waitForFunction(name=>document.querySelector('#place').textContent.includes(name),name)
  }
  async function tool(name){
    await closed();await hud('#roomTools')
    await page.locator('#modal button').filter({hasText:name}).first().click()
    await page.waitForSelector('.cm')
  }
  await page.goto(url.href+'#ruyi');await ready();assert.equal(await page.evaluate(()=>navigator.onLine),false)
  await room('中国银行');await shot('bank');await tool('ATM · 取款')
  await click('[data-amount="500"]');await shot('atm');await click('#cm-submit');await closed()
  assert.equal((await save()).cash,legacy?1500:700)
  assert.equal((await save()).bank,legacy?99500:1500)
  await tool('ATM · 存款');await page.fill('#cm-amount','257');await click('#cm-submit');await closed()
  assert.equal((await save()).cash,legacy?1243:443)
  assert.equal((await save()).bank,legacy?99757:1757)
  await tool('查询余额');await shot('history');await click('#close')
  await room('可玛特超市');await shot('komart');await tool('拿取购物篮');await click('#cm-take')
  await tool('冷藏饮料');await click('[data-more="water"]');await click('#add-water');await shot('drinks');await click('#cm-go')
  await tool('运动用品');await click('#add-ball');await click('#cm-go')
  await tool('收银台');await shot('basket');await click('#cm-next');await shot('scan');await click('#pay-cash')
  assert.equal((await save()).cash,legacy?1150:350);await click('#cm-bag');await click('#use-water');await closed()
  assert.equal((await save()).bag.water,1);await hud('#bag');await click('#use-ball');await closed();await shot('gear')
  const before=await save();await page.reload();await ready();await hud('#bag');await page.waitForSelector('#use-ball')
  assert.deepEqual(await save(),before);await shot('saved');await click('#close')
  await room('7-Eleven');await shot('seven');await tool('方便食品');await click('#cm-take');await click('#add-fish');await click('#cm-go')
  await tool('收银台');await click('#cm-next');await click('#pay-bank');await shot('receipt')
  assert.equal((await save()).bank,legacy?99749:1749);await click('#cm-bag');await click('#use-fish');await closed()
  assert.equal((await save()).bag.fish,undefined);assert.deepEqual(errors,[])
  console.log('Full offline commerce passed, no HTTP requests or console errors')
}finally{await browser.close()}
