import {chromium} from 'playwright'
import {readdirSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {guide} from '../../src/world/map/guide.js'
import {pressHud,revealHud} from '../presentation/hud-helper.mjs'
import {fromSource,legacySurvey,navigationOutput,navigationPage} from './navigation-page.mjs'

if(!fromSource&&!process.env.OFFLINE_HTML)assert.deepEqual(readdirSync('dist').filter(f=>f.endsWith('.html')),['index.html'])
const serve=await navigationPage({offline:process.env.OFFLINE_HTML||'dist/index.html'})
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
const errors=[]
try{
  for(const [width,height] of [[1440,900],[390,844]]){
    const mobile=width<500
    const page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,offline:true})
    page.setDefaultTimeout(14000)
    page.on('pageerror',e=>errors.push(e.message))
    const entry=await serve(page)
    page.on('request',r=>{if(/^https?:/.test(r.url())&&r.url()!==entry)errors.push(r.url())})
    page.on('console',e=>{if(e.type()==='error')errors.push(e.text())})
    const click=pressHud(page,mobile)
    async function checkMapAccess(){
      await revealHud(page,'#map')
      assert(await page.isEnabled('#map'))
      if(await page.isVisible('#hudPopup'))await click('#hudMenu')
    }
    const at=text=>page.waitForFunction(v=>document.querySelector('#place').textContent===v,text)
    const open=async key=>{
      await page.goto(entry+'#'+key)
      await page.waitForSelector('#load[hidden]',{state:'attached',timeout:90000})
    }
    async function snap(name){
      await page.screenshot({path:`${navigationOutput}/guide-${name}-${width}.png`})
    }
    await open('map');await page.waitForSelector('#bigmap')
    assert.equal(await page.locator('.guideRow').count(),46)
    for(const [w,h] of [[320,640],[844,390],[568,320],[width,height]]){
      await page.setViewportSize({width:w,height:h})
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
      const issues=await page.evaluate(()=>{
        const bounds=document.querySelector('#bigmap').getBoundingClientRect(),pins=Array.from(document.querySelectorAll('.poi'),b=>b.getBoundingClientRect())
        return pins.filter((a,i)=>a.left<bounds.left||a.right>bounds.right||a.top<bounds.top||a.bottom>bounds.bottom||
          pins.slice(i+1).some(b=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>.1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>.1)).length
      })
      assert.equal(issues,0,'Pin overlap at '+w)
    }
    await snap('map')
    async function checkRooms(query,expected){
      await page.fill('#guideSearch',query)
      const ids=await page.locator('.buildingRow:visible').evaluateAll(rows=>rows.map(row=>Number(row.dataset.site)))
      assert.deepEqual(ids,expected,query)
    }
    await checkRooms('4102',[17])
    await snap('room')
    await click('.buildingRow[data-site="17"] .guideGo');await at('春华堂四栋')
    await click('#map')
    await checkRooms('４１０２ 号',[17])
    await checkRooms('410',[])
    await checkRooms('1203',[2,3])
    await checkRooms('局解实验室',[20])
    await checkRooms('S1-12',[40])
    await checkRooms('16 号',[])
    assert.equal(await page.locator('.poi:visible').count(),2)
    await page.fill('#guideSearch','16');assert.equal(await page.locator('.poi:visible').count(),2)
    await page.fill('#guideSearch','许愿树');assert.equal(await page.locator('.poi:visible').getAttribute('data-key'),'16w')
    if(legacySurvey){
      await click('[data-key="16w"] .guideRoute');await page.waitForSelector('#marker');assert.match(await page.innerText('#marker'),/湿地公园/)
      await click('#map');await click('#original')
      const markers=await page.evaluate(async()=>{
        const image=document.querySelector('#atlas');await image.decode()
        const bounds=image.getBoundingClientRect(),ctx=document.createElement('canvas').getContext('2d')
        ctx.canvas.width=2048;ctx.canvas.height=1533;ctx.drawImage(image,0,0,2048,1533)
        return Array.from(document.querySelectorAll('.atlasPin'),pin=>{
          const box=pin.getBoundingClientRect(),u=(box.left+box.width/2-bounds.left)/bounds.width*2048,v=(box.top+box.height/2-bounds.top)/bounds.height*1533
          const rgb=ctx.getImageData(u-12,v-12,24,24).data
          let red=0;for(let i=0;i<rgb.length;i+=4)if(rgb[i]-rgb[i+1]>75&&rgb[i]>155)red++
          return [pin.dataset.key,red]
        })
      })
      assert.equal(markers.length,46);assert.deepEqual(markers.filter(([,red])=>red<270),[],'Red number is not under the interactive target')
      await snap('original')
      await click('.atlasPin[data-key="24"]');await at('春霖园（尚进书院）')
    }else{
      // The current UI navigates directly. Still check all source markers against the red numerals.
      const image=readFileSync(new URL('../../src/world/map/guide-original.jpg',import.meta.url))
      const missing=await page.evaluate(async({src,points})=>{
        const atlas=new Image();atlas.src=src;await atlas.decode()
        const ctx=document.createElement('canvas').getContext('2d')
        ctx.canvas.width=2048;ctx.canvas.height=1533;ctx.drawImage(atlas,0,0,2048,1533)
        return points.filter(({u,v})=>{
          const rgb=ctx.getImageData(u-12,v-12,24,24).data
          let red=0;for(let i=0;i<rgb.length;i+=4)if(rgb[i]-rgb[i+1]>75&&rgb[i]>155)red++
          return red<270
        }).map(p=>p.key)
      },{src:'data:image/jpeg;base64,'+image.toString('base64'),points:guide.map(({key,u,v})=>({key,u,v}))})
      assert.deepEqual(missing,[],'Guide points must coincide with the red numbers')
      await click('.guideRow[data-key="16w"] .guideGo');await at('湿地公园 · 西区')
      await click('#map');await click('.poi[data-key="24"]');await at('春霖园（尚进书院）')
    }
    await click('#interact');await at('春霖园 · 1 楼大堂');await click('#leave')
    for(const p of guide.filter(point=>!mobile||[13,14,16,21,24,26,28,29,35,36,40,43].includes(point.number))){
      await click('#map');await click(`.poi[data-key="${p.key}"]`);await at(p.name)
      if([13,14,16,21,24,26,35,36,40,43].includes(p.number))await snap(p.key)
      if([14,21,26,34,36].includes(p.number)){
        await page.waitForSelector('#interact:not([hidden])');await click('#interact');await page.waitForSelector('#leave')
        if(p.number===14){
          await click('#directory');await click('#room0');await at('学术厅 · 学术报告厅');await snap('hall');await click('#leave')
          await at('学术厅 · 1 楼大堂')
        }
        await click('#leave');await checkMapAccess()
      }
    }
    // Cross the outer wall into the open-air yard before taking the indoor door.
    for(const [key,site] of [['23','春草园'],['25','春晖园']]){
      await open(key);await page.waitForSelector('#interact:not([hidden])')
      await snap(key+'-portal')
      await page.keyboard.down('w')
      try{
        await page.waitForSelector('#interact[hidden]',{state:'attached'})
        await page.waitForFunction(s=>document.querySelector('#interact:not([hidden])')?.innerText==='进入'+s,site)
      }finally{await page.keyboard.up('w')}
      await snap(key+'-court');await click('#interact');await at(site+' · 1 楼大堂')
      await click('#leave');await checkMapAccess()
    }
    if(legacySurvey){
      await open('plan');await page.waitForSelector('#alignment[data-ready=true]')
      assert.equal(await page.locator('#planFocus optgroup option').count(),46)
      await page.selectOption('#planFocus','guide-26');await click('.pin3d[data-key="26"]');await at('陶然轩')
    }else{
      await open('map');await click('.guideRow[data-key="26"] .guideGo');await at('陶然轩')
    }
    await open('13');await at('图书馆')
    await open('16w');await at('湿地公园 · 西区')
    console.log(width,'guide marker overlay, navigation, room entrances and hash travel passed')
    await page.close()
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
