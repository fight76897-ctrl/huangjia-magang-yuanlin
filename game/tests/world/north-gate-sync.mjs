import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {gateIsland} from '../../src/world/map/layout.js'
import {compressModels} from '../../tools/build/offline-game.mjs'

const root=resolve(import.meta.dirname,'../..'),out=resolve(root,'local/test-output/gate-fixes/gate-sync')
const tmp=resolve(out,'tmp'),url='https://gate.test/',viewport={width:900,height:560}
mkdirSync(tmp,{recursive:true})
for(const key of ['TEMP','TMP','TMPDIR'])process.env[key]=tmp
const {build}=await import('vite'),{viteSingleFile}=await import('vite-plugin-singlefile'),{chromium}=await import('playwright')
const probe={name:'north-gate-sync',enforce:'pre',transform(code,id){
  if(id.endsWith('/src/gameplay/multiplayer/webrtc-room.js')){
    const defaults='iceServers=DEFAULT_ICE,signalFactory=openMqttSignal'
    assert.equal(code.split(defaults).length,2)
    return code.replace(defaults,'iceServers=[],signalFactory=null')
  }
  if(!id.endsWith('/src/core/main.js'))return
  const start='openStop(firstStop)'
  assert.equal(code.split(start).length,2)
  return code.replace(start,`memory.set('phone:hello');state.timeScale=0;state.syncClock=false;state.hour=12
    window.checkpoint={mp,state,scene,camera,travel};${start}`)
}}
const {output}=await build({root,configFile:false,envFile:false,publicDir:false,logLevel:'error',cacheDir:out+'/vite',
  plugins:[probe,viteSingleFile()],build:{write:false,emptyOutDir:false,outDir:out}})
const html=compressModels(output.find(f=>f.fileName==='index.html').source)
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader',
  '--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']})
const clients=[],errors=[],report={browser:browser.version(),viewport,errors,phases:[],simultaneous:[]}
async function shot(page,label){
  const png=await page.screenshot({path:`${out}/${label}.png`,timeout:20000})
  assert(png.length>6000,'Blank screenshot: '+label)
}
try{
  const ctx=await browser.newContext({viewport,offline:true,serviceWorkers:'block'})
  await ctx.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:html}):r.abort())
  await ctx.routeWebSocket('**/*',socket=>{errors.push('Unexpected WebSocket');socket.close()})
  await ctx.addInitScript(()=>{
    // No ICE candidates: the real room manager falls back to its local BroadcastChannel.
    window.RTCPeerConnection=class extends RTCPeerConnection{
      constructor(options){super({...options,iceServers:[],iceTransportPolicy:'relay'})}
    }
    const post=BroadcastChannel.prototype.postMessage
    window.relayFrames=0
    BroadcastChannel.prototype.postMessage=function(msg){
      if(this.name.startsWith('mgc-room-')&&msg?.t==='d'&&msg.d?.t==='s')window.relayFrames++
      return post.call(this,msg)
    }
  })
  for(const role of ['host','guest']){
    const p=await ctx.newPage();clients.push(p)
    p.on('pageerror',e=>errors.push(`${role}: ${e.message}`))
    await p.goto(url+'#north',{timeout:100000})
    await p.waitForFunction(()=>window.checkpoint&&document.querySelector('#load').hidden,null,{timeout:95000})
    await p.evaluate(()=>{
      const g=checkpoint,arms=['East','West'].map(side=>g.scene.getObjectByName('NorthGate_Barrier_'+side))
      if(navigator.onLine||!g.scene.getObjectByName('NorthGate_CenterBooth')||arms.some(m=>!m?.isMesh||!m.visible))throw Error('Offline checkpoint unavailable')
      g.angles=()=>arms.map(m=>+m.rotation.z.toFixed(5))
      g.observe=()=>{
        const peer=g.mp.remotes.list()[0],pos=peer?.root.position,room=g.mp.room
        return {angles:g.angles(),local:[g.state.pos.x,g.state.pos.z],remote:peer?.ready&&peer.root.visible?[pos.x,pos.z]:null,
          via:room.signalKind,mqtt:room.mqttReady,frames:window.relayFrames,camera:g.camera.position.toArray()}
      }
    })
  }
  const [host,guest]=clients,code=await host.evaluate(()=>checkpoint.mp.room.createRoom('Gate A'))
  assert.match(code,/^[A-Z2-9]{6}$/)
  await guest.evaluate(c=>checkpoint.mp.room.joinRoom(c,'Gate B'),code)
  for(const p of clients)await p.waitForFunction(()=>{
    const {mp,observe}=checkpoint
    return mp.room.peers.length===2&&mp.remotes.count===1&&observe().remote&&window.relayFrames>0
  },null,{timeout:30000})
  report.transport=await host.evaluate(()=>checkpoint.mp.friends()[0].via)
  assert.equal(report.transport,'relay')

  const {x}=gateIsland,A=[x,27],B=[x,23],east=[x-3.6,8.4],west=[x+3.6,8.4]
  const closed=[0,0],left=[-1.485,0],right=[0,1.485],both=[-1.485,1.485]
  let previous=[]
  async function check(name,a,b,expected,simultaneous=false){
    const positions=[a,b],started=Date.now()
    // A stationary observer never travels. No injected snapshots or writes to the barriers.
    await Promise.all(clients.map((p,i)=>positions[i]===previous[i]?null:p.evaluate(([x,z])=>checkpoint.travel({x,z,yaw:0}),positions[i])))
    const readings=await Promise.all(clients.map(async(p,i)=>{
      const handle=await p.waitForFunction(({remote,expected,simultaneous})=>{
        const r=checkpoint.observe(),seen=checkpoint.seen
        if(simultaneous)r.angles.forEach((v,j)=>{if(Math.abs(v)>.01&&Math.abs(v)<1.475)seen[j]=true})
        if(r.remote&&Math.hypot(r.remote[0]-remote[0],r.remote[1]-remote[1])<.25&&
          r.angles.every((v,j)=>Math.abs(v-expected[j])<.00001))return {...r,seen}
      },{remote:positions[1-i],expected,simultaneous},{timeout:35000})
      const r=await handle.jsonValue();await handle.dispose()
      assert(Math.hypot(r.local[0]-positions[i][0],r.local[1]-positions[i][1])<.12,`${name}: local player moved`)
      assert.equal(r.via,'relay');assert.equal(r.mqtt,false)
      if(simultaneous)assert.deepEqual(r.seen,[true,true],`${name}: missing intermediate angles on page ${i}`)
      return r
    }))
    assert.deepEqual(readings[0].angles,readings[1].angles,name)
    const phases=simultaneous?report.simultaneous:report.phases
    phases.push({name,msUntilChecked:Date.now()-started,readings});previous=positions
    console.log(name,readings.map(r=>r.angles))
  }
  await check('closed',A,B,closed)
  await check('host-east',east,B,left);await shot(guest,'see-host-east')
  await check('both-open',east,west,both)
  await check('guest-west',A,west,right);await shot(host,'see-guest-west')
  await check('both-closed',A,B,closed)
  await check('guest-east',A,east,left)
  await check('reverse-both',west,east,both)
  await check('host-west',west,B,right)
  await check('reset',A,B,closed)
  for(const args of [['simultaneous-open',east,west,both],['simultaneous-close',A,B,closed]]){
    await Promise.all(clients.map(p=>p.evaluate(()=>{checkpoint.seen=[false,false]})))
    await check(...args,true)
  }
  await guest.evaluate(()=>checkpoint.mp.session.leave())
  await host.waitForFunction(()=>checkpoint.mp.remotes.count===0&&checkpoint.mp.room.peers.length===1)
  await host.evaluate(()=>checkpoint.mp.session.leave())
  assert.deepEqual(errors,[]);report.pass=true
  console.log('PASS: 9 paired phases and simultaneous lift/return over local relay')
}catch(e){
  errors.push(e.message)
  for(const [i,p] of clients.entries())await shot(p,'failure-'+i).catch(()=>{})
  throw e
}finally{
  await browser.close();writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n')
}
