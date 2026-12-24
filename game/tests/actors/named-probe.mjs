import {createServer} from 'vite'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'

export const output=process.env.NAMED_OUT||'local/renders/character/people'
// Only expose inspection, movement and location helpers in the Vite test server.
const probe={name:'named-probe',enforce:'pre',transform(code,id){
  if(!id.endsWith('/src/core/main.js'))return
  for(const hook of ['namedCampus(','...named.people','named.offer(','named.update('])assert(code.includes(hook),hook)
  return code.replace('openStop(firstStop)',`window.ng={
    named,state,hero,camera,scene,world,enter,travel,ui,lens,sites,proximity,residents,security,volunteers,crowd,riders,renderer,shadows,
    get host(){return host},get time(){return t},
    go(x,z,yaw=0,distance=3.8){clear();state.yaw=heading=yaw;camDist=distance;pitch=.13;hero.root.rotation.y=-yaw;pos.set(x,floorAt(x,z),z);lastHud=-1},
    blocked(x,z){const y=floorAt(x,z);return !!(state.inside?.world||world).capsuleIntersect(new Capsule(new T.Vector3(x,y+.36,z),new T.Vector3(x,y+1.43,z),.335))}
  };state.timeScale=0;openStop(firstStop)`)
}}

export async function run(check){
  const server=await createServer({configFile:false,plugins:[probe],logLevel:'error',cacheDir:'node_modules/.vite-named',
    server:{host:'127.0.0.1',port:0,hmr:false,watch:null,forwardConsole:false},optimizeDeps:{entries:['src/core/main.js']}})
  let browser
  try{
    await server.listen();mkdirSync(output,{recursive:true})
    browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
    const page=await browser.newPage({viewport:{width:1280,height:800},hasTouch:true}),errors=[]
    page.setDefaultTimeout(16000)
    page.on('pageerror',e=>{console.error(e.stack);errors.push(e.message)})
    page.on('console',m=>{if(m.type()==='error'){console.error(m.text());errors.push(m.text())}})
    const ready=()=>page.waitForFunction(()=>window.ng&&document.querySelector('#load[hidden]'),null,{timeout:120000})
    await page.goto(server.resolvedUrls.local[0]);await ready()
    const tick=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
    async function shot(name){
      await tick()
      const {width,height,data}=PNG.sync.read(await page.screenshot({path:`${output}/${name}.png`}))
      const colors=new Set()
      for(let x=width>>2;x<width*.75;x+=4)for(let y=height>>2;y<height*.75;y+=4)colors.add(data.readUInt32BE(4*(x+width*y)))
      assert(colors.size>(process.env.NO_PIXELS?-1:120),`${name} blank`)
      assert(await page.evaluate(()=>{const d=document.querySelector('dialog[open]');return !d||d.scrollWidth<=d.clientWidth+1}),name+' overflow')
    }
    await check({page,ready,tick,shot})
    assert.deepEqual(errors,[])
  }finally{await browser?.close();await server.close()}
}
