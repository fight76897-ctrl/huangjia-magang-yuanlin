import assert from 'node:assert/strict'
import {build} from 'vite'
import {viteSingleFile} from 'vite-plugin-singlefile'
import {compressModels} from '../../tools/build/offline-game.mjs'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'

export async function wrapFixture(plugins,out,perf=false){
  mkdirSync(out,{recursive:true})
  const probe={name:'wrap-store',enforce:'pre',transform(code,id){
    if(id.endsWith('/src/gameplay/multiplayer/webrtc-room.js'))return code.replace('iceServers=DEFAULT_ICE,signalFactory=openMqttSignal','iceServers=[],signalFactory=null')
    if(!id.endsWith('/src/core/main.js'))return
    assert(code.includes('state.condition='),'Wire state.condition before running wrap shop tests')
    code=code.replace('openStop(firstStop)',`memory.set('phone:hello');state.timeScale=0;state.autoQuality=false;openStop(firstStop)
      window.w={T,state,garage,hero,renderer,scene,camera,car,mp,quests,ui,place,travel,changeMode,bridge,keys,clear,follow,proximity,
        tick:()=>frame(prev+1000/30),drive:()=>walk(1/60),setClock:dt=>{t+=dt},get time(){return t}}`)
    if(perf)code=code.replace('renderer.setAnimationLoop(frame)',`{
      let i=0;const yaw=state.yaw,dc=[],ts=[]
      renderer.setAnimationLoop(()=>{
        if(i>=210)return
        if(i>=30)state.yaw=yaw+.65*Math.sin((i-29)*Math.PI/90)
        const at=performance.now();frame(prev+1000/30);i++
        if(i>=30){dc.push(renderer.info.render.calls);ts.push(at)}
        if(i===210)window.done={dc,ts,pos:pos.toArray(),cam:camera.position.toArray(),rot:camera.quaternion.toArray(),quality:state.quality,crowd:state.crowdDensity,time:state.hour,weather:state.weather}
      })
    }`)
    return code
  }}
  const result=await build({configFile:false,publicDir:false,logLevel:'error',cacheDir:out+'/vite',plugins:[...plugins,probe,viteSingleFile()],build:{write:false,outDir:out,emptyOutDir:false}})
  const html=compressModels(result.output.find(f=>f.fileName==='index.html').source),url='https://shop.test/'
  const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
  const errors=[]
  async function create(width,height,touch=false){
    const ctx=await browser.newContext({offline:true,deviceScaleFactor:1,hasTouch:touch,isMobile:touch,viewport:{width,height}})
    await ctx.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:html}):r.abort())
    await ctx.addInitScript(({touch,perf})=>{
      if(!touch)Object.defineProperty(navigator,'maxTouchPoints',{get:()=>0})
      if(!perf)return
      let s=280675;Math.random=()=>((s=(Math.imul(1664525,s)+1013904223)>>>0)/4294967296)
    },{touch,perf})
    return ctx
  }
  async function open(ctx){
    const p=await ctx.newPage();p.setDefaultTimeout(90000)
    p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
    p.on('console',m=>{if(m.type()==='error'){errors.push(m.text().slice(0,800));console.error(errors.at(-1))}})
    await p.goto(url+(perf?'#ruyi':'#parking'));await p.waitForSelector('#load[hidden]',{state:'attached'})
    return p
  }
  return {browser,errors,open,create}
}
