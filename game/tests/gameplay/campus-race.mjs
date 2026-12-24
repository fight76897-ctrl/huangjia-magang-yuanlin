import assert from 'node:assert/strict'
import {Group,Scene} from 'three'
import {course,races,racing,records,clockText,configuredRace,gridSlot,computerField} from '../../src/gameplay/missions/race.js'
import {raceGames} from '../../src/gameplay/party/games/races.js'
import {roads,lanes,nearPath,ground,tower,towerBase,entrance,footprints,segmentDistance} from '../../src/world/map/layout.js'
import {accessible} from '../../src/world/map/routes.js'
import {roadsideFleet} from '../../src/vehicles/traffic/rides.js'
import {fleetContacts} from '../../src/physics/collision/fleet-contacts.js'
import {createServer} from 'vite'
import {chromium} from 'playwright'

const lengths={avenue:3086.959,dorms:2367.902,ring:3082.979,night:6165.958}
assert.deepEqual(raceGames.map(g=>g.id),['race-avenue','race-ring','race-dorms'])
assert.equal(clockText(119.96),'2:00.0')
const driving=roads.filter(r=>!r.foot),contacts=fleetContacts()
for(const v of roadsideFleet())contacts.place({...v,y:ground(v.x,v.z)})
for(const race of races){
  const c=course(race.track??race.id),total=c.length*race.laps
  assert(Math.abs(total-lengths[race.id])<.001,`${race.id} length ${total}`)
  assert.equal(race.laps,race.night?2:1)
  const game=raceGames.find(g=>g.race===race.id)
  if(!race.night){
    assert.equal(game.name,race.name)
    assert(game.brief.includes((total/1000).toFixed(2)))
    assert.equal(game.options[0].values[0][0],race.mode)
    assert.deepEqual(game.options[0].values.map(v=>v[0]).sort(),['bike','car','scooter'])
  }
  const xs=c.points.map(p=>p[0]),zs=c.points.map(p=>p[1])
  if(race.id==='ring')assert(Math.min(...xs)<-340&&Math.max(...xs)>550&&Math.min(...zs)<-700&&Math.max(...zs)>20)
  else if(race.id==='dorms')assert(Math.min(...xs)>230&&Math.max(...xs)>550&&Math.min(...zs)<-700&&Math.max(...zs)>-100)
  else assert(Math.max(...xs)-Math.min(...xs)>700&&Math.max(...zs)-Math.min(...zs)>590)
  const body={width:1.82,length:4.5}
  const library=footprints.find(b=>b.site===1).ring
  const wall=Math.min(...library.map(p=>c.locate(...p).off),...c.points.map(p=>Math.min(...library.map((a,i)=>segmentDistance(...p,a,library.at(i-1))))))
  const door=c.locate(...entrance(1).point).off,spire=c.locate(...tower).off
  if(race.id==='avenue'){
    assert(door<30&&wall<10&&spire<16)
    for(const name of ['图书馆','凌云塔','景湖'])assert(c.gates.some(g=>g.name===name))
  }
  for(const [i,l] of c.landmarks.entries()){
    const p=c.at(l.s)
    assert(l.name&&l.s>(c.landmarks[i-1]?.s??0)&&l.s<c.length&&Math.hypot(l.x-p.x,l.z-p.z)<1e-6)
  }
  for(const [i,b] of c.points.entries()){
    const a=c.points.at(i-1),d=c.points[(i+1)%c.points.length],dist=(x,y)=>Math.hypot(x[0]-y[0],x[1]-y[1])
    const radius=dist(a,b)*dist(b,d)*dist(d,a)/(2*Math.abs((a[0]-b[0])*(b[1]-d[1])-(a[1]-b[1])*(b[0]-d[0])))
    assert(radius>5.9,`Inside lane cannot turn ${race.id} ${b}`)
  }
  if(!race.night)for(const other of raceGames.filter(g=>g.race!==race.id)){
    let shared=0
    for(let s=0;s<c.length;s+=2){const {x,z}=c.at(s);if(course(other.race).locate(x,z).off<5)shared+=2}
    assert(shared/c.length<.36,`${race.id} overlaps ${other.race} by ${shared} m`)
  }
  for(let s=-25;s<total+5;s+=.5){
    const p=c.at(s),q=c.locate(p.x,p.z,s-.5)
    assert(Math.abs(q.s-s)<1e-6&&q.off<1e-6,`${race.id} projection at ${s}`)
    if(s>c.length)continue
    // The landmark loop uses two paved forecourts and the accessible lakeside paths.
    const [u,v]=towerBase.local(p.x,p.z)
    const plaza=p.x>=-42&&p.x<=32&&p.z>=-498.6&&p.z<=-463.4||Math.abs(u)<18&&v>14&&v<27
    assert(race.id==='avenue'?plaza||lanes.some(r=>nearPath(r,p.x,p.z)):driving.some(r=>nearPath(r,p.x,p.z)),`Unpaved ${race.id} ${s}`)
    for(const off of [-1.25,0,1.25]){
      const x=p.x+Math.cos(p.yaw)*off,z=p.z+Math.sin(p.yaw)*off
      assert(accessible(x,z)&&contacts.freeAt(x,z,p.yaw,body),`${race.id} blocked at ${s} m, ${off} m offset`)
    }
  }
  console.log(race.id,total.toFixed(3),'m,',c.marks*race.laps,'gates, nearest library door / wall / tower',...[door,wall,spire].map(d=>d.toFixed(2)))
}

const saved=new Map(),store={getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v)}
const old=JSON.stringify({ring:{wins:2,best:101.2,place:1},dorms:{wins:-1,place:9}})
store.setItem('smu:race:1',old)
const book=records(store)
assert.deepEqual(book.data.ring,{best:null,place:1,wins:2})
assert.deepEqual(book.data.dorms,{best:null,place:null,wins:0})
book.add('avenue',293,8);book.time('ring',200)
assert.deepEqual(records(store).data.avenue,{best:293,place:8,wins:0})
assert.deepEqual(records(store).data.ring,{best:200,place:1,wins:2})
book.add('avenue',300,6)
assert.deepEqual(records(store).data.avenue,{best:293,place:6,wins:0})
assert.equal(store.getItem('smu:race:1'),old)
assert.equal(records({getItem(){throw Error()}}).data.ring.wins,0)
saved.clear()
Object.defineProperty(globalThis,'localStorage',{value:store,configurable:true})
const buttons={}
globalThis.document={querySelector:id=>buttons[id]??={}}

// Run the mission itself. Only the surrounding phone, input and panel UI are stubbed.
function fixture(){
  const state={pos:{},mode:'walk',hull:{},memory:new Map(),crowdDensity:.85,trafficDensity:.65,hour:23}
  const scene=new Scene(),hero={root:new Group()},car=new Group(),gates=[],calls=[],prizes=[]
  car.name='PlayerCar';hero.root.add(car)
  const out={state,scene,gates,calls,prizes}
  const place=(x,z,yaw)=>Object.assign(state.pos,{x,z,yaw})
  const noop=()=>{}
  out.race=racing({scene,state,hero,garage:{},rules:{},phone:{close:noop},available:()=>!out.mission,
    api:{travel:p=>place(p.x,p.z,p.yaw),changeMode:m=>{state.mode=m;return true}},place,
    gates:{place(i,x,z,yaw,data){if(!i)gates.push({x,z,yaw,...data})},hide:noop},
    ui:{chime:noop,notice:noop,close:noop,panel:(_a,_b,_c,html)=>out.bill=html,cmd:noop},
    account:{earn:(_title,value)=>prizes.push(value)},call:t=>calls.push(t),tell:noop,celebrate:noop,bump:noop,shove:noop,
    begin:m=>out.mission=m,clear:m=>{assert.equal(m,out.mission);out.mission=null}})
  return out
}
const byId=id=>races.find(r=>r.id===id)
assert(!fixture().race.open(byId('night')))
for(const race of races.filter(r=>!r.night))for(let seats=2;seats<=8;seats++){
  const stage=fixture(),{state,scene,race:runner}=stage
  const c=course(race.id),mode=['bike','scooter','car'][seats%3],chosen=mode
  assert(runner.begin(race,null,{seats,mode}))
  for(let frame=1;frame<=50;frame++)stage.mission.update(frame/20,.05,0)
  assert.equal(state.mode,chosen);assert.equal(state.hull.others.length,seats-1);assert(state.hold)
  const grid=[...state.hull.others,state.pos]
  for(const [i,p] of grid.entries()){
    const {s,lane}=gridSlot(i,chosen),point=c.at(s)
    assert(Math.hypot(p.x-point.x-lane*Math.cos(point.yaw),p.z-point.z-lane*Math.sin(point.yaw))<1e-6)
    for(const q of grid.slice(0,i))assert(Math.hypot(p.x-q.x,p.z-q.z)>=1.99)
  }
  assert.equal(scene.children.length,seats-1)
  assert.equal(configuredRace(race,{mode}).mode,chosen)
  stage.mission.cancel()
  assert.equal(stage.scene.children.length,0);assert.equal(stage.state.hull.others,null)
  assert.equal(stage.state.trafficDensity,.65);assert.equal(stage.state.crowdDensity,.85)
  if(seats===4){
    assert(stage.race.begin(race));assert.equal(stage.state.mode,race.mode)
    assert.equal(stage.state.hull.others.length,3);stage.mission.cancel()
  }
}

function drive(id,options,velocity,miss=false){
  const r=byId(id),c=course(r.track??id),total=c.length*r.laps,f=fixture()
  assert(f.race.begin(r,null,options))
  const m=f.mission
  let t=0
  const move=(s,off=0)=>{
    const {x,z,yaw}=c.at(s)
    Object.assign(f.state.pos,{x:x+off*Math.cos(yaw),z:z+off*Math.sin(yaw)})
    t+=1/velocity;m.update(t,1/velocity,velocity)
  }
  m.update(0,2.9,0);assert(f.state.hold);m.update(0,.11,0);assert(!f.state.hold)
  const start=gridSlot((options?.seats??4)-1,f.state.mode).s
  for(let s=start;s<total-.5;s++){
    const firstGate=c.gates[0].s
    if(miss&&s===Math.floor(firstGate)-2){
      move(firstGate-1,7);move(firstGate+7,7);assert.equal(f.gates.length,1)
      move(firstGate+1);move(firstGate-4);assert.equal(f.gates.length,1)
      assert(f.calls.includes('漏了检查点'))
    }
    move(s)
  }
  move(total-.1);assert(f.mission,'premature finish')
  assert.equal(f.gates.length,c.marks*r.laps)
  assert.match(f.gates.at(-1).text,/终点/)
  for(const [i,g] of f.gates.entries()){
    const gate=c.gates[i%c.marks],p=c.at(gate.s)
    if(gate.name)assert(g.text.includes(gate.name))
    assert(Math.hypot(g.x-p.x,g.z-p.z)<1e-6&&Math.abs(g.yaw-p.yaw)<1e-6)
  }
  move(total+.1);assert.equal(f.mission,null);assert.equal(f.scene.children.length,0)
  assert.equal(f.state.memory.get('race:runs'),1);assert(!f.state.racing&&!f.state.hold)
  assert.equal(f.bill.match(/<tr(?: class="me")?><td>\d+\./g).length,options?.seats??4)
  return f
}
const last=drive('avenue',{seats:8},7,true)
assert.equal(last.race.book.data.avenue.place,8);assert.deepEqual(last.prizes,[])
const custom=drive('ring',{seats:6,mode:'scooter'},16)
assert.equal(custom.race.book.data.ring.best,null);assert(!custom.race.open(byId('night')))
buttons['#mi-next'].onclick();assert.equal(custom.state.mode,'scooter');assert.equal(custom.state.hull.others.length,5);custom.mission.cancel()
const first=drive('ring',{seats:2},20)
assert(first.race.open(byId('night')));assert.deepEqual(first.prizes,[320])
first.state.hour=2;assert(!first.race.open(byId('night')))
drive('night',undefined,19);drive('dorms',undefined,10)
for(const r of races){
  const players=Array.from({length:8},(_,i)=>({bot:i>=2,id:'p'+i}))
  const a=computerField(r,players,214),b=computerField(r,players,214)
  for(let t=0;t<500;t+=.37)a.advance(t)
  b.advance(Infinity)
  assert.deepEqual(a.drivers,b.drivers)
  assert(a.drivers.every(d=>Number.isFinite(d.done)&&Math.abs(d.s-lengths[r.id])<.001))
}
console.log('Solo grid, checkpoints, exact finish, retry, saves, unlocks and seeded computers passed')
delete globalThis.document
delete globalThis.localStorage

// Two independent mission controllers exchange the same messages as party.js, on a virtual clock.
async function friends(page){
  await page.clock.install({time:new Date('2025-01-01T01:00:00Z')})
  await page.clock.pauseAt(new Date('2025-01-01T01:00:01Z'))
  for(const [seats,mode,action] of [[8,'car','finish'],[4,'scooter','finish'],[2,'scooter','timeout'],[5,'bike','leave']]){
    await page.evaluate(async({seats,mode})=>{
      const T=await import('/node_modules/three/build/three.module.js')
      const {friendRace}=await import('/src/gameplay/missions/friend-race.js')
      const {racing,course}=await import('/src/gameplay/missions/race.js')
      const id=mode==='bike'?'dorms':'avenue',c=course(id),noop=()=>{}
      const players=Array.from({length:seats},(_,i)=>({id:`p${i}`,name:`玩家${i}`,bot:i>=2}))
      const sides=window.sides=[]
      for(const slot of [0,1]){
        const state={pos:{},memory:new Map(),mode:'walk',hull:{},crowdDensity:1,trafficDensity:1}
        const side={state,prizes:[],closed:0},car=new T.Group(),root=new T.Group()
        car.name='PlayerCar';root.add(car);sides.push(side)
        const kit={state,scene:new T.Scene(),hero:{root},garage:{},rules:{},phone:{close:noop},available:()=>true,
          api:{travel:p=>Object.assign(state.pos,p),changeMode:m=>{state.mode=m;return true}},gates:{place:noop,hide:noop},
          ui:{chime:noop,notice:noop},account:{earn:(_,value)=>side.prizes.push(value)},call:noop,celebrate:noop,bump:noop,shove:noop,
          mission:()=>side.mission,begin:m=>side.mission=m,clear:()=>side.mission=null}
        kit.race=racing(kit)
        const config={sid:'race-test',selfId:players[slot].id,authority:'p0',players,options:{seats,mode},seed:147}
        const peer=players[1-slot].id
        const net={position(to){if(to!==peer)throw Error('Requested a computer peer')},send(d,to){
          if(to!==peer)throw Error('Packet addressed to a computer')
          sides[1-slot].stage.receive(config.selfId,d)
        }}
        side.stage=friendRace({kit,id,config,net,done:{closed:()=>side.closed++,again:noop}})
        side.run=()=>{
          for(let s=-7;s<c.length+4&&side.mission;s+=3){
            Object.assign(state.pos,c.at(s));side.mission.update(s,.05,12)
          }
          if(side.mission)throw Error(`Did not finish ${side.mission.goalLabel}`)
        }
        if(!side.stage||state.hull.others.length!==seats-2||state.mode!==mode)throw Error('Incorrect grid')
      }
    },{seats,mode})
    await page.clock.runFor(3400)
    assert.equal(await page.locator('#contestHud.race li').count(),seats*2)
    assert(await page.evaluate(()=>window.sides.every(s=>{s.mission.update(0,.05,0);return !s.state.hold})))
    if(action==='leave'){
      await page.evaluate(()=>window.sides[0].mission.cancel())
      assert.equal(await page.locator('#contestHud li.left').count(),1)
      await page.clock.fastForward(280000)
      await page.evaluate(()=>window.sides[1].run())
    }else{
      await page.clock.fastForward(mode==='car'?216000:240000)
      await page.evaluate(()=>window.sides[0].run())
      await page.clock.fastForward(action==='timeout'?46000:6000)
      if(action==='finish')await page.evaluate(()=>window.sides[1].run())
    }
    const tables=await page.locator('#contestResult').evaluateAll(nodes=>nodes.map((n,side)=>[...n.querySelectorAll('li')].map(r=>[
      r.classList.contains('me')?`玩家${side}`:r.querySelector('span').textContent,r.querySelector('em').textContent])))
    assert.equal(tables[0].length,seats)
    if(action!=='leave')assert.deepEqual(tables[0],tables[1])
    if(action==='finish'){
      assert.equal(tables[0].filter(([n,t])=>n.endsWith('AI')&&/^\d+:/.test(t)).length,seats-2)
      assert.deepEqual(tables[0].map(([name])=>+name[2]),mode==='car'?[2,3,0,1,7,6,4,5]:[0,1,2,3])
      assert.deepEqual(await page.evaluate(()=>window.sides.map(s=>s.prizes)),mode==='car'?[[50],[]]:[[200],[100]])
    }else assert(tables[0].some(([,t])=>t===(action==='timeout'?'未完赛':'中途离开')))
    assert(await page.evaluate(()=>window.sides.every(s=>{s.stage.close();return s.closed===1&&!s.mission&&!s.state.racing})))
    assert.equal(await page.locator('#contestHud,#contestResult').count(),0)
    console.log('Friend grid',seats,mode,action,'passed')
  }
}

// Optional full scene check includes the actual buildings, vegetation, street furniture and parked fleet.
if(process.argv.includes('--scene')){
  const server=await createServer({configFile:false,appType:'custom',cacheDir:'local/test-output/party-a/vite',logLevel:'error',
    server:{host:'127.0.0.1',port:0,hmr:false,watch:null},optimizeDeps:{noDiscovery:true,exclude:['three']}})
  let browser
  try{
    server.middlewares.use('/campus-race',(_,res)=>{
      res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><body>')
    })
    await server.listen()
    browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
    const page=await browser.newPage(),errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto(server.resolvedUrls.local[0]+'campus-race')
    const stats=await page.evaluate(async()=>{
      const T=await import('/node_modules/three/build/three.module.js')
      const {kit}=await import('/src/shared/utils/draw.js')
      const {architecture}=await import('/src/world/buildings/architecture.js')
      const {garden}=await import('/src/world/vegetation/garden.js')
      const {streets}=await import('/src/world/roads/streets.js')
      const {ground}=await import('/src/world/map/layout.js')
      const {prepareFleet,roadsideFleet}=await import('/src/vehicles/traffic/rides.js')
      const {fleetContacts}=await import('/src/physics/collision/fleet-contacts.js')
      const {races,course}=await import('/src/gameplay/missions/race.js')
      const scene=new T.Scene(),k=kit(scene)
      prepareFleet(k);await architecture(k);garden(k);streets(k)
      const fleet=fleetContacts(k.finish()),out=[]
      for(const v of roadsideFleet())fleet.place({...v,y:ground(v.x,v.z)})
      for(const r of races.filter(r=>!r.night)){
        const c=course(r.id),body={width:1.82,length:4.5}
        for(const off of [-1.25,0,1.25]){
          const failures=[]
          for(let s=0;s<c.length;s+=.125){
            const p=c.at(s),x=p.x+Math.cos(p.yaw)*off,z=p.z+Math.sin(p.yaw)*off
            if(!fleet.freeAt(x,z,p.yaw,body))failures.push([s,+x.toFixed(2),+z.toFixed(2)])
          }
          out.push({id:r.id,off,samples:Math.ceil(c.length*8),blocked:failures.length,first:failures[0],last:failures.at(-1)})
        }
      }
      return out
    })
    console.table(stats);assert(stats.every(s=>!s.blocked))
    await friends(page)
    assert.deepEqual(errors,[])
  }finally{await browser?.close();await server.close()}
}
