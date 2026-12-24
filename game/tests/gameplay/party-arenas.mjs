// Exercise the actual stage, including acceleration, lunges, collisions and hits.
// Run from game/. --capture also checks the rendered desktop and touch views.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {build} from 'vite'
import {chromium} from 'playwright'

const folder='local/test-output/party-b',entry='party-arenas-entry.js'
const capture=process.argv.includes('--capture'),captureNew=process.argv.includes('--capture-new'),seeds=Number(process.env.PARTY_SEEDS)||1
mkdirSync(folder,{recursive:true})
const [{output}]=await build({configFile:false,publicDir:false,logLevel:'error',cacheDir:folder+'/vite',plugins:[{
  name:'arena-probe',enforce:'pre',resolveId:id=>id.endsWith(entry)?id:null,load:id=>id.endsWith(entry)?`
    import * as T from 'three'
    import {student,prepareAvatar} from '/src/actors/player/people.js'
    import {createStage,flat,colors} from '/src/gameplay/party/stage.js'
    import red from '/src/gameplay/party/games/red-light.js'
    import bomb from '/src/gameplay/party/games/bomb-tag.js'
    import prop from '/src/gameplay/party/games/prop-hunt.js'
    import chairs from '/src/gameplay/party/games/chairs.js'
    import spinner from '/src/gameplay/party/games/spinner.js'
    import hex from '/src/gameplay/party/games/hex.js'
    import brawl from '/src/gameplay/party/games/brawl.js'
    import crown from '/src/gameplay/party/games/crown.js'
    import colorRush from '/src/gameplay/party/games/color-rush.js'
    import {waterLevel,walkable,ground,civicObstacle,stadium,canRow} from '/src/world/map/layout.js'
    const partyGames=[red,bomb,prop,chairs,spinner,hex,brawl,crown,colorRush]
    window.arena={T,student,prepareAvatar,createStage,flat,colors,partyGames,waterLevel,walkable,ground,civicObstacle,stadium,canRow}
  `:null
}],build:{write:false,lib:{entry,formats:['es'],fileName:'party-arenas'}}})

const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
const errors=[],results=[]
async function setup(touch=false){
  const page=await browser.newPage({viewport:touch?{width:412,height:870}:{width:1280,height:720},hasTouch:touch,isMobile:touch})
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',r=>{
    const path=new URL(r.request().url()).pathname
    if(path==='/')return r.fulfill({contentType:'text/html',body:`<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><style>*{box-sizing:border-box}body{margin:0;overflow:hidden}</style><body class=playing><canvas id=scene></canvas><script type=module src=/arena.js></script>`})
    if(path==='/arena.js')return r.fulfill({contentType:'text/javascript;charset=utf-8',body:output.find(f=>f.isEntry).code})
    return r.abort()
  })
  await page.goto('https://arena.test/')
  assert.deepEqual(errors,[])
  await page.addStyleTag({content:output.filter(f=>f.fileName.endsWith('.css')).map(f=>f.source).join('\n')})
  await page.evaluate(()=>{
    const {T,student,createStage,partyGames,colors,flat,walkable,ground,civicObstacle}=window.arena
    window.round=(id,n,seed=91,draw=false,guest=false)=>{
      const game=partyGames.find(g=>g.id===id),scene=new T.Scene(),camera=new T.PerspectiveCamera(63,innerWidth/innerHeight,.1,250)
      const options={seats:n,role:'hide'}
      const check=(ok,why)=>{if(!ok)throw Error(`${id} ${n} seed ${seed} ${why}`)}
      const players=Array.from({length:n},(_,i)=>({id:'p'+i,name:'选手'+i,color:colors[i],bot:i>0&&!(guest&&i===1)}))
      const hero=draw?student(scene,0xffffff,0x225566,true):{root:new T.Group()}
      let pitch=0
      const kit={scene,camera,hero,state:{yaw:0},chime(){},notice(){},finish(){},setPitch:v=>pitch=v,pitch:()=>pitch,account:{earn(){}}}
      const config={sid:'room',authority:'p0',selfId:guest?'p1':'p0',players,seed,options}
      const session=createStage(kit,game,config,{send(){},position(){}},{})
      const S=session.stage,G=S.game,events=[],emit=S.emit
      S.emit=e=>{events.push(structuredClone(e));emit(e)}
      const lake=G.killY!=null
      const b=G.bounds,cos=Math.cos(b.yaw??0),sin=Math.sin(b.yaw??0)
      if(id==='red')check(b.x===arena.stadium.x&&b.z===arena.stadium.z&&b.yaw===arena.stadium.yaw&&b.halfX===22&&b.halfZ===50,'stadium bounds')
      else check(b.radius>0||b.yaw===0&&b.halfX>0&&b.halfZ>0,'invalid bounds')
      for(const a of S.actors){
        const p=a.pos,before=p.clone()
        const dx=p.x-b.x,dz=p.z-b.z
        check(b.radius?flat(p,b)<b.radius:Math.abs(dx*cos+dz*sin)<b.halfX&&Math.abs(dz*cos-dx*sin)<b.halfZ,'spawn outside bounds')
        check(G.floor(p.x,p.z,p.y,a)===p.y,'missing floor '+a.id)
        if(!lake)check(walkable(p.x,p.z)&&!civicObstacle(p.x,p.z,.35)&&Math.abs(ground(p.x,p.z))<.06,'spawn outside plaza or stadium')
        G.collide?.(a,p.x,p.z,.05)
        check(flat(p,before)<1e-5,'spawn inside cover '+a.id)
        check(!S.actors.some(b=>a!==b&&flat(p,b.pos)<1.5),'overlapping spawns')
        if(!draw){
          // Keep the real movement controller, skipping only expensive rig poses.
          a.isSelf=false;a.bot=true;a.person={root:new T.Group(),animate(){},fall(){}}
        }
      }
      if(!draw){S.now=3.5;S.spark=()=>{};S.feed=()=>{};S.shout=()=>{}}
      const step=(dt=.05)=>session.update(S.now+dt,dt)
      return {S,G,scene,camera,check,events,step,dispose:session.dispose}
    }
    window.simulate=({id,n,seed})=>{
      const {S,G,check,events,step,dispose}=round(id,n,seed)
      let hidden=0,outs=0,active=0,held=0
      while(S.phase!=='over'&&S.time<200){
        step()
        for(const a of S.actors){
          check(Number.isFinite(a.pos.x+a.pos.y+a.pos.z+a.yaw+a.speed),'invalid position')
          if(id==='chairs'&&a.data.chair!=null)check(a.fixed&&G.protected(a)&&a.alive&&!a.down&&!a.stun&&!a.speed,'sitter moved or lost')
        }
        if(id==='bomb'){
          const [holder,fuse,r]=G.pack(),tag=G.hud().tag
          check(S.actors.filter(a=>tag(a)&&a.alive).length===(holder==null?0:1),'wrong number of bombs')
          check(holder==null||S.byId(holder)?.alive&&fuse>=0,'dead holder')
          check(S.outs.length-outs<=1&&S.outs.length===r-(holder==null?0:1),'elimination count')
          outs=S.outs.length
        }
        if(id==='prop'&&!active&&G.pack()[0]==='seek'){
          active=S.actors.filter(a=>a.data.role==='hider').length
          hidden=S.actors.filter(a=>a.data.prop!=null).length
          check(hidden>0,'no bot disguised before hunt')
        }
        if(id==='crown'){
          const time=S.actors.reduce((t,a)=>t+a.score,0)
          check(time>=held&&time-held<=.050001&&time<=S.time+.001,'duplicate crown time')
          held=time
        }
      }
      check(S.phase==='over'&&new Set(S.ranking).size===n&&S.ranking.length===n,'round did not rank everyone')
      const count=e=>events.filter(v=>v.e===e).length
      if(id==='bomb')check(count('boom')===n-1&&S.alive().length===1,'single winner')
      if(id==='chairs')check(count('stop')===n-1&&count('sit')>=n-1&&!count('stand')&&S.alive().length===1,'seat ownership')
      if(id==='hex')check(count('tiles')>0&&S.alive().length===1,'missing tile events or winner')
      if(id==='crown'||id==='colors'){
        check(S.ranking.every((a,i)=>!i||a.score<=S.ranking[i-1].score),'score order')
        check(S.alive().length===n&&S.ranking[0].score>0,'no score or missing players')
      }
      if(id==='crown')check(count('crown')>2&&S.time>=75&&held<=75.001,'crown did not change hands')
      if(id==='colors')check(count('colorRound')===19&&G.pack()[0]===10,'incomplete sequence')
      const result={id,n,seed,seconds:Math.round(S.time),outs:S.outs.length,finished:count('done'),
        passes:events.filter(e=>e.e==='got'&&e.by!=null).length,hidden,active,found:count('found'),seated:count('sit')}
      if(id==='crown'||id==='colors')result.scores=S.ranking.map(a=>+a.score.toFixed(2))
      if(id==='crown')result.drops=events.filter(e=>e.e==='crown'&&e.state[2]<0).length
      dispose()
      return result
    }
  })
  return page
}

// Flood-fill a map in the same local axes used by the overview. Sample actual
// floor and collision callbacks so missing lanes and isolated spawns are visible.
async function checkRoutes(page,ids){
  const routes=await page.evaluate(ids=>ids.map(id=>{
    const {S,G,check,dispose}=round(id,8)
    const b=G.bounds,hx=Math.ceil(b.radius??b.halfX),hz=Math.ceil(b.radius??b.halfZ)
    const cos=Math.cos(b.yaw??0),sin=Math.sin(b.yaw??0),top=S.self.pos.y
    const cells=new Map(),stride=2*hz+3
    for(let u=-hx;u<=hx;u++)for(let v=-hz;v<=hz;v++){
      const x=b.x+u*cos-v*sin,z=b.z+u*sin+v*cos
      if(G.floor(x,z,top,S.self)!==top)continue
      const pos=new arena.T.Vector3(x,top,z)
      G.collide?.({pos,data:{}},x,z,.05)
      if(Math.hypot(x-pos.x,z-pos.z)>.001)continue
      if(G.killY!=null)check(arena.canRow(x,z),'off lake')
      cells.set(u*stride+v,pos)
    }
    const queue=[cells.keys().next().value],reached=new Set(queue)
    for(const k of queue)for(const j of [k-1,k+1,k-stride,k+stride]){
      if(cells.has(j)&&!reached.has(j)){reached.add(j);queue.push(j)}
    }
    const near=p=>queue.some(k=>arena.flat(cells.get(k),p)<1.5)
    const isolated=[...cells].filter(([key])=>!reached.has(key)).map(([,p])=>[p.x,p.z])
    check(cells.size>100&&!isolated.length,`disconnected ${reached.size}/${cells.size} ${JSON.stringify(isolated.slice(0,25))}`)
    check(S.actors.every(a=>near(a.pos)),'unreachable spawn')
    const boxes=h=>S.group.children.filter(o=>o.geometry?.type==='BoxGeometry'&&o.geometry.parameters.height===h).length
    if(id==='red'){
      check(boxes(1.16)<=4,'too many hurdles')
      for(let v=-42;v<=46;v++)for(let u=-5;u<=5;u++)check(cells.has(u*stride+v),'middle lane obstructed')
    }
    if(id==='bomb')check(boxes(1.15)<=5,'too many crates')
    if(id==='prop'){
      check(boxes(2.05)<=16,'too many screens')
      const props=S.group.children.filter(o=>o.isGroup&&o.position.z<-320)
      check(props.length>=60&&props.every(o=>near(o.position)),'not enough reachable disguises')
      for(const x of [-34,0,34])for(const z of [-365,-345,-325])check(near({x,z}),'missing cross street')
    }
    dispose()
    return {id,...b,walkable:cells.size,connected:reached.size}
  }),ids)
  console.table(routes)
  writeFileSync(folder+'/routes.json',JSON.stringify(routes,null,2))
}

async function checkRules(page){
  await page.evaluate(()=>{
    const host=round('bomb',8),remote=round('bomb',8,91,false,true)
    const {S,G,check,step,events}=host
    for(let i=0;i<12;i++)step()
    const before=G.pack(),by=S.byId(before[0]),to=S.actors.find(a=>a!==by)
    remote.G.unpack(before)
    by.pos.set(1.3,0,-345);to.pos.set(4.7,0,-345)
    G.punch(by,to);check(G.pack()[0]===by.id,'transferred through cover')
    by.pos.set(2,0,-341);to.pos.set(3,0,-341)
    G.punch(by,to)
    const got=events.at(-2),after=G.pack()
    check(got.e==='got'&&after[0]===to.id&&before[1]===after[1],'failed to transfer with same fuse')
    G.punch(to,by);check(G.pack()[0]===to.id,'immediate pass back')
    remote.S.receive('p0',{t:'ev',ev:got});remote.G.unpack(before)
    check(remote.G.pack()[0]===to.id,'stale packet undid transfer')
    G.tick(20)
    const boom=events.find(e=>e.e==='boom')
    remote.S.receive('p0',{t:'ev',ev:boom});remote.G.unpack(after);remote.S.receive('p0',{t:'ev',ev:got})
    check(remote.G.pack()[0]===null&&S.outs.length===1&&S.outs[0]===to,'stale packet revived bomb')
    host.dispose();remote.dispose()

    const game=round('prop',2),[hide,seek]=game.S.actors
    game.step();game.G.tick(17)
    hide.pos.set(0,0,-335);seek.pos.set(0,0,-333);seek.yaw=0
    game.G.punch(seek,hide);game.check(hide.data.hp===2,'hit through stall')
    hide.pos.set(0,0,-345);game.G.special(hide,{prop:0})
    game.check(hide.data.prop==null,'copied distant prop')
    game.dispose()
  })
}

async function checkChairs(page){
  await page.evaluate(()=>{
    const host=round('chairs',4),guest=round('chairs',4,91,false,true)
    const {S,G,check,step,events}=host
    const [human,bot,attacker]=S.actors
    human.isSelf=true;human.bot=false
    step();G.tick(10)
    const vacant=G.pack()
    const seats=S.group.children.filter(o=>o.isGroup&&o.visible&&arena.flat(G.bounds,o.position)>1&&arena.flat(G.bounds,o.position)<6)
    check(seats.length===3,'missing chairs')
    for(const [i,a] of [human,bot].entries()){
      a.pos.copy(seats[i].position);a.move.x=4;a.push.z=5;a.striking=true;a.dash={};a.tackle={}
    }
    G.tick(.01)
    const claimed=G.pack(),claims=events.filter(e=>e.e==='sit')
    check(claims.length===2&&claimed[4][0]===0&&claimed[4][1]===1,'simultaneous seat assignment')
    for(const a of [human,bot]){
      check(G.protected(a)&&a.fixed&&!a.striking&&!a.dash&&!a.tackle&&!a.move.length()&&!a.push.length(),'lock must be immediate')
      check(!S.canAct(a)&&!S.punchStart(a)&&!S.dashStart(a,0),'seated attack')
      check(!S.hit(a,attacker,{down:1})&&G.punch(attacker,a)&&G.punch(a,attacker),'seat vulnerable to hit')
    }
    const send=ev=>guest.S.receive('p0',{t:'ev',ev})
    send(claims[0]);guest.G.unpack(vacant);guest.G.unpack(claimed);guest.G.unpack(vacant)
    send({e:'hit',id:bot.id,down:2,stun:1,px:9,pz:7,vy:5})
    guest.step()
    for(const a of guest.S.actors.slice(0,2))check(guest.G.protected(a)&&!a.down&&a.pos.distanceTo(seats[a.index].position)<1e-6,'late hit or stale snapshot displaced guest')
    bot.bot=false;bot.local=false
    S.receive(bot.id,{t:'act',a:'dash',x:45,y:2,z:-400,yaw:1})
    attacker.pos.copy(human.pos);attacker.pos.z+=.18;attacker.yaw=0
    S.punchStart(attacker);S.dashStart(attacker,0)
    for(let i=0;i<9;i++)step()
    for(const a of [human,bot])check(a.pos.distanceTo(seats[a.index].position)<1e-6&&!a.down&&a.alive,'sitter displaced by collision or remote action')
    G.tick(8);G.tick(2)
    check(!G.protected(human)&&!G.protected(bot)&&G.pack()[5]===2,'new round did not unlock')
    guest.G.unpack(G.pack());send(claims[0]);guest.G.unpack(claimed)
    check(guest.S.actors.every(a=>!guest.G.protected(a)),'old seat reappeared next round')
    host.dispose();guest.dispose()
  })
}

async function checkHex(page){
  await page.evaluate(()=>{
    const host=round('hex',4),guest=round('hex',4,91,false,true)
    const {S,G,step,check,events}=host
    const decks=S.group.children.filter(o=>o.isInstancedMesh)
    check(decks.length===1&&decks[0].count===1027,'expected one 1027-cell deck')
    const matrix=new arena.T.Matrix4(),top=S.self.pos.y,centers=[]
    for(let i=0;i<decks[0].count;i++){
      decks[0].getMatrixAt(i,matrix)
      const p=new arena.T.Vector3().setFromMatrixPosition(matrix)
      check(Math.abs(p.y+.16-top)<1e-5&&arena.flat(p,G.bounds)<G.bounds.radius,'cell outside deck')
      check(G.floor(p.x,p.z,top)===top&&G.floor(p.x,p.z,top-.2)===null,'extra floor or collision hole')
      centers.push(p)
    }
    check(G.floor(G.bounds.x+G.bounds.radius+1,G.bounds.z,top)===null,'invisible border floor')
    check(G.hud().info.includes('1027')&&!G.hud().info.includes('第'),'wrong initial HUD')
    const a=S.self;a.isSelf=true;a.bot=false
    // Keep all four on their start tiles for the warning, then move three to safety.
    S.phase='play';G.tick();check(!events.some(e=>e.e==='tiles'),'spawn tile dropped during grace')
    S.time=1.3;G.tick();G.render()
    const ev=events.find(e=>e.e==='tiles'),p=a.pos.clone()
    check(ev?.k.length===4&&G.floor(p.x,p.z,top)===top,'warning interval missing')
    const ids=[0,31,32,1001,1026]
    S.emit({e:'tiles',k:ids,t:S.time})
    S.time+=.7;G.render();guest.S.time=S.time
    guest.G.unpack(G.pack());guest.G.render()
    for(const game of [G,guest.G]){
      check(game.floor(p.x,p.z,top)===null&&game.floor(p.x,p.z,top-2)===null,'stepped tile still holds')
      check(ids.every(i=>game.floor(centers[i].x,centers[i].z,top)===null),'lost tile across word boundary')
      check(game.hud().info.includes('1018'),'tile count after sync')
    }
    for(const b of S.actors.slice(1))b.pos.copy(centers[b.index*100]).setY(top)
    step();check(!a.alive&&S.outs.length===1,'walking into a gap must eliminate immediately')
    const b=S.actors[1];b.isSelf=true;b.bot=false;b.move.setScalar(0)
    b.pos.set(p.x,top+.8,p.z);b.ground=false;b.vy=0
    step();check(b.alive,'jumping over a gap must be allowed')
    b.pos.set(G.bounds.x+G.bounds.radius+2,top,G.bounds.z);b.ground=true;b.vy=0
    step();check(!b.alive,'leaving deck must eliminate')
    host.dispose();guest.dispose()
  })
}

async function checkCrown(page){
  await page.evaluate(()=>{
    const host=round('crown',3),guest=round('crown',3,91,false,true)
    const {S,G,check,events}=host,[a,b]=S.actors,{x,z}=G.bounds
    const receive=ev=>guest.S.receive('p0',{t:'ev',ev})
    S.phase='play';a.bot=false;a.isSelf=true;a.pos.set(x,0,z)
    G.tick(.05)
    const pickup=events.at(-1)
    check(pickup.e==='crown'&&pickup.state[2]===a.index,'missing pickup')
    S.time=3;G.tick(3)
    check(a.score===3&&b.score===0,'held time')
    const held=G.pack()
    b.pos.set(x-1,0,z);a.invuln=0
    check(S.hit(a,b,{force:7,up:3,quiet:true}),'hit rejected')
    const dropped=events.find(e=>e.e==='crown'&&e.state[2]===-1)
    check(dropped&&G.pack()[2]===-1,'hit did not dislodge crown')
    receive(dropped);guest.G.unpack(held);receive(pickup)
    check(guest.G.pack()[2]===-1&&guest.S.actors[0].score===3,'stale crown reclaimed')
    const [, , , ,land,px,pz]=G.pack()
    a.pos.set(px,0,pz);a.stun=0;S.time=land+.1;G.tick(.1)
    check(G.pack()[2]===-1&&a.score===3,'previous holder reclaimed too soon')
    b.pos.set(px,0,pz);G.tick(.01)
    check(G.pack()[2]===b.index,'other player cannot collect')
    S.time+=2;G.tick(2);guest.G.unpack(G.pack())
    check(guest.G.pack()[2]===b.index&&guest.S.actors[1].score===2,'ownership or seconds not synced')
    S.time=75;G.tick(.05)
    check(S.phase==='over'&&S.ranking[0]===a,'last owner beat longer holder')
    host.dispose();guest.dispose()
    const rematch=round('crown',3)
    check(rematch.G.pack()[2]===-1&&rematch.S.actors.every(p=>p.score===0),'dirty rematch')
    rematch.dispose()
  })
}

async function checkColors(page){
  await page.evaluate(()=>{
    const host=round('colors',3),guest=round('colors',3,91,false,true)
    const {S,G,events,check}=host,[early,late,miss]=S.actors
    const names=['红色三角','蓝色圆环','黄色星形','绿色方框']
    const target=game=>names.findIndex(name=>game.G.hud().info.includes(name))
    const positions=game=>game.S.group.children.filter(o=>o.isInstancedMesh).map(mesh=>{
      const m=new arena.T.Matrix4()
      return Array.from({length:mesh.count},(_,i)=>{mesh.getMatrixAt(i,m);return new arena.T.Vector3().setFromMatrixPosition(m)})
    })
    S.phase='play'
    let previous=-1,window=Infinity
    for(let i=1;i<=10;i++){
      const before=G.pack(),id=target(host),tiles=positions(host),span=before[2]-S.time
      check(id>=0&&id!==previous&&span>1.5&&span<window,'missing cue, repeat or no acceleration')
      check(tiles.length===4&&tiles.every(t=>t.length===16),'pattern balance')
      check(target(guest)===id&&JSON.stringify(positions(guest))===JSON.stringify(tiles),'different layouts')
      window=span;previous=id
      const off=tiles[(id+1)%4]
      early.pos.copy(tiles[id][0]);late.pos.copy(off[0]);miss.pos.copy(off[1]);G.tick()
      S.time+=.5;late.pos.copy(tiles[id][1]);G.tick()
      // The third player reaches the right pattern in the final quarter only.
      if(i===2){S.time=before[2]-span*.25;miss.pos.copy(tiles[id][2]);G.tick()}
      S.time=before[2];G.tick()
      const result=G.pack(),ev=events.at(-1),score=2*i+Math.max(0,i-2)
      check(result[1]==='result'&&early.score===score&&late.score===score&&miss.score===(i<2?0:1),'bad early, safe or streak score')
      check(miss.data.streak===(i===2?1:0),'miss did not break streak')
      check(G.protected(early)&&!S.hit(early,late,{}),'result position not frozen')
      guest.S.receive('p0',{t:'ev',ev});guest.G.unpack(before)
      check(guest.G.pack()[1]==='result'&&guest.S.actors[0].score===score,'stale phase restored')
      S.time=result[2];G.tick();guest.G.unpack(G.pack())
    }
    check(S.phase==='over'&&S.ranking[0]===early&&S.ranking[1]===late,'stable-time tiebreak')
    host.dispose();guest.dispose()
    const rematch=round('colors',3)
    check(rematch.G.pack()[0]===1&&rematch.S.actors.every(p=>p.score===0&&!p.data.streak&&!p.data.stable),'dirty rematch')
    rematch.dispose()
  })
}

async function pictures(page,touch,ids){
  await page.evaluate(async()=>{
    await arena.prepareAvatar()
    const canvas=document.querySelector('#scene')
    window.renderer=new arena.T.WebGLRenderer({canvas,preserveDrawingBuffer:true,antialias:true})
    renderer.setSize(innerWidth,innerHeight)
  })
  for(const id of ids){
    const pixels=await page.evaluate(({id,touch})=>{
      const {T,waterLevel}=arena
      const {S,G,scene,camera,step,check,dispose}=round(id,8,91,true)
      scene.background=new T.Color(0xb6dded)
      scene.add(new T.HemisphereLight(0xfffdf3,0xabc9dc,2.1))
      const sun=new T.DirectionalLight(0xfff5ef,1.4);sun.position.set(4,10,3);scene.add(sun)
      const lake=G.killY!=null
      const ground=new T.Mesh(new T.PlaneGeometry(220,220).rotateX(-Math.PI/2),new T.MeshLambertMaterial({color:lake?0x238ca2:id==='red'?0x459962:0xadb8b8}))
      ground.position.set(S.self.pos.x,lake?waterLevel:-.01,S.self.pos.z);scene.add(ground)
      const sample=()=>{
        renderer.render(scene,camera)
        const gl=renderer.getContext(),data=new Uint8Array(innerWidth*innerHeight*4)
        gl.readPixels(0,0,innerWidth,innerHeight,gl.RGBA,gl.UNSIGNED_BYTE,data)
        return data
      }
      S.now=3.5;step()
      const first=sample(),p=S.self.pos.clone()
      const stick=document.querySelector('.cp-stick'),box=stick.getBoundingClientRect()
      if(touch)stick.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',pointerId:1,clientX:box.x+box.width/2,clientY:box.y+box.height*.08}))
      else window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}))
      for(let i=0;i<15;i++)step()
      const last=sample(),colors=new Set()
      let changed=0
      for(let i=0;i<last.length;i+=64){
        colors.add(last[i]*65536+last[i+1]*256+last[i+2])
        if(Math.abs(last[i]-first[i])+Math.abs(last[i+1]-first[i+1])>12)changed++
      }
      const screen=S.self.pos.clone().project(camera)
      check(Math.abs(screen.x)<.9&&Math.abs(screen.y)<.9&&screen.z<1,'player off camera')
      check(arena.flat(p,S.self.pos)>.7&&colors.size>30&&changed>60,'static or empty canvas')
      window.closeRound=()=>{dispose();ground.geometry.dispose();ground.material.dispose()}
      return {id,colors:colors.size,changed}
    },{id,touch})
    console.log(touch?'touch':'desktop',pixels)
    await page.screenshot({path:`${folder}/${id}-${touch?'touch':'desktop'}.png`})
    await page.evaluate(()=>closeRound())
  }
  await page.evaluate(()=>renderer.dispose())
}

try{
  const page=await setup()
  const ids=['red','bomb','prop','chairs','spinner','hex','brawl','crown','colors']
  await page.setViewportSize({width:412,height:870})
  await checkRoutes(page,ids)
  await page.setViewportSize({width:1280,height:720})
  await checkRules(page)
  await checkChairs(page)
  await checkHex(page)
  await checkCrown(page)
  await checkColors(page)
  for(const id of ids){
    const rows=[]
    for(let n=2;n<=8;n++)for(let i=0;i<seeds;i++){
      rows.push(await page.evaluate(args=>simulate(args),{id,n,seed:91+n+343*i}))
    }
    console.log(id,rows.length,'rounds, longest',Math.max(...rows.map(r=>r.seconds)),'seconds')
    if(id==='red')assert(rows.some(r=>r.finished>0),'bots did not reach finish')
    if(id==='bomb')assert(rows.every(r=>r.passes>0),'no transfer')
    if(id==='prop')assert(rows.some(r=>r.found>0),'hunters never found anyone')
    results.push(...rows)
  }
  writeFileSync(folder+'/rounds.json',JSON.stringify(results,null,2))
  if(capture||captureNew){
    const selected=capture?ids:['crown','colors']
    await pictures(page,false,selected)
    await pictures(await setup(true),true,selected)
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
