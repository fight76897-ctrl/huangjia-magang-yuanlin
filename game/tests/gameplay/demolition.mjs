// Offline in-memory build with a test-only inspection hook. No release writes.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {build} from 'vite'
import {viteSingleFile} from 'vite-plugin-singlefile'
import {chromium} from 'playwright'
import {compressModels} from '../../tools/build/offline-game.mjs'
import {specialCode} from '../../src/gameplay/interaction/campus-rules.js'

const out='local/test-output/party-b/demolition'
mkdirSync(out,{recursive:true})
const probe={name:'demolition-probe',enforce:'pre',transform(code,id){
  if(id.endsWith('/src/core/main.js'))return code.replace('openStop(firstStop)',`
    window.demo={state,scene,camera,world,trees,pursuit,hero,garage,get session(){return session},get s(){return session?.stage}}
    openStop(firstStop)`)
  if(id.endsWith('/demolition/session.js'))return code.replace('stage:{map,effects,tank',`stage:{map,effects,tank,ray,detonate,trace,aim,flight,
    point(x,y,z){yaw=Math.atan2(x-pos.x,pos.z-z);elevation=Math.atan2(y-pos.y-1.62,Math.hypot(x-pos.x,z-pos.z));aim()},
    catchNow(){alertAt=time},get reload(){return reload}`)
}}
const {output}=await build({configFile:false,publicDir:false,plugins:[probe,viteSingleFile()],build:{write:false},logLevel:'error'})
const html=compressModels(output.find(file=>file.fileName==='index.html').source)
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
const report=[]
try{
  for(const mobile of [false,true]){
    const viewport=mobile?{width:390,height:844}:{width:1180,height:720},label=mobile?'touch':'desktop'
    const page=await browser.newPage({viewport,hasTouch:mobile,isMobile:mobile}),errors=[]
    // A touch-enabled Windows host advertises ten contacts even in headless Chrome.
    if(!mobile)await page.addInitScript(()=>Object.defineProperty(navigator,'maxTouchPoints',{value:0}))
    page.setDefaultTimeout(30000)
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
    page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(0,650))}})
    await page.addInitScript(()=>{
      if(location.hostname==='demolition.test')localStorage.setItem('smu:parking:2',JSON.stringify([['panzer',220,-84.8,0]]))
      window.foley=[]
      const start=AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start=function(...args){
        if(this.buffer&&!this.loop&&args.length===3)foley.push(+this.buffer.duration.toFixed(3))
        return start.apply(this,args)
      }
    })
    await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:html}))
    const click=s=>mobile?page.tap(s):page.click(s)
    const confirm=async selector=>{await click(selector);await click('#dm-confirm-action')}
    const frames=n=>page.evaluate(async n=>{while(n--)await new Promise(requestAnimationFrame)},n)
    const shot=async name=>{
      const count=await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>{
        const c=document.createElement('canvas');c.width=128;c.height=72
        const ctx=c.getContext('2d');ctx.drawImage(document.querySelector('#scene'),0,0,128,72)
        resolve(new Set(new Uint32Array(ctx.getImageData(0,0,128,72).data.buffer)).size)
      })))
      assert(count>180,`${name} canvas blank`)
      await page.screenshot({path:`${out}/${label}-${name}.jpg`,quality:84})
    }
    try{
      await page.goto('https://demolition.test/#north')
      await page.waitForFunction(()=>window.demo&&document.querySelector('#load').hidden,null,{timeout:100000})
      const before=await page.evaluate(()=>({pos:demo.state.pos.toArray(),wallet:localStorage.getItem('smu:commerce:v1'),fleet:localStorage.getItem('smu:parking:2')}))
      assert(await page.evaluate(()=>demo.garage.parkedTank?.root.visible),'missing saved tank before round')
      const secret=async code=>{
        await click('#pause');await click('#secret');await page.fill('#secretCode',code);await click('#applyCode')
      }
      await secret('wrong-code');assert.equal(await page.textContent('#codeMessage'),'代码无效')
      await page.fill('#secretCode',specialCode);await click('#applyCode')
      assert.match(await page.textContent('#demolitionWarning'),/免责声明/)
      assert.equal(await page.locator('#demolitionHud').count(),0)
      await click('#cancelDemolition');await frames(2)
      await secret(specialCode);await click('#startDemolition');await frames(3)
      const stats=await page.evaluate(()=>{
        const {s,world}=demo
        const ids=new Set(),sites=new Map()
        function walk(n){
          for(const t of n.triangles)if(t.structure!=null){
            const id=t.structure
            ids.add(id)
            if(typeof id==='number'&&(!sites.has(id)||sites.get(id).y<t.a.y))sites.set(id,t.a)
          }
          for(const child of n.subTrees)walk(child)
        }
        walk(world)
        window.sites=[...sites].filter(([id])=>s.map.parts.has(id)).sort((a,b)=>b[1].y-a[1].y)
        const buildings=[...s.map.parts.keys()].filter(id=>typeof id==='number')
        return {buildings:buildings.length,missing:buildings.filter(id=>!ids.has(id)),trees:[...ids].filter(Array.isArray).length,
          capacity:s.effects.capacity,limit:s.effects.fireLimit,parts:s.map.parts.size}
      })
      console.log(label,stats)
      assert(stats.buildings>=44&&stats.trees>100)
      assert.deepEqual(stats.missing,[])
      assert.equal(stats.capacity,mobile?28:60)
      assert.equal(stats.limit,mobile?5:10)
      await shot('start')
      const command=async code=>{
        await click('#demolitionHud [aria-label="神秘代码"]')
        await click(`#dm-console [data-code="${code}"]`)
        assert.equal(await page.inputValue('#dm-console input'),code)
        await click('#dm-console form button');await page.waitForSelector('#courtPad:visible');await frames(2)
      }
      const foot=()=>page.evaluate(()=>demo.hero.root.visible&&demo.s.hand.root.visible&&!demo.s.tank.root.visible&&!demo.s.jet.active)
      assert(await foot());assert.equal(await page.locator('.dm-arsenal button:visible:disabled').count(),4)
      await command('THUGSTOOLS');await command('PANZER')
      assert(await page.evaluate(()=>!demo.garage.parkedTank.root.visible&&demo.s.map.collision.hiddenVehicles.has('panzer')&&
        !demo.s.props.hidden.has('panzer')&&!demo.world.hiddenVehicles),'duplicate or collidable parked tank')
      assert(await page.evaluate(()=>demo.s.tank.root.visible&&!demo.hero.root.visible&&!demo.s.hand.root.visible))
      await page.keyboard.press('r');await page.keyboard.press('4');assert.equal(await page.textContent('.dm-charge b'),'坦克炮')
      await shot('tank');await command('JUMPJET');await shot('jet')
      const altitude=await page.evaluate(()=>demo.s.jet.position.y)
      await page.keyboard.down('Space');await page.waitForFunction(y=>demo.s.jet.position.y>y+1,altitude);await page.keyboard.up('Space')
      assert(await page.evaluate(()=>!demo.s.tank.root.visible&&!demo.hero.root.visible&&!demo.s.hand.root.visible&&!demo.s.effects.fires.length))
      await page.keyboard.down('Shift');await page.waitForFunction(y=>demo.s.jet.position.y<y+.7,altitude);await page.keyboard.up('Shift')
      assert(await page.evaluate(()=>!demo.s.flight.shots.some(s=>s.body.visible)))
      for(const [key,dir,sign] of [['w','z',-1],['s','z',1],['a','x',-1],['d','x',1]]){
        const at=await page.evaluate(dir=>demo.s.jet.position[dir],dir)
        await page.keyboard.down(key)
        await page.waitForFunction(([dir,at,sign])=>(demo.s.jet.position[dir]-at)*sign>1,[dir,at,sign])
        await page.keyboard.up(key)
      }
      for(const [key,name,kind] of [['1','机鼻机炮','dart'],['2','机载火箭','rocket']]){
        if(mobile)await click(`.dm-arsenal [aria-label="${name}"]`);else await page.keyboard.press(key)
        assert.equal(await page.textContent('.dm-charge b'),name)
        await page.waitForFunction(()=>demo.s.reload===0)
        if(mobile)await click('#courtPad .cp-actions button.main');else await page.keyboard.press('x')
        await page.waitForFunction(kind=>demo.s.flight.shots.some(s=>s.weapon?.kind===kind),kind)
      }
      await page.keyboard.press('r');assert.equal(await page.textContent('.dm-charge b'),'机鼻机炮')
      await page.waitForFunction(()=>demo.s.effects.fires.length>0);await shot('helicopter-fire')
      await click('#dm-leave[aria-label="降落"]');await page.waitForSelector('#dm-leave[aria-label="下机"]')
      assert(await page.evaluate(()=>demo.s.jet.landed&&demo.s.jet.altitude<.01))
      await click('#dm-leave');await frames(2);assert(await foot())
      assert(await page.evaluate(()=>demo.s.jet.parked&&demo.s.jet.near(demo.state.pos)&&!demo.state.flightPosition))
      await confirm('#demolitionHud [aria-label="重新开始"]');await command('THUGSTOOLS');await command('PANZER')
      await page.evaluate(()=>{
        const {s}=demo
        s.effects.fracture(s.ray.at(12,s.ray.origin.clone()),1.2)
      })
      await frames(2)
      assert(await page.evaluate(()=>demo.scene.getObjectByName('Masonry dust').count>0&&demo.s.effects.chunks.count>0&&!demo.s.effects.fires.length))
      await shot('fracture')
      await page.evaluate(()=>demo.s.effects.reset())
      // Aim at a generic nearby piece of scenery, never at an actor.
      const choose=await page.evaluate(()=>{
        const {s,state}=demo
        for(const angle of [0,.16,-.16,.31,-.31,.47,-.47,1,-1,2,-2,3])for(const y of [10,14,6,4]){
          s.point(state.pos.x+Math.sin(angle)*42,y,state.pos.z-Math.cos(angle)*42)
          const hit=s.trace(s.ray,true)
          if(s.map.parts.has(hit.id)&&hit.length>6){
            window.piece={id:hit.id,point:hit.point.clone(),line:s.ray.clone(),src:s.map.parts.get(hit.id).map(m=>[m,m.material,m.matrix.clone(),m.visible])}
            return true
          }
        }
        return false
      })
      assert(choose,'no visible damageable piece')
      const fire=async()=>{
        await page.waitForFunction(()=>demo.s.reload===0)
        if(mobile)await click('#courtPad .cp-actions button.main');else await page.keyboard.press('x')
      }
      await fire();await page.waitForFunction(()=>demo.s.map.damage.size===1)
      assert.equal(await page.evaluate(()=>demo.s.map.damage.get(piece.id)?.hits),1)
      await frames(1);await shot('damage')
      assert(await page.evaluate(()=>demo.s.effects.fires.length>0&&demo.s.effects.chunks.count>0&&piece.src.every(([m,mat])=>m.material!==mat)))
      await click('#demolitionHud [aria-label="返回步行"]');await click('.dm-arsenal [aria-label="火箭弹"]');await fire()
      await page.waitForFunction(()=>demo.s.map.damage.get(piece.id)?.hits===3)
      // Keep both real input paths and the last shot. Advance the intermediate
      // hits synchronously so that the pursuit timer cannot obscure a bad limit.
      const target=await page.evaluate(()=>{
        const {map}=demo.s,b=map.damage.get(piece.id)
        window.beforeLast=(id,p)=>{
          const record=map.damage.get(id),{hits,limit}=record
          if(!Number.isInteger(limit)||limit<=hits)throw Error(`Invalid durability ${id}: ${hits}/${limit}`)
          let added=0
          for(let i=hits;i<limit;i++){
            if(record.hits!==i||map.falling.has(record)||map.fallen.has(id))throw Error(`Early collapse ${id}: ${record.hits}/${limit}`)
            if(i<limit-1){map.strike(id,p,1);added++}
          }
          return added+1
        }
        const initial=b.hits,remaining=beforeLast(piece.id,piece.point)
        return {id:piece.id,initial,remaining,limit:b.limit,penultimate:b.hits}
      })
      assert.equal(target.initial,3);assert.equal(target.remaining,target.limit-3)
      assert.equal(target.penultimate,target.limit-1)
      await page.keyboard.press('2');await fire()
      await page.waitForFunction(()=>demo.s.map.falling.size===1&&demo.s.map.falling.has(demo.s.map.damage.get(piece.id)))
      assert.equal(await page.evaluate(()=>demo.s.map.damage.get(piece.id).hits),target.limit)
      await frames(5);await shot('falling')
      await page.waitForFunction(()=>demo.s.map.fallen.has(piece.id))
      await shot('ruins')
      await page.waitForFunction(()=>[1.3,3.36,1.382].every(seconds=>foley.includes(seconds)))
      assert(await page.evaluate(()=>Object.values(demo.s.effects.maps).filter(t=>t?.isTexture).every(t=>t.image?.width>=512)))
      assert(await page.evaluate(()=>piece.src.every(([m])=>!m.visible)&&demo.world.rayIntersect(piece.line).triangle.structure===piece.id&&demo.s.map.collision.rayIntersect(piece.line)?.triangle?.structure!==piece.id))
      assert(await page.evaluate(()=>demo.s.effects.fires.every(f=>f.id!==piece.id||f.p.y<.3)),'floating fire')
      const limits=await page.evaluate(()=>{
        const {s,trees}=demo,tree=trees.find(p=>p[2]>6),p=demo.state.pos.clone()
        window.treeId=tree
        s.detonate({id:tree,end:p.set(tree[0],1,tree[1]),line:p.clone().set(1,0,1),power:1})
        const record=s.map.timber.get(tree);window.slice=record.slices[0]
        s.map.update(1.1)
        const changed=slice.original.some((x,i)=>x!==slice.position.array[slice.start+i])
        function finish(id,point){
          const {map}=s
          if(!map.damage.has(id))map.strike(id,point,1)
          const b=map.damage.get(id),remaining=beforeLast(id,point)
          map.strike(id,point,1)
          if(b.hits!==b.limit||!map.falling.has(b))throw Error(`Missed collapse ${id}: ${b.hits}/${b.limit}`)
          let dust=0
          for(let i=0;i<100&&!map.fallen.has(id);i++){
            map.update(.08);s.effects.update(.08,demo.camera)
            if(b.interior){
              if(s.effects.fires.length)throw Error('A floor fracture ignited a fire')
              dust=Math.max(dust,demo.scene.getObjectByName('Masonry dust').count)
            }
          }
          return {id,limit:b.limit,remaining,fallen:map.fallen.has(id),bursts:b.burst,dust}
        }
        const bridge=[...s.map.parts.keys()].find(k=>String(k).startsWith('bridge:'))
        const span=finish(bridge,p)
        s.effects.reset()
        const [site,point]=sites.find(([id,v])=>id!==piece.id&&s.map.strike(id,v.clone(),1).interior)
        const tower=finish(site,point.clone())
        // The software renderer may have throttled the live session. Check the
        // full hardware budgets separately from the low-FPS simulation.
        s.effects.reset()
        for(let i=0;i<70;i++)s.effects.impact(p,{road:true,power:2})
        s.effects.update(.02,demo.camera)
        const burst={changed,bridge:span.fallen,tower,fire:s.effects.fires.length,pieces:s.effects.chunks.count,pits:s.effects.pits.length}
        const ms=[]
        for(let i=0;i<120;i++){
          const start=performance.now();s.effects.update(1/60,demo.camera);ms.push(performance.now()-start)
        }
        burst.simulationP95=ms.sort((a,b)=>a-b)[113]
        for(let i=0;i<90;i++)s.effects.update(.06,demo.camera)
        burst.cleared=!s.effects.chunks.count&&!s.effects.activeBodies&&!s.effects.fires.length
        return burst
      })
      assert(limits.changed&&limits.bridge&&limits.cleared);assert.equal(limits.pieces,stats.capacity);assert.equal(limits.fire,stats.limit);assert.equal(limits.pits,32)
      assert.equal(typeof limits.tower.id,'number');assert(limits.tower.limit>=12&&limits.tower.limit<=16)
      assert.equal(limits.tower.remaining,limits.tower.limit-1);assert(limits.tower.fallen)
      assert(limits.tower.bursts>1&&limits.tower.dust>0,'missing multi-stage masonry dust')
      await confirm('#demolitionHud nav button:first-child');await frames(2)
      assert(await page.evaluate(()=>!demo.s.map.damage.size&&!demo.s.map.fallen.size&&!demo.s.effects.fires.length&&!demo.s.effects.activeBodies&&!demo.s.effects.chunks.count&&piece.src.every(([m,mat,matrix,visible])=>m.visible===visible&&m.material===mat&&m.matrix.equals(matrix))&&slice.original.every((x,i)=>x===slice.position.array[slice.start+i])))
      assert(await foot());assert.equal(await page.locator('.dm-arsenal button:visible:disabled').count(),4)
      await page.keyboard.press('2')
      assert.equal(await page.textContent('.dm-charge b'),'速射炮')
      await page.evaluate(()=>{const {s,state:{pos:p}}=demo;s.point(p.x,0,p.z-10)})
      await fire();await page.waitForFunction(()=>demo.s.effects.pits.length===1)
      await confirm('#demolitionHud nav button:first-child');await frames(2)
      if(mobile){
        const stick=await page.locator('.cp-stick').boundingBox();assert(stick)
        await page.locator('.cp-stick').dispatchEvent('pointerdown',{pointerType:'touch',pointerId:2,clientX:stick.x+stick.width/2,clientY:stick.y+2})
      }else await page.keyboard.down('w')
      await page.waitForFunction(z=>demo.state.pos.z<z-.4,before.pos[2]);await page.keyboard.up('w')
      if(mobile)await page.locator('.cp-stick').dispatchEvent('pointerup',{pointerId:2})
      await page.evaluate(()=>demo.s.catchNow());await frames(3);await command('LEAVEMEALONE')
      assert.equal(await page.innerText('#demolitionHud header small'),'模拟中')
      await page.evaluate(()=>demo.s.catchNow())
      await page.waitForFunction(()=>demo.s.phase==='over',null,{timeout:60000})
      assert.match(await page.innerText('.dm-end h2'),/保安/)
      await click('.dm-end button:first-of-type');await frames(2)
      assert.equal(await page.evaluate(()=>demo.s.phase),'play')
      await confirm('#demolitionHud nav button:last-child');await frames(2)
      const after=await page.evaluate(()=>({pos:demo.state.pos.toArray(),wallet:localStorage.getItem('smu:commerce:v1'),fleet:localStorage.getItem('smu:parking:2')}))
      assert.deepEqual(after,before);assert.equal(await page.locator('#demolitionHud,#courtPad').count(),0)
      assert(await page.evaluate(()=>demo.garage.parkedTank.root.visible&&!demo.world.hiddenVehicles),'parked tank not restored')
      assert(await page.evaluate(()=>!demo.session&&demo.hero.root.visible&&!demo.scene.getObjectByName('DemolitionRound')))
      assert.deepEqual(errors,[]);report.push({label,stats,target,limits,errors});console.log(label,'OK',target,limits)
    }catch(error){await page.screenshot({path:`${out}/${label}-failed.jpg`});throw error}
    finally{await page.close()}
  }
  writeFileSync(`${out}/report.json`,JSON.stringify(report,null,2))
}finally{await browser.close()}
