// In-memory build, real session, controlled scenery and a manually advanced clock.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {build} from 'vite'
import {chromium} from 'playwright'

const dir='local/test-output/special-c',entry='projectiles-probe.js'
mkdirSync(dir,{recursive:true})
const [{output}]=await build({configFile:false,publicDir:false,cacheDir:dir+'/vite',logLevel:'error',plugins:[{
  name:'projectiles-probe',enforce:'pre',resolveId:id=>id.endsWith(entry)?id:null,
  load:id=>id.endsWith(entry)?`
    import * as T from 'three'
    import {kit} from '/src/shared/utils/draw.js'
    import {wet,waterLevel,hong} from '/src/world/map/layout.js'
    import {treeParts} from '/src/world/vegetation/foliage-trees.js'
    import {demolition,rounds} from '/src/gameplay/demolition/session.js'
    import {mountArsenal} from '/src/gameplay/demolition/arsenal.js'
    import {projectiles} from '/src/gameplay/demolition/projectiles.js'
    window.modules={T,kit,wet,waterLevel,hong,treeParts,demolition,rounds,mountArsenal,projectiles}
  `:null,
  transform(code,id){
    if(id.endsWith('/demolition/session.js'))return code.replace('stage:{map,effects,tank',`stage:{map,effects,tank,flight,ray,trace,detonate,stop,execute,
      point(x,y,z){
        for(let i=0;i<5;i++){
          const eye=i?ray.origin:pos
          yaw=Math.atan2(x-eye.x,eye.z-z);elevation=Math.atan2(y-eye.y-(i?0:1.62),Math.hypot(x-eye.x,z-eye.z));aim()
        }
      },
      get reload(){return reload}`)
  }
}],build:{write:false,outDir:dir,emptyOutDir:false,lib:{entry,formats:['es'],fileName:'projectiles-probe'}}})

function setup(small){
  const {T,kit,demolition,mountArsenal,rounds,treeParts}=modules
  window.check=(ok,why)=>{if(!ok)throw Error(why)}
  const canvas=document.querySelector('#scene'),renderer=new T.WebGLRenderer({canvas,preserveDrawingBuffer:true,antialias:true})
  renderer.setSize(innerWidth,innerHeight)
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,innerWidth/innerHeight,.1,400),k=kit(scene)
  scene.background=new T.Color(0xb4dded)
  scene.add(new T.HemisphereLight(0xfff8ed,0x829590,2.2))
  const light=new T.DirectionalLight(0xfff7dd,2);light.position.set(8,15,12);scene.add(light)
  k.box(0x8aa87c,0,-.1,-85,380,.2,220)
  k.box(0x797e83,0,-.04,-85,12,.1,220)
  for(let i=0;i<16;i++)for(const x of [-5.5,5.5])k.box(0xfdfbea,x,.02,8-i*4,.12,.01,2)
  function wall(id,x,z,w,h,d){
    k.building(id);k.wall(x,z,w,d,h);k.box(0xc79675,x,h/2,z,w,h,d)
    for(let y=1.5;y<h;y+=3)k.box(0x4a7185,x,y,z+d/2,w-.3,.82,.03)
    k.building(null)
  }
  wall(9100,0,-42,18,12,.08);wall('rear',0,-91,18,14,.06)
  wall('thin',20,-23,5,10,.018);wall('far',20,-80,5,10,.12)
  const tree=[-6,-14,6],neighbor=[-7.1,-14.3,4],trees=[tree,neighbor]
  for(const [x,z,h] of trees){
    k.cyl(0x785439,x,h*.32,z,.28,h*.64);k.orb(0x237650,x,h*.72,z,h*.22,h*.22,h*.22)
  }
  for(const t of trees){
    const position=new T.Float32BufferAttribute([t[0],0,t[1],t[0],t[2],t[1]],3)
    treeParts.set(t,[{position,start:0,end:6}])
  }
  let farReads=0
  for(let i=0;i<4096;i++){
    const t=[600+i%64,600+Math.floor(i/64),6]
    Object.defineProperty(t,2,{get(){farReads++;return 6}});trees.push(t)
  }
  const world=k.finish(),state={pos:new T.Vector3(),yaw:0,hour:10},hero={root:new T.Group()}
  const actors=Array.from({length:3},()=>({root:new T.Group()}));actors[1].root.visible=false
  const pursuit={guards:[actors[2]],reset(){},update:()=>({caught:false})}
  const log={sounds:[],alarm:[],impact:[],updates:0,resets:0,dispose:0,effects:0}
  const sound=(kind,value,p)=>log.sounds.push([kind,value,p?.toArray()]);sound.stop=()=>{}
  const bystanders={alarm:p=>log.alarm.push(p.toArray()),impact:(p,power)=>log.impact.push([p.toArray(),power]),
    reset:()=>log.resets++,dispose:()=>log.dispose++,update(t,dt){log.updates++;log.last=[t,dt]}}
  const session=mountArsenal(demolition({state,hero,camera,scene,world,sound,bystanders,finish:()=>session.dispose()},
    {trees,pursuit,small,actors}),sound),s=session.stage
  check(s.rounds===rounds&&log.resets===1&&!actors[0].root.visible&&!actors[1].root.visible&&actors[2].root.visible,'round start or parked actors')
  check(farReads===4096,'tree index must be built once');farReads=0
  const effectsUpdate=s.effects.update
  s.effects.update=(dt,eye)=>{check(eye===camera&&dt>=0&&dt<=.08,'effects.update arguments');log.effects++;effectsUpdate(dt,eye)}
  let t=0
  const run=(frames,dt=1/60)=>{for(let i=0;i<frames;i++)session.update(t+=dt,dt)}
  const active=()=>s.flight.shots.filter(q=>q.body.visible)
  function confirm(name){
    document.querySelector(`#demolitionHud nav [aria-label="${name}"]`).click()
    const action=document.querySelector('#dm-pause:modal #dm-confirm-action')
    check(action&&document.activeElement.id==='dm-resume'&&state.specialRound,'missing round confirmation: '+name)
    action.click()
  }
  const reset=()=>{confirm('重新开始');s.execute('THUGSTOOLS');s.point(0,5,-42);run(1)}
  const render=()=>{
    renderer.render(scene,camera)
    const c=document.createElement('canvas');c.width=canvas.width;c.height=canvas.height
    const ctx=c.getContext('2d');ctx.drawImage(canvas,0,0)
    const pixels=new Uint32Array(ctx.getImageData(0,0,c.width,c.height).data.buffer)
    const body=active()[0].body,hex=body.material.color.getHex(),rgb=[hex>>16,hex>>8&255,hex&255]
    let count=0
    for(const p of pixels)if(Math.abs((p&255)-rgb[0])+Math.abs((p>>8&255)-rgb[1])+Math.abs((p>>16&255)-rgb[2])<8)count++
    return {colors:new Set(pixels).size,count,kind:body.geometry.type,z:body.position.z}
  }
  window.test={s,session,log,actors,tree,neighbor,run,active,reset,confirm,render,scene,hero,camera,state,farReads:()=>farReads}
  s.point(0,5,-42);run(1,.2)
  check(log.last[0]===.2&&log.last[1]===.08,'NPC clock or frame clamp')
}

function flightChecks(){
  const {T,rounds,projectiles,wet,waterLevel,hong}=modules,{s}=test,{map}=s
  const hits=[],group=new T.Group(),muzzle=new T.Object3D(),ray=new T.Ray()
  const corner=[2,138,4],diagonal=[31.98,32.02,4],boundary=[15.97,21,6]
  const f=projectiles(group,map,[corner,diagonal,boundary],q=>{
    hits.push({id:q.id,p:q.end.toArray(),bounces:q.bounces,power:q.power})
    if(Array.isArray(q.id))map.fallen.add(q.id)
  })
  function aim(x,y,z,dx=0,dy=0,dz=-1){
    ray.origin.set(x,y,z);ray.direction.set(dx,dy,dz).normalize();muzzle.position.copy(ray.origin);return ray
  }
  function fire(i){check(f.launch(ray,muzzle,rounds[i]),'pool exhausted')}
  const run=(n,dt=.08)=>{for(let i=0;i<n;i++)f.update(dt)}
  const clear=()=>{hits.length=0;f.reset();map.reset()}
  const cadences=[]
  for(const dt of [1/60,1/30,.08]){
    clear();aim(20,5,0);fire(2);run(Math.ceil(.35/dt),dt)
    check(hits.length===1&&hits[0].id==='thin'&&Math.abs(hits[0].p[2]+22.991)<.001,'thin obstacle at '+dt)
    clear();aim(0,2,0);fire(3);run(Math.ceil(1.45/dt),dt)
    check(hits.length===1&&hits[0].bounces===2&&hits[0].p[1]===0,'bounce count at '+dt)
    cadences.push({dt,bounceZ:hits[0].p[2]})
  }
  check(Math.max(...cadences.map(x=>x.bounceZ))-Math.min(...cadences.map(x=>x.bounceZ))<.1,'bounce drift')
  clear();aim(20,5,0);map.fallen.add('thin');fire(2);run(1);map.fallen.delete('thin');run(12)
  check(hits.length===1&&hits[0].id==='thin','new blocker after launch')
  clear();aim(20,5,0);fire(2);run(1);map.fallen.add('thin');run(12)
  check(hits.length===1&&hits[0].id==='far','vanished blocker after launch')
  clear();aim(20,5,0);fire(2);map.fallen.add('thin');map.fallen.add('far');run(32)
  check(!hits.length&&!f.shots.some(q=>q.body.visible||q.trail.visible),'air impact or unbounded flight')
  clear();aim(20,8,0);fire(2);const b=map.strike('thin',new T.Vector3(20,1,-23),8)
  check(f.trace(aim(20,1,0),true).id==='far','opening in a falling wall stopped a shot')
  map.update(1.1);run(14)
  check(map.falling.has(b)&&hits.length===1&&hits[0].id==='far','sinking wall caught a shot in empty space')
  check(f.trace(aim(20,1,0),true).id==='thin','remaining lower wall was missed')
  clear();const facade=map.strike(9100,new T.Vector3(0,5,-42),16);facade.damageState.z=.36
  check(f.trace(aim(0,11,0),true).id==='rear'&&f.trace(aim(0,1,0),true).id===9100,'row removal during collapse')
  clear();aim(15.97,2,30);fire(2);fire(2);run(5)
  check(hits.length===1&&hits[0].id===boundary,'two shots felled the same tree twice')
  clear();check(f.trace(aim(16.12,2,30),true).id===boundary,'tree across grid boundary')
  const strip=f.nearby(new T.Vector3(0,2,0),new T.Vector3(148,2,148))
  check(strip.includes(diagonal)&&!strip.includes(corner)&&new Set(strip).size===strip.length,'diagonal grove query')
  check(f.trace(aim(148,2,148,-1,0,-1),true).id===diagonal,'reverse diagonal')
  clear();aim(70,2,-460,0,-1,0);check(wet(70,-460),'water fixture')
  const lake=f.trace(ray,true);fire(2);run(1,.025);check(!hits.length,'detonated above water');run(1)
  check(hits.length===1&&hits[0].p[1]===waterLevel&&Math.abs(lake.length-(2-waterLevel))<.02,'lake surface depth')
  const [[x,z],[u,v]]=hong.points,mid=[(x+u)/2,(z+v)/2],span='bridge:'+hong.id
  const deck=f.trace(aim(mid[0],9,mid[1],0,-1,0),true);map.fallen.add(span)
  check(f.trace(ray,true).point.y===waterLevel&&deck.id===span&&deck.point.y>0,'bridge deck / lake or mutable probe')
  clear();aim(0,5,0);fire(0);run(4)
  check(f.shots[0].body.position.y>5.7,'shell arc');run(6)
  check(hits.length===1&&hits[0].id===9100&&Math.abs(hits[0].p[1]-5)<.03,'shell accuracy')
  clear();fire(1);run(2);const early=f.shots[0].travel;run(2)
  check(f.shots[0].travel>2*early,'rocket acceleration')
  clear();for(let i=0;i<4;i++)fire(5)
  check(!f.launch(ray,muzzle,rounds[5])&&f.shots.filter(q=>q.body.visible).length===12,'split pool bound')
  clear();f.dispose();check(!group.children.length,'pool dispose')
  return {cadences,lake:lake.length,deck:deck.point.y}
}

function lifecycle(){
  const {T,rounds}=modules,{s,session,hero,actors,scene,log,tree,neighbor,active,run,reset,farReads}=test
  const {map,flight}=s
  reset()
  const key=(code,type='keydown')=>window.dispatchEvent(new KeyboardEvent(type,{code}))
  const tap=code=>{key(code);key(code,'keyup')}
  const baseline=log.alarm.length
  tap('Digit4');key('KeyX');run(12);tap('Digit1');run(5);key('KeyX','keyup');run(1)
  tap('Digit4');key('Space');run(12);window.dispatchEvent(new Event('blur'));run(2)
  check(log.alarm.length===baseline,'switch or window blur fired a charged pulse')
  const button=document.querySelector('.cp-actions button.main'),canvas=document.querySelector('#scene')
  const pointer=(el,type,x=200)=>el.dispatchEvent(new PointerEvent(type,{pointerType:'touch',pointerId:10,clientX:x,clientY:300}))
  pointer(button,'pointerdown');run(30);pointer(button,'pointercancel');run(2)
  pointer(canvas,'pointerdown');run(15);pointer(canvas,'pointermove',230);pointer(canvas,'pointerup',230);run(2)
  check(log.alarm.length===baseline&&!active().length,'cancelled touch or aim drag fired a pulse')
  s.point(0,5,-42)
  tap('Space');run(1)
  check(active().length===1&&active()[0].power===1,'quick pulse')
  reset();tap('Digit2');key('KeyX');run(66);key('KeyX','keyup')
  check(log.alarm.length===baseline+4&&map.damage.get(9100)?.hits===2&&active().length===1,'held rapid fire cadence')
  const b=map.damage.get(9100),caption=()=>document.querySelector('.dm-charge span').textContent
  check(caption()===`结构受损 ${Math.round(200/b.limit)}%`,'damage message denominator')
  for(let i=0;i<60&&active().length;i++)run(1)
  check(b.hits===3&&caption()===`结构受损 ${Math.round(300/b.limit)}%`,'last hit message')
  run(121);check(caption()===`受损 ${Math.round(300/b.limit)}%`,'sight denominator')
  reset();s.point(tree[0],2,tree[1]);tap('Digit2');tap('Space');run(22)
  check(map.timber.has(tree)&&map.timber.has(neighbor)&&log.sounds.at(-1)[0]==='wood','tree or nearby wood feedback')
  const beforeWater=log.impact.length,pits=s.effects.pits.length
  const spray=scene.getObjectByName('Water spray'),ripples=scene.getObjectByName('Water ripples')
  s.detonate({end:new T.Vector3(70,modules.waterLevel,-460),line:new T.Vector3(0,-1,0),land:true,power:2})
  check(log.sounds.at(-1)[0]==='water'&&log.impact.length===beforeWater,'water triggered an NPC impact')
  run(1)
  check(spray.count>0&&ripples.count>0&&s.effects.pits.length===pits,'missing splash or crater on water')
  const {hong,wet}=modules,[[x,z],[u,v]]=hong.points,{pos}=test.state
  pos.set((x+u)/2,0,(z+v)/2);map.fallen.add('bridge:'+hong.id)
  check(map.flooded(pos.x,pos.z),'broken bridge fixture is dry')
  run(1)
  check(!wet(pos.x,pos.z)&&s.phase==='play'&&caption().includes('已返回岸边'),'broken bridge did not return player to shore')
  reset();const beforePool=log.alarm.length,signals=log.sounds.length
  check(!spray.count&&!ripples.count&&!map.fallen.size,'stale water or bridge state after restart')
  for(let i=0;i<4;i++)check(flight.launch(s.ray,s.tank.muzzle,rounds[5]),'fill pool')
  tap('KeyX');run(1)
  check(log.alarm.length===beforePool&&log.sounds.length===signals&&!s.reload,'rejected launch emitted feedback')
  const beforeReset=log.resets
  reset();check(!active().length&&flight.shots.every(q=>!q.trail.visible)&&log.resets===beforeReset+1,'reset did not clear pool')
  check(!farReads(),'a shot or blast scanned the far grove')
  const times=[]
  for(let i=0;i<90;i++){
    flight.reset();flight.launch(s.ray,s.tank.muzzle,rounds[5])
    const start=performance.now()
    for(let j=0;j<20;j++)flight.update(1/60)
    times.push((performance.now()-start)/20)
  }
  const p95=times.sort((a,b)=>a-b)[Math.ceil(times.length*.95)-1]
  check(!farReads(),'far grove scanned while flying')
  check(log.updates===log.effects,'NPC and effects update count')
  const updates=log.updates;s.stop('test');run(4);check(log.updates===updates,'NPC updated after end')
  document.querySelector('.dm-end button').click();run(1)
  check(log.updates===updates+1&&log.resets===beforeReset+2&&s.phase==='play','retry lifecycle')
  test.confirm('退出特殊模式');check(log.dispose===1&&!document.querySelector('#dm-pause'),'confirmed exit did not dispose')
  session.dispose();run(1)
  check(log.dispose===1&&log.updates===updates+1&&!scene.getObjectByName('DemolitionRound')&&hero.root.visible,'dispose lifecycle')
  check(actors[0].root.visible&&!actors[1].root.visible&&actors[2].root.visible,'parked actor restoration')
  check(!document.querySelector('#demolitionHud,#courtPad'),'orphaned HUD')
  return {p95MsPerStepInBatchesOf20:p95,distantTrees:4096,farReads:farReads(),updates:log.updates,resets:log.resets,
    dispose:log.dispose,alarms:log.alarm.length,impacts:log.impact.length,sounds:log.sounds.map(([k,v])=>[k,v])}
}

const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader','--mute-audio']})
const report=[],names=['坦克炮','火箭弹','速射炮','弹跳球炮','脉冲炮','分裂弹']
try{
  for(const mobile of [false,true]){
    const viewport=mobile?{width:390,height:844}:{width:1180,height:720},label=mobile?'touch':'desktop'
    const page=await browser.newPage({viewport,hasTouch:mobile,isMobile:mobile}),errors=[]
    if(!mobile)await page.addInitScript(()=>Object.defineProperty(navigator,'maxTouchPoints',{value:0}))
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
    page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(0,500))}})
    await page.route('**/*',r=>{
      const path=new URL(r.request().url()).pathname
      if(path==='/')return r.fulfill({contentType:'text/html',body:`<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><style>body{margin:0;font-family:system-ui}*{box-sizing:border-box}[hidden]{display:none!important}canvas{display:block;touch-action:none}button{background:none;border:none;color:inherit}</style><body class=playing><canvas id=scene></canvas><script type=module src=/test.js></script>`})
      if(path==='/test.js')return r.fulfill({contentType:'text/javascript;charset=utf-8',body:output.find(f=>f.isEntry).code})
      return r.fulfill({status:204})
    })
    const click=selector=>mobile?page.tap(selector):page.click(selector)
    const selected=async i=>{
      assert.equal(await page.getAttribute('#demolitionHud','data-weapon'),String(i))
      assert.equal(await page.textContent('.dm-charge b'),names[i])
      assert.equal(await page.getAttribute('.dm-arsenal button[aria-pressed=true]','aria-label'),names[i])
    }
    const fire='.cp-actions button.main',swap='.cp-actions button:not(.main)'
    try{
      await page.goto('https://projectiles.test/')
      await page.addStyleTag({content:output.filter(f=>f.fileName.endsWith('.css')).map(f=>f.source).join('\n')})
      await page.evaluate(setup,mobile);await selected(2)
      assert.equal(await page.locator('.dm-arsenal button:visible:disabled').count(),4)
      await page.keyboard.press('1');await selected(2)
      await click('#demolitionHud [aria-label="神秘代码"]')
      await page.fill('#dm-console input','thugstools');await click('#dm-console form button')
      await page.waitForSelector('#courtPad:visible')
      const result={label,viewport,flight:await page.evaluate(flightChecks),weapons:[],errors}
      await page.evaluate(()=>{
        const panel=document.querySelector('#demolitionHud')
        for(const detail of [-1,6,'2',null,1.5])panel.dispatchEvent(new CustomEvent('dm-select',{detail}))
        check(new Set(test.s.rounds.map(w=>w.color)).size===6,'projectile colors')
      })
      await selected(2)
      for(let i=1;i<=5;i++){
        if(mobile)await click(swap);else await page.keyboard.press('r')
        await selected((i+1)%5+1)
      }
      for(let i=0;i<6;i++){
        await page.evaluate(()=>test.reset())
        if(!i){
          await page.evaluate(()=>test.s.execute('PANZER'))
          await page.keyboard.press('r');await page.keyboard.press('Digit3')
          assert.equal(await page.locator('.dm-arsenal button:visible').count(),1)
        }else if(mobile)await click(`.dm-arsenal button:nth-child(${i+1})`)
        else await page.keyboard.press(`Digit${i}`)
        await selected(i)
        if(i===4){
          if(mobile)await page.dispatchEvent(fire,'pointerdown',{pointerType:'touch',pointerId:3})
          else await page.keyboard.down('x')
          await page.evaluate(()=>{test.run(60);check(!test.active().length,'pulse fired before release')})
          assert.equal(await page.textContent('.dm-charge span'),'蓄力 100%')
          if(mobile)await page.dispatchEvent(fire,'pointerup',{pointerType:'touch',pointerId:3})
          else await page.keyboard.up('x')
        }else if(mobile)await click(fire)
        else await page.keyboard.press(i%2?'Space':'x')
        const frame=await page.evaluate(i=>{
          const {active,run,log,s,render}=test
          run(1);const shots=active(),z=shots[0]?.body.position.z
          check(document.querySelector('.dm-sight').classList.contains('locked')===(i!==3),'directional sight versus lock')
          check(shots.length===(i===5?3:1)&&shots[0].weapon===s.rounds[i],'wrong projectile count or weapon')
          check(log.alarm.length===i+1&&log.alarm.at(-1).every(v=>v===0)&&log.sounds.at(-1)[0]==='fire'&&log.sounds.at(-1)[1]===i,'launch notification')
          run(i===1?14:i===2||i===4?6:10)
          check(shots.every(q=>q.trail.visible&&q.body.position.z<z-2&&!s.map.damage.size),'projectile or trail did not move')
          if(i===5)check(shots[0].body.position.x>0&&shots[2].body.position.x<0,'fan spread')
          return render()
        },i)
        assert(frame.colors>80&&frame.count>3,`${label} ${names[i]} invisible ${JSON.stringify(frame)}`)
        await page.screenshot({path:`${dir}/${label}-${i+1}.png`})
        const observed=await page.evaluate(i=>{
          const {active,run,log,s}=test,n=log.impact.length,from=log.sounds.length
          run(115);const impacts=log.impact.slice(n),audio=log.sounds.slice(from)
          check(!active().length&&impacts.length===(i===5?3:1)&&audio.length===impacts.length,'wrong impact count')
          check(impacts.every(([p,power],j)=>power===[1,2,1,1,3,1][i]&&audio[j][0]==='impact'&&audio[j][1]===power&&p.every((v,k)=>audio[j][2][k]===v)),'wrong impact feedback')
          if(i===3)check(s.effects.pits.length===1,'bounce final contact')
          else check(s.map.damage.get(9100)?.hits===[1,2,1,0,3,3][i],'wrong structure damage')
          return impacts
        },i)
        result.weapons.push({name:names[i],frame,observed})
      }
      assert.equal(new Set(result.weapons.map(w=>w.frame.kind)).size,6)
      const x=viewport.width/2,y=viewport.height*.43
      if(!mobile)await page.mouse.move(x,y)
      await page.evaluate(()=>{
        test.reset();const {s}=test
        const target=s.trace(s.ray,true)
        check(target.id===9100,'fixture missed front wall')
        window.centerHit=target.point.clone()
      })
      if(mobile)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y)
      await page.evaluate(()=>{
        const {s,camera}=test
        test.run(1);check(test.active().length===1,'scene tap failed')
        const expected=centerHit.clone().project(camera)
        check(Math.hypot(expected.x,expected.y)<1e-5,'click moved the crosshair '+expected.toArray())
        const rest=camera.rotation.x
        test.run(2);check(camera.rotation.x>rest+.004,'missing recoil')
        test.run(14);check(Math.abs(camera.rotation.x-rest)<.0001,'recoil did not settle')
        test.run(14);check(test.scene.getObjectByName('Blast front').count>0,'missing blast front')
        check(!document.querySelector('.dm-hit').hidden,'missing feedback on impact')
        test.run(30)
        check(s.map.damage.get(9100)?.hits===1,'scene tap missed visible wall '+JSON.stringify([...s.map.damage.keys()]))
        check(centerHit.distanceTo(new modules.T.Vector3().fromArray(test.log.impact.at(-1)[0]))<.01,'shot missed center')
      })
      if(!mobile){
        await page.mouse.move(x+32,y-16,{steps:4})
        await page.evaluate(()=>{
          const {run,s,camera,state,hero}=test;run(1)
          check(state.yaw>0&&s.ray.direction.y>.09,'right/up mouse direction '+s.ray.direction.toArray())
          check(Math.abs(state.yaw+hero.root.rotation.y)<1e-6,'actor yaw drift')
          check(camera.getWorldDirection(new modules.T.Vector3()).angleTo(s.ray.direction)<1e-6,'camera differed from aim')
          const rect=document.querySelector('.dm-sight').getBoundingClientRect()
          check(Math.abs(rect.left+rect.width/2-innerWidth/2)<.01&&Math.abs(rect.top+rect.height/2-innerHeight/2)<.01,'reticle moved')
          document.exitPointerLock?.()
        })
        await page.waitForFunction(()=>!document.pointerLockElement)
      }
      result.lifecycle=await page.evaluate(lifecycle)
      assert.deepEqual(errors,[]);report.push(result);console.log(label,'PASS',result.flight,result.lifecycle)
    }catch(e){await page.screenshot({path:`${dir}/${label}-failed.png`});throw e}
    finally{await page.close()}
  }
  writeFileSync(`${dir}/report.json`,JSON.stringify(report,null,2))
}finally{await browser.close()}
