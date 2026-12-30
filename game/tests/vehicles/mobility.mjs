import assert from 'node:assert/strict'
import {pressHud} from '../presentation/hud-helper.mjs'
import {Vector3} from 'three'
import {controller,speeds,stepSurface} from '../../src/physics/movement/motion.js'
assert(!stepSurface(()=>4.1,0,0,0))
assert(!stepSurface((x,z)=>.25*z,0,0,0))
assert(stepSurface((x,z)=>Math.floor(z/.35)*.16,0,0,0))
import {chromium} from 'playwright'
import {build} from 'vite'
import {viteSingleFile} from 'vite-plugin-singlefile'
import {compressModels} from '../../tools/build/offline-game.mjs'
import {mkdirSync} from 'node:fs'

// Keep an independent calibration: the controller's constants and its output must both match.
const pace={walk:2.0332,brisk:2.392,run:5.382,sprint:7.4152}
assert.deepEqual([speeds.walk.cruise,speeds.walk.max,speeds.run.cruise,speeds.run.max],Object.values(pace))
const drive=(mode,params={},seconds=5,hz=60)=>{
  const velocity=new Vector3(),model=controller(velocity)
  let heading=0
  const move=(args,n)=>{
    for(let i=0;i<n;i++)heading+=model.advance({mode,x:0,z:-1,yaw:0,heading,...args},1/hz).rotation
    return velocity.length()
  }
  const speed=move(params,seconds*hz)
  return {speed,move,heading,velocity}
}
for(const hz of [20,60,144]){
  for(const [mode,p] of Object.entries(speeds)){
    if(mode==='run')continue
    assert.equal(drive(mode,{},5,hz).speed,p.cruise)
    if(mode!=='walk')assert.equal(drive(mode,{boost:true},5,hz).speed,p.max)
  }
  assert.equal(drive('walk',{boost:true,z:0},2,hz).speed,0)
  assert.equal(drive('walk',{boost:true,z:1},1,hz).speed,pace.walk)
  assert.equal(drive('walk',{brisk:true},1,hz).speed,pace.brisk)
  assert(Math.abs(drive('walk',{boost:true,x:1},1,hz).speed-pace.run)<1e-6)
  const sprint=drive('walk',{boost:true},5,hz)
  assert.equal(sprint.speed,pace.sprint);assert.equal(sprint.move({},hz),pace.walk)
  assert.equal(sprint.move({z:0},hz),0)
  for(const mode of ['car','board','bike','scooter']){
    const dry=drive(mode,{},5,hz),rain=drive(mode,{},5,hz)
    assert(rain.move({brake:true,wet:true},hz/2)>dry.move({brake:true},hz/2))
    assert(dry.speed>drive(mode,{surface:'grass'}).speed)
  }
  const car=drive('car',{},5,hz);car.move({z:1},hz*2);assert(car.velocity.z>3)
  assert(drive('car',{x:1},1,hz).heading>0)
}
console.log('Speed limits, reverse, braking, traction and transitions verified at 20/60/144 Hz')
const out=process.env.MOTION_OUT||`local/test-output/mobility/${new Date().toISOString().replace(/[:.]/g,'-')}`
mkdirSync(out,{recursive:true})
const probe={name:'mobility',enforce:'pre',transform(code,id){
  if(!id.endsWith('/src/core/main.js'))return
  assert.equal(code.split('openStop(firstStop)').length,2,'Changed game entry')
  return `import {screenWall,gateIsland} from '../world/map/layout.js'\n`+code.replace('openStop(firstStop)',
    `window.g={state,openStop,enter,sites,hero,garage,keys,walk:dt=>{t+=dt;return walk(dt)},busy:()=>garage.busy(t),
      travel,lens,camera,sail,changeMode,clear,proximity,ui,world,ride,car,renderer,screenWall,gateIsland};openStop(firstStop)`)
}}
const {output}=await build({configFile:false,plugins:[probe,viteSingleFile()],build:{write:false},logLevel:'error'})
const html=compressModels(output.find(o=>o.fileName==='index.html').source)
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
  for(const width of [1180,390]){
    const mobile=width<500,errors=[]
    const p=await browser.newPage({viewport:{width,height:mobile?844:720},isMobile:mobile,hasTouch:mobile})
    p.setDefaultTimeout(30000)
    p.on('pageerror',e=>{errors.push(e.message);console.error(e)})
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    await p.route('**/*',r=>r.fulfill({body:html,contentType:'text/html'}));await p.goto('http://campus.test')
    await p.waitForFunction(()=>window.g&&document.querySelector('#load').hidden)
    const tick=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
    const click=pressHud(p,mobile)
    const shot=async id=>{
      await tick();await p.screenshot({path:`${out}/mobility-${width}-${id}.png`})
      const data=await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>{
        const ctx=document.createElement('canvas').getContext('2d');ctx.drawImage(document.querySelector('#scene'),0,0,96,64)
        r([...new Uint32Array(ctx.getImageData(0,0,96,64).data.buffer)])
      })))
      assert(new Set(data).size>120,id+' blank');return data
    }
    const result=await p.evaluate(()=>{
      const {state,keys,walk,changeMode,travel,clear,garage,sail,openStop,gateIsland,screenWall}=g
      state.quiet=true
      travel()
      const steps=(n,dt=.05)=>{let speed;while(n-->0)speed=walk(dt);return speed}
      const distance=()=>Math.hypot(state.pos.x-start.x,state.pos.z-start.z)
      let start=state.pos.clone();keys.add('ShiftLeft');steps(20);const still=distance()
      keys.add('KeyW');const run=steps(21);keys.delete('ShiftLeft');const normal=steps(10)
      keys.add('KeyD');const diagonal=steps(10);clear()
      const distances=[]
      for(const id of ['walk','board','bike','scooter','car'])for(const dx of [0,-3.6,3.6]){
        travel({x:gateIsland.x+dx,z:46,yaw:0})
        if(id!=='walk'){
          if(!changeMode(id))throw Error('cannot mount '+id)
          // Synchronous steps need the same clock as the live boarding transition.
          const transfer=g.hero.root.userData.transit
          if(!transfer||!g.busy())throw Error('missing boarding animation '+id)
          steps(Math.ceil(transfer.duration*60)+1,1/60)
          if(g.busy()||g.hero.root.userData.transit)throw Error('unfinished boarding '+id)
        }
        start=state.pos.clone();keys.add('KeyW');keys.add('ShiftLeft');steps(36)
        const moved=distance()
        if(id==='walk')keys.delete('KeyW');else keys.add('Space')
        const stopped=steps(40)
        keys.delete('Space');keys.add('KeyW')
        let crossed=false
        for(let i=0;i<180;i++){
          walk(.085)
          if(Math.abs(state.pos.z-gateIsland.z)<=gateIsland.depth){
            if(!dx||Math.abs(state.pos.x-gateIsland.x-dx)>.01)throw Error(id+' missed gate lane '+dx)
            crossed=true
          }
        }
        const {x,z}=state.pos
        distances.push({id,dx,moved,stopped,x,z})
        if(!dx){
          const front=gateIsland.z+gateIsland.depth
          if(z<front||z>front+3||Math.abs(x-gateIsland.x)>gateIsland.half)throw Error(id+' central booth '+x+','+z)
        }else if(!crossed||z<screenWall.z+screenWall.depth||z>screenWall.z+13)throw Error(id+' lane '+dx+' screen wall '+z)
        clear();if(!changeMode('walk'))throw Error('cannot dismount '+id)
      }
      const parked=garage.parked.size
      sail();start=state.pos.clone();keys.add('KeyW');steps(26);const water=distance();clear()
      openStop('lecture');keys.add('KeyW');keys.add('ShiftLeft');steps(120,.085);const wall=state.pos.z;clear()
      return {still,run,normal,diagonal,distances,parked,water,wall}
    })
    console.log(width,result)
    assert.equal(result.still,0);assert(Math.abs(result.run-pace.run)<1e-6);assert(Math.abs(result.normal-pace.walk)<1e-6)
    assert(Math.abs(result.diagonal-pace.walk)<1e-6);assert.equal(result.parked,4);assert(result.water>.6)
    assert.equal(result.distances.length,15)
    for(const {moved,stopped} of result.distances){assert(moved>2);assert.equal(stopped,0)}
    assert(result.wall>=-12.5&&result.wall< -5)
    await p.evaluate(()=>g.openStop('room303'));await tick();await click('#roomTools')
    await p.locator('#room-bed1').evaluate(el=>{el.value='#aa4567';el.dispatchEvent(new Event('input'))})
    await click('#indoor0');await p.waitForFunction(()=>g.state.rest?.point.kind==='bed')
    await p.waitForTimeout(950);await shot('rest');await click('#interact');await tick()
    await p.reload();await p.waitForFunction(()=>window.g&&document.querySelector('#load').hidden)
    assert.equal(await p.evaluate(()=>g.garage.parked.size),4)
    await p.evaluate(()=>g.openStop('room303'));await tick();await click('#roomTools')
    assert.equal(await p.inputValue('#room-bed1'),'#aa4567');await click('#close');await tick()
    await p.evaluate(()=>g.enter(g.sites[14],g.sites[14].rooms[0]));await tick();await click('#roomTools');await click('#indoor0');await click('#pay');await click('#eatHere');await click('#seat0');await tick();await shot('dining')
    await click('#interact');await tick();await click('#interact');await tick()
    await p.evaluate(()=>g.enter(g.sites[7],'羽毛球室'));await tick();await click('#roomTools');await click('#indoor0')
    const rally='#clubGame[data-kind="badmintonRally"]'
    await p.waitForSelector(rally+'[data-mode="ready"]');await click(rally+' [data-dir="0"]')
    await p.waitForSelector('#courtPad:visible');assert.equal(await p.getAttribute(rally,'data-mode'),'play')
    assert.equal(await p.evaluate(()=>g.state.activity),'badminton');await shot('badminton')
    await p.keyboard.press('Escape');await tick();assert.equal(await p.locator('#clubGame,#courtPad').count(),0)
    assert.equal(await p.evaluate(()=>g.state.activity),null)
    await p.evaluate(()=>g.openStop(''));await tick();await click('#pose');await click('[data-pose="sit"]');await tick()
    await click('#snap');await click('#ph-flight');const a=await shot('flight')
    await p.keyboard.down('e');await p.waitForTimeout(800);await p.keyboard.up('e');const b=await shot('air')
    assert(a.filter((v,i)=>v!==b[i]).length>800);await click('#close')
    assert.deepEqual(errors,[]);await p.close()
  }
}finally{await browser.close()}
