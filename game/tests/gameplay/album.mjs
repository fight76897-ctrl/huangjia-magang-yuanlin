import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createServer} from 'vite'
import {chromium} from 'playwright'

const fixture=`
import * as T from 'three'
import '/src/presentation/ui/style.css'
import {photography} from '/src/gameplay/photography/photography.js'
import {openAlbum} from '/src/gameplay/photography/album.js'
const renderer=new T.WebGLRenderer({canvas:document.querySelector('canvas')})
renderer.setSize(innerWidth,innerHeight,false)
const scene=new T.Scene(),camera=new T.PerspectiveCamera(54,innerWidth/innerHeight,.075,330)
scene.background=new T.Color(0x12634d)
const hero={root:new T.Group()};scene.add(hero.root);camera.position.set(0,2,4)
const lens=photography({renderer,camera,scene,state:{mode:'walk'},hero})
window.shoot=()=>lens.open('flight')
renderer.setAnimationLoop(()=>lens.render(1/60))
const modal=document.querySelector('#modal')
function panel(id,icon,title,body,back){
  modal.innerHTML='<button id="back">返回</button>'+body
  modal.querySelector('#back').onclick=back
  modal.parentElement.showModal()
}
window.album=()=>openAlbum({panel,cmd:(id,icon,text)=>'<button id="'+id+'">'+text+'</button>',back:()=>{modal.parentElement.close();modal.replaceChildren()}})
`
const server=await createServer({configFile:false,logLevel:'error',cacheDir:'local/temp/album-vite',
  server:{host:'127.0.0.1',port:0,forwardConsole:false,watch:null,hmr:false},
  optimizeDeps:{noDiscovery:true,include:['three','lucide','three/addons/postprocessing/Pass.js']},
  plugins:[{name:'album-fixture',resolveId(id){if(id==='/album-test.js')return id},load(id){if(id==='/album-test.js')return fixture},
    configureServer(dev){dev.middlewares.use('/test-page',(_,res)=>{
      res.setHeader('Content-Type','text/html; charset=utf-8')
      res.end('<!doctype html><meta name="viewport" content="width=device-width"><link rel="icon" href="data:,"><main id="game"><canvas id="scene"></canvas></main><dialog><div id="modal"></div></dialog><script type="module" src="/album-test.js"></script>')
    })}}]})
let browser
try{
  await server.listen()
  browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
  const p=await browser.newPage({viewport:{width:360,height:740},hasTouch:true,isMobile:true})
  p.setDefaultTimeout(10000)
  const errors=[],uploads=[]
  p.on('pageerror',e=>{console.error(e);errors.push(e.message)})
  p.on('console',m=>{if(m.type()==='error')console.error(m.text())})
  p.on('request',r=>{if(r.method()!=='GET')uploads.push(r.url())})
  const click=id=>p.tap('#'+id)
  async function download(id){
    const event=p.waitForEvent('download');await click(id)
    const file=await event
    assert.match(file.suggestedFilename(),/\.jpg$/)
    return readFile(await file.path())
  }
  async function shoot(){
    await p.waitForFunction(()=>typeof window.shoot==='function')
    await p.evaluate(()=>window.shoot());await click('ph-shutter')
    await p.waitForSelector('#ph-review img')
    const long=await p.locator('#ph-review img').evaluate(async img=>{await img.decode();return img.naturalHeight})
    assert.equal(long,1920)
  }
  await p.goto(server.resolvedUrls.local[0]+'test-page')
  await shoot()
  const original=await download('ph-save')
  assert.equal((await p.evaluate(()=>indexedDB.databases())).length,0,'no storage before opt-in')
  await click('ph-album');await p.getByText('已存入本机相册').waitFor()
  assert(await p.isDisabled('#ph-album'))
  await p.reload();await p.waitForFunction(()=>typeof window.album==='function');await p.context().setOffline(true)
  await p.evaluate(()=>album())
  const tile=p.locator('.album-grid button')
  assert.equal(await tile.count(),1);await tile.tap()
  assert.deepEqual(await download('albumDownload'),original)
  await click('albumDelete');await click('albumCancel');await click('back');await tile.tap()
  await click('albumDelete');await click('albumConfirm');await p.getByText('本机相册暂无照片').waitFor()
  await click('back');await p.evaluate(()=>album());assert.equal(await tile.count(),0)
  await click('back')
  await p.evaluate(()=>Object.defineProperty(window,'indexedDB',{get(){throw new DOMException('Denied','SecurityError')}})&&true)
  await shoot();await click('ph-album');await p.getByText(/本机相册不可用/).waitFor()
  assert((await download('ph-save')).length>1000)
  await click('ph-back');await click('close');await p.evaluate(()=>album())
  await p.getByText(/无法读取本机相册/).waitFor()
  assert.deepEqual(errors,[]);assert.deepEqual(uploads,[])
  console.log('Album passed: opt-in, reload, identical offline HD JPEG, cancel/delete, denied storage and direct download')
}finally{await browser?.close();await server.close()}
