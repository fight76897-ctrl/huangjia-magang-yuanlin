import {controlsKey,validSettings} from './settings.js'

export const backupKey='mgcollege:before-import:1'
export const fileLimit=32*1024*1024
const format='MGCollege.localStorage',version=1
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
const unsigned=n=>Number.isSafeInteger(n)&&n>=0
const isKey=k=>typeof k==='string'&&k.startsWith('smu:')
const validPair=row=>Array.isArray(row)&&row.length===2&&isKey(row[0])&&typeof row[1]==='string'
const all=(v,test)=>record(v)&&Object.values(v).every(test)
function requireSave(ok,code='invalid'){if(!ok)throw Object.assign(new Error(code),{code})}
function parseJson(raw){try{return JSON.parse(raw)}catch{requireSave(false)}}

// Raw strings are intentional: notes and Chinese names are not JSON. Unknown smu:
// extensions survive the round trip, while the game's typed stores get shape checks.
function validate(key,raw){
  const nested=()=>parseJson(raw)
  switch(key){
    case controlsKey:return validSettings(nested())
    case 'smu:encounters:v2':{
      const a=nested(),keys=new Set()
      return Array.isArray(a)&&a.every(r=>Array.isArray(r)&&r.length===2&&typeof r[0]==='string'&&!keys.has(r[0])&&
        keys.add(r[0])&&(Number.isFinite(r[1])||typeof r[1]==='boolean'))
    }
    case 'smu:commerce:v1':{
      const a=nested()
      return record(a)&&['bank','card','cash'].every(k=>unsigned(a[k]))&&unsigned(a.bank+a.card+a.cash)&&
        (a.bag===undefined||all(a.bag,unsigned))&&(a.carts===undefined||all(a.carts,c=>all(c,unsigned)))&&
        (a.history===undefined||Array.isArray(a.history)&&a.history.every(row=>record(row)&&typeof row.label==='string'&&unsigned(row.time)&&unsigned(row.amount)))
    }
    case 'smu:parking:1':case 'smu:parking:2':{
      const a=nested()
      return Array.isArray(a)&&a.every(row=>Array.isArray(row)&&row.length===4&&typeof row[0]==='string'&&row.slice(1).every(Number.isFinite))
    }
    case 'smu:gear:1':{
      const a=nested()
      return record(a)&&['owned','off','wraps','bodies','styleOwned'].every(k=>a[k]===undefined||all(a[k],v=>typeof v==='boolean'))&&
        (a.count===undefined||all(a.count,unsigned))&&(a.wrap===undefined||all(a.wrap,n=>unsigned(n)&&n<6))&&
        (a.body===undefined||typeof a.body==='string')&&(a.style===undefined||record(a.style))
    }
    case 'smu:diary:1':{
      const a=nested();return Array.isArray(a)&&a.every(p=>record(p)&&typeof p.title==='string'&&typeof p.text==='string')
    }
    case 'smu:closet:1':{
      const a=nested();return Array.isArray(a)&&a.every(v=>v===null||record(v))
    }
    case 'smu:garden:1':{
      const a=nested();return Array.isArray(a)&&a.every(v=>v===null||record(v)&&unsigned(v.seed)&&Number.isFinite(v.at)&&v.at>=0)
    }
    case 'smu:phone:1':{
      const a=nested();return record(a)&&Array.isArray(a.rows)&&a.rows.every(r=>record(r)&&typeof r.from==='string'&&typeof r.text==='string')&&
        (a.seen===undefined||Array.isArray(a.seen)&&a.seen.every(k=>typeof k==='string'))
    }
    case 'smu:orient:1':case 'smu:race:1':case 'smu:race:2':return all(nested(),v=>record(v)&&
      (v.best==null||Number.isFinite(v.best))&&(v.place==null||unsigned(v.place))&&(v.wins===undefined||unsigned(v.wins)))
    case 'smu:delivery:1':return all(nested(),unsigned)
    case 'smu:hud:1':case 'smu:environment:1':case 'smu:score:order:1':return record(nested())
    case 'smu:study:ms':return /^\d+$/.test(raw)&&unsigned(Number(raw))
    case 'smu:typing-preview':case 'smu:sound-enabled:1':return raw==='on'||raw==='off'
    default:return true
  }
}

export function readSaves(storage=localStorage){
  const entries=[]
  for(let i=0,n=storage.length;i<n;i++){
    const k=storage.key(i)
    requireSave(k!==null,'changed')
    if(isKey(k)){
      const raw=storage.getItem(k);requireSave(typeof raw==='string','changed');entries.push([k,raw])
    }
  }
  return entries.sort(([a],[b])=>a<b?-1:a>b?1:0)
}

// Accidental corruption check, not an authenticity or anti-cheat mechanism.
function checksum(entries,createdAt){
  const text=JSON.stringify([format,version,createdAt,entries]);let value=2166136261
  for(let i=0;i<text.length;i++)value=Math.imul(value^text.charCodeAt(i),16777619)
  return (value>>>0).toString(16).padStart(8,'0')
}
function encode(entries){
  const createdAt=new Date().toISOString()
  return JSON.stringify({format,version,createdAt,entries,checksum:checksum(entries,createdAt)})
}
export function exportSave(storage=localStorage){return encode(readSaves(storage))}
export function parseSave(raw,{backup=false}={}){
  requireSave(typeof raw==='string')
  requireSave(raw.length<=fileLimit&&new TextEncoder().encode(raw).length<=fileLimit,'size')
  const data=parseJson(raw.replace(/^\uFEFF/,''))
  requireSave(record(data)&&data.format===format&&Object.keys(data).length===5)
  requireSave(data.version===version,'version')
  const {createdAt,entries}=data,keys=new Set()
  requireSave(typeof createdAt==='string'&&Number.isFinite(Date.parse(createdAt))&&new Date(createdAt).toISOString()===createdAt)
  requireSave(Array.isArray(entries)&&entries.every(row=>validPair(row)&&!keys.has(row[0])&&keys.add(row[0])))
  requireSave(backup||entries.length>0,'empty')
  requireSave(checksum(entries,createdAt)===data.checksum,'checksum')
  for(const [k,v] of entries)requireSave(validate(k,v))
  return data
}
const same=(a,b)=>a.length===b.length&&a.every(([k,v],i)=>k===b[i][0]&&v===b[i][1])
function replace(storage,from,to){
  const old=new Map(from),next=new Map(to)
  // Make space by removing obsolete keys and shrinking records before any growth.
  for(const [k] of old)if(!next.has(k))storage.removeItem(k)
  for(const grow of [false,true])for(const [k,v] of next){
    const before=old.get(k)
    if(before!==v&&(before===undefined||v.length>before.length)===grow)storage.setItem(k,v)
  }
  requireSave(same(readSaves(storage),to),'write')
}
function restoreBackup(storage,previous){
  if(previous===null)storage.removeItem(backupKey)
  else storage.setItem(backupKey,previous)
}
export function planImport(raw,storage=localStorage,{backup=false}={}){
  const {entries,createdAt}=parseSave(raw,{backup})
  entries.sort(([a],[b])=>a<b?-1:a>b?1:0)
  const current=readSaves(storage),previous=storage.getItem(backupKey),old=new Map(current),next=new Map(entries)
  if(backup)requireSave(raw===previous,'changed')
  const summary=Object.freeze({createdAt,backup,count:entries.length,local:current.length,
    added:entries.filter(([k])=>!old.has(k)).length,removed:current.filter(([k])=>!next.has(k)).length,
    changed:entries.filter(([k,v])=>old.has(k)&&old.get(k)!==v).length})
  let valid=true
  function confirm(){
    requireSave(valid,'expired');valid=false
    requireSave(same(readSaves(storage),current)&&storage.getItem(backupKey)===previous,'changed')
    if(same(current,entries))return {changed:false}
    const saved=encode(current)
    try{
      storage.setItem(backupKey,saved)
      requireSave(storage.getItem(backupKey)===saved,'backup')
    }catch{
      try{if(storage.getItem(backupKey)!==previous)restoreBackup(storage,previous)}catch{}
      requireSave(false,'backup')
    }
    try{
      replace(storage,current,entries)
    }catch{
      try{replace(storage,readSaves(storage),current)}catch{requireSave(false,'recovery')}
      try{restoreBackup(storage,previous)}catch{/* The new copy still protects the restored records. */}
      requireSave(false,'rollback')
    }
    return {changed:true}
  }
  return {summary,confirm,cancel(){valid=false}}
}
