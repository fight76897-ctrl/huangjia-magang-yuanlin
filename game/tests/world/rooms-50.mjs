// From game/: node tests/world/rooms-50.mjs [--view=desktop|mobile|both] [--suite=mixed|shop|dorm|control]
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync,readFileSync,realpathSync,existsSync} from 'node:fs'
import {join,resolve,relative,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'
import {execFileSync} from 'node:child_process'
import {compressModels,sha256} from '../../tools/build/offline-game.mjs'

const {values:options}=parseArgs({options:{trace:{type:'boolean'},view:{type:'string',default:'both'},suite:{type:'string',default:'mixed'},backend:{type:'string',default:'default'}}})
assert(['desktop','mobile','both'].includes(options.view));assert(['mixed','shop','dorm','control'].includes(options.suite))
assert(['default','swiftshader'].includes(options.backend))
const home=dirname(fileURLToPath(import.meta.url)),game=realpathSync('.'),test=fileURLToPath(import.meta.url)
assert.equal(game,resolve(home,'../..'),'Run from game/')
function directory(path){mkdirSync(path,{recursive:true});assert.equal(realpathSync(path),resolve(path));return resolve(path)}
const variant='current',stamp=new Date().toISOString().replace(/[:.]/g,'-')
const slug=`${stamp}-${variant}-${options.suite}-${options.view}`,work=directory(join(game,'local/temp/rooms-50',slug))
const base=directory('local/test-output/phase3-memory'),out=directory(join(base,slug))
for(const k of ['TEMP','TMP','TMPDIR'])process.env[k]=work
const save=(name,data)=>writeFileSync(join(out,name),data,{flag:'wx'})
const json=(name,data)=>save(name+'.json',JSON.stringify(data,null,2)+'\n')
console.log(relative(game,out))
const [{build},{viteSingleFile},{chromium}]=await Promise.all([import('vite'),import('vite-plugin-singlefile'),import('playwright')])
const modes=[{id:'desktop',width:960,height:540,quality:2,touch:false},{id:'mobile',width:390,height:844,quality:1,touch:true}]
const route=[[24,'一楼 7-Eleven',1],[24,'一楼可玛特超市',1],[24,'二楼小吃街',2],[9,'303 宿舍',3],[1,'自习室',2],
  [17,'4102 教室',1],[3,'一楼舞房',1],[9,'学生厨房',1],[9,'楼梯间',2,3],[7,'主球场',1]]
const itinerary=Array.from({length:50},(_,i)=>route[options.suite==='shop'?i%2:options.suite==='dorm'?3:i%route.length])
const fixture={seed:280675,warmup:30,frames:2,hz:30,limit:.05,route:itinerary,state:{hour:12,timeScale:0,syncClock:false,autoQuality:false,
  weather:0,season:1,quiet:false,crowdDensity:1,trafficDensity:1,run:false,first:false,shoulder:false,cameraMotion:false}}
const sources={}
const plugin={name:'room-resource-trace',enforce:'pre',transform(code,id){
  const file=relative(game,id.split('?')[0]).replaceAll('\\','/')
  if(!file.startsWith('src/')||!(/\.(js|css|json)$/.test(file)))return
  sources[file]=sha256(readFileSync(file))
  if(file!=='src/core/main.js')return
  function hook(needle,next){assert.equal(code.split(needle).length,2,'Changed hook: '+needle);code=code.replace(needle,()=>next)}
  hook('openStop(firstStop)',`memory.set('phone:hello',true);Object.assign(state,window.plan.state,{quality:window.plan.quality,chosenQuality:window.plan.quality});resize();travel(shopDoor)`)
  hook('renderer.setAnimationLoop(frame)',`{window.probe={T,renderer,scene,world,camera,hero,state,small,sites,shopDoor,residents,guide,auntie,mp,
    get host(){return host},get t(){return t},get arm(){return orbitRange},warm:small,enter,leave,follow,step:()=>frame(prev+1000/window.plan.hz)}}`)
  hook('finally(()=>mirror.dispose())','finally(()=>{mirror.dispose();window.probe.warm=true})')
  return code
}}
const built=await build({configFile:false,publicDir:false,logLevel:'error',cacheDir:join(work,'vite'),plugins:[plugin,viteSingleFile()],
  build:{write:false,emptyOutDir:false,outDir:work}})
const html=compressModels(built.output.find(f=>f.fileName==='index.html').source),url='https://rooms.test/'
const head=()=>execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()
const report={stamp,variant,options,fixture,head:head(),testSha256:sha256(readFileSync(test)),htmlSha256:sha256(html),
  sourceSha256:sha256(JSON.stringify(Object.entries(sources).sort())),views:[],errors:[]}
json('inputs',{...report,sources})

function prepare(){
  const p=window.probe,f=window.plan,{renderer:r,state:s,hero,scene,camera}=p,gl=r.getContext()
  const check=(ok,reason)=>{if(!ok)throw Error(reason)}
  const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
  const render=r.render.bind(r),resourceIds=new Map(),first=new Map()
  function trace(object){
    if(!f.trace)return
    object.traverseVisible(o=>{
      const where=(s.inside?.room??'out')+':'+(o.parent?.parent?.name??'')+'/'+(o.parent?.name??'')+'/'+o.name
      if(o.geometry){
        const g=o.geometry
        if(!first.has(g.uuid))first.set(g.uuid,[where,g.attributes.position?.version,Object.keys(g.morphAttributes),g.attributes.position?.isInterleavedBufferAttribute??false])
      }
      if(o.skeleton?.boneTexture)first.set(o.skeleton.boneTexture.uuid,'bone:'+where)
      if(o.material)for(const m of [o.material].flat())for(const t of Object.values(m))if(t?.isTexture&&!first.has(t.uuid))first.set(t.uuid,'map:'+where)
    })
  }
  function instrument(){
    const proto=p.T.EventDispatcher.prototype,add=proto.addEventListener,dispatch=proto.dispatchEvent
    proto.addEventListener=function(type,fn){
      if(type==='dispose'&&!fn.observer&&(this.isBufferGeometry||this.isTexture)&&!resourceIds.has(this.uuid)){
        const kind=this.isBufferGeometry?'geo':this.isDataArrayTexture?'morph':this.isDataTexture?'data':'texture'
        resourceIds.set(this.uuid,{kind,id:this.id,room:s.inside?.room??'out',n:visited,shape:this.isTexture?[this.image?.width,this.image?.height]:undefined})
      }
      return add.call(this,type,fn)
    }
    proto.dispatchEvent=function(event){if(event.type==='dispose')resourceIds.delete(this.uuid);return dispatch.call(this,event)}
    p.trace=()=>Array.from(resourceIds,([uuid,info])=>({...info,name:first.get(uuid)}))
  }
  let passes=0,wrong=false,visited=0,exits=0
  r.render=(root,eye,...args)=>{
    if(r.getRenderTarget()===null){passes++;if(root!==(s.inside?.scene??scene)||eye!==camera)wrong=true}
    return render(root,eye,...args)
  }
  function snap(){return {...r.info.memory,frame:r.info.render.frame,programs:r.info.programs.length,
    draws:r.info.render.calls,triangles:r.info.render.triangles,clock:p.t,quality:s.quality,
    position:s.pos.toArray(),camera:camera.position.toArray(),rotation:camera.quaternion.toArray(),fov:camera.fov}}
  function tick(){
    const before=r.info.render.frame;passes=0;wrong=false;p.step()
    check(r.info.render.frame>before&&passes===1&&!wrong&&r.info.render.calls>0&&r.info.render.triangles>0,'No fresh main-camera render')
    check(hero.root.parent===(s.inside?.scene??scene),'Incorrect hero parent')
    check(hero.root.visible||s.inside&&p.arm<=1.28,'Avatar hidden outside a tight indoor camera')
    check(!s.paused&&!s.activity&&!s.fall&&s.mode==='walk'&&!document.hidden&&s.quality===f.quality&&s.hour===12&&!s.weather&&!s.quiet&&s.crowdDensity===1,'Scene state drift')
  }
  function capture(png){
    const {drawingBufferWidth:w,drawingBufferHeight:h}=gl,rgba=new Uint8Array(w*h*4)
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,rgba)
    const colors=new Set();let filled=0,hash=17
    for(let i=0;i<rgba.length;i+=68){const v=(rgba[i]<<16)|(rgba[i+1]<<8)|rgba[i+2];colors.add(v);if(v&&rgba[i+3])filled++;hash=Math.imul(hash^v,16777619)}
    check(colors.size>100&&filled>w*h/17*.25&&!gl.isContextLost()&&gl.getError()===gl.NO_ERROR,'Blank or invalid WebGL frame')
    return {...snap(),pixels:{hash,colors:colors.size,filled},png:png?r.domElement.toDataURL('image/png').split(',')[1]:undefined}
  }
  async function ready(room){
    const images=new Set()
    room.scene.traverse(o=>{for(const m of [o.material].flat())if(m)for(const t of Object.values(m)){
      if(t?.isTexture&&!t.isRenderTargetTexture&&t.image?.decode)images.add(t.image)
    }})
    await Promise.all([...images].map(i=>i.decode()))
    await frame();tick();await frame();tick()
  }
  async function outside(png){
    check(!s.inside&&hero.root.parent===scene,'Not outside')
    // Let the original damped arm settle identically before both samples, without advancing NPC time.
    for(let n=0;n<44;n++)p.follow(1/f.hz)
    for(let n=0;n<f.frames;n++){await frame();tick()}
    check(Math.hypot(s.pos.x-p.shopDoor.x,s.pos.z-p.shopDoor.z)<.001,'Exit is not the baseline location')
    const row=capture(png)
    if(p.anchor){
      for(const key of ['position','camera','rotation'])check(row[key].every((v,i)=>Math.abs(v-p.anchor[key][i])<.0001),'Outdoor '+key+' drift')
      check(row.fov===p.anchor.fov,'FOV drift')
    }
    return row
  }
  // Keep only resource IDs and per-visit counters, never room, mesh or texture references across iterations.
  function inspect(room){
    const groups=new Map(),watch=new Map()
    for(const [kind,list] of [['shopper',room.commercePeople??[]],['resident',p.residents.people],['host',[p.host]],['hero',[hero]]]){
      for(const a of list)if(a?.root?.parent===room.scene)groups.set(a.root,kind)
    }
    if(room.namedGroup)groups.set(room.namedGroup,'named')
    function walk(o,kind){
      kind=groups.get(o)??kind
      const add=(obj,what)=>{if(obj&&!watch.has(obj))watch.set(obj,{kind,what,id:obj.id})}
      if(o.geometry)add(o.geometry,'geometry')
      if(o.skeleton?.boneTexture)add(o.skeleton.boneTexture,'bone')
      for(const m of [o.material].flat())if(m)for(const t of Object.values(m))if(t?.isTexture)add(t,'map')
      if(o.isReflector)add(o.getRenderTarget().texture,'mirror')
      if(o.shadow?.map)add(o.shadow.map.texture,'shadow')
      for(const child of o.children)walk(child,kind)
    }
    walk(room.scene,'room')
    for(const [obj,row] of watch){row.dispose=()=>{row.released=true};row.dispose.observer=true;obj.addEventListener('dispose',row.dispose)}
    return ()=>{
      const remaining={},released={}
      for(const [obj,row] of watch){
        obj.removeEventListener('dispose',row.dispose)
        const k=row.kind+':'+row.what
        if(row.released)released[k]=(released[k]??0)+1
        else if(row.what==='geometry'||r.properties.has(obj))(remaining[k]??=[]).push(row.id)
      }
      return {remaining,released,shoppers:(room.commercePeople??[]).filter(a=>a.indoorRoom===room).length,
        residents:p.residents.people.filter(a=>a.indoorRoom===room).length,attached:room.scene.children.length}
    }
  }
  p.start=async()=>{
    check(!s.inside&&p.small===f.touch&&innerWidth===f.width&&innerHeight===f.height,'Invalid starting view')
    const ext=gl.getExtension('WEBGL_debug_renderer_info'),warm=[]
    await document.fonts.ready
    for(let i=0;i<f.warmup;i++){await frame();tick();if(i>=f.warmup-6)warm.push(snap())}
    check(p.warm,'Shader warm-up unfinished')
    const base=await outside(true);p.anchor=Object.freeze({...base,png:undefined})
    if(f.trace)instrument()
    return {warm,base,backend:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],antialias:gl.getContextAttributes().antialias}
  }
  p.visit=async({spec,n,png,control})=>{
    check(!s.inside&&exits===n-1,'Missing preceding exterior');const [id,room,floor,to]=spec,before=snap(),interiors=[]
    if(control){for(let i=0;i<(spec[1]==='一楼 7-Eleven'?2:4);i++){await frame();tick()}}
    else{
      p.enter(p.sites[id],room,floor,p.shopDoor,false,to??null)
      check(s.inside?.site.id===id&&s.inside.room===room&&s.inside.floor===floor,'Rejected room '+JSON.stringify([spec,s.inside?.room,s.inside?.floor]))
      visited++
      while(s.inside){
        const h=s.inside;check(interiors.length<4,'Exit loop');await ready(h)
        trace(h.scene)
        const item={name:h.room||'大厅',site:h.site.id,floor:h.floor,uid:h.scene.id,...capture(png&&!interiors.length)}
        const inventory=inspect(h),button=document.querySelector('#leave')
        check(button&&!button.hidden,'No visible exit');button.click()
        check(s.inside!==h&&hero.root.parent!==h.scene,'Room was not exited')
        item.afterLeave=snap();item.ownership=inventory();interiors.push(item)
      }
    }
    const after=await outside(png)
    if(f.trace&&[1,7,10,50].includes(n))trace(scene)
    if(!control)check(interiors.length&&interiors[0].pixels.hash!==after.pixels.hash&&after.frame>interiors.at(-1).frame,'Indoor/outdoor frame not distinct')
    exits++;return {n,spec,before,interiors,after,visited,exits}
  }
}

async function run(browser,view){
  const ctx=await browser.newContext({offline:true,viewport:{width:view.width,height:view.height},hasTouch:view.touch,isMobile:view.touch,
    reducedMotion:'reduce',deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'})
  const p=await ctx.newPage(),id=view.id,rows=[],errors=[]
  const mode={...fixture,...view,trace:options.trace};delete mode.route
  const screenshot=(tag,frame)=>{if(frame.png){const bytes=Buffer.from(frame.png,'base64');delete frame.png;frame.image=id+'-'+tag+'.png';save(frame.image,bytes)}}
  const result={id,errors,rows};report.views.push(result)
  try{
    p.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,400))})
    await ctx.addInitScript(f=>{window.plan=f;let s=f.seed;Math.random=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)
      if(!f.touch)Object.defineProperty(navigator,'maxTouchPoints',{get:()=>0})},mode)
    await p.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:html}):r.abort())
    await p.goto(url+'#ruyi',{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>window.probe?.warm,null,{timeout:90000})
    await p.evaluate(prepare)
    const setup=await p.evaluate(()=>probe.start())
    screenshot('baseline',setup.base)
    const baseline=Object.freeze(setup.base);result.baseline=baseline
    json(id+'-baseline',setup)
    console.log(id,'exterior before any room',baseline.geometries,baseline.textures,setup.backend)
    for(const [index,spec] of itinerary.entries()){
      const n=index+1,record=await p.evaluate(arg=>probe.visit(arg),{spec,n,png:[1,3,7,50].includes(n),control:options.suite==='control'})
      screenshot(n+'-outside',record.after);if(record.interiors.length)screenshot(n+'-inside',record.interiors[0])
      rows.push(record)
      if(options.trace&&[1,7,10,50].includes(n))json(id+'-trace-'+n,await p.evaluate(()=>probe.trace()))
      if(n<=10||n%5===0)console.log(id,n,spec[1],record.after.geometries,record.after.textures)
      if(n%10===0)json(id+'-cycles-'+n,rows.slice(-10))
    }
    const final=rows.at(-1),fields=['geometries','textures']
    assert.equal(final.visited,options.suite==='control'?0:50);assert.equal(final.exits,50)
    assert.equal(new Set(rows.flatMap(r=>r.interiors.map(i=>i.uid))).size,rows.reduce((n,r)=>n+r.interiors.length,0))
    result.summary=Object.fromEntries(fields.map(k=>{
      const a=baseline[k],b=final.after[k],rate=(b-a)/a
      if(!a||Math.abs(rate)>fixture.limit)errors.push(`${k}: ${a} -> ${b} exceeds 5%`)
      return [k,{baseline:a,final:b,delta:b-a,pct:+(rate*100).toFixed(3),min:Math.min(...rows.map(r=>r.after[k])),max:Math.max(...rows.map(r=>r.after[k]))}]
    }))
    console.log(id,result.summary,errors)
  }catch(e){errors.push(String(e.stack??e));console.error(id,errors.at(-1))}
  finally{json(id,result);await ctx.close()}
}
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:options.backend==='swiftshader'?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]})
try{
  for(const view of modes)if(options.view==='both'||view.id===options.view)await run(browser,view)
}finally{
  await browser.close()
  report.changed=Object.keys(sources).filter(f=>!existsSync(f)||sha256(readFileSync(f))!==sources[f])
  report.errors.push(...report.views.flatMap(v=>v.errors.map(s=>v.id+': '+s)))
  if(report.changed.length)report.errors.push('Source changed: '+report.changed.join(', '))
  report.views=report.views.map(({rows,...v})=>({...v,cycles:rows.length,interiors:rows.reduce((n,r)=>n+r.interiors.length,0)}))
  report.passed=!report.errors.length&&report.views.every(v=>v.cycles===50)&&options.suite!=='control'
  json('report',report)
}
assert.deepEqual(report.errors,[])
