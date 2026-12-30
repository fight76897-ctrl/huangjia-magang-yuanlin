import {chromium} from 'playwright'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {PNG} from 'pngjs'
import assert from 'node:assert/strict'
const tracing=process.argv.includes('--trace')
const out=tracing?'local/test-output/actor-benchmark/trace':'local/test-output/actor-benchmark/performance'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--enable-precise-memory-info']})
try{
  for(const [width,height] of [[1280,720],[390,844]])for(const name of ['original','remastered']){
    if(tracing&&(width!==1280||name!=='remastered'))continue
    const file=name==='original'?(process.env.BEFORE_HTML||'../local/archive/2026-12-18/html/Shunde-Explorer.original-20261218.html'):'dist/index.html'
    if(name==='original')assert.notEqual(createHash('sha256').update(readFileSync(file)).digest('hex'),createHash('sha256').update(readFileSync('dist/index.html')).digest('hex'),'Baseline must be historical')
    const html=readFileSync(file,'utf8'),tail=html.slice(html.lastIndexOf('powerPreference:'))
    const state=tail.match(/([\w$]+)=\{pos:[\w$]+,memory:/)?.[1]
    const hooks=[...tail.matchAll(/([\w$]+)\.setAnimationLoop\((?!null\))([\w$]+)\)/g)]
    assert(state&&hooks.length===1,'Cannot locate game clock and renderer')
    const [[hook,renderer]]=hooks
    const test=html.replace(hook,()=>`(window.probe={renderer:${renderer},state:${state}},${hook})`)
    const errors=[],page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,hasTouch:width<500})
    page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180))})
    await page.route('**/*',r=>r.request().isNavigationRequest()?r.fulfill({contentType:'text/html',body:test}):r.abort())
    await page.addInitScript(()=>{localStorage.setItem('smu:environment:1',JSON.stringify({quality:2}))})
    await page.goto('https://bench.test/#guard',{timeout:90000})
    await page.waitForFunction(()=>window.probe&&document.querySelector('#load').hidden,null,{timeout:90000})
    const load=await page.evaluate(()=>{
      const {state}=probe
      Object.assign(state,{hour:8,weather:0,autoQuality:false,syncClock:false,timeScale:0})
      return Math.round(performance.now())
    })
    await page.waitForTimeout(3600)
    if(tracing){
      page.on('console',m=>{if(m.type()==='log')console.log(m.text())})
      await page.evaluate(()=>{
        const r=probe.renderer,g=r.getContext(),prev=r.render,known=new Set(r.info.programs),start=performance.now()
        const draw=r.renderBufferDirect
        r.renderBufferDirect=function(camera,scene,geometry,material,object){
          const t=performance.now();draw.apply(this,arguments)
          if(performance.now()-t>8)console.log('draw',Math.round(t-start),performance.now()-t,object.name,material.name,material.type)
        }
        r.render=function(scene,camera){
          const t=performance.now();prev.apply(this,arguments)
          const dt=performance.now()-t
          if(dt>22)console.log('frame',Math.round(t-start),dt,scene.name)
          for(const p of r.info.programs)if(!known.has(p)){
            known.add(p);const meshes=new Set()
            scene.traverseVisible(o=>{if(o.material&&r.properties.get(o.material)?.currentProgram===p)meshes.add(o.name||o.parent?.name||o.material.name)})
            console.log('program',Math.round(t-start),p.name,[...meshes].slice(0,8).join(','),p.cacheKey.slice(-120))
          }
        }
        for(const name of ['getProgramParameter','getActiveUniform','getUniformLocation','getAttribLocation','getError','compileShader','createProgram','linkProgram','texImage3D','texSubImage3D','texImage2D','texSubImage2D','bufferData','bufferSubData','drawElements','drawElementsInstanced','generateMipmap','getParameter','getShaderInfoLog','getShaderParameter']){
          const func=g[name];g[name]=function(){const t=performance.now(),v=func.apply(this,arguments);if(performance.now()-t>12)console.log(name,Math.round(t-start),performance.now()-t);return v}
        }
      })
    }
    const prefix=`${out}/${name}-${width}`
    const image=PNG.sync.read(await page.screenshot({path:prefix+'.png'}))
    assert(new Set(image.data).size>70)
    const result=await page.evaluate(async()=>{
      const {renderer:r,state:s}=probe,gl=r.getContext(),dbg=gl.getExtension('WEBGL_debug_renderer_info')
      const start=s.pos.clone(),frames=[],calls=[],tris=[]
      for(let i=0;i<=450;i++){
        frames.push(await new Promise(requestAnimationFrame));calls.push(r.info.render.calls);tris.push(r.info.render.triangles)
      }
      const dt=frames.slice(1).map((v,i)=>v-frames[i]).sort((a,b)=>a-b)
      const mean=a=>a.reduce((v,n)=>v+n,0)/a.length
      const latency=[]
      for(let i=0;i<5;i++){
        const pos=s.pos.clone(),code=i%2?'KeyS':'KeyW'
        await new Promise(requestAnimationFrame)
        const t=performance.now()
        document.body.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}))
        for(let j=0;j<20&&s.pos.distanceTo(pos)<.0001;j++)await new Promise(requestAnimationFrame)
        if(s.pos.distanceTo(pos)>.0001)latency.push(performance.now()-t)
        document.body.dispatchEvent(new KeyboardEvent('keyup',{code,bubbles:true}))
        await new Promise(resolve=>setTimeout(resolve,380))
      }
      return {gpu:dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):'unknown',quality:s.quality,position:start.toArray(),resolution:[gl.drawingBufferWidth,gl.drawingBufferHeight],frames:dt.length,fps:1000/mean(dt),low1:1000/mean(dt.slice(-Math.ceil(dt.length*.01))),slowest:dt.slice(-5),meanMs:mean(dt),p95:dt[Math.ceil(dt.length*.95)-1],calls:mean(calls),triangles:mean(tris),heapMiB:performance.memory.usedJSHeapSize/1048576,latency,meanInputMs:latency.length?mean(latency):null,...r.info.memory}
    })
    Object.assign(result,{load,errors,sha256:createHash('sha256').update(html).digest('hex')})
    console.log(prefix,result);writeFileSync(prefix+'.json',JSON.stringify(result,null,2))
    await page.close();assert.deepEqual(errors,[])
  }
}finally{await browser.close()}
