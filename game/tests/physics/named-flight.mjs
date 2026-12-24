import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {createServer} from 'vite'

const out='local/test-output/npc-qa'
mkdirSync(out,{recursive:true})
const server=await createServer({configFile:false,cacheDir:`${out}/vite-flight`,logLevel:'error',
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null,forwardConsole:false},
  optimizeDeps:{entries:['src/actors/npc/named-campus.js','src/actors/npc/patrol.js','src/actors/npc/indoor-life.js']},
  plugins:[{name:'named-flight',configureServer(s){
    s.middlewares.use('/__flight',(_,res)=>{
      res.setHeader('Content-Type','text/html')
      res.end('<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><dialog id="overlay"><div id="modal"></div></dialog>')
    })
  }}]})
let browser
try{
  await server.listen()
  browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
  const page=await browser.newPage(),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(0,350))}})
  await page.goto(server.resolvedUrls.local[0]+'__flight')
  const results=await page.evaluate(async()=>{
    const T=await import('/node_modules/three/build/three.module.js')
    const {prepareAvatar}=await import('/src/actors/avatar/avatar-runtime.js'),{namedCampus}=await import('/src/actors/npc/named-campus.js')
    const {patrol}=await import('/src/actors/npc/patrol.js'),{contactImpact}=await import('/src/physics/collision/life.js')
    const {indoorContacts,indoorLife}=await import('/src/actors/npc/indoor-life.js'),{shopKeeper}=await import('/src/gameplay/shopping/convenience.js')
    const {interior}=await import('/src/world/interiors/interior.js'),{sites}=await import('/src/world/map/places.js')
    const {seven}=await import('/src/gameplay/shopping/commerce-catalog.js'),{kit}=await import('/src/shared/utils/draw.js')
    const {guardPosts}=await import('/src/actors/npc/patrol.js')
    await prepareAvatar()
    const scene=new T.Scene(),k=kit(scene);guardPosts(k)
    const world=k.finish(),pos=new T.Vector3(10.3,0,21.24),dt=1/60
    const state={pos,mode:'walk',hour:10,inside:null,crowdDensity:1,quality:2,memory:new Map()}
    const named=namedCampus({scene,state,world,hero:{root:new T.Group()},camera:new T.PerspectiveCamera(),lens:{active:false},clear(){}})
    const security=patrol(scene,world),residents=indoorLife(),p=named.people.find(p=>p.id==='wang'),guard=security.guards[0]
    const check=(test,text)=>{if(!test)throw Error(text)}
    const rows=[]
    let time=0
    function tick(){
      time+=dt;security.update(time,state);named.update(time,dt);scene.updateMatrixWorld(true)
    }
    tick()
    for(const actor of [p,guard]){
      const tag=actor.root.name,root=actor.root,face=root.getObjectByName(actor.profile.appearance.female?'FaceF':'FaceM')
      check(root.visible&&actor.previous.equals(root.position)&&face?.visible,tag+' initial state')
      for(const [impactSpeed,stage] of [[.8,'nudge'],[2.2,'stumble'],[3.5,'fall'],[6.499,'fall'],[6.5,'light'],[10,'roll'],[14,'strong']]){
        const mode=impactSpeed<6.5?'walk':'scooter',radius=mode==='walk'?.527:.79
        const start=root.position.clone(),prev=start.clone(),a=start.clone(),b=start.clone()
        a.z-=radius+impactSpeed*dt*.5;b.z-=radius-impactSpeed*dt*.5
        contactImpact(actor,a.clone().addScalar(4),a.clone().addScalar(4),dt,mode)
        const strike=contactImpact(actor,a,b,dt,mode)
        check(strike?.impactSpeed===impactSpeed&&actor.knockDown(time,-strike.side,strike),tag+' did not react at '+impactSpeed)
        check(!actor.knockDown(time,-strike.side,strike),tag+' duplicate hit')
        const flight=actor.flight,head=root.getObjectByName('Skull'),y0=head.matrixWorld.elements[13]
        check(flight.stage===stage&&actor.down,tag+' expected '+stage+' got '+flight.stage)
        let frames=0,air=0,travel=0,maxStep=0,headChange=0,downFrames=0,returnFrames=0,maxReturn=0
        while(actor.flight&&frames++<900){
          const returning=!actor.down
          tick()
          check(actor.previous.distanceTo(prev)<1e-7,tag+' stale previous '+frames)
          check(root.visible&&face.visible&&head.matrixWorld.elements.every(Number.isFinite),tag+' lost skin')
          if(actor.down)downFrames++
          const d=root.position.distanceTo(prev)
          if(returning){returnFrames++;maxReturn=Math.max(maxReturn,d)}
          maxStep=Math.max(maxStep,d);air=Math.max(air,flight.air);travel=Math.max(travel,start.distanceTo(root.position))
          headChange=Math.max(headChange,Math.abs(y0-head.matrixWorld.elements[13]))
          check(d<.18,tag+' jumped '+d+' at '+frames)
          prev.copy(root.position)
        }
        check(!actor.flight&&!actor.down&&start.distanceTo(root.position)<1e-6,tag+' recovery position '+start.distanceTo(root.position))
        check(Math.abs(downFrames*dt-flight.duration)<.04&&headChange>.0001,tag+' clip duration or motion '+stage)
        check(impactSpeed<6.5?air===0:air>.1,tag+' vertical impulse '+air)
        rows.push({tag,impactSpeed,stage,air,travel,maxStep,frames,downFrames,duration:flight.duration,headChange,returnFrames,maxReturn})
        for(let i=0;i<32;i++)tick()
      }
    }
    const hit={mode:'car',dx:0,dz:1,impactSpeed:10,side:1}
    for(const actor of [p,guard])check(actor.knockDown(time,1,hit),'shift hit')
    state.hour=19.1
    for(let i=0;i<480;i++){
      tick()
      for(const actor of [p,guard])check(actor.root.position.distanceTo(actor.previous)<.18,'shift jump '+actor.root.name)
    }
    check(p.stop.label.includes('巡逻')&&!p.down&&!guard.down&&guard.light.lamp.visible&&guard.light.pool.visible,'shift did not resume')
    for(const actor of [p,guard])check(actor.knockDown(time,1,hit),'outdoor transition hit')
    for(let i=0;i<10;i++)tick()
    check(p.flight.air>0&&guard.flight.air>0,'transition must start in the air')
    const room=state.inside=interior(sites[24],seven,1),keeper=shopKeeper(room.scene)
    room.hasGuide=true;keeper.root.position.set(room.guidePos[0],0,room.guidePos[1]);keeper.root.rotation.y=Math.PI
    residents.enter(room);pos.set(0,0,3)
    function indoors(previous){
      time+=dt
      const touch=indoorContacts(time,dt,state,previous,keeper,residents,named)
      keeper.animate(time);room.tick(time,dt,state);residents.update(time,state);named.update(time,dt,keeper)
      room.scene.updateMatrixWorld(true)
      return touch
    }
    indoors(pos);indoors(pos)
    const transitions={residentCleared:!p.flight&&!p.down,guardCleared:!guard.flight&&!guard.down}
    // Physical checkout, countertop, coffee unit and the four staged shelf volumes.
    const boxes=[['counter',0,.465,-1.35,4.52,.93,.8],['top',0,.96,-1.35,4.62,.075,.86],
      ['coffee',0,.5175,-3.71,4.54,1.035,.81]]
    for(const x of [-3.89,3.89])for(const z of [-2.6,2.76])boxes.push(['shelf',x,.86,z,.96,1.72,3.54])
    const solids=boxes.map(([name,x,y,z,w,h,d])=>({name,box:new T.Box3().setFromCenterAndSize(new T.Vector3(x,y,z),new T.Vector3(w,h,d))}))
    const vertex=new T.Vector3(),sight=new T.Ray()
    function inspect(actor,solids,record){
      actor.root.traverseVisible(mesh=>{
        if(!mesh.isSkinnedMesh&&mesh.name!=='NameBadge')return
        for(let i=0;i<mesh.geometry.attributes.position.count;i++){
          mesh.getVertexPosition(i,vertex).applyMatrix4(mesh.matrixWorld)
          for(const {name,box} of solids)if(box.containsPoint(vertex)){
            const {x,y,z}=vertex,lo=box.min,hi=box.max
            const depth=Math.min(x-lo.x,y-lo.y,z-lo.z,hi.x-x,hi.y-y,hi.z-z)
            if(depth>record.depth)Object.assign(record,{depth,part:mesh.name,solid:name})
          }
        }
      })
      record.frames++
    }
    for(const actor of [keeper,...room.commercePeople]){
      const start=actor.root.position.clone()
      const adjacent=solids.filter(o=>o.box.distanceToPoint(start)<1.5)
      check(!actor.knockDown(time,1,hit),'indoor vehicle launch')
      for(const [speed,dx,dz] of [[2,1,0],[7.2,1,0],[7.2,-1,0],[7.2,0,1],[7.2,0,-1]]){
        state.runningContact=speed>=3.5
        const a=start.clone().addScaledVector(new T.Vector3(dx,0,dz),-.527-speed*dt*.5)
        pos.copy(a);pos.x+=speed*dt*dx;pos.z+=speed*dt*dz
        sight.origin.copy(a);sight.origin.y+=.68;sight.direction.set(dx,0,dz)
        const blocked=room.world.rayIntersect(sight)?.distance<.527+speed*dt*.5-.04
        if(blocked){check(!indoors(a),'impact through furniture');pos.set(0,0,3);indoors(pos);continue}
        if(!state.runningContact){
          check(!indoors(a)&&!actor.down&&!actor.flight,actor.root.name+' fell during walking contact')
          pos.set(0,0,3);indoors(pos);continue
        }
        check(indoors(a)&&actor.down,actor.root.name+' missing indoor reaction')
        const flight=actor.flight
        const furniture={depth:0,frames:0}
        check(flight.stage===(speed>3.5?'fall':'stumble'),'indoor stage '+flight.stage)
        for(let j=0;j<240;j++){
          indoors(pos)
          if(actor.down&&j%4===0)inspect(actor,adjacent,furniture)
          check(actor.root.position.equals(start)&&actor.root.visible&&flight.air===0,'indoor position or visibility')
        }
        check(!actor.down&&!actor.flight,'indoor recovery')
        rows.push({tag:actor.root.name,indoor:true,stage:flight.stage,air:flight.peak,position:start.toArray(),dx,dz,furniture})
        pos.set(0,0,3);indoors(pos)
      }
    }
    check(keeper.root.getObjectByName('NameBadge')?.visible,'lost badge')
    const point=room.locations.find(o=>o.action==='checkout')
    check(point&&point.x===.89&&point.z===-.22,'checkout moved')
    const outside=new T.Vector3(0,0,-.56);pos.set(0,0,-.61)
    check(!indoors(outside)&&!keeper.down,'triggered through checkout')
    const pedestrian={...hit,mode:'walk',impactSpeed:4.6}
    const occupants=[keeper,...room.commercePeople]
    for(const actor of occupants)check(actor.knockDown(time,1,pedestrian),'room exit hit')
    indoors(pos)
    residents.leave();keeper.root.removeFromParent();room.dispose();state.inside=null
    transitions.keeperCleared=!keeper.flight&&!keeper.down
    transitions.shoppersCleared=occupants.slice(1).every(actor=>!actor.flight&&!actor.down)
    pos.set(10.3,0,21.24);state.hour=10;tick()
    transitions.outdoorResume=[p,guard].every(actor=>!actor.flight&&!actor.down&&actor.root.visible&&actor.root.position.distanceTo(actor.previous)<.1)
    rows.push({transitions})
    return rows
  })
  assert.deepEqual(errors,[])
  assert(results.length>=20)
  writeFileSync(`${out}/named-flight.json`,JSON.stringify(results,null,2)+'\n')
  const collisions=results.filter(r=>r.furniture?.depth>0)
  assert(!collisions.length,JSON.stringify(collisions))
  const {transitions}=results.at(-1)
  assert(Object.values(transitions).every(Boolean),JSON.stringify(transitions))
  for(const result of results.filter(row=>row.stage==='nudge'))assert(result.returnFrames>=6&&result.maxReturn<result.travel/4,JSON.stringify(result))
  console.log('Named resident and patrol stages, shift change, indoor keeper and shoppers passed',results.length)
}finally{await browser?.close();await server.close()}
