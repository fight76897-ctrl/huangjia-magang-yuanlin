import assert from 'node:assert/strict'
import {isDeepStrictEqual} from 'node:util'
import {readFileSync,writeFileSync} from 'node:fs'
import {createServer} from 'vite'
import {chromium} from 'playwright'

const fixture=new URL('./interior-snapshot.json',import.meta.url)
const record=process.argv.includes('--record')
const expected=record?null:JSON.parse(readFileSync(fixture,'utf8'))
const server=await createServer({configFile:false,appType:'custom',logLevel:'error',cacheDir:'node_modules/.vite-interior-snapshot',
  optimizeDeps:{entries:['src/world/interiors/interior.js'],include:['three']},
  server:{host:'127.0.0.1',port:0,hmr:false,open:false,watch:null}})
let browser
try{
  await server.listen()
  browser=await chromium.launch({channel:process.env.BROWSER||'chrome'})
  const page=await browser.newPage(),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
  await page.route('**/room-snapshot',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body>'}))
  await page.goto(server.resolvedUrls.local[0]+'room-snapshot')
  const floors=await page.evaluate(async()=>{
    const {sites,danceRoom,teachingFloor}=await import('/src/world/map/places.js')
    const {autumnWings,springWings}=await import('/src/world/map/layout.js')
    const {interior,roomNames}=await import('/src/world/interiors/interior.js')
    const floors=[]
    for(const site of sites){
      const {id,block}=site,academic=[...springWings,...autumnWings,33,34].includes(id)
      const levels=Math.max(block?.levels||1,academic?2:1,...roomNames(site).map(name=>teachingFloor(name)||1),
        ({1:4,14:3,24:2,34:4,41:2})[id]||1)
      for(let floor=1;floor<=levels;floor++){
        const names=['',...roomNames(site,floor)]
        // Include rooms reached through other rooms, and the stale dance-room redirects.
        if(site.type==='dorm')names.push('卫浴')
        if(academic)names.push(danceRoom)
        if(id===1&&floor===2)for(let i=1;i<=7;i++)names.push(`研讨室 ${i}`)
        floors.push({id,site:site.name,floor,names})
      }
    }
    window.inspectFloor=({id,floor,names})=>names.map(room=>{
      const site=sites[id],h=interior(site,room,floor)
      try{
        if(h.site!==site||typeof h.tick!=='function'||typeof h.dispose!=='function')throw Error('Invalid room contract')
        let meshes=0,instances=0
        h.scene.traverse(o=>{if(o.isMesh)meshes++;if(o.isInstancedMesh)instances+=o.count})
        const {width,depth,ceiling,spawnZ,guidePos,shop,surface,doors,seats,locations}=h
        for(const p of [...doors,...seats,...locations]){
          if(!Number.isFinite(p.x)||!Number.isFinite(p.z))throw Error(`Invalid coordinates: ${id}/${floor}/${room}`)
        }
        // Exclude runtime callbacks and Three.js object identities, not positional data.
        const layout={meshes,instances,width,depth,ceiling,spawnZ,guidePos,shop,surface,card:h.card?.name,
          controls:h.controls.map(c=>c.id),windows:h.windows.length,people:h.commercePeople?.length,
          doors:doors.map(({gallery,...p})=>gallery?{...p,gallery:gallery.id}:p),seats,locations}
        return {fields:Object.keys(h),name:h.room,level:h.floor,layout:JSON.stringify(layout)}
      }finally{h.dispose()}
    })
    return floors
  })
  const layouts=[],index=new Map(),cases=[],points=[],pointIndex=new Map()
  function intern(list){
    const raw=JSON.stringify(list)
    if(!pointIndex.has(raw)){pointIndex.set(raw,points.length);points.push(list)}
    return pointIndex.get(raw)
  }
  function expand(data,i){
    const l=data.layouts[i]
    return {...l,doors:data.points[l.doors],seats:data.points[l.seats],locations:data.points[l.locations]}
  }
  let fields,changed=0
  for(const floor of floors){
    const rows=await page.evaluate(f=>window.inspectFloor(f),floor)
    for(const [i,row] of rows.entries()){
      const key=[floor.id,floor.site,floor.floor,floor.names[i],row.level,row.name]
      fields??=row.fields
      assert.deepEqual(row.fields,fields,key.join('/'))
      // Repeated room layouts share a record; every input and resolved destination stays explicit.
      if(!index.has(row.layout)){
        const layout=JSON.parse(row.layout)
        for(const key of ['doors','seats','locations'])layout[key]=intern(layout[key])
        index.set(row.layout,layouts.length);layouts.push(layout)
      }
      const item=[...key,index.get(row.layout)]
      if(expected){
        const baseline=expected.cases[cases.length]
        assert.deepEqual(key,baseline?.slice(0,-1),'Room list or routing: '+key.join('/'))
        const actual=expand({layouts,points},item.at(-1)),old=expand(expected,baseline.at(-1))
        const changes=[...new Set([...Object.keys(old),...Object.keys(actual)])].filter(k=>!isDeepStrictEqual(old[k],actual[k]))
        if(changes.length){changed++;console.log('DIFF '+JSON.stringify({key,changes}))}
      }
      cases.push(item)
    }
  }
  assert.deepEqual(errors,[])
  const snapshot={fields,cases,layouts,points}
  if(record){
    const lines=items=>items.map(v=>JSON.stringify(v)).join(',\n')
    writeFileSync(fixture,`{\n"fields":${JSON.stringify(fields)},\n"cases":[\n${lines(cases)}\n],\n"layouts":[\n${lines(layouts)}\n],\n"points":[\n${lines(points)}\n]\n}\n`,{flag:'wx'})
  }else{
    assert.equal(changed,0,`Changed room layouts: ${changed}`)
    assert.deepEqual(snapshot,expected)
  }
  console.log(record?'Recorded':'Matched',{sites:new Set(floors.map(f=>f.id)).size,floors:floors.length,cases:cases.length,layouts:layouts.length})
}finally{await browser?.close();await server.close()}
