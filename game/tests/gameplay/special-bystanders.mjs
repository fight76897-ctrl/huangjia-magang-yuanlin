import assert from 'node:assert/strict'
import {Group,Ray,Scene,Vector3} from 'three'
import {Capsule} from 'three/addons/math/Capsule.js'
import {prepareAvatar} from '../../src/actors/avatar/avatar-runtime.js'
import {createPursuit} from '../../src/actors/npc/pursuit.js'
import {bystanders} from '../../src/gameplay/demolition/bystanders.js'
import {kit} from '../../src/shared/utils/draw.js'
import {civicObstacle,gateway,ground,stadium,walkable,wet} from '../../src/world/map/layout.js'

await prepareAvatar()
const gate=new Vector3(gateway.x,0,46)
const flat=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z)
function fixture(small,world){
  const scene=new Scene(),state=Object.freeze({pos:gate.clone(),yaw:0,quiet:true})
  const ordinary=new Group();ordinary.userData.namedId='unrelated';ordinary.position.set(0,0,37);scene.add(ordinary)
  const api=bystanders({scene,world,state,small}),group=scene.getObjectByName('DemolitionBystanders')
  assert.deepEqual(Object.keys(api).sort(),['alarm','contact','dispose','impact','reset','update'])
  const live=()=>group.children.filter(o=>o.visible)
  let t=0
  function step(n=1,dt=1/60){
    for(let i=0;i<n;i++){
      api.update(t+=dt,dt);group.updateMatrixWorld(true)
      assert(group.children.length<=(small?6:10));assert.equal(live().length,new Set(live().map(p=>p.name)).size)
    }
  }
  function checkGround(){
    for(const root of live()){
      const {x,y,z}=root.position
      assert(walkable(x,z)&&!wet(x,z)&&!civicObstacle(x,z,.31));assert.equal(y,ground(x,z))
      assert(!world?.capsuleIntersect(new Capsule(new Vector3(x,y+.36,z),new Vector3(x,y+1.38,z),.31)))
      assert(!root.userData.namedId);assert(root.getObjectByName('Pelvis').isBone)
      assert(root.scale.y>.83&&root.scale.y<1.1)
    }
  }
  function close(){
    const skeleton=group.children[0].getObjectByName('FaceM').skeleton
    skeleton.computeBoneTexture()
    api.dispose();api.dispose();api.reset();api.impact(gate,3);step()
    assert.equal(skeleton.boneTexture,null);assert.equal(group.children.length,0)
    assert.deepEqual(scene.children,[ordinary]);assert(ordinary.visible&&ordinary.position.equals(new Vector3(0,0,37)))
  }
  step(1,0)
  const actor=live()[0].position,segment=new Ray(actor.clone().add(new Vector3(0,1,1)),new Vector3(0,0,-1))
  assert.equal(api.contact(segment,.3),Infinity,'a closer wall or segment end masks the walker')
  assert(Math.abs(api.contact(segment,1)-.64)<.001,'segment missed a visible walker')
  return {api,group,state,step,live,checkGround,close}
}

for(const small of [true,false]){
  const {api,group,state,step,live,checkGround,close}=fixture(small)
  const original=live().map(p=>p.name),positions=live().map(r=>r.position.clone())
  assert.equal(original.length,small?6:10);checkGround()
  const actor=live()[0],thigh=actor.getObjectByName('LThigh'),pose=thigh.quaternion.clone()
  step(25);assert(thigh.quaternion.angleTo(pose)>.02,'stationary walk pose')
  step(35);checkGround()
  assert(live().every((r,i)=>flat(r.position,positions[i])>.6))
  const before=live().map(p=>flat(p.position,gate)),noise=gate.clone()
  api.alarm(noise);noise.z=-400;step(60);checkGround()
  const escaped=live().filter((r,i)=>flat(r.position,gate)>before[i]+2).length
  assert(escaped>=Math.ceil(original.length*.7),'alarm did not disperse walkers')
  const origin=actor.position.clone(),id=actor.name,scale=actor.scale.y,hip=actor.getObjectByName('Pelvis')
  const standing=hip.quaternion.clone(),unaffected=live().sort((a,b)=>flat(origin,b.position)-flat(origin,a.position))[0]
  assert(flat(origin,unaffected.position)>8)
  api.impact(origin.clone().setY(35),3);step(3);checkGround()
  api.impact(actor.position.clone(),2)
  let peak=0,turn=0,travel=0,shrinking=false
  for(let i=0;i<144;i++){
    if(i%18===4)api.impact(actor.position.clone(),1)
    step();if(!actor.visible)break
    const p=actor.position
    peak=Math.max(peak,p.y-ground(p.x,p.z));travel=Math.max(travel,flat(p,origin))
    turn=Math.max(turn,hip.quaternion.angleTo(standing))
    if(actor.scale.y<scale*.7)shrinking=true
    assert(p.y>=ground(p.x,p.z)-1e-5&&actor.matrixWorld.elements.every(Number.isFinite))
  }
  assert(peak>1.3&&travel>3&&turn>.5&&shrinking&&!actor.visible,JSON.stringify({peak,travel,turn,shrinking}))
  assert(unaffected.visible);step(360);assert(!live().some(r=>r.name===id))
  for(const [x,z] of [[stadium.x,stadium.z],[145,-373],[2,-499],[gateway.x,46]]){
    state.pos.set(x,ground(x,z),z);step(8)
    assert(live().length>=2,`empty area at ${x},${z}`);checkGround()
    assert(!live().some(r=>r.name===id),'retired identity returned after streaming')
  }
  api.reset();step(1,0);assert.deepEqual(live().map(r=>r.name),original);checkGround()
  api.impact(live()[0].position.clone(),3);step(24);assert(live()[0].position.y>1)
  api.reset();step(1,0);checkGround()
  const times=[]
  for(const root of live())api.impact(root.position.clone(),3)
  for(let i=0;i<150;i++){
    const start=performance.now();step();times.push(performance.now()-start)
  }
  assert.equal(live().length,0);step(120);assert.equal(live().length,0)
  console.log(small?'mobile':'desktop',{actors:group.children.length,escaped,peak,travel,turn,
    updateAndMatricesP95:times.sort((a,b)=>a-b)[Math.ceil(times.length*.95)-1]})
  close()
}

// A real collision tree separates the impact from a walker and blocks the escape path.
// The gate now has a central island. Centre the cover test on the plaza lane.
const lane=gateway.x+3.6,walls=kit(new Scene());walls.wall(lane,36,8,.35,6)
walls.wall(-.3,36,8,.35,6)
const barrier=walls.finish(),protectedGroup=fixture(true,barrier)
const person=protectedGroup.live().find(p=>Math.abs(p.position.x-lane)<2&&p.position.z>36.45&&p.position.z<40)
assert(person)
assert(barrier.rayIntersect(new Ray(new Vector3(person.position.x,.16,34),new Vector3(0,0,1))).distance<person.position.z-34)
protectedGroup.api.impact(new Vector3(person.position.x,0,34),3)
for(let i=0;i<180;i++){
  protectedGroup.step();assert(person.visible&&person.position.z>36.45);assert.equal(person.position.y,0)
}
protectedGroup.close()

// Reinforcements join after the round starts. The blast hits both exposed
// officers, but not their teammate on the other side of the wall.
for(const small of [false,true]){
  const scene=new Scene(),pursuit=createPursuit(scene,barrier)
  const state={pos:new Vector3(0,0,45),yaw:0,hour:22,mode:'walk'}
  const cast=bystanders({scene,world:barrier,state,small,pursuit})
  pursuit.update(1,1/60,state,3)
  const [a,b,c]=pursuit.guards
  for(const [g,x,z] of [[a,-1,34],[b,1,34],[c,0,37.5]]){
    g.root.position.set(x,0,z);g.root.visible=true
  }
  const line=new Ray(new Vector3(-1,1,31),new Vector3(0,0,1))
  assert(Math.abs(cast.contact(line,5)-2.64)<.01);assert.equal(cast.contact(line,2),Infinity)
  const blast=new Vector3(0,.15,34)
  cast.impact(blast,2);assert(a.down&&b.down&&!c.down)
  assert(!a.light.lamp.visible&&!b.light.lamp.visible)
  const flight=a.flight
  cast.impact(blast,2);assert.equal(flight,a.flight)
  state.flightPosition=new Vector3(0,25,35)
  for(let i=0;i<140;i++)assert(!pursuit.update(2+i/60,1/60,state,3).caught)
  assert(!a.root.visible&&!b.root.visible&&c.root.visible&&flight.peak>1.5&&a.root.scale.y===1)
  pursuit.reset();cast.dispose()
  assert(pursuit.guards.every(g=>!g.flight&&!g.down&&!g.root.visible&&!g.nav.retry))
}

let baseline
for(const hz of [30,60,120]){
  const {api,live,step,close}=fixture(true),root=live()[0],from=root.position.clone()
  api.impact(from,1);step(hz,1/hz)
  assert(root.visible&&root.position.y>.5)
  baseline??=root.position.clone();assert(root.position.distanceTo(baseline)<1e-5)
  step(hz*2,1/hz);assert(!root.visible);close()
}
console.log('Bystanders: walk, scatter, impact, cover, shrink, retirement, reset, 30/60/120 Hz and cleanup OK')
