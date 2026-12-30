import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'
import {pressHud} from '../presentation/hud-helper.mjs'
import {tables} from '../../src/narrative/events/banquet-rules.js'
import manifest from '../../src/presentation/audio/audio.json' with {type:'json'}

const output='local/test-output/v102'
mkdirSync(output,{recursive:true})
const path='dist/index.html',html=readFileSync(path,'utf8'),hashes=[]
const version=readFileSync('index.html','utf8').match(/<meta name="game-version" content="(v\d+\.\d+)"/)?.[1]
assert(version,'source game version')
for(const file of [...manifest.tracks,...manifest.sfx].map(t=>t.file)){
  const data=readFileSync('src/presentation/audio/'+file).toString('base64')
  assert(html.includes(data),file)
  hashes.push(createHash('sha256').update(data,'base64').digest('hex'))
}
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
  for(const [width,height] of [[1240,760],[360,780]]){
    const mobile=width<500,errors=[],p=await browser.newPage({offline:true,viewport:{width,height},hasTouch:mobile,isMobile:mobile})
    if(!mobile)await p.addInitScript(()=>Object.defineProperty(navigator,'maxTouchPoints',{get:()=>0}))
    p.setDefaultTimeout(20000)
    p.on('pageerror',e=>{console.error(e.stack);errors.push(e.message)})
    p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
    await p.addInitScript(({broken,hashes,tracks})=>{
      const key='smu:encounters:v2'
      if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify([['returned',true],['exam',3],['exam:failures',2],['clubBasketWins',1],['med:0',-1],['school',4]]))
      window.cues=[];window.loops=[];window.live=new Set();const buffers=new WeakMap()
      const play=AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start=function(...args){
        if(this.loopEnd>0&&buffers.get(this.buffer)<tracks){
          loops.push([buffers.get(this.buffer),this.loopEnd]);live.add(this);this.addEventListener('ended',()=>live.delete(this))
        }else if(!this.loop&&this.buffer)cues.push(this.buffer.duration)
        return play.apply(this,args)
      }
      window.AudioContext=class extends AudioContext{
        constructor(){super();window.audioCtx=this}
        resume(){return broken?Promise.reject(Error('Autoplay blocked')):super.resume()}
        async decodeAudioData(b){
          if(broken)throw Error('Invalid audio')
          const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),n=>n.toString(16).padStart(2,'0')).join('')
          const buffer=await super.decodeAudioData(b);buffers.set(buffer,hashes.indexOf(hash));return buffer
        }
      }
    },{broken:mobile,hashes,tracks:manifest.tracks.length})
    const tap=pressHud(p,mobile),read=k=>p.evaluate(k=>new Map(JSON.parse(localStorage.getItem('smu:encounters:v2'))).get(k),k)
    const ready=()=>p.waitForSelector('#load[hidden]',{state:'attached',timeout:90000})
    const tick=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
    const close=async()=>{await tap('#close');await tick()}
    const playing=async scenes=>{
      const ids=manifest.tracks.flatMap((t,i)=>scenes.includes(t.scene)?[i]:[])
      assert(ids.length,'No music for '+scenes)
      await p.waitForFunction(ids=>ids.includes(loops.at(-1)?.[0])&&live.size===1,ids)
      const [id,end]=await p.evaluate(()=>loops.at(-1))
      assert(Math.abs(end-manifest.tracks[id].loopEnd/44100)<1/44100,`Loop ${id}: ${end}`)
    }
    const journal=async()=>{if(mobile)await tap('#journal');else await p.keyboard.press('j');await tap('#journal-dinner')}
    const hour=async n=>{
      await tap('#weather');await tap('#envRate0')
      await p.locator('#env-hour').evaluate((el,n)=>{el.value=n;el.dispatchEvent(new Event('input'))},n)
      await tap('#sky4');await tick()
    }
    async function shot(name){
      assert.doesNotMatch(await p.innerText('#modal'),/[約飯樓籃鏡張麵滿蘇陳顆曉門腳畫聲夾錄機頁畢業冊]/)
      const data=PNG.sync.read(await p.screenshot({path:`${output}/${width}-${name}.png`})).data
      const colors=new Set()
      for(let i=0;i<data.length;i+=200)colors.add(data.readUInt32BE(i))
      assert(colors.size>50,name+' blank')
      const overflow=await p.evaluate(()=>[...document.querySelectorAll('dialog[open],#modal,#banquet,#modal button')].filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>el.id||el.className))
      assert.deepEqual(overflow,[],name);assert.deepEqual(errors,[])
    }
    async function arrive(i){
      await journal();await tap('#bq-go'+i)
      await p.waitForFunction(()=>document.querySelector('#interact').textContent.includes('饭局'))
      assert.equal(await p.locator('#overlay[open]').count(),0)
      if(mobile)await tap('#interact');else await p.keyboard.press('e')
    }
    async function play(i,j){
      await arrive(i);await tap('#bq-start'+i)
      assert(await p.isDisabled('#bq-eat'));await tap('#bq-hint');await tap('#bq-clear')
      if(i===1){assert.match(await p.innerText('#banquet'),/改啱张纸/);assert.doesNotMatch(await p.innerText('#banquet'),/满分|一百分/)}
      for(const [key,n] of Object.entries(tables[i].sol.at(-1))){
        await tap(`[data-guest=${key}]`);await tap(`[data-chair="${n}"]`)
      }
      assert(await p.isEnabled('#bq-eat'));await shot('seats'+i)
      await tap('#bq-eat')
      if(i===2)assert.match(await p.innerText('#banquet'),/五声椅脚，一声快门/)
      await tap('#bq-shoot'+j);assert.equal(await read('dinner:latest'+i),j)
      assert(await read('dinner:photo'+(2*i+j)));await tap('#bq-save')
    }
    try{
      await p.goto(pathToFileURL(path).href+'#lecture');await ready()
      assert.equal(await p.locator('meta[name="game-version"]').getAttribute('content'),version)
      assert.equal((await p.title()).split(' · ')[0],`MGCollege ${version}`)
      assert(await p.evaluate(()=>!window.audioCtx));assert.equal(await read('med:phys-pace'),-1)
      await tap('#weather');await tap('#envTab2');assert(await p.isChecked('#env-sound'))
      if(!mobile){
        await p.waitForFunction(()=>loops.length===1)
        await p.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'))})
        await p.waitForFunction(()=>audioCtx.state==='suspended')
        await p.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))})
        await p.waitForFunction(()=>audioCtx.state==='running'&&live.size===1)
        const music=p.locator('#env-volume-music')
        await music.fill('0');await p.waitForFunction(()=>!live.size)
        await music.fill('36');await playing(['day','night'])
        await p.locator('#env-volume-effects').fill('42')
        const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('smu:environment:1')).volumes)
        assert.equal(saved.music,.36);assert.equal(saved.effects,.42)
      }
      await close()
      if(!mobile){
        await playing(['day','night']);await tap('#journal');await tap('#journal-med');await playing(['rain','night','day','evening']);await close()
        await tap('#journal');await tap('#playNow');await tap('#free-gym');await playing(['race','chase'])
        await p.keyboard.press('Escape');await playing(['day','night'])
        for(const id of ['rhythm','piano']){
          await tap('#journal');await tap('#playNow');await tap('#free-'+id)
          await p.waitForFunction(()=>!live.size);await close();await playing(['day','night'])
        }
      }
      await journal();await shot('journal');if(!mobile)await playing(['ending','day','evening'])
      await tap('#bq-proof');await tap('#bq-artery');assert(!await read('dinner:proof'))
      await tap('#bq-vein');await tap('#bq-yes');assert(await read('dinner:proof'));await close()
      await hour(22*60+30);await arrive(2);assert.equal(await p.locator('#bq-start2').count(),0);await close()
      await hour(20*60+30);await arrive(2);assert.equal(await p.locator('[id^=bq-start]').count(),2)
      await tap('#bq-start2');await tap('#bq-hint');if(!mobile)await playing(['evening','day','night'])
      await p.keyboard.press('Escape');await tick()
      assert.equal(await read('dinner:latest2'),undefined)
      await play(2,1);assert.equal(await p.locator('[id^=bq-end]').count(),0);await close()
      await hour(18*60);await play(0,0);await close();await play(1,1)
      assert.match(await p.innerText('#modal'),/拼埋先齐/);await tap('#bq-move');await tap('#bq-count')
      await shot('timer');if(mobile)await tap('#bq-skip')
      await p.getByText('六声椅脚，一声快门').waitFor();await shot('ending');await tap('#bq-book')
      if(!mobile){
        const played=await p.evaluate(()=>({cues,loops,live:live.size}))
        for(const id of ['page','meal','photo','seat','chairs','six']){
          const clips=manifest.sfx.filter(s=>s.id===id||s.id===({seat:'chairs',six:'photo'})[id])
          assert(clips.some(clip=>played.cues.some(t=>Math.abs(t-clip.durationSeconds)<.01)),id)
        }
        assert(played.loops.length>=5)
        for(const [id,end] of played.loops)assert(Math.abs(end-manifest.tracks[id].loopEnd/44100)<1/44100)
        assert.equal(played.live,1)
      }
      await close();await tap('#sound')
      await play(0,1);assert.match(await p.innerText('#modal'),/影相嗰个呢/);await close()
      await play(1,0);await close();await play(0,0);await close();await hour(21*60)
      await play(2,0);assert.match(await p.innerText('#modal'),/镜头后的人/);await close()
      await p.reload();await ready();await journal()
      assert(await read('dinner:ending3'));assert.equal(await p.locator('[id^=bq-photo]').count(),6)
      assert.equal(await p.locator('[id^=bq-end]').count(),4);assert.equal(await read('exam'),3)
      await shot('album')
      for(const i of [0,1,2,3]){await tap('#bq-end'+i);await tap('#bq-book')}
      assert.equal(await read('exam:failures'),2);assert.equal(await read('school'),4)
      assert(await p.evaluate(()=>!window.audioCtx));await tap('#bq-photo5');await shot('reopened')
      console.log(width,'offline invitations, proof, overlapping slots, 6 photos, 4 endings, timer, audio and reload OK')
    }catch(error){
      console.error((await p.locator('body').innerText()).slice(-1200),errors,await p.evaluate(()=>({loops,cues,live:live.size})))
      await p.screenshot({path:`${output}/${width}-failure.png`});throw error
    }finally{await p.close()}
  }
}finally{await browser.close()}
