import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {PNG} from 'pngjs'
import {chapters,photoLine} from '../../src/narrative/events/unsigned-orders.js'
import {endings} from '../../src/narrative/events/order-book.js'
import {stops} from '../../src/narrative/characters/named-profiles.js'

// The hook only exposes inspection and collision-checked placement, never a story transition.
const out='local/test-output/order-epilogue'
mkdirSync(out,{recursive:true})
const report={rows:[]}
const persist=()=>writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n')
const cases=[
  ['wang-shift',1,'J',18.98,'patrol',0,{late:19.1,resume:6,back:'gate'}],
  ['luo-shift',5,'phone',17.98,'ruyi',0,{late:18.1,resume:15,back:'voice',ending:2,clues:2}],
  ['wang-wait',1,'J',20,'gate',0,{until:6}],
  ['chen-wait',2,'phone',12,'arena',0,{until:14}],
  ['xu-wait',3,'phone-journal',10,'studio',1,{until:15}],
  ['tan-wait',4,'phone',21,'bridge',1,{until:14}],
  ['luo-broadcast',5,'J',22,'voice',0,{until:15,ending:1,clues:3}],
  ['luo-headphones',5,'phone',16,'voice',0,{ending:2,clues:2}],
  ['luo-morning',5,'phone-journal',19.5,'voice',1,{rain:true,ending:0,clues:4}],
  ['wang-intro',1,'phone',4,'gate',0,{until:6,trail:true}],
  ['chen-intro',2,'J',10,'arena',0,{until:14,trail:true}],
  ['xu-intro',3,'phone',10,'studio',0,{until:15,trail:true}],
  ['tan-intro',4,'J',10,'bridge',0,{until:14,trail:true}],
  ['luo-night',5,'phone',15,'voice',0,{until:19.1,trail:true}],
  ['chen-court',2,'J',17,'court',1,{}],
  ['tan-rain',4,'phone',15,'library',0,{rain:true}],
  ['tan-snacks',4,'J',18,'snacks',0,{}]
]
const selected=process.argv.slice(2),list=cases.filter(([id])=>!selected.length||selected.includes(id))
assert(list.length&&selected.every(id=>cases.some(c=>id===c[0])))
const probe={name:'order-epilogue-observer',enforce:'pre',transform(source,id){
  if(!id.endsWith('/src/core/main.js'))return
  assert.equal(source.split('openStop(firstStop)').length,2)
  return source.replace('openStop(firstStop)',`openStop(firstStop)
    window.ep={state,quests,named,ui,sites,ground,get now(){return t},get m(){return quests.current},
      near(x,z,low=.9,high=2.5){
        for(let d=low;d<=high;d+=.37)for(const angle of [.43,-.43,1.25,-1.25,0,2.6,-2.6,Math.PI]){
          const px=x+d*Math.sin(angle),pz=z+d*Math.cos(angle),y=floorAt(px,pz)
          if((state.inside?.world??world).capsuleIntersect(new Capsule(new T.Vector3(px,y+.36,pz),new T.Vector3(px,y+1.43,pz),.335)))continue
          clear();pos.set(px,y,pz);state.yaw=heading=-angle;hero.root.rotation.y=angle;pitch=.14;camDist=3;lastHud=-1
          return [px,y,pz]
        }
        throw Error('No clear approach for '+x+','+z)
      }}
    Object.assign(state,{syncClock:false,timeScale:0,quality:1,chosenQuality:1,autoQuality:false,crowdDensity:1,quiet:false})`)
}}
const server=await createServer({configFile:false,logLevel:'error',plugins:[probe],cacheDir:out+'/vite',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false,forwardConsole:false},optimizeDeps:{entries:['src/core/main.js']}})
let browser
const stateOf=()=>{
  const {state,quests,m}=ep,s=quests.story.status(),mem=Object.fromEntries(JSON.parse(localStorage.getItem('smu:encounters:v2')||'[]'))
  return {hour:state.hour,rain:state.raining,inside:state.inside?.room,site:state.inside?.site.id,floor:state.inside?.floor,
    paused:state.paused,phone:state.phoneOpen,dialogs:[...document.querySelectorAll('dialog[open]')].map(d=>d.id),
    index:s.index,phase:s.phase,ready:s.order?.ready,action:s.action,wait:s.wait,near:state.near?.label,
    id:m?.id,goal:m?.goalLabel,ordered:m?.order?.to,job:{...quests.delivery.job.data},
    checkpoint:Object.fromEntries(Object.entries(mem).filter(([k])=>/^(order|unsigned|trail):/.test(k))),
    savedJob:JSON.parse(localStorage.getItem('smu:delivery:1')),mark:state.goalMark,wallet:ep.ui.commerce.account.total()}
}
async function run([id,index,via,hour,place,choice,options]){
  const spec=chapters[index],mobile=via!=='J',stamp=Date.now()
  const row={id,index,via,hour,place,choice,options,status:'running',events:[],shots:[],errors:[]}
  report.rows.push(row);persist();console.log('START',id)
  const viewport=mobile?(id==='tan-rain'?{width:844,height:390}:{width:390,height:844}):{width:1280,height:800}
  const page=await browser.newPage({viewport,hasTouch:mobile,isMobile:mobile,reducedMotion:'no-preference'})
  page.setDefaultTimeout(5500)
  page.on('pageerror',e=>row.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')row.errors.push(m.text().slice(0,320))})
  const touch=selector=>mobile?page.tap(selector):page.click(selector)
  const interact=()=>mobile?touch('#interact'):page.keyboard.press('e')
  const tick=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
  const stage=async name=>{
    const state=await page.evaluate(stateOf);row.events.push({name,...state});persist();return state
  }
  async function shot(suffix){
    const file=`${id}-${suffix}.png`
    const {data}=PNG.sync.read(await page.screenshot({path:`${out}/${file}`,timeout:9000}))
    const colors=new Set();for(let i=0;i<data.length-4;i+=300)colors.add(data.readUInt32BE(i))
    // The phone's close button sits outside its frame on wide screens.
    const overflow=await page.evaluate(()=>[...document.querySelectorAll('dialog[open]:not(#handset),#handset[open] :is(.ph-screen,.ph-shut),#orderJournal,.ph-letter,#modal button,.mi-choices button')]
      .filter(el=>{
        const rect=el.getBoundingClientRect()
        return el.clientWidth&&(el.scrollWidth>el.clientWidth+2||rect.left< -1||rect.right>innerWidth+1)
      }).map(el=>[el.id||el.className,el.scrollWidth-el.clientWidth]))
    row.shots.push({file,colors:colors.size,overflow});assert(colors.size>60,'blank screenshot');assert.deepEqual(overflow,[],file)
  }
  async function movie(closing=false){
    await page.waitForSelector('#orderShot[open]',{timeout:3600})
    const text=await page.innerText('#orderShot');assert(text.includes(`第 ${index+1} 章`),text)
    row[closing?'outro':'intro']=text
    if(closing&&index===5)await shot('outro')
    if(mobile)await touch('#orderShot button');else await page.keyboard.press('Space')
    await page.waitForSelector('#orderShot',{state:'detached'});await tick()
  }
  try{
    const log=[['phone:hello',true],['delivery:hint',true],['delivery:done',spec.after],['delivery:earned',123],['unsigned:chapter',index],['dinner:ending3',true]]
    for(let i=0;i<index;i++){
      const flag=chapters[i].choices.find(c=>c.flag.startsWith('clue')===(i<(options.clues??2))).flag
      log.push(['unsigned:'+flag,true]);if(i)log.push([`trail:${i}:done`,true])
    }
    if(!options.trail)log.push([`trail:${index}:done`,true])
    await page.addInitScript(({log,index,done})=>{
      if(localStorage.getItem('smu:delivery:1'))return
      localStorage.setItem('smu:encounters:v2',JSON.stringify(log))
      localStorage.setItem('smu:delivery:1',JSON.stringify({chapter:index,done,earned:123,stars:done*5,best:35}))
      localStorage.setItem('smu:sound-enabled:1','off')
    },{log,index,done:spec.after})
    await page.goto(server.resolvedUrls.local[0]+'#guard',{timeout:90000})
    await page.waitForFunction(()=>window.ep&&document.querySelector('#load[hidden]'),null,{timeout:120000})
    await page.evaluate(({hour,rain})=>Object.assign(ep.state,{hour,rain:rain?.8:0,weather:rain?4:0})&&true,{hour,rain:options.rain})
    await tick();const before=await stage('loaded');assert.equal(before.index,index)
    if(via==='J')await page.keyboard.press('j')
    else{await touch('#phone');await touch(`.ph-app[data-app="${via==='phone'?'orders':'journal'}"]`)}
    const journal=via!=='phone'
    if(journal)await touch('#journal-main')
    let button=journal?'#storyNext':'.ph-letter .ph-go'
    await page.waitForSelector(button);const action=await page.innerText(button)
    assert.equal(action.trim(),before.action);assert.equal(!!before.wait,options.until!=null)
    row.entryText=await page.innerText(journal?'#orderJournal':'.ph-letter')
    assert(row.entryText.includes(spec.dish)&&row.entryText.includes(spec.note));await shot('entry')
    if(options.until!=null){
      await touch(button);button='#storyNext';await page.waitForSelector(button)
      const after=await stage('waited');assert(Math.abs(after.hour-options.until)<.001);assert.equal(after.wait,false)
      assert.deepEqual(after.dialogs,['overlay']);assert.equal(after.phase,0)
      assert.equal((await page.innerText(button)).trim(),options.trail?'开始插曲':'开始配送')
      await shot('wait')
    }
    await touch(button);await movie()
    await page.waitForFunction(()=>!!ep.m)
    const start=await stage('started')
    assert(!start.paused&&!start.phone);assert.deepEqual(start.dialogs,[])
    if(options.trail){
      assert.equal(start.id,'order-trail');assert.equal(start.job.done,spec.after);assert.equal(start.phase,0)
      assert.equal(await page.evaluate(()=>ep.m.index),index);await shot('trail')
      await touch('#mission button');await touch('#mission button');await page.waitForFunction(()=>!ep.m)
      const canceled=await stage('cancelled');assert.equal(canceled.job.chapter,index);assert(!canceled.checkpoint[`trail:${index}:done`])
      row.status='pass';return
    }
    assert.equal(start.id,'delivery');assert.equal(start.ordered,spec.to);assert.equal(start.phase,1);assert.match(start.goal,/陶然轩/)
    // Moving across campus can trigger shader warm-up. Check the first game updates, not a wall-clock poll.
    await page.evaluate(()=>{const {x,z}=ep.m.goal;ep.near(x,z,1.6,4.6)});await tick()
    const carried=await stage('carrying');assert.equal(carried.phase,2)
    assert(carried.checkpoint['order:food']===100&&carried.checkpoint['order:pay']>0)
    if(options.late){await page.evaluate(h=>{ep.state.hour=h},options.late);await tick()}
    if(options.late){
      await page.evaluate(s=>ep.near(s.x,s.z,1.55,2.6),stops[place])
      await page.waitForFunction(id=>ep.named.people.find(p=>p.id===id)?.root.visible,spec.to)
      row.lateTarget=await page.evaluate(id=>{
        const p=ep.named.people.find(q=>q.id===id),a=p.root.position
        ep.near(a.x,a.z,1.7,2.4);return {id:p.id,name:p.profile.name,stop:p.stop.label}
      },spec.to)
      assert.equal(row.lateTarget.stop,stops[place].label)
      await page.waitForFunction(()=>!document.querySelector('#missionCall span')?.textContent)
      const missed=await stage('late');await shot('late')
      assert.equal(missed.ready,false);assert.equal(missed.phase,2);assert.equal(missed.job.done,spec.after)
      assert.equal(missed.wallet,carried.wallet);assert(!missed.near?.startsWith('把餐交给'),'late recipient still accepts orders')
      assert.equal(missed.mark,null);assert.match(missed.goal,/等待/)
      if(mobile){await touch('#phone');await touch('.ph-app[data-app="journal"]')}
      else await page.keyboard.press('j')
      await touch('#journal-main');await page.waitForSelector('#storyNext');await shot('carry-wait')
      assert.equal((await page.innerText('#storyNext')).trim(),`等到 ${String(options.resume).padStart(2,'0')}:00`)
      await touch('#storyNext');await page.waitForFunction(()=>!ep.state.paused&&!document.querySelector('dialog[open]'))
      await page.waitForFunction(()=>ep.quests.story.status().order.ready&&ep.state.goalMark)
      const resumed=await stage('resumed')
      assert.equal(resumed.hour,options.resume);assert.equal(resumed.phase,2);assert.equal(resumed.id,'delivery');assert.equal(resumed.ordered,spec.to)
      assert.equal(resumed.job.done,spec.after);assert.equal(resumed.wallet,carried.wallet)
      for(const k of ['food','pay','limit','motor'])assert.equal(resumed.checkpoint['order:'+k],carried.checkpoint['order:'+k],k)
      assert(resumed.checkpoint['order:seconds']>=carried.checkpoint['order:seconds'])
    }
    const stop=stops[options.back??place]
    if(stop.site!=null){
      await page.evaluate(site=>{const {x,z}=ep.sites[site];ep.near(x,z,1.65,5.5)},stop.site)
      await page.waitForFunction(()=>ep.state.near?.label.startsWith('送进去'))
      await stage('door');await interact();await page.waitForFunction(room=>ep.state.inside?.room===room,stop.room)
      await page.waitForFunction(()=>!document.querySelector('#scene').getAnimations().length)
    }else await page.evaluate(s=>ep.near(s.x,s.z,1.55,2.6),stop)
    await page.waitForFunction(id=>ep.named.people.find(p=>p.id===id)?.root.visible,spec.to)
    const target=await page.evaluate(id=>{
      const p=ep.named.people.find(p=>p.id===id),a=p.root.position
      ep.near(a.x,a.z,1.7,3.25)
      return {id:p.id,name:p.profile.name,stop:p.stop.label,placed:p.placed,visible:p.root.visible,down:p.down}
    },spec.to)
    row.target=target;assert.equal(target.stop,stop.label);assert(target.placed&&target.visible&&!target.down)
    await tick();await page.waitForFunction(()=>!document.querySelector('#missionCall span')?.textContent)
    const at=await stage('recipient');await shot('npc')
    assert.equal(at.ready,true)
    await page.waitForFunction(n=>ep.state.near?.label==='把餐交给'+n,target.name)
    await interact();await page.waitForSelector('#mi-choice0');const received=await stage('received')
    assert.equal(received.phase,3);assert.equal(received.job.done,spec.after+1);assert.equal(received.job.chapter,index)
    const receipt=await page.innerText('#modal');row.receipt=receipt
    assert(receipt.includes(spec.note));for(const [,line] of spec.lines)assert(receipt.includes(line),line)
    assert.deepEqual(await page.locator('.mi-choices button').allTextContents(),spec.choices.map(c=>c.label))
    if(index===5)assert.equal(receipt.includes(photoLine),log.some(([k])=>k==='unsigned:photo'))
    await shot('receipt')
    assert(received.job.earned>carried.job.earned)
    assert.equal(received.wallet-carried.wallet,received.job.earned-carried.job.earned)
    await touch('#mi-choice'+choice);await page.waitForSelector('#mi-done')
    assert((await page.innerText('#modal')).includes(spec.choices[choice].reply))
    const decided=await stage('chosen');assert.equal(decided.job.chapter,index+1);assert.equal(decided.savedJob.chapter,index+1)
    assert.equal(decided.wallet,received.wallet);assert.equal(decided.savedJob.done,spec.after+1)
    assert.equal(decided.checkpoint['unsigned:'+spec.choices[choice].flag],true);assert.equal(decided.checkpoint['order:phase'],0)
    await touch('#mi-done');await movie(true)
    if(index===5){
      await page.waitForSelector('#orderJournal');const [name,text]=endings[options.ending]
      const title=(await page.locator('#orderJournal h3').first().innerText()).trim()
      assert.equal(title,'结局 · '+name);assert((await page.innerText('#orderJournal')).includes(text));assert(row.outro.includes(name))
      assert.equal(await page.locator('#orderJournal .done').count(),6)
      row.ending=title;await shot('ending');await stage('ending')
    }else{await page.waitForFunction(()=>!ep.state.paused&&!document.querySelector('dialog[open]'));await stage('returned')}
    assert.deepEqual(row.errors,[]);row.status='pass'
  }catch(error){
    row.status='error';row.reason=error.stack?.slice(0,1300)||String(error)
    try{await stage('error');row.page=(await page.locator('body').innerText()).slice(-1100);await shot('failure')}catch{}
  }finally{
    row.durationMs=Date.now()-stamp;persist();console.log(row.status.toUpperCase(),id,row.reason||row.ending||row.target?.stop||'',row.errors)
    await page.close()
  }
}
try{
  console.log('OUTPUT',out);await server.listen()
  browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
  report.browser=browser.version()
  for(const test of list)await run(test)
}finally{
  await browser?.close();await server.close()
  persist()
  console.table(report.rows.map(({id,status,ending})=>({id,status,ending})))
  if(report.rows.some(r=>r.status!=='pass'||r.errors.length))process.exitCode=1
}
