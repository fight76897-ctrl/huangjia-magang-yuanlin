// Run the team games through the live stage, without building a distributable.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {PNG} from 'pngjs'

const out='local/test-output/party-a',capture=process.argv.includes('--capture')
mkdirSync(out,{recursive:true})
const server=await createServer({configFile:false,appType:'custom',logLevel:'error',cacheDir:out+'/teams-vite',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false,forwardConsole:false},
  optimizeDeps:{entries:['src/gameplay/party/games/capture-flag.js','src/gameplay/party/games/control-zone.js']}})
let browser
const errors=[]
try{
  server.middlewares.use('/teams',(_,res)=>{
    res.setHeader('Content-Type','text/html; charset=utf-8')
    res.end(`<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="data:,"><style>*{box-sizing:border-box}body{margin:0;overflow:hidden;font-family:sans-serif}</style><body class="playing"><canvas id="scene"></canvas>`)
  })
  await server.listen()
  browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
  async function setup(mobile=false){
    const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1280,height:800},isMobile:mobile,hasTouch:mobile})
    page.on('pageerror',e=>errors.push(e.stack))
    await page.goto(server.resolvedUrls.local[0]+'teams')
    await page.evaluate(async()=>{
      const T=await import('/node_modules/three/build/three.module.js')
      const {createStage,colors,flat}=await import('/src/gameplay/party/stage.js')
      const {default:flag}=await import('/src/gameplay/party/games/capture-flag.js')
      const {default:zone}=await import('/src/gameplay/party/games/control-zone.js')
      const {student}=await import('/src/actors/player/people.js')
      const {walkable,ground,civicObstacle}=await import('/src/world/map/layout.js')
      const games={flag,zone}
      window.check=(ok,msg)=>{if(!ok)throw Error(msg)}
      window.round=(id,n,seed=18,role='bots',scene=new T.Scene())=>{
        const game=games[id],draw=role==='draw',guest=role==='guest',online=guest||role==='host'
        const camera=new T.PerspectiveCamera(63,innerWidth/innerHeight,.1,330)
        const hero=draw?student(scene,0xffffff,0x235484,true):{root:new T.Group()}
        const players=Array.from({length:n},(_,i)=>({id:'p'+i,name:'选手'+i,team:i%2,color:colors[i],bot:i>0&&!(online&&i===1)}))
        const config={players,seed,sid:'team',selfId:guest?'p1':'p0',authority:'p0',options:{seats:n}}
        let pitch=0
        const events=[],packets=[],actions={again:0,closed:0,finish:0}
        const kit={hero,scene,camera,state:{yaw:0},setPitch:v=>pitch=v,pitch:()=>pitch,notice(){},chime(){},finish(){actions.finish++},account:{earn(){}}}
        const net={send:(message,to)=>packets.push({to,message:structuredClone(message)}),position(){}}
        const session=createStage(kit,game,config,net,{again:()=>actions.again++,closed:()=>actions.closed++})
        const S=session.stage,G=S.game,emit=S.emit
        S.emit=ev=>{events.push(structuredClone(ev));emit(ev)}
        check(game.id===id&&game.teams===2&&S.actors.length===n,'team contract')
        for(const a of S.actors){
          check(walkable(a.pos.x,a.pos.z)&&!civicObstacle(a.pos.x,a.pos.z,.4)&&ground(a.pos.x,a.pos.z)===0,'spawn on obstacle')
          check(S.actors.every(b=>a===b||flat(a.pos,b.pos)>2),'spawns overlap')
          if(!draw)a.person={root:new T.Group(),animate(){},fall(){}}
          if(role==='bots'){a.isSelf=false;a.bot=true}
        }
        if(!draw){S.spark=()=>{};S.shout=()=>{};S.feed=()=>{}}
        S.now=3.5
        const step=(dt=.05)=>session.update(S.now+dt,dt)
        return {S,G,events,packets,actions,step,dispose:session.dispose,scene,camera}
      }
      window.play=(id,n,seed,role)=>{
        const {S,G,events,actions,step,dispose}=round(id,n,seed,role)
        const b=G.bounds,cos=Math.cos(b.yaw),sin=Math.sin(b.yaw),seen=new Set()
        let furthest=0,crowded=0,frames=0
        if(role==='solo')dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}))
        while(S.phase!=='over'&&S.time<110){
          step();frames++
          if(frames===120&&role==='solo')dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'}))
          if(frames%10)continue
          if(id==='zone')seen.add(G.pack().index)
          const width=Math.max(...S.actors.flatMap(a=>S.actors.map(q=>flat(q.pos,a.pos))))
          if(width<3)crowded+=10
          for(const a of S.actors){
            const {x,z}=a.pos,u=(x-b.x)*cos+(z-b.z)*sin,v=(z-b.z)*cos-(x-b.x)*sin
            check(Math.abs(u)<=b.halfX&&Math.abs(v)<=b.halfZ&&Number.isFinite(a.speed),`${id}/${n} out of bounds`)
            check(walkable(x,z)&&!civicObstacle(x,z,.36)&&ground(x,z)===0,`${id} outside campus walkable area`)
            furthest=Math.max(furthest,Math.abs(v))
          }
        }
        const result=events.filter(e=>e.e==='end'),state=G.pack()
        check(S.phase==='over'&&result.length===1&&new Set(result[0].rank).size===n,'missing result')
        check(S.ranking.every(a=>a.alive)&&S.ranking.length===n,'incomplete standings')
        if(result[0].winners){
          const winners=result[0].winners.map(S.byId),team=winners[0].team
          check(S.actors.every(a=>winners.includes(a)===(a.team===team)),'team result split')
        }
        if(id==='zone')check(seen.size===6&&state.score.some(s=>s>0)&&crowded<frames*.55,'zone rotation or crowding')
        else check(furthest>=30&&events.some(e=>e.e==='relay'),'nobody reached a flag')
        const row={id,n,role,seed,score:state.score.map(t=>+t.toFixed(1)).join(' / '),winner:result[0].winners?.[0],
          seconds:Math.round(S.time),hits:events.filter(e=>e.e==='hit').length,passes:events.filter(e=>e.text?.includes('传给')).length}
        document.querySelector('.pt-card button.main').click();document.querySelector('.pt-exit').click();dispose()
        check(actions.again===1&&actions.finish===1&&actions.closed===1&&!document.querySelector('#partyHud,#courtPad')&&!S.group.parent,'rematch or exit leak')
        return row
      }
    })
    return page
  }
  const page=await setup()
  await page.evaluate(()=>{
    const h=round('flag',4,73,'host'),g=round('flag',4,73,'guest')
    const {S,G}=h,[a,b,mate]=S.actors
    h.step();g.step()
    const start=G.pack(),base=start.flags[1],home=start.flags[0]
    a.pos.set(base.x,0,base.z);G.tick();check(G.pack().flags[1].holder===a.id,'pickup')
    mate.pos.copy(a.pos);mate.pos.x+=5;S.time=1
    G.special(a);check(G.pack().flags[1].holder===mate.id,'pass')
    mate.invuln=0;S.hit(mate,b,{quiet:true,down:.5});const drop=G.pack()
    check(drop.flags[1].holder===null&&drop.flags[1].until>1,'drop on hit')
    g.G.unpack(drop);g.G.unpack(start);check(g.G.pack().revision===drop.revision,'old packet restored flag')
    b.pos.set(drop.flags[1].x,0,drop.flags[1].z);S.time=2;G.tick();check(!G.pack().flags[1].until,'own flag recovery')
    S.time=3;G.tick();a.pos.set(home.x,0,home.z);G.tick();check(G.pack().score[0]===1,'capture')
    S.drop(b.id);check(b.local&&b.bot,'no computer takeover')
    h.dispose();g.dispose()
    const z=round('zone',3,88,'host'),guest=round('zone',3,88,'guest')
    z.step();guest.step()
    const [x,y,w]=z.S.actors,at=z.G.bounds
    x.pos.set(at.x,0,at.z);z.S.time=1;z.G.tick();check(z.G.pack().score[0]===1,'exclusive control')
    y.pos.copy(x.pos);y.pos.x+=1;z.S.time=2;z.G.tick();check(z.G.pack().score[1]===.5,'odd-team control')
    w.pos.copy(x.pos);w.pos.z+=2;z.S.time=3;z.G.tick();check(z.G.pack().owner===-2&&z.G.pack().score[0]===1,'equal contest')
    const previous=z.G.pack()
    z.S.receive(y.id,{t:'act',a:'special',x:y.pos.x,y:0,z:y.pos.z,yaw:0})
    z.G.special(y);check(z.events.filter(e=>e.e==='zonePulse').length===1&&x.down>0&&w.down>0,'guest pulse or cooldown')
    z.S.time=17;z.G.tick();guest.G.unpack(z.G.pack());guest.G.unpack(previous)
    check(guest.G.pack().index===1,'zone rollback');z.dispose();guest.dispose()
  })
  const results=[]
  for(const id of ['flag','zone']){
    for(let n=2;n<=8;n++)for(const seed of [17,113])results.push(await page.evaluate(args=>play(...args),[id,n,seed,'bots']))
    for(const n of [2,7])results.push(await page.evaluate(args=>play(...args),[id,n,58,'solo']))
  }
  console.table(results)
  assert(results.some(r=>r.passes>0));assert(results.some(r=>r.id==='flag'&&r.score!=='0 / 0'))
  await page.close()
  if(capture)for(const mobile of [false,true]){
    const p=await setup(mobile)
    await p.evaluate(async()=>{
      const T=await import('/node_modules/three/build/three.module.js')
      const {prepareAvatar}=await import('/src/actors/player/people.js')
      const {kit}=await import('/src/shared/utils/draw.js'),{architecture}=await import('/src/world/buildings/architecture.js'),{garden}=await import('/src/world/vegetation/garden.js')
      const scene=new T.Scene(),k=kit(scene);await Promise.all([prepareAvatar(),architecture(k)]);garden(k);k.finish()
      scene.background=new T.Color(0xa0d5ed);scene.add(new T.HemisphereLight(0xffffff,0xffeed4,1.96))
      const light=new T.DirectionalLight(0xfff6ed,1.85);light.position.set(7,13,6);scene.add(light)
      const renderer=new T.WebGLRenderer({canvas:document.querySelector('#scene'),preserveDrawingBuffer:true,antialias:true})
      renderer.setSize(innerWidth,innerHeight)
      window.paint=id=>{
        const q=round(id,8,18,'draw',scene);q.step();q.S.time=8
        dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}))
        const pos=q.S.self.pos.clone()
        for(let i=0;i<39;i++)q.step()
        dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'}))
        check(pos.distanceTo(q.S.self.pos)>5,'movement');renderer.render(scene,q.camera)
        window.cleanup=()=>{q.S.self.person.root.removeFromParent();q.dispose()}
      }
    })
    for(const id of ['flag','zone']){
      await p.evaluate(id=>paint(id),id)
      const shot=PNG.sync.read(await p.screenshot({path:`${out}/${id}-${mobile?'touch':'desktop'}.png`}))
      const colors=new Set();for(let i=0;i<shot.data.length;i+=228)colors.add(shot.data.readUInt32BE(i))
      assert(colors.size>250);await p.evaluate(()=>cleanup())
    }
    await p.close()
  }
  assert.deepEqual(errors,[])
}finally{await browser?.close();await server.close()}
