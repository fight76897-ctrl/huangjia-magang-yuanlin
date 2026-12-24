import assert from 'node:assert/strict'
import {pressHud} from '../presentation/hud-helper.mjs'
import {build} from 'vite'
import {chromium} from 'playwright'
import {viteSingleFile} from 'vite-plugin-singlefile'
import {compressModels} from '../../tools/build/offline-game.mjs'
import {PNG} from 'pngjs'
import {mkdirSync} from 'node:fs'

mkdirSync('local/test-output',{recursive:true})
const probe={name:'free-roam',enforce:'pre',transform(code,id){
  if(id.endsWith('/src/core/main.js'))return code.replace('openStop(firstStop)',`window.gameTest={state,openStop,enter,travel,sites,nightEntriesBySite,hero,crowd,security,k,ui,changeMode,proximity,finish};openStop(firstStop)`)
}}
const {output}=await build({configFile:false,plugins:[probe,viteSingleFile()],build:{write:false},logLevel:'error'})
const html=compressModels(output.find(f=>f.fileName==='index.html').source)
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
  for(const width of [1120,390]){
    const mobile=width===390,errors=[]
    const p=await browser.newPage({viewport:{width,height:mobile?844:700},isMobile:mobile,hasTouch:mobile})
    p.on('pageerror',err=>{console.error(err);errors.push(err.message)})
    p.setDefaultTimeout(25000)
    await p.route('**/*',r=>r.fulfill({contentType:'text/html',body:html}))
    await p.goto('http://roam.test/')
    await p.waitForSelector('#load[hidden]',{state:'attached'})
    const tick=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
    const click=pressHud(p,mobile)
    async function shot(name){
      const snap=PNG.sync.read(await p.screenshot({path:`local/test-output/play-${width}-${name}.png`}))
      const colors=new Set()
      for(let i=0;i<snap.data.length;i+=720)colors.add(snap.data.readUInt32BE(i))
      assert(colors.size>130,name+' blank')
    }
    async function go(key,hour=10.5){
      await p.evaluate(([key,hour])=>{gameTest.state.hour=hour;gameTest.openStop(key)},[key,hour]);await tick()
      console.log(width,key,await p.locator('#interact').textContent())
    }
    await click('#college');await click('#gender1');await click('#school0');await shot('school');await click('#later');await tick()
    const info=await p.evaluate(()=>{
      const {k,nightEntriesBySite,crowd,state}=gameTest
      return [k.benches.length,nightEntriesBySite.windows.size,crowd.people.filter(s=>s.visitor!=null).length,state.memory.school]
    })
    console.log(info);assert(info[0]>10);assert.equal(info[1],14);assert.equal(info[2],5)
    assert.equal(await p.locator('#walkLabels,#nearbyBuildings,#marker,#toast,#referencePhoto,#survey').count(),0)
    await click('#journal');await p.waitForSelector('#bulletin');await click('#close');await tick()
    await click('#map');await p.waitForSelector('#bigmap canvas');await click('#close');await tick()
    for(const mode of ['board','bike','scooter','car','walk']){
      if(!mobile&&mode==='walk')await p.keyboard.press('KeyF')
      else{await click('#transport');await click('#ride-'+mode)}
      await tick();assert.equal(await p.evaluate(()=>gameTest.state.mode),mode)
      await shot(mode)
    }
    await go('lecture');await click('#interact');await click('#ms-read');await click('#close');await tick()
    await p.waitForFunction(()=>gameTest.state.near?.label.includes('期末'))
    await click('#interact');await shot('exam');await click('#close')
    await go('donations');await click('#interact');await p.waitForSelector('#ms-teach');await click('#close')
    await go('club',18);await click('#interact');await p.waitForSelector('#comic-club');await shot('club');await click('#close')
    for(const [key,panel,invited] of [['bench','benchExit'],['cat0','petSession'],['gym','fitnessGame'],['court','basketballGame'],['dance','danceGame',true],['dragon','outdoorSport',true]]){
      await go(key,key==='dance'?18:10.5)
      await click('#interact');if(invited)await click('#ms-join')
      await p.waitForSelector('#'+panel);await tick()
      if(key!=='bench')await p.keyboard.press('Space')
      await tick();await shot(key)
      await p.keyboard.press('Escape');await tick()
      assert(!await p.evaluate(()=>gameTest.state.activity))
    }
    await go('guard');await click('#interact');await p.waitForSelector('#ask');await click('#close')
    await go('study',22);assert.equal(await p.evaluate(()=>gameTest.state.inside.room),'自习室')
    await go('guard');await click('#weather');await click('#envTab1');await click('#curfew');await click('#envDone');await tick()
    await go('study',22);await p.waitForSelector('#ok');await click('#ok')
    await go('room303',0);await click('#vault');await p.waitForSelector('#vault:enabled');await shot('window');await click('#vault')
    await p.waitForFunction(()=>gameTest.state.inside?.room==='303 宿舍')
    for(const key of ['swans','herd','basketball','stairs']){await go(key);await shot(key)}
    assert.deepEqual(errors,[]);await p.close()
  }
}finally{await browser.close()}
