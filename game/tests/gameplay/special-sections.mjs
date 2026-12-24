import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {PNG} from 'pngjs'
import {footprints} from '../../src/world/map/layout.js'

const out='local/test-output/special-sections'
mkdirSync(out,{recursive:true})
const probe={name:'section-inspection',enforce:'pre',transform(code,id){
  if(id.endsWith('/src/core/main.js'))return code.replace('openStop(firstStop)',`
    window.inspect={T,scene,camera,renderer,get stage(){return session.stage}}
    openStop(firstStop)`)
}}
const server=await createServer({configFile:false,cacheDir:out+'/vite',plugins:[probe],logLevel:'error',
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null,forwardConsole:false}})
let browser
try{
  await server.listen()
  browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader','--mute-audio']})
  const errors=[]
  const page=await browser.newPage({viewport:{width:1120,height:700}})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,500))})
  await page.goto(server.resolvedUrls.local[0]+'#north',{timeout:90000})
  await page.waitForSelector('#load[hidden]',{state:'attached',timeout:90000})
  await page.keyboard.type('unaaaaaaxie');await page.click('#startDemolition')
  await page.waitForSelector('#demolitionHud')
  await page.addStyleTag({content:'#demolitionHud,#courtPad{display:none}'})
  const block=footprints.find(b=>b.site===2)
  const metrics=await page.evaluate(({site,box})=>{
    const {T,scene,camera,renderer,stage}=inspect,{map,effects}=stage
    renderer.setAnimationLoop(null)
    const p=new T.Vector3(box.x,8,box.bottom-.23)
    const render=()=>{camera.updateMatrixWorld();renderer.render(scene,camera)}
    const aim=(distance,height)=>{
      camera.position.set(p.x+distance*.17,height,p.z+distance)
      camera.fov=55;camera.updateProjectionMatrix();camera.lookAt(p);render()
    }
    const b=map.strike(site,p,1),core=b.interior
    const layers=core.group.getObjectByName('Solid floor plates')
    const walls=core.group.getObjectByName('Landings and walls')
    const first=map.parts.get(site)[0]
    window.section={p,b,core,aim,render,layers,first,hit(n){for(let i=0;i<n;i++)map.strike(site,p,1);render()},
      run(n){for(let i=0;i<n;i++){map.update(1/30);effects.update(1/30,camera)}render()}}
    aim(14,8.6)
    return {id:b.id,limit:b.limit,stories:core.stories,slabs:layers.count,boxes:walls.count}
  },block)
  assert(metrics.limit>=12&&metrics.limit<=16);assert.equal(metrics.slabs,block.levels-1);assert(metrics.boxes>=30)
  async function shot(label){
    const image=PNG.sync.read(await page.screenshot({path:`${out}/${label}.png`}))
    const colors=new Set()
    for(let i=0;i<image.data.length;i+=140)colors.add(image.data.readUInt32BE(i))
    assert(colors.size>100,'blank '+label);assert.deepEqual(errors,[])
    return image.data
  }
  const before=await shot('first')
  await page.evaluate(()=>section.hit(6))
  assert(!before.equals(await shot('interior')))
  await page.evaluate(()=>{section.hit(section.b.limit-1-section.b.hits);section.aim(32,12)})
  assert(await page.evaluate(()=>!inspect.stage.map.falling.size&&!inspect.stage.map.fallen.size))
  const intact=await shot('standing')
  const panels=await page.evaluate(()=>{
    section.hit(1);section.run(40)
    return section.core.group.getObjectByName('Falling wall sections').count
  })
  assert(panels>10);assert(!intact.equals(await shot('falling')))
  await page.evaluate(()=>section.run(60));await shot('rubble')
  assert(await page.evaluate(()=>inspect.stage.map.fallen.has(section.b.id)&&!section.core.group.parent&&!section.first.visible))
  await page.evaluate(()=>{inspect.stage.map.reset();inspect.stage.effects.reset();section.render()});await shot('restored')
  assert(await page.evaluate(()=>section.first.visible===section.b.saved[0].visible&&!inspect.scene.getObjectByName('ExposedInterior')))
  console.log('Solid floors, steps, staggered wall fall, cleanup and restoration passed',{...metrics,panels})
}finally{await browser?.close();await server.close()}
