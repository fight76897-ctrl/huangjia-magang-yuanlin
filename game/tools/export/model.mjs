import {mkdirSync} from 'node:fs'
import {build} from 'vite'
import {chromium} from 'playwright'
const gateOnly=process.argv.includes('--north-gate')
const destination=gateOnly?'local/test-output/gate-blender':'../local/exports/campus'
mkdirSync(destination,{recursive:true})
const result=await build({configFile:false,build:{write:false,lib:{entry:'tools/export/scene-export.js',formats:['es']},minify:false}})
const js=(Array.isArray(result)?result[0]:result).output.find(o=>o.type==='chunk')
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome'})
try{
  const page=await browser.newPage()
  page.on('pageerror',e=>console.error(e))
  // Avatar textures and GLBs need a valid import.meta.url even when the files are inlined.
  await page.evaluate(async code=>{
    const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
    try{window.Model=await import(url)}finally{URL.revokeObjectURL(url)}
  },js.code)
  const jobs=gateOnly?[['northGateAsset','NorthGate.glb']]:[['rooms','Chunfeng-Rooms.glb'],['rider','Rider.glb'],['save','Shunde-Campus.glb']]
  for(const [action,file] of jobs){
    if(process.argv.includes('--rooms')&&action!=='rooms')continue
    const [download,report]=await Promise.all([
      page.waitForEvent('download',{timeout:90000}),
      page.evaluate(key=>Model[key](),action)
    ])
    await download.saveAs(destination+'/'+file)
    console.log(file,report)
  }
}finally{await browser.close()}
