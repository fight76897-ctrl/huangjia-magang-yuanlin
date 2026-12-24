import {run,output} from './named-probe.mjs'
import {profiles,routine,stops} from '../../src/narrative/characters/named-profiles.js'
import {bank,market,seven} from '../../src/gameplay/shopping/commerce-catalog.js'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const times=[10,17,15,9,17,18,17,19,9,12,9,9,10,12,11,10,10,18,16,9,14,9,10,20]
const results={people:[],rooms:[]}
assert.equal(profiles.length,times.length)
assert.deepEqual(profiles.slice(16).map(p=>p.id),['prof-bi','tan-sui','luo-ziyan','ouyang','xiaoqiu','laobai','xu-duoduo','afei'])
for(const key of ['id','name','speed'])assert.equal(new Set(profiles.map(p=>p[key])).size,times.length,key)
for(const p of profiles){
  assert(Number.isInteger(p.appearance.hair)&&p.appearance.hair>=0&&p.appearance.hair<6)
  assert(p.lines.length>=3)
  assert(p.day.every(([hour,stop,,rain],i)=>(!i||hour>p.day[i-1][0])&&(!stop||stops[stop])&&(!rain||stops[rain])))
}
await run(async({page,ready,tick,shot})=>{
  const interact=()=>page.keyboard.press('e')
  const close=async()=>{await page.keyboard.press('Escape');await page.waitForFunction(()=>!ng.state.paused);await tick()}
  async function visit(i,hour=times[i],rain=false){
    const profile=profiles[i],{stop}=routine(profile,hour,rain)
    await page.evaluate(({stop,hour,rain})=>{
      const {state,enter,sites,travel}=ng
      Object.assign(state,{hour,rain:rain?.8:0,weather:rain?4:0,timeScale:0,quiet:false,crowdDensity:1})
      if(stop.site!=null)enter(sites[stop.site],stop.room)
      else travel({name:stop.label,x:stop.x+.85,z:stop.z+1.58})
    },{stop,hour,rain})
    await tick()
    const record=await page.evaluate(id=>{
      const {state,named,blocked,go,proximity}=ng
      const p=named.people.find(q=>q.id===id),a=p.seated?p.home:p.root.position
      const near=[]
      outer:for(const r of [1.5,1.15,.92,1.92])for(const angle of [.51,-.51,1.25,-1.25,0,2.6,-2.6,Math.PI]){
        const x=a.x+r*Math.sin(angle),z=a.z+r*Math.cos(angle)
        if(blocked(x,z))continue
        go(x,z,-angle*.58,2.8);proximity();near.push(state.near?.label)
        if(state.near?.label?.includes(p.profile.name))break outer
      }
      const active=named.people.filter(q=>q.root.visible)
      const duplicate=active.some(q=>active.some(r=>r!==q&&q.root.position.distanceTo(r.root.position)<.8))
      return {id,label:p.stop?.label,action:p.activity,position:p.root.position.toArray(),seat:p.seated?p.chair.id:null,approach:a.toArray(),blocked:blocked(a.x,a.z),near,duplicate}
    },profile.id)
    await tick()
    Object.assign(record,await page.evaluate(id=>{
      const person=ng.named.people.find(p=>p.id===id),skins=[]
      person.root.traverseVisible(o=>{if(o.isSkinnedMesh&&o.castShadow&&o.receiveShadow)skins.push(o.name)})
      return {range:person.range,skins,registered:ng.shadows.stats.registered}
    },profile.id))
    assert.equal(record.label,stop.label)
    assert(!record.blocked&&!record.duplicate&&record.range<3&&record.skins.some(n=>n.startsWith('Face'))&&record.registered,JSON.stringify(record))
    assert.equal(record.skins.filter(n=>/^(Cut|Hair)/.test(n)).length,1,JSON.stringify(record))
    assert(record.near.at(-1)?.includes(profile.name),JSON.stringify(record))
    return record
  }
  const get=(id,event)=>page.evaluate(k=>ng.state.memory.get(k)??0,`named:${id}:${event}`)
  const talk=async()=>{await interact();await page.waitForSelector('#named-chat')}
  const gate=async()=>{
    await page.evaluate(()=>{ng.state.hour=10;ng.travel({name:'北门值勤岗',x:10.3,z:21.24,yaw:0})});await tick()
    await page.waitForFunction(()=>ng.state.near?.label.includes('王叔'))
  }
  await gate();await shot('gate-approach')
  await talk();await page.click('#named-hello');await page.click('#named-chat');await shot('gate-talk')
  assert.equal(await get('wang','hello'),1);assert.equal(await get('wang','chat'),1)
  await page.click('#named-photo');await page.waitForSelector('#ph-shutter');await shot('gate-camera')
  await page.keyboard.press('Escape');await tick();assert.equal(await get('wang','photo'),0)
  await talk();await page.click('#named-photo');await page.waitForSelector('#ph-shutter');await tick()
  await page.click('#ph-shutter');await page.waitForSelector('#ph-review img');await shot('gate-shot')
  assert.equal(await get('wang','photo'),1)
  await page.click('#ph-album');await page.waitForFunction(()=>document.querySelector('#ph-albumStatus').value.includes('已存入'))
  await page.keyboard.press('Escape');await page.keyboard.press('Escape');await tick()
  await talk();await page.click('#named-walk');await page.waitForSelector('#named-companion');await tick()
  await page.keyboard.down('s')
  try{await page.waitForFunction(()=>ng.state.pos.z>25)}finally{await page.keyboard.up('s')}
  await shot('gate-walk')
  results.follow=await page.evaluate(()=>({dist:ng.named.companion.root.position.distanceTo(ng.state.pos),id:ng.named.companion.id}))
  assert(results.follow.dist>.6&&results.follow.dist<3)
  await page.click('#named-companion');assert(await page.evaluate(()=>!ng.named.companion))
  await page.reload();await ready();await gate();await talk()
  assert.match(await page.innerText('#named-reply'),/合照/)
  assert.equal(await get('wang','walk'),1);await close()
  console.log('Gate, actual exposure, local album, follow, dismiss and reload passed')
  results.anchors=await page.evaluate(entries=>{
    const {enter,sites,travel,blocked,state}=ng
    return entries.map(([id,s])=>{
      if(s.site!=null)enter(sites[s.site],s.room)
      else if(state.inside)travel()
      const obstruction=blocked(s.x,s.z)||!!(s.end&&blocked(...s.end))
      return {id,location:s.label,obstruction}
    })
  },Object.entries(stops))
  assert.deepEqual(results.anchors.filter(p=>p.obstruction),[])
  for(const [i,profile] of profiles.entries()){
    const record=await visit(i)
    await shot(profile.id)
    await talk();assert.equal(await page.innerText('.named-dialog h2'),profile.name)
    if(profile.id==='tan-sui'||profile.id==='luo-ziyan'){
      assert.equal(await page.innerText('#named-reply'),profile.hello)
      await page.click('#named-hello')
      assert.equal(await get(profile.id,'hello'),1)
      assert(await page.isDisabled('#named-hello'))
    }
    const replies=new Set()
    for(let n=0;n<3;n++){await page.click('#named-chat');replies.add(await page.innerText('#named-reply'))}
    assert.equal(replies.size,3);await close()
    if(i===0){
      assert.equal(record.seat,'A01')
      await page.evaluate(()=>{const s=ng.state.inside.seats.find(q=>q.id==='A01');ng.go(s.x,s.z+.87)})
      await page.waitForFunction(()=>ng.state.near?.seat?.id==='A01');await interact();await tick()
      assert(await page.evaluate(()=>ng.state.seat?.id==='A01'&&!ng.named.people[0].seated))
      await interact();await tick();assert(await page.evaluate(()=>ng.named.people[0].seated))
    }
    console.log(profile.id,record.label,record.skins.length)
    results.people.push(record)
  }
  const sui=profiles.findIndex(p=>p.id==='tan-sui'),luo=profiles.findIndex(p=>p.id==='luo-ziyan')
  for(const [i,hour,wet,other] of [[sui,16,false,'liang-jiawen'],[sui,16,true,'liang-jiawen'],[luo,19,false,'su-qing']]){
    const record=await visit(i,hour,wet)
    assert(await page.evaluate(id=>ng.named.people.find(p=>p.id===id).root.visible,other))
    await shot(`${record.id}-${wet?'rain':'outside'}`)
    await talk()
    if(wet)assert((await page.innerText('#named-reply')).includes(profiles[i].rain))
    await close()
  }
  // A full-screen event freezes the main loop. Resuming must use the current shift and weather.
  for(const [i,hour,resumeHour,wet] of [[sui,19.99,20,false],[luo,18,18,true]]){
    const {id}=await visit(i,hour,wet)
    await talk()
    await page.evaluate(hour=>Object.assign(ng.state,{hour,weather:0,rain:0}),resumeHour)
    await tick()
    assert(await page.evaluate(id=>ng.state.paused&&ng.named.people.find(p=>p.id===id).root.visible,id))
    await close()
    assert(await page.evaluate(id=>{
      const p=ng.named.people.find(p=>p.id===id)
      return !p.placed&&!p.root.visible&&!p.root.parent&&!ng.named.atPost(p)
    },id))
  }
  results.rain=await visit(1,17,true)
  assert.equal(results.rain.label,stops.arena.label);await shot('rain-arena')
  await talk();await page.click('#named-walk');await tick()
  await page.evaluate(()=>{ng.state.hour=20.75});await tick()
  assert(await page.evaluate(()=>ng.named.companion?.id==='chen-yuhang'&&ng.named.companion.root.visible))
  await shot('indoor-follow')
  results.night=await visit(12,2)
  assert(await page.evaluate(()=>!ng.named.companion&&!document.querySelector('#named-companion')))
  assert.equal(results.night.label,stops.patrol.label)
  await page.evaluate(()=>{ng.state.crowdDensity=.15});await tick()
  assert(await page.evaluate(()=>ng.named.people.find(p=>p.id==='wang').root.visible))
  await page.evaluate(()=>{ng.state.quiet=true});await tick()
  assert(await page.evaluate(()=>ng.named.people.every(p=>!p.root.visible)))
  for(const [site,room,name] of [[24,bank,'bank'],[24,market,'market'],[24,seven,'seven'],[5,'教师休息室','teacher'],[17,'4102 教室','club']]){
    await page.evaluate(([site,room])=>{
      ng.state.quiet=false;ng.state.crowdDensity=1;ng.state.hour=11
      ng.enter(ng.sites[site],room)
      const [x,z]=ng.state.inside.guidePos
      ng.go(x+.6,z+2.46,0,2.9)
    },[site,room]);await tick()
    const info=await page.evaluate(()=>{
      function count(root){let n=0;root.traverseVisible(o=>{if(o.isSkinnedMesh&&o.castShadow&&o.receiveShadow)n++});return n}
      const badges=[],faces=[]
      ng.host.root.traverseVisible(o=>{if(o.name==='NameBadge')badges.push(o.name);if(o.isSkinnedMesh&&/^Face/.test(o.name))faces.push(o.name)})
      return {room:ng.state.inside.room,host:count(ng.host.root),badges,faces,shoppers:ng.state.inside.commercePeople?.map(o=>count(o.root))}
    })
    assert(info.host>2&&(!info.shoppers||info.shoppers.every(n=>n>2)),JSON.stringify(info))
    if(name==='seven'){assert.deepEqual(info.badges,['NameBadge']);assert.deepEqual(info.faces,['FaceF'])}
    await shot('host-'+name);results.rooms.push(info)
    if(site===24){
      const label=await page.evaluate(name=>{
        if(name==='seven')ng.go(-.51,-.84)
        else{
          const point=ng.state.inside.locations.find(p=>p.action===(name==='bank'?'withdraw':'checkout'))
          ng.go(point.x,point.z)
        }
        ng.proximity();return ng.state.near?.label
      },name)
      assert.match(label,/取款|结账|红阿姨/);await interact()
      await page.waitForSelector(name==='seven'?'#breakfast':'.cm');await close()
    }
  }
  await page.setViewportSize({width:390,height:844})
  for(const [i,hour] of [[sui,18],[luo,16]]){
    const {id}=await visit(i,hour)
    await page.tap('#interact');await page.tap('#named-hello')
    assert.equal(await get(id,'hello'),2)
    await shot(`mobile-${id}`);await close()
  }
  await visit(4,17);await talk();await shot('mobile-talk')
  await page.tap('#named-photo');await page.waitForSelector('#ph-shutter');await tick();await shot('mobile-photo')
  await page.tap('#ph-settings');await page.locator('#ph-npc').uncheck();await page.tap('#ph-settings')
  await page.tap('#ph-shutter');await page.waitForSelector('#ph-review img')
  assert.equal(await get('liang-jiawen','photo'),0)
  await page.tap('#ph-back');await page.tap('#ph-settings');await page.locator('#ph-npc').check();await page.tap('#ph-settings')
  await page.tap('#ph-shutter');await page.waitForSelector('#ph-review img');await shot('mobile-review')
  assert.equal(await get('liang-jiawen','photo'),1)
  writeFileSync(`${output}/checks.json`,JSON.stringify(results,null,2))
  console.log(profiles.length+' resident visits, weather, patrol, host detail, shop actions, mobile portrait passed')
})
