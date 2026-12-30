import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {PNG} from 'pngjs'
import {footprints,galleryWalks} from '../../src/world/map/layout.js'
import {specialCode} from '../../src/gameplay/interaction/campus-rules.js'

const out='local/test-output/special-sections'
mkdirSync(out,{recursive:true})
const probe={name:'section-inspection',enforce:'pre',transform(code,id){
  if(id.endsWith('/src/core/main.js'))return code.replace('openStop(firstStop)',`
    window.inspect={T,scene,camera,renderer,state,get stage(){return session?.stage}}
    openStop(firstStop)`)
}}
const server=await createServer({configFile:false,cacheDir:out+'/vite',plugins:[probe],logLevel:'error',
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null,forwardConsole:false}})
async function check(browser,mobile){
  const errors=[]
  const viewport=mobile?{width:390,height:844}:{width:1120,height:700}
  const page=await browser.newPage({viewport,hasTouch:mobile,isMobile:mobile})
  if(!mobile)await page.addInitScript(()=>Object.defineProperty(navigator,'maxTouchPoints',{value:0}))
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,500))})
  await page.goto(server.resolvedUrls.local[0]+'#north',{timeout:90000})
  await page.waitForSelector('#load[hidden]',{state:'attached',timeout:90000})
  await page.keyboard.type(specialCode);await page.click('#startDemolition')
  await page.waitForSelector('#demolitionHud')
  const hideHud=await page.addStyleTag({content:'#demolitionHud,#courtPad{display:none}'})
  const block=footprints.find(b=>b.site===2)
  const metrics=await page.evaluate(({site,box})=>{
    const {T,scene,camera,renderer,stage}=inspect,{map,effects}=stage
    renderer.setAnimationLoop(null)
    const p=new T.Vector3(box.x,8,box.bottom-.23)
    const render=()=>{camera.updateMatrixWorld();renderer.render(scene,camera)}
    const aim=(distance,height,target=p)=>{
      const portrait=camera.aspect<.8
      camera.position.set(target.x+distance*.17,height,target.z+distance*(portrait?1.42:1))
      camera.fov=portrait?64:55;camera.updateProjectionMatrix();camera.lookAt(target);render()
    }
    aim(14,8.6);effects.update(0,camera)
    const b=map.strike(site,p,1),core=b.interior
    const layers=core.group.getObjectByName('Solid floor plates')
    const walls=core.group.getObjectByName('Landings and walls')
    const first=map.parts.get(site)[0]
    window.section={p,b,core,aim,render,layers,first,hit(n){for(let i=0;i<n;i++)map.strike(site,p,1);render()},
      run(n){for(let i=0;i<n;i++){map.update(1/30);effects.update(1/30,camera)}render()}}
    section.run(4)
    return {id:b.id,limit:b.limit,stories:core.stories,slabs:layers.count,boxes:walls.count,capacity:effects.capacity,
      lining:core.group.getObjectByName('Fractured brick edges').count,chips:scene.getObjectByName('Facade chips').count}
  },block)
  assert(metrics.limit>=12&&metrics.limit<=16);assert.equal(metrics.slabs,block.levels-1);assert(metrics.boxes>=30)
  assert.equal(metrics.capacity,mobile?28:60);assert(metrics.lining>0&&metrics.chips>0,JSON.stringify(metrics))
  async function shot(label){
    const image=PNG.sync.read(await page.screenshot({path:`${out}/${mobile?'touch-':''}${label}.png`}))
    const colors=new Set()
    for(let i=0;i<image.data.length;i+=140)colors.add(image.data.readUInt32BE(i))
    assert(colors.size>100,'blank '+label);assert.deepEqual(errors,[])
    return image.data
  }
  const before=await shot('first')
  await page.evaluate(()=>{section.hit(6);section.run(62)})
  assert(!before.equals(await shot('interior')))
  assert.equal(await page.evaluate(()=>section.b.damageState.x),1)
  await page.evaluate(()=>{
    const {map}=inspect.stage,{b,p}=section
    for(const [x,y] of [[-6,4],[6.5,1],[-3,6]])map.strike(b.id,p.clone().add(new inspect.T.Vector3(x,y,0)),1)
    section.aim(23,10);section.run(6)
  })
  assert.equal(await page.evaluate(()=>section.b.damageState.x),4)
  await shot('multiple')
  await page.evaluate(()=>{section.hit(section.b.limit-1-section.b.hits);section.aim(32,12)})
  assert(await page.evaluate(()=>!inspect.stage.map.falling.size&&!inspect.stage.map.fallen.size))
  const intact=await shot('standing')
  const panels=await page.evaluate(()=>{
    section.hit(1);section.run(40)
    return section.core.group.getObjectByName('Falling wall sections').count
  })
  assert(panels>10);assert(!intact.equals(await shot('falling')))
  assert(await page.evaluate(()=>section.core.group.getObjectByName('Broken lintels').count>0))
  await page.evaluate(()=>section.run(60));await shot('rubble')
  assert(await page.evaluate(()=>inspect.stage.map.fallen.has(section.b.id)&&!section.core.group.parent&&!section.first.visible))
  assert(await page.evaluate(()=>section.b.burst===4&&inspect.scene.getObjectByName('Rubble fragments').count>0))
  await page.evaluate(()=>{section.run(190);section.aim(22,7,section.p.clone().setY(1.5))});await shot('settled')
  await page.evaluate(()=>section.aim(32,12))
  await page.evaluate(()=>{inspect.stage.map.reset();inspect.stage.effects.reset();section.render()});await shot('restored')
  assert(await page.evaluate(()=>section.first.visible===section.b.saved[0].visible&&!inspect.scene.getObjectByName('ExposedInterior')))
  // Exercise the actual mesh groups, including dog-leg galleries and pavilions
  // with non-numeric IDs. Each reset must restore every shared source mesh.
  const families=await page.evaluate(()=>{
    const {T,stage:{map,effects},camera,scene}=inspect
    const rows=[]
    for(const [id,meshes] of map.parts){
      if(!/^(gallery|annex|pavilion|bridge):/.test(id))continue
      const box=new T.Box3()
      for(const mesh of meshes)box.expandByObject(mesh)
      const p=box.getCenter(new T.Vector3())
      const b=map.strike(id,p,1),group=b.sections.group
      if(b.interior||!group.parent)throw Error(`Unexpected interior ${id}`)
      for(let i=1;i<b.limit;i++){
        if(map.falling.size||b.hits!==i)throw Error(`Early collapse ${id}`)
        map.strike(id,p,1)
      }
      if(!map.falling.has(b)||map.damage.size!==1)throw Error(`Wrong damage scope ${id}`)
      const step=()=>{map.update(.04);effects.update(.04,camera)}
      for(let i=0;i<12;i++)step()
      const panels=group.getObjectByName('Falling span sections'),early=panels.count
      for(let i=0;i<21;i++)step()
      if(panels.count<=early||!panels.instanceMatrix.array.every(Number.isFinite))throw Error(`Missing staged fall ${id}`)
      if(effects.fires.length)throw Error(`Premature fire ${id}`)
      for(let i=0;i<32;i++)step()
      if(!map.fallen.has(id)||map.fallen.size!==1||map.falling.size||group.parent||b.burst!==4)throw Error(`Unfinished collapse ${id}`)
      if(b.span&&scene.getObjectByName('Settled rubble').count)throw Error(`Floating bridge rubble ${id}`)
      rows.push({id,limit:b.limit,wood:!!b.wood})
      map.reset();effects.reset()
      for(const s of b.saved)if(s.mesh.material!==s.original||s.mesh.visible!==s.visible||!s.mesh.matrix.equals(s.matrix)||s.mesh.matrixAutoUpdate!==s.auto)throw Error(`Incomplete reset ${id}`)
    }
    return rows
  })
  const links=families.filter(q=>q.id.startsWith('gallery:')),halls=families.filter(q=>q.id.startsWith('annex:'))
  for(const g of galleryWalks)assert(links.some(q=>q.id==='gallery:'+g.id),`Missing gallery ${g.id}`)
  assert(links.find(q=>q.id==='gallery:medicine')?.wood)
  assert(links.every(q=>q.limit>=4&&q.limit<=6)&&new Set(links.map(q=>q.limit)).size===3)
  assert(halls.length>=2&&halls.every(q=>q.limit>=4&&q.limit<=6))
  const pavilions=families.filter(q=>q.id.startsWith('pavilion:'))
  assert(pavilions.length>=4&&pavilions.every(q=>q.wood&&q.limit===4))
  const bridges=families.filter(q=>q.id.startsWith('bridge:'))
  assert(bridges.length&&bridges.every(q=>q.limit===4))
  const gallery=galleryWalks.find(g=>g.points.length===2&&Math.abs(g.points[0][0]-g.points[1][0])>20)
  const span=await page.evaluate(({id,points})=>{
    const {T,stage:{map,effects}}=inspect,[[x,z],[u,v]]=points
    const p=new T.Vector3((x+u)/2,4.1,(z+v)/2),key='gallery:'+id
    section.aim(17,8,p)
    const b=map.strike(key,p,1)
    window.link=b
    for(let i=1;i<b.limit;i++)map.strike(key,p,1)
    section.run(32)
    return {id:key,limit:b.limit,count:b.sections.group.getObjectByName('Falling span sections').count,
      fires:effects.fires.length,changed:map.damage.size}
  },gallery)
  assert(span.limit>=4&&span.limit<=6&&span.count>2&&span.changed===1&&!span.fires)
  await shot('gallery')
  await page.evaluate(()=>section.run(48));await shot('gallery-rubble')
  assert(await page.evaluate(()=>inspect.stage.map.fallen.has(link.id)&&!link.sections&&link.saved.every(s=>!s.mesh.visible)))
  await page.evaluate(()=>{
    const {T,stage:{map,effects}}=inspect
    map.reset();effects.reset()
    const id='pavilion:mudan',box=new T.Box3()
    for(const m of map.parts.get(id))box.expandByObject(m)
    const point=box.getCenter(new T.Vector3())
    section.aim(14,8,point)
    const b=map.strike(id,point,1)
    for(let i=1;i<b.limit;i++)map.strike(id,point,1)
    section.run(24)
  })
  await shot('pavilion')
  await page.evaluate(()=>{
    const {stage:{map,effects},state}=inspect
    map.reset();effects.reset()
    const p=state.pos.clone();p.z-=12
    effects.impact(p,{road:true,power:2});section.run(190);section.aim(5,4.6,p)
  })
  await shot('road')
  assert(await page.evaluate(()=>inspect.scene.getObjectByName('Broken asphalt').count===1&&inspect.stage.effects.pits.length===1))
  await page.evaluate(()=>{
    const {stage:{map}}=inspect
    const b=map.strike(section.b.id,section.p,1)
    for(let i=1;i<b.limit;i++)map.strike(b.id,section.p,1)
    section.run(24);window.partial=b
  })
  await hideHud.evaluate(style=>style.remove())
  await page.keyboard.press('Escape')
  await page.click('#dm-pause:modal #dm-request-exit')
  assert(await page.evaluate(()=>inspect.stage?.map.falling.has(partial)),'scene restored before confirmation')
  await page.click('#dm-confirm-action')
  await page.waitForSelector('#demolitionHud',{state:'detached'})
  assert(await page.evaluate(()=>!inspect.stage&&!inspect.scene.getObjectByName('DemolitionRound')&&!inspect.scene.getObjectByName('ExposedInterior')&&
    [partial,link].every(record=>record.saved.every(s=>s.mesh.material===s.original&&s.mesh.visible===s.visible&&s.mesh.matrix.equals(s.matrix)&&s.mesh.matrixAutoUpdate===s.auto))))
  assert.deepEqual(errors,[])
  console.log(mobile?'touch':'desktop','Solid floors, steps, staggered wall fall, cleanup and restoration passed',
    {...metrics,panels,span,links:links.length,annexes:halls.length,pavilions:pavilions.length,bridges:bridges.length})
  await page.close()
}
let browser
try{
  await server.listen()
  browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader','--mute-audio']})
  for(const mobile of [false,true])await check(browser,mobile)
}finally{await browser?.close();await server.close()}
