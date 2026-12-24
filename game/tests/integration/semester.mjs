import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {build} from 'vite'
import {viteSingleFile} from 'vite-plugin-singlefile'
import {compressModels} from '../../tools/build/offline-game.mjs'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'
import {cards,courses,practiceSet} from '../../src/gameplay/study/medical-cards.js'

const dir='local/test-output/semester'
mkdirSync(dir,{recursive:true})
assert.equal(cards.length,30);assert.equal(new Set(cards.map(c=>c.id)).size,30)
for(const k of Object.keys(courses))assert.equal(practiceSet(new Map(),k).length,6)
for(const c of cards)assert.equal(new Set(c.choices).size,3)
const probe={name:'semester-test',enforce:'pre',transform(code,id){
  if(id.endsWith('/src/core/main.js'))return code.replace('openStop(firstStop)',`window.term={
    state,ui,sites,openStop,proximity,hero,socialLife,named,herd,swans,cats,enter,start,finish,travel,freePlay,stops,
    advance(n){for(let i=0;i<n;i++)session?.update(t+=.1,.1)},
    face(yaw){heading=state.yaw=yaw;hero.root.rotation.set(0,-yaw,0)},
    get steering(){return keys.has('KeyA')},
    alignment(){return vec(0,0,-1).applyQuaternion(hero.root.quaternion).dot(vec(Math.sin(heading),0,-Math.cos(heading)))},
    near(p){pos.set(p.x,p.y??floorAt(p.x,p.z),p.z);lastHud=-1;proximity()},
    approach(id){
      const p=named.people.find(p=>p.id===id),at=p.root.position
      if(!p.placed||!p.root.visible)return false
      for(const d of [1.4,1.1,.92,1.8])for(const a of [0,.55,-.55,1.4,-1.4,Math.PI]){
        const x=at.x+d*Math.sin(a),z=at.z+d*Math.cos(a),y=floorAt(x,z)
        if((state.inside?.world||world).capsuleIntersect(new Capsule(vec(x,y+.346,z),vec(x,y+1.42,z),.335)))continue
        this.near({x,y,z});state.yaw=heading=-a
        if(state.near?.label.includes(p.profile.name))return true
      }
      return false
    },
    tower(){lookoutTime=13;windAt=13.01},get time(){return t}}
    Object.assign(state,{hour:11,syncClock:false,timeScale:0,quiet:false,crowdDensity:1,weather:0})
    openStop(firstStop)`)
}}
const {output}=await build({configFile:false,plugins:[probe,viteSingleFile()],build:{write:false},logLevel:'error'})
const html=compressModels(output.find(f=>f.fileName==='index.html').source)
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1200,height:760},hasTouch:true})
  page.setDefaultTimeout(16000)
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
  await page.route('**/*',r=>r.request().isNavigationRequest()?r.fulfill({contentType:'text/html',body:html}):r.abort())
  await page.goto('http://semester.test/#guard');await page.waitForFunction(()=>window.term&&document.querySelector('#load[hidden]'),null,{timeout:90000})
  const click=s=>page.locator(s).click(),tick=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
  const go=async key=>{await page.evaluate(k=>term.openStop(k),key);await tick()}
  const shot=async id=>{
    const b=await page.screenshot({path:`${dir}/${id}.png`})
    assert(new Set(PNG.sync.read(b).data).size>85,id+' blank')
    assert(await page.evaluate(()=>!Array.from(document.querySelectorAll('dialog[open],#clubGame,.cg-actions')).some(o=>o.scrollWidth>o.clientWidth+2)),id+' overflow')
    assert.deepEqual(errors,[])
  }
  const noLaunch=async()=>assert.equal(await page.locator('#student-life,#journal-clubs,#journal-union,#club-list,#union-plan,#free-swim,#free-dragon,#free-race,#free-cup,#free-dance,#free-comic,#free-service,[id^="play-club"]').count(),0)
  await page.keyboard.press('Escape');await page.waitForSelector('#resume');await noLaunch();await click('#resume');await tick()
  await page.keyboard.press('j');await page.waitForSelector('#playNow');await noLaunch();await click('#playNow');await noLaunch()
  assert(await page.isVisible('#free-exam')&&await page.isVisible('#free-exercise'));await click('#close');await tick()
  for(const key of ['clubs','clubBattle','union','clubSwim']){
    await go(key);assert(!await page.evaluate(()=>term.state.activity||term.state.paused||term.state.swim))
  }
  assert(await page.evaluate(()=>{term.freePlay('clubBattle');term.start('clubBattle');return !term.state.activity&&!term.state.inside}))
  async function visit(id,key,hour){
    await page.evaluate(({key,hour})=>{
      term.state.hour=hour
      const stop=term.stops[key]
      if(!stop)term.openStop(key)
      else if(stop.site!=null)term.enter(term.sites[stop.site],stop.room)
      else term.travel({...stop,z:stop.z+1.35})
    },{key,hour});await tick()
    if(id!=='a-ze')assert(await page.evaluate(id=>term.approach(id),id),id+' missing at '+key)
    await tick();await click('#interact')
  }
  await visit('xu-xinyi','club',13);assert.equal(await page.locator('#named-clubBattle').count(),0)
  await click('#named-union');await click('#union-swap');await page.selectOption('#union-promo','2');await page.selectOption('#union-team','2')
  assert(await page.isDisabled('#union-next'));await page.selectOption('#union-team','0');await click('#union-next');await shot('union')
  await click('#union-next');await tick();assert(await page.evaluate(()=>!term.state.activity&&term.state.inside.room==='社团活动室'))
  await visit('xu-xinyi','studio',17);await click('#named-clubBattle');await shot('invitation');await click('#decline');await tick()
  assert(await page.evaluate(()=>!term.state.activity&&!term.state.memory.has('clubBattlePlays')))
  await click('#interact');await click('#named-clubBattle');await page.evaluate(()=>term.state.hour=11);await click('#accept');await tick()
  assert(!await page.evaluate(()=>term.state.activity))
  await visit('xu-xinyi','studio',17);await click('#named-clubBattle');await click('#accept');await tick();await click('.cg-actions button[data-dir="0"]');await tick()
  // The dance battle lasts a whole song of sixteen bars.
  for(let i=0;i<10&&!await page.locator('#clubGame[data-mode="done"]').count();i++)await page.evaluate(()=>term.advance(100))
  await page.waitForSelector('#clubGame[data-mode="done"]');await shot('competition')
  assert.equal(await page.evaluate(()=>term.state.memory.get('union:events')),1)
  await click('.cg-exit');await tick()
  const visits=[['clubDance','xu-xinyi','studio',16],['clubBattle','xu-xinyi','studio',19],['clubBasket','chen-yuhang','arena',15],['clubBadminton','liang-jiawen','badminton',19],['clubTable','zhou-yuan','club',17],['clubDragon','a-ze','dragon',10],['clubSwim','a-ze','dragon',10]]
  for(const [i,[kind,id,stop,hour]] of visits.entries()){
    if(i===4)await page.setViewportSize({width:390,height:844})
    await visit(id,stop,hour);await click((id==='a-ze'?'#ms-':'#named-')+kind)
    const before=await page.evaluate(i=>{term.face([0,2.74,Math.PI,-2.22][i%4]);return term.state.pos.toArray()},i)
    await click('#accept');await tick();assert.equal(await page.evaluate(()=>term.state.activity),kind)
    await click('.cg-actions button[data-dir="0"]')
    await page.evaluate(()=>term.advance(8));await tick();await shot(kind)
    await page.keyboard.down('a')
    await page.keyboard.press('Escape');await tick();assert.equal(await page.evaluate(()=>term.state.activity),null)
    const after=await page.evaluate(()=>term.state.pos.toArray())
    assert(Math.hypot(...before.map((n,i)=>n-after[i]))<.35,kind+' moved on exit')
    assert(await page.evaluate(()=>term.alignment()>.99999),kind+' reversed on exit')
    await page.keyboard.down('a')
    assert(!await page.evaluate(()=>term.steering),kind+' inherited the last steering key')
    await page.keyboard.up('a')
    await page.keyboard.down('a');assert(await page.evaluate(()=>term.steering));await page.keyboard.up('a')
    await page.keyboard.down('w');await tick();await page.keyboard.up('w')
    assert(await page.evaluate(()=>term.alignment()>.99999),kind+' reversed after stepping forward')
    console.log('Local conversation, play, return',kind)
  }
  // Orienteering starts from the same conversation but runs on the open campus.
  await visit('huang-zixuan','field',15.5);await click('#named-clubTrail');await click('#accept');await tick()
  assert.equal(await page.evaluate(()=>term.state.activity),null);assert(await page.locator('#mission').isVisible())
  for(let i=0;i<2;i++)await click('#mission header button');await tick();assert(!await page.locator('#mission').isVisible())
  await go('anatomy');await page.evaluate(()=>{
    const p=term.named.people.find(p=>p.id==='prof-bi');term.near({...p.root.position,z:p.root.position.z+.81})
  });await tick();await click('#interact');await click('#named-lesson');await shot('anatomy')
  for(let i=0;i<6;i++){
    const q=await page.locator('#modal .speech').innerText(),c=cards.find(c=>c.question===q)
    assert(c);await page.getByRole('button',{name:i?c.answer:c.choices[1],exact:true}).click()
    assert((await page.innerText('#med-feedback')).includes(c.why));await click('#med-next')
  }
  assert(await page.evaluate(()=>term.state.memory.get('med:anatomy-pass')))
  await click('#med-done');await click('#med-retry');await shot('mistakes');await click('#close');await tick()
  await go('auntie');await page.evaluate(()=>term.ui.auntie());await click('#seven-hot');await click('#cm-take')
  for(const id of ['oden','hot-noodles','chicken-set'])await click('#add-'+id)
  await click('#cm-cart');await shot('midnight-snacks');assert.match(await page.innerText('#modal'),/37/)
  await click('#close');await tick()
  await page.evaluate(()=>Object.assign(term.state,{hour:0,curfew:false}));await go('room303');await page.waitForSelector('#vault');await shot('night-entry')
  assert.equal(await page.evaluate(()=>term.state.inside),null)
  await page.keyboard.press('Escape');await page.evaluate(()=>term.state.hour=6);await go('room303')
  assert.equal(await page.evaluate(()=>term.state.inside.room),'303 宿舍')
  await go('summit');await page.evaluate(()=>{const random=Math.random;Math.random=()=>.3;term.tower();requestAnimationFrame(()=>{Math.random=random})});await page.waitForSelector('#towerWind');await shot('tower')
  await go('herd');await page.waitForFunction(()=>term.herd.animals.length>0)
  for(const id of ['lamb','calf']){
    await page.evaluate(id=>{const a=term.herd.animals.find(a=>a.species===id);term.near(a.root.position)},id)
    await tick();await click('#interact');await tick();await shot(id)
    assert.equal(await page.evaluate(id=>term.state.memory.get('feed:'+id),id),1)
  }
  await go('cat0');await click('#interact');await click('[data-action="paw"]');await tick();await shot('paw');await page.keyboard.press('Escape')
  await go('swans');await page.waitForFunction(()=>term.state.near?.label==='观察黑天鹅');await click('#interact');await shot('swans');await click('#swan-end')
  await go('mudan');await page.evaluate(()=>{const b=term.socialLife.seated.bench;term.near({x:b.x+.8*Math.sin(b.yaw),z:b.z-.8*Math.cos(b.yaw),y:.076})})
  await tick();await click('#interact');await page.waitForFunction(()=>term.socialLife.seated.phase==='glance');await shot('couple')
  await page.waitForFunction(()=>term.socialLife.seated.phase==='leaving');await page.keyboard.press('Escape')
  await page.reload();await page.waitForFunction(()=>window.term,null,{timeout:90000})
  const saved=await page.evaluate(()=>['union:events','med:anatomy-pass','feed:lamb','feed:calf','swans:pair','pavilion:awkward','tower-wind'].map(k=>term.state.memory.get(k)))
  assert.deepEqual(saved,[1,true,1,1,true,true,true]);assert.deepEqual(errors,[])
  const read=key=>page.evaluate(key=>term.state.memory.get(key),key)
  for(const key of ['exam','returned','clubBasketPlays','dinner:losses'])assert.equal(await read(key),undefined)
  await go('study');await page.evaluate(()=>term.near(term.state.inside.card.position));await tick()
  await click('#interact');await click('#ms-take');await tick()
  await go('court');await page.evaluate(()=>{const [x,z]=term.state.inside.guidePos;term.near({x,z:z+.8})});await tick()
  await click('#interact');await click('#ms-return');await click('#ms-dinner');assert(await page.isVisible('#bq-go0'))
  await click('#close');await tick();await go('lecture');await click('#interact');await click('#ms-read');await click('#ms-leave');await tick()
  await click('#interact')
  for(const n of [1,0,3,2])await click('#ms-answer'+n)
  assert(await page.isVisible('#ms-later'));assert.equal(await read('dinner:perfect'),true)
  await click('#ms-retry');for(let i=0;i<4;i++)await click('#ms-answer0')
  assert.equal(await read('exam'),1);assert.equal(await read('exam:failures'),1)
  await click('#ms-leave');await tick()
  await visit('chen-yuhang','arena',15);await click('#named-clubBasket');await click('#accept');await tick()
  for(let n=1;n<=2;n++){
    await page.keyboard.press('Space')
    // Nobody defends. The match is played to eleven, however long that takes.
    for(let i=0;i<20&&!await page.locator('#clubGame[data-mode="done"]').count();i++)await page.evaluate(()=>term.advance(300))
    await page.waitForSelector('#clubGame[data-mode="done"]')
    assert.equal(await read('dinner:losses'),n);assert.equal(await page.locator('.cg-dinner').count(),n===2?1:0)
  }
  await click('.cg-dinner button:first-child');await tick();await shot('invitations')
  assert.equal(await page.locator('[id^=bq-go]').count(),3);assert.equal(await read('clubBasketPlays'),2)
  await click('#close');await tick();await visit('chen-yuhang','arena',15);await click('#named-walk');await tick()
  await page.keyboard.press('j');await click('#journal-dinner');await click('#bq-go0')
  assert.match(await page.innerText('#bq-note'),/同行/);assert(await page.evaluate(()=>term.named.companion?.id==='chen-yuhang'))
  await click('#close');await tick();await click('#named-companion');await tick()
  await page.reload();await page.waitForFunction(()=>window.term&&document.querySelector('#load[hidden]'),null,{timeout:90000})
  assert.deepEqual(await page.evaluate(()=>[0,1,2].map(term.ui.dinner.book.route)),['card','perfect','rematch'])
  assert.deepEqual(errors,[]);console.log('Earned three invitations on a fresh game, retained perfect history, ignored abandoned match and preserved companion')
  writeFileSync(dir+'/results.json',JSON.stringify({saved,errors,medical:cards.length,clubGames:8},null,2))
  console.log('Student union, grades, professor, store, dorm, tower, herd, cat, swans, pavilion and reload passed')
}finally{await browser.close()}
