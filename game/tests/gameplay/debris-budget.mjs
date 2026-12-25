// Direct simulation with the real Three and Cannon objects. Texture pixels are
// checked by demolition.mjs in Chrome, so only the canvas painter is stubbed.
import assert from 'node:assert/strict'
import * as T from 'three'
import {debris} from '../../src/gameplay/demolition/effects.js'

function create(group,small){
  const noop=()=>{},gradient=()=>({addColorStop:noop})
  const context={createRadialGradient:gradient,createLinearGradient:gradient,fillRect:noop,beginPath:noop,
    moveTo:noop,lineTo:noop,bezierCurveTo:noop,quadraticCurveTo:noop,fill:noop,stroke:noop,closePath:noop,translate:noop,rotate:noop}
  globalThis.document={createElement:()=>({getContext:()=>context})}
  try{return debris(group,small)}finally{delete globalThis.document}
}

for(const small of [false,true]){
  const group=new T.Group(),camera=new T.PerspectiveCamera(),point=new T.Vector3(0,6,0)
  const fx=create(group,small),mesh=name=>group.getObjectByName(name)
  const bodies=small?[28,18,10]:[60,36,20],fires=small?[5,4,3]:[10,7,4],clouds=small?[3,2,1]:[5,3,2]
  const layers=()=>['Flames','Dust','Sparks','Masonry dust'].map(name=>mesh(name).count)
  const advance=(frames,dt=.02)=>{for(let i=0;i<frames;i++)fx.update(dt,camera)}
  const batches=group.children.map(m=>m.instanceMatrix)
  function clear(){
    fx.reset()
    assert.equal(fx.tier,0);assert.equal(fx.activeBodies,0)
    assert.equal(fx.fires.length+fx.pits.length,0)
    assert(group.children.every((m,i)=>m.count===0&&m.instanceMatrix===batches[i]))
    advance(1,0);assert(group.children.every(m=>m.count===0))
  }
  function fill(){
    for(let i=0;i<70;i++){
      fx.impact(point,{road:true,power:2,id:i});fx.fracture(point,1.4)
      assert(fx.activeBodies<=bodies[fx.tier]&&fx.fires.length<=fires[fx.tier])
    }
    advance(1,0)
    const cap=mesh('Broken asphalt'),rim=mesh('Crater fragments')
    assert.equal(cap.count,32);assert.equal(rim.count,rim.instanceMatrix.count)
    cap.geometry.computeBoundingBox()
    assert(cap.geometry.boundingBox.max.y>.1&&cap.geometry.boundingBox.min.y<=0)
  }
  function full(t){
    assert.equal(fx.tier,t);assert.equal(fx.activeBodies,bodies[t]);assert.equal(fx.chunks.count,bodies[t])
    assert.equal(fx.fires.length,fires[t]);assert.equal(fx.pits.length,32)
    const chips=mesh('Facade chips')
    assert(chips.count>0&&chips.count<=Math.ceil(chips.instanceMatrix.count*bodies[t]/bodies[0]))
    assert.deepEqual(layers(),[fires[t]*[7,5,3][t],fires[t]*[6,3,1][t],fires[t]*[8,4,2][t],clouds[t]*[6,4,2][t]])
    for(const m of group.children){
      assert(m.count<=m.instanceMatrix.count)
      assert(m.instanceMatrix.array.subarray(0,16*m.count).every(Number.isFinite),m.name)
    }
  }
  assert.equal(fx.capacity,bodies[0]);assert.equal(fx.fireLimit,fires[0])
  fx.impact(point,{water:true,road:true});advance(1)
  assert.equal(fx.activeBodies+fx.fires.length+fx.pits.length,0)
  const chips=mesh('Facade chips')
  camera.position.z=150;advance(1);fx.spall(point,1,null,true);advance(1)
  assert.equal(chips.count,0)
  camera.position.z=0;advance(1);fx.spall(point,1,null,true);advance(1)
  assert(chips.count>0&&fx.activeBodies===0&&fx.fires.length===0)
  const tint=new T.Color()
  let blue=0
  for(let i=0;i<chips.count;i++){chips.getColorAt(i,tint);if(tint.b>tint.r)blue++}
  assert(blue>chips.count/2&&blue<chips.count,'expected glass mixed with plaster')
  advance(110);assert.equal(chips.count,0)
  fx.spall(point,1,null,false,true);advance(1)
  chips.getColorAt(0,tint);assert(tint.r>tint.b,'missing timber fragments')
  clear()
  fx.fracture(point);advance(1)
  assert.deepEqual(layers(),[0,0,0,6]);assert.equal(fx.fires.length,0)
  assert(fx.activeBodies>0&&fx.activeBodies<=(small?3:6))
  const cloud=mesh('Masonry dust'),before=cloud.instanceMatrix.array.slice(0,16)
  advance(8);assert.notDeepEqual(cloud.instanceMatrix.array.slice(0,16),before)
  advance(80);assert.equal(cloud.count,0);assert.equal(fx.fires.length,0)
  clear()

  // An isolated stutter must not downgrade, and the first two slow windows
  // must trim already live objects even without another impact.
  advance(1,.08);advance(16);assert.equal(fx.tier,0)
  clear();fill();full(0)
  const pool=new Set(fx.fires),pits=new Set(fx.pits)
  advance(5,.08);full(1);advance(5,.08);full(2)
  const ms=[]
  for(let i=0;i<180;i++){
    const start=performance.now()
    fx.impact(point,{power:2,wood:i%2===0});fx.fracture(point);advance(1,.08)
    ms.push(performance.now()-start)
    full(2)
  }
  camera.position.z=150;advance(1,0)
  assert.deepEqual(layers(),[fires[2],0,0,clouds[2]])
  camera.position.z=0;advance(1,0);full(2)
  advance(60);assert.equal(fx.tier,2)
  advance(20);fill();full(1)
  advance(60);assert.equal(fx.tier,1)
  advance(20);fill();full(0)
  assert(fx.fires.every(f=>pool.has(f))&&fx.pits.every(p=>pits.has(p)))

  clear();fx.impact(point,{id:'near'})
  const far=new T.Vector3(0,6,160)
  for(let i=0;i<fx.fireLimit-1;i++)fx.impact(far,{id:i})
  advance(10,.08);assert.equal(fx.tier,2)
  const near=fx.fires.find(f=>f.id==='near');assert(near)
  assert.equal(mesh('Flames').count,3+fires[2]-1)
  fx.lower('near',2);assert.equal(near.p.y,4)
  fx.collapse({id:'near',span:true});advance(1)
  assert(!fx.fires.some(f=>f.id==='near'))
  fx.impact(point,{id:'test'})
  fx.collapse({id:'test',last:point,center:point,size:new T.Vector3(16,15,12)})
  fx.fracture(point);advance(1);assert(mesh('Settled rubble').count>0&&cloud.count>0)
  assert(!fx.fires.some(f=>f.id==='test'),'floating fire after collapse')
  clear();fill();full(0)
  assert(fx.fires.every(f=>pool.has(f))&&fx.pits.every(p=>pits.has(p)))
  advance(310)
  assert.equal(fx.activeBodies+fx.chunks.count+fx.fires.length,0);assert.deepEqual(layers(),[0,0,0,0])
  const versions=group.children.map(m=>m.instanceMatrix.version)
  advance(40);assert.deepEqual(group.children.map(m=>m.instanceMatrix.version),versions)
  fill();fx.dispose();assert.equal(group.children.length+fx.activeBodies+fx.fires.length+fx.pits.length,0)
  console.log(small?'touch':'desktop','OK',{bodies,fires,stressP95ms:+ms.sort((a,b)=>a-b)[170].toFixed(3)})
}
