import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'

const server=await createServer({configFile:false,appType:'custom',logLevel:'error',
  optimizeDeps:{entries:['src/gameplay/sports/fitness.js','src/world/interiors/interior.js','src/actors/player/people.js']},
  server:{host:'127.0.0.1',port:0,hmr:false,open:false}})
let browser
try{
  await server.listen()
  browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
  const page=await browser.newPage({hasTouch:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/fitness-test',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><body>'}))
  await page.goto(server.resolvedUrls.local[0]+'fitness-test')
  await page.evaluate(async()=>{
    await import('/src/presentation/ui/style.css')
    const {fitnessSession}=await import('/src/gameplay/sports/fitness.js')
    const {student}=await import('/src/actors/player/people.js')
    const {interior}=await import('/src/world/interiors/interior.js')
    const T=await import('/node_modules/three/build/three.module.js')
    const inside=interior({id:8,type:'dorm'},'健身房',1)
    const hero=student(inside.scene,0xfffbef,0x22475b,true),guide=student(inside.scene)
    const [x,z]=inside.guidePos
    guide.root.position.set(x,0,z);guide.root.rotation.y=Math.atan2(x,z-3.5)
    const camera=new T.PerspectiveCamera(54,1,.075,330),renderer=new T.WebGLRenderer({antialias:true})
    document.body.append(renderer.domElement)
    function resize(){
      renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()
    }
    resize();window.addEventListener('resize',resize)
    const hand=hero.root.getObjectByName('RightHand'),forearm=hand.parent.children.find(o=>o.isMesh)
    const other=hero.root.getObjectByName('LeftHand')
    const relaxed=forearm.geometry
    let t=0,finished=0
    window.start=()=>{
      hero.root.position.set(0,0,inside.spawnZ);hero.root.visible=false
      window.session=fitnessSession({state:{inside},hero,camera,finish(){finished++;session.dispose()}})
    }
    window.step=dt=>{
      session.update(t+=dt,dt);renderer.render(inside.scene,camera)
      return Math.max(...[hand,other].map(h=>h.getWorldPosition(new T.Vector3()).y))
    }
    window.clean=()=>{
      session.dispose();hero.animate(t,0,0,false,0)
      return [finished,!!document.querySelector('#fitnessGame'),!!hero.root.getObjectByName('Dumbbell'),
        hero.root.visible,hand.children[0].visible,forearm.geometry===relaxed,camera.fov]
    }
  })
  const step=dt=>page.evaluate(dt=>step(dt),dt)
  const hit=()=>page.evaluate(()=>session.press(session.call.need)),letGo=()=>page.evaluate(()=>session.release())
  const next=()=>page.evaluate(()=>session.press()),call=()=>page.evaluate(()=>session.call)
  const buttons={left:'.fit-left',both:'.fit-action',right:'.fit-right'},keys={left:'KeyA',both:'KeyJ',right:'KeyD'}
  // Seconds to the top in each set.
  const rise=[1.1,.95,.85]
  const action=page.locator('.fit-action'),stats=page.locator('.fit-stats')
  async function shot(){
    const png=PNG.sync.read(await page.screenshot())
    if(process.env.FITNESS_PREVIEW)console.log((await page.screenshot({type:'jpeg',quality:85})).toString('base64'))
    const colors=new Set(),pixels=[]
    for(let y=png.height*.2|0;y<png.height*.55;y+=3)for(let x=png.width*.1|0;x<png.width*.75;x+=3){
      const color=png.data.readUInt32BE(4*(y*png.width+x));colors.add(color);pixels.push(color)
    }
    assert(colors.size>100,'empty scene')
    return pixels
  }
  let runs=0
  for(const [width,height] of [[1200,760],[390,844],[667,375]]){
    await page.setViewportSize({width,height})
    // The resize event clears the canvas; let it run before drawing.
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
    await page.evaluate(()=>start())
    const low=await step(3.36),before=await shot()
    // A tap is not a curl, and costs nothing.
    await hit();await letGo();assert.match(await stats.innerText(),/0 \/ 5/)
    await step(.84)
    // Hold the called button under the pointer until the weight is in the green.
    let cue=await call()
    const box=await page.locator(buttons[cue.need]).boundingBox()
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down()
    assert(await step(rise[0]*cue.at)>low+.41)
    const after=await shot()
    assert(after.filter((color,i)=>color!==before[i]).length>after.length*.005)
    await page.mouse.up();assert.match(await stats.innerText(),/1 \/ 5/)
    await step(1.22)
    let reversed=0
    for(let set=1;set<=3;set++){
      if(set>1){await next();await step(.3)}
      for(let rep=set===1?1:0;rep<5;rep++){
        cue=await call();reversed+=cue.reversed
        assert.equal(cue.need!==cue.hand,cue.reversed)
        await hit();await step(rise[set-1]*cue.at);await letGo();await step(.6)
      }
      assert.equal(await action.innerText(),set===3?'再练一次':'下一组')
    }
    // Every rep in the middle of the green, one combo through all three sets.
    assert.match(await stats.innerText(),/2100 分/)
    assert.equal(reversed,3)
    await action.tap();assert.match(await stats.innerText(),/0 \/ 5/)
    // The wrong side loses a life.
    cue=await call()
    await page.keyboard.press(keys[cue.need==='left'?'right':'left'])
    assert.match(await page.locator('.fit-lives').innerText(),/^♥♥♥♡$/)
    await step(.67)
    // Keys work too, and short of the middle scores less.
    cue=await call()
    await page.keyboard.down(keys[cue.need]);await step(rise[0]*(cue.at-.07));await page.keyboard.up(keys[cue.need])
    assert.match(await stats.innerText(),/60 分/)
    await page.locator('.fit-exit').tap()
    assert.deepEqual(await page.evaluate(()=>clean()),[++runs,false,false,false,false,true,54])
  }
  assert.deepEqual(errors,[])
  console.log('Fitness: called sides, red calls, timing, lives, sets, replay and cleanup passed across 3 viewports')
}finally{await browser?.close();await server.close()}
