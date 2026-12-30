import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {build} from 'vite'
import {chromium} from 'playwright'

// Use the same room builders, players, court equipment and saved memories as
// the game. Keep both the bundle and the browser profile out of the project.
const entry='club-test-entry.js'
const capture=process.argv.includes('--capture'),folder='local/test-output/club-games'
if(capture)mkdirSync(folder,{recursive:true})
const report=[]
const [{output}]=await build({configFile:false,publicDir:false,logLevel:'error',plugins:[{
  name:'club-probe',enforce:'pre',resolveId:id=>id.endsWith(entry)?id:null,load:id=>id.endsWith(entry)?`
    import * as T from 'three'
    import {student,prepareAvatar} from '/src/actors/player/people.js'
    import {sites} from '/src/world/map/places.js'
    import {interior} from '/src/world/interiors/interior.js'
    import {profiles} from '/src/narrative/characters/named-profiles.js'
    import {kit} from '/src/shared/utils/draw.js'
    import {garden} from '/src/world/vegetation/garden.js'
    import {streets} from '/src/world/roads/streets.js'
    import {architecture} from '/src/world/buildings/architecture.js'
    import {memories} from '/src/narrative/memories/encounters.js'
    import {waterLevel,canRow} from '/src/world/map/layout.js'
    import {accessible} from '/src/world/map/routes.js'
    import {clubActivities,isClubGame,createClubGames} from '/src/gameplay/sports/club-games.js'
    import {tennisCourt} from '/src/gameplay/sports/court/racket-match.js'
    import {wanted} from '/src/gameplay/sports/rhythm.js'
    import '/src/presentation/ui/style.css'
    window.club={T,student,prepareAvatar,sites,interior,memories,waterLevel,canRow,accessible,clubActivities,isClubGame,createClubGames,tennisCourt,
      wanted,profiles,async campus(scene){const k=kit(scene);await architecture(k);garden(k);streets(k);return k.finish()}}
  `:null
}],build:{write:false,lib:{entry,formats:['es'],fileName:'club-test'}}})
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
async function run(touch){
  const profile=touch?'touch':'desktop'
  const page=await browser.newPage({hasTouch:touch,isMobile:touch}),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',r=>{
    const path=new URL(r.request().url()).pathname
    if(path==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><body class="playing"><script type="module" src="/probe.js"></script>'})
    if(path==='/probe.js')return r.fulfill({contentType:'text/javascript;charset=utf-8',body:output.find(f=>f.isEntry).code})
    return r.abort()
  })
  await page.goto('https://clubs.test/')
  assert.deepEqual(errors,[])
  await page.addStyleTag({content:output.filter(f=>f.fileName.endsWith('.css')).map(f=>f.source).join('\n')})
  const kinds=await page.evaluate(async()=>{
    const {T,student,prepareAvatar,sites,interior,memories,waterLevel,canRow,accessible,clubActivities,isClubGame,createClubGames}=window.club
    if(isClubGame('dance')||isClubGame('constructor')||document.querySelector('#clubGame'))throw Error('Legacy game collision')
    const outside=new T.Scene(),camera=new T.PerspectiveCamera(54,1,.075,500)
    await Promise.all([prepareAvatar(),club.campus(outside)])
    outside.background=new T.Color(0xb1dded)
    outside.add(new T.HemisphereLight(0xffffff,0xd8eded,2.7))
    const hero=student(outside,0xfff7db,0x162aaa,true),host=student(outside,0xd74a21,0x222222,false,1)
    const memory=memories(),state={memory,pos:hero.root.position},renderer=new T.WebGLRenderer({preserveDrawingBuffer:true})
    renderer.domElement.id='scene';document.body.append(renderer.domElement)
    // The renderer normally adds animated water. Supply a constant level for
    // the course while preserving real shore, track and building geometry.
    const lake=new T.Mesh(new T.PlaneGeometry(95,65).rotateX(-Math.PI/2),new T.MeshLambertMaterial({color:0x2f849e}))
    lake.position.set(100,waterLevel,-451);outside.add(lake)
    const expected={clubDance:'许欣怡',clubBattle:'许欣怡',clubBasket:'陈宇航',clubBadminton:'梁嘉文',clubTable:'周予安',clubTennis:'程亦凡',clubTrail:'黄子轩',clubDragon:'阿泽',clubSwim:'阿泽'}
    for(const a of clubActivities){
      const npc=club.profiles.find(p=>p.id===a.npcId)
      if(!a.npcId||expected[a.kind]!==a.npcName||(!npc&&!['阿泽','程亦凡'].includes(a.npcName))||npc&&npc.name!==a.npcName||!a.invite?.trim())throw Error('Invitation mismatch '+a.kind)
    }
    if(new Set(clubActivities.map(a=>a.invite)).size!==9)throw Error('Missing individual invitation')
    // Orienteering runs on the open campus and is a mission, see missions-rules.
    if(isClubGame('clubTrail'))throw Error('Orienteering is not a panel game')
    let game,scene,kind,count,time=0,exits,results,initial,prior
    const snapshot=()=>({pose:[hero.root,host.root,camera].map(o=>[...o.position.toArray(),...o.quaternion.toArray(),o.visible]),
      fov:camera.fov,bag:hero.root.getObjectByName('Portrait').userData.bag,room:state.inside?.room})
    const panel=()=>document.querySelector('#clubGame')
    const step=(dt=1/30)=>game.update(time+=dt,dt)
    const key=code=>window.dispatchEvent(new KeyboardEvent('keydown',{code,cancelable:true}))
    window.addEventListener('keydown',e=>{
      if(e.code==='Space')game.press()
      if(e.code==='Escape')finish()
    })
    function finish(){game.dispose();exits++}
    window.startClub=id=>{
      const activity=clubActivities.find(a=>a.kind===id)
      if(!isClubGame(id))throw Error('Missing '+id)
      exits=0;results=[];kind=id
      prior=memory.get(kind+'Plays')||0
      state.inside=activity.room?interior(sites[activity.site],activity.room):null
      scene=state.inside?.scene||outside
      const [x,z]=({clubDance:[2.15,2.5],clubBattle:[2.6,-4],clubBasket:[4.9,13.2],clubBadminton:[0,4.2],
        clubTable:[2.17,2.5],clubTennis:[club.tennisCourt.x,club.tennisCourt.z+15],clubSwim:[41,-468],clubDragon:[42,-469]})[kind]
      scene.add(hero.root,host.root);host.root.visible=!prior
      hero.root.position.set(x,0,z);hero.root.rotation.set(0,prior?Math.PI-.25*prior:.73,0)
      host.root.position.set(x-.76,0,z-.8);host.root.rotation.y=2.25
      camera.position.set(x+2.5,1.85,z+3.4);camera.lookAt(x,1,z);camera.fov=innerWidth<600?68:54
      hero.root.getObjectByName('Portrait').userData.bag=2
      camera.aspect=innerWidth/innerHeight;renderer.setSize(innerWidth,innerHeight,false);camera.updateProjectionMatrix()
      count=scene.children.length;initial=snapshot()
      game=createClubGames({kind,state,scene:outside,camera,hero,host,finish,onResult:r=>results.push(r)})
      const story=panel().querySelector('.cg-story')
      if(game.mode!=='ready'||story.dataset.line!==(prior?'rematch':'intro')||story.firstChild.textContent!==(activity.foe?.name??activity.npcName))throw Error('Wrong greeting '+id)
      return {name:activity.npcName,invite:activity.invite,position:[x,z],line:story.lastChild.textContent}
    }
    window.drawClub=()=>{
      if(Math.abs(visualViewport.scale-1)>.01||document.documentElement.scrollWidth>innerWidth+1)throw Error(kind+' viewport scaled')
      camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight,false)
      step(0);renderer.render(scene,camera)
      const c=document.createElement('canvas').getContext('2d');c.drawImage(renderer.domElement,0,0,220,120)
      const pixels=new Uint32Array(c.getImageData(0,0,220,120).data.buffer)
      if(new Set(pixels).size<75)throw Error(kind+' blank scene')
      // Whoever won has the picture to themselves after a live match.
      const star=game.mode==='done'&&game.inner.free&&!results.at(-1).won?scene.getObjectByName('ClubRival')??scene.getObjectByName('ClubDefender'):hero.root
      const hit=star.position.clone().add(new T.Vector3(0,kind==='clubSwim'?1.18:.91,0)).project(camera)
      if(Math.abs(hit.x)>1||Math.abs(hit.y)>1||!Number.isFinite(hit.x))throw Error(kind+' hero out of view '+hit.toArray())
      for(const node of panel().querySelectorAll('header,.cg-score,.cg-story,.cg-brief,.cg-cue,.cg-deck,.cg-actions,.cg-aside')){
        if(!node.getClientRects().length)continue
        const r=node.getBoundingClientRect()
        if(r.left<-.1||r.right>innerWidth+.1||r.top<0||r.bottom>innerHeight+.1||node.scrollWidth>node.clientWidth+1)throw Error(kind+' overflow '+node.className)
      }
      if(panel().querySelector('.cg-score').getBoundingClientRect().bottom>panel().querySelector('.cg-deck').getBoundingClientRect().top)throw Error(kind+' overlapping HUD')
      for(const b of panel().querySelectorAll('button:not([hidden])')){
        const r=b.getBoundingClientRect()
        const target=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
        if(r.height<44||r.width<44||!b.contains(target))throw Error(`${kind} inaccessible button ${b.innerText} ${innerWidth}x${innerHeight} ${JSON.stringify(r)} hit ${target?.tagName}.${target?.className}`)
        if(r.top<0||r.left<0||r.bottom>innerHeight+.1||r.right>innerWidth+.1||b.scrollWidth>b.clientWidth+1)throw Error(kind+' clipped controls '+b.innerText)
      }
      return pixels.reduce((s,x)=>Math.imul(s^x,16777619),0)
    }
    // The ball games run in real time: move, aim and press through the keys.
    const down=(code,on)=>window.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code,cancelable:true})),tap=code=>{down(code,true);down(code,false)}
    function rackets(win){
      const v=game.inner.view,{phase,me,flight,board,hitter}=v,hold=(c,on)=>{if(!!pressed[c]!==!!on){pressed[c]=on;down(c,on)}}
      if(phase==='serve'&&!board.server){if(++rackets.wait>24){tap('KeyJ');rackets.wait=0}}
      else if(phase==='toss'&&!board.server){if(++rackets.wait===(kind==='clubTennis'?26:12)){tap('KeyJ');rackets.wait=0}}
      else if(win&&phase==='rally'&&hitter===1&&!me.kind&&me.plan&&me.plan.t-flight.t<.42)tap(rackets.turn++%3?'KeyJ':'KeyK')
      // Aim while the racket swings; otherwise run to the ball, as keys require.
      const run=win&&!me.meet&&phase==='rally'&&hitter===1&&me.plan
      const du=run?me.plan.stand.u-me.u:0,dv=run?me.plan.stand.v-me.v:0
      hold('KeyD',me.meet?me.u>0:du>.15);hold('KeyA',me.meet?me.u<=0:du<-.15);hold('KeyS',dv>.15);hold('KeyW',dv<-.15)
    }
    Object.assign(rackets,{wait:0,turn:0})
    const pressed={}
    function hoops(win){
      const {phase,me,it,owner,clear,ball}=game.inner.view,rim=12.425,hold=(c,on)=>{if(!!pressed[c]!==!!on){pressed[c]=on;down(c,on)}}
      for(const c of ['KeyW','KeyA','KeyS','KeyD'])hold(c,false)
      if(!win){hold('KeyJ',false);return}
      if(phase==='live'&&owner===0){
        hold('KeyL',false)
        if(me.act)hold('KeyJ',me.held<.43)
        else if(!clear)hold('KeyS',true)
        else{
          const d=Math.hypot(rim-me.x,me.z),space=Math.hypot(me.x-it.x,me.z-it.z)
          if(space>1.7||d<5)hold('KeyJ',true);else{hold('KeyW',true);if(space<1.5&&me.cool<=0)tap('KeyL')}
        }
      }else{hold('KeyJ',false);hold('KeyL',phase==='live');if(phase==='live'&&it.act&&it.at>.24&&it.at<.28)tap('KeyJ')
        // Keys do not mark on their own: stay between the attacker and the rim.
        if(phase==='live'&&owner===1&&!navigator.maxTouchPoints){const d=Math.hypot(rim-it.x,it.z)||1,x=it.x+(rim-it.x)/d*1.1,z=it.z-it.z/d*1.1;hold(x>me.x?'KeyW':'KeyS',Math.abs(x-me.x)>.2);hold(z>me.z?'KeyD':'KeyA',Math.abs(z-me.z)>.2)}
        if(phase==='loose'){const b=ball.position;hold(b.x>me.x?'KeyW':'KeyS',Math.abs(b.x-me.x)>.2);hold(b.z>me.z?'KeyD':'KeyA',Math.abs(b.z-me.z)>.2)}}
    }
    function playFree(win,dt){
      const v=()=>game.inner.view,foe=scene.getObjectByName(kind==='clubBasket'?'ClubDefender':'ClubRival'),from=foe.position.clone(),seen=new Set()
      state.paused=true;const still=JSON.stringify(v().board??v().points);step(1);state.paused=false
      if(still!==JSON.stringify(v().board??v().points))throw Error('Pause changed match')
      let moved=0,rally=0
      for(let i=0;i<900/dt&&game.mode==='play';i++){
        (kind==='clubBasket'?hoops:rackets)(win);step(dt);seen.add(v().phase);rally=Math.max(rally,v().rally??0);moved=Math.max(moved,from.distanceTo(foe.position))
        const p=v().b;if(p&&![p.x,p.y,p.z].every(Number.isFinite))throw Error(kind+' lost the ball')
      }
      if(game.mode!=='done')throw Error(kind+' did not finish')
      for(const c in pressed)if(pressed[c]){pressed[c]=false;down(c,false)}
      if(moved<(kind==='clubTable'?.25:.4))throw Error(kind+' inactive opponent '+moved)
      if(win&&kind!=='clubBasket'&&rally<3)throw Error(kind+' no rally')
      const line=panel().querySelector('.cg-story'),result=results.at(-1),record=memories()
      step(1);step(1)
      if(record.get(kind)!==result.score||record.get(kind+'Best')!==result.best||record.get(kind+'Plays')!==results.length)throw Error('Score not saved exactly once')
      if(line.hidden||line.dataset.line!==(result.won?'first':'loss'))throw Error(kind+' wrong result story')
      return {...result,phases:[...seen],wins:record.get(kind+'Wins')??0,story:line.lastChild.textContent}
    }
    window.playClub=(win,dt)=>{
      if(game.inner.free)return playFree(win,dt)
      const hud=panel(),label=s=>hud.querySelector(s).textContent
      const before=hud.innerText
      state.paused=true;game.press();step(1);state.paused=false
      if(before!==hud.innerText)throw Error('Pause changed match')
      const table=kind==='clubTable',ball=scene.getObjectByName(table?'ClubPingPong':'ClubShuttle')
      const paddle=who=>who.getObjectByName(table?'ClubPaddle':'ClubRacket').localToWorld(new T.Vector3(table?.178:.48,0,0))
      const subject=({clubDance:host.root,clubBattle:host.root,clubBasket:scene.getObjectByName('ClubDefender'),
        clubBadminton:scene.getObjectByName('ClubRival'),clubTable:scene.getObjectByName('ClubRival'),
        clubTrail:scene.getObjectByName('ClubPacer'),clubDragon:scene.getObjectByName('DragonPaddle'),clubSwim:scene.getObjectByName('ClubSwimmer')})[kind]
      const limb=subject.getObjectByName(kind==='clubSwim'?'RArm':'RightShoulder')||subject
      const start=limb.quaternion.clone()
      // The dance events: type the bar's arrows, then the beat key on the mark.
      const arrowKeys={left:'ArrowLeft',down:'ArrowDown',up:'ArrowUp',right:'ArrowRight'}
      const dance=(name,code)=>{if(navigator.maxTouchPoints)hud.querySelector(`.rb-pad [data-k="${name}"]`).click();else key(code)}
      let typed=-1
      function dancing(){
        const {board,chart,elapsed}=game.inner,i=board?.play.index,round=chart.rounds[i]
        if(!round)return
        if(typed!==i&&elapsed>round.bar+round.beat){typed=i;for(const a of round.arrows){const d=club.wanted(a);dance(d,arrowKeys[d])}}
        if(typed===i&&elapsed>=round.hit-dt/2)dance('beat','Space')
      }
      let last=-1,contacts=0,bounces=0,crossings=0,motion=0
      const seen=new Set()
      for(let i=0;i<100/dt&&game.mode==='play';i++){
        const phase=hud.dataset.phase,lit=hud.querySelector('.cg-lit:not([hidden])')
        const input=lit?Number(lit.dataset.dir):null
        const meter=parseFloat(hud.querySelector('.cg-meter b').style.left)/100
        const zone=hud.querySelector('.cg-meter i').style,center=(parseFloat(zone.left)+parseFloat(zone.width)/2)/100
        const cue=label('.cg-cue')
        seen.add(phase)
        let dir=null
        if(win)switch(phase){
          case 'dance':dancing();break
          case 'rowing':if(Math.abs(game.inner.due)<.048)dir=input;break
          case 'attack':
            if(cue.includes('有人')&&time-last>.45)dir=input
            else if(cue.includes('空位')&&Math.abs(meter-center)<.024)dir=0
            break
          case 'defend':
            if(cue.includes('贴防')&&time-last>.45)dir=input
            else if(Math.abs(meter-center)<.02)dir=0
            break
          case 'receive':if(Math.abs(meter-center)<.024&&input!==null)dir=input;break
          case 'swim':if(input===0||Math.abs(meter-center)<.05)dir=input;break
          case 'trail':if(input!==null)dir=input;else if(cue.includes('直行')&&time-last>1)dir=0;break
        }
        if(dir!==null){
          if(navigator.maxTouchPoints)hud.querySelector(`[data-dir="${dir}"]`).click()
          else key(['KeyA','Space','ArrowRight'][dir+1])
          last=time
        }
        step(dt)
        motion=Math.max(motion,start.angleTo(limb.quaternion))
        if(ball?.visible&&win){
          const p=ball.position
          if(Math.abs(p.z)<.12){
            if(p.y<(table?.95:1.58))throw Error(kind+' hit the net')
            crossings++
          }
          if(table&&p.y<.85){
            if(Math.abs(p.x)>.763||Math.abs(p.z)>1.37||p.y<.795)throw Error('Bounce outside table')
            bounces++
          }
          if(phase==='receive'&&hud.dataset.phase==='return'||phase==='return'&&hud.dataset.phase==='receive'){
            const bat=paddle(phase==='receive'?hero.root:scene.getObjectByName('ClubRival'))
            if(bat.distanceTo(p)>.001)throw Error(kind+' racket gap '+bat.distanceTo(p))
            contacts++
          }
        }
        const {x,z}=hero.root.position
        if(kind==='clubTrail'&&!accessible(x,z))throw Error('Blocked checkpoint '+[x,z])
        if((kind==='clubSwim'||kind==='clubDragon')&&!canRow(x,z))throw Error('Out of water '+[x,z])
      }
      if(game.mode!=='done')throw Error(kind+' did not finish '+hud.innerText)
      if(win&&!(motion>.15))throw Error(kind+' inactive opponent '+motion)
      const line=hud.querySelector('.cg-story')
      if(line.dataset.line!==(win?'first':'loss')||line.hidden)throw Error(kind+' wrong result story')
      if(win&&ball&&(!crossings||contacts<5||table&&!bounces))throw Error(kind+' incomplete rally')
      if(win&&kind==='clubTrail'&&!hero.root.getObjectByName('ClubBaton'))throw Error('Missing relay handoff')
      if(win&&kind==='clubBasket'&&!seen.has('defend'))throw Error('No defensive possession')
      step(1);step(1)
      const record=memories(),result=results.at(-1)
      if(record.get(kind)!==result.score||record.get(kind+'Best')!==result.best||record.get(kind+'Plays')!==results.length)throw Error('Score not saved exactly once')
      return {...result,phases:[...seen],wins:record.get(kind+'Wins'),motionRad:+motion.toFixed(3),contacts,crossings,bounces,story:line.lastChild.textContent}
    }
    window.cleanClub=()=>{
      game.dispose()
      if(panel()||scene.children.length!==count||exits!==1||['ClubRacket','ClubPaddle','ClubBaton'].some(n=>hero.root.getObjectByName(n)))throw Error(kind+' session leaked')
      if(memories().get(kind+'Plays')!==2)throw Error('Abandoned round was saved')
      if(JSON.stringify(snapshot())!==JSON.stringify(initial))throw Error(kind+' restore failed '+JSON.stringify({initial,after:snapshot()}))
      for(const yaw of [0,2.74,Math.PI,-2.22]){
        hero.root.rotation.y=-yaw
        const forward=new T.Vector3(0,0,-1).applyQuaternion(hero.root.quaternion)
        if(forward.dot(new T.Vector3(Math.sin(yaw),0,-Math.cos(yaw)))<.99999)throw Error(kind+' reversed after steering')
      }
      outside.add(hero.root,host.root);state.inside?.dispose()
    }
    window.advanceClub=()=>{for(let i=0;i<13;i++)step()}
    return clubActivities.filter(a=>!a.mission).map(a=>a.kind)
  })
  assert.equal(new Set(kinds).size,8)
  const tap=selector=>touch?page.tap(selector):page.click(selector)
  for(const [i,kind] of kinds.entries()){
    const viewport=touch?{width:390,height:844}:{width:1180,height:730}
    const frames=[]
    async function snap(stage){
      const hash=await page.evaluate(()=>drawClub())
      const file=`${profile}-${kind}-${stage}.jpg`
      if(capture)await page.screenshot({path:`${folder}/${file}`,quality:81,type:'jpeg'})
      frames.push({file,hash,...page.viewportSize()});return hash
    }
    await page.setViewportSize(viewport)
    const greeting=await page.evaluate(id=>startClub(id),kind)
    const initial=await snap('ready')
    await tap('#clubGame [data-dir="0"]')
    await page.evaluate(()=>advanceClub())
    assert.notEqual(initial,await snap('play'),kind+' static scene')
    if(touch){
      await page.setViewportSize({width:320,height:568});await page.evaluate(()=>drawClub())
      await page.setViewportSize({width:844,height:390});await snap('landscape')
      await page.setViewportSize(viewport);await page.evaluate(()=>drawClub())
    }
    const win=await page.evaluate(dt=>playClub(true,dt),touch?1/30:1/60)
    // A medium opponent can win against this simple player. Both ends must be right.
    const free=['clubBasket','clubBadminton','clubTable','clubTennis'].includes(kind)
    assert((win.won||free)&&win.score>0&&win.wins===Number(win.won),JSON.stringify(win))
    await snap('first-win')
    const dancing=kind==='clubDance'||kind==='clubBattle'
    // The dance floor ignores the beat key for a moment after a song.
    if(dancing)await page.waitForTimeout(1000)
    if(touch)await tap('#clubGame [data-dir="0"]');else await page.keyboard.press('Space')
    if(!free)assert(await page.locator('#clubGame .cg-aside').isVisible())
    const loss=await page.evaluate(()=>playClub(false,1/30))
    assert(!loss.won&&loss.best===Math.max(win.best,loss.score)&&(loss.wins??0)===win.wins,JSON.stringify(loss))
    assert(loss.story&&loss.story!==win.story,'Losing brings a remark of its own')
    if(dancing)await page.waitForTimeout(1000)
    await tap('#clubGame [data-dir="0"]');if(!free)await tap(dancing?'#clubGame .rb-pad [data-k="left"]':'#clubGame [data-dir="-1"]')
    if(i%2&&!touch)await page.keyboard.press('Escape');else await tap('.cg-exit')
    await page.evaluate(()=>cleanClub())
    const revisit=await page.evaluate(id=>startClub(id),kind)
    assert.notEqual(revisit.line,greeting.line)
    await snap('rematch');await tap('.cg-exit');await page.evaluate(()=>cleanClub())
    report.push({profile,kind,greeting,win,loss,rematch:revisit.line,restored:true,frames})
    console.log(profile,kind,win.summary,win.score,'vs idle',loss.score,win.phases.join('/'))
  }
  assert.deepEqual(errors,[])
  await page.close()
}
try{
  // --touch repeats only the phone half while working on the layout.
  if(!process.argv.includes('--touch'))await run(false)
  await run(true)
  if(capture)writeFileSync(`${folder}/report.json`,JSON.stringify({command:'node tests/gameplay/club-games.mjs --capture',browser:browser.version(),report},null,2)+'\n')
}finally{await browser.close()}
