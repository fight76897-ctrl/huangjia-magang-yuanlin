import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'

const out=process.env.PHOTO_SHOTS||'local/test-output/flight-controls/photography'
mkdirSync(out,{recursive:true})
// A small scene exercises the real camera, character and pose interface without booting the campus.
const fixture=`
import * as T from 'three'
import '/src/presentation/ui/style.css'
import {photography} from '/src/gameplay/photography/photography.js'
import {poses,poseWheel} from '/src/gameplay/photography/poses.js'
import {student} from '/src/actors/player/people.js'
const canvas=document.querySelector('#scene'),renderer=new T.WebGLRenderer({canvas,antialias:true})
const camera=new T.PerspectiveCamera(54,1,.075,330),scene=new T.Scene()
scene.background=new T.Color(0x90cfe1)
scene.add(new T.HemisphereLight(0xfffefe,0xddccaa,2))
const sun=new T.DirectionalLight(0xfff8ef,2);sun.position.set(2,5,-3);scene.add(sun)
const hero=student(scene,0xfffbef,0x22475b,true),friend=student(scene,0xe78132),state={mode:'walk',pose:null}
friend.root.position.set(.72,0,.16)
const wheel=poseWheel(state)
const floor=new T.GridHelper(24,24,0x467856,0x295462);scene.add(floor)
camera.position.set(0,1.5,4);camera.lookAt(0,1,0)
const resize=()=>{camera.aspect=innerWidth/innerHeight;camera.fov=54;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight,false)}
resize();addEventListener('resize',resize)
const photos=photography({renderer,camera,scene,state,hero,npcs:()=>[friend],poses,getPose:()=>state.pose,setPose:wheel.select,onCapture:()=>game.captures++})
window.game={state,hero,friend,camera,renderer,photos,leaks:0,captures:0,manual:false}
addEventListener('keydown',()=>game.leaks++);canvas.onpointerdown=canvas.onwheel=()=>game.leaks++
scene.onBeforeRender=()=>game.visible=[hero.root.visible,friend.root.visible]
const tick=()=>{
  if(!game.manual){
    if(photos.active)photos.render(1/60)
    else renderer.render(scene,camera)
  }
  requestAnimationFrame(tick)
}
photos.open('flight');tick()
`
const server=await createServer({configFile:false,cacheDir:out+'/vite',logLevel:'error',server:{host:'127.0.0.1',port:0,watch:null,forwardConsole:false},
  optimizeDeps:{include:['three','lucide','three/addons/postprocessing/Pass.js']},
  plugins:[{name:'photo-fixture',resolveId(id){if(id==='/photography-test.js')return id},load(id){if(id==='/photography-test.js')return fixture},
    configureServer(dev){
      dev.middlewares.use('/photo-test',(_,res)=>{
        res.setHeader('Content-Type','text/html; charset=utf-8')
        res.end(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,">
          <main id="game"><canvas id="scene"></canvas><button id="hud">漫游</button></main><script type="module" src="/photography-test.js"></script>`)
      })
    }}]
})

// Advance equal intervals after real key/pointer events, independent of browser frame rate.
async function flightControls(p,mobile){
  const down=k=>p.keyboard.down(k),up=k=>p.keyboard.up(k),press=k=>p.keyboard.press(k)
  const step=(n=3)=>p.evaluate(n=>{
    for(let i=0;i<n;i++)game.photos.render(.05)
    return game.camera.position.toArray()
  },n)
  const reset=async()=>{
    await p.locator('#ph-home')[mobile?'tap':'click']()
    await p.evaluate(()=>{game.camera.position.y=10;game.camera.rotation.set(0,0,0)})
  }
  const near=(a,b)=>assert(Math.abs(a-b)<1e-6,`${a} != ${b}`)
  const held=id=>p.locator('#ph-'+id).evaluate(b=>b.classList.contains('ph-held'))
  await p.evaluate(()=>{game.manual=true})
  await reset()
  for(const [id,label] of [['up','上升 · 空格 / E'],['down','下降 · Shift / Q'],['boost','加速 · B']]){
    assert.equal(await p.getAttribute('#ph-'+id,'title'),label)
    assert.equal(await p.getAttribute('#ph-'+id,'aria-label'),label)
  }
  if(mobile){
    const cdp=await p.context().newCDPSession(p)
    const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
    async function finger(key,id){
      const r=await p.locator('#ph-'+key).boundingBox()
      return {id,x:r.x+r.width/2,y:r.y+r.height/2}
    }
    const a=await finger('up',1),b=await finger('down',2),boost=await finger('boost',3),stick=await finger('stick',4)
    await touch('touchStart',a,b);near((await step())[1],10)
    await touch('touchEnd');assert(!await held('up')&&!await held('down'))
    await touch('touchStart',b);const drop=10-(await step())[1];assert(drop>0)
    await touch('touchEnd');await reset()
    await touch('touchStart',b,boost);near(10-(await step())[1],drop*3)
    await touch('touchCancel');assert(!await held('down')&&!await held('boost'))
    await reset();await touch('touchStart',a,stick)
    await touch('touchMove',a,{...stick,y:stick.y-33});const [,y,z]=await step();assert(y>10&&z<4)
    await touch('touchCancel');assert(!await held('up'))
    assert.equal(await p.locator('#ph-stick span').evaluate(s=>s.style.transform),'')
    await reset();await touch('touchStart',a);await p.keyboard.press('z');await touch('touchEnd')
    assert(!await held('up'));near((await step())[1],10)
    await p.tap('#ph-flight');await cdp.detach()
    console.log('Touch: opposite directions, 3x boost, stick, cancellation and mode reset passed')
  }else{
    const chord=async(...codes)=>{
      await reset()
      for(const code of codes)await down(code)
      const [x,y,z]=await step()
      for(const code of codes.reverse())await up(code)
      return [x,y-10,z-4]
    }
    const distance=-(await chord('w'))[2];assert(distance>0)
    near((await chord('s'))[2],distance);near((await chord('d'))[0],distance);near((await chord('a'))[0],-distance)
    near((await chord('w','b'))[2],-3*distance)
    near((await chord('Space'))[1],distance);near((await chord('e'))[1],distance)
    for(const code of ['ShiftLeft','ShiftRight','q'])near((await chord(code))[1],-distance)
    near((await chord('Space','ShiftRight'))[1],0)
    near((await chord('Space','e','q'))[1],0)
    const diagonal=await chord('ShiftLeft','ShiftRight','w');near(diagonal[1],diagonal[2]);near(Math.hypot(...diagonal),distance)
    await reset();await down('ShiftLeft');await down('ShiftRight');await up('ShiftLeft')
    assert(await held('down'));near((await step())[1],10-distance);await up('ShiftRight');assert(!await held('down'))
    await reset();await p.locator('#ph-shutter').focus();await down('Space');await down('Space')
    assert(await held('up'));near((await step())[1],10+distance)
    await down('b');assert(await held('boost'));await up('b');assert(!await held('boost'))
    await up('Space');assert(!await held('up'))
    const coast=await step(10);assert(Math.abs((await step())[1]-coast[1])<.005)
    assert.equal(await p.getAttribute('#ph-shutter','title'),'拍照 · P')
    await reset();await down('w');await down('Space');await down('b');await step()
    await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
    const still=await step(0);await down('w');await down('Space');assert.deepEqual(await step(),still)
    await up('Space');await up('w');await up('b')
    await reset();await down('ShiftLeft');await down('w');await press('z')
    assert.equal(await p.getAttribute('#photography','data-mode'),'photo')
    assert.match(await p.getAttribute('#ph-boost','title'),/Shift/)
    await down('w');assert.deepEqual(await step(),[0,10,4]);await up('w');await up('ShiftLeft')
    const normal=-(await chord('w'))[2];near((await chord('w','ShiftRight'))[2],-normal*3)
    near((await chord('w','b'))[2],-normal);near((await chord('e'))[1],normal);near((await chord('q'))[1],-normal)
    await press('f');await reset();await down('Space');await down('b');await press('z')
    await down('Space');await up('Space');await up('b');assert.deepEqual(await step(),[0,10,4])
    await press('z');assert.equal(await p.getAttribute('#photography','data-mode'),'flight')
    console.log('Desktop: WASD, Space, both Shifts, aliases, 3x boost, key repeat, release, blur, photo and mode reset passed',distance)
  }
  assert.equal(await p.evaluate(()=>game.captures),0);assert(!await p.isVisible('#ph-review'))
  await p.locator('#ph-home')[mobile?'tap':'click']()
  await p.evaluate(()=>{game.manual=false})
  if(!mobile){
    await press('p');await p.waitForSelector('#ph-review img')
    assert.equal(await p.evaluate(()=>game.captures),1)
    await press('Escape');assert(!await p.isVisible('#ph-review'))
    await press('z');await p.click('#ph-settings');await p.selectOption('#ph-timer','3')
    await p.click('#ph-settings');await p.click('#scene');await press('Space')
    assert.equal(await p.getAttribute('#ph-shutter','title'),'取消定时')
    await press('Escape');assert.equal(await p.getAttribute('#ph-shutter','title'),'拍照 · P')
    await press('z');await press('p');await down('Space');await step(1);await up('Space')
    assert.equal(await p.getAttribute('#ph-shutter','title'),'取消定时')
    await press('Escape');await p.click('#ph-settings');await p.selectOption('#ph-timer','0');await p.click('#ph-settings')
    await p.click('#ph-home');assert.equal(await p.evaluate(()=>game.captures),1)
  }
}

let browser
try{
  await server.listen()
  browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
  for(const mobile of [false,true]){
    const width=mobile?390:1100,height=mobile?844:700
    const p=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile})
    const errors=[]
    p.on('pageerror',e=>{errors.push(e.message);console.error(e)})
    p.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text())}})
    await p.goto(server.resolvedUrls.local[0]+'photo-test')
    await p.waitForSelector('#ph-flight',{timeout:15000})
    await p.context().setOffline(true)
    const click=id=>mobile?p.tap('#ph-'+id):p.click('#ph-'+id)
    const pos=()=>p.evaluate(()=>game.camera.position.toArray())
    const tick=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
    async function pixels(name){
      await tick()
      const image=await p.screenshot(),{data}=PNG.sync.read(image)
      writeFileSync(`${out}/photography-${width}-${name}.png`,image)
      const colors=new Set()
      for(let i=0;i<data.length;i+=124)colors.add(data.readUInt32BE(i))
      assert(colors.size>75,`${name} unexpectedly blank`)
    }
    async function layout(){
      const conflicts=await p.evaluate(()=>{
        const buttons=[...document.querySelectorAll('#photography button,#ph-stick')].filter(b=>b.checkVisibility({visibilityProperty:true}))
        const bad=[]
        for(const [i,b] of buttons.entries()){
          const r=b.getBoundingClientRect()
          if(r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight)bad.push(b.id)
          for(const other of buttons.slice(i+1)){
            const q=other.getBoundingClientRect()
            if(r.left<q.right&&q.left<r.right&&r.top<q.bottom&&q.top<r.bottom)bad.push([b.id,other.id])
          }
        }
        return bad
      })
      assert.deepEqual(conflicts,[])
    }
    assert(!await p.isVisible('#hud'));await layout();await pixels('flight')
    await flightControls(p,mobile)
    if(mobile){
      const cdp=await p.context().newCDPSession(p)
      const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
      const center=async id=>{const {x,y,width,height}=await p.locator('#ph-'+id).boundingBox();return {x:x+width/2,y:y+height/2}}
      const joy=await center('stick'),up=await center('up')
      await touch('touchStart',joy,up);await touch('touchMove',{x:joy.x,y:joy.y-38},up);await tick()
      await touch('touchEnd');const [,y,z]=await pos();assert(y>1.5&&z<4)
      await touch('touchStart',{x:120,y:220},{x:220,y:220});await touch('touchMove',{x:90,y:220},{x:250,y:220});await touch('touchEnd')
      assert(await p.evaluate(()=>game.camera.fov<50))
    }else{
      await p.keyboard.down('w');await p.keyboard.down('b');await tick();await p.keyboard.up('w');await p.keyboard.up('b')
      assert((await pos())[2]<4)
      await p.mouse.move(300,300);await p.mouse.down();await p.mouse.move(340,350);await p.mouse.up();await p.mouse.wheel(0,100);await tick()
      assert(await p.evaluate(()=>game.camera.rotation.y<0&&game.camera.fov>54))
    }
    assert.equal(await p.evaluate(()=>game.leaks),0)
    await click('photo');await click('home');assert.deepEqual(await pos(),[0,1.5,4])
    await click('hide');assert(!await p.isVisible('#photography'));await p.locator('#scene').click()
    await click('settings');await layout();await pixels('settings')
    await click('tele');assert.equal(await p.evaluate(()=>game.camera.fov),18)
    await click('wide');assert.equal(await p.evaluate(()=>game.camera.fov),86)
    await click('aerial');assert((await pos())[1]>40)
    await click('group');await pixels('group');await click('selfie');await pixels('selfie')
    await click('settings');await p.selectOption('#ph-pose','peace');assert.equal(await p.evaluate(()=>game.state.pose),'peace')
    await click('player');await click('npc');await tick()
    assert.deepEqual(await p.evaluate(()=>[...game.visible,game.hero.root.visible,game.friend.root.visible]),[false,false,true,true])
    await click('player');await click('npc')
    await p.evaluate(()=>{
      for(const [id,value] of Object.entries({blur:55,exposure:.2,temperature:6100})){
        const field=document.querySelector('#ph-'+id);field.value=value;field.dispatchEvent(new Event('input'))
      }
    })
    await p.selectOption('#ph-filter','4');await p.selectOption('#ph-timer','3')
    if(!mobile)await p.selectOption('#ph-resolution','2560')
    await click('settings');await pixels('grade')
    await click('shutter');await tick();await click('shutter');assert.equal(await p.inputValue('#ph-timer'),'3')
    assert.equal(await p.locator('#ph-status').textContent(),'')
    await click('shutter');await p.waitForSelector('#ph-save',{timeout:15000});await pixels('preview')
    const dimensions=await p.evaluate(async()=>{
      const image=document.querySelector('#ph-review img');await image.decode()
      const c=document.createElement('canvas'),ctx=c.getContext('2d');ctx.drawImage(image,0,0,64,64)
      const colors=new Set(new Uint32Array(ctx.getImageData(0,0,64,64).data.buffer))
      const canvas=game.renderer.domElement
      return [image.naturalWidth,image.naturalHeight,canvas.width,canvas.height,colors.size]
    })
    const long=mobile?1920:2560
    assert.deepEqual(dimensions.slice(0,4),[Math.round(long*width/Math.max(width,height)),Math.round(long*height/Math.max(width,height)),width,height])
    assert(dimensions[4]>80,'blank JPEG')
    const download=p.waitForEvent('download');await click('save')
    const file=await download;assert.match(file.suggestedFilename(),/\.jpg$/);assert.equal(await file.failure(),null)
    await click('back');await p.click('#close');assert(await p.isVisible('#hud'))
    assert.deepEqual(await pos(),[0,1.5,4]);assert.deepEqual(await p.evaluate(()=>[game.state.pose,game.camera.fov,game.camera.far]),[null,54,330])
    await p.keyboard.press('w');assert.equal(await p.evaluate(()=>game.leaks),1)
    await p.evaluate(()=>game.photos.open());await p.locator('.capture').evaluate(img=>img.decode())
    const quick=p.waitForEvent('download');await p.click('#save');assert.equal(await (await quick).failure(),null)
    await p.keyboard.press('Escape');assert(!await p.isVisible('#photography'))
    await p.evaluate(()=>{
      game.state.inside={scene:game.hero.root.parent,world:{rayIntersect:()=>({distance:1.9})}}
      game.photos.open('flight')
    })
    await click('group');await tick()
    assert(Math.abs((await pos())[2])<1.9)
    assert(await p.evaluate(()=>game.camera.fov>52))
    if(mobile){
      await p.setViewportSize({width:844,height:390});await tick();await layout()
      await click('settings');assert(await p.isDisabled('#ph-aerial'));await pixels('landscape')
    }
    await p.evaluate(()=>game.state.inside=null);await tick();assert(await p.isVisible('#hud'))
    assert.deepEqual(errors,[]);await p.close()
    console.log(`${width}x${height} passed, offline JPEG ${dimensions[0]}x${dimensions[1]}`)
  }
}finally{await browser?.close();await server.close()}
