import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {navigationPage} from '../world/navigation-page.mjs'

const serve=await navigationPage({probe:{name:'shared-room',enforce:'pre',transform(code,id){
  if(id.endsWith('/src/gameplay/multiplayer/webrtc-room.js'))return code.replace('iceServers=DEFAULT_ICE,signalFactory=openMqttSignal','iceServers=[],signalFactory=null')
  if(!id.endsWith('/src/core/main.js'))return
  return code.replace('openStop(firstStop)',`memory.set('phone:hello');state.timeScale=0;state.syncClock=false;state.hour=12
    window.roomGame={state,mp,enter,sites,openStop,look,get peer(){return mp.remotes.list()[0]}}
    openStop(firstStop)`)
}}})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
  const ctx=await browser.newContext({viewport:{width:900,height:540},offline:true}),errors=[]
  const host=await ctx.newPage(),guest=await ctx.newPage()
  for(const p of [host,guest]){
    p.on('pageerror',e=>errors.push(e.message))
    await p.goto(await serve(p)+'#room303');await p.waitForSelector('#load[hidden]',{state:'attached',timeout:90000})
  }
  const code=await host.evaluate(()=>roomGame.mp.room.createRoom('甲同学'))
  await guest.evaluate(c=>roomGame.mp.room.joinRoom(c,'乙同学'),code)
  async function verify(shared){
    const rooms=[]
    for(const p of [host,guest])rooms.push(await p.evaluate(()=>roomGame.mp.roomKey(roomGame.state.inside)))
    assert.equal(rooms[0]===rooms[1],shared,rooms.join(' vs '))
    for(const [i,p] of [host,guest].entries())await p.waitForFunction(({other,shared})=>{
      const {mp,peer}=roomGame
      return mp.room.peers.length===2&&peer?.ready&&peer.inside===other&&peer.root.visible===shared
    },{other:rooms[1-i],shared})
  }
  const enter=(p,id,room,floor)=>p.evaluate(([id,room,floor])=>{roomGame.enter(roomGame.sites[id],room,floor)},[id,room,floor])
  await verify(true)
  await host.click('#roomTools');await host.click('.arrange summary');await host.click('[data-shirt="2"]');await host.click('#overlay #close')
  await guest.waitForFunction(()=>roomGame.peer.data.tint===0xea7866)
  await host.click('#weather');await host.click('#sky2')
  await guest.waitForFunction(()=>roomGame.state.weather===2&&roomGame.state.raining)
  assert.deepEqual(await guest.evaluate(()=>{const {rain,wind,fog}=roomGame.state;return [rain,wind,fog]}),[.32,.35,.18])
  await guest.evaluate(()=>{
    const {peer,mp}=roomGame,resources=new Set()
    mp.remotes.group.traverse(node=>{
      if(node.geometry)resources.add(node.geometry)
      for(const m of [node.material].flat())if(m){resources.add(m);if(m.map)resources.add(m.map)}
    })
    window.lost=0
    for(const res of resources)res.addEventListener('dispose',()=>window.lost++)
    window.previousPeer=peer
  })
  await enter(guest,9,'304 宿舍',3);await verify(false)
  assert(await guest.evaluate(()=>previousPeer===roomGame.peer&&lost===0))
  await enter(host,9,'',3);await enter(guest,9,'',4);await verify(false)
  await enter(guest,9,'',3);await verify(true)
  for(const spec of [[24,'二楼小吃街',2],[1,'自习室',2],[20,'2F 局解实验室',2]]){
    await enter(host,...spec);await verify(false);await enter(guest,...spec);await verify(true)
  }
  for(const p of [host,guest])await p.evaluate(()=>roomGame.openStop('gate'))
  await verify(true)
  await host.evaluate(()=>roomGame.mp.session.leave())
  await guest.waitForFunction(()=>roomGame.mp.room.peers.length===1&&roomGame.mp.remotes.count===0)
  await guest.evaluate(()=>roomGame.mp.session.leave())
  assert.deepEqual(errors,[]);console.log('Two clients: matching rooms, separate floors, wardrobe, weather, resource lifetime and exit passed')
}finally{await browser.close()}
