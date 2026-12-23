import {AnimationMixer,MathUtils,Quaternion,Vector3} from 'three'
import {blendStrides,matchStride,takeTime} from './stride-data.js'

const states={
  'Slow Walk':'Walk','Fast Walk':'FastWalk','Walk Start':'Walk','Walk Stop':'Stop',
  'Run Stop':'Stop','Hard Stop':'Stop','Strafe Left':'Strafe','Strafe Right':'Strafe',
  'Turn Left':'Turn','Turn Right':'Turn','Turn Around L':'Turn','Turn Around R':'Turn',
  'Get Up':'GetUp','Stairs Up':'StairsUp','Stairs Run':'StairsUp','Stairs Down':'StairsDown',Tread:'Swim',Breaststroke:'Swim',
  'Seated Idle':'Sit','Seated Talk':'Sit',Talk:'Interaction'
}

// The distance integrator supplies the gait phase. The mixer must never advance
// independently, even when several renders or a paused LOD share a timestamp.
export function clipPlayer(model,library,table=new Map()){
  const mixer=new AnimationMixer(model),actions=new Map(),active=[]
  for(const clip of library){
    if(actions.has(clip.name)||!(clip.duration>0))throw Error('Invalid animation: '+clip.name)
    const action=mixer.clipAction(clip)
    action.paused=true;action.enabled=false;action.play()
    actions.set(clip.name,action)
  }
  const pace={}
  let weight=0,state='Idle',clipName=null,clock=null
  function begin(){
    for(const action of active)action.enabled=false
    active.length=0;weight=0;clipName=null;clock=null
  }
  function sample(name,w,u){
    if(w<.00001)return
    const action=actions.get(name)
    if(!action)throw Error('Missing animation: '+name)
    action.enabled=true;action.setEffectiveWeight(w)
    action.time=MathUtils.clamp(u,0,.999999)*action.getClip().duration
    active.push(action)
    if(w>weight){weight=w;clipName=name;state=states[name]??name}
  }
  function loop(name,time,w,offset=0){
    const length=actions.get(name).getClip().duration
    sample(name,w,MathUtils.euclideanModulo(time/length+offset,1))
  }
  const idle=(time,w,offset)=>loop('Idle',time,w,offset)
  // Play gaits at a given phase, timed for a stride of this length.
  function travel(takes,phase,stride){
    clock=takeTime(matchStride(table,takes,stride,pace),phase/(2*Math.PI))
    const u=MathUtils.euclideanModulo(clock,1)
    for(const [name,w] of takes)sample(name,w,u)
  }
  function drive(action,vehicle){
    begin()
    if(vehicle==='car')state='Drive'
    else if(vehicle||action==='ride'||action==='row')state='Ride'
    else if(action==='sit')state='Sit'
    else if(action==='fall')state='Fall'
    else if(action==='getUp')state='GetUp'
    else if(action==='standUp')state='StandUp'
    else state='Interaction'
  }
  // Lay the trunk and arms of a take over the stride. The feet stay with the gait.
  const layers=new Map(),turn=new Quaternion(),place=new Vector3()
  function overlay(name,u,w){
    if(w<.001)return
    if(!layers.has(name)){
      const clip=actions.get(name).getClip()
      layers.set(name,{duration:clip.duration,parts:clip.tracks.flatMap(track=>{
        const [bone,key]=track.name.split('.')
        return /Thigh|Shin|Ankle|Toe|Hair|Pack|Hem/.test(bone)?[]:[{node:model.getObjectByName(bone),key,sampler:track.createInterpolant()}]
      })})
    }
    const {duration,parts}=layers.get(name),time=MathUtils.clamp(u,0,1)*duration
    for(const {node,key,sampler} of parts){
      const value=sampler.evaluate(time)
      if(key==='position')node.position.y=MathUtils.lerp(node.position.y,place.fromArray(value).y,w)
      else node.quaternion.slerp(turn.fromArray(value),w)
    }
  }
  function strides(out){
    blendStrides(table,active,out)
    out.clock=clock;out.warp=clock===null?1:pace.warp
    return out
  }
  return {mixer,begin,sample,loop,idle,travel,overlay,drive,strides,get state(){return state},get clip(){return clipName}}
}

// Bind timing to the identity, not the renderer slot which may be reused by a different NPC.
export function actorTiming(id,style){
  let seed=2166136261
  for(const c of `${id}/${style}`)seed=Math.imul(seed^c.charCodeAt(0),16777619)
  const fraction=(seed>>>0)/4294967296
  return {offset:fraction,breath:.94+(seed&255)*.12/255,blink:3.15+((seed>>>8)&255)*.007,
    cadence:.982+((seed>>>16)&255)*.036/255}
}
