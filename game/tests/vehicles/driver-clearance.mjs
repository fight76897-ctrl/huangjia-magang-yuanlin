import assert from 'node:assert/strict'
import {Scene,Vector3} from 'three'
import {crowds as baseline} from '../../src/actors/npc/crowds.js'
import {ground} from '../../src/world/map/layout.js'
import {contactImpact} from '../../src/physics/collision/life.js'
import {vehicleHull} from '../../src/physics/collision/vehicle-hull.js'
import {readFileSync} from 'node:fs'
// Use the same walkers and simulation for both arms. The control disables only the extra reaction time.
const url=new URL('../../src/actors/npc/crowds.js',import.meta.url)
const source=readFileSync(url,'utf8').replace(/from '([^']+)'/g,(_,id)=>"from '"+(id.startsWith('.')?new URL(id,url).href:import.meta.resolve(id))+"'")
  .replace(/import \{([^}]*?)vehicleThreat([^}]*)\} from /,"import {$1vehicleThreat as standardThreat$2} from ")
const testSource=source+"\nfunction vehicleThreat(p,h,a){return standardThreat(p,h,a,false)}"
const {crowds:original}=await import('data:text/javascript;base64,'+Buffer.from(testSource).toString('base64'))
const updated=baseline
// Same fixed route, original crowd population and swept hull. Count contacts without
// applying their impulses: a hit in one arm must not change the speed of its car.
function trial(make,{x,z,heading,hour,speed,hz}){
  const scene=new Scene(),group=make(scene,null),dt=1/hz,vel=new Vector3(Math.sin(heading)*speed,0,-Math.cos(heading)*speed)
  const pos=new Vector3(x,ground(x,z),z),from=pos.clone(),hull=vehicleHull()
  const state={pos,hull,hour,yaw:heading,mode:'car',weather:0,crowdDensity:1.8,quality:3}
  let t=0,contacts=0,seen=0
  for(let i=0;i<hz;i++)group.update(t+=dt,dt,state)
  const initial=group.people.filter(p=>p.root.visible).map(p=>[p.id,p.root.position.x,p.root.position.z])
  for(let n=0;n<Math.round(64/speed*hz);n++){
    hull.set('car',pos,heading,vel,null,dt)
    group.update(t+=dt,dt,state);from.copy(pos);pos.addScaledVector(vel,dt);pos.y=ground(pos.x,pos.z)
    hull.set('car',pos,heading,vel,null)
    for(const actor of group.people)if(actor.root.visible){
      seen++;if(contactImpact(actor,from,pos,dt,'car',null,hull))contacts++
    }
  }
  return {initial,contacts,seen}
}
const routes=[
  [22,-241,0],[29.6,-241,0],[22,-305,Math.PI],[29.6,-305,Math.PI],
  [28,-239,Math.PI/2],[92,-239,-Math.PI/2],
  // Include both outer tracks of the avenue and the crosswalks at the two teaching blocks.
  ...[21,23,25,27,28,30].flatMap(x=>[[x,-241,0],[x,-305,Math.PI]]),
  ...[-242,-240,-238,-236,-234].flatMap(z=>[[28,z,Math.PI/2],[92,z,-Math.PI/2]]),
  ...[-304,-306,-308,-310].flatMap(z=>[[-128,z,Math.PI/2],[-64,z,-Math.PI/2]])
]
let before=0,after=0,cases=0,initial=0
for(const hour of [9+51/60,11+41/60,16+31/60,18+31/60]){
  let old=0,next=0
  for(const [x,z,heading] of routes)for(const [speed,hz] of [[16,30],[19,60]]){
    const config={x,z,heading,hour,speed,hz},a=trial(original,config),b=trial(updated,config)
    assert.deepEqual(b.initial,a.initial);assert(a.initial.length>0&&a.seen>0&&b.seen>0)
    initial+=a.initial.length;old+=a.contacts;next+=b.contacts;cases++
  }
  console.log('Class break',Math.round(60*hour),'minutes:',old,'->',next)
  assert(next<=old,'higher contacts for class break '+hour);before+=old;after+=next
}
assert(before>0&&after<before,'nontrivial contact reduction required')
console.log({cases,initial,before,after})
