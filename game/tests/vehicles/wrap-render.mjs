import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {build} from 'vite'
import {viteSingleFile} from 'vite-plugin-singlefile'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'
import {compressModels} from '../../tools/build/offline-game.mjs'

// The probe only exposes existing game objects, not an alternative paint or network path.
export async function renderWrap(plugins=[],out='local/test-output/phase3-wrap'){
  mkdirSync(out,{recursive:true})
  const probe={name:'wrap-check',enforce:'pre',transform(code,id){
    if(id.endsWith('/src/gameplay/multiplayer/webrtc-room.js'))return code.replace('iceServers=DEFAULT_ICE,signalFactory=openMqttSignal','iceServers=[],signalFactory=null')
    if(id.endsWith('/src/core/main.js'))return `import {applyWrap,disposeWrap} from '../vehicles/traffic/fleet-models.js'\n`+code.replace('openStop(firstStop)',`
      openStop(firstStop);window.w={T,applyWrap,disposeWrap,garage,hero,renderer,scene,state,car,bridge,mp,gear:quests.gear,changeMode,travel}
    `)
  }}
  const result=await build({configFile:false,logLevel:'error',publicDir:false,cacheDir:out+'/vite',plugins:[...plugins,probe,viteSingleFile()],
    build:{write:false,outDir:out,emptyOutDir:false}})
  const html=compressModels(result.output.find(f=>f.fileName==='index.html').source),url='https://wrap.test/'
  const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
  const errors=[],stats=[]
  try{
    const ctx=await browser.newContext({offline:true,viewport:{width:1024,height:640}})
    await ctx.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:html}):r.abort())
    async function open(){
      const page=await ctx.newPage();page.setDefaultTimeout(90000)
      page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
      page.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(0,1200));errors.push(m.text())}})
      await page.goto(url+'#parking');await page.waitForSelector('#load[hidden]',{state:'attached'})
      return page
    }
    const p=await open()
    const style={body:'coupe',preset:0,color:'#b01d56',finish:'chameleon',decal:'prism',rim:'split',glow:'#26ffd9'}
    const prepare=async()=>p.evaluate(()=>{
      const {T,renderer,garage}=w
      renderer.setAnimationLoop(null)
      const env=w.studio=new T.Scene(),cam=w.cam=new T.PerspectiveCamera(35,1,.1,40)
      env.background=new T.Color(0xcedde1)
      const floor=new T.Mesh(new T.PlaneGeometry(50,50),new T.MeshLambertMaterial({color:0x525c61}))
      floor.rotation.x=-Math.PI/2;floor.position.y=-.007
      const sun=new T.DirectionalLight(0xfff5da,2.4);sun.position.set(-3,6,-4)
      const rim=new T.DirectionalLight(0xc7ebff,1.1);rim.position.set(3,3,1)
      env.add(floor,sun,rim,new T.HemisphereLight(0xfff9f2,0xc8d9ed,1.6))
      w.preview=garage.previewCar();env.add(w.preview)
      renderer.setPixelRatio(1)
      const canvas=renderer.domElement;document.body.append(canvas)
      canvas.style.cssText='display:block!important;position:fixed!important;inset:0!important;z-index:2147483647!important;width:100vw!important;height:100vh!important;pointer-events:none'
      w.draw=()=>{
        cam.aspect=innerWidth/innerHeight;cam.position.set(-4.9,2.65,-4.35).multiplyScalar(Math.max(1,1.05/cam.aspect));cam.lookAt(0,.75,0);cam.updateProjectionMatrix()
        renderer.setSize(innerWidth,innerHeight,false);renderer.render(env,cam)
        const gl=renderer.getContext(),pixels=new Uint8Array(innerWidth*innerHeight*4)
        gl.readPixels(0,0,innerWidth,innerHeight,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
        let hash=17;const colors=new Set()
        for(let i=0;i<pixels.length;i+=28){const v=(pixels[i]<<16)+(pixels[i+1]<<8)+pixels[i+2];colors.add(v);hash=Math.imul(hash^v,16777619)}
        return {hash,colors:colors.size,calls:renderer.info.render.calls}
      }
      return localStorage.getItem('smu:gear:1')
    })
    const saved=await prepare()
    async function shot(name,look,quality,door=0){
      const result=await p.evaluate(({look,quality,door})=>{
        const {preview,applyWrap,draw}=w;applyWrap(preview,look,quality)
        preview.getObjectByName('DriverDoor').rotation.y=door
        return {...draw(),rim:preview.getObjectsByProperty('name','WrapRim').length,decal:preview.getObjectsByProperty('name','WrapDecal').length}
      },{look,quality,door})
      assert(result.colors>70&&result.calls>12,JSON.stringify(result));assert.equal(result.rim,look.rim==='stock'?0:4)
      assert.equal(result.decal,look.decal==='none'?0:3)
      const data=PNG.sync.read(await p.screenshot({path:`${out}/${name}.png`,animations:'disabled'}))
      assert(new Set(data.data.values()).size>80);stats.push({name,...result});return result.hash
    }
    const variants=['gloss','matte','metal','chrome','chameleon']
    for(const finish of variants)await shot(finish,{...style,finish},3)
    assert.equal(new Set(stats.map(r=>r.hash)).size,5,'Finishes rendered identically')
    for(const [i,body] of ['mini','saloon','suv','coupe','sports'].entries()){
      const rim=['stock','star','disc','split','turbine'][i],decal=['none','lanes','pulse','prism','lanes'][i]
      await shot(body,{...style,body,rim,decal,finish:variants[i]},1,i===2?-.98:0)
    }
    await p.setViewportSize({width:390,height:844});await shot('portrait',{...style,body:'sports',rim:'turbine'},1)
    assert.equal(await p.evaluate(()=>localStorage.getItem('smu:gear:1')),saved)
    const actual=await p.evaluate(style=>{
      const {garage,gear,state,hero,car,scene,mp,bridge,preview,disposeWrap,applyWrap}=w
      const check=(ok,why)=>{if(!ok)throw Error(why)}
      const root=hero.root,at=n=>root.getObjectByName(n),body=at('PlayerCar'),pos=state.pos
      check(!at('WrapRim'),'Preview changed the real car')
      for(let i=0;i<25;i++)applyWrap(preview,{...style,body:i%2?'sports':'mini'},i%4)
      check(preview.getObjectsByProperty('name','WrapRim').length===4,'Preview accumulated parts')
      disposeWrap(preview);check(!preview.getObjectByName('WrapDecal'),'Preview release')
      check(!gear.saveStyle(style,17)&&gear.saveStyle(style,18),'Level gating')
      pos.set(218,0,-75);check(garage.change('walk','car',pos,0,1),'Cannot summon own car')
      state.mode='car';garage.cancel();car.update(2,4,1.2,.6,1);garage.wrapLighting(1,3)
      const rim=at('LeftFrontAxle').children[0];check(rim.getObjectByName('WrapRim')&&rim.rotation.x!==0,'Wheel detached')
      check(at('DoorPanel').getObjectByName('WrapDecal')&&at('SportLip').visible,'Fittings missing')
      check(at('WrapGlow').visible,'Night lighting');garage.wrapLighting(0,3);check(!at('WrapGlow').visible,'Day lighting')
      const packet=JSON.parse(JSON.stringify(bridge.snapshot()))
      check(packet.ve.length===8&&packet.ve[0]===0x25b8a0&&packet.cw.length===5,'Old wire shape changed')
      const remote=mp.remotes,env={scene,roomKey:'',eye:pos,night:1,quality:1,names:false,pillion:()=>false,vehicleOf:()=>null,holderOf:()=>null}
      function receive(values){
        remote.applySnapshot({id:'wrap-test',name:'车友',x:pos.x,y:pos.y,z:pos.z,m:'car',...values})
        remote.update(2.1,.016,env);return remote.get('wrap-test').root
      }
      const peer=receive(packet);check(peer.getObjectByName('WrapGlow')?.visible&&peer.getObjectByName('WrapRim'),'Remote missing')
      check(receive({ve:packet.ve}).getObjectByName('WrapRim')===undefined,'Legacy packet retained custom rims')
      check(!receive({...packet,cw:[1,2,3,90,-1]}).getObjectByName('WrapGlow'),'Malformed packet fitted')
      receive(packet);remote.remove('wrap-test');check(!peer.getObjectByName('WrapGlow'),'Remote leak')
      check(garage.change('car','walk',pos,.3,3),'Cannot park');state.mode='walk';car.hide();garage.cancel()
      const parked=scene.children.find(n=>n.name==='PlayerCar'&&n.visible)
      check(parked?.getObjectByName('WrapRim')&&parked.getObjectByName('SportLip').visible,'Parked details')
      garage.maskCars(new Set(['car']),pos);check(!parked.visible,'Parking mask')
      garage.maskCars(null,pos);check(parked.visible,'Parking unmask')
      const loan=garage.fleet.get('gate-e-1');pos.set(loan.x,loan.y,loan.z+1.44)
      check(garage.change('walk','car',pos,0,5,loan.id)&&!body.getObjectByName('WrapRim'),'Borrowed car contaminated')
      garage.cancel();check(garage.drop(pos,0),'Emergency pickup')
      const own=garage.fleet.get('car');pos.set(own.x,own.y,own.z+1.2)
      check(garage.change('walk','car',pos,0,6,'car')&&body.getObjectByName('WrapRim'),'Remount missing wrap')
      garage.cancel();check(garage.drop(pos,.2),'Own car drop');garage.save()
      return {style:gear.data.style,packet,xy:[own.x,own.z]}
    },style)
    assert.deepEqual(actual.style,style)
    await p.reload();await p.waitForSelector('#load[hidden]',{state:'attached'})
    assert.deepEqual(await p.evaluate(()=>{
      const {gear,garage,state,scene}=w,own=garage.fleet.get('car')
      state.pos.set(own.x,own.y,own.z+1.2);garage.maskCars(null,state.pos)
      const parked=scene.children.find(n=>n.name==='PlayerCar'&&n.visible)
      return [gear.data.style,[own.x,own.z],parked?.getObjectsByProperty('name','WrapRim').length,own.wrapPacket]
    }),[style,actual.xy,4,actual.packet.cw])
    assert.deepEqual(errors,[])
    writeFileSync(out+'/render.json',JSON.stringify({actual,stats,errors},null,2))
    console.log('Wrap render passed: 5 finishes, 5 bodies, 4 new rims, desktop/mobile, save, remount, reload, old/new snapshots')
  }finally{await browser.close()}
}
if(import.meta.url===pathToFileURL(process.argv[1]??'').href)await renderWrap()
