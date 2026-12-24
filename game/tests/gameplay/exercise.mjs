import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'

const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({hasTouch:true}),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('https://exercise.test/**',route=>{
    const req=route.request(),path=new URL(req.url()).pathname
    const js=body=>route.fulfill({contentType:'text/javascript',body})
    if(path==='/')return route.fulfill({contentType:'text/html',body:''})
    if(path==='/icons.js')return js('export const {ChevronsUp,LogOut,createElement}=window.lucide')
    if(path.endsWith('.css')&&req.resourceType()==='script')return js('')
    if(!/^\/(src|node_modules\/(three|lucide))\/[\w./-]+\.(js|css|json)$/.test(path))return route.abort()
    const type=path.endsWith('.json')?'application/json':path.endsWith('.css')?'text/css':'text/javascript'
    return route.fulfill({path:fileURLToPath(new URL('../..'+path,import.meta.url)),contentType:type})
  })
  await page.goto('https://exercise.test/')
  await page.addScriptTag({url:'/node_modules/lucide/dist/umd/lucide.min.js'})
  await page.addScriptTag({type:'importmap',content:JSON.stringify({imports:{lucide:'/icons.js',
    three:'/node_modules/three/build/three.module.js','three/addons/':'/node_modules/three/examples/jsm/'}})})
  await page.addStyleTag({url:'/src/presentation/ui/style.css'});await page.addStyleTag({url:'/src/gameplay/sports/exercise.css'})
  await page.addStyleTag({url:'/src/shared/utils/speech.css'})
  const spot=await page.evaluate(async()=>{
    const T=await import('three'),{Capsule}=await import('three/addons/math/Capsule.js')
    const {kit}=await import('/src/shared/utils/draw.js'),{student}=await import('/src/actors/player/people.js')
    const {canStep,ground,trackPoint,trackLocal,nearFence}=await import('/src/world/map/layout.js')
    const {trackBoundary}=await import('/src/world/props/courts.js'),{buildExercise,exerciseSession}=await import('/src/gameplay/sports/exercise.js')
    const scene=new T.Scene(),k=kit(scene)
    trackBoundary(k)
    const point=buildExercise(k),world=k.finish(),bar=scene.getObjectByName('Athletics_PullUpBar')
    const [u,v]=trackLocal(point.x,point.z)
    const blocked=(x,z)=>{
      const y=ground(x,z)
      return world.capsuleIntersect(new Capsule(new T.Vector3(x,y+.346,z),new T.Vector3(x,y+1.42,z),.335))
    }
    let previous=trackPoint(-56,0)
    for(const end of [trackPoint(-55,v),[point.x,point.z]]){
      const start=previous
      for(let i=1;i<=60;i++){
        const next=start.map((a,j)=>a+(end[j]-a)*i/60)
        if(!canStep(...previous,...next)||nearFence(...next)||blocked(...next))throw Error('Blocked approach '+next)
        previous=next
      }
    }
    for(const side of [-1,1])for(const approach of [-1,1]){
      if(!blocked(...trackPoint(u+.25*approach,v+.93*side)))throw Error('Missing post collider')
    }
    const hero=student(scene,0xfffbef,0x22475b,true),camera=new T.PerspectiveCamera(54,1,.075,330)
    const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
    document.body.append(renderer.domElement);scene.background=new T.Color(0xc2e2ec)
    scene.add(new T.HemisphereLight(0xffffff,0xe6ddd0,2.55))
    const state={paused:false},at=name=>hero.root.getObjectByName(name),pos=o=>o.getWorldPosition(new T.Vector3())
    let session,t=0,exits=0
    function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)}
    addEventListener('resize',resize)
    addEventListener('keydown',e=>{if(e.code==='Space'&&!e.repeat){e.preventDefault();session.press()}})
    window.start=()=>{
      resize();hero.root.position.set(2,0,4);hero.root.rotation.y=.4;hero.root.visible=false
      camera.position.set(1,2,3)
      session=exerciseSession({scene,state,hero,camera,finish(){exits++;session.dispose()}},point)
    }
    window.step=(dt,paused=false)=>{
      state.paused=paused
      const n=Math.max(1,Math.ceil(dt*60))
      for(let i=0;i<n;i++){
        session.update(t+=dt/n,dt/n)
        for(const [prefix,s] of [['Left',-1],['Right',1]]){
          const target=bar.localToWorld(new T.Vector3(s*.36,0,0))
          if(pos(at(prefix+'Hand')).distanceTo(target)>1e-6)throw Error('Grip slipped')
        }
      }
      renderer.render(scene,camera)
      for(const name of ['LeftHand','RightHand','Head','LeftFoot','RightFoot']){
        const p=pos(at(name)).project(camera)
        const el=document.elementFromPoint((1+p.x)*innerWidth/2,(1-p.y)*innerHeight/2)
        if(el?.id!=='exerciseGame')throw Error(name+' clipped or covered at '+innerWidth+' x '+innerHeight)
      }
      return [pos(at('Head')).y-pos(bar).y,Number(document.querySelector('.ex-count b').textContent)]
    }
    // Wait for the swing to come through the middle, as a player would.
    window.middle=()=>{for(let i=0;i<300&&!session.inZone;i++)session.update(t+=1/60,1/60);return session.inZone}
    // Pull from the hang, let go just over the bar and lower all the way.
    window.repeat=(times,clean)=>{
      const run=seconds=>{for(let k=0;k<seconds*60;k++)session.update(t+=1/60,1/60)}
      for(let i=0;i<times;i++){
        if(clean)middle();else for(let j=0;j<300&&session.inZone;j++)run(1/60)
        session.press();run(clean?.6:1);session.release();run(.7)
      }
      return Number(document.querySelector('.ex-count b').textContent)
    }
    window.cleanup=()=>{
      session.dispose();session.press();session.update(t,1)
      return [exits,!!document.querySelector('#exerciseGame'),hero.root.visible,hero.root.position.toArray(),
        hero.root.rotation.y,camera.position.toArray(),camera.fov,at('RightHand').children[0].visible,!!bar.parent]
    }
    return point
  })
  assert.equal(spot.label,'引体向上')
  const step=dt=>page.evaluate(dt=>step(dt),dt)
  let runs=0
  for(const [width,height] of [[1200,760],[390,844],[320,568],[667,375]]){
    await page.setViewportSize({width,height});await page.evaluate(()=>start())
    const [hang,count]=await step(0);assert.ok(hang<-.3&&count===0)
    const before=PNG.sync.read(await page.screenshot())
    // A short tap gets nowhere; holding the button or Space pulls all the way up.
    await page.locator('.ex-pull').tap();assert.equal((await step(1))[1],0)
    assert.ok(await page.evaluate(()=>middle()))
    await page.keyboard.down('Space')
    const top=await step(.8);assert.ok(top[0]>.13&&top[1]===0)
    assert.deepEqual(await page.evaluate(()=>step(.5,true)),top)
    const after=PNG.sync.read(await page.screenshot())
    let changed=0
    for(let i=width*Math.floor(.21*height);i<width*Math.floor(.78*height);i++){
      if(before.data.readUInt32BE(4*i)!==after.data.readUInt32BE(4*i))changed++
    }
    assert.ok(changed>width*height*.003,'Static exercise scene')
    await page.keyboard.up('Space');assert.equal((await step(1))[1],1)
    assert.ok(await page.evaluate(()=>middle()))
    const box=await page.locator('.ex-pull').boundingBox()
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down()
    // The grip gives out if the top is held too long.
    assert.equal((await step(3.4))[1],1)
    assert.equal(await page.locator('.ex-pull span').innerText(),'手滑了')
    assert.equal((await step(1))[1],2);await page.mouse.up()
    // Pulling through the middle of the swing lasts the whole round.
    assert.equal(await page.evaluate(()=>repeat(4,true)),6)
    await step(45)
    assert.match(await page.locator('.ex-note').innerText(),/时间到 · 6 次/)
    assert.equal(await page.locator('.ex-pull span').innerText(),'再来一次')
    // Heaving against the swing runs out of stamina first.
    await page.locator('.ex-pull').tap();assert.equal((await step(0))[1],0)
    const hauled=await page.evaluate(()=>repeat(20,false))
    assert.ok(hauled>4&&hauled<12,'stamina '+hauled)
    assert.match(await page.locator('.ex-note').innerText(),/力竭了/)
    await page.locator('.ex-pull').tap();assert.equal((await step(0))[1],0)
    await page.keyboard.down('Space');await step(.45);await page.locator('.ex-exit').tap();await page.keyboard.up('Space')
    assert.deepEqual(await page.evaluate(()=>cleanup()),[++runs,false,false,[2,0,4],.4,[1,2,3],54,false,true])
  }
  assert.deepEqual(errors,[])
  console.log('Track approach, collisions, 3D pull-ups, touch, Space, pause and exit passed',spot)
}finally{await browser.close()}
