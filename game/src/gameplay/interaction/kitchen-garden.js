import {joint,part} from '../../actors/avatar/avatar-mesh.js'
import {ground} from '../../world/map/layout.js'

export const crops=[
  {name:'小白菜',seconds:45,value:12},
  {name:'胡萝卜',seconds:80,value:24},
  {name:'番茄',seconds:120,value:40}
]
const storage='smu:garden:1'
export function vegetableBeds(){
  let saved
  try{saved=JSON.parse(localStorage.getItem(storage))}catch{}
  const rows=Array.from({length:3},(_,i)=>{
    const v=saved?.[i]
    return v&&Number.isInteger(v.seed)&&crops[v.seed]&&Number.isFinite(v.at)&&v.at>=0&&v.at<=Date.now()?
      {seed:v.seed,at:v.at,watered:v.watered===true}:null
  })
  function save(){try{localStorage.setItem(storage,JSON.stringify(rows))}catch{}}
  function inspect(i,now=Date.now()){
    const row=rows[i]
    if(!row)return {stage:0}
    const crop=crops[row.seed],age=Math.max(0,now-row.at)/1000+(row.watered?crop.seconds*.4:0)
    const left=Math.max(0,Math.ceil(crop.seconds-age))
    return {...row,...crop,left,stage:left===0?3:age>=crop.seconds*.45?2:1}
  }
  function plant(i,seed,rain=false){
    if(rows[i]!==null||!Number.isInteger(seed)||!crops[seed])return false
    rows[i]={seed,at:Date.now(),watered:rain};save();return true
  }
  function water(i){
    if(!rows[i]||rows[i].watered||!inspect(i).left)return false
    rows[i].watered=true;save();return true
  }
  function harvest(i){
    const crop=inspect(i)
    if(crop.stage!==3)return null
    rows[i]=null;save();return crop
  }
  return {inspect,plant,water,harvest}
}

function produce(seed,stage,{egg,line}){
  const ripe=stage===3,tomato=seed===2,carrot=seed===1
  for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++){
    const x=j*.45,z=k*.48
    if(tomato)line(0x527531,[x,0,z],[x,.77,z],.018)
    if(carrot&&ripe)egg(0xf18a2f,x,.045,z,.106,.15,.105)
    for(let i=0;i<6;i++){
      const a=i*2.399+j+k,dx=Math.sin(a),dz=Math.cos(a),h=tomato?.24+i*.087:carrot?.21:.135
      egg([0x489647,0x76b840,0xa7ca57][i%3],x+dx*.099,h,z+dz*.099,carrot?.034:.093,tomato?.062:carrot?.198:.165,.081,[.55,a,.12,'YXZ'])
      if(tomato&&ripe&&i%2===0)egg(i===2?0xf58927:0xe9432d,x+dx*.145,h-.071,z+dz*.145,.087,.089,.087)
    }
    if(!tomato&&!carrot&&ripe)egg(0xcde377,x,.204,z,.105,.154,.108)
  }
}

export function kitchenGarden(scene,k,{x,z,name}){
  const back=z-4.1,beds=vegetableBeds()
  const plots=Array.from({length:3},(_,i)=>{
    const a=x+(i-1)*2.64,b=z-1.72,y=ground(a,b)
    const root=joint(scene,'KitchenBed'+i,a,y+.18,b)
    k.box(0x75412c,a,y+.074,b,1.65,.185,1.9)
    for(const s of [-1,1]){
      k.box(0xb87b49,a+s*.851,y+.11,b,.085,.22,2)
      k.box(0xd99d56,a,y+.11,b+s*.986,1.78,.22,.07)
      for(const r of [-1,1])k.cyl(0x845235,a+s*.86,y+.16,b+r*.968,.067,.34)
    }
    for(let n=-1;n<=1;n++)k.box(0x925c3a,a+n*.45,y+.165,b,.28,.044,1.79)
    k.wall(a,b,1.75,1.97,.4,y)
    return {x:a,z:b,root,version:''}
  })
  const y=ground(x,back)
  for(let i=-8;i<=8;i++)k.box(0xba8454,x+i*.54,y+.39,back,.112,.82,.113)
  for(const h of [.28,.59])k.box(0xdfaa72,x,y+h,back,8.95,.107,.087)
  for(const s of [-1,1])k.box(0x654438,x+s*.84,y+.89,back,.097,1.8,.095)
  k.box(0x25463e,x,y+1.48,back,2.6,.62,.09)
  k.sign(name,x,y+1.48,back+.054,2.56,.58)
  k.wall(x,back,8.94,.13,.84,y)
  let last=-Infinity
  function update(t,rain){
    if(t-last<.3)return
    last=t
    plots.forEach((p,i)=>{
      if(rain)beds.water(i)
      const crop=beds.inspect(i),{stage,seed,watered}=crop
      const version=[seed,stage,watered].join(':')
      if(p.version===version)return
      p.version=version;p.root.clear()
      if(stage){
        const mesh=part(p.root,`crop:${seed}:${stage===3}`,m=>produce(seed,stage,m))
        mesh.scale.y=stage===1?.31:stage===2?.72:1
        if(watered)part(p.root,'crop:wet',({block})=>block(0x53311f,0,.014,0,1.63,.017,1.87))
      }
    })
  }
  function offer(near,ui,state){
    plots.forEach((p,i)=>{
      const crop=beds.inspect(i)
      const label=!crop.stage?'播种':crop.stage===3?'收获'+crop.name:(crop.watered?crop.name:'浇水')+` · ${crop.left} 秒`
      near(p,2.24,label,()=>{
        if(!crop.stage)return ui.seeds(i,seed=>{
          if(beds.plant(i,seed,state.raining))ui.notice(`已种下${crops[seed].name} · ${i+1} 号菜畦`)
        })
        const ripe=beds.inspect(i)
        if(ripe.stage===3){
          if(!ui.commerce.sellHarvest(ripe))return ui.notice('现金已达上限，存款后再来收菜。')
          beds.harvest(i)
          state.memory.set('garden:count',(state.memory.get('garden:count')||0)+1)
          ui.sound?.('cash');ui.notice(`${ripe.name}已送到食堂 · 现金 +¥${ripe.value}`)
        }else if(beds.water(i))ui.notice('浇透了，成熟时间缩短了四成。')
        else ui.notice(`${crop.name}还要 ${beds.inspect(i).left} 秒成熟。`)
        last=-Infinity
      })
    })
  }
  return {offer,update,beds,plots}
}
