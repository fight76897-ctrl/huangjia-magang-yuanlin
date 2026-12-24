// Two isolated browser pages, real stage inputs and JSON messages on a fixed clock.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {build} from 'vite'
import {chromium} from 'playwright'

const dir='local/test-output/party-c/sync',entry='party-sync-probe.js',ids=['host','guest']
mkdirSync(dir,{recursive:true})
const save=(name,data)=>writeFileSync(`${dir}/${name}.json`,JSON.stringify(data,null,2)+'\n')
const [{output}]=await build({configFile:false,publicDir:false,cacheDir:dir+'/vite',logLevel:'error',plugins:[{
  name:'party-sync-probe',enforce:'pre',resolveId:id=>id.endsWith(entry)?id:null,load:id=>id.endsWith(entry)?`
    import * as T from 'three'
    import {createStage} from '/src/gameplay/party/stage.js'
    import {student,prepareAvatar} from '/src/actors/player/people.js'
    import shootout from '/src/gameplay/party/games/shootout.js'
    import {weapons,spawnPool,respawnTime,protection} from '/src/gameplay/party/games/rifle-rules.js'
    import bomb from '/src/gameplay/party/games/bomb-tag.js'
    import chairs from '/src/gameplay/party/games/chairs.js'
    window.syncProbe={T,createStage,student,prepareAvatar,weapons,spawnPool,respawnTime,protection,games:{shootout,bomb,chairs}}
  `:null
}],build:{write:false,emptyOutDir:false,outDir:dir,lib:{entry,formats:['es'],fileName:'party-sync'}}})
const script=output.find(f=>f.isEntry).code,style=output.filter(f=>f.fileName.endsWith('.css')).map(f=>f.source).join('\n')
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
const errors=[],reports=[],failures=[]

async function setup(id){
  const page=await browser.newPage({viewport:{width:1120,height:700}})
  page.on('pageerror',e=>errors.push({id,message:e.message,stack:e.stack}))
  await page.route('**/*',route=>{
    const path=new URL(route.request().url()).pathname
    if(path==='/')return route.fulfill({contentType:'text/html',body:`<!doctype html><meta charset=utf-8><title>${id}</title><body class=playing><main id=game><canvas id=scene width=1120 height=700></canvas></main><script type=module src=/probe.js></script>`})
    if(path==='/probe.js')return route.fulfill({contentType:'text/javascript;charset=utf-8',body:script})
    return route.abort()
  })
  await page.goto(`https://${id}.test/`)
  await page.addStyleTag({content:style})
  await page.evaluate(async selfId=>{
    const {T,createStage,student,prepareAvatar,games}=syncProbe
    await prepareAvatar()
    const canvas=document.querySelector('#scene')
    const key=(code,type)=>window.dispatchEvent(new KeyboardEvent(type,{code,bubbles:true,cancelable:true}))
    const mouse=type=>canvas.dispatchEvent(new PointerEvent(type,{pointerType:'mouse',pointerId:1,button:0,bubbles:true,cancelable:true}))
    window.startRound=({game,seed,sid,slow})=>{
      window.closeRound?.()
      const scene=new T.Scene(),camera=new T.PerspectiveCamera(63,1.6,.075,330)
      const state={yaw:0,memory:new Map()},hero=student(scene,0xfffbef,0x22475b,true)
      const players=['host','guest'].map((id,team)=>({id,name:id,team,bot:false,look:{female:team===1}}))
      hero.root.getObjectByName('Portrait').userData.setGender(selfId==='guest')
      const config={authority:'host',selfId,sid,game,seed,players,options:{seats:2,mode:'1v1'}}
      const out=[],results=[],awards=[],positions=new Map()
      let pitch=0,tick=0
      const kit={scene,camera,state,hero,pitch:()=>pitch,setPitch:v=>pitch=v,chime(){},notice(){},finish(){},account:{earn:(_,n)=>awards.push(n)}}
      const net={slow:()=>slow,position:id=>positions.get(id),send:(data,to)=>out.push({tick,from:selfId,to,data:JSON.parse(JSON.stringify(data))})}
      const session=createStage(kit,games[game],config,net,{result:v=>{results.push(v)}}),S=session.stage,G=S.game
      const other=selfId==='host'?'guest':'host'
      const bombs=game==='bomb'?S.group.children.filter(o=>o.isGroup&&o.children.some(m=>m.geometry?.parameters?.radius===.3)):[]
      function read(){
        const hud=G.hud(),actors=S.actors.map(a=>{
          const d=a.data
          return {id:a.id,x:a.pos.x,y:a.pos.y,z:a.pos.z,yaw:a.yaw,v:a.speed,alive:a.alive,local:a.local,score:a.score,
            down:a.down,protected:!!G.protected?.(a),fixed:!!a.fixed,tag:hud.tag?.(a),striking:a.striking,dashing:!!a.dash,
            hp:d.hp,ammo:d.ammo,weapon:d.weapon,out:d.out,safe:d.safe,reload:d.reload,chair:d.chair}
        })
        const props=game==='chairs'?S.group.children.filter(o=>o.isGroup&&o.visible)
          .map(o=>({x:o.position.x,z:o.position.z,d:Math.hypot(o.position.x-G.bounds.x,o.position.z-G.bounds.z)})):[]
        return {phase:S.phase,time:S.time,actors,results,awards,ranking:S.ranking?.map(a=>a.id),
          speaker:props.find(p=>p.d<.001),chairs:props.filter(p=>p.d>1&&p.d<5),
          bombs:bombs.filter(o=>o.visible).map(o=>({x:o.position.x,z:o.position.z})),
          game:game==='shootout'?undefined:G.pack(),info:hud.info,roster:[...document.querySelectorAll('.pt-roster li em')].map(e=>e.textContent),
          ammo:document.querySelector('.rf-bar em')?.textContent,summary:[...document.querySelectorAll('.pt-card ol em')].map(e=>e.textContent)}
      }
      window.exchange=({messages,commands,frames})=>{
        for(const {from,to,data,position} of messages){
          if(from!==other||to!==selfId)throw Error('bad envelope')
          if(position)positions.set(from,position)
          else if(data.sid===sid)S.receive(from,data)
          else throw Error('wrong round')
        }
        for(const c of commands){
          if(c.aim){
            const q=c.aim==='enemy'?S.byId(other).pos:c.aim,p=S.self.pos
            const dx=q.x-p.x,dz=q.z-p.z
            state.yaw=Math.atan2(dx,-dz)
            if(game==='shootout')kit.setPitch(Math.atan2(p.y+.55-q.y,Math.hypot(dx,dz)))
          }else if(c==='fire'){mouse('pointerdown');mouse('pointerup')}
          else if(c.down)key(c.down,'keydown')
          else if(c.up)key(c.up,'keyup')
          else{key(c,'keydown');key(c,'keyup')}
        }
        for(let n=0;n<frames;n++){
          session.update(++tick/30,1/30)
          // Position updates are separate from stage events. Relay skips alternate updates.
          if(tick%(slow?4:2)===0){
            const {position:p,rotation}=hero.root
            out.push({tick,from:selfId,to:other,position:{x:+p.x.toFixed(3),y:+p.y.toFixed(3),z:+p.z.toFixed(3),
              yaw:+rotation.y.toFixed(3),v:+state.speed.toFixed(2)}})
          }
        }
        return {state:read(),sent:out.splice(0)}
      }
      window.closeRound=()=>{window.dispatchEvent(new Event('blur'));session.dispose()}
    }
  },id)
  return page
}

const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const aim={aim:'enemy'},down={down:'KeyW'},up={up:'KeyW'}
let pages
async function round(game,seed,slow=false){
  const sid=`${game}-${seed}`,log={sid,slow,checks:[],messages:[],inputs:[],faults:[]}
  reports.push(log)
  await Promise.all(pages.map(p=>p.evaluate(c=>startRound(c),{game,seed,sid,slow})))
  let inbox=[[],[]],tick=0,states
  const live={log,get states(){return states},get tick(){return tick},
    actor:(page,actor)=>states[page].actors[actor],
    events:name=>log.messages.filter(m=>m.data?.ev?.e===name),
    snapshot:()=>log.messages.findLast(m=>m.data?.t==='s'),
    mark(name){log.checks.push({name,tick,states})},
    async step(commands=[[],[]],frames=1){
      if(commands.some(c=>c.length))log.inputs.push({tick,commands})
      const frame=await Promise.all(pages.map((p,i)=>p.evaluate(args=>exchange(args),{messages:inbox[i],commands:commands[i],frames})))
      tick+=frames;inbox=[[],[]];states=frame.map(x=>x.state)
      for(const {sent} of frame)for(const m of sent){
        const receiver=ids.indexOf(m.to)
        assert(receiver>=0&&ids[1-receiver]===m.from)
        if(m.data)assert.equal(m.data.sid,sid)
        log.messages.push(m);inbox[receiver].push(m)
      }
      if(game==='bomb')for(const s of states){
        const tags=s.actors.filter(a=>a.tag==='\u{1f4a3}')
        assert.deepEqual(tags.map(a=>a.id),s.game[0]?[s.game[0]]:[],'bomb ownership')
        assert.equal(s.roster.filter(t=>t==='\u{1f4a3}').length,tags.length,'bomb HUD count')
        assert.equal(s.bombs.length,tags.length,'visible bomb count')
        if(tags.length)assert(flat(s.bombs[0],tags[0])<.001,'bomb not over current holder')
      }
    },
    async run(n){for(let i=0;i<n;i++)await this.step()},
    async until(predicate,n,why){for(let i=0;i<n&&!predicate();i++)await this.step();assert(predicate(),why)},
    async input(i,...commands){await this.step(i?[[],commands]:[commands,[]])},
    async walk(i,point,stop){
      await this.input(i,{aim:point},down)
      await this.until(()=>flat(this.actor(i,i),point)<stop,150,`${ids[i]} missed waypoint`)
      await this.input(i,up);await this.run(12)
    },
    async replay(...messages){
      assert(messages.every(m=>m?.to==='guest'))
      const {state}=await pages[1].evaluate(messages=>exchange({messages,commands:[],frames:0}),messages)
      log.faults.push({tick,replayed:messages.map(m=>m.tick),before:states[1],after:state})
      return state
    }
  }
  await live.step([[],[]],90)
  await live.until(()=>states.every(s=>s.phase==='play'),24,'both clients must start')
  await live.run(5)
  for(const [i,s] of states.entries())assert.deepEqual(s.actors.map(a=>a.local),[i===0,i===1])
  live.mark('start')
  return live
}

function verifyFault(r,why,check){
  try{check()}catch(error){
    r.log.faults.at(-1).failure=why+' '+error.message
    failures.push(`${r.log.sid} ${why} ${error.message}`)
  }
}

async function shooting(){
  const r=await round('shootout',42),{weapons,respawnTime,protection,pool}=await pages[0].evaluate(()=>{
    const {weapons,respawnTime,protection,spawnPool}=syncProbe
    return {weapons,respawnTime,protection,pool:spawnPool(null)}
  })
  const both=(i,check)=>{for(const s of r.states)check(s.actors[i])}
  const score=values=>{for(const s of r.states)assert.deepEqual(s.actors.map(a=>a.score),values)}
  async function fire(i){
    const before=r.events('shot').length
    await r.input(i,aim,'fire');await r.run(5)
    assert.equal(r.events('shot').length,before+1,`${ids[i]} fire count`)
    const ev=r.events('shot').at(-1).data.ev
    assert.equal(ev.by,ids[i]);return ev
  }
  async function weapon(i,index){
    await r.input(i,'Digit'+(index+1));await r.run(5)
    both(i,a=>assert.equal(a.weapon,index,'weapon switch'))
    assert(r.states[i].ammo.includes(weapons[index].name))
  }
  async function respawn(i){
    const prior=r.actor(i,i),n=r.events('shot').length
    both(i,a=>assert(a.hp===0&&a.out>0&&a.protected&&a.fixed&&a.down>0,'death lock'))
    const deadAt=r.events('shot').at(-1).tick
    await r.input(i,down,'fire',prior.weapon?'Digit1':'Digit2','KeyR','Space')
    await r.run(45);await r.input(i,up)
    assert.equal(r.events('shot').length,n,'dead player fired')
    both(i,a=>assert(a.fixed&&a.protected&&!a.down&&a.weapon===prior.weapon&&flat(a,prior)<.01,'early recovery'))
    r.mark(ids[i]+' awaiting respawn')
    await r.until(()=>r.states.every(s=>s.actors[i].out<=0),Math.ceil(respawnTime*30),'respawn event missing')
    const msg=r.events('spawn').at(-1),p=r.actor(i,i)
    assert.equal(msg.data.ev.id,ids[i])
    assert(Math.abs((msg.tick-deadAt)/30-respawnTime)<.07,'respawn time')
    assert(flat(prior,p)>12&&flat(p,r.actor(i,1-i))>12&&pool.some(q=>flat(p,q)<.011),'spawn point invalid')
    both(i,a=>assert(!a.fixed&&!a.protected&&a.hp===100&&a.safe>protection-.2&&flat(a,p)<.02,'spawn state'))
    both(i,a=>assert.deepEqual(a.ammo,weapons.map(w=>w.capacity),'spawn magazines'))
    r.mark(ids[i]+' respawned')
    const ev=await fire(1-i)
    assert.equal(ev.id,undefined,'protected target was hit')
    both(i,a=>assert.equal(a.hp,100))
    const returned=await fire(i)
    assert.equal(returned.id,ids[1-i],'respawn protection blocked firing')
    both(i,a=>assert.equal(a.safe,0,'first shot should cancel protection'))
    r.mark(ids[i]+' protected then returned fire')
  }

  both(0,a=>assert(a.safe>0));both(1,a=>assert(a.safe>0))
  assert.equal((await fire(1)).id,undefined,'initial protection')
  const start=r.actor(1,1)
  await r.input(1,aim,down);await r.run(21)
  const distance=flat(start,r.actor(1,1)),lag=flat(r.actor(0,1),r.actor(1,1))
  assert(distance>2.6&&lag<1.05&&r.actor(0,1).v>1,'guest movement never reached authority')
  await r.input(1,up);await r.run(19)
  assert(flat(r.actor(0,1),r.actor(1,1))<.015,'guest position diverged after stopping')
  r.log.movement={distance,lag,settled:flat(r.actor(0,1),r.actor(1,1))}
  await r.until(()=>r.states.every(s=>s.actors[0].safe===0),60,'protection never expired')
  assert.equal((await fire(1)).id,'host')
  both(0,a=>assert.equal(a.hp,100-weapons[0].damage))
  both(1,a=>assert.equal(a.ammo[0],weapons[0].capacity-2))
  r.mark('guest rifle hit')
  await r.input(1,'KeyR');await r.run(6)
  both(1,a=>assert(a.reload>1,'reload missing'))
  const shots=r.events('shot').length
  await r.input(1,aim,'fire');await r.run(5)
  assert.equal(r.events('shot').length,shots,'fired while reloading')
  r.mark('reload blocked fire')
  await r.run(Math.ceil(weapons[0].reload*30))
  both(1,a=>assert(!a.reload&&a.ammo[0]===weapons[0].capacity))
  await weapon(1,1)
  const beforeKill=r.snapshot()
  assert.equal((await fire(1)).hp,0,'guest secondary hit')
  score([0,1]);r.mark('guest scored')
  await respawn(0);score([0,1])
  await weapon(1,0)
  await weapon(0,1)
  assert.equal((await fire(0)).hp,0,'host secondary hit')
  score([1,1]);await respawn(1);score([1,1])
  await weapon(0,0);await weapon(1,1)
  assert.equal((await fire(1)).hp,0,'guest second elimination')
  score([1,2]);r.mark('guest leads')
  await r.until(()=>r.states.every(s=>s.actors[0].out<=0),100,'second host respawn')
  const spawns=r.events('spawn').map(m=>m.data.ev)
  assert.equal(spawns.length,3);assert(flat(spawns[0],spawns[2])>12,'repeat spawn')
  await r.run(20);score([1,2]);r.mark('ordered score after three spawns')
  const old=await r.replay(beforeKill)
  verifyFault(r,'old snapshot rolled back score or time',()=>{
    assert.deepEqual(old.actors.map(a=>a.score),[1,2])
    assert(Math.abs(old.time-r.states[1].time)<.05,'round clock rewound')
  })
  await r.run(9);score([1,2])
  const dying=r.log.messages.findLast(m=>m.data?.t==='s'&&m.data.a[0][5]>.85)
  const late=await r.replay(dying)
  verifyFault(r,'pre-respawn snapshot restored a fall',()=>{
    assert.equal(late.actors[0].hp,100)
    assert.equal(late.actors[0].down,0,'live host displayed on ground')
  })
  const pastShot=r.events('shot').find(m=>m.data.ev.hp===0)
  const duplicate=await r.replay(pastShot)
  verifyFault(r,'late kill event damaged a respawned player',()=>{
    assert.equal(duplicate.actors[0].out,0);assert.equal(duplicate.actors[0].hp,100)
    assert.deepEqual(duplicate.actors.map(a=>a.score),[1,2])
  })
  await r.run(42)

  // Idle frames are batched only after the last action. No game clocks or scores are assigned.
  for(let n=0;n<18&&r.states[0].phase!=='over';n++)await r.step([[],[]],300)
  await r.run(3);score([1,2])
  for(const [i,s] of r.states.entries()){
    assert.equal(s.phase,'over');assert.deepEqual(s.ranking,['guest','host'])
    assert.deepEqual(s.results,[i?1:-1]);assert.equal(s.awards.length,1)
    assert(s.summary[0].includes('2 次击倒')&&s.summary[1].includes('1 次击倒'),'scoreboard mismatch')
  }
  assert.equal(r.events('shot').filter(m=>m.data.ev.hp===0).length,3)
  const end=r.events('end')[0]
  assert.deepEqual(end.data.ev.rank,['guest','host']);assert.deepEqual(end.data.ev.scores,[2,1])
  const final=await r.replay(end,dying,pastShot)
  verifyFault(r,'result replay',()=>{
    assert.deepEqual(final.results,[1]);assert.equal(final.awards.length,1)
    assert.deepEqual(final.actors.map(a=>a.score),[1,2])
  })
  r.mark('final result')
  console.log('Shootout ordered transport passed',r.log.movement,spawns.map(({id,x,z})=>[id,x,z]))
}

async function bomb(){
  const r=await round('bomb',91,true)
  await r.until(()=>r.states.every(s=>s.game[0]),24,'no first holder')
  const first=r.events('got')[0]
  const owner=ids.indexOf(first.data.ev.id)
  assert(owner>=0)
  // Take both players around the central crate on the same open strip.
  for(const i of [0,1])await r.walk(i,{x:r.actor(i,i).x,z:-340.3},.25)
  for(const i of [owner,1-owner]){
    const target=1-i
    await r.walk(i,r.actor(target,target),1.35)
    assert(r.states.every(s=>s.game[0]===ids[i]))
    const before=r.snapshot(),previous=r.events('got').at(-1),revision=before.data.g[3]
    r.mark('before '+ids[i]+' pass')
    await r.input(i,aim,down,'KeyR',up)
    await r.until(()=>r.states.every(s=>s.game[0]===ids[target]),20,`${ids[i]} did not pass`)
    await r.run(8)
    const pass=r.events('got').at(-1).data.ev
    assert.equal(pass.by,ids[i]);assert.equal(pass.id,ids[target]);assert.equal(pass.revision,revision+1)
    for(const s of r.states){
      assert.equal(s.game[3],revision+1);assert.equal(s.game[2],1)
      assert.equal(s.game[0],ids[target]);assert(s.game[1]>0&&s.game[1]<before.data.g[1])
    }
    const old=await r.replay(before,previous)
    verifyFault(r,'old bomb restored',()=>assert.deepEqual([old.game[0],old.game[3]],[ids[target],revision+1]))
    r.mark('after '+ids[i]+' pass')
    await r.run(25)
  }
  assert.equal(r.events('got').length,3)
  await r.until(()=>r.states.every(s=>s.phase==='over'),540,'bomb round did not end')
  assert.equal(r.events('boom').length,1);assert.equal(r.events('out').length,1)
  await r.run(3)
  for(const s of r.states){assert.equal(s.game[0],null);assert.equal(s.ranking[0],ids[1-owner])}
  const old=await r.replay(first)
  verifyFault(r,'old transfer revived a spent bomb',()=>assert.equal(old.game[0],null))
  r.mark('explosion')
  console.log('Single bomb, two transfers, explosion and winner passed',r.events('got').map(m=>m.data.ev.id))
}

async function chairs(winner,seed,detour=false){
  const r=await round('chairs',seed,detour)
  await r.until(()=>r.states.every(s=>s.game[0]==='grab'),275,'chair signal not synchronized')
  const {chairs:[chair],speaker}=r.states[0]
  assert(speaker&&flat(speaker,r.states[1].speaker)<1e-5,'speaker mismatch')
  for(const s of r.states){
    assert.equal(s.chairs.length,1);assert(flat(chair,s.chairs[0])<1e-5,'chair layouts differ')
    assert(Math.abs(flat(chair,s.speaker)-2.36)<1e-5,'chair must be on the single-seat ring')
  }
  const before=r.snapshot()
  const from=r.actor(winner,winner),dx=chair.x-from.x,dz=chair.z-from.z
  const u=Math.max(0,Math.min(1,((speaker.x-from.x)*dx+(speaker.z-from.z)*dz)/(dx*dx+dz*dz)))
  const straightGap=flat(speaker,{x:from.x+dx*u,z:from.z+dz*u})
  assert.equal(straightGap<1,detour,'seed did not exercise the expected route')
  if(detour)await r.walk(winner,{x:speaker.x,z:speaker.z+Math.sign(chair.z-speaker.z)*2.65},.26)
  await r.walk(winner,chair,.48)
  const path=r.log.messages.filter(m=>m.position&&m.from===ids[winner])
  const minGap=Math.min(...path.map(m=>flat(speaker,m.position)))
  assert(minGap>1.05,'route touched the speaker')
  r.log.route={winner:ids[winner],chair,speaker,straightGap,minGap,detour}
  const claims=r.events('sit')
  assert.equal(claims.length,1);assert.equal(claims[0].data.ev.id,ids[winner])
  const locked=s=>{
    const p=s.actors[winner]
    assert.deepEqual(s.game[4],[winner]);assert.equal(p.chair,0)
    assert(p.fixed&&p.protected&&p.alive&&!p.down&&!p.v&&!p.striking&&!p.dashing,'sitter not locked')
    assert.equal(s.actors[1-winner].chair,null)
    assert(flat(p,chair)<1e-6,'sitter displaced')
  }
  r.states.forEach(locked);r.mark('locked')
  const old=await r.replay(before,claims[0])
  verifyFault(r,'old snapshot displaced sitter',()=>locked(old))
  const n=r.log.messages.filter(m=>m.data?.t==='act').length
  await r.input(winner,down,'KeyR','ShiftLeft','KeyC','Space')
  await r.run(12);await r.input(winner,up)
  r.states.forEach(locked)
  assert.equal(r.log.messages.filter(m=>m.data?.t==='act').length,n,'seated action transmitted')
  await r.until(()=>r.states.every(s=>s.phase==='over'),65,'chair round did not end')
  r.states.forEach(locked)
  for(const s of r.states)assert.deepEqual(s.ranking,[ids[winner],ids[1-winner]])
  r.mark('final seat');console.log('Locked seat and identical result passed',ids[winner],r.log.route)
}

try{
  pages=await Promise.all(ids.map(setup))
  for(const test of [shooting,bomb,()=>chairs(0,1),()=>chairs(1,7),()=>chairs(0,6,true),()=>chairs(1,13,true)]){
    const count=reports.length
    try{
      await test()
      const packets=reports[count].messages.filter(m=>m.data&&m.from==='host')
      let previous=0
      for(const {data} of packets){
        assert(Number.isSafeInteger(data.rev)&&data.rev>previous,'host revision did not advance')
        previous=data.rev
      }
    }catch(error){
      const run=reports[count]
      if(run){
        run.error=error.stack
        run.last=await Promise.all(pages.map(p=>p.evaluate(()=>exchange({messages:[],commands:[],frames:0}).state).catch(()=>null)))
      }
      console.error(run?.sid,error.stack);failures.push(`${run?.sid} ${error.message}`)
    }finally{
      const run=reports[count]
      if(run)save(run.sid,run)
    }
  }
  failures.push(...errors.map(e=>e.id+' '+e.message))
  save('summary',{failures,errors,rounds:reports.map(r=>({sid:r.sid,slow:r.slow,checks:r.checks.map(c=>c.name),
    packets:r.messages.length,events:r.messages.filter(m=>m.data?.t==='ev').length,
    movement:r.movement,route:r.route,replays:r.faults.length,orderedPassed:!r.error,error:r.error}))})
  if(failures.length){console.error(failures);process.exitCode=1}
  else console.log('All host/guest synchronization checks passed')
}finally{await browser.close()}
