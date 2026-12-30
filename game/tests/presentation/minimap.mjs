import assert from 'node:assert/strict'
import {test} from 'node:test'
import {atlasPoint,miniView,plan,worldAt} from '../../src/presentation/ui/map-projection.js'

const near=(a,b)=>assert(Math.abs(a-b)<1e-8,`${a} != ${b}`)
const pos={x:84,z:-325}
test('world origin, scale and all four camera headings',()=>{
  for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2,.74]){
    const {project}=miniView(pos,yaw,2)
    const forward=project({x:pos.x+10*Math.sin(yaw),z:pos.z-10*Math.cos(yaw)})
    const right=project({x:pos.x+5*Math.cos(yaw),z:pos.z+5*Math.sin(yaw)})
    near(forward.x,0);near(forward.y,-20);near(right.x,10);near(right.y,0)
    const center=project(pos,70)
    near(center.x,0);near(center.y,0);assert(!center.edge)
  }
})
test('edge clipping preserves the bearing, even behind the camera',()=>{
  for(const yaw of [0,Math.PI/2,1.72,-2.2]){
    const {project}=miniView(pos,yaw,.5)
    const far={x:pos.x+240,z:pos.z-180},full=project(far),pin=project(far,50)
    assert(pin.edge);near(Math.hypot(pin.x,pin.y),50)
    near(pin.x,full.x/3);near(pin.y,full.y/3)
  }
  const {project}=miniView(pos,0,1)
  assert.deepEqual(project({x:pos.x-3,z:pos.z+4},5),{x:-3,y:4,edge:false})
  assert.deepEqual(project({x:pos.x,z:pos.z+24},5),{x:0,y:5,edge:true})
})
test('full map taps invert the north-up atlas at every viewport size',()=>{
  assert.deepEqual(worldAt(0,0),{x:870,z:86})
  assert.deepEqual(worldAt(1,1),{x:-530,z:-974})
  for(const point of [pos,{x:-210.56,z:-592.1},{x:0,z:0}]){
    const [u,v]=atlasPoint(point.x,point.z),p=worldAt(u/plan.width,v/plan.height)
    near(p.x,point.x);near(p.z,point.z)
  }
})
