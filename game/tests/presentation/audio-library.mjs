import {readFileSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {checkBudgets} from '../../scripts/build-audio.mjs'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {pathToFileURL} from 'node:url'

const root='src/presentation/audio/',read=f=>readFileSync(root+f,'utf8')
const credits=read('CREDITS.md'),html=readFileSync('dist/index.html'),all=[]
let bytes=0
for(const name of ['audio','special']){
  const m=JSON.parse(read(name+'.json'))
  for(const clip of [...m.tracks,...m.sfx]){
    const data=readFileSync(root+clip.file)
    assert.equal(createHash('sha256').update(data).digest('hex'),clip.fileSha256)
    assert(credits.includes('`'+clip.file+'`')&&credits.includes(clip.author),clip.file)
    if(name!=='special')assert(['CC0','CC BY 4.0'].includes(clip.license)&&clip.verified&&credits.includes(clip.url)&&clip.truePeakDBTP<=-1)
    assert(html.includes(data.toString('base64')),clip.file)
    assert(clip.loopStart>=0&&clip.loopEnd>clip.loopStart&&Math.abs(clip.loopEnd/m.sampleRate-clip.durationSeconds)<1e-5)
    bytes+=data.length;all.push(clip)
  }
}
checkBudgets(bytes,html.length)
for(const dir of ['fx','special','music'])for(const file of readdirSync(root+dir))assert(all.find(c=>c.file===dir+'/'+file))
for(const dir of ['mp3','sfx'])for(const file of readdirSync(root+dir))if(file!=='04_oars.mp3')assert(!html.includes(readFileSync(root+dir+'/'+file).toString('base64')))
console.log('Credited and embedded',all.length,'files',bytes,'bytes')
const server=await createServer({configFile:false,logLevel:'error',cacheDir:'local/temp/phase3/listen-cache',server:{host:'127.0.0.1',port:0,hmr:false}})
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio','--enable-unsafe-swiftshader']})
try{
  await server.listen()
  const p=await browser.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message))
  await p.goto(server.resolvedUrls.local[0]+'tools/audio/')
  await p.waitForSelector('article button:enabled')
  assert.equal(await p.locator('article').count(),8)
  await p.locator('article button:enabled').first().click()
  await p.waitForFunction(()=>[...document.querySelectorAll('audio')].some(a=>!a.paused&&a.currentTime>1))
  await p.screenshot({path:'local/test-output/phase3-library/02-listen.jpg',quality:79})
  await p.goto(pathToFileURL('dist/index.html').href+'#north');await p.waitForSelector('#load[hidden]',{state:'attached',timeout:75000})
  await p.keyboard.press('Escape');await p.click('#creditsSound');await p.waitForSelector('.audioCredits')
  const names=await p.innerText('.audioCredits');for(const item of all)assert(names.includes(item.file.split('/').at(-1)))
  await p.screenshot({path:'local/test-output/phase3-library/02-credits.jpg',quality:73})
  assert.deepEqual(errors,[])
}finally{await browser.close();await server.close()}
