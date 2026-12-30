import assert from 'node:assert/strict'
import * as T from 'three'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'
import {student,gaitPhase} from '../../src/actors/player/people.js'
import {gaitSpeeds} from '../../src/physics/movement/motion.js'
import {poses} from '../../src/gameplay/photography/poses.js'

const hero=student(new T.Scene(),0xfffbef,0x22475b,true),root=hero.root
const at=name=>root.getObjectByName(name),point=name=>at(name).getWorldPosition(new T.Vector3())
const bottom=name=>new T.Box3().setFromObject(at(name),true).min.y
const near=(a,b,eps=1e-5)=>assert.ok(Math.abs(a-b)<eps,`${a} != ${b}`)
let time=0,phase=0
function tick({speed=0,lift=0,floor=null,rain=false,...options}={}){
  time+=1/60
  if(!lift)phase+=gaitPhase(speed/60,speed,!!floor)
  root.position.y=lift
  hero.animate(time,phase,speed,false,lift,false,rain,false,floor,options)
  root.updateMatrixWorld(true)
}
function hold(options,n=75){for(let i=0;i<n;i++)tick(options)}

// A foot contact advances half a cycle. Check the calibrated contacts per
// minute independently of the distance interpolation between pace presets.
for(const [pace,spm] of Object.entries({walk:158,brisk:166,jog:168,run:178,sprint:194})){
  const speed=gaitSpeeds[pace]
  near(gaitPhase(speed*60/spm,speed),Math.PI)
  near(gaitPhase(speed*60/(spm+14),speed,true),Math.PI)
}
const steps=[]
let supportSamples=0,maxSlip=0
for(const speed of [1.5,4,5.5]){
  const onStep=s=>steps.push(s)
  let planted=false,peak=0,lastHip
  for(let i=0;i<150;i++){
    const before=point('RightFoot').z
    root.position.z-=speed/60;tick({speed,onStep})
    const floor=bottom('RightFoot'),hip=point('RightHip').y
    if(lastHip)assert.ok(Math.abs(hip-lastHip)<.055,'Abrupt pelvis shift')
    lastHip=hip
    if(planted&&floor<1e-5&&i>55){
      const z=point('RightFoot').z
      near(z,before,.001);supportSamples++;maxSlip=Math.max(maxSlip,Math.abs(z-before))
    }
    planted=floor<1e-5;peak=Math.max(peak,floor)
    assert.ok(floor>-.0001)
    if(speed===1.5)near(Math.min(floor,bottom('LeftFoot')),0)
  }
  assert.ok(peak>(speed===1.5?.1:.28))
}
assert.equal(steps.length,Math.floor(phase/Math.PI))
assert.ok(steps.every((s,i)=>!i||steps[i-1]===-s))
assert(supportSamples>0)
console.log('Gait contacts',{steps:steps.length,supportSamples,maxSlipMm:maxSlip*1000})
const pitch=at('Torso').rotation.x
tick();assert.ok(at('Torso').rotation.x<-.08&&pitch<-.17)
hold({});root.position.z=0
const turns=[]
for(let i=0;i<45;i++){
  const yaw=2.9+i*.04
  root.rotation.y=Math.atan2(Math.sin(yaw),Math.cos(yaw));tick()
  turns.push(at('Torso').rotation.y)
}
assert.ok(Math.min(...turns.slice(5))>.02,'Lost turn across yaw wrap')
root.rotation.y=0;hold({})
const gaze=[],breath=[]
for(let i=0;i<600;i++){tick();gaze.push(at('Head').rotation.y);breath.push(at('Torso').position.y)}
assert.ok(Math.max(...gaze)-Math.min(...gaze)>.3&&Math.max(...breath)-Math.min(...breath)>.007)
for(let i=1;i<42;i++){
  const u=i/42
  tick({lift:3.2*u*(1-u),vertical:4.5-9*u})
  if(i===21)assert.ok(bottom('RightFoot')>1.04)
}
hold({},6);assert.ok(point('RightHip').y<.82)
hold({},30);near(point('RightHip').y,.903,.001)
phase=-gaitPhase(1.5/60,1.5,true);hero.animate(time,0,0,false,0)
tick({speed:1.5,floor:(x,z)=>z<-.25?.15:0})
near(bottom('RightFoot'),.15);near(bottom('LeftFoot'),0)
tick({speed:1.5,floor:(x,z)=>z<-.25?.15:0})
assert.ok(bottom('LeftFoot')>0)
hold({})

assert.equal(new Set(poses.map(p=>p.id)).size,19)
const neutral=at('Portrait').geometry
for(const {id:pose} of poses){
  const y=point('RightHip').y
  tick({pose});near(point('RightHip').y,y,.01)
  hold({pose})
  root.traverseVisible(o=>{
    assert.ok(o.matrixWorld.elements.every(Number.isFinite),pose)
    if(o.isMesh)assert.ok(new T.Box3().setFromObject(o,true).min.y>-.001,`${pose} below floor`)
  })
  if(pose==='smile')assert.notEqual(at('Portrait').geometry,neutral)
  if(pose==='lie')assert.ok(point('Head').y<.21)
  if(pose==='sit')assert.ok(point('LeftHip').y<.13)
  if(pose==='stretch')assert.ok(point('LeftHand').y>1.8)
  if(pose==='umbrella')near(point('RightHand').distanceTo(at('Umbrella').localToWorld(new T.Vector3(0,-.802,0))),0)
  const prop={phone:'PosePhone',call:'PosePhone',drink:'PoseBottle',read:'PoseBook',umbrella:'Umbrella'}[pose]
  if(prop)assert.ok(at(prop).visible)
  hold({});if(prop)assert.ok(!at(prop).visible)
  assert.equal(at('Portrait').geometry,neutral);near(point('RightHip').y,.903,.001)
}
hold({pose:'sit',support:{height:.44}});near(point('RightHip').y,.554)
hold({pose:'rail',support:{height:1,distance:.5}})
near(point('RightHand').z,-.5);near(point('RightHand').y,1.025)
hold({rain:true})
for(let i=0;i<24;i++){
  tick({pose:'wave',rain:true})
  if(at('Umbrella').visible)near(point('RightHand').distanceTo(at('Umbrella').localToWorld(new T.Vector3(0,-.802,0))),0)
}
assert.ok(!at('Umbrella').visible)
hold({pose:'read'});hero.animate(time,0,5,true,0)
assert.ok(!at('PoseBook').visible&&at('Bicycle').visible)
near(point('RightHand').distanceTo(point('RightGrip')),0)

const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({hasTouch:true}),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('https://poses.test/**',route=>{
    const path=new URL(route.request().url()).pathname
    if(path==='/')return route.fulfill({contentType:'text/html',body:''})
    if(path==='/icons.js'){
      const names='createElement Armchair ChevronsDown BedSingle MoveUp Moon Shirt BrickWall Fence Hand HandMetal Smile Smartphone Phone BookOpen Backpack Umbrella GlassWater Music Camera ChevronLeft ChevronRight PersonStanding'
      return route.fulfill({contentType:'text/javascript',body:`export const {${names.split(' ').join(',')}}=window.lucide`})
    }
    if(!/^\/(src|node_modules\/(three|lucide))\/[\w./-]+\.(js|css|json)$/.test(path))return route.abort()
    const contentType=path.endsWith('.css')?'text/css':path.endsWith('.json')?'application/json':'text/javascript'
    return route.fulfill({path:fileURLToPath(new URL('../..'+path,import.meta.url)),contentType})
  })
  await page.goto('https://poses.test/')
  await page.addScriptTag({url:'/node_modules/lucide/dist/umd/lucide.min.js'})
  await page.addScriptTag({type:'importmap',content:JSON.stringify({imports:{lucide:'/icons.js',
    three:'/node_modules/three/build/three.module.js','three/addons/':'/node_modules/three/examples/jsm/'}})})
  await page.addStyleTag({url:'/src/presentation/ui/style.css'});await page.addStyleTag({url:'/src/gameplay/photography/poses.css'})
  await page.evaluate(async()=>{
    const {poseWheel}=await import('/src/gameplay/photography/poses.js'),{student}=await import('/src/actors/player/people.js')
    window.state={};window.wheel=poseWheel(state,{onChange:id=>window.last=id})
    const T=await import('/node_modules/three/build/three.module.js')
    const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
    const scene=new T.Scene(),hero=student(scene,0xfffbef,0x22475b,true)
    document.body.append(renderer.domElement)
    scene.add(new T.HemisphereLight(0xffffff,0xd9c8bf,2.7))
    scene.background=new T.Color(0xcadbe0)
    window.renderPose=pose=>{
      const h=Math.max(2.8,2.25*innerHeight/innerWidth),w=h*innerWidth/innerHeight
      const camera=new T.OrthographicCamera(-w/2,w/2,h/2,-h/2,.01,30)
      camera.position.set(1.4,1.9,-5);camera.lookAt(0,1.17,0)
      renderer.setSize(innerWidth,innerHeight)
      for(let i=0;i<60;i++)hero.animate(i/60,0,0,false,0,false,false,false,null,{pose})
      renderer.render(scene,camera)
      const ctx=document.createElement('canvas').getContext('2d')
      ctx.drawImage(renderer.domElement,0,0,256,144)
      const pixels=new Uint32Array(ctx.getImageData(0,0,256,144).data.buffer)
      if(new Set(pixels).size<70)throw Error('Empty render '+pose)
      return pixels.reduce((hash,v)=>Math.imul(hash^v,16777619),0)
    }
  })
  for(const [width,height] of [[1024,720],[320,568],[640,320]]){
    await page.setViewportSize({width,height})
    const hashes=await page.evaluate(()=>['wave','read','umbrella'].map(renderPose))
    assert.equal(new Set(hashes).size,3)
    const avatar=PNG.sync.read(await page.screenshot())
    assert.ok(new Set(new Uint32Array(avatar.data.buffer,avatar.data.byteOffset,width*height)).size>100)
    await page.evaluate(()=>{wheel.select(null);wheel.open()})
    for(let i=0;i<3;i++){
      const buttons=page.locator('.poseChoice')
      assert.equal(await buttons.count(),i===0?7:6)
      assert.ok(await buttons.evaluateAll(nodes=>nodes.every(node=>{
        const b=node.getBoundingClientRect()
        return b.left>=0&&b.right<=innerWidth&&b.top>=0&&b.bottom<=innerHeight&&b.width>=44&&
          node.scrollWidth<=node.clientWidth&&node.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))
      })))
      await page.getByRole('button',{name:'下一组'}).tap()
    }
    const shot=PNG.sync.read(await page.screenshot())
    assert.ok(new Set(new Uint32Array(shot.data.buffer,shot.data.byteOffset,shot.width*shot.height)).size>80)
    await page.locator('[data-pose=sit]').tap()
    assert.deepEqual(await page.evaluate(()=>[state.pose,last,wheel.isOpen]),['sit','sit',false])
    await page.evaluate(()=>wheel.open());await page.keyboard.press('ArrowRight');await page.keyboard.press('Enter')
    assert.equal(await page.evaluate(()=>state.pose),'crouch')
    await page.evaluate(()=>wheel.toggle());await page.keyboard.press('Escape')
    assert.deepEqual(await page.evaluate(()=>[state.pose,wheel.isOpen]),['crouch',false])
  }
  await page.evaluate(()=>wheel.destroy());assert.equal(await page.locator('.poseWheel').count(),0)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
console.log('Player gait, landing, turn, stairs, 19 poses, support and keyboard/touch wheel passed')
