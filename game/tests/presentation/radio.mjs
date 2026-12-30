import assert from 'node:assert/strict'
import {announcement,captions,stations,tuning} from '../../src/presentation/audio/radio-program.js'
import audio from '../../src/presentation/audio/audio.json' with {type:'json'}
import {chromium} from 'playwright'
import {navigationPage} from '../world/navigation-page.mjs'

assert(new Set(Object.values(captions).flat()).size>=30)
for(const [id] of stations)assert(audio.tracks.some(t=>t.station===id))
const m=new Map(),r=tuning(m)
r.change(-1);assert.equal(r.id,'folk');r.change(0);assert.equal(tuning(m).id,'off');r.change(0);assert.equal(tuning(m).id,'folk')
for(const [k,h] of [['dawn',7],['morning',9],['noon',12],['dusk',17],['night',21]])assert(captions[k].includes(announcement({hour:h},1,0)))
assert(captions.rain.includes(announcement({raining:true},0,1)))
assert.equal(announcement({memory:new Map([['unsigned:chapter',3]])},0,2),captions.story[3])
assert.equal(announcement({progress:{level:18}},0,3),captions.reputation[4])
const serve=await navigationPage({probe:{name:'radio',enforce:'pre',transform(source,id){
  if(id.endsWith('/src/core/main.js'))return source.replace('openStop(firstStop)',`memory.set('phone:hello');openStop(firstStop);window.receiver={state,ui,changeMode,quests,travel,garage}`)
}}})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--mute-audio']})
try{
  const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(await serve(p)+'#north')
  for(let i=0;i<2;i++){
    await p.waitForSelector('#load[hidden]',{state:'attached',timeout:75000})
    if(i)await p.evaluate(()=>receiver.travel({x:5.49,z:32,yaw:0}))
    assert(await p.evaluate(()=>receiver.changeMode('car')))
    await p.waitForSelector('#campusRadio:visible')
    if(i){assert.equal(await p.evaluate(()=>receiver.state.radioStation),'folk');break}
    await p.keyboard.press(']');assert.match(await p.innerText('#campusRadio'),/电子/)
    await p.tap('#campusRadio [title="下一台"]');assert.match(await p.innerText('#campusRadio'),/民谣/)
    await p.tap('#campusRadio [title="电台开关"]');assert.equal(await p.evaluate(()=>receiver.state.radioStation),'off')
    await p.keyboard.press('Backslash');await p.waitForSelector('#campusRadio span:visible')
    for(const [width,height] of [[390,844],[844,390],[1280,800]]){
      await p.setViewportSize({width,height});await p.waitForTimeout(190)
      const blocked=await p.evaluate(()=>{
        const a=document.querySelector('#campusRadio').getBoundingClientRect()
        return [...document.querySelectorAll('#stick,#miniMap,#hudBar,#speed,#interact,#actions')].filter(e=>{
          const b=e.getBoundingClientRect();return b.width>0&&a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom
        }).map(e=>e.id)
      })
      assert.deepEqual(blocked,[]);await p.screenshot({path:`local/test-output/phase3-radio/08-radio-${width}.jpg`,quality:71})
    }
    await p.evaluate(()=>{receiver.state.racing=true});await p.waitForSelector('#campusRadio',{state:'hidden'})
    await p.evaluate(()=>{receiver.state.racing=false;receiver.changeMode('walk',null,true)})
    await p.reload()
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
