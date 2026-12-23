import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'

// Intercept imports locally, without starting the campus or writing a model.
export async function check(capture){
  const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
  try{
    const page=await browser.newPage(),errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.route('https://avatar.test/**',route=>{
      const path=new URL(route.request().url()).pathname
      if(path==='/')return route.fulfill({contentType:'text/html',body:`<style>body{margin:0}</style>
        <script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js",
        "three/addons/":"/node_modules/three/examples/jsm/"}}</script>`})
      // Modules only. The model file stays out, this is the view without it.
      if(!path.startsWith('/node_modules/three/')&&!/^\/src\/(?:[a-z-]+\/)*[\w-]+\.js(on)?$/.test(path))return route.abort()
      return route.fulfill({path:fileURLToPath(new URL('../..'+path,import.meta.url)),
        contentType:path.endsWith('.json')?'application/json':'text/javascript'})
    })
    await page.goto('https://avatar.test/')
    await page.evaluate(async()=>{
      const T=await import('three'),{student}=await import('/src/actors/player/people.js')
      const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
      document.body.append(renderer.domElement)
      const scene=new T.Scene(),light=new T.DirectionalLight(0xfff3dd,2.05)
      scene.background=new T.Color(0xcadbe0)
      light.position.set(3,6,-4);scene.add(light,new T.HemisphereLight(0xfffdfe,0xf1e9d8,1.96))
      const hero=student(scene,0xfffbef,0x22475b,true)
      const npcs=[0xfad073,0x73b7cc,0xe58b71,0x97c1b1,0xfba5a4,0x89a6dc].map((c,i)=>student(scene,c,0x283449,false,i+1))
      window.renderAvatar=(mode,phase)=>{
        const lineup=mode==='lineup',bike=mode==='ride',crowd=mode==='crowd'||lineup,close=mode==='portrait',row=mode==='row'
        const detail=['face','profile','blink','turn'].includes(mode),follow=mode==='follow'
        renderer.setSize(innerWidth,innerHeight)
        const span=crowd?5.44:bike?2.15:1.24,aspect=innerWidth/innerHeight
        const h=lineup?.57:detail?.355:close?.88:Math.max(mode==='rain'?2.64:2.19,span/aspect)
        const w=h*aspect,camera=follow?new T.PerspectiveCamera(aspect<.83?68:54,aspect,.02,50):
          new T.OrthographicCamera(-w/2,w/2,h/2,-h/2,.01,50)
        const cy=lineup?1.53:detail?1.587:close?1.54:row||mode==='desk'?.8:mode==='rain'?1.18:.961
        if(follow)camera.position.set(.5,2.48,5.4)
        else if(lineup)camera.position.set(0,cy+.15,-5)
        else if(detail)camera.position.set(mode==='profile'?5:mode==='turn'?-3.8:0,cy+.08,mode==='profile'?-.38:-5)
        else camera.position.set(bike||row||mode==='run'||mode==='desk'?4:1,cy+.62,mode==='back'?5:bike||row||mode==='run'?-.65:-5)
        camera.lookAt(0,cy,detail?-.025:0)
        hero.root.visible=!crowd
        hero.animate(detail?2.61:.3,phase,bike?8:mode==='run'?6.55:mode==='walk'||follow?3.25:0,bike,0,row,mode==='rain',mode==='desk')
        if(detail&&mode!=='blink')hero.root.getObjectByName('Portrait').morphTargetInfluences[0]=0
        npcs.forEach((npc,i)=>{
          npc.root.visible=crowd
          if(crowd){
            npc.root.position.x=(i-2.5)*(lineup?.58:.88)
            npc.animate(lineup?0:.3,phase+i,lineup?0:1.45,false,0)
          }
        })
        renderer.render(scene,camera)
        const ctx=document.createElement('canvas').getContext('2d')
        ctx.drawImage(renderer.domElement,0,0,230,144)
        const pixels=new Uint32Array(ctx.getImageData(0,0,230,144).data.buffer)
        if(new Set(pixels).size<90)throw Error('Blank '+mode)
        return pixels.reduce((hash,v)=>Math.imul(hash^v,16777619),0)
      }
      window.exportAvatar=async()=>{
        const {GLTFExporter}=await import('three/addons/exporters/GLTFExporter.js')
        const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js')
        const model=new T.Scene(),rider=student(model,0xfffbef,0x22475b,true),times=[],motion=[]
        rider.root.name='Student'
        rider.root.traverse(o=>{
          if(o.isMesh&&o.material.transparent)o.visible=false
          if(o.isGroup)motion.push({o,positions:[],rotations:[]})
        })
        for(let i=0;i<=48;i++){
          times.push(i/24);rider.animate(i/24,i*Math.PI/12,7.8,true,0)
          for(const {o,positions,rotations} of motion){positions.push(...o.position.toArray());rotations.push(...o.quaternion.toArray())}
        }
        const tracks=motion.flatMap(({o,positions,rotations})=>[
          new T.VectorKeyframeTrack(o.name+'.position',times,positions),new T.QuaternionKeyframeTrack(o.name+'.quaternion',times,rotations)])
        const clip=new T.AnimationClip('ForwardCycling',2,tracks)
        const data=await new GLTFExporter().parseAsync(model,{binary:true,animations:[clip]})
        const glb=await new GLTFLoader().parseAsync(data,'')
        if(glb.animations[0].tracks.length!==tracks.length)throw Error('Missing joint tracks')
        const face=glb.scene.getObjectByName('Portrait')
        if(!face?.geometry.attributes.color||face.morphTargetInfluences?.length!==1)throw Error('Lost portrait data')
        const mixer=new T.AnimationMixer(glb.scene)
        mixer.clipAction(glb.animations[0]).play()
        let gap=0
        for(const t of times){
          mixer.setTime(t);glb.scene.updateMatrixWorld(true)
          for(const side of ['Left','Right']){
            const at=(name,y=0,z=0)=>glb.scene.getObjectByName(side+name).localToWorld(new T.Vector3(0,y,z))
            gap=Math.max(gap,at('Foot',-.108,-.055).distanceTo(at('Pedal',.018)),at('Hand').distanceTo(at('Grip')))
          }
        }
        if(gap>1e-5)throw Error('GLB joint contact '+gap)
        const url=await new Promise(resolve=>{
          const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.readAsDataURL(new Blob([data]))
        })
        return {gap,tracks:tracks.length,base64:url.split(',')[1]}
      }
    })
    const views=[[1280,600,['crowd','ride','run','row','follow']],[390,844,['walk','ride','back','rain','desk','follow']],
      [480,480,['portrait']],[640,640,['face','turn','profile','blink']],[1800,300,['lineup']]]
    let openEyes
    for(const [width,height,modes] of views){
      await page.setViewportSize({width,height})
      for(const mode of modes){
        const start=await page.evaluate(m=>window.renderAvatar(m,1.08),mode)
        const image=await page.screenshot()
        if(capture)await capture(image,mode,width)
        if(mode==='face')openEyes=start
        if(mode==='blink')assert.notEqual(start,openEyes,'Eyelid morph is not visible')
        if(['ride','run','walk','row','crowd','follow'].includes(mode))assert.notEqual(await page.evaluate(m=>window.renderAvatar(m,3.74),mode),start,mode)
      }
    }
    const {gap,tracks,base64}=await page.evaluate(()=>window.exportAvatar())
    const glb=Buffer.from(base64,'base64')
    assert.deepEqual(errors,[])
    console.log('Avatar WebGL:',views.flatMap(v=>v[2]).length,'views, GLB bytes',glb.length,'tracks',tracks,'max contact gap',gap)
    return glb
  }finally{await browser.close()}
}

if(process.argv[1]===fileURLToPath(import.meta.url))await check()
