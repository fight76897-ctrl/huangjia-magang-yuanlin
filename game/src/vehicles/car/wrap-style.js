import {carModels,carModel} from './car-models.js'

// These indices and the old vehicle packet are part of the save format.
export const wraps=[['原厂薄荷',null],['樱花粉',0xf2a0b8],['落日橙',0xf07a35],['电光蓝',0x2f7df0],['磨砂黑',0x2a2d35],['香槟金',0xd8b36a]]
export const wrapPrice=120
const item=(id,name,price=0,level=1)=>({id,name,price,level})
export const wrapCatalog={
  body:carModels.map(({id,name,price})=>item(id,name,price)),
  preset:wraps.map(([name,color],id)=>({...item(id,name,id?wrapPrice:0),color:color??0x25b8a0})),
  color:item('custom','自选车色',240),
  finish:[item('gloss','亮面'),item('matte','哑光',180),item('metal','金属',380,5),item('chrome','电镀',680,12),item('chameleon','变色龙',980,18)],
  decal:[item('none','无拉花'),item('pulse','心电折线',160),item('prism','棱光切面',200),item('lanes','双轨竞速',180)],
  rim:[item('stock','原厂轮毂'),item('star','五星轮毂',220),item('split','双叉轮毂',280),item('turbine','涡扇轮毂',360),item('disc','环孔轮毂',320)],
  glow:item('glow','车底氛围灯',360)
}
export const defaultStyle=Object.freeze({body:'mini',preset:0,color:null,finish:'gloss',decal:'none',rim:'stock',glow:null})
const options=['finish','decal','rim']
const rgb=v=>typeof v==='string'&&/^#[\da-f]{6}$/i.test(v)?v.toLowerCase():null
const choice=(key,value)=>wrapCatalog[key].find(o=>o.id===value)??wrapCatalog[key][0]
export function normalizeStyle(input){
  const s={body:carModel(input?.body).id,preset:choice('preset',input?.preset).id,color:rgb(input?.color),glow:rgb(input?.glow)}
  for(const k of options)s[k]=choice(k,input?.[k]).id
  const same=s.color&&wrapCatalog.preset.find(p=>p.color===parseInt(s.color.slice(1),16))
  if(same){s.color=null;s.preset=same.id}
  return s
}
export const wrapColor=s=>s.color?parseInt(s.color.slice(1),16):wrapCatalog.preset[s.preset].color
export const advancedStyle=s=>!!(s.color||s.glow||options.some(k=>s[k]!==defaultStyle[k]))
export const styleKeys=['custom',...options.flatMap(k=>wrapCatalog[k].slice(1).map(o=>k+':'+o.id))]

// Only new purchases take part in the price and reputation check. Preview is pure.
export function quoteStyle(data,draft,reputation=1){
  const style=normalizeStyle({...data.style,...draft}),items=[]
  const rank=Number.isFinite(reputation)?Math.min(20,Math.max(1,Math.floor(reputation))):1
  function need(key,part,owned){
    if(part.price&&!owned)items.push({...part,key})
  }
  need('body',choice('body',style.body),data.bodies?.[style.body]===true||style.body===data.body)
  if(style.color){
    // A hidden preset must never buy or change a second colour behind the picker.
    style.preset=choice('preset',data.wrap?.car).id
    need('custom',wrapCatalog.color,data.styleOwned?.custom===true)
  }else need('preset',choice('preset',style.preset),data.wraps?.[style.preset]===true||style.preset===data.wrap?.car)
  for(const k of options){
    const key=k+':'+style[k]
    need(key,choice(k,style[k]),data.styleOwned?.[key]===true)
  }
  if(style.glow)need('glow',wrapCatalog.glow,data.owned?.glow===true)
  const level=Math.max(1,...items.map(i=>i.level))
  return {style,items,price:items.reduce((sum,i)=>sum+i.price,0),level,locked:rank<level}
}

// cw is independent of the eight legacy ve values. -1 distinguishes black from unset.
export function packWrap(input){
  const s=normalizeStyle(input)
  if(!advancedStyle(s))return null
  const tint=v=>v?parseInt(v.slice(1),16):-1
  return [tint(s.color),...options.map(k=>wrapCatalog[k].findIndex(o=>o.id===s[k])),tint(s.glow)]
}
export function unpackWrap(wire){
  if(!Array.isArray(wire)||wire.length!==5||!wire.every(Number.isInteger))return null
  const [color,f,d,r,glow]=wire
  if([color,glow].some(n=>n< -1||n>0xffffff)||!wrapCatalog.finish[f]||!wrapCatalog.decal[d]||!wrapCatalog.rim[r])return null
  const hex=n=>n<0?null:'#'+n.toString(16).padStart(6,'0')
  return {color:hex(color),finish:wrapCatalog.finish[f].id,decal:wrapCatalog.decal[d].id,rim:wrapCatalog.rim[r].id,glow:hex(glow)}
}
