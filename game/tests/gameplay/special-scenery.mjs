// Serve the campus and the round's independent simulation modules only.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'

const out='local/test-output/special-scenery',entry='/scenery-probe.js'
mkdirSync(out,{recursive:true})
const probe={name:'scenery-campus',enforce:'pre',configureServer(server){
  server.middlewares.use('/scenery-probe.html',(_,res)=>{
    res.setHeader('Content-Type','text/html;charset=utf-8')
    res.end(`<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><link rel=icon href='data:,'><style>body{margin:0}canvas{display:block}</style><canvas id=scene></canvas><script type=module src='${entry}'></script>`)
  })
},transform(code,id){
  if(!id.endsWith('/src/shared/utils/draw.js'))return
  // Preserve the creator of each untagged solid before subdivision duplicates
  // triangle references across octree leaves. No collision tags are changed.
  const result=code.replace('function tag(m){',`function tag(m){
    if(structure==null&&prop==null){
      const caller=new Error().stack.split('\\n').find(s=>s.includes('/src/')&&!s.includes('/shared/utils/draw.js'))
      m.userData.qaSource={zone,caller:caller?.slice(caller.indexOf('/src/')+1).replace(/\\?.*?(?=:\\d+:\\d+)/,'').replace(/\\)$/,'')}
    }`)
    .replace('first=end',`if(m.userData.structure==null){
        const source={first,...m.userData.qaSource}
        for(let i=first;i<end;i++)this.triangles[i].qaSource=source
      }
      first=end`)
  if(!result.includes('this.triangles[i].qaSource')||!result.includes('m.userData.qaSource='))throw Error('draw.js probe anchors changed')
  return result
},resolveId:id=>id===entry?id:null,load:id=>id===entry?`
  import * as T from 'three'
  import {Capsule} from 'three/addons/math/Capsule.js'
  import {kit} from '/src/shared/utils/draw.js'
  import {architecture} from '/src/world/buildings/architecture.js'
  import {buildRooftops} from '/src/world/interiors/rooftop.js'
  import {buildExercise} from '/src/gameplay/sports/exercise.js'
  import {garden} from '/src/world/vegetation/garden.js'
  import {streets} from '/src/world/roads/streets.js'
  import {rowingBoat} from '/src/vehicles/boat/boat.js'
  import {ground,walkable,galleryWalks,footprints,insideBlock} from '/src/world/map/layout.js'
  import {parkingView} from '/src/world/roads/north-parking.js'
  import {atmosphere} from '/src/presentation/lighting/sky.js'
  import {student} from '/src/actors/player/people.js'
  import {playerCar} from '/src/vehicles/car/player-car.js'
  import {boardScooter} from '/src/vehicles/scooter/board-scooter.js'
  import {prepareFleet,parking} from '/src/vehicles/traffic/rides.js'
  import {debris} from '/src/gameplay/demolition/effects.js'
  import {structures} from '/src/gameplay/demolition/structures.js'
  import {scenery} from '/src/gameplay/demolition/scenery.js'
  import {projectiles} from '/src/gameplay/demolition/projectiles.js'
  window.modules={T,Capsule,kit,architecture,buildRooftops,buildExercise,garden,streets,rowingBoat,ground,walkable,
    galleryWalks,footprints,insideBlock,parkingView,atmosphere,student,playerCar,boardScooter,prepareFleet,parking,
    debris,structures,scenery,projectiles}
`:null}
const server=await createServer({configFile:false,appType:'custom',cacheDir:out+'/vite',publicDir:false,plugins:[probe],logLevel:'error',
  optimizeDeps:{noDiscovery:true,include:['three','lucide','cannon-es']},
  server:{host:'127.0.0.1',port:0,hmr:false,preTransformRequests:false,watch:null,forwardConsole:false}})

async function setup(small){
  const {T,Capsule,kit,architecture,buildRooftops,buildExercise,garden,streets,rowingBoat,ground,walkable,
    galleryWalks,footprints,insideBlock,parkingView,atmosphere,student,playerCar,boardScooter,prepareFleet,parking,
    debris,structures,scenery,projectiles}=modules
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(54,innerWidth/innerHeight,.075,330)
  const renderer=new T.WebGLRenderer({canvas:document.querySelector('#scene'),antialias:!small,preserveDrawingBuffer:true})
  renderer.setSize(innerWidth,innerHeight)
  const sky=atmosphere(scene,small),k=prepareFleet(kit(scene)),registered=new Set(),register=k.scenery
  k.scenery=kind=>{const id=register(kind);if(id)registered.add(id);return id}
  await architecture(k);buildRooftops(k);buildExercise(k)
  const trees=garden(k);rowingBoat(scene,k);k.placements.push(...streets(k))
  const world=k.finish(),hero=student(scene,0xfffbef,0x22475b,true),pos=hero.root.position
  playerCar(hero);boardScooter(hero);hero.root.visible=false;pos.set(parkingView.point[0],0,parkingView.point[1])
  const saved=[['car',218,-62,.31],['board',200,-62,0],['bike',236,-62,0],['scooter',254,-62,0],['panzer',220,-84.8,0]]
  localStorage.setItem('smu:parking:2',JSON.stringify(saved));localStorage.setItem('smu:commerce:v1','{"balance":823}')
  const storage=()=>JSON.stringify(Object.entries(localStorage).sort()),before=storage(),writes=[]
  for(const method of ['setItem','removeItem','clear']){
    const fn=Storage.prototype[method]
    Storage.prototype[method]=function(...args){writes.push([method,args[0]]);return fn.apply(this,args)}
  }
  // Capture the unwrapped implementation before parking installs fleet contacts.
  const nativeCapsule=world.capsuleIntersect
  const garage=parking(scene,hero.root,world),group=new T.Group();scene.add(group)
  const inventory=()=>JSON.stringify([...garage.fleet.values()].map(({id,x,y,z,yaw,mode,color})=>[id,x,y,z,yaw,mode,color]))
  const originalFleet=inventory(),effects=debris(group,small),map=structures(scene,world,effects)
  const props=scenery(scene,map,effects,garage,group),muzzle=new T.Object3D(),events=[]
  const weapon={kind:'dart',power:1,speed:96,color:0x83f6ff,tail:4.5,width:.68}
  const flight=projectiles(group,map,trees,q=>{
    const prop=props.breakAt(q.id,q.end,pos)
    if(!prop)map.strike(q.id,q.end,q.power)
    events.push({id:q.id,p:q.end.toArray(),prop})
  },undefined,props)
  const faces=new Map(),unique=new Set(),untagged=new Map(),regions=new Map(),orphanIds=new Set()
  let references=0,untaggedCount=0
  function walk(node){
    for(const t of node.triangles){
      references++
      if(unique.has(t))continue
      unique.add(t)
      const id=t.structure
      if(id==null){
        untaggedCount++
        const {caller='unknown',zone='',first}=t.qaSource??{},key=caller+' '+zone
        if(!untagged.has(key))untagged.set(key,{caller,zone,objects:new Map(),triangles:0})
        const row=untagged.get(key)
        if(!row.objects.has(first))row.objects.set(first,new T.Box3())
        row.objects.get(first).expandByPoint(t.a).expandByPoint(t.b).expandByPoint(t.c);row.triangles++
        const p=t.getMidpoint(new T.Vector3()),tile=[Math.floor(p.x/100)*100,Math.floor(p.z/100)*100].join(',')
        regions.set(tile,(regions.get(tile)??0)+1)
        continue
      }
      if(!Array.isArray(id)&&!map.parts.has(id)&&!props.items.has(id))orphanIds.add(id)
      if(typeof id!=='string'||!id.startsWith('prop:')&&!id.startsWith('gallery:'))continue
      if(!faces.has(id))faces.set(id,new Set())
      faces.get(id).add(t)
    }
    for(const child of node.subTrees)walk(child)
  }
  walk(world);scene.updateMatrixWorld(true)
  const round=v=>v.toArray().map(n=>+n.toFixed(3))
  const bySource=[...untagged.values()].map(({caller,zone,objects,triangles})=>({caller,zone,triangles,solids:objects.size,
    samples:[...objects.values()].slice(0,5).map(box=>({center:round(box.getCenter(new T.Vector3())),size:round(box.getSize(new T.Vector3()))}))
  })).sort((a,b)=>b.triangles-a.triangles)
  const collisionAudit={references,uniqueTriangles:unique.size,untaggedTriangles:untaggedCount,untaggedSolids:bySource.reduce((n,s)=>n+s.solids,0),
    regions100XZ:Object.fromEntries([...regions].sort((a,b)=>b[1]-a[1])),orphanIds:[...orphanIds],bySource}
  unique.clear();untagged.clear()
  const failures=[],check=(ok,id,message)=>{if(!ok)failures.push({id,message})}
  check(collisionAudit.untaggedSolids===0,'collisionAudit',`${collisionAudit.untaggedSolids} untagged solids, see collisionAudit.bySource`)
  check(collisionAudit.orphanIds.length===0,'collisionAudit','orphan collision IDs '+collisionAudit.orphanIds.join(', '))
  const tick=(n=1)=>{for(let i=0;i<n;i++){map.update(1/30);flight.update(1/30);effects.update(1/30,camera)}}
  const reset=()=>{flight.reset();props.reset(pos);map.reset();effects.reset();events.length=0}
  const render=()=>{camera.updateMatrixWorld();sky(12,camera.position,0,{season:1,quality:1,hour:11},0);renderer.render(scene,camera)}
  function fire(ray,id){
    const start=events.length
    muzzle.position.copy(ray.origin)
    if(!flight.launch(ray,muzzle,weapon))throw Error('projectile pool unavailable')
    for(let i=0;i<75&&events.length===start;i++)tick()
    const hit=events[start]
    check(events.length===start+1&&hit?.id===id,id,'actual flight hit '+JSON.stringify(hit??null))
    return hit
  }
  const matrix=new T.Matrix4()
  function bounds(id){
    const box=new T.Box3()
    for(const {mesh,index,panel,start,end} of props.items.get(id)??[]){
      if(panel!=null||start!=null){
        const g=mesh.geometry,lo=start??panel*6,hi=end??lo+6,p=new T.Vector3()
        for(let j=lo;j<hi;j++)box.expandByPoint(p.fromBufferAttribute(g.attributes.position,g.index.getX(j)).applyMatrix4(mesh.matrixWorld))
        continue
      }
      if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox()
      if(index!=null){mesh.getMatrixAt(index,matrix);matrix.premultiply(mesh.matrixWorld)}else matrix.copy(mesh.matrixWorld)
      box.union(mesh.geometry.boundingBox.clone().applyMatrix4(matrix))
    }
    return box
  }
  function aim(id,center,nx,nz,d){
    const x=center.x+nx*d,z=center.z+nz*d,y=ground(x,z)+1.62
    if(!walkable(x,z)||footprints.some(f=>!f.link&&insideBlock(f,x,z)))return
    const origin=new T.Vector3(x,y,z),direction=center.clone().sub(origin).normalize()
    if(direction.y<Math.sin(-.35)||direction.y>Math.sin(.78))return
    const ray=new T.Ray(origin,direction),hit=flight.trace(ray,true)
    if(hit.id!==id||hit.length<3.2)return
    return {id,ray,hit}
  }
  function fromPart(id){
    // Probe an actual world face first, then use the visual bounds for non-solid objects.
    const candidates=[]
    for(const t of faces.get(id)??[]){
      const p=t.getMidpoint(new T.Vector3()),normal=t.getNormal(new T.Vector3())
      if(Math.abs(normal.y)>.5||p.y<.08)continue
      candidates.push({p,normal,area:t.getArea()})
    }
    candidates.sort((a,b)=>b.area-a.area)
    for(const {p,normal} of candidates.slice(0,20))for(const d of [8,5,12,17]){
      const result=aim(id,p,normal.x,normal.z,d)
      if(result)return result
    }
    const box=bounds(id)
    if(box.isEmpty())return
    const center=box.getCenter(new T.Vector3())
    for(let i=0;i<12;i++)for(const d of [8,14,5]){
      const a=i*Math.PI/6,result=aim(id,center,Math.sin(a),Math.cos(a),d)
      if(result)return result
    }
  }
  function fromGallery(g){
    const id='gallery:'+g.id,spans=g.points.slice(1).map(([u,v],i)=>{
      const [x,z]=g.points[i],dx=u-x,dz=v-z
      return {x,z,dx,dz,length:Math.hypot(dx,dz)}
    }).sort((a,b)=>b.length-a.length)
    for(const {x,z,dx,dz,length} of spans)for(const t of [.5,.33,.66])for(const side of [1,-1]){
      for(const d of [14,9,6,19])for(const y of [3.94,4.62,7.52]){
        const result=aim(id,new T.Vector3(x+dx*t,y,z+dz*t),-dz*side/length,dx*side/length,d)
        if(result)return result
      }
    }
    return fromPart(id)
  }
  const describe=({id,ray,hit})=>({id,origin:ray.origin.toArray(),direction:ray.direction.toArray(),target:hit.point.toArray(),triangles:faces.get(id)?.size??0})
  function collision({ray,id}){
    const tri=map.collision.rayIntersect(ray)
    if(!tri||tri.triangle.structure!==id)return null
    const normal=tri.triangle.getNormal(new T.Vector3()),a=tri.position.clone().addScaledVector(normal,.045)
    const capsule=new Capsule(a,a.clone().addScaledVector(normal,.045),.105)
    const near=[];map.collision.getCapsuleTriangles(capsule,near)
    const contacts=near.filter(t=>map.collision.triangleCapsuleIntersect(capsule,t))
    return {capsule,triangle:tri.triangle,isolated:contacts.every(t=>t.structure===id)}
  }
  function inspect(target,probe){
    const {ray,id}=target
    return {flight:flight.trace(ray,true).id===id,ray:map.collision.rayIntersect(ray)?.triangle?.structure===id,
      face:probe?!!map.collision.triangleCapsuleIntersect(probe.capsule,probe.triangle):null,
      baseWorld:probe?!!world.capsuleIntersect(probe.capsule):null,
      nativeRound:probe?!!nativeCapsule.call(map.collision,probe.capsule):null,
      capsule:probe?!!map.collision.capsuleIntersect(probe.capsule):null}
  }
  function verify(record,probe){
    const {id,before,after,restored}=record
    check(before.flight&&!after.flight&&restored.flight,id,'projectile collision did not clear and restore')
    if(probe){
      check(before.ray&&!after.ray&&restored.ray,id,'ray collision did not clear and restore')
      check(before.face&&!after.face&&restored.face,id,'individual triangle still collides')
      const {start,end,radius}=probe.capsule
      record.capsuleProbe={start:start.toArray(),end:end.toArray(),radius,isolated:probe.isolated}
      if(probe.isolated){
        check(before.baseWorld&&after.baseWorld&&restored.baseWorld,id,'base world was changed')
        check(before.nativeRound&&!after.nativeRound&&restored.nativeRound,id,'isolated round octree still blocked after removal')
        check(before.capsule&&!after.capsule&&restored.capsule,id,'round capsule still blocked after removal')
      }
    }
  }
  const kinds={},missing=[],unregistered=[]
  for(const id of new Set([...registered,...props.items.keys(),...faces.keys()].filter(id=>id.startsWith('prop:')))){
    const kind=id.split(':')[1]
    const row=kinds[kind]??={registered:0,visual:0,solid:0,panels:0,ranges:0}
    if(registered.has(id))row.registered++
    if(props.items.has(id))row.visual++;else missing.push(id)
    if(faces.has(id))row.solid++
    if(props.items.get(id)?.some(it=>it.panel!=null))row.panels++
    for(const {mesh,start,end} of props.items.get(id)??[])if(start!=null){
      row.ranges++
      check(start>=0&&end>start&&end<=mesh.geometry.index?.count&&!(start%3)&&!(end%3),id,'invalid propRanges limits')
    }
    if(!registered.has(id))unregistered.push(id)
  }
  check(galleryWalks.length===7,'galleryWalks','expected seven teaching galleries')
  check(!missing.length,'props','missing graphics '+missing.slice(0,12).join(','))
  const required=['bench','lamp','rail','sign','track','court','wall','boat','lifering','bollard','floodlight','mast','hoop','goal','net',
    'bed','sapling','rock','pillar','arch','plaque','parkSign','bar','willow','wish','hedge','parcel','pickup','bin','hydrant','parkingSign','parkingLamp']
  const types=[...new Set([...required,...Object.keys(kinds)])].map(kind=>({kind,variant:kinds[kind]?.solid?'physical':'bounds'}))
  for(const kind of required)if(!['boat','parkSign'].includes(kind))check(kinds[kind]?.solid>0,kind,'missing physical collision faces')
  for(const kind of ['bed','sapling','rock','arch','willow','hedge'])check(kinds[kind]?.ranges>0,kind,'missing propRanges')
  for(const [kind,row] of Object.entries(kinds)){
    if(row.solid&&row.visual>row.solid)types.push({kind,variant:'bounds'})
    if(row.ranges)types.push({kind,variant:'range'})
  }
  const galleries=galleryWalks.map(g=>g.id)
  const persisted=()=>storage()===before&&!writes.length&&inventory()===originalFleet
  window.qa={T,world,map,props,group,garage,scene,camera,renderer,small,pos,effects,flight,check,failures,events,tick,reset,render,
    faces,aim,bounds,fromGallery,fromPart,describe,collision,inspect,verify,fire,persisted,writes,matrix}
  return {kinds,missing,unregistered,galleries,types,collisionAudit,cars:props.cars.length,structures:map.parts.size,trees:trees.length}
}

function galleryCase({number,stage,photo}){
  const {T,map,scene,camera,small,check,reset,render,fromGallery,collision,describe,fire,inspect,verify,tick,events}=qa
  const id='gallery:'+number
  if(stage==='before'){
    reset()
    const g=modules.galleryWalks.find(row=>row.id===number),target=fromGallery(g)
    const parts=map.parts.get(id)??[]
    check(parts.length>0,id,'no registered render parts')
    check(!!target,id,'no clear ground-level shot at gallery')
    if(!target)return null
    const probe=collision(target),record={...describe(target),parts:parts.length,before:inspect(target,probe)}
    check(!!probe&&probe.isolated,id,'missing isolated physical collision probe')
    const originals=parts.map(mesh=>({mesh,visible:mesh.visible,material:mesh.material,matrix:mesh.matrix.clone(),auto:mesh.matrixAutoUpdate}))
    qa.current={target,probe,record,originals}
    const focus=target.hit.point.clone().setY(4.15)
    camera.position.copy(target.ray.origin);camera.position.y=6.3
    if(photo){
      const direction=new T.Vector3().subVectors(camera.position,focus).setY(0).normalize()
      camera.position.copy(focus).addScaledVector(direction,small?26:17);camera.position.y=7.4
      camera.position.x+=small?1.2:2.6
      camera.fov=small?66:54;camera.updateProjectionMatrix();camera.lookAt(focus);render()
    }
    return record
  }
  const {target,probe,record,originals}=qa.current
  if(stage==='falling'){
    fire(target.ray,id)
    const b=map.damage.get(id)
    check(!!b,id,'first flight did not damage the gallery')
    if(!b)return null
    qa.current.b=b;record.limit=b.limit
    check(b.limit>=4&&b.limit<=6&&b.hits===1,id,'invalid first hit or damage threshold')
    for(let i=1;i<b.limit;i++){
      check(!map.falling.has(b)&&!map.fallen.has(id)&&b.hits===i,id,'wrong pre-collapse hit '+i)
      fire(target.ray,id)
    }
    record.actualHits=events.filter(e=>e.id===id).length
    check(map.damage.size===1&&map.falling.has(b)&&b.hits===b.limit&&record.actualHits===b.limit,id,'wrong collapse trigger')
    tick(36)
    record.panels=b.sections?.group.getObjectByName('Falling span sections')?.count??0
    check(record.panels>2&&b.saved.some(s=>!s.mesh.matrix.equals(s.matrix)),id,'missing moving span pieces')
  }else if(stage==='fallen'){
    tick(75)
    const {b}=qa.current
    record.bursts=b.burst;record.after=inspect(target,probe)
    check(map.fallen.has(id)&&!map.falling.size&&!b.sections&&b.burst===4,id,'unfinished collapse')
    check(originals.every(({mesh})=>!mesh.visible)&&!scene.getObjectByName('Fractured gallery'),id,'gallery visuals remained')
  }else{
    reset();record.restored=inspect(target,probe)
    check(originals.every(({mesh,material,visible,matrix,auto})=>mesh.material===material&&mesh.visible===visible&&mesh.matrix.equals(matrix)&&mesh.matrixAutoUpdate===auto),id,'original mesh state not restored')
    check(!map.damage.size&&!map.fallen.size&&!map.falling.size,id,'damage leaked across restart')
    verify(record,probe)
  }
  if(photo)render()
  return record
}

async function run(browser,small,report){
  const label=small?'touch':'desktop',viewport=small?{width:390,height:844}:{width:1120,height:700}
  const page=await browser.newPage({viewport,hasTouch:small,isMobile:small})
  const row={label,viewport,galleries:[],props:[],photos:{},errors:[],failures:[]}
  report.push(row)
  if(!small)await page.addInitScript(()=>Object.defineProperty(navigator,'maxTouchPoints',{value:0}))
  page.on('pageerror',error=>{row.errors.push(error.message);console.error(error.message)})
  page.on('console',m=>{if(m.type()==='error'){row.errors.push(m.text().slice(0,500));console.error(m.text().slice(0,500))}})
  page.on('response',r=>{if(r.status()>=400)console.error(r.status(),r.url())})
  const attempt=async(id,fn)=>{
    try{return await fn()}catch(e){row.errors.push(id+' '+e.message);console.error(id,e.message)}
  }
  try{
    await page.goto(server.resolvedUrls.local[0]+'scenery-probe.html',{timeout:90000})
    assert(await page.evaluate(()=>!!window.modules),row.errors.join('\n')||'probe failed to load')
    row.inventory=await page.evaluate(setup,small)
    const {kinds,collisionAudit}=row.inventory
    console.log(label,Object.keys(kinds).length,'kinds',collisionAudit.untaggedTriangles,'untagged faces',collisionAudit.untaggedSolids,'untagged solids',collisionAudit.orphanIds.length,'orphan IDs')
    for(const number of row.inventory.galleries)await attempt(number,async()=>{
      const photo=number===1580039814
      let initial,record
      for(const stage of ['before','falling','fallen','restored']){
        record=await page.evaluate(galleryCase,{number,stage,photo})
        if(!record)break
        if(!photo)continue
        const file=`${label}-gallery-${number}-${stage}.png`
        const image=PNG.sync.read(await page.screenshot({path:`${out}/${file}`})),colors=new Set()
        let changed=0
        for(let i=0;i<image.data.length;i+=4){
          if(i%124===0)colors.add(image.data.readUInt32BE(i))
          if(initial&&image.data.readUInt32BE(i)!==initial.readUInt32BE(i))changed++
        }
        initial??=image.data
        row.photos[stage]={file,colors:colors.size,changed}
        if(colors.size<100||(['falling','fallen'].includes(stage)&&changed<500))row.failures.push({id:number,message:'blank or static '+stage})
        if(stage==='restored'&&changed>image.width*image.height*.001)row.failures.push({id:number,message:'restored pixels differ from original'})
      }
      row.galleries.push(record??{id:'gallery:'+number,failed:true})
    })
    for(const item of row.inventory.types)await attempt(item.kind,async()=>row.props.push(await page.evaluate(propCase,item)))
    row.parking=await attempt('parking',()=>page.evaluate(garageCase))
    row.failures.push(...await page.evaluate(()=>{
      const {flight,map,effects,garage,renderer,failures}=qa
      flight.dispose();map.reset();effects.dispose();garage.dispose();renderer.dispose()
      return failures
    }))
    console.log(label,'galleries',row.galleries.map(g=>[g.id,g.actualHits,g.panels]),'props',row.props.map(p=>p.id??p.kind),'parking',row.parking,'failures',row.failures)
  }catch(e){row.errors.push(e.message);console.error(e.message)}
  finally{await page.close()}
}

function propCase({kind,variant}){
  const {T,map,props,pos,check,reset,fromPart,describe,inspect,verify,collision,fire,matrix,faces,bounds}=qa
  reset()
  const all=[...props.items.keys()].filter(id=>id.startsWith(`prop:${kind}:`))
  const ids=all.filter(id=>variant==='range'?props.items.get(id).some(p=>p.start!=null):variant==='bounds'?!faces.has(id):faces.has(id))
  if(variant==='range')ids.reverse()
  check(ids.length>0,kind,'missing prop type '+variant)
  let target
  for(const id of ids){
    const shot=fromPart(id)
    if(!shot)continue
    target=shot
    if(collision(shot)?.isolated)break
    if(!faces.has(id))break
  }
  check(!!target,kind,'no accessible '+variant+' hit among '+ids.length+' props')
  if(!target)return {kind,variant,samples:ids.slice(0,5).map(id=>({id,center:bounds(id).getCenter(new T.Vector3()).toArray()}))}
  const {id,ray}=target,parts=props.items.get(id),probe=collision(target)
  const record={kind,variant:faces.has(id)?variant:'bounds',...describe(target),before:inspect(target,probe),isolated:probe?.isolated,
    slots:parts.filter(p=>p.index!=null).length,panels:parts.filter(p=>p.panel!=null).length,
    ranges:parts.filter(p=>p.start!=null).map(({mesh,start,end})=>({mesh:mesh.name,start,end})),
    meshes:parts.filter(p=>p.index==null&&p.panel==null&&p.start==null).length}
  if(['court','track'].includes(kind))check(record.panels===1,id,'missing wire panel index range')
  if(faces.has(id))check(!!probe&&probe.isolated,id,'missing isolated collision probe')
  function read({mesh,index,panel,start,end}){
    if(index!=null){mesh.getMatrixAt(index,matrix);return matrix.toArray()}
    if(start!=null)return mesh.geometry.index.array.slice(start,end)
    if(panel!=null)return Array.from(mesh.geometry.index.array.subarray(panel*6,panel*6+6))
    return [Number(mesh.visible)]
  }
  const snapshot=rows=>rows.map(read),unchanged=(rows,original)=>rows.every((row,i)=>{
    const current=read(row)
    return current.length===original[i].length&&current.every((value,j)=>value===original[i][j])
  })
  const originals=snapshot(parts),others=[]
  for(const {mesh,panel,start,end} of parts){
    if(start!=null){
      const ranges=mesh.userData.propRanges
      const before=ranges.findLast(r=>r.id!==id&&r.end<=start),after=ranges.find(r=>r.id!==id&&r.start>=end)
      for(const other of [before,after])if(other)others.push({mesh,...other})
      continue
    }
    const keys=panel!=null?mesh.userData.panels:mesh.userData.propIds
    const j=keys?.findIndex(other=>other&&other!==id)
    if(j>=0)others.push(panel!=null?{mesh,panel:j}:{mesh,index:j})
  }
  const adjacent=snapshot(others),zero=new T.Matrix4().makeScale(0,0,0).toArray()
  const hit=fire(ray,id);record.after=inspect(target,probe)
  check(hit?.prop&&map.fallen.has(id)&&props.broken.has(id)&&map.damage.size===0,id,'breakAt did not consume prop hit')
  check(parts.every((part,i)=>{
    const current=read(part)
    return originals[i].some(v=>v!==0)&&current.every((value,j)=>value===(part.index!=null?zero[j]:0))
  }),id,'hit did not hide every render slot')
  check(unchanged(others,adjacent),id,'adjacent instance or fence panel changed')
  check(!props.breakAt(id,target.hit.point,pos),id,'duplicate break was accepted')
  props.reset(pos);record.restored=inspect(target,probe)
  check(!map.fallen.has(id)&&!props.broken.size&&unchanged(parts,originals)&&unchanged(others,adjacent),id,'prop reset did not restore original buffers')
  verify(record,probe)
  return record
}

function garageCase(){
  const {T,garage,props,scene,group,flight,check,pos,reset,aim,describe,fire,persisted,writes,matrix,map,world}=qa
  reset()
  const id='parking',nearby=props.cars.filter(({v})=>Math.hypot(v.x-pos.x,v.z-pos.z)<=65)
  const far=props.cars.filter(c=>!nearby.includes(c))
  check(nearby.length>25&&far.length>0,id,'missing nearby or distant lot cars')
  check(garage.fleet.has('panzer')&&!props.cars.some(c=>c.v.id==='panzer'),id,'parked tank entered car targets')
  const wreck=group.children.find(m=>m.isInstancedMesh&&m.instanceMatrix.count===props.cars.length*4)
  const shadows=scene.getObjectByName('Vehicle contact shadows')
  function visuals(car){
    let meshes=0,shadow=0
    for(const mesh of scene.children){
      if(!mesh.visible||!(mesh.name.startsWith('Fleet_car:')||mesh===shadows))continue
      for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,matrix)
        if(Math.hypot(matrix.elements[12]-car.v.x,matrix.elements[14]-car.v.z)>.001)continue
        if(mesh===shadows)shadow++;else meshes++
      }
    }
    return {meshes,shadow}
  }
  const visible=car=>{const {meshes,shadow}=visuals(car);return meshes>0&&shadow===1}
  const absent=car=>{const {meshes,shadow}=visuals(car);return !meshes&&!shadow}
  let target,car
  for(const candidate of nearby){
    for(let i=0;i<12&&!target;i++)target=aim(candidate.id,candidate.center,Math.sin(i*Math.PI/6),Math.cos(i*Math.PI/6),8)
    if(target){car=candidate;break}
  }
  check(!!target,id,'no reachable parked car')
  const record={near:nearby.length,far:far.length,total:props.cars.length}
  if(!target)return record
  const probes=[...props.cars,{v:garage.fleet.get('panzer')}].filter(c=>c.v).map(({v})=>({v,
    capsule:new modules.Capsule(new T.Vector3(v.x,v.y+.35,v.z),new T.Vector3(v.x,v.y+1.35,v.z),.335)}))
  record.contacts=[]
  function contacts(stage,masked=[]){
    const expected=new Set(masked.map(c=>c.v.id)),mismatches=[]
    let ordinary=0,round=0
    for(const {v,capsule} of probes){
      const base=world.capsuleIntersect(capsule),live=map.collision.capsuleIntersect(capsule)
      if(base?.vehicle===v.id)ordinary++
      if(live?.vehicle===v.id)round++
      if(base?.vehicle!==v.id||(expected.has(v.id)?!!live:live?.vehicle!==v.id)){
        mismatches.push({id:v.id,center:[v.x,v.y,v.z],masked:expected.has(v.id),ordinary:base?.vehicle,round:live?.vehicle,blocked:!!live})
      }
    }
    record.contacts.push({stage,ordinary,round,masked:expected.size,mismatches})
    check(!mismatches.length,id,stage+' unexpected vehicle capsule contacts '+JSON.stringify(mismatches.slice(0,3)))
  }
  Object.assign(record,describe(target));record.before=visuals(car)
  contacts('initial')
  check(props.cars.every(visible)&&persisted(),id,'initial fleet visibility or storage mismatch')
  const shot=fire(target.ray,target.id);record.after=visuals(car)
  contacts('shot',[car])
  check(shot?.prop&&props.hidden.size===1&&props.hidden.has(car.v.id)&&absent(car)&&wreck?.count===4,id,'direct car hit did not mask body and shadow')
  check(flight.trace(target.ray,true).id!==target.id&&persisted(),id,'masked car still targetable or store changed')
  props.reset(pos);check(visible(car)&&!props.hidden.size&&!wreck?.count&&persisted(),id,'direct car reset')
  contacts('shot-reset')
  const points=props.burst(pos);record.burst=points.length
  contacts('burst',nearby)
  check(points.length===nearby.length&&nearby.every(c=>points.some(p=>p.equals(c.center))),id,'burst coverage')
  check(nearby.every(absent)&&far.every(visible)&&props.hidden.size===nearby.length&&wreck?.count===nearby.length*4,id,'burst mask or distant cars')
  check(!props.burst(pos).length&&persisted(),id,'repeated burst duplicated wrecks or changed save')
  props.reset(pos);record.restored=visuals(car)
  contacts('burst-reset')
  check(!props.hidden.size&&!wreck?.count&&props.cars.every(visible)&&persisted(),id,'burst restoration')
  props.burst(pos);props.dispose(pos)
  contacts('disposed')
  check(!props.hidden.size&&!wreck?.parent&&props.cars.every(visible)&&persisted(),id,'dispose restoration')
  record.storageWrites=writes.slice();record.originalState=persisted()
  return record
}

let browser
const report=[]
try{
  await server.listen()
  browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader','--mute-audio']})
  for(const small of [false,true])await run(browser,small,report)
}finally{
  writeFileSync(out+'/report.json',JSON.stringify(report,null,2))
  await browser?.close();await server.close()
}
const problems=report.reduce((n,row)=>n+row.failures.length+row.errors.length,0)
assert.equal(problems,0,`${problems} scenery failures, see ${out}/report.json`)
console.log('Special scenery PASS',out)
