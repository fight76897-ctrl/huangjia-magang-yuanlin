import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import * as T from 'three'
import {prepareAvatar,student,gaitPhase,swimRootDepth} from '../../src/actors/player/people.js'
import {wardrobe} from '../../src/gameplay/dormitory/dorm.js'
import {gaitSpeeds} from '../../src/physics/movement/motion.js'
import {rollOver} from '../../src/actors/animation/stride-data.js'

const clips=await prepareAvatar()
assert.equal(await prepareAvatar(),clips)
for(const name of ['Walk','Run','Idle','Jog','Sprint','Walk Start','Walk Stop','Turn','Backward','Strafe Left',
  'Strafe Right','Jump','Land','Stairs Up','Stairs Down','Fall','Get Up','Ride','Drive','Swim','Sit'])assert.ok(clips.includes(name))
const scene=new T.Scene(),hero=student(scene,0xfffbef,0x22475b,true),{root,avatar}=hero
const {model,feet}=avatar,frame=root.getObjectByName('RiderFrame'),node=n=>model.getObjectByName(n)
const male=node('StudentM'),female=node('StudentF'),at=o=>o.getWorldPosition(new T.Vector3())
assert.ok(male.isSkinnedMesh&&female.isSkinnedMesh&&male.skeleton.bones.length>=30)
let t=0,phase=0
function update(speed,dt,options={},floor=null,lift=0){
  t+=dt
  if(!lift)phase+=gaitPhase(speed*dt,speed,!!floor)
  hero.animate(t,phase,speed,false,lift,false,false,false,floor,options)
  root.updateMatrixWorld(true)
}
function fresh(){
  hero.animate(t,0,0,false,0)
  root.position.setScalar(0);root.rotation.y=phase=0
}

const contacts=new Map(),rates={}
let drift=0,samples=0,penetration=0
const {walk,brisk,jog,run,sprint}=gaitSpeeds
for(const speed of [1.955,2.3,5.175,7.13,walk,brisk,run,sprint]){
  const cadence=60*gaitPhase(speed,speed)/Math.PI
  rates[speed]=+cadence.toFixed(2)
  // The campus is walked at 2 m/s. Short legs need quicker steps for that, not
  // longer ones: over 80 cm the pace looked like a lunge.
  assert.ok(speed<=brisk?cadence>=105&&cadence<=172:speed<6?cadence>=155&&cadence<=180:cadence<195)
  for(const fps of [30,60,120]){
    fresh();contacts.clear()
    let n=0,flight=0
    for(let i=0;i<fps*2;i++){
      root.rotation.y=3.05+.44*i/fps
      root.position.x-=speed*Math.sin(root.rotation.y)/fps
      root.position.z-=speed*Math.cos(root.rotation.y)/fps
      update(speed,1/fps,{forward:1,onStep:()=>n++})
      assert.ok(model.visible&&!frame.visible)
      for(const f of feet){
        if(!f.planted){contacts.delete(f);continue}
        // Reconstruct the stationary footprint from the actual ankle transform. The
        // shoe rolls over its rounded heel or toe, so take that travel out again.
        const roll=rollOver(f.pitch,{}),scale=model.scale.y,heading=root.rotation.y+f.yaw
        const contact=at(f.ankle);contact.y-=roll.y*scale
        contact.x-=roll.z*scale*Math.sin(heading);contact.z-=roll.z*scale*Math.cos(heading)
        assert.ok(Math.abs(contact.y)<1e-5,'Unplanted support foot')
        const prior=contacts.get(f)
        if(prior&&prior.cycle===f.cycle){
          drift=Math.max(drift,contact.distanceTo(prior.contact));samples++
        }
        contacts.set(f,{contact,cycle:f.cycle})
      }
      if(fps===30){
        const bottom=new T.Box3().setFromObject(node('SolesM'),true).min.y
        penetration=Math.max(penetration,-bottom)
        if(bottom>.005)flight++
      }
    }
    assert.ok(Math.abs(n-cadence/30)<1.1)
    if(fps===30)assert.ok(speed>brisk?flight>3:flight===0,JSON.stringify({speed,flight,penetration}))
  }
}
assert.ok(samples>250&&drift<.0001&&penetration<.002,JSON.stringify({samples,drift,penetration}))
fresh()
const active=name=>avatar.mixer.existingAction(avatar.mixer.getRoot().animations.find(c=>c.name===name))
for(const [opts,expected] of [[{forward:-1},'Backward'],[{forward:0,lateral:-1},'Strafe Left'],[{forward:0,lateral:1},'Strafe Right']]){
  fresh();update(1.7,.016,opts)
  assert.ok(active(expected).enabled)
}
fresh();root.position.y=8
update(1.7,.016,{},()=>8);assert.ok(active('Walk').enabled)
update(1.7,.016,{},(x,z)=>z<-.21?8.15:8);assert.ok(active('Stairs Up').enabled)
update(1.7,.016,{},(x,z)=>z<-.21?7.85:8);assert.ok(active('Stairs Down').enabled)
fresh();update(0,.016);assert.ok(active('Idle').enabled)
for(let i=0;i<12;i++)update(1.7,1/60)
assert.ok(active('Walk Start').enabled)
for(let i=0;i<8;i++)update(0,1/60)
assert.ok(active('Walk Stop').enabled)
root.position.y=.68;update(0,.1,{vertical:2},null,.68);assert.ok(active('Jump').enabled)
root.position.y=0;update(0,.016);update(0,.1);assert.ok(active('Land').enabled)
const face=root.getObjectByName('Portrait'),clothes=wardrobe(root,new Map())
for(const sex of [true,false]){
  face.userData.setGender(sex);clothes.wear(2);update(0,.1)
  assert.equal(female.visible,sex);assert.equal(male.visible,!sex)
  const colors=(sex?female:male).geometry.attributes.color,c=new T.Color()
  const dye=(sex?female:male).material.color
  assert.ok(Array.from({length:colors.count},(_,i)=>c.fromBufferAttribute(colors,i).multiply(dye).getHex()).filter(v=>v===0xea7866).length>350)
  root.position.y=-swimRootDepth
  for(let i=0;i<=180;i++){
    update(0,1/60,{swim:true})
    const head=at(node('Skull')),hand=at(node('RPalm'))
    assert(head.y>.075&&head.y<.26,'Head above the waterline while treading')
    assert(hand.y<.12&&hand.y>-.35,'Treading near the water surface')
    assert(active('Tread').enabled)
  }
  for(let i=0;i<100;i++){
    update(1.4,1/60,{swim:true})
    const head=at(node('Skull'))
    assert.ok(head.y>.04&&head.y<.25&&head.z<-.4)
  }
  root.position.y=0
  let palmHeight=0
  for(let i=0;i<100;i++){
    update(0,1/60,{pose:'wave'})
    if(active('Wave').enabled)palmHeight=Math.max(palmHeight,at(node('RPalm')).y)
  }
  assert(palmHeight>1.3,'Greeting raises hand to face level')
  update(0,.016,{forceRig:true});assert.ok(frame.visible&&model.visible)
  update(0,.016);assert.ok(!frame.visible&&model.visible)
  update(0,.016,{pose:'read'});assert.ok(frame.visible&&model.visible)
  hero.animate(t,0,6,true,0);assert.ok(frame.visible&&model.visible)
  assert.ok(at(root.getObjectByName('RightHand')).distanceTo(at(root.getObjectByName('RightGrip')))<1e-6)
}
const checks=[]
for(const clip of model.animations){
  assert.ok(clip.validate()&&clip.duration>0)
  const loop=['Walk','Fast Walk','Slow Walk','Idle','Jog','Run','Sprint','Ride','Swim','Tread','Wave','Stairs Up','Stairs Down','Backward','Strafe Left','Strafe Right'].includes(clip.name)
  let error=0
  for(const track of clip.tracks){
    assert.ok(track.values.every(Number.isFinite))
    if(loop){
      const a=track.values,n=track.getValueSize(),last=a.length-n
      const sign=n===4&&a[3]*a[last+3]<0?-1:1
      for(let i=0;i<n;i++)error=Math.max(error,Math.abs(a[i]-sign*a[last+i]))
    }
  }
  checks.push({name:clip.name,duration:clip.duration,tracks:clip.tracks.length,loop,endpointDelta:error})
}
for(const sex of ['M','F'])for(const a of node('Face'+sex).geometry.morphAttributes.position)assert(Math.max(...a.array.map(Math.abs))<.06)
const measured={}
for(const speed of [1,1.955,2.3,3.32,5.175,7.13,walk,brisk,jog,run,sprint]){
  fresh();const events=[]
  for(let n=0;n<60*14;n++){
    root.position.z-=speed/60
    update(speed,1/60,{onStep:side=>events.push({t,side})})
  }
  assert(events.length>16&&events.every((e,i)=>!i||events[i-1].side!==e.side))
  const spm=60*(events.length-1)/(events.at(-1).t-events[0].t)
  assert(Math.abs(spm-60*gaitPhase(speed,speed)/Math.PI)<1)
  measured[speed]={spm,count:events.length}
}
const out=process.env.MOTION_OUT||'local/test-output/motion-qa'
mkdirSync(out,{recursive:true})
writeFileSync(out+'/gait.json',JSON.stringify({checks,rates,samples,drift,penetration,measured},null,2))
console.log({clips:clips.length,rates,samples,drift,penetration,measured,openLoops:checks.filter(c=>c.endpointDelta>.001)})
