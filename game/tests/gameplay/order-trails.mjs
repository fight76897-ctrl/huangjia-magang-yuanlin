import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Group,PerspectiveCamera,Scene,Vector3} from 'three'
import {orderTrails,trailInfo,bridgeInFrame,inPatrolSight,rehearsalAt} from '../../src/gameplay/missions/order-trails.js'
import {chapters,nextChapter} from '../../src/narrative/events/unsigned-orders.js'
import {accessible,routeBetween} from '../../src/world/map/routes.js'
import {ground,canStep} from '../../src/world/map/layout.js'

const old=[['unsigned:keep',true],['unsigned:clue3',true],['unsigned:chapter',1],['dinner:ending3',true],['security:caught',2]]
const point=(x,z)=>new Vector3(x,ground(x,z),z)
function fixture(index,saved=old){
  const memory=new Map(saved),scene=new Scene(),pos=point(1.5,42),guard={root:new Group()}
  guard.root.name='NightPatrol2';guard.root.position.copy(point(34,-452))
  const state={memory,pos,hour:index===5?22:16,mode:'walk',crowdDensity:1}
  const data={chapter:index,done:chapters[index].after},messages=[]
  let current=null,done=0,t=0,gate=false,opened=0
  const kit={state,scene,memory,actors:[guard],rules:{wanted:false},phone:{close(){}},api:{photo(){opened++;return true}},
    delivery:{job:{data},story:()=>({ready:true})},mission:()=>current,available:()=>!current&&!kit.rules.wanted,
    call:(a,b)=>messages.push(a+' '+b),ui:{chime(){},notice:text=>messages.push(text)},
    begin(m){assert(!current);current=m;assert(m.title&&m.goalLabel&&m.bar.label)},
    clear(m){assert.equal(current,m);current=null},gates:{place(){gate=true},hide(){gate=false}}}
  const trails=orderTrails(kit)
  const begin=()=>trails.begin(index,()=>{assert(!current);done++})
  const tick=(dt=.05)=>current?.update(t+=dt,dt)
  const go=target=>pos.copy(point(target.x,target.z))
  const approach=()=>{assert(begin());go(current.goal);const use=current.prompt();assert(use);use.act();return use}
  function walk(target,pace=5){
    const start=pos.clone(),end=point(target.x,target.z),n=Math.ceil(start.distanceTo(end)/(pace*.05))
    for(let j=1;j<=n;j++){pos.lerpVectors(start,end,j/n);tick()}
  }
  function clean(){
    assert(!current&&!gate);assert.equal(scene.children.length,0)
    for(const [k,v] of old)assert.equal(memory.get(k),v)
    for(const [k,v] of memory){assert(old.some(([id])=>k===id)||k.startsWith(`trail:${index}:`));assert(typeof v==='boolean'||Number.isFinite(v))}
  }
  return {kit,memory,state,guard,scene,trails,data,messages,pos,tick,walk,go,begin,approach,clean,
    get done(){return done},get m(){return current},get shots(){return opened}}
}

test('original six delivery gates, journal privacy, single active mission, old flags and cancellation',()=>{
  assert.deepEqual(chapters.map(c=>c.after),[1,3,5,7,9,11])
  assert.equal(trailInfo(6,new Map()),null)
  for(let i=0;i<6;i++){
    const f=fixture(i);assert.equal(f.trails.info(i).clue,'');assert.equal(f.memory.size,old.length)
    f.data.done--;assert(!nextChapter(i,f.data.done)&&!f.begin());f.data.done++
    f.data.chapter++;assert(!f.begin());f.data.chapter--
    f.kit.rules.wanted=true;assert(!f.begin());f.kit.rules.wanted=false
    if(!i){assert(f.begin());assert.equal(f.done,1);f.clean();continue}
    assert(f.begin());assert(!f.begin());assert.equal(f.m.id,'order-trail')
    f.m.cancel();f.clean();assert(!f.done)
    assert(f.begin());f.m.caught();f.clean();assert(!f.done)
    f.memory.set(`trail:${i}:done`,true);assert(f.begin());assert.equal(f.done,1);f.clean()
  }
})

test('lost-property card, old recording case, resume, stale prompt and duplicate taps',()=>{
  const f=fixture(1);const stale=f.approach();stale.act();assert.equal(f.done,0)
  assert.equal(f.trails.info(1).step,1);assert.equal(f.scene.children[0].name,'TrailTapeCase')
  f.m.cancel();stale.act();f.clean()
  const again=fixture(1,JSON.parse(JSON.stringify([...f.memory])))
  const use=again.approach();use.act();assert.equal(again.done,1);assert(again.trails.info(1).clue);again.clean()
})

test('timed relay: three successive gates, timeout, no map jumps, no partial credit',()=>{
  const f=fixture(2);f.approach();assert.equal(f.m.clock,35);f.tick(35.01);f.clean();assert(!f.done)
  f.approach();f.go(f.m.goal);f.tick();f.clean();assert(!f.done)
  f.approach();f.state.inside={};f.tick();f.clean();f.state.inside=null
  f.approach();for(let i=0;i<3;i++){const at=f.m.goal;f.walk(at)}
  assert.equal(f.done,1);f.clean()
})

test('moving rehearsal: too near, lost, discovered while moving, stopping at both glances, actor cleanup',()=>{
  const f=fixture(3);f.approach();const actor=f.scene.getObjectByName('TrailRehearsal');assert(actor)
  f.walk(actor.position,6);for(let i=0;i<32;i++)f.tick();f.clean();assert(!f.done)
  f.approach();for(let i=0;i<160;i++)f.tick();f.clean();assert(!f.done)
  for(const sneak of [false,true]){
    f.approach();assert.equal(actor,f.scene.getObjectByName('TrailRehearsal'))
    for(let i=1;i<=690&&f.m;i++){
      const p=rehearsalAt(i*.05);f.pos.set(p.x+(p.turning&&!sneak?i%2*.1:0),0,p.z+8);f.tick()
    }
    assert.equal(f.done,+sneak);f.clean()
  }
})

test('actual bridge framing: approach, wrong direction, drone, position, failed shot and deferred handoff',()=>{
  const f=fixture(4);f.approach();assert.equal(f.shots,1);assert(!f.done)
  for(const aspect of [390/844,844/390,1.6]){
    const c=new PerspectiveCamera(54,aspect,.05,650);c.position.copy(f.pos);c.position.y+=1.72
    c.lookAt(210,1,-344);assert(!f.m.photo(c));assert(!f.trails.info(4).done)
    c.lookAt(255.385,1.48,-347.98);assert(bridgeInFrame(c,f.pos));assert(!bridgeInFrame(c,point(1,20)))
    c.position.y+=20;c.lookAt(255.385,1.48,-347.98);assert(!bridgeInFrame(c,f.pos))
  }
  const c=new PerspectiveCamera(54,1.6,.05,650);c.position.set(236,2,-344);c.lookAt(255.385,1.45,-347.98)
  f.state.crowdFocus=c.position;assert(f.m.photo(c));assert(!f.m.photo(c));f.tick();assert(!f.done)
  f.state.crowdFocus=null;f.tick();assert.equal(f.done,1);assert(!f.memory.has('unsigned:photo'));f.clean()
})

test('real patrol cone, occlusion, dusk, detection, dawn and overnight checkpoint resume',()=>{
  const f=fixture(5),g=f.guard.root
  g.position.copy(point(34,-420));g.rotation.y=Math.PI
  const runner=point(34,-413)
  assert(inPatrolSight(f.guard,runner));assert(!inPatrolSight(f.guard,runner,{rayIntersect:()=>({distance:3})}))
  g.rotation.y=0;assert(!inPatrolSight(f.guard,runner))
  for(const hour of [6,15,18.99]){f.state.hour=hour;assert(!f.begin())}
  f.state.hour=19;f.approach();g.rotation.y=Math.PI;f.tick(1);f.clean();assert(!f.done)
  g.position.copy(point(34,-456));g.rotation.y=0;f.approach();f.walk(f.m.goal)
  assert.equal(f.trails.info(5).step,1);assert.equal(f.m.goal.z,-439)
  f.state.hour=6;f.tick();f.clean();assert(!f.done)
  const again=fixture(5,JSON.parse(JSON.stringify([...f.memory])))
  again.state.hour=1;again.approach();assert.equal(again.m.goal.z,-439);again.walk(again.m.goal)
  again.guard.root.position.copy(point(34,-444));again.guard.root.rotation.y=Math.PI
  again.m.prompt().act();assert(!again.done)
  again.guard.root.rotation.y=0;again.m.prompt().act();assert.equal(again.done,1);again.clean()
  assert.match(again.trails.info(5).hint,/15:00.*18:00.*21:00/)
  again.state.hour=15;assert(again.begin());assert.equal(again.done,2);again.clean()
})

test('all outdoor approaches connected to the original road network and traversable on foot',()=>{
  for(const route of [ [[1.7,13.6],[11.3,32]], [[27,-99],[27,-130],[27,-165],[26.5,-202]],
    [[-24.9,-152],[-25,-160],[-25.7,-209]], [[238.6,-344.1],[255.385,-347.98]], [[33.5,-413],[34,-428],[34,-439]] ]){
    for(const [i,b] of route.entries()){
      const a=route[i-1]??[1.5,42],n=Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])*5)
      assert(accessible(...b)&&routeBetween(a,b).length>=2,b.join(','))
      let prev=a
      for(let j=0;i&&j<=n;j++){
        const p=[a[0]+(b[0]-a[0])*j/n,a[1]+(b[1]-a[1])*j/n]
        assert(accessible(...p)&&canStep(...prev,...p),p.join(','));prev=p
      }
    }
  }
})
