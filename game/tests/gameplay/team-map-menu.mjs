// Real phone menu and party launch regression. The probe is read-only.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'
import {campusMaps} from '../../src/gameplay/party/games/campus-maps.js'
import {stadium,tower} from '../../src/world/map/layout.js'

const out='local/test-output/team-map-menu'
mkdirSync(out,{recursive:true})
const probe={name:'team-map-menu-probe',enforce:'pre',transform(code,id){
  if(!id.endsWith('/src/core/main.js'))return
  const anchor='openStop(firstStop)'
  if(!code.includes(anchor))throw Error('position probe anchor missing')
  return code.replace(anchor,`window.teamMapQA=()=>({
    pos:pos.toArray(),eye:camera.position.toArray(),arrival:state.arrival?.name??'',
    rifle:session?.stage?.actors?.map(a=>a.pos.toArray())??[],
    water:scene.children.filter(o=>o.name==='WaterFighter').map(o=>o.position.toArray()),
    balloons:scene.children.filter(o=>o.name==='SaluteBalloon').map(o=>o.position.clone().project(camera).toArray())
  })
  ${anchor}`)
}}
const server=await createServer({configFile:false,publicDir:false,cacheDir:out+'/vite',plugins:[probe],logLevel:'error',
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null,forwardConsole:false}})

const viewportFor=touch=>touch?{width:390,height:844}:{width:1180,height:720}
assert.deepEqual(campusMaps.map(m=>m.id).sort(),['hong','lake','library','tower'])
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2])
function mapCheck(read,map,kind){
  const players=kind==='rifle'?read.rifle:[read.pos,...read.water]
  assert.equal(players.length,8,`${map.name} ${kind} player count`)
  assert(players.some(p=>distance(p,read.pos)<.1),'player position missing from roster')
  assert(distance(read.eye,read.pos)<1.1,'camera not at player position')
  const sides=[0,0],limit=kind==='rifle'?32:29
  const checks=players.map(p=>{
    const distances=map.ends.map(([x,z])=>Math.hypot(p[0]-x,p[2]-z))
    const side=Number(distances[1]<distances[0]),field=Math.hypot(p[0]-stadium.x,p[2]-stadium.z)
    assert(distances[side]<limit+.2,`${kind} ${map.name}: ${p} outside selected area`)
    assert(field>130,`${kind} near athletics field at ${p}`)
    sides[side]++
    const towerDistance=Math.hypot(p[0]-tower[0],p[2]-tower[1])
    if(kind==='rifle')assert(towerDistance>=15.99,`rifle spawn near podium: ${p}`)
    return {side,nearestEnd:distances[side],stadiumDistance:field,towerDistance}
  })
  assert.deepEqual(sides,[4,4],`${kind} ${map.name}: not four players on each side`)
  return {position:read.pos,ends:map.ends,sides,checks}
}

async function imageEvidence(page,file){
  const image=PNG.sync.read(await page.screenshot({path:`${out}/${file}`})),colors=new Set()
  for(let i=0;i<image.data.length;i+=400)colors.add(image.data.readUInt32BE(i))
  assert(colors.size>140,`${file} appears blank`)
  const {width,height,data}=image,stats={file,colors:colors.size,width,height}
  // Ignore the top HUD, roster and foreground weapon when looking for a solid wall.
  if(/-(rifle|water)-(hong|tower|lake|library)\.png$/.test(file)){
    const counts=new Map();let samples=0,largest=0
    for(let y=Math.round(height*.32);y<height*.55;y+=2)for(let x=Math.round(width*.15);x<width*.85;x+=2){
      const rgb=data.readUInt32BE((y*width+x)*4),n=(counts.get(rgb)??0)+1
      counts.set(rgb,n);samples++;largest=Math.max(largest,n)
    }
    stats.view={samples,colors:counts.size,dominant:largest/samples}
  }
  return stats
}

async function runViewport(browser,touch,report){
  const viewport=viewportFor(touch),label=touch?'touch':'desktop',context=await browser.newContext({viewport,isMobile:touch,hasTouch:touch})
  const page=await context.newPage(),row={label,viewport,rifle:[],water:[],balloons:null,errors:[]}
  report.viewports.push(row)
  // This Windows host reports touch hardware even for mouse-only Chrome contexts.
  if(!touch)await page.addInitScript(()=>Object.defineProperty(navigator,'maxTouchPoints',{value:0}))
  page.on('pageerror',e=>{row.errors.push(e.message);console.error(label,e.message)})
  page.on('console',m=>{if(m.type()==='error'){row.errors.push(m.text().slice(0,500));console.error(label,m.text().slice(0,500))}})
  page.setDefaultTimeout(45000)
  const press=el=>touch?el.tap():el.click()
  const click=selector=>press(page.locator(selector))
  const text=selector=>page.locator(selector).innerText()
  const read=()=>page.evaluate(()=>teamMapQA())
  const frames=n=>page.evaluate(async n=>{while(n-->0)await new Promise(requestAnimationFrame)},n)
  const snap=name=>imageEvidence(page,`${label}-${name}.png`)
  async function load(){
    await page.goto(server.resolvedUrls.local[0],{timeout:90000})
    await page.waitForSelector('#enterCampus:enabled,#load[hidden]',{state:'attached',timeout:90000})
    if(await page.locator('#load').isVisible())await click('#enterCampus')
    await page.waitForSelector('#load[hidden]',{state:'attached',timeout:90000})
    await page.waitForFunction(()=>typeof window.teamMapQA==='function')
    await page.waitForSelector('#transport[data-mode="walk"]',{state:'attached'})
    assert.equal(await page.locator('body.hud-touch').count(),Number(touch),'input mode mismatch')
    console.log(label,'campus', (await read()).pos)
  }
  async function phone(){
    await click('#phone');await page.waitForSelector('#handset[open]')
  }
  async function races(){
    await click('#handset .ph-app[data-app="races"]')
    await page.waitForSelector('#handset .ph-page h2')
    assert.equal(await text('#handset .ph-page h2'),'赛事')
  }
  async function leaveParty(){
    await click('#partyHud .pt-exit');await page.waitForSelector('#partyHud',{state:'detached',timeout:30000})
  }
  async function rifleMap(map){
    await phone();await races();await press(page.getByRole('button',{name:'选择人数和模式',exact:true}))
    await page.waitForSelector('#partyLobby[open]')
    const card=()=>page.locator('.pl-card[data-game="shootout"]')
    await card().locator('select[name="map"]').selectOption(map.id)
    await card().locator('select[name="mode"]').selectOption('4v4')
    assert.equal(await card().locator('select[name="map"]').inputValue(),map.id)
    assert.equal(await card().locator('select[name="mode"]').inputValue(),'4v4')
    assert.equal(await card().locator('select[name="seats"]').inputValue(),'8')
    if(!row.rifle.length)await snap('rifle-menu')
    await press(card().getByRole('button',{name:'开始',exact:true}))
    await page.waitForSelector('#partyHud')
    await page.waitForFunction(()=>document.querySelectorAll('.pt-roster li').length===8)
    const state=await read(),roster=await page.locator('.pt-roster li em').allTextContents()
    await page.waitForFunction(()=>!document.querySelector('#partyHud .pt-card[data-show="intro"]'),null,{timeout:90000})
    await page.waitForSelector('.rf-bar')
    const hud=await text('#partyHud header p'),ammo=await text('.rf-bar em'),evidence=await snap(`rifle-${map.id}`)
    const result={map:map.id,name:map.name,state,hud,roster,ammo,evidence}
    row.rifle.push(result)
    result.location=mapCheck(state,map,'rifle')
    assert(evidence.view.dominant<.9,`${label} rifle ${map.id} view obstructed at ${state.pos}`)
    for(const team of ['橙','蓝'])assert.equal(roster.filter(s=>s.includes(team)).length,4)
    assert(hud.includes(map.name),`rifle HUD missing ${map.name}`)
    assert.match(ammo,/步枪\s+30\s*\/\s*30/)
    assert(distance((await read()).pos,state.pos)<.3,'player moved before input')
    await leaveParty()
    console.log(label,'rifle',map.id,state.pos,hud)
  }
  async function leaveMission(){
    const quit=page.locator('#mission button[aria-label="放弃任务"]')
    await press(quit);await press(quit);await page.waitForSelector('#mission',{state:'hidden'})
  }
  async function waterMap(map){
    await phone();await races()
    if(!row.water.length)assert.equal(await page.locator('#handset select[name="waterMap"]').inputValue(),'hong')
    await page.locator('#handset select[name="waterMap"]').selectOption(map.id)
    await page.locator('#handset select[name="waterSeats"]').selectOption('8')
    assert.equal(await page.locator('#handset select[name="waterMap"]').inputValue(),map.id)
    assert.equal(await page.locator('#handset select[name="waterSeats"]').inputValue(),'8')
    if(!row.water.length)await snap('water-menu')
    await click('#water-start');await page.waitForSelector('#fpsLayer')
    await page.waitForSelector('#mission');await frames(2)
    const state=await read(),title=await text('#mission header'),score=await text('.fp-score')
    const result={map:map.id,name:map.name,state,title,score};row.water.push(result)
    await page.waitForFunction(()=>document.querySelector('#mission time')?.textContent.startsWith('1:'),null,{timeout:90000})
    result.evidence=await snap(`water-${map.id}`)
    result.location=mapCheck(state,map,'water')
    assert(result.evidence.view.dominant<.9,`${label} water ${map.id} view obstructed at ${state.pos}`)
    assert.equal(state.arrival,map.name,`water arrival mismatch for ${map.id}`)
    assert.equal(result.location.checks[0].side,0,'player did not start on blue side')
    assert.match(title,/水枪大战/);assert.match(score,/蓝队|橙队/)
    assert(distance((await read()).pos,state.pos)<.3,'water player moved before input')
    await leaveMission();await page.waitForSelector('#fpsLayer',{state:'detached'})
    console.log(label,'water',map.id,state.pos,title)
  }
  async function balloons(){
    await click('#pause');await click('#secret');await page.fill('#secretCode','panzer');await click('#applyCode')
    await page.waitForSelector('#transport[data-mode="tank"]',{state:'attached'})
    assert.equal(await page.locator('#demolitionHud').count(),0)
    await snap('tank')
    await phone();await click('#handset .ph-app[data-app="events"]')
    await page.waitForSelector('#handset .ph-page h2')
    const event=page.locator('#handset .ph-card').filter({hasText:'礼炮打气球'}).first()
    await press(event.getByRole('button',{name:'参加',exact:true}));await page.waitForSelector('.salute-sight')
    await page.waitForSelector('#mission');await frames(3)
    assert.match(await text('#mission header'),/礼炮打气球/)
    const w=viewport.width,h=viewport.height
    let x=w*.46,y=h*.52
    if(!touch)await page.mouse.move(x,y)
    await frames(2)
    const drag=async(dx,dy)=>{
      if(!touch){x+=dx;y+=dy;await page.mouse.move(x,y,{steps:5})}
      else{
        const cdp=await context.newCDPSession(page)
        const send=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points})
        try{
          await send('touchStart',[{x,y}]);await send('touchMove',[{x:x+dx,y:y+dy}]);await send('touchEnd',[])
        }finally{await cdp.detach()}
      }
      await frames(2)
      return read()
    }
    const before=await read(),beforeShot=await snap('balloons-before')
    assert.equal(before.balloons.length,20)
    const aimX=touch ? .0072 : .00235,aimY=touch ? .0054 : .00235
    const right=await drag(.14/aimX,0),up=await drag(0,-.12/aimY)
    // A scene point travels left and down on screen as the centered sight turns right and up.
    const sample=before.balloons.findIndex(([a,b,z])=>z>0&&z<1&&Math.abs(a)<.92&&Math.abs(b)<.92)
    assert(sample>=0,'no balloon in the initial camera view')
    const path=[before,right,up].map(r=>r.balloons[sample])
    assert(path[1][0]<path[0][0]-.065&&path[2][1]<path[1][1]-.075,`wrong aim motion: ${JSON.stringify(path)}`)
    const cross=await page.locator('.salute-sight').boundingBox(),canvas=await page.locator('#scene').boundingBox()
    assert(cross&&canvas&&Math.abs(cross.x+cross.width/2-(canvas.x+canvas.width/2))<1&&Math.abs(cross.y+cross.height/2-(canvas.y+canvas.height/2))<1,'salute sight left center')
    const afterAim=await snap('balloons-aim')
    const aspect=w/h
    const nearest=rows=>rows.filter(([a,b,z])=>z>0&&z<1&&Math.abs(a)<1&&Math.abs(b)<1)
      .sort(([a,b],[c,d])=>Math.hypot(a*aspect,b)-Math.hypot(c*aspect,d))[0]
    for(let i=0;i<3;i++){
      const target=nearest((await read()).balloons);assert(target,'no visible balloon after aiming')
      if(Math.hypot(target[0]*aspect,target[1])<.085)break
      const dx=Math.atan(target[0]*aspect*.51)/aimX,dy=-Math.atan(target[1]*.51)/aimY
      await drag(Math.max(-x+20,Math.min(w-x-20,dx)),Math.max(-y+80,Math.min(h-y-90,dy)))
    }
    await page.waitForSelector('#tankFire:enabled')
    if(touch)await click('#tankFire');else await page.keyboard.press('x')
    await page.waitForSelector('#tankFire:disabled',{timeout:9000})
    const afterFire=await snap('balloons-fire')
    await page.waitForFunction(()=>teamMapQA().balloons.length<20&&/命中 [1-9]/.test(document.querySelector('#mission .mi-bar span').textContent),null,{timeout:8000})
    assert(await page.locator('#mission').isVisible(),'balloon mission ended before fire could be observed')
    const bar=await text('#mission .mi-bar'),fireHud=await text('#mission'),remaining=(await read()).balloons.length
    assert.equal(Number(bar.match(/\d+/)?.[0]),20-remaining)
    if(touch)await leaveMission();else await page.keyboard.press('f')
    await page.waitForSelector('#mission',{state:'hidden'});await page.waitForSelector('.salute-sight',{state:'detached'})
    await page.waitForSelector('#scene:not(.mouse-aim)');assert.equal((await read()).balloons.length,0)
    if(touch)await press(page.locator('#interact').filter({hasText:'下车'}))
    await page.waitForSelector('#transport[data-mode="walk"]',{state:'attached'});await frames(2)
    const finish=await snap('balloons-finished')
    row.balloons={path,afterAim,bar,remaining,fireHud,beforeShot,afterFire,finish,finished:true}
    console.log(label,'balloons',bar,'finished')
  }
  const attempt=async(name,fn)=>{
    try{await fn()}catch(error){
      const status=await page.evaluate(()=>({text:document.body.innerText.slice(-650),location:window.teamMapQA?.()})).catch(()=>null)
      row.errors.push({name,message:error.message,status});console.error(label,name,error.message.slice(0,500),status?.text)
      await page.screenshot({path:`${out}/${label}-failed-${name}.png`}).catch(()=>{})
      await load()
    }finally{save()}
  }
  try{
    await load()
    await attempt('balloons',balloons)
    for(const map of campusMaps)await attempt('rifle-'+map.id,()=>rifleMap(map))
    for(const map of campusMaps)await attempt('water-'+map.id,()=>waterMap(map))
  }catch(error){row.errors.push(error.stack||error.message);console.error(label,error.stack||error.message)}
  finally{await context.close()}
}

const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader','--mute-audio']})
const report={viewports:[]}
const save=()=>writeFileSync(`${out}/report.json`,JSON.stringify(report,null,2))
try{
  await server.listen()
  for(const touch of [false,true])await runViewport(browser,touch,report)
  save()
}finally{await browser.close();await server.close()}
const problems=report.viewports.reduce((n,row)=>n+row.errors.length+Number(!row.balloons?.finished)+Math.max(0,8-row.rifle.length-row.water.length),0)
assert.equal(problems,0,`${problems} team map menu failures, see ${out}/report.json`)
console.log('Team map menu PASS',out)
