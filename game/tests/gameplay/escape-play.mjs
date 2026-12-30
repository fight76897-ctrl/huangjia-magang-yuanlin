import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'
import {navigationPage} from '../world/navigation-page.mjs'

const output='local/test-output/phase3-guard'
mkdirSync(output,{recursive:true})
const serve=await navigationPage({probe:{name:'pursuit-hud',enforce:'pre',config:()=>({cacheDir:output+'/vite',build:{outDir:output}}),transform(code,id){
  if(!id.endsWith('/src/core/main.js'))return
  return code.replace('openStop(firstStop)',`memory.set('phone:hello');state.hour=17;state.syncClock=false;state.timeScale=0
    window.police={state,ui,rules,quests,openStop,look,renderer,enterDorm(distance){
      pursuit.update(t,0,state,rules.officers)
      const active=pursuit.guards.filter(g=>g.root.visible)
      if(!active.length)throw Error('No pursuit at entrance')
      for(const [i,g] of active.entries()){
        g.root.position.copy(state.pos);g.root.position.x+=i===active.length-1?distance:20+i
      }
      openStop('corridor');openStop('room303')
    },dispatch(n){
      for(let i=0;i<13+2*n;i++)rules.report(i,t)
      ui.clearNotice()
    }}
    openStop(firstStop)`)
}}})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
  for(const touch of [false,true]){
    const p=await browser.newPage({hasTouch:touch,isMobile:touch,viewport:touch?{width:390,height:844}:{width:1280,height:800}})
    if(!touch)await p.addInitScript(()=>Object.defineProperty(navigator,'maxTouchPoints',{get:()=>0}))
    const errors=[],click=s=>touch?p.tap(s):p.click(s)
    p.on('pageerror',e=>errors.push(e.message))
    await p.goto(await serve(p)+'#ruyi');await p.waitForSelector('#load[hidden]',{state:'attached',timeout:75000})
    async function check(name,n){
      await p.waitForFunction(n=>document.querySelector('#securityStars').textContent.length===n,n)
      const problems=await p.evaluate(()=>{
        const a=document.querySelector('#securityStatus').getBoundingClientRect()
        return [...document.querySelectorAll('#mission,#mpBar,#miniMap,#stick,#actions,#interact,#hudBar')].filter(e=>{
          const b=e.getBoundingClientRect()
          return b.width&&b.height&&b.left<a.right&&b.right>a.left&&b.top<a.bottom&&b.bottom>a.top
        }).map(e=>e.id).concat(a.left<0||a.right>innerWidth||a.bottom>innerHeight?['viewport']:[])
      })
      assert.deepEqual(problems,[],name)
      const {data}=PNG.sync.read(await p.screenshot({path:`${output}/${name}.png`,animations:'disabled'}))
      const colors=new Set();for(let i=0;i<data.length-4;i+=292)colors.add(data.readUInt32BE(i))
      assert(colors.size>140);assert(await p.evaluate(()=>police.renderer.info.render.calls>0))
    }
    await p.evaluate(()=>{police.quests.delivery.gift();police.dispatch(3)})
    await check(touch?'portrait':'desktop',3)
    await p.keyboard.press('F2');await p.waitForSelector('#securityStatus',{state:'hidden'});await p.keyboard.press('F2')
    if(touch){await p.setViewportSize({width:844,height:390});await check('landscape',3)}
    await p.evaluate(()=>{police.quests.current.cancel();police.enterDorm(15)})
    await p.waitForFunction(()=>police.state.securityLabel.includes('守在门口'))
    await check(touch?'guard-landscape':'guard-desktop',3)
    await click('#roomTools');await click('#life-outfit');await click('#fit-apply')
    await p.waitForFunction(()=>!police.state.paused);assert(await p.evaluate(()=>police.rules.wanted))
    await click('#roomTools');await click('#life-outfit');await p.selectOption('#fit-layer','3');await click('#fit-apply')
    await p.waitForFunction(()=>!police.rules.wanted&&!police.state.paused)
    assert.deepEqual(await p.evaluate(()=>[police.look().layer,police.state.memory.get('security:wanted'),police.rules.banned]),[3,false,0])
    await p.evaluate(()=>{police.openStop('ruyi');police.dispatch(5);police.enterDorm(15.01)})
    await p.waitForFunction(()=>police.state.securityLabel.includes('室内躲避'))
    await check(touch?'room-landscape':'room-desktop',5)
    await p.waitForFunction(()=>!police.rules.wanted)
    assert.deepEqual(errors,[]);await p.close()
    console.log(touch?'Touch':'Desktop','stars, F2, mission, door watch, unchanged vs new clothing and indoor escape passed')
  }
}finally{await browser.close()}
