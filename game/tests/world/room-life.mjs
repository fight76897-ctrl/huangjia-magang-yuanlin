import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {navigationPage} from './navigation-page.mjs'
import {mkdirSync} from 'node:fs'

const out='local/test-output/room-life'
mkdirSync(out,{recursive:true})
const serve=await navigationPage({probe:{name:'room-life',enforce:'pre',transform(code,id){
  if(id.endsWith('/src/core/main.js'))return code.replace('openStop(firstStop)',`
    window.g={state,sites,enter,openStop,ui,residents,named,host:()=>host,quests,leave};memory.set('phone:hello');state.timeScale=0;state.hour=12;openStop(firstStop)`)
}}})
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
try{
  for(const mobile of [false,true]){
    const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1280,height:800},isMobile:mobile,hasTouch:mobile})
    const click=s=>mobile?page.tap(s):page.click(s),errors=[],tag=mobile?'mobile':'desktop'
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
    const url=await serve(page)
    await page.goto(url+'#room303');await page.waitForSelector('#load[hidden]',{state:'attached',timeout:75000})
    const inside=async name=>{
      await page.locator('#miniRoom').filter({hasText:name}).waitFor();await page.waitForTimeout(470)
      const data=await page.evaluate(()=>{
        const {inside:h}=g.state
        const tint=(hour,night,weather)=>{
          h.tick(8,.1,{...g.state,hour,night,weather})
          return [h.windows[0].color.getHex(),h.scene.getObjectByName('RoomKey').intensity]
        }
        return {points:h.interactions.map(p=>p.id),day:tint(12,0,0),night:tint(22,1,0),rain:tint(12,0,2),
          people:[...g.residents.people,...g.named.people,window.g.host()].filter(p=>p.root.visible&&p.root.parent===h.scene).map(p=>p.activity)}
      })
      assert(data.points.length>=3,name);assert(data.people.length,name+' unoccupied')
      for(const i of [0,1]){assert.notEqual(data.day[i],data.night[i]);assert.notEqual(data.day[i],data.rain[i])}
      console.log(tag,name,data.points,data.people)
      await page.screenshot({path:`${out}/${tag}-${data.points[0]}.jpg`,quality:82})
      await click('#roomTools');await page.waitForSelector('#roomLife')
      assert.equal(await page.locator('#roomLife button').count(),data.points.length)
      assert(await page.locator('#modal').evaluate(n=>n.scrollWidth<=n.clientWidth+1))
    }
    await inside('303 宿舍');await click('#life-tasks');await page.waitForSelector('#taskOverview');await click('#back')
    await click('#life-outfit');await page.selectOption('#fit-layer','3');await click('#fit-apply')
    await click('#roomTools');await click('#life-rest');await page.waitForFunction(()=>g.state.rest&&g.state.memory.get('base:room')===303)
    assert.equal(await page.evaluate(()=>g.state.hour),13)
    await page.goto(url+'#gate');await page.reload();await page.waitForSelector('#load[hidden]',{state:'attached',timeout:75000})
    await page.keyboard.press('j');await click('#resumeDorm');await page.locator('#miniRoom').filter({hasText:'303 宿舍'}).waitFor()
    assert.deepEqual(await page.evaluate(()=>[g.state.hour,g.state.memory.get('layer')]),[13,3])
    for(const [id,name,action] of [[24,'二楼小吃街','menu'],[1,'自习室','bookmark'],[20,'2F 局解实验室','atlas']]){
      await page.evaluate(([id,name])=>{g.state.hour=id===20?10:12;g.enter(g.sites[id],name,2)},[id,name])
      await inside(name);await click('#life-'+action);await page.waitForSelector('#lifeText');await click('#close')
    }
    // At the aisle edge a stool used to win both desk prompts.
    for(const [id,x,selector] of [['atlas',-1.39,'#lifeText'],['review',-1.39,'.med-deck'],['bones',2.03,'#classroom .class-model canvas']]){
      await page.waitForFunction(()=>!g.state.paused)
      const label=await page.evaluate(([id,x])=>{
        const point=g.state.inside.interactions.find(p=>p.id===id)
        g.state.pos.set(x,0,point.z)
        return point.label
      },[id,x])
      await page.waitForFunction(label=>g.state.near?.label===label,label)
      if(mobile)await click('#interact');else await page.keyboard.press('e')
      await page.waitForSelector(selector);await click('#overlay #close')
    }
    assert.deepEqual(errors,[]);await page.close()
  }
}finally{await browser.close()}
