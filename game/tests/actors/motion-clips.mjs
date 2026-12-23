import * as T from 'three'
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {prepareAvatar,student,gaitPhase,swimRootDepth} from '../../src/actors/player/people.js'
import {crowdStudent} from '../../src/actors/avatar/avatar-runtime.js'
import {gaitSpeeds} from '../../src/physics/movement/motion.js'
import {knockdown} from '../../src/physics/impact/knockdown.js'
import {playerCar} from '../../src/vehicles/car/player-car.js'
import {performer,takes} from './motion-scenes.mjs'

const sha256=createHash('sha256').update(readFileSync('src/actors/assets/hero-toon.glb')).digest('hex')
const names=await prepareAvatar(),out=process.env.MOTION_OUT||'local/test-output/motion-qa'
const library=performer('A').model.animations
const coverage=Object.fromEntries(names.map(n=>[n,{}]))
let scenario=''
// Observe real interpolation in both AnimationMixer and individual IK layers.
// Counting clipAction() alone would include disabled, preloaded actions.
for(const clip of library)for(const track of clip.tracks){
  if(!/^(Pelvis|Chest)\.quaternion$/.test(track.name))continue
  const make=track.createInterpolant
  track.createInterpolant=function(...args){
    const it=make.apply(this,args),evaluate=it.evaluate
    it.evaluate=function(t){
      const hit=coverage[clip.name]
      hit[scenario]=(hit[scenario]||0)+1
      return evaluate.call(this,t)
    }
    return it
  }
}
const poses=['sit','lie','crouch','read','phone','wave','chat','call','photo','stretch','dance','stroke','drink']
for(const id of ['A','B']){
  const p=performer(id)
  for(const [name,len] of [...takes,['backward',1],['strafe',1]]){
    scenario=name;p.begin(name)
    for(let i=0;i<len*60;i++)p.step(i,60)
  }
  const hero=student(new T.Scene(),0xfffbef,0x244357,true),{root,avatar}=hero
  const at=n=>root.getObjectByName(n),model=avatar.model,car=playerCar(hero)
  at('Portrait').userData.setGender(id==='B')
  let t=0,phase=0
  function tick(speed=0,options={},lift=0){
    t+=1/60;phase+=gaitPhase(speed/60,speed)
    root.position.y=options.swim?-swimRootDepth:lift;root.position.z-=speed/60
    hero.animate(t,phase,speed,false,lift,false,false,false,null,options)
    root.updateMatrixWorld(true)
    assert(model.visible&&model===at('CampusAvatar'))
    for(const k of ['Skull','LPalm','RPalm','LAnkle','RAnkle'])assert(at(k).matrixWorld.elements.every(Number.isFinite))
  }
  for(const name of poses){
    scenario=name
    const joints=['RArm','RForearm','Chest','Spine','Pelvis'].map(at)
    const before=joints.map(joint=>joint.quaternion.clone())
    for(let i=0;i<75;i++)tick(0,{pose:name,support:{height:.46,size:1}})
    assert(joints.some((joint,i)=>joint.quaternion.angleTo(before[i])>.03),id+' inactive pose '+name)
    if(name==='read'||name==='phone')assert(at('Pose'+(name==='read'?'Book':'Phone')).visible)
    for(let i=0;i<65;i++)tick()
    assert(!at('RiderFrame').visible,'Did not return to on-foot mixer after '+name)
  }
  scenario='direction'
  for(const sign of [-1,1]){
    for(let i=0;i<30;i++){root.rotation.y+=sign*Math.PI/30;tick()}
    for(let i=0;i<25;i++)tick()
    for(let i=0;i<50;i++)tick(1.6,{forward:0,lateral:sign})
  }
  scenario='pace'
  for(const v of [.95,...Object.values(gaitSpeeds)]){
    for(let i=0;i<65;i++)tick(v)
    for(let i=0;i<40;i++)tick()
  }
  scenario='jump'
  for(let i=0;i<90;i++){
    const u=i/60
    tick(1.2,{vertical:4.85-13.55*u},Math.max(0,u*(4.85-6.775*u)))
  }
  scenario='water'
  for(let i=0;i<200;i++)tick(i<65?1.3:i<130?2.4:0,{swim:true})
  scenario='run upstairs'
  const steps=(x,z)=>.144*Math.floor(.5-z/.38)
  root.rotation.y=0
  for(let i=0;i<60;i++){
    root.position.z-=4/60;root.position.y=steps(0,root.position.z)
    hero.animate(t+=1/60,phase+=.15,4,false,0,false,false,false,steps,{})
  }
  for(const [x,z,speed,name] of [[0,1,13,'Impact Air'],[0,-1,13,'Impact Front'],[1,0,10,'Impact Side'],[0,1,5,'Fall']]){
    scenario='hit '+name;root.position.set(0,0,0)
    const hit=knockdown(hero,null,{x,z},speed,1,{floor:()=>0})
    assert.equal(hit.impactClip,name)
    for(let n=0;n<320;n++)if(hit.update(t+=1/60,1/60))break
    assert.equal(hit.recoveryClip,hit.faceUp?'Get Up':'Rise Prone')
    assert(coverage[name][scenario]>10&&coverage[hit.recoveryClip][scenario]>10)
    root.updateMatrixWorld(true)
    assert(at('Skull').matrixWorld.elements[13]>1.25)
  }
  scenario='driver'
  for(let i=0;i<60;i++){
    t+=1/60;hero.animate(t,0,0,false,0,false,false,true)
    car.update(t,5,i/12,.5*Math.sin(t));root.updateMatrixWorld(true)
  }
}
const resident=crowdStudent(),state={id:4,style:4,carry:-1,speed:0,posePhase:0,look:0,range:2}
for(const name of ['seat','riding','down']){
  scenario='crowd '+name
  for(let i=0;i<155;i++)resident.update({...state,[name]:true,fell:0,posePhase:i*.1},i/60,0xffffff,0)
}
for(const seat of [true,false]){
  scenario=seat?'seated chat':'standing chat'
  for(let i=0;i<120;i++)resident.update({...state,seat,chat:true},i/60,0xffffff,0)
  assert.equal(resident.player.clip,seat?'Seated Talk':'Talk')
}
const unused=names.filter(n=>!Object.keys(coverage[n]).length)
mkdirSync(out,{recursive:true})
writeFileSync(out+'/clips.json',JSON.stringify({sha256,coverage,poses,unused},null,2))
console.log({sha256,total:names.length,unused,poses:poses.length})
assert.equal(names.length,45);assert.deepEqual(unused,[])
assert(coverage.Wave.wave>0&&coverage.Tread.water>0)
assert(coverage.Talk.chat>0&&coverage.Talk['standing chat']>0&&coverage['Seated Talk']['seated chat']>0)
assert(coverage['Stairs Run']['run upstairs']>0&&coverage['Seated Idle']['crowd seat']>0)
