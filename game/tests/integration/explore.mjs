import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { PNG } from 'pngjs'
import {mkdirSync} from 'node:fs'
import {exploreCampus} from './explore-campus.js'

const out='local/test-output/explore'
mkdirSync(out,{recursive:true})

const legacy=process.argv.includes('--legacy-survey')
assert(legacy||!process.env.GAME_URL,'GAME_URL targets the archived survey only: add --legacy-survey or unset GAME_URL for the current source test')
const url=process.env.GAME_URL||pathToFileURL('dist/index.html').href
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
const failures=[]
async function start(width,height,small=false){
  const page=await browser.newPage({viewport:{width,height},hasTouch:small,isMobile:small})
  page.setDefaultTimeout(9000)
  page.on('pageerror',e=>failures.push(String(e)))
  page.on('console',e=>{if(e.type()==='error')failures.push(e.text())})
  await page.goto(url)
  await page.locator('#load').waitFor({state:'hidden'})
  if(!process.env.ROOMS_ONLY){
    const mode=small?'mobile':'desktop'
    const overview=await shot(page,'campus-'+mode)
    assert(await page.locator('.pin3d:visible').count()>=4)
    await page.click('#reference');await page.locator('#atlas').evaluate(img=>img.decode());await page.click('#close')
    await page.click('#vertical');await page.waitForTimeout(150)
    assert(changed(overview,await shot(page,'plan-'+mode))>.085)
    await page.click('#zoomIn');await page.click('#oblique')
    await page.mouse.move(width*.4,height*.34);await page.mouse.down();await page.mouse.move(width*.59,height*.44,{steps:8});await page.mouse.up()
    assert(changed(overview,await shot(page,'orbit-'+mode))>.065)
  }
  await page.click('#walk');await page.waitForTimeout(200)
  return page
}
async function shot(p,name){
  const png=PNG.sync.read(await p.screenshot({path:`${out}/${name}.png`}))
  const colors=new Set(),samples=[]
  for(let y=png.height*.15|0;y<png.height*.85;y+=7)for(let x=png.width*.15|0;x<png.width*.85;x+=7){
    const i=(y*png.width+x)*4
    colors.add(png.data.readUInt32BE(i));samples.push(png.data[i])
  }
  assert(colors.size>160,`${name} is blank`)
  return samples
}
async function canvasCheck(page){
  const info=await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>{
    const c=document.querySelector('#scene'),ctx=document.createElement('canvas').getContext('2d')
    ctx.drawImage(c,0,0,96,54)
    const px=ctx.getImageData(0,0,96,54).data
    let lit=0,red=0,blue=0
    for(let i=0;i<px.length;i+=4){
      const [r,g,b,a]=px.subarray(i,i+4)
      if(a&&r+g+b>60)lit++
      if(r>g*1.4&&r>100)red++
      if(b>r*1.18&&b>130)blue++
    }
    resolve({lit,red,blue})
  })))
  console.log('WebGL canvas samples',info)
  assert(info.lit>4600&&info.red>220&&info.blue>60)
}
async function layout(p,sel){
  const errors=await p.locator(sel).evaluateAll(els=>{
    const boxes=els.filter(el=>el.offsetWidth).map(el=>[el.id||el.textContent,el.getBoundingClientRect()]),bad=[]
    for(const [i,[id,b]] of boxes.entries()){
      if(b.left<0||b.right>innerWidth+1||b.top<0||b.bottom>innerHeight+1)bad.push(`clipped ${id}`)
      for(const [name,c] of boxes.slice(i+1))if(Math.min(b.right,c.right)-Math.max(b.left,c.left)>.1&&Math.min(b.bottom,c.bottom)-Math.max(b.top,c.top)>.1)bad.push(`${id} overlaps ${name}`)
    }
    return bad
  })
  assert.deepEqual(errors,[])
}
const controls='#identity,nav,#map,#bearing,#actions,#stick,#directory,#leave'
function changed(a,b){return a.filter((v,i)=>Math.abs(v-b[i])>16).length/a.length}
async function desktop(){
  const p=await start(1440,900)
  await layout(p,controls);await canvasCheck(p)
  const startShot=await shot(p,'desktop')
  await p.keyboard.press('b');await p.keyboard.down('w')
  await p.waitForFunction(()=>document.querySelector('#count').textContent==='1 / 11')
  await p.keyboard.up('w');assert(changed(startShot,await shot(p,'arrival'))>.24)
  await p.keyboard.press('b');await p.keyboard.press('Space')
  await p.keyboard.press('m');await layout(p,'.poi');await shot(p,'map')
  await p.click('#original');await p.locator('#atlas').evaluate(i=>i.decode());await p.click('#atlas');await p.waitForSelector('#atlas.large')
  await p.click('#back');await p.click('#book')
  const items=p.locator('.item');assert.equal(await items.count(),11)
  await items.evaluateAll(imgs=>Promise.all(imgs.map(el=>el.querySelector('img').decode())))
  await shot(p,'journal');let images=0
  for(let i=0;i<11;i++){
    await items.nth(i).click();const first=await p.locator('.real').getAttribute('alt')
    do{
      await p.locator('.real').evaluate(img=>img.decode());images++
      if(!await p.locator('#next').count())break
      await p.click('#next')
    }while(await p.locator('.real').getAttribute('alt')!==first&&images<24)
    await p.click('#back')
  }
  assert.equal(images,23)
  await items.nth(5).click();await p.click('#pin');await p.waitForSelector('#marker');await p.click('#marker');await p.click('#travel')
  await p.waitForFunction(()=>document.querySelector('#count').textContent==='2 / 11')
  await shot(p,'bridge');await p.keyboard.press('b');await p.keyboard.down('w')
  await p.waitForFunction(()=>document.querySelector('#place').textContent!=='虹桥')
  await p.keyboard.up('w');await p.click('#journal');await items.nth(6).click();await p.click('#travel')
  await p.waitForFunction(()=>document.querySelector('#count').textContent==='3 / 11')
  await p.keyboard.up('w');assert.equal(await p.locator('#place').innerText(),'凌云塔')
  await p.keyboard.press('b')
  for(const i of [1,2,3,4,7,8,9,10]){
    await p.click('#journal');await items.nth(i).click();await p.click('#travel')
    await p.waitForFunction(id=>JSON.parse(localStorage.getItem('smu:places')).includes(id),i)
    if(i===4){
      const lake=await shot(p,'lake');await p.click('#time');await p.waitForTimeout(800)
      assert(changed(lake,await shot(p,'evening'))>.4);await p.click('#time');await p.waitForTimeout(850)
      assert(changed(lake,await shot(p,'night'))>.4)
      await p.click('#time');await p.click('#interact')
      await p.waitForFunction(()=>document.querySelector('#place').textContent.includes('划船'))
      const boat=await shot(p,'boat');await p.keyboard.down('w');await p.waitForTimeout(800);await p.keyboard.up('w')
      assert(changed(boat,await shot(p,'rowing'))>.08)
      await p.keyboard.press('e');await p.waitForFunction(()=>document.querySelector('#place').textContent==='景湖')
      for(const n of [1,2,3,0]){
        await p.click('#weather');await p.click('#sky'+n);await p.waitForTimeout(220);await shot(p,'weather'+n)
      }
    }
  }
  await p.click('#snap');await p.locator('.capture').evaluate(img=>img.decode())
  const download=p.waitForEvent('download');await p.click('#save');assert.match((await download).suggestedFilename(),/jpg$/)
  await p.click('#close');await p.click('#sound');await p.click('#sound');await p.keyboard.press('Escape');await p.click('#home')
  await p.reload();await p.locator('#load').waitFor({state:'hidden'})
  assert.equal(await p.locator('#count').innerText(),'11 / 11')
  console.log('Desktop: gate and bridge traversed, all landmarks visited, photo set, navigation, capture, time and save verified')
  await p.close()
}
async function chunfeng(small){
  const mode=small?'mobile':'desktop'
  const p=await browser.newPage({viewport:small?{width:390,height:844}:{width:1440,height:900},hasTouch:small,isMobile:small})
  p.setDefaultTimeout(15000)
  p.on('pageerror',e=>failures.push(String(e)))
  p.on('console',e=>{if(e.type()==='error'||e.text().includes('Stale Blender bake'))failures.push(e.text())})
  await p.goto(url+'#chunfeng')
  await p.locator('#load').waitFor({state:'hidden'})
  await p.waitForFunction(()=>document.querySelector('#place').textContent.includes('春风园'))
  const initial=await shot(p,'residence-'+mode)
  await layout(p,controls)
  await p.click('#directory')
  for(const term of ['春风原','德风书院','春风园']){
    await p.fill('#findSite',term)
    assert.deepEqual(await p.locator('.district .grid .cmd:visible').allTextContents(),['春风园','春风园中座','春风园南座'])
    assert.equal(await p.locator('#field-courtyard').isVisible(),term!=='春风原')
  }
  await p.click('#site9');await p.click('#outside');await p.locator('.real').evaluate(img=>img.decode())
  assert.match(await p.locator('.real').getAttribute('alt'),/春风园/)
  await p.click('#back');await p.click('#close')
  await p.click('#bike');await p.click('#view')
  assert.equal(await p.locator('#view').getAttribute('title'),'第一人称')
  const profile=await shot(p,'ride-side-'+mode)
  assert(changed(initial,profile)>.3)
  await p.keyboard.down('w');await p.waitForTimeout(550);await p.keyboard.up('w')
  assert(changed(profile,await shot(p,'ride-moving-'+mode))>.08)
  await p.click('#view');assert.equal(await p.locator('#view').getAttribute('title'),'第三人称')
  await p.click('#view');await p.click('#bike')
  assert.equal(await p.locator('#view').getAttribute('title'),'第一人称')
  if(small){
    const stick=await p.locator('#stick').boundingBox()
    await p.mouse.move(stick.x+stick.width*.5,stick.y+6);await p.mouse.down()
  }else{await p.keyboard.down('Shift');await p.keyboard.down('w')}
  await p.waitForFunction(()=>document.querySelector('#interact:not([hidden])')?.textContent==='进入春风园',null,{timeout:45000})
  if(small)await p.mouse.up()
  else{await p.keyboard.up('w');await p.keyboard.up('Shift')}
  assert(changed(initial,await shot(p,'residence-door-'+mode))>.25)
  if(small)await p.tap('#interact');else await p.keyboard.press('e')
  await p.waitForSelector('#leave');assert.match(await p.locator('#place').textContent(),/春风园.*大堂/)
  await p.click('#directory');await p.click('#floor3')
  for(const [id,title] of [[29,'春风园中座'],[31,'春风园南座'],[9,'春风园']]){
    await p.click('#wing'+id);assert.equal(await p.locator('.head h2').innerText(),title)
    assert.match(await p.locator('#room2').innerText(),/303/)
    await layout(p,'.floors .cmd,.grid .cmd,.foot .cmd')
  }
  await shot(p,'residence-selector-'+mode);await p.click('#room2')
  await p.waitForFunction(()=>document.querySelector('#place').textContent.includes('303'))
  await shot(p,'residence-303-'+mode);await p.click('#leave')
  await p.waitForFunction(()=>document.querySelector('#place').textContent.includes('3 楼大堂'))
  await p.click('#leave');await p.waitForSelector('#leave',{state:'hidden'})
  await p.waitForSelector('#interact');assert.equal(await p.locator('#interact').innerText(),'进入春风园')
  await p.close();console.log('Chunfeng',mode,'walk-in, photos, wing selection, 303 and exit verified')
}
async function rooms(){
  const p=await start(1280,800)
  await p.keyboard.press('g')
  assert.equal(await p.locator('.grid button').count(),46)
  for(const [query,expected] of [['教学办','行政楼'],['春华堂3栋','春华堂三栋'],['学生公寓 A','春草园南座'],['4102','春华堂四栋'],['5103','春华堂五栋']]){
    await p.fill('#findSite',query);assert.deepEqual(await p.locator('.district .cmd:visible').allTextContents(),[expected])
  }
  await p.fill('#findSite','图书馆');await p.click('#site1');await p.click('#routeTo');await p.waitForSelector('#marker')
  assert.match(await p.locator('#marker').innerText(),/图书馆 · 6\d\d m/)
  await p.click('#map');await shot(p,'walk-directions');await p.click('#close');await p.click('#directory')
  await p.click('#site19');await p.click('#wingPlan');await p.locator('#atlas').evaluate(img=>img.decode())
  assert.match(await p.locator('#atlas').getAttribute('alt'),/秋实堂/);await p.click('#back');await p.click('#back')
  await p.click('#site17');await p.click('#room0');await p.waitForSelector('#leave')
  assert.match(await p.locator('#place').textContent(),/4102/);await shot(p,'classroom')
  await p.click('#leave');await p.waitForFunction(()=>document.querySelector('#place').textContent.includes('大堂'))
  await p.click('#leave');await p.waitForSelector('#leave',{state:'hidden'});await p.click('#directory')
  await p.click('#site8');await p.getByRole('button',{name:'学生厨房'}).click();await p.waitForSelector('#leave')
  await shot(p,'kitchen');await p.click('#leave');await p.waitForFunction(()=>document.querySelector('#place').textContent.includes('大堂'))
  await p.click('#leave');await p.waitForSelector('#leave',{state:'hidden'});await p.click('#directory')
  for(let i=0;i<45;i++){
    await p.click('#site'+i);await p.click('#lobby');await p.waitForSelector('#leave')
    assert.match(await p.locator('#place').textContent(),/大堂/)
    await p.click('#leave');await p.waitForSelector('#leave',{state:'hidden'});await p.waitForSelector('#interact')
    assert.match(await p.locator('#interact').textContent(),/^进入/)
    await p.click('#directory')
  }
  await p.click('#site22');await p.click('#room2');await p.waitForSelector('body.lookout',{state:'attached'})
  const lookout=await shot(p,'lookout');await p.keyboard.down('a');await p.waitForTimeout(660);await p.keyboard.up('a')
  assert(changed(lookout,await shot(p,'lookout-turn'))>.24)
  await p.click('#interact');await p.click('#leave');await p.click('#directory')
  await p.click('#site8');await p.click('#floor3');await p.click('#dormPic')
  await p.locator('.pair img').evaluateAll(imgs=>Promise.all(imgs.map(i=>i.decode())))
  await p.click('#back');await p.click('#room2');await p.waitForSelector('#leave')
  assert.match(await p.locator('#place').textContent(),/303/);const dorm=await shot(p,'dorm')
  await p.keyboard.press('v');await p.waitForTimeout(160)
  assert(changed(dorm,await shot(p,'first-person'))>.18);await p.keyboard.press('v')
  const untilAction=async label=>p.waitForFunction(value=>document.querySelector('#interact').textContent===value,label)
  await p.keyboard.down('w');await untilAction('交谈');await p.keyboard.up('w');await p.keyboard.press('e')
  assert.match(await p.locator('.head').textContent(),/室友/);await p.click('#bye')
  await p.keyboard.down('w');await p.waitForTimeout(2250);await p.keyboard.up('w')
  await p.keyboard.down('d');await untilAction('进入卫浴');await p.keyboard.up('d');await p.keyboard.press('e')
  await p.waitForFunction(()=>document.querySelector('#place').textContent.includes('卫浴'))
  await shot(p,'bath');await p.click('#leave');await p.waitForFunction(()=>document.querySelector('#place').textContent.includes('303'))
  await p.click('#leave');await p.waitForFunction(()=>document.querySelector('#place').textContent.includes('3 楼大堂'))
  await shot(p,'lobby');await p.click('#leave');await p.click('#directory');await p.click('#site0');await p.click('#room1')
  await p.waitForSelector('#leave');assert.match(await p.locator('#place').textContent(),/教学办/)
  await shot(p,'office');await p.close()
  console.log('All 45 entrances, lookout, lobby, dorm 303, staff directory, room photos, dialogue and washroom verified')
}
async function mobile(){
  const p=await start(390,844,true)
  await canvasCheck(p);const before=await shot(p,'mobile')
  await p.tap('#journal');await p.locator('.item').nth(0).tap();await p.tap('#compare')
  await p.waitForSelector('#referencePhoto.expanded');await layout(p,controls+',#referencePhoto,#view,#aerial')
  await shot(p,'compare-mobile');await p.tap('#photoClose')
  const box=await p.locator('#stick').boundingBox()
  await p.mouse.move(box.x+box.width/2,box.y+8);await p.mouse.down();await p.waitForTimeout(650);await p.mouse.up()
  assert(changed(before,await shot(p,'walking'))>.05)
  await p.mouse.move(172,380);await p.mouse.down();await p.mouse.move(319,420,{steps:6});await p.mouse.up()
  assert(changed(before,await shot(p,'turned'))>.3)
  for(const [width,height] of [[390,844],[320,640],[844,390],[1024,768]]){
    await p.setViewportSize({width,height});await layout(p,controls)
    await p.tap('#map');await layout(p,'.poi');await p.tap('#close')
  }
  await p.close();console.log('Touch: layout, movement and orbit verified')
}
try{
  // The archived survey build has a separate photo journal and starts in orbit mode.
  if(!legacy){
    await exploreCampus(browser,{shot,layout,canvasCheck,changed,failures})
  }else{
    if(!process.env.ROOMS_ONLY){await chunfeng(false);await chunfeng(true)}
    if(!process.env.CHUNFENG_ONLY){
      if(!process.env.ROOMS_ONLY){await desktop();await mobile()}
      await rooms()
    }
  }
  assert.deepEqual(failures,[])
}finally{await browser.close()}
