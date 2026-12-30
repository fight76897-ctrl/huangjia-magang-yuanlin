// From game/: node tests/presentation/map-layers.mjs [--capture]
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {navigationPage} from '../world/navigation-page.mjs'

const inputs=['src/presentation/ui/map.js','src/presentation/ui/minimap.js','src/presentation/ui/map-layers.js',
  'src/presentation/ui/map-layers.css','src/presentation/ui/style.css','src/presentation/ui/minimap.css',
  'src/gameplay/today/agenda.js','src/actors/npc/campus-rhythm.js',
  'src/narrative/characters/named-profiles.js','src/world/roads/wrap-bay.js','src/world/map/routes.js']
const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex')
const report={sources:Object.fromEntries(inputs.map(f=>[f,hash(f)])),layouts:[],routes:[],errors:[],issues:[]}
const out=process.argv.includes('--capture')?`local/test-output/map-layers/${new Date().toISOString().replace(/[:.]/g,'-')}`:null
if(out){mkdirSync(out,{recursive:true});console.log('Evidence:',out)}
const serve=await navigationPage({probe:{name:'map-layers-test',enforce:'pre',transform(code,id){
  if(!id.endsWith('/src/core/main.js'))return
  const anchor='openStop(firstStop)'
  assert.equal(code.split(anchor).length,2,'Review boot hook')
  return `import {layerPoints as pointsFor,mapLayers as testLayers} from '../presentation/ui/map-layers.js'
    import {profiles as cast,routine as duty} from '../narrative/characters/named-profiles.js'
    import {accessible as valid,routeBetween as route} from '../world/map/routes.js'
    import {wrapBay as bay} from '../world/roads/wrap-bay.js'
    import {setWeather as testWeather} from '../presentation/weather/environment.js'
    `+code.replace(anchor,`{
      memory.set('phone:hello',true)
      Object.assign(state,{syncClock:false,timeScale:0,hour:17.75,quiet:false,crowdDensity:1})
      testWeather(state,0)
      window.mapsTest={state,openStop,quests,pointsFor,testLayers,cast,duty,valid,route,bay,sites,shopDoor,commerceDoors,stairApproach}
      openStop(firstStop)
    }`)
}}})

// Compare the public map catalog to the NPC scheduler, not the phone's rendered rows.
function survey(){
  const {state,cast,duty,valid,route,bay,pointsFor,testLayers,shopDoor,commerceDoors,sites,stairApproach}=mapsTest
  const check=(ok,why)=>{if(!ok)throw Error(why)}
  const sample={...state,inside:null,memory:new Map(),hour:17.75,raining:false,weather:0,activity:null,quiet:false,crowdDensity:1}
  const from=[state.pos.x,state.pos.z],unique=new Map(),profiles=new Set(),kinds=new Set()
  const all=pointsFor(sample),get=id=>all.find(r=>r.id===id)
  const at=(a,b)=>a&&b&&Math.hypot(a.x-b.x,a.z-b.z)<1e-6
  check(at(get('wrap:wrap-shop'),bay.approach)&&!at(get('wrap:wrap-shop'),bay),'wrap bay vs approach')
  check(at(get('store:seven'),shopDoor),'7-Eleven door')
  for(const door of commerceDoors)check(all.some(p=>p.kind==='store'&&at(p,door)),door.room+' door')
  check(all.filter(p=>p.kind==='store').length===7,'store count')
  check(all.filter(p=>p.kind==='activity').length===15,'activity count at 17:45')
  const hours=new Set([0,24-.001,17.75])
  for(const {day} of cast)for(const [h] of day){hours.add(h);if(h>0)hours.add(h-1/60)}
  let checks=0
  for(const hour of hours)for(const raining of [false,true]){
    const list=pointsFor({...sample,hour,raining,weather:raining?2:0})
    check(new Set(list.map(p=>p.id)).size===list.length,'duplicate id')
    for(const p of list){unique.set(p.x+','+p.z,p);kinds.add(p.kind)}
    for(const profile of cast){
      const stop=duty(profile,hour,raining)?.stop,p=list.find(p=>p.id==='character:'+profile.id)
      check(!!p===!!stop,`${profile.id} duty mismatch at ${hour}/${raining}`);checks++
      if(!stop)continue
      profiles.add(profile.id)
      check(p.detail===stop.label,profile.id+' wrong room')
      if(stop.site==null)check(at(p,stop),profile.id+' wrong outside stop')
      else{
        const store=stop.site===24&&commerceDoors.find(d=>d.room===stop.room)
        const entrance=store||stairApproach(stop.site)||sites[stop.site]
        check(!at(p,stop)&&at(p,entrance),`${profile.id} wrong entrance for ${stop.label}`)
      }
    }
  }
  check(profiles.size===cast.length&&kinds.size===4,'missing roster or category')
  for(const p of unique.values()){
    const path=route(from,[p.x,p.z]),last=path.at(-1)
    check(valid(p.x,p.z)&&path.length>=2&&last[0]===p.x&&last[1]===p.z,`${p.id} unreachable (${p.x},${p.z})`)
  }
  // Customer side of the counters in campus-rhythm.js, rather than their solid centres.
  for(const [id,start,end,x,z] of [['books',9,18.5,13,-490.38],['club',9.5,19.5,52.5,-265.38],['sweets',17,21.5,449.5,-425.42]]){
    const visible=(opts={})=>pointsFor({...sample,...opts}).some(p=>p.id==='activity:'+id)
    check(at(get('activity:'+id),{x,z}),id+' wrong aisle')
    check(visible({hour:start})&&!visible({hour:start-.001})&&visible({hour:end-.001})&&!visible({hour:end}),id+' hours')
    for(const opt of [{weather:4},{weather:5},{quiet:true},{crowdDensity:0},{activity:'party'},{memory:new Map([['security:wanted',true]])}]){
      check(!visible(opt),id+' unexpected in '+JSON.stringify(opt))
    }
  }
  for(const opts of [{quiet:true},{crowdDensity:0}])check(!pointsFor({...sample,...opts}).some(p=>p.kind==='character'),'quiet roster')
  const layers=testLayers(sample)
  sample.hour=12;layers.update();check(layers.navigate('character:lin-zhixia'),'route to Lin')
  const initial=sample.waypoint.target
  sample.raining=true;layers.update();check(!at(initial,sample.waypoint.target)&&sample.waypoint.target.label.includes('餐厅'),'rain retarget')
  sample.hour=23;layers.update();check(!sample.waypoint,'shift ended')
  const manual=sample.waypoint={target:{x:13,z:-490.38,label:'自选'}}
  sample.hour=10;layers.update();check(sample.waypoint===manual,'manual or phone route overwritten')
  check(!layers.navigate('character:unknown')&&sample.waypoint===manual,'invalid selection overwrote waypoint')
  return {profiles:profiles.size,checks,uniqueDestinations:unique.size,points:all.map(({id,x,z})=>[id,x,z])}
}

function layout(expected){
  const host=document.querySelector('#bigmap'),bounds=host.getBoundingClientRect(),issues=[],missing=[]
  const pins=[...host.querySelectorAll('button:not([hidden])')].map(el=>({el,box:el.getBoundingClientRect()}))
  for(const [i,{el,box:a}] of pins.entries()){
    if(!a.width||a.left<bounds.left-.5||a.right>bounds.right+.5||a.top<bounds.top-.5||a.bottom>bounds.bottom+.5)issues.push(el.title+' clipped')
    for(const {el:b,box:r} of pins.slice(i+1))if(Math.min(a.right,r.right)-Math.max(a.left,r.left)>.5&&
      Math.min(a.bottom,r.bottom)-Math.max(a.top,r.top)>.5)issues.push(el.title+' overlaps '+b.title)
  }
  for(const b of document.querySelectorAll('.mapLayers button')){
    const r=b.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
    if(!b.contains(hit)||b.scrollWidth>b.clientWidth+1||!b.querySelector('svg')?.getBoundingClientRect().width||
      b.getAttribute('aria-pressed')!=='true')issues.push(b.textContent+' control')
  }
  if(document.querySelector('#guideList').clientHeight<38)issues.push('list too short')
  if(document.querySelector('#modal').scrollWidth>document.querySelector('#modal').clientWidth+1)issues.push('modal overflow')
  const categories={},listed={}
  for(const kind of ['activity','store','wrap','character']){
    categories[kind]=pins.filter(p=>p.el.dataset.kind===kind).length
    const rows=document.querySelectorAll(`.layerRow[data-kind="${kind}"]:not([hidden])`)
    listed[kind]=rows.length
    const ids=expected.filter(id=>id.startsWith(kind+':'))
    const absent=ids.filter(id=>![...rows].some(r=>r.dataset.point===id))
    if(absent.length||rows.length!==ids.length)issues.push(`${kind}: ${rows.length}/${ids.length} rows, missing ${absent.join(',')}`)
    if(!rows.length||!categories[kind])issues.push(kind+' missing category')
    for(const row of rows){
      const id=row.dataset.point,pin=host.querySelector(`[data-point="${id}"]`)
      if(!pin||pin.hidden||!pin.querySelector('svg')?.getBoundingClientRect().width)missing.push(id)
      else{
        const r=pin.getBoundingClientRect()
        if(!pin.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))issues.push(id+' covered')
      }
    }
  }
  if(missing.length)issues.push(`${missing.length} listed points without visible icons: ${missing.join(', ')}`)
  return {issues,missing,categories,listed,total:pins.length,width:innerWidth,height:innerHeight}
}

const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader','--mute-audio']})
try{
  for(const touch of [true,false]){
    const viewport=touch?{width:390,height:844}:{width:1366,height:820},device=touch?'touch':'desktop'
    const p=await browser.newPage({offline:true,serviceWorkers:'block',viewport,deviceScaleFactor:1,hasTouch:touch,isMobile:touch})
    p.setDefaultTimeout(14000)
    p.on('pageerror',e=>{report.errors.push(e.message);console.error(e.message)})
    if(!touch)await p.addInitScript(()=>Object.defineProperty(navigator,'maxTouchPoints',{get:()=>0}))
    const url=await serve(p),press=s=>touch?p.tap(s):p.click(s)
    const snap=name=>out&&p.screenshot({path:`${out}/${device}-${name}.png`})
    const open=async()=>{await press('#miniMap');await p.waitForSelector('#guideSearch')}
    const wait=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
    const search=async (text,id)=>{
      await p.fill('#guideSearch',text);await wait()
      const selector=`.layerPin[data-point="${id}"]`
      if(!await p.locator(selector+' svg').isVisible())report.issues.push(`${device}: ${id} icon missing after search`)
    }
    const verify=async id=>{
      await p.waitForFunction(id=>mapsTest.state.waypoint?.target.layerId===id&&mapsTest.state.waypoint.way?.path?.length>1,id)
      const result=await p.evaluate(()=>{
        const {target,way}=mapsTest.state.waypoint
        return {target,last:way.path.at(-1),pos:mapsTest.state.pos.toArray()}
      })
      assert.deepEqual(result.last,[result.target.x,result.target.z]);report.routes.push({device,...result})
      return result
    }
    try{
      await p.goto(url+'#ruyi',{waitUntil:'domcontentloaded',timeout:90000})
      await p.waitForSelector('#load[hidden]',{state:'attached',timeout:90000})
      await p.waitForSelector('.miniPin.store');await wait()
      if(touch){report.survey=await p.evaluate(survey);console.log('Survey',report.survey.profiles,report.survey.checks,report.survey.uniqueDestinations)}
      const start=await p.evaluate(()=>mapsTest.state.pos.toArray())
      await open();assert.equal(await p.locator('.mapLayers button').count(),4)
      for(const kind of ['activity','character'])await press(`.mapLayers [data-layer=${kind}]`)
      await wait();await snap('all')
      for(const view of touch?[viewport,{width:320,height:640},{width:568,height:320},{width:844,height:390},viewport]:[viewport]){
        await p.setViewportSize(view);await wait()
        const data=await p.evaluate(layout,report.survey.points.map(([id])=>id));report.layouts.push(data)
        console.log(`${data.width}x${data.height}`,data.categories,data.issues)
        for(const issue of data.issues)report.issues.push(`${data.width}x${data.height}: ${issue}`)
        if(data.issues.length||view.width===568)await snap(`${view.width}x${view.height}`)
      }
      for(const kind of ['wrap','store','activity','character']){
        const selector=`.mapLayers [data-layer=${kind}]`
        await press(selector);assert.equal(await p.locator(`.layerPin[data-kind=${kind}]:visible`).count(),0)
        assert.equal(await p.locator(`.layerRow[data-kind=${kind}]:visible`).count(),0)
        assert.equal(await p.getAttribute(selector,'aria-pressed'),'false')
        await press(selector);assert(await p.locator(`.layerPin[data-kind=${kind}]:visible`).count()>0)
        assert.equal(await p.getAttribute(selector,'aria-pressed'),'true')
      }
      await press('#guideTab');assert.equal(await p.locator('.poi:visible').count(),46)
      await press('#buildingTab');assert.equal(await p.locator('.buildingPin:visible').count(),45)
      await press('#gardenTab');assert.equal(await p.locator('.gardenPin:visible').count(),37)
      await search('林知夏','character:lin-zhixia');await snap('character')
      const lin='.layerRow[data-point="character:lin-zhixia"] .layerGo'
      if(touch)await press(lin);else await p.locator(lin).press('Enter')
      const person=await verify('character:lin-zhixia');assert.deepEqual(person.pos,start)
      await open();await search('改裝','wrap:wrap-shop');await snap('wrap')
      await press('.layerPin[data-point="wrap:wrap-shop"]')
      const wrap=await verify('wrap:wrap-shop');assert.deepEqual(wrap.pos,start);assert.deepEqual(wrap.last,[236,-74.83])
      await open();await search('光影社','activity:club');await press('.layerRow[data-point="activity:club"] .guideRoute')
      await verify('activity:club');await snap('mini')
      await open();await press('#clearDestination');await press('#close');await wait()
      await press('.miniPin[data-point="store:market"]');await verify('store:market')
      await open();await press('.mapLayers [data-layer=store]');await press('#close');await wait()
      assert.equal(await p.locator('.miniPin.store,.miniPin.shop,.miniPin.food').count(),0)
      assert.equal(await p.evaluate(()=>mapsTest.state.waypoint?.target.layerId),'store:market')
      if(!touch){
        await p.locator('#miniMap').focus();await p.keyboard.press('ArrowRight')
        const id=await p.locator('.miniFocus').getAttribute('data-point');await p.keyboard.press('Enter');await verify(id)
      }
      await open();await press('#clearDestination');await press('#close');await wait()
      await p.evaluate(()=>mapsTest.openStop('room303'));await p.waitForSelector('#miniRoom')
      await open();await p.fill('#guideSearch','车衣');await press('.layerRow[data-kind=wrap] .layerGo')
      await p.waitForSelector('#overlay',{state:'hidden'})
      assert(await p.evaluate(()=>mapsTest.state.inside?.room==='303 宿舍'&&mapsTest.state.waypoint?.target.layerId==='wrap:wrap-shop'))
      await p.evaluate(()=>mapsTest.openStop('gate'));await verify('wrap:wrap-shop')
      assert.deepEqual(report.errors,[]);console.log(device,'layer controls, navigation and indoor handoff passed')
    }catch(e){await snap('failure');throw e}finally{await p.close()}
  }
  assert.deepEqual(report.issues,[],'All enabled locations must have clickable map icons: '+report.issues.join('; '))
  report.passed=true
}catch(e){report.failure=e.message;throw e}
finally{
  await browser.close()
  report.changed=inputs.filter(f=>hash(f)!==report.sources[f])
  if(report.changed.length)report.passed=false
  if(out)writeFileSync(`${out}/results.json`,JSON.stringify(report,null,2)+'\n')
  assert.deepEqual(report.changed,[],'Map inputs changed during verification')
  if(report.passed)console.log(`PASS: ${report.layouts.length} layouts, ${report.routes.length} route checks, no browser errors or source drift`)
}
