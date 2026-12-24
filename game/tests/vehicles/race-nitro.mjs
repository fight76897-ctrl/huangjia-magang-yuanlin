// Drive the real input handlers, inventory, race and drift systems with a controlled game clock.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {createServer} from 'vite'

const out='local/test-output/party-a/race-nitro'
mkdirSync(out,{recursive:true})
const probe={name:'race-nitro-test',enforce:'pre',transform(code,id){
  if(!id.endsWith('/src/core/main.js'))return
  const marker='renderer.setAnimationLoop(frame)'
  assert(code.includes(marker),'Missing frame loop')
  return code.replace(marker,`{
    frame(prev+50);frame(prev+50)
    let time=t,consumed=false
    window.addEventListener('keydown',e=>{if(e.code==='KeyN')consumed=e.defaultPrevented})
    window.nitroTest={state,quests,party,
      ride(mode){
        // Dismounting parks the previous vehicle at its current position.
        travel({x:27,z:{walk:-92,bike:-126,scooter:-160,car:-194}[mode],yaw:0,field:true})
        if(!changeMode(mode))throw Error('Cannot mount '+mode+' '+JSON.stringify({from:state.mode,position:pos,ban:rules.banned,fall:!!state.fall}))
      },
      start(mode){raceLaunch({race:mode==='bike'?'dorms':'avenue'},null,null,null,{mode,seats:2})},
      drive(n){
        const render=renderer.render
        try{renderer.render=()=>{};for(let i=0;i<n;i++)frame(prev+50)}finally{renderer.render=render}
        time=t;return state.speed
      },
      // Supply a sustained slide independently of frame rate, road geometry and steering.
      step(n=1,slide=false){
        state.drift={on:slide,slip:slide?.46:0}
        for(let i=0;i<n;i++)quests.update(time+=.05,.05,10)
      },
      read(){
        const bar=document.querySelector('#nitroGauge'),button=document.querySelector('#gadgets button[title="氮气冲刺"]')
        return {mode:state.mode,race:quests.current?.id==='race',racing:!!state.racing,hold:!!state.hold,
          active:!!state.nitro,tune:state.tune,stock:quests.drift.stock,kick:quests.drift.kicking,
          bottles:quests.gear.count('nitro'),saved:JSON.parse(localStorage.getItem('smu:gear:1')).count.nitro,
          gauge:!bar.hidden,button:!button.hidden&&!button.parentElement.hidden,total:Number(button.querySelector('em').textContent),
          fill:parseFloat(bar.querySelector('i').style.width)||0,burning:bar.classList.contains('burning'),
          pips:bar.querySelectorAll('em.full').length,consumed}
      }
    }
  }`)
}}
const server=await createServer({configFile:false,plugins:[probe],cacheDir:out+'/vite',logLevel:'error',
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null,forwardConsole:false},optimizeDeps:{entries:['src/core/main.js']}})
let browser
try{
  await server.listen()
  browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
  const page=await browser.newPage({viewport:{width:1200,height:780}}),errors=[]
  page.on('pageerror',e=>errors.push(e.stack))
  await page.goto(server.resolvedUrls.local[0]+'#gate',{timeout:90000})
  await page.waitForFunction(()=>window.nitroTest&&document.querySelector('#load[hidden]'),null,{timeout:90000})
  await page.evaluate(()=>nitroTest.quests.gear.add('nitro',4))
  const button=page.locator('#gadgets button[title="氮气冲刺"]')
  const key=()=>page.keyboard.press('n')
  const step=(n=1,slide=false)=>page.evaluate(([n,slide])=>nitroTest.step(n,slide),[n,slide])
  async function check(label,bottles,expected){
    const state=await page.evaluate(()=>nitroTest.read())
    for(const [field,value] of Object.entries({bottles,saved:bottles,...expected})){
      assert.equal(state[field],value,`${label}: ${field} expected ${value}, got ${JSON.stringify(state)}`)
    }
    return state
  }
  const off={active:false,stock:0,kick:false,gauge:false,button:false,tune:1}
  const ended={...off,race:false,racing:false,hold:false}
  async function start(mode,bottles){
    await page.evaluate(mode=>nitroTest.start(mode),mode);await step(3)
    await key();await step(4,true)
    await check(`${mode} countdown`,bottles,{mode,racing:true,race:true,hold:true,active:false,stock:0,kick:false,consumed:false})
    await step(57)
    await check(`${mode} green light`,bottles,{mode,hold:false,race:true,active:false,stock:0,kick:false,gauge:mode!=='bike',button:mode!=='bike'&&bottles>0,
      fill:0,pips:0,burning:false,tune:1})
  }
  async function exit(bottles,method='cancel'){
    if(method==='cancel')await page.locator('#mission button[aria-label="放弃任务"]').dblclick()
    else await page.evaluate(method=>nitroTest.quests.current[method](),method)
    await check(`immediate exit ${method}`,bottles,{...ended,burning:false,fill:0,pips:0})
    await key();await step(8,true);await step(3)
    await check('driving after exit',bottles,{...ended,consumed:false})
  }

  for(const mode of ['walk','bike','scooter','car']){
    await page.evaluate(mode=>nitroTest.ride(mode),mode)
    await page.keyboard.down('w')
    const speed=await page.evaluate(()=>nitroTest.drive(44))
    await page.keyboard.up('w');assert(speed>.2,`${mode} did not move`)
    await key();await step(90,true);await step(4)
    await check(`free ${mode}`,4,{...ended,mode,consumed:false})
    assert(await button.isHidden());assert(await page.locator('#nitroGauge').isHidden())
    assert(!await page.evaluate(()=>nitroTest.quests.drift.take()))
  }
  console.log('Free travel: walking, cycling, scooter and car all reject nitro and drift boosts')

  await start('scooter',4)
  await key();await step(3)
  await check('purchased boost',3,{active:true,consumed:true,tune:1.42,burning:true,total:3})
  await key();await step(3)
  await check('no stacking',3,{active:true,consumed:false})
  await exit(3)

  await start('car',3)
  await step(124,true)
  await check('drift reserve',3,{active:false,stock:2,pips:2,total:5})
  await button.click();await step(3)
  await check('drift before inventory',3,{stock:1,pips:1,active:true,kick:true,tune:1.42,burning:true,total:4})
  await exit(3)
  console.log('Keyboard and button boosts, persisted inventory, drift priority and mid-boost cancellation passed')

  await start('bike',3)
  await key();await step(80,true);await step(4)
  await check('bicycle race',3,{...off,consumed:false})
  await exit(3)

  await start('car',3)
  await button.click();await step(58)
  await check('bottle before three seconds',2,{active:true,tune:1.42})
  await step(4)
  await check('bottle expired',2,{active:false,tune:1,burning:false})
  await step(50,true);await key();await step(48)
  await check('drift before 2.5 seconds',2,{active:true,stock:0,kick:false})
  await step(4);await check('drift expired',2,{active:false,tune:1})
  await key();await step(3);await exit(1,'caught')

  await start('scooter',1)
  await key();await step(4)
  await check('last bottle',0,{active:true,button:false})
  await exit(0,'timeUp')
  await start('car',0)
  await key();await step(4)
  await check('empty inventory',0,{active:false,button:false,stock:0,tune:1})
  await step(20,true);await step(1)
  await check('drift exit kick',0,{kick:true,tune:1.22})
  await exit(0)
  assert.deepEqual(errors,[])
  console.log('Countdown, bike restriction, expiry, caught, timeout, empty inventory and clean restarts passed')
}finally{await browser?.close();await server.close()}
