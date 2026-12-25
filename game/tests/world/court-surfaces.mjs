import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {build} from 'vite'

// Use a real 2D canvas for the lawn raster and inspect the resulting Three
// instances. Bundle just the scene builders in memory, without the game or dist.
const entry='court-surfaces-entry.js'
const [{output}]=await build({configFile:false,publicDir:false,logLevel:'error',
  plugins:[{name:'court-surfaces',enforce:'pre',resolveId:id=>id.endsWith(entry)?id:null,load:id=>id.endsWith(entry)?`
    import * as T from 'three'
    import {Capsule} from 'three/addons/math/Capsule.js'
    import {kit} from '/src/shared/utils/draw.js'
    import {garden} from '/src/world/vegetation/garden.js'
    import {groundcover} from '/src/world/vegetation/groundcover.js'
    import {streets} from '/src/world/roads/streets.js'
    import {flagCourt} from '/src/world/props/courts.js'
    import {fields,bounds,contains,roads,mixPoint,nearPath} from '/src/world/map/layout.js'
    import {surfaceAt} from '/src/vehicles/traffic/rides.js'
    window.campus={T,Capsule,kit,garden,groundcover,streets,fields,bounds,contains,roads,mixPoint,nearPath,surfaceAt,flagCourt}
  `:null}],build:{write:false,minify:false,lib:{entry,formats:['iife'],name:'CourtSurfaces',fileName:'courts'}}})
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome'})
try{
  const page=await browser.newPage(),errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.addScriptTag({content:output.find(o=>o.type==='chunk'&&o.isEntry).code})
  const result=await page.evaluate(()=>{
    const {T,Capsule,kit,garden,groundcover,streets,fields,bounds,contains,roads,mixPoint,nearPath,surfaceAt}=window.campus
    const scene=new T.Scene(),k=kit(scene),trees=garden(k)
    window.campus.flagCourt(k);streets(k)
    const world=k.finish(),update=groundcover(scene,trees)
    scene.updateMatrixWorld(true)
    const grass=scene.getObjectByName('Campus grass').geometry,tuft=grass.attributes.tuft
    const courts=fields.filter(f=>f.kind==='basketball')
    const surfaces=scene.children.filter(m=>m.name.startsWith('Athletics_basketball_'))
    const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0)
    const forecourt=scene.getObjectByName('Administration_Forecourt')
    for(const x of [-14,-5,5,12,22])for(const z of [-329,-343,-358]){
      ray.set(new T.Vector3(x,.3,z),down)
      if(!ray.intersectObject(forecourt,false).length||surfaceAt({pos:{x,z}},[])!=='stone')throw Error(`Missing forecourt stone at ${x},${z}`)
    }
    const aprons=scene.children.filter(m=>m.userData.zone==='Athletics_Aprons')
    for(const court of courts){
      const {x,z}=bounds(court.ring)
      ray.set(new T.Vector3(x,.2,z),down)
      const [hit]=ray.intersectObjects([...aprons,...surfaces],false)
      if(hit?.object.userData.fieldId!==court.id)throw Error(`Missing playing surface ${court.id}`)
    }
    const banks=[]
    for(const estimated of [false,true]){
      const group=courts.filter(c=>!!c.estimated===estimated),b=bounds(group.flatMap(c=>c.ring))
      // Fences stop short of the paved east path at x=-310.
      const l=b.left-1.75,r=b.right+(estimated?.16:1.75),t=b.top-1.55,end=b.bottom+1.55
      const inside=(x,z)=>x>=l&&x<=r&&z>=t&&z<=end
      const hits=new Set(),playing=new Set()
      let bare=0,probes=0
      for(let x=l+.12;x<r;x+=1.5)for(let z=t+.12;z<end;z+=1.5){
        ray.set(new T.Vector3(x,.2,z),down)
        if(!ray.intersectObjects(aprons,false).length)bare++
        probes++
      }
      for(let quality=0;quality<4;quality++)for(let x=l;x<=r+8;x+=8)for(let z=t;z<=end+8;z+=8){
        update(0,.016,{quality,pos:new T.Vector3(x,0,z)})
        for(let i=0;i<grass.instanceCount;i++){
          const u=tuft.getX(i),v=tuft.getZ(i)
          if(!inside(u,v))continue
          const key=u+'/'+v
          hits.add(key)
          if(group.some(f=>contains(f.ring,u,v)))playing.add(key)
        }
      }
      banks.push({courts:group.length,probes,bare,grass:hits.size,playing:playing.size,trees:trees.filter(([x,z])=>inside(x,z)).length})
    }
    const road=roads.find(r=>r.id==='athletics-link'),asphalt=scene.getObjectByName('Roads')
    const capsule=new Capsule(new T.Vector3(),new T.Vector3(),.335)
    let samples=0,blocked=0,gaps=0,roadGrass=0
    for(let i=0;i<=230;i++){
      const [x,z]=mixPoint(...road.points,i/230)
      if(i%10===0){
        update(0,.016,{quality:3,pos:new T.Vector3(x,0,z)})
        for(let j=0;j<grass.instanceCount;j++)if(nearPath(road,tuft.getX(j),tuft.getZ(j)))roadGrass++
      }
      for(const dx of [-4,0,4]){
        ray.set(new T.Vector3(x+dx,1.4,z),down)
        if(!ray.intersectObject(asphalt,false).length||surfaceAt({pos:{x:x+dx,z}},[])!=='asphalt')gaps++
        capsule.start.set(x+dx,.35,z);capsule.end.set(x+dx,1.52,z)
        if(world.capsuleIntersect(capsule))blocked++
        samples++
      }
    }
    update(1,.016,{quality:3,pos:new T.Vector3(10,0,-96)})
    return {banks,surfaces:surfaces.length,trees:trees.length,lawn:grass.instanceCount,samples,gaps,blocked,roadGrass}
  })
  console.log(result)
  assert.deepEqual(errors,[])
  assert.equal(result.surfaces,16)
  assert.deepEqual(result.banks.map(b=>b.courts),[15,1])
  for(const b of result.banks){
    assert.equal(b.playing,0,'Grass inside basketball markings')
    assert.equal(b.grass,0,'Grass between basketball courts or under hoops')
    assert.equal(b.bare,0,'Missing basketball apron')
    assert.equal(b.trees,0,'Tree inside basketball fence')
  }
  assert(result.lawn>100,'Expected grass on a campus lawn')
  assert.equal(result.samples,693,'Missing athletics road')
  assert.equal(result.gaps,0,'Missing asphalt')
  assert.equal(result.blocked,0,'Road obstructed')
  assert.equal(result.roadGrass,0,'Grass on athletics road')
}finally{await browser.close()}
