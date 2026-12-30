import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'

// Exercise the production modules independently of the map loader and game loop.
const server=await createServer({configFile:false,logLevel:'error',server:{host:'127.0.0.1',port:0,hmr:false,watch:null,forwardConsole:false},
  optimizeDeps:{noDiscovery:true,include:['three','lucide','three/addons/objects/Reflector.js','three/addons/math/Octree.js']},
  plugins:[{name:'environment-test',configureServer(server){
    server.middlewares.use('/test.html',(req,res)=>{
      res.setHeader('Content-Type','text/html; charset=utf-8')
      res.end(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,">
        <canvas id="scene"></canvas><button hidden id="weather"></button><dialog id="overlay"><div id="modal"></div></dialog><script type="module" src="/environment-test.js"></script>`)
    })
  },resolveId(id){if(id==='/environment-test.js')return id},load(id){
    if(id==='/environment-test.js')return `import * as T from 'three';import * as env from '/src/presentation/weather/environment.js';
      import {atmosphere} from '/src/presentation/lighting/sky.js';import '/src/presentation/ui/style.css';Object.assign(window,{T,env,atmosphere})`
  }}]})
let browser
try{
  await server.listen()
  browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
  for(const [width,height] of [[1120,740],[360,780]]){
    const mobile=width<500,errors=[]
    const page=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,
      timezoneId:mobile?'Asia/Shanghai':'America/Los_Angeles'})
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    await page.goto(server.resolvedUrls.local[0]+'test.html')
    assert.deepEqual(errors,[])
    await page.evaluate(small=>{
      const state=window.state=env.initEnvironment({hour:23.5,mode:'walk',pos:new T.Vector3()},small)
      const audio=window.audio=env.soundscape(state)
      const panel=(id,i,title,body)=>{
        modal.innerHTML=`<header class="head"><h2>${title}</h2></header>${body}`
        overlay.showModal()
      }
      const cmd=(id,i,label)=>`<button id="${id}" class="cmd">${label}</button>`
      window.show=()=>env.environmentPanel({state,panel,cmd,audio,close:()=>overlay.close(),onChange:(s,key)=>window.change=key})
      window.show()
    },mobile)
    const click=id=>mobile?page.tap('#'+id):page.click('#'+id)
    const range=(id,n)=>page.locator('#env-'+id).evaluate((el,n)=>{el.value=n;el.dispatchEvent(new Event('input'))},n)
    const fits=async()=>assert(await page.evaluate(()=>overlay.scrollWidth<=overlay.clientWidth&&
      [...modal.querySelectorAll('button,label')].every(e=>e.scrollWidth<=e.clientWidth+1)))
    await fits()
    assert(await page.evaluate(()=>[...modal.querySelectorAll('[aria-pressed=true]')].every(b=>getComputedStyle(b).backgroundColor==='rgb(19, 117, 98)')))
    assert.equal(await page.evaluate(()=>state.quality),mobile?1:2)
    assert.equal(await page.inputValue('#env-season'),'1')
    for(const season of [0,2,3,1]){
      await page.selectOption('#env-season',String(season))
      assert.deepEqual(await page.evaluate(()=>[state.season,change]),[season,'season'])
    }
    assert.equal(await page.evaluate(()=>state.syncClock),false)
    assert.equal(await page.evaluate(()=>env.advanceTime(state,60)),.5)
    await page.clock.setFixedTime(new Date('2026-01-15T15:59:30Z'))
    await click('envRate0');await click('env-syncClock')
    assert.deepEqual(await page.evaluate(()=>[state.syncClock,change,state.timeScale]),[true,'syncClock',0])
    assert.equal(await page.locator('#env-hour').getAttribute('aria-valuetext'),mobile?'23:59':'07:59')
    assert.equal(await page.locator('#envRateChoices .primary,#envMomentChoices .primary').count(),0)
    await range('wind',74);assert(await page.isChecked('#env-syncClock'))
    await page.clock.setFixedTime(new Date('2026-01-15T16:00:30Z'))
    const localHour=(mobile?0:8)+30/3600
    assert.equal(await page.evaluate(()=>env.advanceTime(state,600)),localHour)
    assert.equal(await page.evaluate(()=>env.initEnvironment({syncClock:true}).hour),localHour)
    await click('env-syncClock')
    assert.deepEqual(await page.evaluate(()=>[state.syncClock,env.advanceTime(state,60)]),[false,localHour])
    await click('env-syncClock');await range('hour',765)
    assert.deepEqual(await page.evaluate(()=>[state.syncClock,state.hour]),[false,12.75])
    await click('env-syncClock');await click('envMoment1')
    assert.deepEqual(await page.evaluate(()=>[state.syncClock,state.hour]),[false,12])
    await click('env-syncClock');await click('envRate2')
    assert(!await page.isChecked('#env-syncClock'))
    assert.deepEqual(await page.evaluate(()=>[state.syncClock,env.advanceTime(state,12)]),[false,localHour+1])
    await click('envMoment4');await click('envRate0')
    assert.equal(await page.evaluate(()=>env.advanceTime(state,8)),23.5)
    await click('envRate3');await range('hour',1439)
    assert.equal(await page.locator('#env-hour').getAttribute('aria-valuetext'),'23:59')
    assert(Math.abs(await page.evaluate(()=>env.advanceTime(state,4))-59/60)<1e-6)
    await range('rain',78);assert(await page.evaluate(()=>env.isRaining(state)))
    await range('rain',53);assert.equal(await page.evaluate(()=>state.weather),7)
    await range('rain',0);assert(!await page.evaluate(()=>env.isRaining(state)))
    await range('wind',0);await range('fog',45)
    assert.deepEqual(await page.evaluate(()=>[state.wind,state.fog]),[0,.45])
    await click('envTab1');await fits();await page.selectOption('#env-crowdDensity','0.48');await range('trafficDensity',65)
    await click('env-quiet');assert(await page.isDisabled('#env-crowdDensity'))
    await click('env-quiet');assert.deepEqual(await page.evaluate(()=>[state.crowdDensity,state.trafficDensity]),[.48,.65])
    await click('envQuality3');assert.equal(await page.evaluate(()=>change),'quality')
    await click('envTab2');await fits();await click('env-sound');assert(await page.evaluate(()=>audio.enabled))
    await range('volume-rain',13);await range('volume-music',0)
    await range('volume-radio',37)
    assert.equal(await page.evaluate(()=>env.initEnvironment({}).volumes.radio),.37)
    assert.deepEqual(await page.evaluate(()=>{const s=env.initEnvironment({});return [s.quality,s.volumes.rain,s.volumes.music,s.volumes.motor]}),[3,.13,0,.54])
    await click('env-sound');await click('envDone')
    for(const i of [0,1,2,3,4,5,6,7,8]){
      await page.evaluate(()=>show());await click('sky'+i)
      assert.deepEqual(await page.evaluate(()=>[overlay.open,state.weather,env.isRaining(state)]),[false,i,[2,4,5,7].includes(i)])
    }
    assert.match(await page.locator('#weather').getAttribute('aria-label'),/雨后放晴/)
    const metrics=await page.evaluate(small=>{
      const renderer=new T.WebGLRenderer({canvas:document.querySelector('canvas'),preserveDrawingBuffer:true})
      renderer.setSize(400,260,false)
      const world=new T.Scene(),camera=new T.PerspectiveCamera(65,400/260,.075,330)
      camera.position.set(0,2,5);camera.lookAt(0,3,-10)
      const sky=atmosphere(world,small)
      for(const [i,name] of ['Roads','Canopy_1_2','CampusWindows'].entries()){
        const mat=i===2?new T.MeshStandardMaterial({emissiveMap:new T.Texture()}):new T.MeshLambertMaterial()
        const box=new T.Mesh(new T.BoxGeometry(1,1,1),mat);box.name=mat.name=name;box.position.set((i-1)*2,1,0);world.add(box)
      }
      const rain=world.children.find(o=>o.isLineSegments),lake=world.children.find(o=>o.isReflector)
      const u=lake.material.uniforms,shore=u.shore.value.image.data
      if(shore[438*1024+403]<200||shore[438*1024+422]!==0)throw Error('Shoreline map does not match the dock')
      state.pos.set(55,0,-462);Object.assign(state,{boat:true,speed:2,weather:8,quality:2})
      sky(0,state.pos,0,state)
      if(!u.wakePower.value||!u.rainbow.value||!u.wetness.value||rain.visible)throw Error('Clearing weather and wake')
      state.speed=0;sky(0,state.pos,0,state)
      if(u.wakePower.value)throw Error('Stationary boat should not trail a wake')
      state.boat=false;state.pos.set(0,0,0)
      const lights=world.getObjectByName('LawnFireflies'),lawn=new T.Vector3(0,0,-140)
      Object.assign(state,{hour:22,night:1,quality:2});env.setWeather(state,0)
      sky(0,lawn,1,state);renderer.render(world,camera)
      if(!lights.visible)throw Error('Night lawn should be lit')
      env.setWeather(state,4);sky(0,lawn,1,state)
      if(lights.visible)throw Error('Rain should suppress fireflies')
      // Far from any bank, live lake reflections stay off so the campus is not rendered twice.
      sky(0,state.pos,0,state)
      if(lake.visible)throw Error('Live lake reflector should be culled far from water')
      const bank=new T.Vector3(60,0,-440)
      const lakeAt=(t,w,level=2,aerial=false)=>{
        camera.far=[200,265,330,510][level];camera.updateProjectionMatrix()
        env.setWeather(state,w);Object.assign(state,{quality:level,aerial,hour:12,night:0})
        sky(t,bank,0,state);renderer.render(world,camera)
        return [lake.visible,lake.getRenderTarget().width,lake.material.uniforms.flash.value]
      }
      const lakeStates=[lakeAt(0,2,0),lakeAt(1,2,1),lakeAt(2,4,2),lakeAt(4.04,5,3),lakeAt(5,5,3,true)]
      if(lakeStates[0][0]||!lakeStates[1][0]||!(lakeStates[1][1]<lakeStates[2][1]&&lakeStates[2][1]<lakeStates[3][1])||!(lakeStates[3][2]>0)||lakeStates[4][0]){
        throw Error('Unexpected lake reflector states: '+JSON.stringify(lakeStates))
      }
      window.frame=(t,w,level=2,aerial=false)=>{
        camera.far=[200,265,330,510][level];camera.updateProjectionMatrix()
        env.setWeather(state,w);Object.assign(state,{quality:level,aerial,hour:12,night:0})
        sky(t,state.pos,0,state);renderer.render(world,camera)
        return [rain.visible,rain.geometry.drawRange.count,lake.visible,lake.getRenderTarget().width,world.fog.density,lake.material.uniforms.flash.value]
      }
      return [frame(0,2,0),frame(1,2,1),frame(2,4,2),frame(4.04,5,3),frame(5,5,3,true),frame(6,0)]
    },mobile)
    assert.deepEqual(errors,[])
    const [low,medium,high,ultra,map,clear]=metrics
    assert(low[0]&&!low[2]&&!medium[2]&&low[1]<medium[1]&&medium[1]<high[1])
    assert(ultra[5]>0&&high[4]>clear[4])
    assert(!map[0]&&!map[2]&&!clear[0])
    const shot=async()=>PNG.sync.read(await page.screenshot()).data
    const day=await shot();await page.evaluate(()=>frame(6,0,0));const lowSky=await shot()
    assert(lowSky.subarray(0,width*20).equals(day.subarray(0,width*20)))
    await page.evaluate(()=>frame(8,4));const wet=await shot()
    await page.evaluate(()=>frame(8.2,4));const moving=await shot()
    const difference=(a,b)=>a.reduce((n,c,i)=>n+(Math.abs(c-b[i])>6),0)/a.length
    assert(difference(day,wet)>.3&&difference(wet,moving)>.001)
    assert(new Set(day).size>90)
    await page.evaluate(()=>audio.dispose())
    if(!mobile){await checkAudio(page);await checkSpatial(page)}
    assert.deepEqual(errors,[]);await page.close()
    console.log('Environment OK',width,height)
  }
}finally{await browser?.close();await server.close()}

async function checkSpatial(page){
  const [right,left,far,muted]=await page.evaluate(async()=>{
    let ctx
    const Audio=window.AudioContext
    window.AudioContext=class extends OfflineAudioContext{
      constructor(){super(2,16000,32000);ctx=this}
      async resume(){}
      async close(){}
    }
    async function bell(yaw,x,volume=1){
      const s=env.initEnvironment({yaw,pos:{x:0,z:0},volumes:{ambient:0,effects:0,motor:volume}})
      const audio=env.soundscape(s);audio.toggle(true);audio.event('bikeBell',{x,z:0})
      const buffer=await ctx.startRendering();audio.dispose()
      return [0,1].map(i=>buffer.getChannelData(i).reduce((sum,x)=>sum+x*x,0))
    }
    try{return [await bell(0,3),await bell(Math.PI,3),await bell(0,20),await bell(0,3,0)]}
    finally{window.AudioContext=Audio}
  })
  assert(right[1]>right[0]*10&&left[0]>left[1]*10)
  assert(far[1]>0&&far[1]<right[1]/10)
  assert.deepEqual(muted,[0,0])
}

async function checkAudio(page){
  const peaks=await page.evaluate(async()=>{
    let ctx
    const Audio=window.AudioContext
    window.AudioContext=class extends OfflineAudioContext{
      constructor(){super(1,16000,32000);ctx=this}
      async resume(){}
      async close(){}
    }
    async function peak(channel,settings={},pageTurn=false){
      const s=env.initEnvironment({hour:12,speed:4,mode:'walk',...settings})
      for(const key of Object.keys(s.volumes))s.volumes[key]=Number(key===channel)
      const sound=env.soundscape(s);sound.toggle(true)
      if(pageTurn)sound.event('page');else sound.step(1)
      const buffer=await ctx.startRendering();sound.dispose()
      // Skip the enable chime, which lasts 160 ms.
      return buffer.getChannelData(0).subarray(pageTurn?5400:0).reduce((n,x)=>Math.max(n,Math.abs(x)),0)
    }
    const result=[]
    for(const surface of ['grass','stone','wood','asphalt','water'])result.push(await peak('footsteps',{surface}))
    for(const mode of ['car','scooter','bike','board'])result.push(await peak('motor',{mode}))
    result.push(await peak('music'),await peak('ambient'),await peak('rain',{weather:5}),await peak('effects',{},true))
    result.push(await peak('footsteps',{air:true}),await peak('motor',{mode:'car',speed:0}),await peak('rain'),await peak('none',{},true))
    window.AudioContext=Audio
    return result
  })
  assert(peaks.slice(0,-4).every(p=>p>.00001),JSON.stringify(peaks))
  assert(peaks.slice(-4).every(p=>p===0),JSON.stringify(peaks))
}
