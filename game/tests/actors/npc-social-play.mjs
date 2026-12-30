import assert from 'node:assert/strict'
import {run} from './named-probe.mjs'
import {stops} from '../../src/narrative/characters/named-profiles.js'

await run(async({page,ready,tick,shot})=>{
  const press=selector=>page.tap(selector)
  const close=async()=>{await press('#close');await page.waitForFunction(()=>!ng.state.paused);await tick()}
  const choose=to=>press(`.named-story [data-to="${to}"]`)
  const read=k=>page.evaluate(k=>ng.state.memory.get(k),k)
  const total=()=>page.evaluate(()=>ng.ui.commerce.account.total())
  async function visit(id,hour,stop){
    await page.evaluate(({id,hour,s})=>{
      const {state,travel,enter,sites}=ng
      Object.assign(state,{hour,weather:0,rain:0,quiet:false,crowdDensity:1,timeScale:0})
      if(id==='wang')travel({x:10.3,z:21.24,yaw:0})
      else enter(sites[s.site],s.room)
    },{id,hour,s:stop})
    await tick()
    if(id!=='wang')await page.evaluate(id=>{
      const p=ng.named.people.find(p=>p.id===id),a=p.seated?p.home:p.root.position
      for(const r of [1.5,1.15,.92,1.92])for(const angle of [.51,-.51,1.25,-1.25,0,2.6,-2.6,Math.PI]){
        const x=a.x+r*Math.sin(angle),z=a.z+r*Math.cos(angle)
        if(ng.blocked(x,z))continue
        ng.go(x,z);ng.proximity()
        if(ng.state.near?.label.includes(p.profile.name))return
      }
    },id)
    await page.waitForFunction(id=>ng.state.near?.label.includes(ng.named.people.find(p=>p.id===id).profile.name),id)
    if(id==='wang')await page.keyboard.press('e');else await press('#interact')
    await page.waitForSelector('#named-topic')
    for(const key of ['chat','hello','walk','photo','code'])assert(await page.isVisible('#named-'+key))
  }
  const layout=async()=>assert(await page.evaluate(()=>{
    const el=document.querySelector('.named-story')
    const frame=document.querySelector('#overlay').getBoundingClientRect()
    return el.scrollWidth<=el.clientWidth+1&&[...el.querySelectorAll('button')].every(b=>b.offsetHeight>=44&&
      b.scrollWidth<=b.clientWidth+1&&b.getBoundingClientRect().bottom<=frame.bottom+1)
  }))
  await page.evaluate(()=>ng.state.memory.set('named:wang:chat',12))
  await visit('wang',10,stops.gate)
  assert.equal(await read('named:wang:affinity'),36)
  await shot('wang-desktop');await press('#named-topic');await layout();await shot('wang-choices')
  assert.equal(await page.locator('[data-to=check]').count(),0)
  await choose('place');await press('.named-back');await press('#named-topic')
  const before=await total()
  await choose('check');await choose('match');assert.equal(await total(),before+10)
  assert.equal(await read('named:wang:affinity'),49);assert.equal(await read('unsigned:favor'),undefined)
  await shot('wang-result');await close();await page.reload();await ready()
  assert.equal(await read('named:wang:affinity'),49);assert.equal(await total(),before+10)
  await visit('wang',10,stops.gate);await press('#named-topic');assert.equal(await page.locator('[data-to=check]').count(),0)
  assert.match(await page.innerText('.named-story .speech'),/失主已经领走了/);await shot('wang-recall')
  await close()
  for(const [id,stop,hour,width,height,event,option,reward] of [
    ['lin-zhixia',stops.stacks,10,390,844,'fold','gift',12],
    ['chen-yuhang',stops.arena,15,844,390,'record','team',15]
  ]){
    await page.setViewportSize({width,height})
    await page.evaluate(id=>ng.state.memory.set(`named:${id}:affinity`,40),id)
    await visit(id,hour,stop)
    if(id==='chen-yuhang')assert(await page.isVisible('#named-clubBasket'))
    await press('#named-topic');await layout();await shot(`${id}-choices`)
    const balance=await total()
    await choose(event);await layout();await shot(`${id}-event`);await choose(option)
    assert.equal(await total(),balance+reward);assert.equal(await read(`named:${id}:affinity`),48)
    await press('.named-back');await press('#named-chat');assert(await page.innerText('#named-reply'))
    await close()
  }
  await page.setViewportSize({width:1280,height:800})
  await visit('wang',10,stops.gate);await close()
  const initial=await page.evaluate(()=>{
    const p=ng.named.people.find(q=>q.id==='wang')
    ng.state.onContact({mode:'walk',other:true,impactSpeed:4},p)
    return p.root.position.distanceTo(ng.state.pos)
  })
  await page.waitForFunction(d=>ng.named.people.find(q=>q.id==='wang').root.position.distanceTo(ng.state.pos)>d+.05,initial)
  await page.keyboard.press('e');await page.waitForSelector('.named-memory');await shot('wang-remembers');await close()
  const words=await page.evaluate(()=>{
    const {state,crowd,ui}=ng,p=crowd.people.find(p=>p.visitor==null&&!p.riding)
    state.onContact({other:true,impactSpeed:4},p);ui.talk(p.role,p)
    return document.querySelector('#modal .speech').textContent
  })
  assert.match(words,/撞到我的/);await close()
  console.log('NPC topics, working invitations, touch choices, wallet, affinity reload, retreat and personal memory passed')
})
