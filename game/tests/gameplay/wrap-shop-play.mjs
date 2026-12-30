import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {writeFileSync} from 'node:fs'
import {PNG} from 'pngjs'
import {wrapFixture} from './wrap-shop-fixture.mjs'

export async function play(plugins=[],out='local/test-output/phase3-shop'){
  const {browser,open,create,errors}=await wrapFixture(plugins,out)
  const report=[]
  let page
  async function shot(name,p=page){
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
    const png=PNG.sync.read(await p.screenshot({path:`${out}/${name}.png`,animations:'disabled'})),colors=new Set()
    for(let i=0;i<png.data.length;i+=116)colors.add(png.data.readUInt32BE(i))
    assert(colors.size>150,'Missing render: '+name)
    const view=await p.evaluate(()=>{
      const root=document.querySelector('#wrap-shop');if(!root)return null
      const nodes=root.querySelectorAll('button:not([hidden]),.ws-picker,.ws-status,.ws-caption,.ws-panel,.ws-stage')
      const overflow=[...nodes].filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+2).map(n=>n.textContent)
      const tabs=root.querySelector('nav'),bounds=el=>el.getBoundingClientRect()
      if(!tabs.hidden&&(bounds(tabs).top<bounds(root.querySelector('.ws-account')).bottom-1||bounds(tabs).bottom>bounds(root.querySelector('.ws-options')).top+1))overflow.push('tabs')
      const c=root.querySelector('canvas'),gl=c.getContext('webgl2'),pixels=new Uint8Array(c.width*c.height*4)
      gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
      let hash=11,count=0
      for(let i=0;i<pixels.length;i+=28){if(pixels[i+3])count++;hash=Math.imul(hash^pixels[i],16777619)}
      const b=root.querySelector('.ws-foot').getBoundingClientRect()
      return {overflow,width:c.width,height:c.height,hash,count,footer:b.bottom<=innerHeight&&b.right<=innerWidth}
    })
    if(view){assert.deepEqual(view.overflow,[],name);assert(view.count>1000&&view.footer,name+' '+JSON.stringify(view))}
    report.push({name,colors:colors.size,view});return view?.hash
  }
  async function driveIn(p){
    const entry=await p.evaluate(()=>{
      const {state,renderer,garage,place,changeMode,hero,keys,clear,drive,ui,scene,camera,quests,proximity}=w
      renderer.setAnimationLoop(null);state.timeScale=0;state.hour=12;state.syncClock=false
      place(236,-74.83,Math.PI/2)
      if(!changeMode('car'))throw Error('Cannot mount in aisle')
      garage.cancel();keys.add('KeyW')
      let frames=0
      while(state.pos.x<241.49&&frames++<210)drive()
      keys.clear();clear();drive();state.speed=0;state.brake=false
      w.refresh=()=>{proximity();const offer=quests.prompt();if(offer)state.near=offer;ui.update(w.time,0)}
      w.refresh();const x=state.pos.x,z=state.pos.z
      camera.position.set(230.1,3.44,-74.83);camera.lookAt(241.9,1.38,-74.83);camera.fov=38;camera.updateProjectionMatrix();renderer.render(scene,camera)
      w.snapshot=()=>JSON.stringify({pos:state.pos.toArray(),rotation:hero.root.rotation.toArray(),cam:camera.position.toArray(),q:camera.quaternion.toArray(),mode:state.mode,body:garage.active.id,appearance:quests.gear.data.style,packet:w.bridge.snapshot(),wallet:quests.account.total(),store:localStorage.getItem('smu:gear:1')})
      return {x,z,frames,near:state.near?.label,condition:state.condition.durability,batches:scene.children.filter(o=>o.userData.zone==='WrapShop').length}
    })
    console.log('Drive in',entry);assert.equal(entry.near,'车衣改装铺');assert(entry.x>=241.4&&entry.frames<210);assert.equal(entry.batches,3)
  }
  const tab=k=>`#wrap-shop [data-tab="${k}"]`,pick=k=>`#wrap-shop [data-id="${k}"]`,action=k=>`#wrap-shop [data-action="${k}"]`
  const closed=async p=>{await p.waitForFunction(()=>!w.state.paused&&!document.querySelector('#wrap-shop'));await p.evaluate(()=>w.refresh())}
  const launch=async(p,touch=false)=>{
    if(touch)await p.tap('#interact');else await p.keyboard.press('e')
    await p.waitForSelector('#wrap-shop canvas',{timeout:8000})
  }
  try{
    const ctx=await create(1280,800),p=page=await open(ctx)
    await driveIn(p);await shot('storefront')
    const original=await p.evaluate(()=>w.snapshot())
    await launch(p);const start=await shot('paint')
    const viewport=await p.locator('.ws-stage canvas').boundingBox()
    await p.mouse.move(viewport.x+.7*viewport.width,viewport.y+.5*viewport.height);await p.mouse.down()
    await p.mouse.move(viewport.x+.28*viewport.width,viewport.y+.47*viewport.height,{steps:8});await p.mouse.up()
    assert.notEqual(await shot('orbit'),start)
    await p.click(tab('finish'));await p.click(pick('chameleon'));assert(await p.isDisabled(action('review')))
    await shot('locked');await p.click(pick('matte'));await p.click(action('review'));await p.click(action('back'))
    await p.keyboard.press('Escape');await closed(p);assert.equal(await p.evaluate(()=>w.snapshot()),original)
    await p.evaluate(()=>{w.state.memory.set('rep:xp',12000);w.quests.account.spend('测试余额',w.quests.account.total()-6)})
    const poor=await p.evaluate(()=>w.snapshot());await launch(p);await p.click(tab('rim'));await p.click(pick('star'))
    await p.click(action('review'));await p.click(action('pay'));assert.match(await p.innerText('.ws-status'),/余额不足/)
    assert.equal(await p.evaluate(()=>w.snapshot()),poor);await shot('funds');await p.click('#close');await closed(p)
    const before=await p.evaluate(()=>{w.quests.account.earn('测试收入',6000);return w.quests.account.total()})
    await launch(p);await p.locator('input[type=color]').fill('#8e2464')
    for(const [t,id] of [['finish','chameleon'],['decal','pulse'],['rim','turbine'],['glow','#27ebc0'],['body','coupe']]){
      await p.click(tab(t));await p.click(pick(id))
    }
    await shot('custom');await p.click(action('review'));await shot('receipt');await p.click(action('pay'));await closed(p)
    const purchased=await p.evaluate(()=>({style:w.quests.gear.data.style,cash:w.quests.account.total(),wire:w.bridge.snapshot().cw}))
    assert.equal(purchased.cash,before-240-980-160-360-360-1600)
    assert.deepEqual(purchased.style,{body:'coupe',color:'#8e2464',preset:0,finish:'chameleon',rim:'turbine',decal:'pulse',glow:'#27ebc0'})
    const ticket=await p.evaluate(()=>{w.state.condition.hit('wall',11,100);return w.state.condition.quote()});assert(ticket.cost>0)
    await launch(p);await p.click(tab('repair'));await shot('repair');await p.click(action('review'));await p.click(action('pay'));await closed(p)
    assert.deepEqual(await p.evaluate(()=>[w.state.condition.durability,w.quests.account.total()]),[100,purchased.cash-ticket.cost])
    const stored=await p.evaluate(()=>{
      if(!w.changeMode('walk'))throw Error('Cannot leave car');w.garage.cancel();w.garage.save()
      const parked=w.garage.parked.get('car');return [parked.x,parked.z,parked.wrapPacket]
    });assert.deepEqual(stored[2],purchased.wire)
    await p.reload();await p.waitForSelector('#load[hidden]',{state:'attached'})
    const restored=await p.evaluate(()=>{
      const {garage,place,changeMode,state,quests}=w,v=garage.parked.get('car')
      place(v.x,v.z+1.38,v.yaw);garage.maskCars(null,state.pos)
      if(!changeMode('car','car'))throw Error('Cannot remount');garage.cancel()
      return {style:quests.gear.data.style,wire:w.bridge.snapshot().cw,body:garage.active.model,durability:state.condition.durability}
    })
    assert.deepEqual(restored,{style:purchased.style,wire:purchased.wire,body:3,durability:100})
    const friend=await open(ctx)
    assert.notEqual(await p.evaluate(()=>w.mp.room.selfId),await friend.evaluate(()=>w.mp.room.selfId))
    const code=await p.evaluate(()=>w.mp.room.createRoom('车主'))
    await friend.evaluate(code=>w.mp.room.joinRoom(code,'同学'),code)
    await friend.waitForFunction(()=>w.mp.remotes.list()[0]?.root.getObjectByName('WrapRim'),null,{timeout:22000})
    const seen=await friend.evaluate(()=>{
      const peer=w.mp.remotes.list()[0],model=peer.root.getObjectByName('PlayerCar')
      return {style:peer.info.cw,parts:model.getObjectsByProperty('name','WrapRim').length,decal:model.getObjectsByProperty('name','WrapDecal').length,body:peer.info.ve[2]}
    })
    const {body,preset,...custom}=purchased.style
    assert.deepEqual(seen,{style:custom,parts:4,decal:3,body:3});report.push({purchased,stored,restored,seen})
    await p.evaluate(()=>w.changeMode('walk',null,true));await friend.waitForFunction(()=>w.mp.remotes.list()[0]?.mode==='walk')
    await friend.evaluate(()=>w.mp.session.leave());await p.evaluate(()=>w.mp.session.leave());await ctx.close()
    const mobile=await create(390,844,true),m=page=await open(mobile)
    await driveIn(m);const mobileState=await m.evaluate(()=>w.snapshot())
    await launch(m,true);await shot('portrait');await m.tap(tab('rim'));await m.tap(pick('split'));await m.tap(action('review'));await shot('portrait-quote')
    await m.tap(action('back'));await m.setViewportSize({width:844,height:390});await m.tap(tab('decal'));await m.tap(pick('prism'));await shot('landscape')
    await m.tap(action('cancel'));await closed(m);assert.equal(await m.evaluate(()=>w.snapshot()),mobileState)
    await mobile.close();assert.deepEqual(errors,[])
    console.log('Shop: keyboard, touch, cancel, insufficient funds, colour/finish/decals/rims/glow/body, repair, park, reload, two-client sync passed')
  }catch(e){
    if(page&&!page.isClosed()){
      await page.screenshot({path:out+'/failure.png'});console.error((await page.locator('body').innerText()).slice(-490))
    }
    throw e
  }finally{writeFileSync(out+'/play.json',JSON.stringify({report,errors},null,2));await browser.close()}
}
if(import.meta.url===pathToFileURL(process.argv[1]??'').href)await play()
