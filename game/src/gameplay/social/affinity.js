// Import legacy counters only once. Zero is a real saved score.
const points={hello:2,chat:3,walk:5,photo:8}
const limit=n=>Number.isFinite(n)?Math.min(100,Math.max(0,Math.trunc(n))):0
const key=id=>`named:${id}:affinity`

export function affinity(memory,id){
  const saved=memory.get(key(id))
  if(Number.isFinite(saved)){
    const value=limit(saved)
    if(value!==saved)memory.set(key(id),value)
    return value
  }
  let total=0
  for(const [action,weight] of Object.entries(points))total+=limit(memory.get(`named:${id}:${action}`))*weight
  const value=limit(total)
  memory.set(key(id),value)
  return value
}

export function changeAffinity(memory,id,delta,progress){
  const before=affinity(memory,id),after=limit(before+(Number.isFinite(delta)?delta:0))
  if(after!==before)memory.set(key(id),after)
  for(const threshold of [10,40,80]){
    const stamp=`named:${id}:rep:${threshold}`
    if(progress&&before<threshold&&after>=threshold&&!memory.get(stamp)){
      memory.set(stamp,true);progress.award('affinity',{id})
    }
  }
  return after-before
}

export const friendship=value=>value>=80?'死党':value>=40?'朋友':value>=10?'认识':'陌生'

export function recordAction(memory,id,action,progress){
  const counter=`named:${id}:${action}`
  // Migration must run before incrementing the very first action.
  if(points[action])changeAffinity(memory,id,points[action],progress)
  memory.set(counter,(memory.get(counter)||0)+1)
}
