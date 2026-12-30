import lin from './lin-zhixia.json' with {type:'json'}
import chen from './chen-yuhang.json' with {type:'json'}
import wang from './wang.json' with {type:'json'}
import {affinity,changeAffinity} from '../../gameplay/social/affinity.js'

export const dialogues=new Map([lin,chen,wang].map(story=>[story.id,story]))

export function allowed(when,{hour,weather,raining,memory},id){
  if(!when)return true
  if(when.hours){
    const [from,to]=when.hours
    if(!(from<to?hour>=from&&hour<to:hour>=from||hour<to))return false
  }
  if(when.weather&&!when.weather.includes(weather))return false
  if(when.raining!==undefined&&when.raining!==!!raining)return false
  if(when.flag&&!memory.get(when.flag)||when.unless&&memory.get(when.unless))return false
  return when.affinity==null||affinity(memory,id)>=when.affinity
}

// Only the dialogue's own flags are writable. Story and mission flags are inputs.
export function conversation(id,state,earn){
  const story=dialogues.get(id)
  if(!story)return null
  const {memory}=state
  let at=story.start
  const node=()=>story.nodes[at]
  const text=()=>at===story.start?(story.recall?.find(r=>memory.get(`named:${id}:story:${r.flag}`))?.text??node().text):node().text
  const choices=()=>node().choices?.filter(c=>allowed(c.when,state,id))??[]
  function select(choice){
    if(!choices().includes(choice)||!Object.hasOwn(story.nodes,choice.to))return null
    let gained=0,coins=0
    const effect=choice.effect
    if(effect){
      const flag=`named:${id}:story:${effect.flag??choice.to}`
      if(!memory.get(flag)){
        coins=effect.coins??0
        if(coins&&!earn?.(story.title,coins))return {error:'奖励暂时无法入账，稍后再试。'}
        gained=changeAffinity(memory,id,effect.affinity??0,state.progress)
        memory.set(flag,true)
      }
    }
    at=choice.to
    return {gained,coins}
  }
  return {title:story.title,node,text,choices,select}
}
