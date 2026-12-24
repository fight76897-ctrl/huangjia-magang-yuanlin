import assert from 'node:assert/strict'
import {Group,Vector3,Scene} from 'three'
import {mkdirSync,writeFileSync} from 'node:fs'
import {impact,contactImpact} from '../../src/physics/collision/life.js'
import {npcFlight,responseFor,impulseScale} from '../../src/physics/impact/npc-flight.js'
import {knockdown} from '../../src/physics/impact/knockdown.js'
import {prepareAvatar,student} from '../../src/actors/player/people.js'
import {ground} from '../../src/world/map/layout.js'
import {traffic} from '../../src/vehicles/traffic/traffic.js'
import {crowds} from '../../src/actors/npc/crowds.js'

const dir=process.env.IMPACT_OUT||'local/test-output/impact-qa'
mkdirSync(dir,{recursive:true})
const speeds=[3,5,6.5,8,10,13,16],rates=[30,60,120],modes=['board','bike','scooter','car']
const flat=()=>0,near=(a,b,t=1e-7)=>assert(Math.abs(a-b)<t,`${a} vs ${b}`)
const p=(x=0,z=0)=>new Vector3(x,0,z)
for(const fps of rates){
  const dt=1/fps
  for(const [speed,otherSpeed,running,knocks] of [[2,2,false,false],[2.4,2.4,false,false],[2,4,true,false],[5,0,false,false],[5,0,true,true],[5,-2,true,false]]){
    const start=.527+(speed+otherSpeed)*dt/2
    const person={root:{visible:true,position:p(start-otherSpeed*dt)},previous:p(start)}
    const hit=contactImpact(person,p(),p(speed*dt),dt,'walk',null,null,running)
    assert.equal(!!hit?.player,knocks);assert.equal(!!hit?.other,knocks)
    assert.equal(contactImpact(person,p(),p(6*dt),dt,'walk',null,null,true),null)
  }
}
const scenarios={front:[1,0,0],side:[.2,Math.sqrt(.96),0],oblique:[Math.SQRT1_2,Math.SQRT1_2,0],rear:[1,0,2],oncoming:[1,0,-2]}
const rows=[]
assert.deepEqual(impulseScale,{walk:1,board:.55,bike:.8,scooter:1,car:1.35})
for(const [v,label] of [[.1,'nudge'],[1.499,'nudge'],[1.5,'stumble'],[3.499,'stumble'],[3.5,'fall'],[6.499,'fall'],[6.5,'light'],[8.999,'light'],[9,'roll'],[12.999,'roll'],[13,'strong']])assert.equal(responseFor(v).stage,label)
for(const mode of modes)for(const speed of speeds)for(const [direction,[nx,nz,npcSpeed]] of Object.entries(scenarios)){
  let base
  for(const fps of rates){
    const dt=1/fps,r=mode==='car'?1.46:.79
    const c=p(nx*r+speed*dt/2-npcSpeed*dt/2,nz*r),d=c.clone();d.x+=npcSpeed*dt
    const hit=impact(p(),p(speed*dt),c,d,dt,mode,false)
    assert(hit);near(hit.impactSpeed,(speed-npcSpeed)*nx);near(hit.normal.x,nx);near(hit.normal.z,nz);near(hit.timeOfImpact,dt/2)
    const root=new Group(),f=npcFlight(root,null,{...hit,floor:flat,range:direction==='front'&&mode==='scooter'?2:30})
    assert.equal(f.parts.length,direction==='front'&&mode==='scooter'&&f.fallen?11:1)
    let maxStep=0,slide=0,last=p(),touch=null,n=0
    do{
      const done=f.update(dt)
      if(f.grounded&&touch===null)touch=f.travel
      assert(root.position.y>=0&&Number.isFinite(root.position.length()))
      maxStep=Math.max(maxStep,last.distanceTo(root.position));last.copy(root.position)
      if(done)break
      assert(++n<fps*5.1)
    }while(true)
    slide=f.travel-touch
    assert.equal(f.peak>0,hit.impactSpeed>=6.5);near(root.position.y,0)
    assert(f.grounded&&maxStep<.31)
    if(f.fallen)assert(f.duration>=1.5&&f.duration<=5)
    if(hit.impactSpeed>=13)assert(slide>0)
    if(base){near(base.peak,f.peak);near(base.distance,f.travel)}
    base={mode,direction,speed,fps,normalSpeed:hit.impactSpeed,stage:f.stage,peak:f.peak,distance:f.travel,slide,duration:f.duration,faceUp:f.faceUp}
    rows.push(base)
    if(direction==='front'&&mode==='scooter'&&speed>=6.5){
      const [lo,hi,min,max]=speed<9?[.2,.5,1,2]:speed<13?[.5,1.2,2,4]:[1.2,2,4,7]
      assert(f.peak>=lo&&f.peak<=hi&&f.travel>=min&&f.travel<=max)
    }
  }
}
const strong={mode:'scooter',impactSpeed:16,dx:1,dz:0,side:1,floor:flat}
const simulate=(hit,world)=>{
  const group=new Group(),flight=npcFlight(group,world,hit)
  for(let i=0;i<620&&!flight.update(1/120);i++);
  return flight
}
const walk=simulate({...strong,mode:'walk'})
assert.equal(walk.stage,'fall');assert.equal(walk.peak,0)
const faceUp=simulate({...strong,dx:0,dz:1}),faceDown=simulate({...strong,dx:0,dz:-1})
assert(faceUp.faceUp&&!faceDown.faceUp)
const spin=[-.8,0,.8].map(offset=>{
  const f=npcFlight(new Group(),null,{...strong,offset})
  const yaw=f.parts[1].angularVelocity.y
  for(let n=0;n<200;n++){
    f.update(1/120)
    for(const b of f.parts){
      assert(b.angularVelocity.length()<=10.00001)
      near(Math.hypot(b.quaternion.x,b.quaternion.y,b.quaternion.z,b.quaternion.w),1,1e-5)
    }
    for(const [parent,child,sign,limit] of [[3,4,1,2.21],[5,6,-1,2.1],[7,8,1,2.21],[9,10,-1,2.1]]){
      const q=f.parts[parent].quaternion.inverse().mult(f.parts[child].quaternion)
      const angle=sign*2*Math.atan2(q.x*Math.sign(q.w),Math.abs(q.w))
      assert(angle>=-1e-5&&angle<=limit+1e-5,'Hinge bent outside limit')
    }
  }
  return yaw
})
assert(spin[0]*spin[2]<0);near(spin[1],0)
const wall=simulate(strong,{capsuleIntersect:c=>c.end.x+c.radius>=1.25})
assert(wall.travel>.5&&wall.travel<=.93)
const parked=new Group();parked.position.set(1.9,0,0)
const obstacle=simulate({...strong,obstacles:[{root:parked,radius:.85}]})
assert(obstacle.travel<1.06)
assert.equal(impact(p(),p(-1),p(.4),p(.4),.05,'car',false),null)
assert.equal(impact(p(),p(1),p(.4),p(1.4),.05,'bike',false),null)
const proxy={root:new Group(),previous:p(.6)};proxy.root.position.x=.6
assert(contactImpact(proxy,p(),p(.24),.02,'scooter'))
assert.equal(contactImpact(proxy,p(),p(.24),.02,'scooter'),null)
contactImpact(proxy,p(-2),p(-3),.02,'scooter');assert(contactImpact(proxy,p(),p(.24),.02,'scooter'))
await prepareAvatar()
const scene=new Scene(),world={capsuleIntersect:()=>null},hero=student(scene,0xfffbef,0x22475b,true)
hero.root.position.set(27,0,-50)
const incoming=impact(p(),p(),p(.9),p(.65),1/30,'walk','scooter')
assert(incoming.player&&incoming.playerMode==='scooter');near(incoming.impactSpeed,7.5)
const player=knockdown(hero,world,{x:-1,z:0},incoming.impactSpeed,1,{...incoming,mode:incoming.playerMode})
for(let n=0;n<360;n++){
  if(player.update(n/60,1/60))break
  hero.root.updateMatrixWorld(true)
  assert(hero.avatar.model.getObjectByName('Skull').matrixWorld.elements.every(Number.isFinite))
}
assert(player.peak>.2&&hero.root.position.x<26);near(hero.root.position.y,ground(hero.root.position.x,hero.root.position.z))
const state={pos:p(60,-239),quality:2,hour:8,weather:0,crowdDensity:1,trafficDensity:1,mode:'walk'}
const group=crowds(scene,world);group.update(0,1/60,state)
const walker=group.people.find(a=>a.root.visible&&!a.seat)
walker.root.position.set(27,0,-50);state.pos.set(27,0,-48)
assert(walker.knockDown(0,1,{...strong,dx:0,dz:-1}));assert(!walker.knockDown(0,1,strong))
let peak=0
for(let n=1;n<=330;n++){
  group.update(n/60,1/60,state);peak=Math.max(peak,walker.root.position.y)
  assert(walker.root.visible)
}
assert(peak>1.2&&!walker.down)
const roads=traffic(scene,world),rider=roads.people[0]
state.pos.copy(rider.root.position);roads.update(0,1/60,state)
assert(rider.knockDown(0,1,{...strong,impactSpeed:9}))
let riderHeight=0
for(let n=1;n<=450;n++){
  roads.update(n/60,1/60,state);riderHeight=Math.max(riderHeight,rider.root.position.y)
}
assert(riderHeight>.45&&!rider.down)
const report={units:'m, s, m/s',cases:rows.length,spin,faceUp:faceUp.faceUp,faceDown:!faceDown.faceUp,wall:wall.travel,obstacle:obstacle.travel,playerPeak:player.peak,walkerPeak:peak,riderPeak:riderHeight,rows}
writeFileSync(`${dir}/physics.json`,JSON.stringify(report,null,2))
console.table(rows.filter(r=>r.mode==='scooter'&&r.direction==='front'&&r.fps===60))
console.log(rows.length,'cases, fixed-step comparison, player, walker, traffic rider, wall, parked vehicle, single contact passed')
