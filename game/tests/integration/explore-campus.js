import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {extname} from 'node:path'
import {pressHud} from '../presentation/hud-helper.mjs'
import {navigationPage} from '../world/navigation-page.mjs'
import sources from '../../data/manifests/sources.json' with {type:'json'}

const controls='#hudBar,#miniMap,#actions,#stick,#hudContext,#interact'
const tick=(p,n=3)=>p.evaluate(async n=>{while(n--)await new Promise(requestAnimationFrame)},n)
const at=(p,name)=>p.waitForFunction(s=>document.querySelector('#place').textContent.includes(s),name)
const near=(p,name)=>p.locator('#interact').filter({hasText:name}).waitFor()
async function hold(p,key,until){
  await p.keyboard.down(key)
  try{await until()}finally{await p.keyboard.up(key)}
}
async function joystick(p,until){
  const b=await p.locator('#stick').boundingBox(),cdp=await p.context().newCDPSession(p)
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+b.width/2,y:b.y+8}]})
  try{await until()}finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach()}
}

// The current game ships a selection of the survey photos. Decode the complete source set
// separately; an unshipped reference must never enter the offline player just for testing.
async function references(page){
  const stops=await page.evaluate(()=>tour.places.map(({name,photos})=>({name,photos})))
  assert.equal(stops.length,11)
  const keys=stops.flatMap(s=>s.photos)
  assert.equal(keys.length,23);assert.equal(new Set(keys).size,23)
  let decoded=0
  for(const key of [...keys,'map','teaching']){
    const [title,source,file]=sources[key],ext=extname(file)
    assert(title&&source&&/^\.(png|jpe?g)$/i.test(ext),key)
    let image
    try{image=readFileSync(new URL(`../../src/world/map/photos/${key}${ext}`,import.meta.url))}
    catch(error){
      // This single film still is deliberately excluded from Git. Never skip a tracked image.
      if(error.code!=='ENOENT'||key!=='towerRise'||file!=='towerRise.jpg')throw error
      console.log('Not tested: local-only towerRise.jpg absent');continue
    }
    assert(await page.evaluate(async src=>{
      const i=new Image();i.src=src;await i.decode();return i.naturalWidth>0&&i.naturalHeight>0
    },`data:image/${ext==='.png'?'png':'jpeg'};base64,${image.toString('base64')}`),key)
    decoded++
  }
  assert(decoded>=24);console.log(`Decoded ${decoded-2}/23 landmark photos plus map and teaching plan`)
  return stops
}

export async function exploreCampus(browser,{shot,layout,canvasCheck,changed,failures}){
  const serve=await navigationPage({probe:{name:'campus-tour',enforce:'pre',transform(code,id){
    if(!id.endsWith('/src/core/main.js'))return
    assert.equal(code.split('openStop(firstStop)').length,2)
    return code.replace('openStop(firstStop)',`state.syncClock=false;state.timeScale=0;state.quiet=true
      window.tour={state,places,sites,gateway,travel,busy:()=>garage.busy(t)}
      openStop(firstStop)`)
  }}})
  async function visit(hash,touch,work){
    const width=touch?390:1440,height=touch?844:900
    const page=await browser.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch})
    page.on('pageerror',e=>failures.push(e.message))
    page.on('console',m=>{if(m.type()==='error'||m.text().includes('Stale Blender bake'))failures.push(m.text())})
    const entry=await serve(page)
    page.on('request',r=>{if(!r.url().startsWith(entry)&&/^https?:/.test(r.url()))failures.push(r.url())})
    try{
      await page.goto(entry+'#'+hash)
      await page.waitForSelector('#load[hidden]',{state:'attached'})
      page.setDefaultTimeout(hash==='chunfeng'?15000:9000)
      const click=pressHud(page,touch),photo=name=>shot(page,`${width}-${name}`)
      await work({page,touch,click,photo})
      assert.deepEqual(failures,[])
    }catch(e){
      const state=await page.evaluate(()=>({place:document.querySelector('#place')?.textContent,modal:document.querySelector('dialog[open]')?.innerText.slice(0,250),
        near:window.tour?.state.near?.label,pos:window.tour?.state.pos?.toArray(),mode:window.tour?.state.mode})).catch(()=>null)
      console.error(hash,width,state,failures);await page.screenshot({path:`local/test-output/explore/${width}-${hash}-failed.png`}).catch(()=>{});throw e
    }finally{await page.close()}
  }
  async function residence({page:p,click,photo,touch}){
    await at(p,'春风园');const initial=await photo('residence');await layout(p,controls)
    await click('#directory')
    for(const term of ['春风原','德风书院','春风园']){
      await p.fill('#findSite',term)
      assert.deepEqual(await p.locator('.district .grid .cmd:visible').allTextContents(),['春风园','春风园中座','春风园南座'])
      assert.equal(await p.isVisible('#field-courtyard'),term!=='春风原')
    }
    await click('#site9');assert.match(await p.innerText('.head h2'),/春风园/);await click('#back');await click('#close')
    const bike=async()=>{
      if(touch){await click('#transport');await click('.ride-dial [aria-label="'+(await p.getAttribute('#transport','data-mode')==='walk'?'自行车':'步行')+'"]')}
      else await p.keyboard.press('b')
      await p.waitForFunction(()=>!tour.busy());await tick(p)
    }
    await bike();await p.waitForSelector('#transport[data-mode=bike]');await click('#view')
    assert.equal(await p.getAttribute('#view','title'),'第一人称')
    const profile=await photo('ride-side');assert(changed(initial,profile)>.3)
    const start=await p.evaluate(()=>tour.state.pos.toArray())
    const moved=()=>p.waitForFunction(([x,,z])=>Math.hypot(tour.state.pos.x-x,tour.state.pos.z-z)>2.6,start)
    if(touch)await joystick(p,moved);else await hold(p,'w',moved)
    assert(changed(profile,await photo('ride-moving'))>.08)
    await click('#view');assert.equal(await p.getAttribute('#view','title'),'第三人称')
    await click('#view');await bike();await p.waitForSelector('#transport[data-mode=walk]')
    assert.equal(await p.getAttribute('#view','title'),'第一人称')
    const door=()=>near(p,/^进入春风园$/)
    if(touch)await joystick(p,door);else await hold(p,'Shift',()=>hold(p,'w',door))
    assert(changed(initial,await photo('residence-door'))>.25)
    if(touch)await click('#interact');else await p.keyboard.press('e')
    await at(p,'春风园 · 1 楼大堂');await click('#directory');await click('#floor3')
    for(const [id,name] of [[29,'春风园中座'],[31,'春风园南座'],[9,'春风园']]){
      await click('#wing'+id);assert.equal(await p.innerText('.head h2'),name)
      assert.match(await p.innerText('#room2'),/303/);await layout(p,'.floors .cmd,.grid .cmd,.foot .cmd')
    }
    await click('#room2');await at(p,'303 宿舍');await photo('residence-303')
    await click('#leave');await at(p,'3 楼大堂');await click('#leave');await door()
    console.log('PASS 春风园',touch?'touch':'keyboard')
  }
  async function rooms({page:p,click,photo}){
    const directory=async()=>{await click('#directory');await p.waitForSelector('#findSite')}
    const leave=async()=>{await click('#leave');await p.waitForSelector('#leave',{state:'hidden'})}
    await p.keyboard.press('g');await p.waitForSelector('#findSite')
    assert.equal(await p.locator('.district .grid button').count(),46)
    for(const [query,expected] of [['教学办','行政楼'],['春华堂3栋','春华堂三栋'],['学生公寓 A','春草园南座'],['4102','春华堂四栋'],['5103','春华堂五栋']]){
      await p.fill('#findSite',query)
      assert.deepEqual(await p.locator('.district .grid .cmd:visible').allTextContents(),[expected],query)
    }
    await p.fill('#findSite','图书馆');await click('#site1');await click('#selectSeat')
    assert(await p.locator('#seats button').count()>0);await click('#close')
    await click('#miniMap');await click('.guideRow[data-key="13"] .guideRoute')
    await p.waitForSelector('#miniDistance');await p.waitForSelector('.miniPin.destination.edge')
    const destination=await p.evaluate(()=>({name:tour.state.waypoint.target.name,metres:tour.state.waypoint.way?.remaining}))
    assert.equal(destination.name,'图书馆');assert.match(String(Math.round(destination.metres)),/^6\d\d$/)
    assert.equal(await p.innerText('#miniDistance'),Math.round(destination.metres)+' 米')
    await click('#map');await photo('walk-directions');await click('#clearDestination');await click('#close')
    await directory();await click('#site19');assert.match(await p.innerText('dialog .note'),/秋实堂/)
    assert.equal(await p.locator('[id^=teachingWing]').count(),6)
    await click('#back');await click('#site17');await click('#room0');await at(p,'4102');await photo('classroom')
    await click('#leave');await at(p,'大堂');await leave()
    await directory();await click('#site8');await p.getByRole('button',{name:'学生厨房'}).click()
    await at(p,'学生厨房');await photo('kitchen');await click('#leave');await at(p,'大堂');await leave()
    const sites=await p.evaluate(()=>tour.sites.map(s=>s.name));assert.equal(sites.length,45)
    for(const [id,name] of sites.entries()){
      await directory();await click('#site'+id);await click('#lobby');await p.waitForSelector('#leave')
      await at(p,name+' · ');await at(p,'楼大堂');assert.equal(await p.evaluate(()=>tour.state.inside.site.id),id)
      await leave();await near(p,/^进入/)
    }
    console.log('PASS all 45 lobbies, library navigation and teaching wings')
    await directory();await click('#site22');await click('#room2');await at(p,'观景台')
    const lookout=await photo('lookout');await hold(p,'a',()=>p.waitForTimeout(660))
    assert(changed(lookout,await photo('lookout-turn'))>.24)
    await click('#interact');await at(p,'楼大堂');await leave()
    await click('#weather');await click('#envTab1');await click('#env-quiet');await click('#envDone')
    assert.equal(await p.evaluate(()=>tour.state.quiet),false)
    await directory();await click('#site8');await click('#floor3');await click('#room2');await at(p,'303 宿舍')
    await p.waitForFunction(()=>!document.querySelector('#scene').getAnimations().length)
    const dorm=await photo('dorm');await p.keyboard.press('v');await tick(p)
    assert(changed(dorm,await photo('first-person'))>.18);await p.keyboard.press('v')
    await hold(p,'w',()=>near(p,/^交谈$/));await p.keyboard.press('e')
    await p.waitForSelector('#bye');assert.match(await p.innerText('.head'),/室友/);await click('#bye')
    const side=await p.evaluate(()=>Math.sign(tour.state.inside.doors.find(d=>d.name==='卫浴').x))
    await hold(p,'w',()=>p.waitForFunction(()=>tour.state.pos.z< -3.35||tour.state.near?.label==='进入卫浴'))
    if(!await p.evaluate(()=>tour.state.near?.label==='进入卫浴'))await hold(p,side>0?'d':'a',()=>near(p,/进入卫浴/))
    await p.keyboard.press('e');await at(p,'卫浴');await photo('bath')
    await click('#leave');await at(p,'303 宿舍');await click('#leave');await at(p,'3 楼大堂');await leave()
    await directory();await click('#site0');await click('#room1');await at(p,'教学办');await photo('office')
    console.log('PASS lookout, dorm, roommate, bath and office')
  }
  async function overview(p,click,photo){
    await click('#overview');await p.waitForSelector('.ov-pin:visible')
    const initial=await photo('campus')
    assert(await p.locator('.ov-pin:visible').count()>=4)
    await click('#ov-angle');await tick(p,12)
    assert(changed(initial,await photo('plan'))>.085)
    await click('#ov-in');await click('#ov-angle');await tick(p,8)
    const {width:w,height:h}=p.viewportSize()
    await p.mouse.move(w*.39,h*.4);await p.mouse.down({button:'right'})
    await p.mouse.move(w*.6,h*.58,{steps:8});await p.mouse.up({button:'right'})
    assert(changed(initial,await photo('orbit'))>.065)
    await click('#ov-close');await p.waitForSelector('#ov-stage',{state:'detached'})
  }
  async function capture(p,click){
    await click('#snap');await click('#ph-shutter')
    const image=p.locator('#ph-review img');await image.waitFor()
    assert.equal(await image.evaluate(async i=>{await i.decode();return Math.max(i.naturalWidth,i.naturalHeight)}),1920)
    const file=p.waitForEvent('download');await click('#ph-save');assert.match((await file).suggestedFilename(),/\.jpg$/)
    await click('#ph-album');await p.waitForFunction(()=>document.querySelector('#ph-albumStatus').value.includes('已存'))
    await click('#ph-back');await click('#close')
    await click('#journal');await click('#album');await p.locator('.album-grid button').first().click()
    assert.equal(await p.locator('.album-detail img').evaluate(async i=>{await i.decode();return Math.max(i.naturalWidth,i.naturalHeight)}),1920)
    await click('#close')
  }
  async function desktop({page:p,click,photo}){
    await layout(p,controls);await canvasCheck(p);await overview(p,click,photo)
    const stops=await references(p),seen=new Set(),start=await photo('north')
    await hold(p,'d',()=>p.waitForFunction(()=>tour.state.pos.x-tour.gateway.x>2.95))
    await p.waitForFunction(()=>tour.state.speed<.05)
    await p.keyboard.press('b');await p.waitForFunction(()=>tour.state.mode==='bike'&&!tour.busy())
    await hold(p,'Shift',()=>hold(p,'w',()=>p.waitForFunction(()=>tour.state.pos.z< -3)))
    assert(changed(start,await photo('arrival'))>.24)
    assert(await p.evaluate(()=>Math.abs(tour.state.pos.x-tour.gateway.x)<5))
    await p.keyboard.press('b');await p.waitForFunction(()=>tour.state.mode==='walk'&&!tour.busy())
    await p.keyboard.press('Space');await p.waitForFunction(()=>tour.state.air);await p.waitForFunction(()=>!tour.state.air)
    const select=async key=>{await click('#map');await click(`.guideRow[data-key="${key}"] .guideGo`)}
    const remember=async i=>{
      const name=stops[i].name;await at(p,name)
      assert(!seen.has(name));seen.add(name)
    }
    await select('01');await remember(0)
    await p.goto(p.url().split('#')[0]+'#bridge');await remember(5)
    // #bridge is the west-bank photographic viewpoint. The landmark itself is on the deck.
    await photo('bridge-view');await p.evaluate(()=>tour.travel(tour.places[5]));await tick(p)
    assert(await p.evaluate(()=>tour.state.pos.y>3&&tour.state.arrival.name==='虹桥'))
    const bridge=await photo('bridge')
    await hold(p,'Shift',()=>hold(p,'w',()=>p.waitForFunction(()=>!tour.state.arrival)))
    assert(changed(bridge,await photo('bridge-crossing'))>.08)
    for(const [index,key] of [[6,'17'],[1,'11'],[2,'12'],[3,'13'],[7,'08'],[8,'09'],[9,'32'],[10,'22']]){
      await select(key);await remember(index)
    }
    await click('#directory');await click('#dock');await remember(4);assert.equal(seen.size,11)
    const lake=await photo('lake');await click('#time');await tick(p,20)
    assert(changed(lake,await photo('evening'))>.4)
    await click('#time');await tick(p,20);assert(changed(lake,await photo('night'))>.4)
    await click('#weather');await click('#envMoment1');await click('#envDone');await tick(p)
    await near(p,/景湖划船/);await click('#interact');await at(p,'景湖 · 划船')
    const boat=await photo('boat'),mooring=await p.evaluate(()=>tour.state.pos.toArray())
    await hold(p,'w',()=>p.waitForFunction(([x,,z])=>tour.state.boat&&Math.hypot(tour.state.pos.x-x,tour.state.pos.z-z)>8,mooring))
    assert(changed(boat,await photo('rowing'))>.08)
    await p.keyboard.press('e');await p.waitForFunction(()=>!tour.state.boat);await at(p,'景湖')
    for(const i of [1,2,3,0]){
      await click('#weather');await click('#sky'+i);await tick(p)
      assert.equal(await p.evaluate(()=>tour.state.weather),i);await photo('weather'+i)
    }
    await capture(p,click)
    const itinerary=[...seen].join('、')
    await click('#journal');await click('#writeDiary');await p.fill('#diaryForm textarea',itinerary)
    await click('#saveDiary');await click('#close');await click('#sound');await click('#sound')
    await p.keyboard.press('Escape');await click('#home');await at(p,'北大门')
    await p.reload();await p.waitForSelector('#load[hidden]',{state:'attached'});await click('#journal')
    assert.equal(await p.innerText('#personal span'),itinerary);await photo('journal')
    await click('#album');assert.equal(await p.locator('.album-grid button').count(),1)
    console.log('PASS gate, bridge, 11 landmarks, 23 photo references, boat, weather, photo and diary reload')
  }
  async function mobile({page:p,click,photo}){
    await canvasCheck(p);await overview(p,click,photo);await capture(p,click)
    const before=await photo('mobile');await joystick(p,()=>p.waitForFunction(()=>tour.state.pos.z<44.5))
    const walked=await photo('walking');assert(changed(before,walked)>.05)
    await p.mouse.move(138,371);await p.mouse.down();await p.mouse.move(336,420,{steps:6});await p.mouse.up()
    assert(changed(walked,await photo('turned'))>.3)
    for(const [width,height] of [[390,844],[320,640],[844,390],[1024,768]]){
      await p.setViewportSize({width,height});await tick(p);await layout(p,controls)
      await click('#miniMap');await p.waitForSelector('.poi:visible');assert.equal(await p.locator('.guideRow').count(),46)
      await layout(p,'.poi');await click('#close')
    }
    console.log('PASS touch camera, photograph, walking, orbit and four map layouts')
  }
  const only=process.env.ROOMS_ONLY?'rooms':process.env.CHUNFENG_ONLY?'residence':process.argv.find(s=>s.startsWith('--section='))?.split('=')[1]
  assert(!only||['rooms','residence','desktop','touch'].includes(only))
  if(!only||only==='residence')for(const touch of [false,true])await visit('chunfeng',touch,residence)
  if(!only||only==='rooms')await visit('north',false,rooms)
  if(!only||only==='desktop')await visit('north',false,desktop)
  if(!only||only==='touch')await visit('north',true,mobile)
}
