// Run from game/. Add --capture for the actual #swans entry, camera, interaction and collision scene.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {Scene,Vector3} from 'three'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {PNG} from 'pngjs'
import {blackSwans} from '../../src/actors/animals/black-swans.js'
import {water,waterLevel,ground,onLakeSteps,walkable,wet,segmentDistance,nearPath,bridges,civicObstacle,berthedBoats} from '../../src/world/map/layout.js'
import {canSwim} from '../../src/physics/movement/lake-entry.js'
import {railObstacle} from '../../src/world/water/lake-railings.js'
import {surfaceAt} from '../../src/vehicles/traffic/rides.js'
import {seeded} from '../../src/shared/utils/random.js'

const outline=water[1].ring.filter(([x,z])=>Math.abs(x)<270&&z>=-621&&z<=-345)
const pair=seed=>{
  const scene=new Scene(),birds=blackSwans(scene,seeded(seed))
  assert.equal(scene.children.filter(o=>o.name.startsWith('Jinghu_BlackSwan_')).length,2)
  assert.equal(birds.pair.length,2)
  return birds
}
const lawn=p=>p.z>-424&&p.x<-40&&surfaceAt({pos:p},[])==='grass'
const tmp=new Vector3()
function walkTest(seed){
  const swans=pair(seed),state={pos:swans.focus(),night:0}
  swans.restart(0)
  const last=swans.pair.map(b=>b.position.clone()),stopped=[0,0],grass=[0,0],returned=[false,false]
  for(let frame=1;frame<=255*30;frame++){
    const t=frame/30;swans.update(t,state)
    for(const [i,b] of swans.pair.entries()){
      const p=b.position,{x,y,z}=p,d=p.distanceTo(last[i])
      assert(d<.065&&Math.abs(y-last[i].y)<.022,`Discontinuous crossing ${seed}/${i} at ${t}`)
      if(!wet(x,z)&&!onLakeSteps(x,z)){
        assert(walkable(x,z)&&!civicObstacle(x,z,.4)&&!railObstacle(x,z,.4),'Invalid walk')
        assert(Math.abs(ground(x,z)-y)<.001,'Not supported on land')
        assert(!b.children.some(o=>o.name==='Wake'&&o.visible),'Wake on land')
        const feet=b.children.filter(o=>o.name==='Foot'&&o.visible)
        assert.equal(feet.length,2)
        const gaps=feet.map(f=>{f.getWorldPosition(tmp);return tmp.y-ground(tmp.x,tmp.z)})
        assert(Math.abs(Math.min(...gaps))<.005,'Missing foot contact')
        if(lawn(p)){grass[i]+=1/30;if(d<1e-6)stopped[i]+=1/30}
      }
      if(grass[i]&&y===waterLevel&&x<-55&&canSwim(x,z))returned[i]=true
      last[i].copy(p)
    }
  }
  assert(stopped.every(t=>t>5)&&grass.every(t=>t>10)&&returned.every(Boolean),`Incomplete grass walk ${seed} ${grass} ${stopped}`)
}
for(const seed of [1,3,4,42,777,1023,2465,9432])walkTest(seed)

function run(seed){
  const birds=pair(seed),start=birds.pair[0].position.clone()
  const states=birds.pair.map(b=>({last:b.position.clone(),yaw:b.rotation.y,north:false,south:false,heart:false,
    wet:0,deep:0,clearance:0,grass:0,visits:0,back:false,ashore:false}))
  let gap=Infinity,maxSpeed=0,maxTurn=0
  for(let j=1;j<=36000;j++){
    const t=j/10;birds.update(t)
    gap=Math.min(gap,birds.pair[0].position.distanceTo(birds.pair[1].position))
    for(const [i,b] of birds.pair.entries()){
      const m=states[i],p=b.position,{x,y,z}=p,turn=b.rotation.y-m.yaw
      maxSpeed=Math.max(maxSpeed,10*p.distanceTo(m.last))
      maxTurn=Math.max(maxTurn,10*Math.abs(Math.atan2(Math.sin(turn),Math.cos(turn))))
      assert(Number.isFinite(x+y+z+turn)&&b.visible)
      if(y===waterLevel){
        m.wet++
        assert(wet(x,z)&&!bridges.some(bridge=>nearPath(bridge,x,z,.8)),`Bridge or shore ${x} ${z}`)
        assert(!berthedBoats.some(({point:[u,v],length})=>Math.abs(x-u)<1&&Math.abs(z-v)<length/2+.38),'Hull collision')
        if(x< -54.48){
          assert(canSwim(x,z),`Unswimmable ${seed}/${i} at ${t}: ${x} ${z}`)
          const d=Math.min(...outline.map((a,j)=>segmentDistance(x,z,a,outline.at(j-1))))
          m.clearance=Math.max(m.clearance,d)
          if(d>25)m.deep++
          m.north||=z> -403&&x< -176;m.south||=z< -545;m.heart||=Math.hypot(x+115,z+463)<11
          if(m.ashore){m.back=true;m.ashore=false}
        }
      }else if(lawn(p)){
        if(!m.ashore)m.visits++
        m.ashore=true;m.grass++
      }
      m.last.copy(p);m.yaw=b.rotation.y
    }
  }
  assert(gap>.8&&maxSpeed<2.35&&maxTurn<2.8,`Motion ${seed}: ${gap}, ${maxSpeed}, ${maxTurn}`)
  for(const m of states){
    assert(m.north&&m.south&&m.heart&&m.clearance>50,'Lake coverage')
    assert(m.visits>=3&&m.grass>240&&m.back,'No return from grass')
    assert(m.wet>36000*.68&&m.deep>36000*.25,'Shore-bound pair')
  }
  console.log('One hour',seed,'minimum spacing',gap.toFixed(3),'peak m/s',maxSpeed.toFixed(2),'peak rad/s',maxTurn.toFixed(2),
    states.map(m=>({swimmingPct:(m.wet/360).toFixed(1),openWaterPct:(m.deep/360).toFixed(1),shoreDistance:m.clearance.toFixed(1),visits:m.visits})))
  return start
}
const starts=[11,139,762].map(run)
assert(starts[0].distanceTo(starts[1])>5&&starts[1].distanceTo(starts[2])>5,'Identical outings')

if(process.argv.includes('--capture')){
  const out='local/test-output/party-a/swans',errors=[]
  mkdirSync(out,{recursive:true})
  const probe={name:'swan-visit',enforce:'pre',transform(code,id){
    if(!id.endsWith('/src/core/main.js'))return
    const loop='renderer.setAnimationLoop(frame)'
    assert(code.includes(loop))
    return code.replace(loop,`{window.swanScene={T,Capsule,swans,scene,state,world,camera,renderer,origin:t,step:()=>frame(prev+80)};frame(prev+80);frame(prev+80)}`)
  }}
  const server=await createServer({configFile:false,plugins:[probe],logLevel:'error',cacheDir:out+'/vite',
    server:{host:'127.0.0.1',port:0,hmr:false,watch:null,forwardConsole:false},optimizeDeps:{entries:['src/core/main.js']}})
  let browser
  try{
    await server.listen();browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
    for(const [width,height] of [[1280,800],[390,844]]){
      const page=await browser.newPage({viewport:{width,height},isMobile:width<500,hasTouch:width<500})
      page.on('pageerror',e=>errors.push(e.stack))
      await page.goto(server.resolvedUrls.local[0]+'#swans',{timeout:90000})
      await page.waitForFunction(()=>window.swanScene&&document.querySelector('#load[hidden]'),null,{timeout:100000})
      const shot=async label=>{
        const image=PNG.sync.read(await page.screenshot({path:`${out}/${label}-${width}.png`}))
        const colors=new Set();for(let i=0;i<image.data.length;i+=212)colors.add(image.data.readUInt32BE(i))
        assert(colors.size>160,`${label} empty frame`)
      }
      assert.equal(await page.evaluate(()=>swanScene.state.near?.label),'观察黑天鹅')
      await shot('east-steps')
      await page.click('#interact');await page.locator('#swan-end').waitFor();await page.click('#swan-end')
      assert(await page.evaluate(()=>!!swanScene.state.memory.get('swans:pair')))
      await page.evaluate(async()=>{
        const {T,Capsule,swans,world,state,origin,camera,renderer,scene}=swanScene
        const {waterLevel,wet}=await import('/src/world/map/layout.js')
        const {surfaceAt}=await import('/src/vehicles/traffic/rides.js')
        const last=swans.pair.map(b=>b.position.clone()),cap=new Capsule(new T.Vector3(),new T.Vector3(),.335)
        let frame=2,samples=0
        const matches={
          lawn:(b,i)=>b.position.z> -424&&b.position.x< -40&&b.position.y===0&&surfaceAt({pos:b.position},[])==='grass'&&
            b.position.distanceTo(last[i])<.00001&&b.getObjectByName('Foot').visible,
          returned:b=>b.position.y===waterLevel&&b.position.x< -60,
          deep:b=>b.position.y===waterLevel&&Math.hypot(b.position.x+115,b.position.z+463)<12
        }
        // Take each picture as the birds reach the site. The simulation retains
        // only enough previous path for the wakes and must not be scrubbed back.
        window.viewPair=label=>{
          while(frame<10000){
            const t=++frame/10
            swans.update(origin+t,state)
            for(const [i,b] of swans.pair.entries()){
              const {x,y,z}=b.position,dx=Math.sin(b.rotation.y)*.42,dz=Math.cos(b.rotation.y)*.42
              if(!wet(x,z)){
                cap.start.set(x-dx,y+.36,z-dz);cap.end.set(x+dx,y+.36,z+dz);samples++
                if(world.capsuleIntersect(cap))throw Error(`Blocked swan ${i} at ${t}: ${x} ${z}`)
              }
            }
            if(swans.pair.every(matches[label]))break
            swans.pair.forEach((b,i)=>last[i].copy(b.position))
          }
          if(!swans.pair.every(matches[label]))throw Error(`Did not reach ${label}`)
          const [a,b]=swans.pair.map(b=>b.position),target=a.clone().lerp(b,.5)
          const spread=a.distanceTo(b),dist=(spread+2.8)/Math.min(1.25,camera.aspect)
          target.y+=.48;camera.fov=55;camera.updateProjectionMatrix()
          const offset=label==='lawn'?new T.Vector3(-.2*dist,Math.max(1.6,dist*.21),-dist):new T.Vector3(.08*dist,Math.max(1.2,dist*.22),dist)
          camera.position.copy(target).add(offset);camera.lookAt(target);camera.updateMatrixWorld()
          const canvas=document.createElement('canvas');canvas.width=480;canvas.height=320
          const ctx=canvas.getContext('2d',{willReadFrequently:true})
          const pixels=()=>{renderer.render(scene,camera);ctx.drawImage(renderer.domElement,0,0,480,320);return ctx.getImageData(0,0,480,320).data}
          const before=pixels()
          const coverage=swans.pair.map(b=>{
            b.visible=false;const after=pixels();b.visible=true
            let changed=0
            for(let i=0;i<before.length;i+=4)if(Math.abs(before[i]-after[i])+Math.abs(before[i+1]-after[i+1])+Math.abs(before[i+2]-after[i+2])>45)changed++
            return changed
          })
          renderer.render(scene,camera);return {coverage,samples,t:frame/10,positions:[a.toArray(),b.toArray()]}
        }
      })
      await page.addStyleTag({content:'body *:not(:has(#scene)):not(#scene){visibility:hidden} #scene{visibility:visible}'})
      for(const label of ['lawn','returned','deep']){
        const frame=await page.evaluate(label=>viewPair(label),label);console.log(width,label,frame)
        assert(frame.coverage.every(n=>n>35),`Occluded ${label}`);await shot(label)
      }
      await page.close()
    }
    assert.deepEqual(errors,[])
  }finally{await browser?.close();await server.close()}
}
