import assert from 'node:assert/strict'
import {gearStore,wraps,wrapPrice} from '../../src/gameplay/missions/props.js'
import {carModels} from '../../src/vehicles/car/car-models.js'
import {defaultStyle,normalizeStyle,wrapCatalog,quoteStyle,packWrap,unpackWrap,wrapColor} from '../../src/vehicles/car/wrap-style.js'

const key='smu:gear:1',saved=new Map(),calls=[]
let blocked=false
const store={getItem:k=>saved.get(k)??null,setItem(k,value){assert.equal(k,key);if(blocked)throw Error('full');saved.set(k,value)}}
const make=()=>gearStore(store,(style,on)=>calls.push([style,on]))
assert.deepEqual(wraps.map(w=>w[1]),[null,0xf2a0b8,0xf07a35,0x2f7df0,0x2a2d35,0xd8b36a])
assert.deepEqual(carModels.map(m=>[m.id,m.price]),[['mini',0],['saloon',600],['suv',1200],['coupe',1600],['sports',2600]])
assert.equal(wrapPrice,120);assert.equal(wrapCatalog.rim.length,5)
for(const body of carModels)for(const [i] of wraps.entries()){
  const previous={body:body.id,bodies:{[body.id]:true},wrap:{car:i,scooter:1},wraps:{[i]:true},owned:{glow:true},count:{nitro:4}}
  saved.set(key,JSON.stringify(previous))
  const gear=make(),style=gear.data.style
  assert.equal(style.body,body.id);assert.equal(style.preset,i);assert.equal(wrapColor(style),wraps[i][1]??0x25b8a0)
  assert.equal(packWrap(style),null);assert.equal(quoteStyle(gear.data,{...style,glow:'#004411'},1).price,0)
  assert.equal(JSON.stringify(previous),saved.get(key),'Migration must be read-only')
}
saved.clear()
const g=make(),draft={body:'sports',preset:3,color:'#B91366',finish:'chameleon',decal:'pulse',rim:'split',glow:'#000000'}
const before=JSON.stringify(g.data)
for(const finish of wrapCatalog.finish){
  for(let rep=1;rep<=20;rep++){
    const q=quoteStyle(g.data,{finish:finish.id},rep)
    assert.equal(q.locked,rep<finish.level);assert.equal(q.price,finish.price)
  }
}
const bill=quoteStyle(g.data,draft,18)
assert.equal(bill.price,2600+240+980+160+280+360);assert.equal(bill.level,18)
assert.equal(bill.style.preset,0);assert.equal(bill.style.color,'#b91366');assert.equal(draft.color,'#B91366')
assert(!g.saveStyle(draft,17));assert.equal(JSON.stringify(g.data),before);assert(!saved.size&&!calls.length)
blocked=true;assert(!g.saveStyle(draft,20));blocked=false
assert.equal(JSON.stringify(g.data),before);assert(!saved.size&&!calls.length)
assert(g.saveStyle(draft,18));assert.equal(calls.length,1);assert.equal(g.data.wraps[3],false)
const h=make();assert.deepEqual(h.data.style,bill.style);assert(h.data.bodies.sports&&h.has('glow'))
assert(h.saveStyle(defaultStyle,1));assert.equal(quoteStyle(h.data,draft,1).price,0);assert(h.saveStyle(draft,1))
assert.equal(quoteStyle(h.data,{color:'#fee129',glow:'#ee1133'},1).price,0)
h.toggle('glow');assert.equal(calls.at(-1)[1],false);assert(!make().has('glow'))
h.paint('scooter',2);assert.equal(h.data.style.color,'#b91366');assert.equal(h.data.wrap.scooter,2)
h.ownWrap(4);h.paint('car',4);assert.equal(h.data.style.color,null);assert.equal(h.data.style.preset,4)
h.useBody('mini');assert.equal(make().data.style.body,'mini');assert.equal(make().data.style.finish,'chameleon')
assert.equal(quoteStyle(h.data,{color:'#2A2D35'}).price,0)
assert.equal(quoteStyle(h.data,{color:'#f07a35'}).price,120)
for(const finish of wrapCatalog.finish)for(const decal of wrapCatalog.decal)for(const rim of wrapCatalog.rim){
  const s={...defaultStyle,finish:finish.id,decal:decal.id,rim:rim.id,color:'#000000',glow:'#010101'}
  assert.deepEqual({...defaultStyle,...unpackWrap(JSON.parse(JSON.stringify(packWrap(s))))},s)
}
for(const value of [undefined,null,{},'bad',[],[0,0],[1,1,1,1,1,1],[1,2,0,99,1],[0,1,0,0,NaN],[-2,1,2,3,0],[16777216,1,1,1,-1],[1,0,1,'1',0]])assert.equal(unpackWrap(value),null)
saved.set(key,JSON.stringify({body:'constructor',wrap:{car:'map'},style:{color:'red',finish:'chrome',rim:'disc',glow:'#123456'},styleOwned:{'finish:chrome':1}}))
assert.deepEqual(make().data.style,defaultStyle)
assert.deepEqual(gearStore({getItem:()=>undefined}).data.style,defaultStyle)
assert.deepEqual(normalizeStyle({color:'#f00',glow:25,rim:NaN,finish:'metallic',decal:'bad'}),defaultStyle)
console.log('Wrap data passed: 30 legacy configurations, 100 rank checks, ownership, rollback, 100 wire combinations and invalid values')
