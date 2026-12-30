import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {createServer,normalizePath} from 'vite'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'
const dir='local/test-output/phase3-driving'
import {mkdirSync} from 'node:fs'
mkdirSync(dir,{recursive:true})
const preview={name:'driving-check',enforce:'pre',transform(source,id){
  if(!id.endsWith('/src/core/main.js'))return
  const anchor='renderer.setAnimationLoop(frame)'
  assert.equal(source.split(anchor).length,2)
  return source.replace(anchor,`{
    load.hidden=true;state.timeScale=0;state.hour=12;state.showSpeed=true;state.cameraMotion=true;state.quality=window.innerWidth<500?1:2;state.autoQuality=false
    travel({x:27,z:-194,yaw:0,field:true})
    if(!changeMode('car'))throw Error('No car at test start')
    const render=renderer.render
    try{renderer.render=()=>{};for(let i=0;i<13;i++)frame(prev+100)}finally{renderer.render=render}
    window.driveTest={state,garage,camera,condition,driveEffects,scene,keys,
      draw(speed,n=120){
        state.speed=speed
        for(let i=0;i<n;i++){follow(1/60);driveEffects.update(1/60,heading)}
        ui.update(t,speed);driveEffects.paint(keys.has('KeyC'))
        renderer.render(scene,camera)
        const gl=renderer.getContext(),pixels=new Uint8Array(4*16),samples=[]
        for(let i=1;i<7;i++){
          gl.readPixels(Math.floor(gl.drawingBufferWidth*i/8),Math.floor(gl.drawingBufferHeight*i/8),4,4,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
          samples.push(...pixels.slice(0,3))
        }
        const smoke=scene.getObjectByName('VehicleConditionSmoke')
        return {fov:camera.fov,visible:!!smoke?.visible,count:smoke?.geometry.drawRange.count,samples,yaw:camera.rotation.y,heading,
          wear:condition.durability,health:document.querySelector('.drive-wear').textContent,
          shown:!document.getElementById('speed').hidden,smokeY:smoke?.geometry.attributes.position.getY(0)}
      }}
  }`)
}}
const server=await createServer({configFile:false,logLevel:'error',cacheDir:dir+'/vite',plugins:[preview],
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false,forwardConsole:false},optimizeDeps:{entries:['src/core/main.js']}})
let browser
try{
  await server.listen()
  browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader','--mute-audio']})
  for(const [width,height] of [[1180,740],[390,844]]){
    console.log('Loading game',width)
    const mobile=width===390,errors=[],page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile})
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
    page.on('console',m=>{if(m.type()==='error'){errors.push(m.text().slice(0,280));console.error(errors.at(-1))}})
    await page.addInitScript(()=>localStorage.setItem('smu:sound-enabled:1','off'))
    await page.goto(server.resolvedUrls.local[0]+'#room303',{timeout:90000,waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>window.driveTest||document.querySelector('#load.failed'),null,{timeout:90000})
    assert.deepEqual(errors,[]);console.log('Checking camera and instrument panel',width)
    const draw=(speed,n)=>page.evaluate(([speed,n])=>driveTest.draw(speed,n),[speed,n])
    const base=await draw(0),fast=await draw(25,200)
    assert(new Set(fast.samples).size>5);assert(fast.fov>base.fov+11.99&&fast.fov<=base.fov+12)
    assert.equal(fast.wear,100);assert(!fast.visible&&fast.shown)
    assert.equal(await page.innerText('#speed b'),'90.0')
    await page.keyboard.down('c');const rear=await draw(25,1);await page.keyboard.up('c')
    assert(Math.abs(Math.cos(rear.yaw+rear.heading)+1)<.00001);assert(rear.health.includes('后视'))
    await page.evaluate(()=>{for(let i=0;i<3;i++)driveTest.condition.hit('wall',25,i+10)})
    const smoke=await draw(10,130),next=await draw(10,3)
    assert(smoke.visible&&smoke.wear<40&&smoke.smokeY!==next.smokeY)
    assert.equal(smoke.count,mobile?7:18)
    const image=PNG.sync.read(await page.screenshot({path:`${dir}/driving-${width}.png`}))
    assert(new Set(image.data).size>80)
    assert(await page.locator('#speed').evaluate(el=>{
      const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight&&el.scrollWidth<=el.clientWidth+1
    }))
    await page.emulateMedia({reducedMotion:'reduce'})
    const reduced=await draw(24);assert.equal(reduced.fov,base.fov);assert(!reduced.visible)
    await page.emulateMedia({reducedMotion:'no-preference'})
    await page.evaluate(()=>{driveTest.state.cameraMotion=false;driveTest.state.showSpeed=false})
    const off=await draw(24);assert.equal(off.fov,base.fov);assert(!off.visible&&!off.shown)
    assert.deepEqual(errors,[]);await page.close()
    console.log('In-memory game',width,{base:base.fov,fast:fast.fov,health:smoke.wear,rear:rear.health})
  }
}finally{await browser?.close();await server.close()}
