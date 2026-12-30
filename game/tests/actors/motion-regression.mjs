import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import * as T from 'three'
import {prepareAvatar} from '../../src/actors/player/people.js'
import {rollOver} from '../../src/actors/animation/stride-data.js'
import {controller,gaitSpeeds,speeds,gaitBlend} from '../../src/physics/movement/motion.js'
import {performer,takes} from './motion-scenes.mjs'
import {meshProbe} from './motion-mesh.mjs'
import {impact} from '../../src/physics/collision/life.js'

const out=process.env.MOTION_OUT||'local/test-output/motion-qa'
mkdirSync(out,{recursive:true})
const hash=()=>createHash('sha256').update(readFileSync('src/actors/assets/hero-toon.glb')).digest('hex')
const report={sha256:hash(),unit:'mm',rows:[],controls:[],clips:await prepareAvatar()}
const errors=[]
const check=(v,reason)=>{if(!v)errors.push(reason)}
const previous={walk:[1.955,2.30],run:[5.175,7.13],bike:[5.865,10.35],board:[3.91,7.82],
  scooter:[7.82,12.995],car:[10.35,18.4],boat:[2.30,4.60],swim:[1.426,2.415]}
for(const [mode,[cruise,max]] of Object.entries(previous)){
  for(const ratio of [speeds[mode].cruise/cruise,speeds[mode].max/max])assert(ratio>=1.03&&ratio<=1.05)
  for(const fps of [30,60,120]){
    const velocity=new T.Vector3(),motion=controller(velocity),dt=1/fps
    let heading=0
    const go=input=>{
      const result=motion.advance({mode:mode==='run'?'walk':mode,x:0,z:-1,yaw:0,heading,boost:mode==='run',...input},dt)
      heading+=result.rotation
      assert(Number.isFinite(heading+result.steering+result.speed))
      return result
    }
    for(let n=0;n<fps;n++)go()
    if(mode==='run'||mode==='walk')assert(Math.abs(velocity.length()-speeds[mode].cruise)<1e-6)
    for(let n=0;n<5*fps;n++)go(mode==='walk'?{brisk:true}:{boost:true})
    assert(Math.abs(velocity.length()-speeds[mode].max)<1e-6)
    const max=velocity.length()
    if(!['boat','swim','walk'].includes(mode)){
      const from=new T.Vector3(0,0,max*dt*.5),to=from.clone().negate(),pedestrian=new T.Vector3()
      const strike=impact(from,to,pedestrian,pedestrian,dt,mode!=='run',false,mode==='car')
      assert(strike?.other&&strike.force>3.5,mode+' crossed pedestrian without impact')
      pedestrian.x=2
      assert.equal(impact(from,to,pedestrian,pedestrian,dt,mode!=='run',false,mode==='car'),null)
    }
    let brakeDistance=0,frames=0
    while(velocity.length()>.001&&frames++<fps*4){go({z:0,brake:true});brakeDistance+=velocity.length()*dt}
    assert(velocity.length()<.001)
    report.controls.push({mode,fps,max,brakeDistanceM:brakeDistance,seconds:frames*dt})
  }
}
assert.equal(gaitBlend(gaitSpeeds.walk).fast,0);assert.equal(gaitBlend(gaitSpeeds.run).run,1)
const expectedClips=[
  'Backward','Breaststroke','Crouch','Dismount','Drive','Fall','Fast Walk','Get Up','Hard Stop','Idle',
  'Impact Air','Impact Front','Impact Side','Jog','Jump','Land','Lie','Mount','Ride','Rise Prone','Run',
  'Run Stop','Seated Idle','Seated Talk','Sit','Slow Walk','Sprint','Sprint Start','Stairs Down','Stairs Run',
  'Stairs Up','Strafe Left','Strafe Right','Swim','Talk','Tread','Turn','Turn Around L','Turn Around R',
  'Turn Left','Turn Right','Walk','Walk Start','Walk Stop','Wave'
]
assert.equal(report.clips.length,45)
assert.deepEqual([...report.clips].sort(),expectedClips,'Unexpected campus animation library')

// A shoe rolls from heel to toe. Reconstruct the stationary footprint from the
// rendered ankle, not the IK target, and retain the raw moving tread measurement.
function supportProbe(model,mesh,row){
  const tread={samples:0,drift:0,penetration:0,contactHeight:0},locks=new Map()
  const ankle=new T.Vector3(),offset=new T.Vector3(),basis=new T.Quaternion(),rotation=new T.Quaternion(),pad={}
  const matrix=new T.Matrix4(),bone=new T.Quaternion()
  return (floor,feet)=>{
    mesh.ground(tread,floor,feet)
    row.penetration=tread.penetration;row.contactHeight=tread.contactHeight;row.treadTravel=tread.drift
    if(!feet){locks.clear();return}
    for(const foot of feet){
      if(!foot.planted){locks.delete(foot);continue}
      basis.setFromRotationMatrix(matrix.extractRotation(model.matrixWorld)).multiply(foot.ground)
      bone.setFromRotationMatrix(matrix.extractRotation(foot.ankle.matrixWorld))
      rotation.copy(basis).invert().multiply(bone).multiply(foot.flat)
      const roll=2*Math.atan2(rotation.x,rotation.w)
      rollOver(Math.atan2(Math.sin(roll),Math.cos(roll)),pad)
      offset.set(0,pad.y,pad.z).applyQuaternion(basis).multiplyScalar(model.matrixWorld.getMaxScaleOnAxis())
      ankle.setFromMatrixPosition(foot.ankle.matrixWorld).sub(offset)
      const prior=locks.get(foot)
      if(prior&&prior.cycle===foot.cycle){
        row.samples++;row.drift=Math.max(row.drift,prior.point.distanceTo(ankle)*1000)
      }else locks.set(foot,{point:ankle.clone(),cycle:foot.cycle})
    }
    assert.equal(row.samples,tread.samples,'Lost a support sample')
  }
}
const extra=['backward','strafe','brisk','jog','run','sprint'].map(key=>[key,1.8])
for(const id of ['A','B','NPC']){
  const actor=performer(id)
  for(const fps of [30,60,120])for(const [name,len] of [...takes,...extra]){
    actor.begin(name)
    const mesh=meshProbe(actor.model),label=`${id}/${fps}/${name}`
    const row={id,fps,name,soles:mesh.soles,arms:mesh.arms,frames:Math.round(len*fps),samples:0,drift:0,penetration:0,contactHeight:0}
    const reference=actor.model,ground=supportProbe(reference,mesh,row)
    let minHead=10,lastHead=0,lastPhase,coast=0,brake=0,entry=0,exit=0
    for(let i=0;i<row.frames;i++){
      const p=actor.step(i,fps)
      assert(reference===p.at('CampusAvatar')&&reference.visible)
      const head=p.at('Skull').matrixWorld.elements[13]-p.pos.y
      if(p.fall&&row.handoff===undefined)row.handoff=Math.abs(head-lastHead)*1000
      assert(Number.isFinite(head));minHead=Math.min(minHead,head);lastHead=head
      ground(p.floor,p.riding||p.fall||p.transfer?null:p.actor.feet)
      if(name==='cycle'){
        if(p.transfer){if(p.transfer.entering)entry++;else exit++}
        if(p.riding&&!p.transfer&&p.v>.81){
          mesh.handlebars(row,p.root,'bike')
          if(!p.throttle){assert.equal(p.phase,lastPhase);if(p.braking)brake++;else coast++}
          const l=p.at('LeftPedal'),r=p.at('RightPedal')
          assert(l.position.y===-r.position.y&&l.position.y!==0)
        }
        lastPhase=p.phase
      }
    }
    if(name==='impact'){
      Object.assign(row,{minHead,lastHead,travel:actor.fall.travel,peak:actor.fall.peak})
      check(minHead<.85&&lastHead>1.32&&actor.fall.travel>.2,label+' recovery')
      check(row.handoff<10,label+' impact handoff')
    }else if(name==='cycle'){
      Object.assign(row,{coast,brake,entry,exit})
      check(coast&&brake&&entry&&exit&&row.grips>fps&&row.wraps===row.grips&&row.palm<5&&row.digits<5&&row.pad<5,label+' bike contact')
    }else check(row.samples>2,label+' missing support samples')
    // These flat-footed takes must also keep the actual tread vertex fixed.
    if(['up','down','pivot'].includes(name))check(row.treadTravel<.1,label+' tread drift')
    check(row.penetration<2&&row.drift<.1&&row.contactHeight<2,label+' ground')
    report.rows.push(row)
  }
}
assert.equal(hash(),report.sha256,'GLB changed during the run')
report.errors=errors
writeFileSync(out+'/regression-C.json',JSON.stringify(report,null,2))
console.table([...takes,...extra].map(([name])=>{
  const rows=report.rows.filter(r=>r.name===name)
  const max=k=>+Math.max(...rows.map(r=>r[k]||0)).toFixed(5)
  return {name,samples:rows.reduce((n,r)=>n+r.samples,0),drift:max('drift'),penetration:max('penetration'),height:max('contactHeight'),palm:max('palm'),digits:max('digits'),pad:max('pad')}
}))
console.log(report.sha256,report.rows.length,'cases',errors)
assert.equal(errors.length,0)
