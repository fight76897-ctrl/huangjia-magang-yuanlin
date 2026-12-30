import assert from 'node:assert/strict'
import {backupKey,exportSave,parseSave,planImport,readSaves} from '../../src/gameplay/settings/save-data.js'
import {controlsKey,defaultSettings,saveSettings,loadSettings,lookDelta} from '../../src/gameplay/settings/settings.js'
import {gearStore} from '../../src/gameplay/missions/props.js'
import {courier} from '../../src/gameplay/missions/orders.js'
import {memories} from '../../src/narrative/memories/encounters.js'
import {wallet} from '../../src/gameplay/economy/commerce-wallet.js'
import {inbox} from '../../src/gameplay/missions/inbox.js'

class Storage{
  map=new Map();writes=0;cap=Infinity;fail=0
  get length(){return this.map.size}
  key(i){return [...this.map.keys()][i]??null}
  getItem(k){return this.map.get(k)??null}
  bytes(){return [...this.map].reduce((n,[k,v])=>n+k.length+v.length,0)}
  check(){if(++this.writes===this.fail)throw Error('storage failed')}
  setItem(k,v){
    this.check();v=String(v)
    if(this.bytes()+(this.map.has(k)?0:k.length)+v.length-(this.getItem(k)?.length??0)>this.cap)throw Error('quota')
    this.map.set(k,v)
  }
  removeItem(k){this.check();this.map.delete(k)}
}
const s=new Storage(),other=new Storage()
Object.defineProperty(globalThis,'localStorage',{value:s,configurable:true})
const put=(k,v)=>s.setItem(k,typeof v==='string'?v:JSON.stringify(v))
const snapshot=store=>[...store.map].sort(([a],[b])=>a.localeCompare(b))
const unchanged=(fn,code,store=s)=>{
  const before=snapshot(store)
  assert.throws(fn,e=>e.code===code);assert.deepEqual(snapshot(store),before)
}
assert(!backupKey.startsWith('smu:'));assert.deepEqual(loadSettings(),defaultSettings)
for(const type of ['mouse','touch']){
  const rate=type==='touch'?.0072:.0051
  assert.deepEqual(lookDelta(defaultSettings,type,40,60),{x:40*rate,y:60*rate*.75})
  const changed=lookDelta({mouse:150,touch:50,invertY:true},type,40,60),k=type==='touch'?.5:1.5
  assert(Math.abs(changed.x-40*rate*k)<1e-12&&Math.abs(changed.y+60*rate*.75*k)<1e-12)
}
for(const v of [null,{},[],{mouse:-1,touch:50,invertY:true},{mouse:100,touch:NaN,invertY:false},{mouse:100,touch:500,invertY:false}])assert(!saveSettings(v))
assert(saveSettings({mouse:145,touch:65,invertY:true}))
const blocked={getItem(){throw Error('unavailable')},setItem(){throw Error('unavailable')}}
assert(!saveSettings(defaultSettings,blocked));assert.deepEqual(loadSettings(blocked),defaultSettings)
const mem=memories();mem.set('rep:xp',4321);mem.set('story:chapters',2);mem.set('security:wanted',true);mem.set('vehicle:durability:car',67)
const gear=gearStore();gear.add('nitro',3);assert(gear.saveStyle({body:'coupe',color:'#039ca4',rim:'disc',finish:'chrome'},20))
const job=courier();job.record({stars:5,total:45});wallet().earn('练习',88);inbox().push({from:'同学',text:'去图书馆'},'one')
put('smu:parking:2',[['car',218,-75,0],['bike',200,-60,1.5]])
put('smu:desk:maps:2','第 3 页\n随手笔记');put('smu:diary:1',[{title:'周末',text:'<em>原文保留</em>'}])
put('smu:environment:1',{volumes:{radio:.65},quality:1});put('smu:unknown:2','{raw');put('smu:empty','');put('smu:decor:9:303 宿舍:0:1','2')
put('smu:__proto__','raw');put('smu:study:ms','25200');put('smu:closet:1',[null,{hair:1}]);put('smu:garden:1',[null,null,null])
put('smu:mp-name','测试');put('other-site','must stay');put('smu.freeThrows.best5','3');put(backupKey,'old backup')
const original=readSaves(),raw=exportSave()
assert.deepEqual(parseSave(raw).entries,original);assert(!raw.includes('old backup')&&!raw.includes('other-site'))
for(const [k] of original)s.removeItem(k)
const queued=planImport(raw);assert.equal(queued.summary.added,original.length);assert.deepEqual(readSaves(),[])
assert(queued.confirm().changed);assert.deepEqual(readSaves(),original);assert.equal(s.getItem('other-site'),'must stay');assert.equal(s.getItem('smu.freeThrows.best5'),'3')
assert.deepEqual(parseSave(s.getItem(backupKey),{backup:true}).entries,[])
assert.equal(memories().get('rep:xp'),4321);assert.equal(wallet().total(),2288);assert.equal(courier().data.done,1);assert.equal(inbox().unread,1)
assert.equal(gearStore().data.style.finish,'chrome');assert.equal(gearStore().count('nitro'),3);assert.equal(loadSettings().touch,65)
const before=s.writes
for(const invalid of ['','{','null','[]','{}',raw.slice(0,-3),raw.replace('smu:mp-name','not:mp-name'),raw.replace('测试','篡改')]){
  const snapshotBefore=snapshot(s);assert.throws(()=>planImport(invalid));assert.deepEqual(snapshot(s),snapshotBefore)
}
unchanged(()=>planImport(raw.replace('"version":1','"version":2')),'version')
const repeated=JSON.parse(raw);repeated.entries.push(repeated.entries[0]);unchanged(()=>planImport(JSON.stringify(repeated)),'invalid')
for(const [k,v] of [['smu:commerce:v1','{"cash":-1,"bank":0,"card":0}'],['smu:gear:1','[]'],['smu:encounters:v2','[["xp","bad"]]'],['smu:diary:1','{'],['smu:parking:2','[["car",0,null,0]]'],[controlsKey,'{}']]){
  const invalid=new Storage();invalid.setItem(k,v);unchanged(()=>planImport(exportSave(invalid)),'invalid')
}
unchanged(()=>planImport(exportSave(other)),'empty');assert.equal(s.writes,before)
const noop=planImport(raw);assert(!noop.confirm().changed);assert.equal(s.writes,before)
other.setItem('smu:mp-name','新名字');other.setItem('smu:new','extra');const next=exportSave(other)
const cancel=planImport(next);cancel.cancel();unchanged(()=>cancel.confirm(),'expired')
const stale=planImport(next);put('smu:other','changed');unchanged(()=>stale.confirm(),'changed');s.removeItem('smu:other')
const swap=planImport(next);assert(swap.summary.removed>10);swap.confirm();unchanged(()=>swap.confirm(),'expired')
assert.deepEqual(readSaves(),readSaves(other));assert.deepEqual(parseSave(s.getItem(backupKey)).entries,original)
assert(!exportSave().includes('4321'));planImport(s.getItem(backupKey),s,{backup:true}).confirm();assert.deepEqual(readSaves(),original)
assert.deepEqual(parseSave(s.getItem(backupKey)).entries,readSaves(other))
for(let i=1;i<=original.length+2;i++){
  s.fail=s.writes+i;unchanged(()=>planImport(next).confirm(),i===1?'backup':'rollback')
}
s.fail=0;s.cap=s.bytes();unchanged(()=>planImport(next).confirm(),'backup')
const large=new Storage();large.setItem('smu:new','Z'.repeat(30000));s.cap=s.bytes()+exportSave().length+30
unchanged(()=>planImport(exportSave(large)).confirm(),'rollback')
assert.deepEqual(readSaves(),original)
console.log('Save rules passed:',original.length,'raw smu records, current game readers, confirmation, invalid file/shape, quota, rollback, undo, preferences')
