import assert from 'node:assert/strict'
import {makeOrders,settle,spill,limitFor,courier,rankOf,ranks,kinds} from '../../src/gameplay/missions/orders.js'
import {gearStore,props} from '../../src/gameplay/missions/props.js'
import {inbox} from '../../src/gameplay/missions/inbox.js'

const store=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),m}}
let n=7
const random=()=>(n=(n*16807)%2147483647)/2147483647
for(let i=0;i<300;i++){
  const orders=makeOrders({distance:(a,b)=>100+((a*31+b*57)%1300),random,near:14})
  assert.equal(orders.length,3)
  assert.equal(new Set(orders.map(o=>o.site)).size,3)
  for(const o of orders)assert(o.pay>10&&o.limit>=limitFor(90,o.kind)&&o.limit%5===0)
}
assert.equal(makeOrders({distance:()=>Infinity,random}).length,0)
const order={pay:40,limit:120,kind:'plain',price:20}
const quick=settle(order,{seconds:40,food:100}),slow=settle(order,{seconds:110,food:100}),late=settle(order,{seconds:150,food:100}),wet=settle(order,{seconds:40,food:45}),lost=settle(order,{seconds:40,food:0})
assert(quick.total>slow.total&&slow.total>late.total&&quick.total>wet.total)
assert.equal(quick.stars,5);assert.equal(late.tip,0);assert.equal(wet.tip,0);assert.equal(lost.stars,0);assert.equal(lost.total,-12)
assert(settle(order,{seconds:40,food:100,green:true}).total>quick.total)
assert(spill(100,'person',8,'soup')<spill(100,'person',8,'plain')&&spill(100,'person',8,'soup',.6)>spill(100,'person',8,'soup'))
assert.equal(spill(10,'fall',0,'plain'),0);assert.equal(Object.keys(kinds).length,4)
const s=store(),c=courier(s)
for(let i=0;i<4;i++)c.record(quick)
c.record(lost)
assert.equal(courier(s).data.done,4);assert.equal(courier(s).data.ruined,1);assert.equal(courier(s).data.streak,0);assert.equal(courier(s).level,1)
assert.equal(rankOf(1e6),ranks.length-1)
s.setItem('smu:delivery:1','{"done":-4,"earned":"x"}');assert.equal(courier(s).data.done,0)
const g=gearStore(s)
g.add('nitro',3);g.add('box');assert(gearStore(s).has('box'));assert.equal(gearStore(s).count('nitro'),3)
assert(g.take('nitro'));g.toggle('box');assert(!gearStore(s).has('box'));assert.equal(gearStore(s).count('nitro'),2);assert(!g.take('cap'))
s.setItem('smu:gear:1','{"count":{"nitro":-3,"cap":1e9},"wrap":{"scooter":99}}');assert.equal(gearStore(s).count('nitro'),0);assert.equal(gearStore(s).count('cap'),99);assert.equal(gearStore(s).data.wrap.scooter,0)
assert(props.every(p=>p.price>0&&p.text))
const box=inbox(s)
assert(box.push({from:'系统',text:'a'},'hello'));assert.equal(box.push({from:'系统',text:'b'},'hello'),null);box.push({from:'系统',text:'c',action:'race'})
assert.equal(inbox(s).unread,2);box.settle('race');assert(!inbox(s).rows[0].action);box.readAll();assert.equal(inbox(s).unread,0);assert(inbox(s).had('hello'))
s.setItem('smu:phone:1','[');assert.equal(inbox(s).rows.length,0)
const blocked={getItem(){throw Error()},setItem(){throw Error()}}
for(const make of [courier,gearStore,inbox])make(blocked)
console.log('Mission rules: orders, pay, spills, ranks, props, messages, damaged and blocked saves passed')
