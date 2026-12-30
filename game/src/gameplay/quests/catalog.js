import zhou from '../../narrative/quests/zhou-yuan.json' with {type:'json'}
import su from '../../narrative/quests/su-qing.json' with {type:'json'}
import liang from '../../narrative/quests/liang-jiawen.json' with {type:'json'}
import huang from '../../narrative/quests/huang-zixuan.json' with {type:'json'}
import qiu from '../../narrative/quests/xiaoqiu.json' with {type:'json'}
import fei from '../../narrative/quests/afei.json' with {type:'json'}

export const chains=[zhou,su,liang,huang,qiu,fei]
export const inHours=(hour,[from,to])=>from<to?hour>=from&&hour<to:hour>=from||hour<to
export const clock=h=>String(h).padStart(2,'0')+':00'
export const hoursText=([from,to])=>`${clock(from)} 至${from>to?'次日 ':''}${clock(to)}`
export const kindNames={find:'找物',quiz:'答题',delivery:'送餐',photo:'拍照',race:'竞速',ball:'罚球'}
export const shots={libraryDoor:{at:'library',name:'图书馆正门'},bridge:{at:'bridgeHead',name:'得月桥桥面'},straight:{at:'field',name:'田径场西直道'}}

export function validateChains(data,{profiles,stops,cards,races,dishes,kitchens,colors,wraps}){
  const ids=new Set(),tints=new Set(wraps.map(w=>w[1])),kinds=new Set()
  const text=s=>typeof s==='string'&&s.trim().length>0&&!/[<>]/.test(s)
  const check=(ok,message)=>{if(!ok)throw Error('Character quest: '+message)}
  check(data.length===6,'expected six characters')
  for(const q of data){
    const {id,name,episodes,gift}=q,profile=profiles.find(p=>p.id===id)
    check(profile&&profile.name===name&&!['lin-zhixia','chen-yuhang','wang'].includes(id)&&!ids.has(id),id+' invalid character')
    ids.add(id)
    check(text(q.title)&&episodes?.length===3,id+' three episodes required')
    const color=parseInt(gift?.color?.slice(1),16)
    check(text(gift?.name)&&/^#[\da-f]{6}$/i.test(gift.color)&&!tints.has(color),id+' duplicate or invalid wrap')
    tints.add(color)
    const look=gift.outfit
    if(look)check(text(look.name)&&[1,2,3,4,6,7].includes(look.layer)&&colors.includes(parseInt(look.tint.slice(1),16)),id+' invalid outfit')
    episodes.forEach(({title,requires,steps,dialogue,reward},i)=>{
      const where=id+' #'+(i+1),{affinity,level,hours}=requires
      check(affinity===[0,40,80][i]&&Number.isInteger(level)&&level>=1&&level<=20,where+' prerequisites')
      check(hours?.length===2&&hours[0]!==hours[1]&&hours.every(h=>Number.isInteger(h)&&h>=0&&h<24),where+' hours')
      const shifts=hours[0]<hours[1]?[hours]:[[hours[0],24],[0,hours[1]]]
      check(profile.day.some(([h,stop],n)=>stop&&shifts.some(([a,b])=>Math.max(a,h)<Math.min(b,profile.day[n+1]?.[0]??24))),where+' no shift during window')
      check(text(title)&&text(dialogue?.start)&&text(dialogue?.end),where+' dialogue')
      check([reward.coins,reward.affinity].every(n=>Number.isSafeInteger(n)&&n>0)&&!!reward.gift===(i===2),where+' reward')
      check(Array.isArray(steps)&&steps.length,where+' steps')
      for(const s of steps){
        check(Object.hasOwn(kindNames,s.kind),where+' unknown step')
        kinds.add(s.kind)
        if(s.kind!=='delivery')check(s.at==='bridgeHead'||Object.hasOwn(stops,s.at),where+' unknown location')
        if(s.kind==='find')check(text(s.item)&&['paper','case'].includes(s.shape),where+' item')
        if(s.kind==='photo')check(shots[s.subject]?.at===s.at,where+' framing')
        if(s.kind==='quiz')check(cards.some(c=>c.id===s.question),where+' missing card')
        if(s.kind==='delivery')check(kitchens.includes(s.kitchen)&&Number.isInteger(s.site)&&s.site!==s.kitchen&&text(s.recipient)&&dishes.some(d=>d[0]===s.dish),where+' order')
        if(s.kind==='race')check(races.some(r=>r.id===s.race&&!r.night),where+' race')
        if(s.kind==='ball')check(s.at==='arena'&&Number.isInteger(s.hits)&&s.hits>0&&s.hits<=5,where+' free throws')
      }
    })
  }
  check(kinds.size===Object.keys(kindNames).length,'missing activity')
  return true
}
