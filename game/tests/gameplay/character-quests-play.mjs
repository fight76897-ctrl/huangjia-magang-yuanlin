import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {chains} from '../../src/gameplay/quests/catalog.js'
import {cards} from '../../src/gameplay/study/medical-cards.js'
import {stops} from '../../src/narrative/characters/named-profiles.js'
import {wraps} from '../../src/gameplay/missions/props.js'

// Drive existing missions, camera, shot meter and dialogs. Only travel and time are accelerated.
export async function check(plugins=[],out='local/test-output/phase3-quests'){
  mkdirSync(out,{recursive:true})
  const probe={name:'quest-play',enforce:'pre',transform(code,id){
    if(!id.endsWith('/src/core/main.js'))return
    const anchor='renderer.setAnimationLoop(frame)'
    assert.equal(code.split(anchor).length,2)
    return `import {wrapOrder as questTestOrder} from '../gameplay/shopping/wrap-order.js'\n`+code.replace(anchor,`{
      Object.assign(state,{quality:0,autoQuality:false,timeScale:0,syncClock:false,hour:11.8,speed:0})
      load.hidden=true;memory.set('phone:hello');memory.set('delivery:hint')
      const q=quests.chains
      window.qa={state,memory,ui,garage,look,quests,scene,camera,lens,named,ground,q,openStop,place,
        get m(){return quests.current},get session(){return session},
        row:id=>q.states().find(s=>s.id===id),
        shop(style){
          openStop('guard');place(27,-194,0)
          const v=garage.parked.get('car')
          if(v)place(v.x+1.22,v.z,v.yaw)
          if(!changeMode('car',v?.id))throw Error('Cannot bring personal car to shop')
          garage.cancel();place(241.9,-74.83,Math.PI/2)
          const order=questTestOrder({state,garage,hero,rules,gear:quests.gear,account:quests.account,mission:()=>quests.current},()=>t)
          const receipt=order.pay(order.review(style))
          place(27,-194,0);changeMode('walk',null,true);garage.cancel();return receipt
        },
        finishColor(mode){
          openStop('guard')
          const parked=garage.parked.get(mode)
          if(parked)place(parked.x+1.22,parked.z,parked.yaw)
          else place(27,mode==='car'?-194:-160,0)
          if(!changeMode(mode,parked?.id))throw Error('Vehicle unavailable: '+mode)
          const body=hero.root.getObjectByName(mode==='car'?'PlayerCar':'CampusScooter')
          const v=garage.active,hex=v.wrap?.color?parseInt(v.wrap.color.slice(1),16):v.color
          const target=new T.Color(hex),c=new T.Color();let matched=0
          body.traverse(m=>{
            const attr=m.geometry?.attributes.color
            if(!attr)return
            for(let i=0;i<attr.count;i++){
              c.fromBufferAttribute(attr,i)
              if(Math.abs(c.r-target.r)+Math.abs(c.g-target.g)+Math.abs(c.b-target.b)<.00001)matched++
            }
          })
          if(!matched)throw Error('Missing paint on '+mode)
          if(mode==='car'&&quests.gear.data.style.decal==='pulse'){
            for(const part of ['WrapDecal','WrapRim','WrapGlow'])if(!body.getObjectByName(part))throw Error('Lost '+part)
            if(v.wrap.finish!=='matte'||v.wrapPacket[0]!== (v.wrap.color?hex:-1))throw Error('Finish or remote colour changed')
          }
          const colors=[hex,mode==='car'?v.wrapPacket?.[0]??v.color:body.userData.finish]
          changeMode('walk',null,true);garage.cancel();return colors
        },
        step(){
          t+=.06;quests.update(t,.06,0);proximity()
          state.near=quests.prompt()??state.near;ui.update(t,0)
        },
        position(){
          const target=quests.current?.goal
          if(!target)throw Error('Missing mission destination: '+quests.current?.goalLabel)
          if(state.inside)state.pos.set(target.x,0,target.z)
          else place(target.x,target.z,0)
          state.speed=0;this.step()
        },
        visit(id,hour,x,z){
          openStop('guard');state.hour=hour;place(x,z,0);named.update(t+=.1,.1,host)
          const person=named.people.find(p=>p.id===id),at=person.root.position
          if(!person.root.visible)throw Error('NPC not scheduled: '+id)
          place(at.x+1.2,at.z,0);named.talk(person)
        },
        race(){
          const current=quests.current,course=current.course
          current.update(0,2.9,0);current.update(0,.11,0)
          for(let s=-12;s<course.length-.5;s++){
            const p=course.at(s);state.pos.set(p.x,ground(p.x,p.z),p.z);current.update(t+=.08,.08,12.5)
          }
          const p=course.at(course.length+.1);state.pos.set(p.x,ground(p.x,p.z),p.z);current.update(t+=.08,.08,12.5)
        },
        shoot(make){
          const button=document.querySelector('.ft-action'),advance=dt=>session.update(t+=dt,dt)
          for(let n=0;n<5;n++){
            session.press()
            if(make)for(let i=0;i<200&&Math.abs(parseFloat(document.querySelector('.ft-track em').style.left)-parseFloat(document.querySelector('.ft-track i').style.left))>1;i++)advance(.01)
            session.release()
            for(let i=0;i<70&&button.disabled;i++)advance(.085)
          }
          return document.querySelectorAll('.ft-shots .hit').length
        }}
    }`)
  }}
  const server=await createServer({configFile:false,logLevel:'error',cacheDir:out+'/vite',plugins:[...plugins,probe],
    server:{host:'127.0.0.1',port:0,watch:null,hmr:false,forwardConsole:false},optimizeDeps:{entries:['src/core/main.js']}})
  let browser,page,stage='boot'
  const errors=[]
  try{
    await server.listen();browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader','--mute-audio']})
    page=await browser.newPage({viewport:{width:1100,height:720},hasTouch:true})
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
    page.on('console',m=>{if(m.type()==='error'){errors.push(m.text().slice(0,240));console.error(errors.at(-1))}})
    page.setDefaultTimeout(10000)
    await page.addInitScript(()=>localStorage.setItem('smu:sound-enabled:1','off'))
    const ready=async()=>{
      await page.waitForFunction(()=>window.qa||document.querySelector('#load.failed'),null,{timeout:90000})
      assert.deepEqual(errors,[]);await page.evaluate(()=>{qa.openStop('guard');qa.step()})
    }
    const step=()=>page.evaluate(()=>qa.step())
    const idle=()=>page.waitForFunction(()=>!qa.state.paused&&!document.querySelector('dialog[open]'))
    const close=async()=>{await page.click('#overlay #close');await idle()}
    const interact=async touch=>{
      await page.evaluate(()=>qa.position())
      if(touch)await page.tap('#interact');else await page.keyboard.press('e')
    }
    const row=id=>page.evaluate(id=>qa.row(id),id)
    const reload=async()=>{await page.reload({waitUntil:'domcontentloaded',timeout:90000});await ready()}
    const shot=name=>page.screenshot({path:`${out}/${name}.png`})
    await page.goto(server.resolvedUrls.local[0]+'#room303',{waitUntil:'domcontentloaded',timeout:90000});await ready()
    const appearance={preset:3,finish:'matte',decal:'pulse',rim:'star',glow:'#27ebc0'}
    const purchase=await page.evaluate(s=>qa.shop(s),appearance)
    assert(purchase.ok&&purchase.cost>0,JSON.stringify(purchase))
    await page.evaluate(()=>{qa.quests.gear.add('lights');qa.quests.gear.add('beanbag');qa.quests.gear.toggle('beanbag')})
    const purchases=()=>page.evaluate(()=>JSON.stringify(qa.quests.gear.data))
    let owned=await purchases()
    assert.equal(JSON.parse(owned).styleOwned.custom,undefined)
    assert.equal(await page.evaluate(()=>qa.q.states().length),6)
    assert(await page.evaluate(()=>['wang','lin-zhixia','chen-yuhang'].every(id=>!qa.q.invitation({id})&&!qa.q.begin(id))))
    const visits={'zhou-yuan':[11.8,'chunhua'],'su-qing':[15,'qiushi'],'liang-jiawen':[10,'square'],
      'huang-zixuan':[16,'field'],xiaoqiu:[12,'tao'],afei:[21,'night']}
    let delivered=0,photos=0,balls=0,races=0,total=0
    for(const [index,q] of chains.entries()){
      const {id}=q,[hour,stop]=visits[id],{x,z}=stops[stop],touch=index%2===1
      stage=id+' menu';await page.setViewportSize(touch?{width:390,height:844}:{width:1100,height:720})
      await page.evaluate(args=>qa.visit(...args),[id,hour,x,z])
      await page.waitForSelector('#named-quest')
      assert.equal(await page.evaluate(id=>qa.q.equip(id,'car'),id),false)
      await page.tap('#named-quest');await page.waitForSelector('#cq-start')
      assert(await page.locator('#modal').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
      if(index<2)await shot(id+'-menu')
      for(const [i,e] of q.episodes.entries()){
        stage=id+' stage '+(i+1)
        if(i){
          await close()
          await page.evaluate(({id,i,from})=>{
            qa.openStop('guard');qa.state.hour=from+.25;qa.memory.set('named:'+id+':affinity',i===1?39:79)
            qa.memory.set('rep:xp',0)
          },{id,i,from:e.requires.hours[0]})
          assert(!await page.evaluate(id=>qa.q.begin(id),id))
          await page.evaluate(({id,v})=>qa.memory.set('named:'+id+':affinity',v),{id,v:e.requires.affinity})
          assert(!await page.evaluate(id=>qa.q.begin(id),id))
          await page.evaluate(n=>qa.memory.set('rep:xp',n),i===1?100:240)
          assert(await page.evaluate(id=>qa.q.begin(id),id))
        }else if(touch)await page.tap('#cq-start')
        else await page.locator('#cq-start').press('Enter')
        await idle();await step()
        assert.equal(await page.evaluate(()=>qa.m?.questId),id)
        assert(!await page.evaluate(id=>qa.q.begin(id),id))
        for(const [j,s] of e.steps.entries()){
          stage=`${id} ${i+1}.${j+1} ${s.kind}`
          assert.equal((await row(id)).step,j,stage)
          if(i===0&&j===0){
            await page.evaluate(()=>{qa.position();window.staleQuest=qa.m.prompt().act;qa.m.cancel();window.staleQuest()})
            assert.equal((await row(id)).step,0);assert((await row(id)).resumable)
            assert(await page.evaluate(id=>qa.q.begin(id),id));await step()
          }
          if(s.kind==='find'){
            assert(await page.evaluate(id=>!!qa.scene.getObjectByName('CharacterEvidence_'+id),id))
            await interact(touch)
            assert(!await page.evaluate(id=>!!qa.scene.getObjectByName('CharacterEvidence_'+id),id))
            if(index===0&&i===0)await reload()
          }else if(s.kind==='quiz'){
            await interact(touch)
            const answer=cards.find(c=>c.id===s.question).answer
            await page.locator('#characterQuest .mi-choices button').evaluateAll((buttons,answer)=>buttons.find(b=>b.textContent!==answer).click(),answer)
            assert.equal((await row(id)).step,j);await page.tap('#cq-retry')
            await page.getByRole('button',{name:answer,exact:true}).tap();await idle()
          }else if(s.kind==='photo'){
            await interact(touch);await page.waitForSelector('#ph-shutter')
            const shoot=async correct=>{
              await page.evaluate(({subject,correct})=>{
                const c=qa.camera,p=qa.state.pos
                c.position.set(p.x,p.y+1.8,p.z)
                const target=subject==='bridge'?[255.385,1.48,-347.98]:subject==='straight'?[507.2,.6,-230.8]:[2.32,3,-519.4]
                if(correct)c.lookAt(...target);else c.lookAt(p.x-15,p.y+3,p.z+15)
                c.updateMatrixWorld(true)
              },{subject:s.subject,correct})
              await page.tap('#ph-shutter');await page.evaluate(()=>qa.lens.render(1/60))
              await page.waitForSelector('#ph-review:not([hidden]) img',{timeout:45000})
              if(correct)await shot(id+'-photo')
              await page.locator('#ph-review img').evaluate(img=>img.decode());await page.tap('#ph-back')
            }
            await shoot(false);assert.equal((await row(id)).step,j)
            await shoot(true);assert.equal((await row(id)).step,j+1);photos++
            await page.tap('#photography #close')
          }else if(s.kind==='delivery'){
            await interact(touch);assert.equal(await page.evaluate(()=>qa.m?.id),'delivery')
            await page.evaluate(()=>{qa.position();qa.quests.damage('wall',5);qa.step()})
            const before=await page.evaluate(()=>[qa.m.bar.value,qa.m.order.dish,qa.quests.account.total()])
            assert(before[0]<1&&before[0]>0)
            if(!delivered){
              await reload()
              assert.deepEqual(await page.evaluate(()=>[qa.m.bar.value,qa.m.order.dish,qa.quests.account.total()]),before)
            }
            await interact(touch);await page.waitForSelector('#mi-stop');await page.tap('#mi-stop');await idle();delivered++
          }else if(s.kind==='race'){
            await interact(touch);assert.equal(await page.evaluate(()=>qa.m?.id),'race')
            await page.evaluate(()=>qa.m.cancel());assert.equal((await row(id)).step,j)
            await page.evaluate(id=>{qa.openStop('guard');qa.q.begin(id);qa.step()},id)
            await interact(touch);await page.evaluate(()=>qa.race())
            await page.waitForSelector('#mi-stop');await page.tap('#mi-stop');await idle();races++
          }else if(s.kind==='ball'){
            await interact(touch);await step();await interact(touch)
            await page.waitForSelector('.ft-action')
            assert.equal(await page.evaluate(()=>qa.shoot(false)),0);assert.equal((await row(id)).step,j)
            await page.tap('.ft-action');assert(await page.evaluate(()=>qa.shoot(true))>=s.hits)
            await page.tap('.ft-exit');await step();balls++
          }
          await step();assert.equal((await row(id)).step,j+1,stage);total++
        }
        await page.waitForSelector('#cq-claim')
        const wallet=await page.evaluate(()=>qa.quests.account.total())
        if(!index&&!i){
          await reload();await page.waitForSelector('#cq-claim')
          assert.equal(await page.evaluate(()=>qa.quests.account.total()),wallet)
        }
        await page.evaluate(()=>{const button=document.querySelector('#cq-claim');button.click();button.click()})
        assert.equal(await page.evaluate(()=>qa.quests.account.total()),wallet+e.reward.coins)
        assert.equal((await row(id)).done,i+1)
      }
      assert((await row(id)).finished);assert(!await page.evaluate(id=>qa.q.begin(id),id))
      stage=id+' rewards'
      const tint=parseInt(q.gift.color.slice(1),16)
      const money=await page.evaluate(()=>qa.quests.account.total())
      await page.tap('#cq-car');await idle()
      assert.deepEqual(await page.evaluate(()=>qa.finishColor('car')),[tint,tint])
      if(!index){await reload();assert.deepEqual(await page.evaluate(()=>qa.finishColor('car')),[tint,tint])}
      await page.evaluate(id=>qa.q.open(id),id);await page.tap('#cq-scooter');await idle()
      assert.deepEqual(await page.evaluate(()=>qa.finishColor('scooter')),[tint,tint])
      if(q.gift.outfit){
        await page.evaluate(id=>qa.q.open(id),id);await page.tap('#cq-wear');await idle()
        const applied=await page.evaluate(()=>qa.look());assert.equal(applied.tint,parseInt(q.gift.outfit.tint.slice(1),16))
        assert.equal(applied.layer,q.gift.outfit.layer)
      }
      await page.evaluate(id=>qa.q.open(id),id);if(index===3)await shot('gift')
      await page.tap('#cq-reset');await idle()
      assert.equal(await page.evaluate(()=>qa.memory.get('cq:wrap:car')),0)
      assert.equal(await page.evaluate(()=>qa.quests.gear.data.wrap.car),JSON.parse(owned).wrap.car)
      const original=index?0x8e2464:wraps[3][1]
      assert.equal(wraps[0][1],null);assert.deepEqual(await page.evaluate(()=>qa.finishColor('car')),[original,index?original:-1])
      assert.equal(await purchases(),owned,'purchases, decor or current paid style overwritten')
      assert.equal(await page.evaluate(()=>qa.quests.account.total()),money,'unexpected charge')
      if(!index){
        const change=await page.evaluate(()=>qa.shop({color:'#8e2464'}))
        assert(change.ok&&change.cost>0,'gift must not grant the custom colour purchase')
        owned=await purchases();assert(JSON.parse(owned).styleOwned.custom)
      }
      assert.deepEqual(errors,[])
      console.log('PASS',id,'3 episodes and exclusive gear')
    }
    await page.evaluate(()=>qa.q.equip('zhou-yuan','car'))
    assert((await page.evaluate(()=>qa.shop({color:'#276c8f'}))).ok)
    assert.deepEqual(await page.evaluate(()=>qa.finishColor('car')),[0x276c8f,0x276c8f])
    await reload()
    assert.deepEqual(await page.evaluate(()=>qa.finishColor('car')),[0x276c8f,0x276c8f])
    const final=await page.evaluate(()=>({completed:qa.q.states().map(s=>s.done),active:!!qa.m,
      save:JSON.parse(localStorage.getItem('smu:encounters:v2')).filter(([key])=>key.startsWith('cq:'))}))
    assert.deepEqual(final.completed,[3,3,3,3,3,3]);assert(!final.active)
    assert(final.save.every(([,v])=>typeof v==='boolean'||Number.isFinite(v)));assert.deepEqual(errors,[])
    console.log({total,photos,delivered,races,balls})
  }catch(error){
    console.error(stage,errors,await page?.evaluate(()=>({mission:window.qa?.m?.title,goal:window.qa?.m?.goalLabel,
      near:window.qa?.state.near?.label,mode:window.qa?.state.mode,text:document.body.innerText.slice(-470)})).catch(()=>null))
    await page?.screenshot({path:out+'/failure.png',timeout:5000}).catch(()=>{});throw error
  }finally{await browser?.close();await server.close()}
}
if(resolve(process.argv[1])===import.meta.filename)await check()
