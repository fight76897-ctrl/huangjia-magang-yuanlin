import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'

// Exercise the actual indoor equipment and student without loading the outdoor map.
export async function check(capture){
  const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
  try{
    const page=await browser.newPage({hasTouch:true}),errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.route('https://court.test/**',route=>{
      const req=route.request(),path=new URL(req.url()).pathname
      const js=body=>route.fulfill({contentType:'text/javascript',body})
      if(path==='/')return route.fulfill({contentType:'text/html',body:`<!doctype html>
        <link rel="stylesheet" href="/src/presentation/ui/style.css"><link rel="stylesheet" href="/src/gameplay/sports/basketball.css"><link rel="stylesheet" href="/src/shared/utils/speech.css">
        <script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js",
        "three/addons/":"/node_modules/three/examples/jsm/","lucide":"/icons.js"}}</script>`})
      if(path==='/icons.js')return js(['X','RotateCcw','Trophy','Check','createElement'].map(name=>{
        const file=name==='createElement'?name:'icons/'+name.replace(/([a-z])([A-Z])/g,'$1-$2').toLowerCase()
        return `export {default as ${name}} from '/node_modules/lucide/dist/esm/${file}.mjs'`
      }).join('\n'))
      if(path.endsWith('.css')&&req.resourceType()==='script')return js('export {}')
      // The map layout reads its survey as a JSON module.
      if(!/^\/(src|node_modules\/(three|lucide))\/[\w./-]+\.(m?js|css|json)$/.test(path))return route.abort()
      const type=path.endsWith('.css')?'text/css':path.endsWith('.json')?'application/json':'text/javascript'
      return route.fulfill({path:fileURLToPath(new URL('../..'+path,import.meta.url)),contentType:type})
    })
    await page.goto('https://court.test/')
    await page.evaluate(async()=>{
      const T=await import('three'),{student}=await import('/src/actors/player/people.js'),{kit}=await import('/src/shared/utils/draw.js')
      const {arenaInterior}=await import('/src/world/props/sports.js'),{basketballSession}=await import('/src/gameplay/sports/basketball.js')
      if(document.querySelector('#basketballGame'))throw Error('Mounted at import')
      const scene=new T.Scene(),k=kit(scene),camera=new T.PerspectiveCamera(54,1,.075,330)
      const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
      document.body.append(renderer.domElement)
      arenaInterior(k,{room:'主球场'})
      k.box(0xf2ede1,18,5.5,0,.16,11,48);k.box(0xf2ede1,0,5.5,-24,36,11,.16);k.finish()
      const light=new T.DirectionalLight(0xfff2d4,1.8);light.position.set(5,10,5)
      scene.add(light,new T.HemisphereLight(0xf0f9ff,0xffe8c8,2.34))
      const hero=student(scene,0xfffbef,0x22475b,true),net=scene.getObjectByName('Athletics_BasketNet')
      let time=0
      window.exits=0
      window.start=()=>{
        window.game=basketballSession({state:{inside:{scene}},camera,hero,finish:()=>window.exits++})
        window.ball=scene.getObjectByName('FreeThrowBall')
      }
      window.advance=dt=>game.update(time+=dt,dt)
      window.draw=()=>{
        camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();advance(0)
        renderer.setSize(innerWidth,innerHeight);renderer.render(scene,camera)
        const ctx=document.createElement('canvas').getContext('2d')
        ctx.drawImage(renderer.domElement,0,0,256,144)
        const pixels=new Uint32Array(ctx.getImageData(0,0,256,144).data.buffer)
        if(new Set(pixels).size<100)throw Error('Blank court')
        const rim=scene.children.find(o=>o.name==='Athletics_Hoop'&&o.position.x>0)
        for(const point of [hero.root.position,rim.position,ball.position]){
          const p=point.clone().project(camera)
          if(!(Math.abs(p.x)<.96&&Math.abs(p.y)<.97))throw Error('Clipped '+point.toArray())
        }
        return pixels.reduce((hash,v)=>Math.imul(hash^v,16777619),0)
      }
      window.verify=()=>{
        hero.animate(time,0,0,false,0)
        return !document.querySelector('#basketballGame')&&!ball.parent&&net.scale.y===1&&camera.fov===54&&
          hero.root.getObjectByName('RightElbow').rotation.x<.2
      }
      start()
    })
    for(const [width,height] of [[1280,720],[390,844],[844,390]]){
      await page.setViewportSize({width,height})
      const render=async label=>{
        const hash=await page.evaluate(()=>draw())
        if(capture)await capture(`${width}-${label}`,await page.screenshot())
        return hash
      }
      const first=await render('ready')
      // Hold the button under the pointer until the needle reaches the zone.
      const box=await page.locator('.ft-action').boundingBox()
      await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down()
      await page.evaluate(()=>advance(.64/.7))
      await page.mouse.up()
      await page.evaluate(()=>advance(.31))
      assert.notEqual(first,await render('release'))
      const release=await page.evaluate(()=>ball.position.y)
      await page.evaluate(()=>advance(.63))
      await render('apex')
      assert.ok(await page.evaluate(()=>ball.position.y)>release+1.7)
      await page.evaluate(()=>advance(.5))
      await render('basket')
      assert.equal(await page.locator('#basketballGame strong').textContent(),'1')
      await page.evaluate(()=>{game.dispose();game.dispose()})
      assert.ok(await page.evaluate(()=>verify()))
      await page.evaluate(()=>start())
    }
    const score=await page.evaluate(()=>{
      const button=document.querySelector('.ft-action')
      for(let n=0;n<5;n++){
        game.press()
        // The third ball is let go at once and falls short.
        if(n!==2)for(let i=0;i<200&&Math.abs(parseFloat(document.querySelector('.ft-track em').style.left)-
          parseFloat(document.querySelector('.ft-track i').style.left))>1;i++)advance(.01)
        game.release()
        for(let i=0;i<60&&button.disabled;i++)advance(.085)
      }
      return [button.textContent,document.querySelectorAll('.ft-shots .hit').length,document.querySelectorAll('.ft-shots .miss').length]
    })
    assert.deepEqual(score,['再来一局',4,1])
    await page.locator('.ft-action').tap()
    assert.equal(await page.locator('#basketballGame strong').textContent(),'0')
    // Right power, but aimed at the end of the swing: wide of the rim.
    const wide=await page.evaluate(()=>{
      advance(1.9/4);game.press()
      for(let i=0;i<200&&Math.abs(parseFloat(document.querySelector('.ft-track em').style.left)-
        parseFloat(document.querySelector('.ft-track i').style.left))>1;i++)advance(.01)
      game.release()
      const message=document.querySelector('#basketballGame [role=status]')
      for(let i=0;i<300&&!/未中|命中/.test(message.textContent);i++)advance(.02)
      return message.textContent
    })
    assert.match(wide,/未中 · 方向偏右/)
    await page.locator('.ft-exit').tap()
    assert.equal(await page.evaluate(()=>exits),1)
    assert.ok(await page.evaluate(()=>verify()))
    await page.evaluate(()=>start())
    assert.match(await page.locator('.ft-best').textContent(),/4\/5/)
    await page.evaluate(()=>game.dispose())
    assert.deepEqual(errors,[])
    console.log('Free throws: desktop, portrait, landscape, scoring, replay, record and cleanup OK')
  }finally{await browser.close()}
}

if(process.argv[1]===fileURLToPath(import.meta.url))await check()
