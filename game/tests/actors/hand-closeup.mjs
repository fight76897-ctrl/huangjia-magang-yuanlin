import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'

const trial=process.argv.includes('--candidate')
const folder='local/renders/phase2/hands'+(trial?'/candidate':'/game')
mkdirSync(folder,{recursive:true})
const server=await createServer({configFile:false,cacheDir:'node_modules/.vite-fingers',logLevel:'error',
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null},optimizeDeps:{entries:['src/actors/player/people.js']},
  plugins:[{name:'hand-camera',enforce:'pre',transform(code,id){
    if(trial&&id.endsWith('/src/actors/avatar/avatar-runtime.js')){
      return code.replace("new URL('../assets/hero-toon.glb?inline',import.meta.url)","new URL('/__trial',location.href)")
    }
  },configureServer(s){
    s.middlewares.use('/__hand',(_,res)=>{res.setHeader('Content-Type','text/html');res.end('<link rel="icon" href="data:,">')})
    if(trial)s.middlewares.use('/__trial',(_,res)=>{
      res.setHeader('Content-Type','model/gltf-binary');res.end(readFileSync('../local/mixamo/converted/hero-toon.glb'))
    })
  }}]})
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
  await server.listen()
  const page=await browser.newPage(),errors=[]
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,400))})
  await page.goto(server.resolvedUrls.local[0]+'__hand')
  await page.evaluate(async()=>{
    const {prepareAvatar,student,gaitPhase}=await import('/src/actors/player/people.js')
    const T=await import('/node_modules/three/build/three.module.js')
    await prepareAvatar()
    const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true}),sun=new T.DirectionalLight(0xffffff,2.3)
    const scene=new T.Scene(),cam=new T.PerspectiveCamera(24,1,.008,30)
    scene.background=new T.Color(0xcbd7d8);sun.position.set(3,4,-5);scene.add(sun,new T.HemisphereLight(0xffffff,0xe2e4ea,1.9))
    renderer.setSize(420,420)
    window.handStudy=(female)=>{
      const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');canvas.width=1680;canvas.height=840
      const hero=student(scene,0xfffbef,0x22475b,true),model=hero.avatar.model
      const look=hero.root.getObjectByName('Portrait').userData;look.setGender(female);look.access=0
      const at=name=>model.getObjectByName(name),pos=name=>at(name).getWorldPosition(new T.Vector3())
      const states=[]
      for(const [col,v] of [0,2.0332,5.382,0].entries()){
        hero.avatar.reset();hero.root.position.setScalar(0)
        let phase=0
        for(let frame=0;frame<83;frame++){
          hero.root.position.z-=v/60;phase+=gaitPhase(v/60,v)
          hero.animate(1+frame/60,phase,v,false,0,false,false,false,()=>0,{forward:1})
        }
        hero.root.updateMatrixWorld(true)
        const part=at('Arms'+(female?'F':'M'))
        states.push({clip:hero.avatar.player.clip,seconds:model.animations.find(c=>c.name===hero.avatar.player.clip)?.duration,
          weights:part.morphTargetInfluences.slice(),visible:part.visible})
        for(const [row,side] of ['R','L'].entries()){
          const s=row?-1:1,focus=pos(side+'Palm').lerp(pos(side+'Digit1'),1.86)
          const offset=new T.Vector3(s*.60,-.07,-.35)
          if(col===3){
            focus.copy(pos('Skull')).lerp(pos('Chest'),.26)
            offset.set(s*.58,.04,-1.27)
          }
          cam.position.copy(focus).add(offset);cam.lookAt(focus);renderer.render(scene,cam)
          ctx.drawImage(renderer.domElement,420*col,420*row)
        }
      }
      scene.remove(hero.root)
      return {data:canvas.toDataURL('image/png').split(',')[1],states,gl:renderer.getContext().getError()}
    }
  })
  for(const sex of ['M','F']){
    const {data,states,gl}=await page.evaluate(f=>window.handStudy(f),sex==='F')
    assert.deepEqual(errors,[]);assert.equal(gl,0)
    assert.deepEqual(states.map(r=>r.clip),['Idle','Walk','Run','Idle'])
    if(trial)assert(Math.abs(states[0].seconds-298/30)<.001,'Wrong trial model')
    assert(states.every(r=>r.visible&&r.weights.length===25&&r.weights.slice(1).some(v=>v>.01)&&r.weights.every(v=>v>=0&&v<=1)))
    const image=Buffer.from(data,'base64'),pixels=PNG.sync.read(image)
    assert(new Set(pixels.data).size>100)
    writeFileSync(`${folder}/${sex}.png`,image)
    writeFileSync(`${folder}/${sex}.json`,JSON.stringify(states,null,2))
    console.log(sex,states.map(s=>s.seconds),image.length)
  }
}finally{await browser.close();await server.close()}
