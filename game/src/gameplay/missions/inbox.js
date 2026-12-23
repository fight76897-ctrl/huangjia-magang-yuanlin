// Messages on the player's phone. Text is plain, actions are names the phone knows.
const key='smu:phone:1',limit=40
export function inbox(storage){
  let rows=[],seen=new Set()
  try{
    storage??=localStorage
    const saved=JSON.parse(storage.getItem(key))
    if(Array.isArray(saved?.rows))rows=saved.rows.filter(m=>typeof m?.from==='string'&&typeof m.text==='string').slice(0,limit)
      .map(({from,text,icon,at,read,action,label})=>({from,text,icon,at:Number(at)||0,read:!!read,action,label}))
    if(Array.isArray(saved?.seen))seen=new Set(saved.seen.filter(s=>typeof s==='string'))
  }catch{}
  const watchers=new Set()
  function save(){
    try{storage?.setItem(key,JSON.stringify({rows,seen:[...seen]}))}catch{}
    for(const fn of watchers)fn()
  }
  return {get rows(){return rows},get unread(){return rows.reduce((n,m)=>n+!m.read,0)},
    // once: a message with this id is delivered a single time per save
    push(message,once){
      if(once){if(seen.has(once))return null;seen.add(once)}
      const m={icon:'MessageCircle',at:Date.now(),read:false,...message}
      rows=[m,...rows.filter(r=>!(r.from===m.from&&r.text===m.text))].slice(0,limit);save();return m
    },
    had:id=>seen.has(id),
    read(m){if(m&&!m.read){m.read=true;save()}},
    readAll(){for(const m of rows)m.read=true;save()},
    settle(action){for(const m of rows)if(m.action===action)m.action=null;save()},
    watch(fn){watchers.add(fn)}}
}
