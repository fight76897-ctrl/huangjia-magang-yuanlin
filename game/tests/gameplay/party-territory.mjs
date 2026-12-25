import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {PNG} from 'pngjs'

const dir='local/test-output/party-a',errors=[]
mkdirSync(dir,{recursive:true})
const server=await createServer({configFile:false,appType:'custom',logLevel:'error',cacheDir:dir+'/territory-vite',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false,forwardConsole:false},
  optimizeDeps:{entries:['src/gameplay/party/games/territory.js']}})
let browser
try{
  server.middlewares.use('/territory',(_,res)=>{
    res.setHeader('Content-Type','text/html; charset=utf-8')
    res.end(`<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="data:,"><style>*{box-sizing:border-box}body{margin:0;overflow:hidden;font-family:sans-serif}</style><body class="playing"><canvas id="scene"></canvas>`)
  })
  await server.listen()
  browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
  async function setup(mobile=false){
    const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1280,height:800},isMobile:mobile,hasTouch:mobile})
    page.on('pageerror',e=>errors.push(e.stack))
    await page.goto(server.resolvedUrls.local[0]+'territory')
    await page.evaluate(async()=>{
      const T=await import('/node_modules/three/build/three.module.js')
      const {createStage,colors}=await import('/src/gameplay/party/stage.js')
      const {default:game}=await import('/src/gameplay/party/games/territory.js')
      const {trackPoint,trackLocal,walkable,ground,civicObstacle}=await import('/src/world/map/layout.js')
      const {student}=await import('/src/actors/player/people.js')
      window.check=(ok,msg)=>{if(!ok)throw Error(msg)}
      check(game.id==='territory'&&game.name==='画地为牢','registration')
      for(let u=-28;u<=28;u+=.5)for(let v=-42;v<=42;v+=.5){
        const [x,z]=trackPoint(u,v)
        check(walkable(x,z)&&ground(x,z)===0&&!civicObstacle(x,z,.4),'pitch blocked')
      }
      window.round=(n=2,seed=7,mode='bots',scene=new T.Scene())=>{
        const draw=mode==='draw',guest=mode==='guest',net=guest||mode==='host'
        const players=Array.from({length:n},(_,i)=>({id:'p'+i,name:'选手'+i,bot:i>0&&!(net&&i===1),color:colors[i]}))
        const config={sid:'test',selfId:guest?'p1':'p0',authority:'p0',players,seed,options:{seats:n}}
        const camera=new T.PerspectiveCamera(63,innerWidth/innerHeight,.08,330),events=[],packets=[]
        const hero=draw?student(scene,0xffffff,0x22475b,true):{root:new T.Group()}
        let pitch=0,closed=0,again=0,peer
        const kit={scene,camera,hero,state:{yaw:0},pitch:()=>pitch,setPitch:v=>pitch=v,chime(){},notice(){},finish(){},account:{earn(){}}}
        const wire={send:(data,to)=>packets.push({to,data:structuredClone(data)}),position(id){
          const a=peer?.S.self
          if(a?.id===id)return {x:a.pos.x,y:a.pos.y,z:a.pos.z,v:a.speed,yaw:a.yaw}
        }}
        const session=createStage(kit,game,config,wire,{closed:()=>closed++,again:()=>again++})
        const S=session.stage,G=S.game,emit=S.emit
        S.emit=e=>{events.push(structuredClone(e));emit(e)}
        if(!draw){S.spark=()=>{};S.shout=()=>{};S.feed=()=>{}}
        for(const a of S.actors){
          if(!draw)a.person={root:new T.Group(),animate(){},fall(){}}
          if(mode==='bots'){a.isSelf=false;a.bot=true}
          check(a.score===25&&S.actors.every(b=>a===b||a.pos.distanceTo(b.pos)>7),'dirty start or overlapping land')
        }
        const batches=S.group.children.filter(o=>o.isInstancedMesh)
        check(batches.length===2&&batches[0].count===2400&&G.bounds.halfX===28&&G.bounds.halfZ===42,'unbatched or incorrect dimensions')
        S.now=3.5
        const step=(dt=.05)=>session.update(S.now+dt,dt)
        const move=(a,x,z)=>{const p=trackPoint((x+.5)*1.4-28,(z+.5)*1.4-42);a.pos.set(p[0],0,p[1]);S.time+=.05;G.tick(.05)}
        const dispose=()=>{session.dispose();check(closed===1&&!S.group.parent,'leaked arena');return again}
        return {S,G,events,packets,scene,camera,step,move,dispose,batches,trackLocal,connect:q=>peer=q}
      }
      window.runGame=(n,seed,mode)=>{
        const {S,G,events,batches,step,dispose,trackLocal}=round(n,seed,mode)
        const frames=[],sizes=[],pack=G.pack,tick=G.tick,render=G.render
        let ruleMs=0,renderMs=0,full=0,peakLine=0
        G.pack=()=>{const data=pack();if(data){sizes.push(JSON.stringify(data).length);if(data[1])full++}return data}
        G.tick=dt=>{const t=performance.now();tick(dt);ruleMs+=performance.now()-t}
        G.render=dt=>{const t=performance.now();render(dt);renderMs+=performance.now()-t}
        if(mode==='solo')dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}))
        while(S.phase!=='over'&&S.time<91){
          const t=performance.now();step();frames.push(performance.now()-t)
          if(mode==='solo'&&frames.length===63)dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'}))
          peakLine=Math.max(peakLine,batches[1].count)
          if(frames.length%15)continue
          let sum=0
          for(const a of S.actors){
            const [u,v]=trackLocal(a.pos.x,a.pos.z)
            check(Math.abs(u)<=28&&Math.abs(v)<=42&&a.score>0&&a.score<=2400,'invalid position or area')
            sum+=a.score
          }
          check(sum<=2400,'overlapping ownership')
        }
        const end=events.filter(e=>e.e==='end'),captures=events.filter(e=>e.e==='parcel').length,cuts=events.filter(e=>e.e==='cutLine').length
        check(end.length===1&&new Set(end[0].rank).size===n&&S.time>=90,'missing standings')
        check(S.ranking.every((a,i)=>!i||S.ranking[i-1].score>=a.score),'area ranking')
        check(S.ranking.filter(a=>a.score===S.ranking[0].score).length===end[0].winners.length,'incorrect winners')
        check(peakLine>0&&captures>=2&&S.ranking[0].score>25,'inactive bots')
        check(sizes.length>10&&Math.max(...sizes)<3260&&full>=40&&full<52,'board refresh budget')
        document.querySelector('.pt-card button.main').click();check(dispose()===1&&!document.querySelector('#partyHud,#courtPad'),'rematch or cleanup')
        const sum=a=>a.reduce((s,v)=>s+v,0),ms=v=>+(v/frames.length).toFixed(4)
        frames.sort((a,b)=>a-b)
        return {n,seed,mode,captures,cuts,peakLine,winning:S.ranking[0].score,rulesMs:ms(ruleMs),uploadPrepMs:ms(renderMs),
          stageMs:ms(sum(frames)),p95Ms:+frames[Math.floor(frames.length*.95)].toFixed(2),bytesSec:Math.round(sum(sizes)/90),maxBytes:Math.max(...sizes)}
      }
    })
    return page
  }
  const page=await setup()
  await page.evaluate(()=>{
    const host=round(2,7,'host'),guest=round(2,7,'guest')
    const {S,G,move,events,batches}=host,[a,b]=S.actors
    S.phase=guest.S.phase='play'
    const score=q=>q.S.actors.map(a=>a.score).join(',')
    const initial=G.pack();guest.G.unpack(initial)
    move(a,26,51);move(a,26,45);move(a,20,45)
    G.render();check(a.score===25&&batches[1].count===16,'unclosed path should not score')
    const open=G.pack();guest.G.unpack(open);guest.G.render()
    check(guest.batches[1].count===16,'line omitted from patch')
    move(a,20,51);G.render()
    check(a.score===65&&batches[1].count===0,'7 by 7 rectangle minus 3 by 3 overlap')
    const closed=G.pack();guest.G.unpack(closed);guest.G.unpack(initial);guest.G.unpack(open)
    check(score(host)===score(guest),'old snapshots undid capture')
    // Drop a patch. The receiver must wait for a full frame and recover without replaying moves.
    move(a,32,51);G.pack();move(a,32,46);guest.G.unpack(G.pack());guest.G.render()
    check(guest.batches[1].count===0,'applied a delta without its base')
    S.time=2.1;guest.G.unpack(G.pack());guest.G.render();G.render()
    check(guest.batches[1].count===batches[1].count&&batches[1].count===11,'full refresh did not restore line')
    const position=a.pos.clone(),last=a.data.last
    move(b,30,9);move(b,30,52);G.render()
    check(!events.some(e=>e.e==='cutLine'||e.e==='spawn')&&a.score===65,'crossing interrupted a player')
    check(a.pos.equals(position)&&a.data.last===last,'crossing moved a player or reset the trace')
    const cross=51*40+30,mark=(q,i)=>q.batches[0].instanceColor.array.slice(i*3,i*3+3).join(',')
    guest.G.unpack(G.pack());guest.G.render()
    check(mark(host,cross)===mark(guest,cross)&&mark(host,cross)!==mark(host,cross-1)&&mark(host,cross)!==mark(host,cross-40),'crossing marker out of sync')
    const extended=batches[1].count
    move(a,32,43);G.render();check(batches[1].count===extended+3,'trail did not continue after crossing')
    move(a,24,43);move(a,24,48);G.render()
    check(a.score>100&&mark(host,cross)===mark(host,cross-40),'closing one loop erased the other line')
    const expanded=a.score
    move(b,19,52);move(b,19,9)
    check(a.score<expanded&&a.score>=1&&b.score>250,'territory cannot be retaken')
    G.render();check(batches[1].count===0,'finished lines remained on board')
    S.time=90;G.tick(.05)
    for(const {to,data} of host.packets)if(to==='p1'&&data.t==='ev')guest.S.receive('p0',data)
    check(score(host)===score(guest)&&guest.S.ranking[0].id===b.id,'final board differs')
    host.dispose();guest.dispose()
    const next=round(8);next.G.render();check(next.batches[1].count===0&&next.S.actors.every(a=>a.score===25),'rematch did not reset');next.dispose()
  })
  const stats=[]
  for(let n=2;n<=8;n++)for(const seed of [11,71])stats.push(await page.evaluate(args=>runGame(...args),[n,seed,'bots']))
  for(const n of [2,8])stats.push(await page.evaluate(args=>runGame(...args),[n,39,'solo']))
  console.table(stats)
  assert(stats.every(s=>s.cuts===0));assert(stats.every(s=>s.bytesSec<2000))
  const network=await page.evaluate(()=>{
    const host=round(8,53,'host'),guest=round(8,53,'guest')
    host.connect(guest);guest.connect(host)
    const size=data=>new TextEncoder().encode(JSON.stringify(data)).length
    let messages=0,bytes=0,custom=0,compared=0
    dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}))
    for(let i=0;i<1850&&host.S.phase!=='over';i++){
      if(i===50)dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'}))
      host.step();guest.step()
      for(const {to,data} of host.packets.splice(0)){
        check(to==='p1','packet to a computer')
        messages++;bytes+=size(data)
        if(data.g)custom+=size(data.g)
        if(data.ev&&['cutLine','parcel','territoryFinal'].includes(data.ev.e))custom+=size(data.ev)
        guest.S.receive('p0',data)
        if(data.g){
          guest.G.render();compared++
          check(host.S.actors.every((a,j)=>guest.S.actors[j].score===a.score),'score divergence')
          check(host.batches[1].count===guest.batches[1].count,'different trail length')
          const local=host.batches[0].instanceColor.array,remote=guest.batches[0].instanceColor.array
          for(let j=0;j<local.length;j++)check(local[j]===remote[j],'different rendered cell')
        }
      }
    }
    check(compared>100&&guest.S.phase==='over'&&host.S.phase==='over','incomplete eight-player sync')
    check(host.S.ranking.every((a,i)=>guest.S.ranking[i].id===a.id),'different final ranking')
    host.dispose();guest.dispose()
    return {messages,compared,gameBytesPerSecond:Math.round(custom/90),stageBytesPerSecond:Math.round(bytes/90)}
  })
  assert(network.gameBytesPerSecond<2000)
  console.log('Eight players, one guest over 90 seconds',network)
  await page.close()
  if(process.argv.includes('--capture'))for(const mobile of [false,true]){
    const p=await setup(mobile)
    const data=await p.evaluate(async()=>{
      const T=await import('/node_modules/three/build/three.module.js')
      const {prepareAvatar}=await import('/src/actors/player/people.js')
      const {kit}=await import('/src/shared/utils/draw.js'),{architecture}=await import('/src/world/buildings/architecture.js'),{garden}=await import('/src/world/vegetation/garden.js')
      const scene=new T.Scene(),k=kit(scene);await Promise.all([prepareAvatar(),architecture(k)]);garden(k);k.finish()
      scene.background=new T.Color(0xaccde7);scene.add(new T.HemisphereLight(0xffffff,0xffeed4,1.95))
      const sun=new T.DirectionalLight(0xfffbe7,1.8);sun.position.set(7,12,4);scene.add(sun)
      const renderer=new T.WebGLRenderer({canvas:document.querySelector('#scene'),antialias:true,preserveDrawingBuffer:true})
      renderer.setSize(innerWidth,innerHeight)
      const q=round(8,32,'draw',scene),origin=q.S.self.pos.clone()
      dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}))
      for(let i=0;i<165;i++){
        if(i===37){dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'}));dispatchEvent(new KeyboardEvent('keydown',{code:'KeyD'}))}
        if(i===76)dispatchEvent(new KeyboardEvent('keyup',{code:'KeyD'}))
        q.step()
      }
      renderer.render(scene,q.camera)
      return {moved:q.S.self.pos.distanceTo(origin),traces:q.batches[1].count,drawCalls:renderer.info.render.calls}
    })
    const png=PNG.sync.read(await p.screenshot({path:`${dir}/territory-${mobile?'touch':'desktop'}.png`}))
    const colors=new Set();for(let i=0;i<png.data.length;i+=212)colors.add(png.data.readUInt32BE(i))
    console.log(mobile?'touch':'desktop',data,colors.size,'sampled colors')
    assert(data.moved>5&&data.traces>0&&colors.size>150);await p.close()
  }
  assert.deepEqual(errors,[])
}finally{await browser?.close();await server.close()}
