import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {build} from 'vite'
import {viteSingleFile} from 'vite-plugin-singlefile'
import {compressModels} from '../../tools/build/offline-game.mjs'
import {pressHud} from '../presentation/hud-helper.mjs'
import {gateway,parks,contains,lanes,nearPath,ground,wet} from '../../src/world/map/layout.js'
import {accessible,routeBetween} from '../../src/world/map/routes.js'

mkdirSync('local/test-output',{recursive:true})
const probe={name:'campus-sandbox',enforce:'pre',transform(code,id){
  if(id.endsWith('/src/core/main.js'))return code.replace('openStop(firstStop)',
    'window.game={state,scene,garage,openStop,pursuit,rules,trees,changeMode,travel,crowd,actors,world,swans,camera,ray};openStop(firstStop)')
}}
const {output}=await build({configFile:false,plugins:[probe,viteSingleFile()],build:{write:false},logLevel:'error'})
const html=compressModels(output.find(file=>file.fileName==='index.html').source)
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
try{
  for(const width of [1120,390]){
    const mobile=width===390,errors=[]
    const page=await browser.newPage({viewport:{width,height:mobile?844:720},hasTouch:mobile,isMobile:mobile})
    page.setDefaultTimeout(40000)
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
    await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:html}))
    const click=pressHud(page,mobile)
    const tick=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
    const ready=()=>page.waitForFunction(()=>window.game&&document.querySelector('#load').hidden)
    const near=text=>page.locator('#interact').filter({hasText:text}).waitFor()
    const frame=async name=>{
      await tick()
      const colors=await page.locator('#scene').evaluate(canvas=>new Promise(resolve=>requestAnimationFrame(()=>{
        const ctx=document.createElement('canvas').getContext('2d')
        ctx.drawImage(canvas,0,0,128,72)
        resolve(new Set(new Uint32Array(ctx.getImageData(0,0,128,72).data.buffer)).size)
      })))
      assert(colors>180,`${name} blank`)
      await page.screenshot({path:`local/test-output/sandbox-${width}-${name}.png`})
    }
    try{
      await page.goto('http://sandbox.test/#north');await ready()
      assert(await page.evaluate(()=>!game.scene.getObjectByName('CampusTank')))
      if(mobile){
        await click('#pause');await click('#secret');await page.fill('#secretCode','bad');await click('#applyCode')
        assert.equal(await page.textContent('#codeMessage'),'代码无效')
        await page.fill('#secretCode',' PaNzEr ');await click('#applyCode')
      }else await page.keyboard.type('panzer')
      await page.waitForFunction(()=>game.state.tank&&game.garage.active.id==='panzer')
      await near('下车');await frame('tank')
      const fire=()=>mobile?click('#tankFire'):page.keyboard.press('x')
      await fire()
      await page.waitForFunction(()=>game.scene.getObjectByName('TankSalute').visible)
      await frame('salute')
      assert(await page.evaluate(()=>game.scene.getObjectByName('Zhaobi_Calligraphy').visible&&game.scene.getObjectByName('NorthGate_Arch').visible))
      await page.waitForFunction(()=>!game.scene.getObjectByName('TankSalute').visible)
      const start=await page.evaluate(()=>game.state.pos.z)
      await page.keyboard.down('w');await page.waitForFunction(start=>game.state.pos.z<start-.5,start);await page.keyboard.up('w')
      await page.keyboard.down('Space');await page.waitForFunction(()=>game.state.speed<.1);await page.keyboard.up('Space')
      await page.mouse.move(165,230);await page.mouse.down();await page.mouse.move(330,260);await page.mouse.up();await tick()
      assert(await page.evaluate(()=>Math.abs(game.scene.getObjectByName('Turret').rotation.y)>.3))
      await frame('driving');await click('#interact');await near('驾驶坦克')
      await click('#interact');await near('下车')
      const allBedsVisible=()=>page.waitForFunction(()=>[-1,1].every(side=>{
        const {pos}=game.state,edge=pos.clone().set(pos.x+side*3.55,.2,pos.z-.7).project(game.camera)
        return Math.abs(edge.x)<1&&Math.abs(edge.y)<1&&edge.z<1
      }))
      await click('#pause');await click('#goGarden');await near('播种');await allBedsVisible();await frame('beds')
      const [gx,gz]=await page.evaluate(()=>[game.state.pos.x,game.state.pos.z])
      assert(Math.hypot(gx-gateway.x,gz-gateway.z)>500)
      assert(routeBetween([gateway.x,46],[gx,gz]).length>1)
      assert.equal(await page.evaluate(()=>game.state.surface),'grass')
      for(let x=gx-5;x<=gx+5;x++)for(let z=gz-5;z<=gz+3;z++){
        assert(parks.some(p=>contains(p.ring,x,z))&&accessible(x,z)&&ground(x,z)===0&&!wet(x,z))
        assert(!lanes.some(l=>nearPath(l,x,z)))
      }
      assert(!await page.evaluate(()=>{
        const p=game.state.pos
        return game.trees.some(([x,z])=>Math.abs(x-p.x)<5&&z>p.z-5&&z<p.z+3)
      }))
      await click('#interact');await click('#seed2');await near('浇水');await click('#interact');await near('番茄')
      const beds=await page.evaluate(()=>JSON.parse(localStorage.getItem('smu:garden:1')))
      assert.equal(beds[1].watered,true);assert.equal(beds[1].seed,2)
      await page.evaluate(()=>{
        const data=JSON.parse(localStorage.getItem('smu:garden:1'))
        data[1].at-=121000
        data[0]={seed:0,at:data[1].at};data[2]={seed:1,at:data[1].at}
        localStorage.setItem('smu:garden:1',JSON.stringify(data));location.hash='garden'
      })
      await page.reload();await ready();await near('收获番茄');await allBedsVisible();await frame('harvest')
      assert(await page.evaluate(()=>game.garage.fleet.has('panzer')&&!!game.scene.getObjectByName('CampusTank')))
      await click('#interact');await near('播种')
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('smu:commerce:v1')).cash),1040)
      for(const [key,crop] of [['a','小白菜'],['d','胡萝卜']]){
        await page.keyboard.down(key);await near('收获'+crop);await page.keyboard.up(key)
        await click('#interact');await near('播种')
      }
      assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('smu:garden:1'))),[null,null,null])
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('smu:commerce:v1')).cash),1076)
      await click('#map');await page.fill('#guideSearch','種菜');await click('.gardenRow[data-key="garden"] .guideGo')
      await near('播种');await tick()
      assert.deepEqual(await page.evaluate(()=>[game.state.pos.x,game.state.pos.z]),[gx,gz])
      await click('#pause');await click('#goSwans');await near('观察黑天鹅');await frame('swans')
      const birds=await page.evaluate(()=>game.swans.pair.map(b=>{
        const head=b.getObjectByName('Head').getWorldPosition(b.position.clone()).project(game.camera)
        return b.visible&&Math.abs(head.x)<1&&Math.abs(head.y)<1&&head.z<1
      }))
      assert.deepEqual(birds,[true,true]);await click('#interact');await click('#swan-end');await tick()
      await click('#journal');await click('#playNow');await click('#free-exam')
      for(const answer of [0,1,2,3])await click('#ms-answer'+answer)
      await click('#ms-leave');await tick();await click('#journal')
      assert.match(await page.innerText('#modal'),/挂科 · 待补考/)
      await click('#makeupExam')
      for(const answer of [1,0,3,2])await click('#ms-answer'+answer)
      await click('#ms-leave');await tick();await click('#journal')
      assert.match(await page.innerText('#modal'),/补考通过 · 累计挂科 1 次/)
      await click('#close');await tick()
      // Prime the history, then drive into the 10th, 14th and 15th encounters
      // using the actual collision and knockdown code at both thresholds.
      const ids=[0,2,3]
      assert(await page.evaluate(ids=>{
        const {travel,state,crowd,actors,changeMode}=game
        travel({x:27.5,z:-100,yaw:0,field:true,pitch:.15})
        state.crowdDensity=1;state.trafficDensity=0;state.hour=10
        actors.length=0
        crowd.people.forEach((p,i)=>{if(!ids.includes(i))p.protectedUntil=Infinity})
        const record=state.onStudentHit
        for(let i=0;i<9;i++)record({id:'prior'+i})
        game.prime=n=>{for(let i=0;i<n;i++)record({id:'extra'+i})}
        game.launches=[]
        state.onStudentHit=(p,hit)=>{game.launches.push(crowd.people.indexOf(p));record(p,hit)}
        for(const [i,id] of ids.entries()){
          const p=crowd.people[id],z=-112-i*13
          // People run from a car now. These three are looking the other way.
          Object.assign(p,{speed:0,total:1,alert:0,sections:[{a:[27.5,z],b:[27.5,z-1],start:0,end:1,length:1}],nextCheck:0})
        }
        return changeMode('car')
      },ids))
      for(const [index,id] of ids.entries()){
        await page.keyboard.down('w')
        await page.waitForFunction(id=>game.launches.includes(id),id)
        await page.keyboard.up('w');await tick()
        assert.deepEqual(await page.evaluate(()=>game.launches),ids.slice(0,index+1))
        if(index<2)assert.equal(await page.evaluate(()=>game.rules.wanted),false)
        if(index===0){
          await page.locator('#securityStatus.warning').filter({hasText:'10/15'}).waitFor()
          await frame('warning');await page.evaluate(()=>game.prime(3))
        }
      }
      await page.waitForFunction(()=>game.pursuit.root.visible)
      assert.equal(await page.evaluate(()=>game.rules.officers),1)
      await page.evaluate(()=>game.prime(8))
      await page.waitForFunction(()=>game.pursuit.guards.filter(p=>p.root.visible).length===5)
      await page.evaluate(()=>game.state.yaw+=Math.PI);await frame('chase')
      await page.waitForFunction(()=>game.state.detention==='stop')
      for(const stage of ['stop','exit','hands','hold','escort','post','release']){
        await page.waitForFunction(s=>game.state.detention===s,stage)
        assert.equal(await page.evaluate(()=>game.rules.banned),30)
        assert(await page.locator('#hudBar').isHidden())
        await frame('detention-'+stage)
      }
      await page.waitForFunction(()=>!game.state.detention&&game.rules.banned>0)
      assert(await page.evaluate(()=>game.pursuit.guards.every(g=>!g.root.visible)&&game.state.memory.get('security:caught')===1))
      assert(await page.evaluate(()=>!game.changeMode('bike')&&!game.pursuit.root.visible&&game.state.mode==='walk'&&game.state.arrival.name==='北门值勤岗'))
      await page.evaluate(()=>{for(let i=0;i<301;i++)game.rules.update(100+i/10,.1,game.state)})
      assert.equal(await page.evaluate(()=>game.rules.banned),0)
      await page.evaluate(()=>game.openStop('qiushi'))
      await page.keyboard.type('panzer');await page.waitForFunction(()=>game.state.tank)
      assert.equal(await page.evaluate(()=>game.scene.children.filter(m=>m.name==='CampusTank').length),1)
      await tick()
      const wallDistance=()=>page.evaluate(()=>{
        const {ray,world,state}=game
        ray.origin.copy(state.pos);ray.origin.y+=1.7
        ray.direction.set(Math.sin(state.yaw),0,-Math.cos(state.yaw))
        return world.rayIntersect(ray)?.distance
      })
      const before=await wallDistance();assert(before>0)
      if(mobile)await click('#tankFire');else await page.mouse.click(560,330)
      await page.waitForFunction(()=>game.scene.getObjectByName('TankSalute').visible)
      await frame('festival');assert.equal(await wallDistance(),before)
      await page.evaluate(()=>game.openStop('computer'));await tick()
      assert.equal(await page.evaluate(()=>game.state.inside?.room),'2F 计算机实验室')
      await page.evaluate(()=>game.openStop('lab'));await click('#directory');await click('#teachingWing20');await click('#teachingFloor7')
      assert.equal(await page.locator('#danceHall').count(),0)
      await click('button:has-text("7F 医学美术展室")');await tick();await frame('gallery')
      assert.deepEqual(errors,[])
      console.log(width,'Code, salute, parking, harvest, swans, grades, driving collisions, capture and interiors passed')
    }catch(error){
      await page.screenshot({path:`local/test-output/sandbox-${width}-failed.png`})
      console.error(await page.evaluate(()=>({where:game.state.pos.toArray(),mode:game.state.mode,launches:game.launches,
        wanted:game.rules.wanted,ban:game.rules.banned,visible:document.body.innerText})),errors);throw error
    }finally{await page.close()}
  }
}finally{await browser.close()}
