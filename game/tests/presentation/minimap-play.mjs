import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {navigationPage} from '../world/navigation-page.mjs'

const out='local/test-output/minimap-play'
mkdirSync(out,{recursive:true})
const serve=await navigationPage({probe:{name:'map-check',enforce:'pre',transform(code,id){
  if(id.endsWith('/src/core/main.js'))return code.replace('openStop(firstStop)',`
    memory.set('phone:hello');state.timeScale=0
    window.check={state,openStop,quests,rules,mp,scene,changeMode}
    openStop(firstStop)`)
}}})
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
try{
  for(const touch of [false,true]){
    const page=await browser.newPage({viewport:touch?{width:390,height:844}:{width:1280,height:800},hasTouch:touch,isMobile:touch})
    if(!touch)await page.addInitScript(()=>Object.defineProperty(navigator,'maxTouchPoints',{get:()=>0}))
    const errors=[],click=selector=>touch?page.tap(selector):page.click(selector)
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
    const url=await serve(page)
    await page.goto(url+'#ruyi');await page.waitForSelector('#load[hidden]',{state:'attached',timeout:90000})
    page.setDefaultTimeout(14000)
    const shot=name=>page.screenshot({path:`${out}/${page.viewportSize().width}-${name}.png`})
    const layout=async()=>{
      const bad=await page.evaluate(()=>{
        const map=document.querySelector('#miniMap').getBoundingClientRect()
        const found=[...document.querySelectorAll('#stick,#hudBar,#mission,#mpBar,#actions,#interact,#hudContext,#securityStatus')]
        return found.filter(el=>{
          const b=el.getBoundingClientRect()
          return b.width&&b.height&&map.left<b.right&&map.top<b.bottom&&map.right>b.left&&map.bottom>b.top
        }).map(el=>el.id)
      })
      assert.deepEqual(bad,[],`${page.viewportSize().width} HUD conflicts: ${bad}`)
    }
    await layout()
    for(const type of ['dorm','shop','food'])assert(await page.locator('.miniPin.'+type).count()>0,type)
    const before=await page.evaluate(()=>check.state.pos.toArray())
    const arrows=async color=>page.waitForFunction(color=>{
      const {state,scene}=check,m=scene.getObjectByName('MissionArrows')
      if(color==null)return !m.count
      const path=state.waypoint?.way?.path??state.goalPath
      if(!m.count||!path?.[1]||m.material.color.getHex()!==color)return false
      const [x,z]=path[1],a=m.instanceMatrix.array
      // The first chevron lies on the line through the player and the next waypoint.
      return Math.abs((a[12]-state.pos.x)*(z-state.pos.z)-(a[14]-state.pos.z)*(x-state.pos.x))<.02
    },color)
    await click('#miniMap');await click('#pickDestination');await click('.poi[data-key="13"]')
    await page.waitForSelector('.miniPin.destination.edge');assert.deepEqual(await page.evaluate(()=>check.state.pos.toArray()),before)
    const pixels=()=>page.locator('#mapDisc canvas').evaluate(c=>{
      const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data
      let blue=0;for(let i=0;i<a.length;i+=4)if(a[i]===22&&a[i+1]===100&&a[i+2]===230)blue++
      return blue
    })
    assert(await pixels()>100,'Missing route pixels')
    await arrows(0x1664e6)
    await shot('route')
    const old=await page.locator('#mapNorth').getAttribute('style')
    await page.evaluate(()=>{check.state.yaw+=Math.PI/2})
    await page.waitForFunction(old=>document.querySelector('#mapNorth').getAttribute('style')!==old,old)
    await click('#miniMap');await shot('full');await click('#clearDestination');await click('#close')
    await page.waitForSelector('.miniPin.destination',{state:'detached'});assert.equal(await pixels(),0)
    await arrows(null)
    await click('#miniMap');await page.fill('#guideSearch','不存在的地点')
    const map=page.locator('#bigmap canvas'),{width,height}=await map.boundingBox()
    const tap=(x,y)=>map[touch?'tap':'click']({position:{x,y}})
    await tap(10,10);await page.waitForSelector('.mapHint:not([hidden])')
    await tap(width*870/1400,height*175/1060);await page.waitForSelector('#miniDistance')
    assert(await pixels()>100)
    await page.evaluate(()=>{check.openStop('room303')});await page.waitForSelector('#miniRoom');await layout()
    assert.equal(await page.innerText('#miniRoom'),'春风园・3楼・303 宿舍')
    await page.evaluate(()=>{check.openStop('gate');check.quests.delivery.gift()})
    await page.waitForSelector('.miniPin.mission.edge');await page.waitForSelector('#miniDistance')
    await arrows(0x1664e6)
    await layout();await shot('mission')
    if(touch){
      // A touchscreen laptop can have a fine primary pointer and a touch HUD simultaneously.
      await page.setViewportSize({width:1040,height:650})
      await page.evaluate(()=>{
        const badge=document.querySelector('#mpBadge')
        badge.hidden=false;badge.textContent='房间 · 2 人';document.querySelector('#voiceMic').hidden=false
      })
      await layout();await shot('hybrid-room')
      assert(await page.evaluate(()=>{
        const bar=document.querySelector('#mpBar').getBoundingClientRect()
        return bar.top>document.querySelector('#mission').getBoundingClientRect().bottom&&bar.height<50
      }))
      await page.evaluate(()=>{document.querySelector('#mpBadge').hidden=true;document.querySelector('#voiceMic').hidden=true})
      await page.setViewportSize({width:844,height:390})
      await page.evaluate(()=>{check.state.memory.set('phone:hello',false);check.quests.welcome()})
      await page.waitForSelector('.ph-banner');await page.locator('.ph-banner').evaluate(b=>Promise.all(b.getAnimations().map(a=>a.finished)))
      assert(await page.evaluate(()=>{
        const card=document.querySelector('.ph-banner').getBoundingClientRect()
        return ['hudBar','mission','miniMap','phone'].every(id=>{
          const b=document.getElementById(id).getBoundingClientRect()
          return b.right<=card.left||b.left>=card.right||b.top>=card.bottom||b.bottom<=card.top
        })
      }))
      await shot('notification');await click('#hudMenu')
      assert(!await page.isVisible('.ph-banner'))
      await page.locator('#directory').tap({trial:true})
      await click('#hudMenu');await click('.ph-banner');await page.waitForSelector('#handset[open]')
      await page.keyboard.press('u');await page.waitForSelector('#handset',{state:'hidden'})
      await page.setViewportSize({width:390,height:844})
    }
    assert(await page.evaluate(()=>check.changeMode('car')))
    assert.equal(await page.evaluate(()=>check.quests.hand.active),false)
    await page.keyboard.down('c')
    await page.waitForFunction(()=>parseFloat(document.querySelector('#mapNorth').style.top)<1)
    await page.keyboard.up('c')
    await page.waitForFunction(()=>parseFloat(document.querySelector('#mapNorth').style.top)>99)
    await layout();await shot('car')
    await page.evaluate(()=>check.changeMode('walk'))
    if(touch)for(const [width,height] of [[844,390],[568,320],[320,640],[390,844]]){
      await page.setViewportSize({width,height});await layout();await shot('mission')
    }
    await click('#miniMap');await click('#clearDestination');await click('#close');await arrows(0xffd27a)
    await click('#miniMap');await click('.guideRow[data-key="24"] .guideRoute');await arrows(0x1664e6)
    await page.evaluate(()=>check.openStop('24'));await arrows(0xffd27a)
    await page.evaluate(()=>{check.quests.current.cancel();check.openStop('ruyi')})
    await page.waitForSelector('.miniPin.mission',{state:'detached'})
    await click('#miniMap');await click('.guideRow[data-key="24"] .guideRoute')
    await page.waitForSelector('.miniPin.destination:not(.edge)')
    await page.evaluate(()=>check.openStop('24'))
    await page.waitForSelector('#miniDistance',{state:'hidden'})
    await page.evaluate(()=>check.openStop('ruyi'))
    // Feed the actual remote-player interpolator a same-campus snapshot and a room change.
    for(const inside of ['', '春风园|3|303 宿舍']){
      await page.evaluate(inside=>{
        const {mp,state:{pos},scene}=check
        mp.remotes.applySnapshot({id:'peer',name:'同学',m:'walk',x:pos.x+42,y:0,z:pos.z-25,in:inside})
        mp.remotes.update(1,.04,{roomKey:'',scene,eye:pos})
      },inside)
      await page.waitForSelector('.miniPin.friend',{state:inside?'detached':'visible'})
      if(!inside)await shot('friend')
    }
    await page.evaluate(()=>{check.mp.remotes.clear();check.rules.brawl(15,0)})
    await page.waitForSelector('.miniPin.guard');await layout();await shot('pursuit')
    assert.deepEqual(errors,[]);await page.close();console.log(touch?'touch':'desktop','minimap checks passed')
  }
}finally{await browser.close()}
