import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'
import {navigationPage} from '../world/navigation-page.mjs'
import {specialCode} from '../../src/gameplay/interaction/campus-rules.js'
import {hong,ground,waterLevel,wet} from '../../src/world/map/layout.js'

const out='local/test-output/round-play'
mkdirSync(out,{recursive:true})
const serve=await navigationPage({probe:{name:'round-play',enforce:'pre',transform(code,id){
  if(id.endsWith('/src/core/main.js'))return code.replace('openStop(firstStop)',`
    window.roundQA={T,state,scene,renderer,camera,get stage(){return session?.stage},
      run(n){for(let i=0;i<n;i++)session.update(t+=1/60,1/60)}};openStop(firstStop)`)
  if(id.endsWith('/demolition/session.js'))return code.replace('stage:{map,effects,tank','stage:{map,effects,tank,detonate,flight')
}}})
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
try{
  for(const touch of [false,true]){
    const name=touch?'touch':'desktop',viewport=touch?{width:390,height:844}:{width:1280,height:760}
    const p=await browser.newPage({viewport,isMobile:touch,hasTouch:touch,offline:true}),errors=[]
    const click=s=>touch?p.tap(s):p.click(s),url=await serve(p)
    p.on('pageerror',e=>errors.push(e.message))
    const shot=async label=>{
      const png=await p.screenshot({path:`${out}/${name}-${label}.jpg`,type:'jpeg',quality:85})
      assert(png.length>6000,label)
    }
    const hud=async label=>{
      await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
      await shot(label)
      const issues=await p.evaluate(()=>{
        const nodes=document.querySelectorAll('#demolitionHud header,#demolitionHud nav button,#dm-case-open,.dm-charge,.cp-actions button,.dm-arsenal button,.cp-stick')
        const rects=[],bad=[]
        for(const n of nodes){
          const b=n.getBoundingClientRect(),key=n.id||n.ariaLabel||n.className||n.tagName
          if(!b.width||!b.height)continue
          if(b.left<0||b.top<0||b.bottom>innerHeight+1||b.right>innerWidth+1)bad.push(key+' clipped')
          if(n.matches('button')&&!n.disabled&&!n.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)))bad.push(key+' blocked')
          for(const [s,a] of rects)if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)bad.push(key+' overlaps '+s)
          rects.push([key,b])
        }
        return bad
      })
      assert.deepEqual(issues,[],label+' '+JSON.stringify(issues))
    }
    try{
      await p.goto(url+'#north');await p.waitForSelector('#load[hidden]',{state:'attached',timeout:90000})
      const saves=()=>p.evaluate(()=>['smu:commerce:v1','smu:parking:2'].map(k=>localStorage.getItem(k)))
      const before=await saves()
      await click('#pause');await click('#secret');await p.fill('#secretCode',specialCode);await click('#applyCode')
      await shot('warning');await click('#startDemolition');await p.waitForSelector('#dm-case-open')
      const open=()=>touch?click('#dm-case-open'):p.keyboard.press('k')
      await open();await shot('cases');await click('[data-case="landing"]')
      await p.waitForSelector('#demolitionHud[data-mode=jet]');await hud('flight')
      if(touch){
        for(const [width,height] of [[844,390],[568,320],[320,640],[390,844]]){
          await p.setViewportSize({width,height});await hud('flight-'+width)
        }
      }
      const key=()=>touch?click('#dm-leave'):p.keyboard.press('f')
      const wait=fn=>p.waitForFunction(fn,null,{timeout:10000})
      const hold=async (label,key,done)=>{
        if(!touch){await p.keyboard.down(key);try{await done()}finally{await p.keyboard.up(key)};return}
        const cdp=await p.context().newCDPSession(p),b=await p.locator(`.cp-actions [aria-label="${label}"]`).boundingBox()
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2}]})
        try{await done()}finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach()}
      }
      await hold('上升','Space',()=>wait(()=>roundQA.stage.jet.altitude>20))
      await p.evaluate(()=>roundQA.run(130));await key();await wait(()=>roundQA.stage.jet.landing)
      await key();assert(await p.evaluate(()=>!roundQA.stage.jet.landing&&!roundQA.stage.jet.landed))
      await hold('下降','ShiftRight',()=>wait(()=>roundQA.stage.jet.landed))
      await p.waitForSelector('#dm-case-open[data-state=closed]');await hud('landed')
      assert(await p.evaluate(()=>!roundQA.stage.flight.shots.some(s=>s.body.visible)))
      await key();await p.waitForSelector('#dm-leave[aria-label="登机"]');await hud('walk')
      assert(await p.evaluate(()=>roundQA.stage.jet.near(roundQA.state.pos)&&!roundQA.state.flightPosition))
      await key();await wait(()=>roundQA.stage.jet.active&&roundQA.stage.jet.landed)
      await hold('上升','Space',()=>wait(()=>roundQA.stage.jet.altitude>12))
      await key();await wait(()=>roundQA.stage.jet.landed);await key()
      await click('#dm-open-pause');await click('#dm-pause summary');await shot('pause')
      await click('#dm-resume');await open();assert(await p.isDisabled('[data-case="landing"]'));await click('.dc-back')
      await click('#demolitionHud [aria-label="重新开始"]');await click('#dm-confirm-action')
      assert(await p.evaluate(()=>!roundQA.stage.jet.parked&&document.querySelector('#dm-case-open').dataset.state==='idle'))
      // Use the same real map, impact handler and renderer, with an exact water-level contact.
      const pictures=await p.evaluate(level=>{
        const {T,renderer,scene,stage}=roundQA,eye=new T.PerspectiveCamera(50,1.6,.08,400)
        const pos=new T.Vector3(70,level,-460),spray=scene.getObjectByName('Water spray'),rings=scene.getObjectByName('Water ripples')
        eye.aspect=innerWidth/innerHeight;eye.position.set(70,5,-446);eye.lookAt(70,level+.7,-460)
        const capture=()=>{renderer.render(scene,eye);return renderer.domElement.toDataURL()}
        const empty=capture();stage.detonate({end:pos,land:true,power:2,line:new T.Vector3(0,-1,0)})
        stage.effects.update(.21,eye);const crest=capture(),counts=[spray.count,rings.count]
        for(let i=0;i<14;i++)stage.effects.update(.05,eye)
        const wake=capture();for(let i=0;i<32;i++)stage.effects.update(.05,eye)
        return {empty,crest,wake,counts,after:[spray.count,rings.count,stage.effects.fires.length,stage.effects.pits.length,stage.map.damage.size]}
      },waterLevel)
      assert(pictures.counts.every(n=>n>0));assert.deepEqual(pictures.after,[0,0,0,0,0])
      const images=['empty','crest','wake'].map(label=>{
        const bytes=Buffer.from(pictures[label].split(',')[1],'base64');writeFileSync(`${out}/${name}-${label}.png`,bytes)
        return PNG.sync.read(bytes).data
      })
      for(const frame of images.slice(1)){
        let pixels=0
        for(let i=0;i<frame.length;i+=4)if(Math.abs(frame[i]-images[0][i])>15)pixels++
        assert(pixels>120,'No visible spray or foam: '+pixels)
      }
      const [[x,z],[u,v]]=hong.points,mid=[(x+u)/2,(z+v)/2]
      const result=await p.evaluate(({mid,y,id})=>{
        const {stage,state}=roundQA,point=state.pos.set(mid[0],y,mid[1]).clone()
        const span=stage.map.strike(id,point,1)
        for(let i=1;i<span.limit;i++)stage.map.strike(id,point,1)
        roundQA.run(250)
        return {pos:state.pos.toArray(),fallen:stage.map.fallen.has(id),phase:stage.phase}
      },{mid,y:ground(...mid),id:'bridge:'+hong.id})
      assert(result.fallen&&result.phase==='play');assert(!wet(result.pos[0],result.pos[2]))
      assert(Math.hypot(result.pos[0]-x,result.pos[2]-z)<16||Math.hypot(result.pos[0]-u,result.pos[2]-v)<16)
      await hud('bridge');await p.keyboard.down('a');await p.evaluate(()=>roundQA.run(24));await p.keyboard.up('a')
      assert(await p.evaluate(([x,,z])=>Math.hypot(roundQA.state.pos.x-x,roundQA.state.pos.z-z)>.2,result.pos))
      await click('#demolitionHud [aria-label="退出特殊模式"]');await click('#dm-resume')
      assert(await p.evaluate(()=>roundQA.stage.map.fallen.size>0))
      await click('#demolitionHud [aria-label="退出特殊模式"]');await click('#dm-confirm-action')
      await p.waitForSelector('#demolitionHud',{state:'detached'});assert.deepEqual(await saves(),before)
      assert.deepEqual(errors,[]);console.log(name,'PASS',pictures.counts,result)
    }catch(e){await shot('failed');console.error(errors);throw e}finally{await p.close()}
  }
}finally{await browser.close()}
