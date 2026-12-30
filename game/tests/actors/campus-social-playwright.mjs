import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'
import {build} from 'vite'
import production from '../../tools/build/vite.config.js'
import {validateOfflineHtml} from '../../tools/build/offline-game.mjs'

const out=process.env.CAMPUS_SOCIAL_OUT||'local/test-output/semester/social'
mkdirSync(out,{recursive:true})
const probe={name:'campus-social-playwright',enforce:'pre',transform(code,id){
  if(!id.endsWith('/src/core/main.js'))return
  const marker='renderer.setAnimationLoop(frame)'
  assert(code.includes(marker)&&code.includes('socialLife.update('))
  // Keep the real proximity loop, UI, camera and renderer. Drive the game clock
  // explicitly and omit intermediate draws when stepping to a recorded frame.
  return code.replace(marker,`window.S={T,state,scene,hero,camera,renderer,world,life:socialLife,herd,swans,cats,riders,crowd,
    get time(){return t},get session(){return session},get label(){return state.near?.label},
    go(x,z,yaw=0,tilt=.14){travel({x,z,field:true,yaw,pitch:tilt});state.first=true},
    step(count=1,seconds=.1){
      const draw=renderer.render
      try{
        renderer.render=()=>{}
        for(let i=1;i<count;i++)frame(prev+seconds*1000)
      }finally{renderer.render=draw}
      frame(prev+seconds*1000)
    },
    aim(x,y,z,u,v,w){camera.position.set(x,y,z);camera.lookAt(u,v,w);camera.updateMatrixWorld();renderer.render(scene,camera)},
    visible(o){for(let p=o;p;p=p.parent)if(!p.visible)return false;return true},
    coverage(objects){
      const canvas=document.createElement('canvas');canvas.width=480;canvas.height=300
      const ctx=canvas.getContext('2d',{willReadFrequently:true})
      function pixels(){renderer.render(scene,camera);ctx.drawImage(renderer.domElement,0,0,480,300);return ctx.getImageData(0,0,480,300).data}
      const before=pixels(),saved=objects.map(o=>o.visible)
      objects.forEach(o=>o.visible=false)
      const after=pixels()
      objects.forEach((o,i)=>o.visible=saved[i]);renderer.render(scene,camera)
      let count=0
      for(let i=0;i<before.length;i+=4)if(Math.abs(before[i]-after[i])+Math.abs(before[i+1]-after[i+1])+Math.abs(before[i+2]-after[i+2])>30)count++
      return count
    }
  };Object.assign(state,{hour:8,timeScale:0,syncClock:false,quality:1,autoQuality:false,trafficDensity:1,crowdDensity:1,weather:0});window.S.step(2)`)
}}

console.log('Building production HTML in memory')
const {output}=await build({...production,configFile:false,logLevel:'error',cacheDir:out+'/vite',
  plugins:[probe,...production.plugins],build:{...production.build,write:false,emptyOutDir:false,outDir:out}})
const html=output.find(o=>o.fileName==='index.html').source
const report={build:validateOfflineHtml(Buffer.from(html)),screens:{},errors:[],checks:{}}
const url='https://social.test/'
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:1152,height:720},deviceScaleFactor:1})
  page.setDefaultTimeout(35000)
  page.on('pageerror',e=>{console.error(e.stack);report.errors.push(e.message)})
  page.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(0,300));report.errors.push(m.text().slice(0,300))}})
  await page.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:html}):r.abort())
  await page.goto(url+'#north',{waitUntil:'domcontentloaded',timeout:120000})
  await page.waitForFunction(()=>window.S&&document.querySelector('#load[hidden]'),null,{timeout:120000})
  console.log('Offline game ready',report.build.bytes)
  const step=n=>page.evaluate(n=>S.step(n),n)
  const check=async(name,fn)=>{
    const result=await page.evaluate(fn)
    report.checks[name]=result
    console.log(name,result)
    assert(result.pass,name+' '+JSON.stringify(result))
  }
  async function shot(name,measure,min=100){
    const changed=await page.evaluate(measure)
    const bytes=await page.screenshot({path:`${out}/${name}.png`})
    const {data,width,height}=PNG.sync.read(bytes),colors=new Set()
    for(let x=width/4|0;x<width*.75;x+=5)for(let y=height/4|0;y<height*.75;y+=5)colors.add(data.readUInt32BE((x+y*width)*4))
    report.screens[name]={changed,colors:colors.size,width,height}
    console.log(name,report.screens[name])
    assert(colors.size>120&&changed>=min,`${name} ineffective or obstructed`)
  }
  async function interact(pattern){
    const label=await page.evaluate(()=>S.label)
    assert.match(label||'',pattern);await page.keyboard.press('e');await step(1)
  }
  await page.evaluate(()=>{S.go(96.4,-351,-1.32,.205);S.step(8)})
  await shot('lake-couple',()=>S.coverage([S.life.walking.group]))
  await check('holding',()=>{
    const hands=S.life.walking.people.map(p=>p.palm.localToWorld(new S.T.Vector3(0,.079,0)))
    const distance=hands[0].distanceTo(hands[1])
    return {distance,pass:distance>.03&&distance<.046&&S.visible(S.life.walking.group)}
  })
  await page.evaluate(()=>{
    const {x,z,yaw}=S.life.seated.bench
    S.go(x+2.8*Math.sin(yaw),z-2.8*Math.cos(yaw),yaw+Math.PI,.24);S.step(4)
  })
  await shot('pavilion-seated',()=>S.coverage([S.life.seated.group]))
  await page.evaluate(()=>{
    const {x,z,yaw}=S.life.seated.bench
    S.go(x+Math.sin(yaw),z-Math.cos(yaw),yaw+Math.PI,.42);S.step(3)
  })
  await interact(/坐下/);await step(12)
  await shot('pavilion-reaction',()=>S.coverage([S.life.seated.group]))
  await check('reaction',()=>({phase:S.life.seated.phase,pass:S.life.seated.bubble.visible&&!!S.session}))
  await step(27)
  await page.evaluate(()=>S.aim(161.35,1.74,-372.82,160.85,1,-368.3))
  await shot('pavilion-leaving',()=>S.coverage([S.life.seated.group]))
  await step(60)
  await check('left pavilion',()=>{
    const {bench,people,phase}=S.life.seated
    const distances=people.map(p=>Math.hypot(p.root.position.x-bench.x,p.root.position.z-bench.z))
    return {phase,distances,pass:distances.every(d=>d>7)&&!!S.session}
  })
  await step(150)
  await check('empty bench',()=>({pass:!S.visible(S.life.seated.group)&&!S.life.seated.bubble.visible&&S.life.seated.phase==='away'}))
  await shot('pavilion-away',()=>S.coverage([S.hero.root]))
  await page.keyboard.press('Escape')
  await page.evaluate(()=>{S.go(496,-270,-Math.PI/2,.09);S.step(2)
    const {x,z}=S.life.farmer.person.root.position;S.go(x+3.9,z-2.5,-2.32,.15);S.step(4)})
  await shot('farmer',()=>S.coverage([S.life.farmer.group]))
  await check('two cattle',()=>{
    const {animals,group}=S.life.farmer
    const strips=group.children.filter(o=>o.name==='HerdLead')
    return {pass:animals.length===2&&animals.every(a=>S.visible(a.skin)&&a.skin.material.name==='YellowCattle')&&strips.length===2&&strips.every(o=>S.visible(o))}
  })
  await page.evaluate(()=>{S.go(-201,-650);S.step(3)})
  await check('farmer culled',()=>({pass:!S.visible(S.life.farmer.group)&&S.life.farmer.group.children.every(o=>!S.visible(o))}))
  for(const species of ['calf','lamb']){
    await page.evaluate(species=>{
      const herd=S.herd.animals
      let best=-Infinity,target
      for(const a of herd.filter(o=>o.species===species))for(let i=0;i<24;i++){
        const yaw=i*Math.PI/12,x=a.root.position.x-1.75*Math.sin(yaw),z=a.root.position.z+1.75*Math.cos(yaw)
        const gap=Math.min(...herd.filter(o=>o!==a).map(o=>Math.hypot(o.root.position.x-x,o.root.position.z-z)))
        if(gap>best){best=gap;target={a,x,z,yaw}}
      }
      S.animal=target.a;S.go(target.x,target.z,target.yaw,.61);S.step(2)
    },species)
    await interact(species==='calf'?/小黄牛/:/小羊/)
    await page.evaluate(()=>{for(let i=0;i<7&&S.animal.mode!=='Graze';i++)S.step(5);S.step(13)})
    await shot('feed-'+species,()=>S.coverage([S.animal.root]))
    await check(species+' feeding',()=>({mode:S.animal.mode,pass:S.animal.feeding&&S.animal.mode==='Graze'&&S.visible(S.animal.root.getObjectByName('PastureHay'))}))
    await step(34)
    await check(species+' recovered',()=>({pass:!S.animal.feeding&&!S.animal.root.getObjectByName('PastureHay').visible}))
  }
  await page.evaluate(()=>{const {x,z}=S.cats.cats[0].root.position;S.go(x,z+1.3,0,.74);S.step(2)})
  await interact(/蛋挞/)
  await page.locator('[data-action=paw]').click();await step(14)
  await shot('cat-paw',()=>S.coverage([S.cats.cats[0].root]))
  await check('paw contact',()=>{
    const cat=S.cats.cats[0],fallback=cat.root.getObjectByName('Pet'),paw=cat.legs.find(l=>l.front&&l.s>0).paw
    const model=S.hero.avatar.model,fur=cat.model.getObjectByName('Mantle'),center=paw.getWorldPosition(new S.T.Vector3())
    // The crouching player uses skinned fingers, not the detached fallback.
    const hand=['ArmsM','HandsM','ArmsF','HandsF'].map(n=>model.getObjectByName(n)).find(m=>m&&S.visible(m))
    if(!hand||!fur)return {pass:false,reason:'Missing visible hand or paw mesh'}
    function vertices(mesh,bones){
      const points=[],indices=mesh.geometry.attributes.skinIndex
      for(let i=0;i<indices.count;i++)if(bones.test(mesh.skeleton.bones[indices.getX(i)].name)){
        points.push(mesh.getVertexPosition(i,new S.T.Vector3()).applyMatrix4(mesh.matrixWorld))
      }
      return points
    }
    const pads=vertices(fur,/^PawFrontR$/)
    let gap=Infinity,surface=Infinity
    for(const v of vertices(hand,/^R(Palm|Digit)/)){
      gap=Math.min(gap,v.distanceTo(center))
      for(const pad of pads)surface=Math.min(surface,v.distanceTo(pad))
    }
    return {gap,surface,mesh:hand.name,pass:cat.action==='paw'&&gap<.04&&S.visible(hand)&&S.visible(fur)&&
      cat.playerStroke&&!S.visible(fallback)&&surface<.006}
  })
  await step(23);await page.keyboard.press('Escape');await step(3)
  await check('pet props removed',()=>({pass:!S.session&&['Pet','Teaser','Bowl'].every(k=>!S.visible(S.cats.cats[0].root.getObjectByName(k)))}))
  await page.evaluate(()=>{const v=S.swans.focus();S.go(v.x,v.z,v.yaw,v.pitch);S.swans.restart(S.time);S.step(2)})
  await shot('swans',()=>S.coverage(S.swans.pair))
  await page.evaluate(()=>{
    const r=S.riders.people.find(p=>p.mode==='bike');S.bike=r.root
    for(let i=0;i<4;i++){const {x,z}=r.root.position;S.go(x+4,z);S.step(1)}
    const {x,z}=r.root.position,yaw=r.root.rotation.y
    S.go(x+3.4*Math.cos(yaw),z-3.4*Math.sin(yaw),-yaw-Math.PI/2,.18);S.step(1)
  })
  await shot('cyclist',()=>S.coverage([S.bike]))
  await check('near bicycle',()=>({pass:S.visible(S.bike.getObjectByName('Bicycle'))&&S.visible(S.bike.getObjectByName('ShundeStudent'))}))
  await page.evaluate(()=>{const {x,z}=S.bike.position;S.go(x+29,z,-Math.PI/2);S.step(2)})
  await check('far bicycle',()=>({pass:S.bike.visible&&!S.visible(S.bike.getObjectByName('Bicycle'))&&!S.visible(S.bike.getObjectByName('ShundeStudent'))}))
  await page.evaluate(()=>{S.go(10,30);S.step(2)})
  await check('distant cleanup',()=>({pass:!S.bike.visible&&!S.life.walking.group.visible&&!S.life.farmer.group.visible&&S.herd.animals.every(a=>!a.root.visible)}))
  assert.deepEqual(report.errors,[])
  report.pass=true
}finally{
  writeFileSync(`${out}/report.json`,JSON.stringify(report,null,2)+'\n')
  await browser.close()
}
