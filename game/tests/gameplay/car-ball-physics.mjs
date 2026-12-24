import assert from 'node:assert/strict'
import {HALF,WIDE,DEPTH,GOAL,BALL,dirU,dirV,world,local,matchBall} from '../../src/gameplay/party/games/car-ball-physics.js'
import {trackLocal,trackEdge} from '../../src/world/map/layout.js'

assert(HALF>=40&&WIDE>=22)
for(const end of [-1,1])for(const side of [-1,1]){
  const at=world(end*(HALF+DEPTH),side*WIDE)
  const [x,z]=trackLocal(at.x,at.z)
  assert(Math.abs(x)<trackEdge(z,36.5))
  assert(Math.abs(local(at.x,at.z).u-end*(HALF+DEPTH))<1e-6)
}
const speed=18
function shot(fps,flip){
  const sim=matchBall(),p=sim.position
  const car={alive:true,ground:!flip,flag:Number(flip),pos:{...world(-2.28,0),y:flip?.6:0},
    yaw:Math.atan2(-dirU.x,-dirU.z),data:{vx:dirU.x*speed,vz:dirU.z*speed}}
  let peak=0,kicks=0
  for(let i=0;i<fps*2;i++){
    const goal=sim.advance(1/fps,[car],()=>kicks++)
    assert.equal(goal,null)
    assert(p.y>BALL-.08&&Number.isFinite(p.x+p.z))
    peak=Math.max(p.y-BALL,peak)
  }
  assert.equal(kicks,1)
  assert(Math.abs(p.y-BALL)<.005)
  assert(flip?peak>.7&&peak<1.3:peak<.05)
  return {peak,distance:local(p.x,p.z).u}
}
for(const flip of [false,true]){
  const reference=shot(120,flip)
  for(const fps of [30,60,90,144]){
    const sample=shot(fps,flip)
    assert(Math.abs(sample.peak-reference.peak)<.01)
    assert(Math.abs(sample.distance-reference.distance)<.02)
  }
  console.log(flip?'Flip':'Bumper',reference)
}
for(const end of [-1,1]){
  const sim=matchBall(),p=sim.position,v=sim.velocity
  for(const [width,y,expected] of [[0,BALL,end>0?0:1],[GOAL+2,BALL,null],[0,4,null]]){
    sim.reset();const at=world(end*(HALF-2),width)
    p.set(at.x,y,at.z);v.set(dirU.x*end*20,0,dirU.z*end*20)
    let goal=null
    for(let i=0;i<24&&goal==null;i++)goal=sim.advance(1/60)
    assert.equal(goal,expected)
    if(expected==null)assert((v.x*dirU.x+v.z*dirU.z)*end<0)
  }
  sim.reset();v.set(dirV.x*end*22,0,dirV.z*end*22)
  for(let i=0;i<600;i++){
    assert.equal(sim.advance(1/60),null)
    assert(Math.abs(local(p.x,p.z).v)<=WIDE-BALL+1e-5)
  }
  assert(v.length()<.001)
}
console.log('Both goals, crossbar, side walls, rolling stop and frame rates passed')
