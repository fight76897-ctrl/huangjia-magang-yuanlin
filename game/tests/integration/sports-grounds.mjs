// Capture the actual single-file build without adding test hooks to the game.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'

const out='local/test-output/sports-grounds',html=readFileSync('dist/index.html','utf8')
mkdirSync(out,{recursive:true})
const tail=html.slice(html.lastIndexOf('powerPreference:'))
const hook=tail.match(/([\w$]+)\.setAnimationLoop\((?!null\))([\w$]+)\)/)
const context=tail.match(/\(\{state:([\w$]+),renderer:([\w$]+),scene:([\w$]+),camera:([\w$]+),hero:([\w$]+),world:[\w$]+,clear:[\w$]+,travel:([\w$]+),sites:/)
const prev=tail.match(/\(\([\w$]+-([\w$]+)\)\*\.001,\.001,\.12\)/)?.[1]
assert(hook&&context&&prev)
const refs=['state','renderer','scene','camera','hero','travel'].map((k,i)=>`${k}:${context[i+1]}`)
const offset=html.lastIndexOf(hook[0])
const body=html.slice(0,offset)+`(window.sportQA={${refs},step(){${hook[2]}(${prev}+1000/60)}})`+html.slice(offset+hook[0].length)
const report={sha256:createHash('sha256').update(html).digest('hex'),images:[]}
const views=[
  ['overview',[500,-246],[500,122,-137],[500,0,-252]],
  ['basketball',[451,-249],[451,2.1,-247],[447,1.1,-277]],
  ['road',[500,-241],[500,2.6,-237],[500,1,-268]],
  ['gate',[508,-214],[505,2.1,-209],[512,1.65,-217]],
  ['track',[515,-242],[516,1.9,-242],[510,1.7,-262]],
  ['east',[-317,-551],[-318,2.4,-542],[-322,1.3,-555]]
]
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
  for(const [width,height] of [[1280,720],[390,844]]){
    const page=await browser.newPage({viewport:{width,height},hasTouch:width<500}),errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.route('**/*',r=>r.request().isNavigationRequest()?r.fulfill({body,contentType:'text/html'}):r.abort())
    await page.goto('http://sports.test/#basketball',{timeout:120000})
    await page.waitForFunction(()=>window.sportQA,null,{timeout:120000})
    for(const shot of views){
      const {encoded,top,panels}=await page.evaluate(([name,[x,z],eye,aim])=>{
        const {travel,state,scene,renderer,camera,hero,step}=sportQA
        travel({x,z,yaw:0});Object.assign(state,{quality:3,autoQuality:false,weather:0,hour:10,syncClock:false,mode:'walk',timeScale:0})
        step();step()
        const fence=scene.getObjectByName('Athletics_TrackFence')
        if(!fence)throw Error('Missing track fence')
        fence.geometry.computeBoundingBox()
        hero.root.visible=false
        renderer.setPixelRatio(1);renderer.setSize(innerWidth,innerHeight,false)
        camera.position.set(...eye);camera.fov=name==='overview'?62:60;camera.aspect=innerWidth/innerHeight
        camera.updateProjectionMatrix();camera.lookAt(...aim);renderer.render(scene,camera)
        const gl=renderer.getContext(),p=new Uint8Array(64*64*4)
        gl.readPixels((gl.drawingBufferWidth-64)>>1,(gl.drawingBufferHeight-64)>>1,64,64,gl.RGBA,gl.UNSIGNED_BYTE,p)
        if(gl.getError()||new Set(p).size<10)throw Error('Blank '+name)
        return {encoded:renderer.domElement.toDataURL().split(',')[1],top:fence.geometry.boundingBox.max.y,panels:fence.geometry.index.count/6}
      },shot)
      const image=Buffer.from(encoded,'base64'),png=PNG.sync.read(image),file=`${shot[0]}-${width}.png`
      assert.equal(png.width,width);assert.equal(png.height,height);assert(top>=4&&panels>80)
      writeFileSync(`${out}/${file}`,image);report.images.push({file,top,panels,width,height});console.log(file,top,panels)
    }
    assert.deepEqual(errors,[]);await page.close()
  }
  writeFileSync(`${out}/verification.json`,JSON.stringify(report,null,2))
}finally{await browser.close()}
