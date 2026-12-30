import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {build,normalizePath} from 'vite'
import {chromium} from 'playwright'

// Run from game/. The default fixtures are existing local recordings, never generated tones.
// --real uses the production manifest and the actual Vite MP3 glob.
const real=process.argv.includes('--real')
const audio=normalizePath(resolve('src/presentation/audio'))
const out=normalizePath(resolve('local/test-output/phase3-audio'))
const read=file=>readFileSync(file,'utf8')
const scenes=['day','night','rain','evening','chase','race','story','ending']
const stations=['calm','electronic','folk']
const groups={footsteps:'stepStone stepGrass stepTile stepWood stepStair stepWater',
  motor:'idle slow fast scooter chain bikeBell horn skid crash scrape oar',rain:'rain downpour thunder',
  ambient:'wind lake bird insect cicada canteen library bounce schoolBell cat',
  effects:'doorOpen doorClose page photo confirm notify reward level cash error whistle radio seat meal chairs six'}
const loops=new Set('idle slow fast scooter chain skid rain downpour wind lake canteen library'.split(' '))
const list=Object.entries(groups).flatMap(([bus,ids])=>ids.split(' ').map(id=>({id,bus,loop:loops.has(id)})))
const clip={loopStart:4410,loopEnd:44100,durationSeconds:1.382}
const manifest=real?JSON.parse(read(audio+'/audio.json')):{sampleRate:44100,
  tracks:[...scenes,'day'].map((scene,i)=>({...clip,id:'scene'+i,name:scene,file:`music/${scene}${i>7?'2':''}.mp3`,scene,station:stations[i%3]})),
  sfx:[...list.map(s=>({...clip,...s,file:`fx/${s.id}.mp3`})),{...clip,id:'page',file:'fx/page2.mp3',bus:'effects',loop:false}]}
const catalog=real?JSON.parse(read(audio+'/sources.json')):manifest
for(const scene of scenes)assert(catalog.tracks.some(t=>t.scene===scene),scene)
for(const id of list.map(s=>s.id))assert(catalog.sfx.some(s=>s.id===id),id)
if(real)for(const item of [...manifest.tracks,...manifest.sfx])assert(existsSync(resolve(audio,item.file)),item.file)
const glob="import.meta.glob(['./music/*.mp3','./fx/*.mp3'],{eager:true,query:'?inline',import:'default'})"
const entry=normalizePath(import.meta.filename)
const local=JSON.parse(read(audio+'/audio.json'))
function recording(id){
  const file=local.sfx.find(s=>s.id===id)?.file??`sfx/${id}.wav`
  assert(existsSync(resolve(audio,file)),`Local fixture required: ${file}`)
  return readFileSync(resolve(audio,file)).toString('base64')
}
for(const name of ['score','soundscape'])assert.doesNotMatch(read(`${audio}/${name}.js`),/createOscillator|createBuffer\(|\bfetch\(/)
const overlay={name:'audio-regression',enforce:'pre',resolveId(id){
  if(normalizePath(id)===entry)return entry
},load(id){
  id=normalizePath(id)
  if(id===entry)return `import * as env from '/src/presentation/weather/environment.js'
    import {score,trackFor} from '/src/presentation/audio/score.js'
    Object.assign(window,{env,score,trackFor})`
  if(id!==audio+'/score.js')return
  const source=read(id)
  assert(source.includes(glob))
  if(real)return source
  const data=`const manifest=${JSON.stringify(manifest)},first='data:audio/wav;base64,${recording('page')}',second='data:audio/wav;base64,${recording('seat')}'`
  const urls=`Object.fromEntries([...manifest.tracks,...manifest.sfx].map(c=>['./'+c.file,c.file==='fx/page2.mp3'?second:first]))`
  return source.replace(/^import manifest .*$/m,data).replace(glob,urls)
}}
const bundle=await build({configFile:false,logLevel:'error',plugins:[overlay],cacheDir:out+'/vite',
  build:{write:false,emptyOutDir:false,outDir:out,lib:{entry,name:'AudioRegression',formats:['iife']}}})
const {output}=Array.isArray(bundle)?bundle[0]:bundle
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--mute-audio']})
try{
  const page=await browser.newPage({offline:true}),errors=[]
  await page.route('https://audio.test/',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}))
  await page.goto('https://audio.test/')
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
  await page.addScriptTag({content:output.find(f=>f.type==='chunk'&&f.isEntry).code})
  const selections=await page.evaluate(({tracks,stations})=>{
    const choose=(state,panel)=>tracks[trackFor(state,panel)]?.scene??null
    return [choose({hour:10}),choose({hour:22}),choose({hour:12,raining:true}),choose({hour:18}),
      choose({securityStars:2}),choose({mode:'car',radioStation:'off',racing:true}),choose({},'unsigned'),
      choose({memory:new Map([['unsigned:chapter',6]])},'mainStory'),choose({mode:'car',radioStation:'off'}),
      choose({mode:'walk',radioStation:'off'}),choose({},'piano'),choose({mode:'car'}),
      ...stations.map(radioStation=>tracks[trackFor({mode:'car',radioStation})]?.station)]
  },{tracks:manifest.tracks,stations})
  const expected=real?['day','night','rain','evening','chase','race','story','ending'].map((s,i)=>manifest.tracks.some(t=>t.scene===s)?s:['day','night','night','day','chase','race','night','day'][i]):scenes
  assert.deepEqual(selections,[...expected,null,'day',null,'day',...stations])
  console.log('Scene priorities, radio selection, radio off, race and piano passed')

  // Reuse the original offline rendering assertions verbatim without starting its dev server.
  const source=read('tests/presentation/environment.mjs'),start=source.indexOf('async function checkSpatial(')
  assert(start>=0)
  const checks=`import assert from 'node:assert/strict'\n${source.slice(start)}\nexport {checkAudio,checkSpatial}`
  const {checkAudio,checkSpatial}=await import('data:text/javascript;base64,'+Buffer.from(checks).toString('base64'))
  await checkAudio(page);await checkSpatial(page)
  console.log('Existing environment.mjs: six buses, movement, air, stationary, mute, distance and left/right passed')

  const result=await page.evaluate(async tracks=>{
    const ctx=new OfflineAudioContext(2,44100,44100),buses={}
    for(const name of ['effects','motor','music','ambient','footsteps','rain']){
      const node=ctx.createGain();node.connect(ctx.destination);buses[name]=node
    }
    const starts=[],stops=[],make=ctx.createBufferSource.bind(ctx)
    ctx.createBufferSource=()=>{
      const node=make(),start=node.start.bind(node),stop=node.stop.bind(node)
      node.start=(...args)=>{
        starts.push({args,rate:node.playbackRate.value,loop:node.loop,start:node.loopStart,end:node.loopEnd,duration:node.buffer.duration})
        start(...args)
      }
      node.stop=(...args)=>{stops.push(args);stop(...args)}
      return node
    }
    const player=score(ctx,buses),a=trackFor({raining:true}),b=trackFor({hour:18})
    const wet={raining:true},dusk={hour:18}
    await player.select(trackFor(wet),wet);await player.select(a,wet);await player.select(trackFor(dusk),dusk)
    const transitions=[starts.length,stops.length]
    await player.select(a,wet)
    const rapid=[starts.length,stops.filter(args=>!args.length).length]
    const index=starts.length
    await player.cue('page');await player.cue('page')
    const controller=new AbortController()
    await player.cue('seat',{offset:.01,length:.12,volume:.5,rate:.5,pan:.6,delay:.08,duck:true,signal:controller.signal})
    controller.abort();await player.cue('seat',{signal:controller.signal})
    const edits=starts.slice(index),count=starts.length
    const missing=score(ctx,buses,async()=>null)
    await missing.select(a);await missing.cue('page');await missing.layer('test','wind');missing.dispose()
    const stale=score(ctx,buses)
    stale.select(a);stale.cue('page');stale.layer('wind','wind');stale.silence();await stale.ready();stale.dispose()
    const latest=score(ctx,buses)
    latest.select(a);latest.select(b);latest.select(null);await latest.ready();latest.dispose()
    const quiet=starts.length===count
    await player.layer('engine','slow',{volume:.4});await player.layer('engine','slow',{volume:.7})
    const layerCount=starts.length-count
    player.layer('engine',null);player.silence();player.dispose()
    return {transitions,rapid,edits,quiet,layerCount,loops:starts.slice(0,2),points:[tracks[a],tracks[b]]}
  },manifest.tracks)
  assert.deepEqual(result.transitions,[2,1]);assert.deepEqual(result.rapid,[3,1]);assert(result.quiet);assert.equal(result.layerCount,1)
  assert.equal(result.edits.length,3);assert.equal(result.edits[2].rate,.5);assert.deepEqual(result.edits[2].args,[.08,.01,.12])
  if(!real)assert.notEqual(result.edits[0].duration,result.edits[1].duration)
  for(const [i,loop] of result.loops.entries()){
    assert(loop.loop);assert.equal(loop.start,result.points[i].loopStart/manifest.sampleRate)
    assert.equal(loop.end,Math.min(loop.duration,result.points[i].loopEnd/manifest.sampleRate))
  }
  console.log('Sample-frame loops, crossfade, repeated selection, edits, abort, missing files and layer reuse passed',real?'production':'local SFX fixtures')
  if(real){
    const keys=await page.evaluate(async()=>{
      const ctx=new OfflineAudioContext(1,44100,44100),make=ctx.createBufferSource.bind(ctx),notes=[]
      ctx.createBufferSource=()=>{const node=make();notes.push(node);return node}
      const player=score(ctx,{effects:ctx.destination,music:ctx.destination})
      const pitches=[0,2,4,5,7,9,11,12,14,16,17,19,21,23,24]
      for(const semitones of pitches)await player.sound('piano',{semitones})
      const rates=notes.map(n=>n.playbackRate.value),oneSample=new Set(notes.map(n=>n.buffer)).size===1
      const rendered=await ctx.startRendering();player.dispose()
      return {pitches,rates,oneSample,audible:rendered.getChannelData(0).some(x=>Math.abs(x)>.001)}
    })
    assert(keys.audible&&keys.oneSample);assert.equal(keys.rates.length,15)
    keys.pitches.forEach((n,i)=>assert(Math.abs(keys.rates[i]/keys.rates[0]-2**(n/12))<1e-5))
  }
  if(!real)await checkPlaylist(page)
  const routing=await page.evaluate(async()=>{
    const state=env.initEnvironment({pos:{x:0,z:0},speed:4,mode:'walk',hour:12}),routed=[],layers=[],duck=[]
    const audio=env.soundscape(state,(ctx,buses)=>{
      const player=score(ctx,buses)
      return {...player,
        dialogue(on){duck.push(on);player.dialogue(on)},
        cue(id,edit){routed.push(id);return player.cue(id,edit)},
        sound(id,edit){routed.push(id);return player.sound(id,edit)},
        layer(key,id,edit){if(id&&edit.volume>0)layers.push(id);return player.layer(key,id,edit)}}
    })
    audio.toggle(true);audio.select(null)
    const shot=document.createElement('dialog');shot.id='orderShot';document.body.append(shot)
    shot.showModal();await Promise.resolve();shot.close();shot.remove();await Promise.resolve()
    const cutscene=duck.slice(-2)
    audio.event('door');state.inside={site:{type:'library'},room:'自习室'};audio.sound('door')
    audio.sound('cash',{volume:.5});audio.event('thud');audio.cue('chairs');audio.cue('six')
    for(const hz of [200,600,900,1100,1400])audio.chime(hz)
    state.surface='stone';state.footContact=true;audio.step(1);audio.step(1.1)
    state.inside.stairTo=2;state.footContact=true;audio.step(2)
    state.inside=null;state.quiet=true;state.mode='car';state.engineOn=true
    audio.step(3,0);audio.step(4,4);audio.step(5,17);audio.squeal(.8)
    state.mode='scooter';audio.step(6);state.mode='bike';audio.step(7)
    state.boat=true;audio.step(8);await audio.ready()
    audio.toggle(false);audio.event('page');audio.chime(200);audio.dispose()
    return {routed,layers,cutscene}
  })
  assert.deepEqual(routing.cutscene,[true,false])
  assert.deepEqual(routing.routed.slice(0,13),['doorOpen','doorClose','cash','crash','chairs','six','error','confirm','notify','reward','level','stepTile','stepStair'])
  assert.equal(routing.routed.at(-1),'oar')
  for(const id of ['library','idle','slow','fast','skid','scooter','chain','lake'])assert(routing.layers.includes(id),id)
  assert.deepEqual(errors,[])
  console.log('Legacy event/cue/chime, sound options, contact gating, room/vehicle transitions and mute passed')
}finally{await browser.close()}

async function checkPlaylist(page){
  const log=await page.evaluate(async data=>{
    const native={random:Math.random,set:window.setTimeout,clear:window.clearTimeout}
    const timers=new Map(),gaps=[],started=[],ramps=[],ducks=[],attempts=[],played=[],cache=new WeakMap()
    let serial=0,random=0
    const ctx=new OfflineAudioContext(2,44100,44100),gain=ctx.createGain.bind(ctx),make=ctx.createBufferSource.bind(ctx)
    const buses={music:gain(),effects:gain()},key='smu:score:order:1'
    const bytes=Uint8Array.from(atob(data),ch=>ch.charCodeAt(0))
    const decode=ctx.decodeAudioData.bind(ctx)
    ctx.decodeAudioData=async input=>{
      const name=cache.get(input),buffer=await decode(input);cache.set(buffer,name);return buffer
    }
    ctx.createGain=()=>{
      const node=gain(),param=node.gain,linear=param.linearRampToValueAtTime.bind(param),target=param.setTargetAtTime.bind(param)
      param.linearRampToValueAtTime=(v,t)=>{ramps.push([v,t]);return linear(v,t)}
      param.setTargetAtTime=(v,t,k)=>{ducks.push(v);return target(v,t,k)}
      return node
    }
    ctx.createBufferSource=()=>{
      const node=make(),start=node.start.bind(node)
      node.start=(...args)=>{started.push(node);played.push(cache.get(node.buffer));start(...args)}
      return node
    }
    function player(missing=[]){
      return score(ctx,buses,async file=>{
        attempts.push(file)
        if(missing.includes(file))throw Error('fixture unavailable')
        const input=bytes.slice().buffer;cache.set(input,file);return input
      })
    }
    try{
      Math.random=()=>random
      window.setTimeout=(fn,ms)=>{timers.set(++serial,fn);gaps.push(ms);return serial}
      window.clearTimeout=id=>timers.delete(id)
      localStorage.removeItem(key)
      const day=trackFor({hour:10}),night=trackFor({hour:22}),race=trackFor({racing:true})
      const p=player()
      await p.select(day);started.at(-1).onended();await p.select(day)
      const resting=started.length
      const next=timers.get(serial);timers.delete(serial);next();await p.ready()
      await p.select(night);random=.999999;started.at(-1).onended()
      const stale=timers.get(serial);await p.select(race);stale();await p.ready()
      const cleared=timers.size
      const state={hour:10}
      await p.select(trackFor(state,'talk'),state);await p.select(trackFor(state,''),state)
      const previous=played.at(-1);p.dispose()
      const again=player();await again.select(day);const resumed=played.at(-1);again.dispose()
      localStorage.removeItem(key);attempts.length=0
      const same=player(['music/day.mp3']);await same.select(day);same.dispose()
      const sameAttempts=attempts.splice(0)
      localStorage.removeItem(key)
      const near=player(['music/day.mp3','music/day2.mp3']);await near.select(day);near.dispose()
      const nearAttempts=attempts.splice(0)
      const radio={mode:'car',hour:10},station=player()
      await station.select(trackFor(radio),radio);radio.radioStation='calm'
      await station.select(trackFor(radio),radio);const stationLoops=started.at(-1).loop;station.dispose()
      return {gaps,cleared,resting,played,ramps,ducks,previous,resumed,sameAttempts,nearAttempts,stationLoops}
    }finally{Math.random=native.random;window.setTimeout=native.set;window.clearTimeout=native.clear;localStorage.removeItem(key)}
  },recording('page'))
  assert.deepEqual(log.gaps,[30000,90000]);assert.equal(log.cleared,0);assert.equal(log.resting,1)
  assert.deepEqual(log.played.slice(0,4),['music/day.mp3','music/day2.mp3','music/night.mp3','music/race.mp3'])
  assert.notEqual(log.previous,log.resumed);assert(log.stationLoops)
  assert.deepEqual(log.sameAttempts,['music/day.mp3','music/day2.mp3'])
  assert.deepEqual(log.nearAttempts,['music/day.mp3','music/day2.mp3','music/evening.mp3'])
  assert(log.ramps.some(([value])=>value===0)&&log.ramps.some(([value])=>value===1))
  assert(log.ramps.every(([,t])=>t===2));assert.deepEqual(log.ducks,[10**(-10/20),1])
  console.log('2 s fades, 30/90 s gaps, cancellation, saved sequence, same/related fallback and dialogue ducking passed')
}
