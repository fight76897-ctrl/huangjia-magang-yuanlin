import * as T from 'three'
import {Capsule} from 'three/addons/math/Capsule.js'
import {kit} from '../../src/shared/utils/draw.js'
import {architecture} from '../../src/world/buildings/architecture.js'
import {garden} from '../../src/world/vegetation/garden.js'
import {fromAerial} from '../../src/world/map/aerial-registration.js'
import {springWings,autumnWings,footprints,isTeachingLink,galleryWalks,wishPoint,shopDoor,entryCrossing,hong,spans} from '../../src/world/map/layout.js'
import {zijing,hallAxes,residenceLinks} from '../../src/world/map/official-plan.js'
import {roads,bridges,streetEntrances,segmentDistance,lakeSteps,scenicPoints,yiCourt,waterLevel,screenBeds,gatePosts,deyue,ruyiPassage} from '../../src/world/map/layout.js'
import {guide} from '../../src/world/map/guide.js'
import {deckHeight,galleries,labSideDoors,onDeck} from '../../src/world/interiors/teaching-access.js'
import {gateway,gateIsland,gatePassages,flagBase,screenWall,stadium,trackPoint,trackGaps,trackEdge,standApron,towerWalk,mixPoint,clinicDoor,tower,terraces,chunfengSites,entrance,ground,stands,libraryArcade} from '../../src/world/map/layout.js'

export async function check(){
  const scene=new T.Scene(),k=kit(scene),fail=[]
  await architecture(k)
  const trees=garden(k)
  const world=k.finish()
  scene.updateMatrixWorld(true)
  for(const name of ['NorthGate_Square','NorthGate_CarvedPiers','NorthGate_Vault','NorthGate_Address','NorthGate_Calligraphy',
    'NorthGate_CenterBooth','NorthGate_Barrier_East','NorthGate_Barrier_West']){
    const object=scene.getObjectByName(name)
    if(!object?.isMesh||!object.geometry.attributes.position.array.every(Number.isFinite))fail.push('Invalid '+name)
  }
  const surface=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0))
  const grounds=['NorthGate_Square','Roads','Footways'].map(n=>scene.getObjectByName(n)).filter(Boolean)
  for(const dx of [-26,-15,0,15,26])for(const z of [12,29,46,49.9]){
    surface.ray.origin.set(gateway.x+dx,1,z)
    if(surface.intersectObjects(grounds,false)[0]?.object.name!=='NorthGate_Square')fail.push('Plaza surface '+dx+','+z)
  }
  const solid=(x,z)=>!!world.capsuleIntersect(new Capsule(new T.Vector3(x,.35,z),new T.Vector3(x,1.52,z),.335))
  const expect=(name,pos,blocked)=>{if(solid(...pos)!==blocked&&!fail.includes(name))fail.push(name)}
  function walkLine(name,points,offsets=[0]){
    for(let j=1;j<points.length;j++){
      const [x,z]=points[j-1],[a,b]=points[j],d=Math.hypot(a-x,b-z)
      for(const off of offsets)for(let n=0;n<=Math.ceil(d*5);n++){
        const t=n/Math.ceil(d*5),u=x+(a-x)*t+(b-z)*off/d,v=z+(b-z)*t-(a-x)*off/d,y=ground(u,v)
        if(world.capsuleIntersect(new Capsule(new T.Vector3(u,y+.346,v),new T.Vector3(u,y+1.55,v),.335))){
          fail.push(`${name} blocked at ${u.toFixed(1)}, ${v.toFixed(1)}`);break
        }
      }
    }
  }
  walkLine('Chuncao to Chunfeng',[[370.3,-460],[370.3,-590.41]],[-1,0,1])
  const across=mixPoint(towerWalk[0],towerWalk[1],.15)
  walkLine('Direct ride to clinic',[across,mixPoint(across,clinicDoor,.974)],[-.18,0,.18])
  walkLine('Ruyi through arcade',[ruyiPassage.at(0,12),ruyiPassage.at(0,-29)],[-1.75,0,1.75])
  walkLine('Administration shores',roads.find(r=>r.id===1580039826).points.slice(3,20),[-1,0,1])
  const admin=terraces[0]
  for(const s of [-1,1]){
    const at=u=>[admin.x+u*s*admin.c-4.29*admin.s,admin.z+u*s*admin.s+4.29*admin.c]
    walkLine('Admin side stairs '+s,[at(28),at(14.8)])
    for(let j=0;j<admin.steps;j++)if(Math.abs(ground(...at(19.63+(j+.5)*.386))-(admin.steps-j)*admin.rise)>.001)fail.push('Admin side step '+j)
  }
  walkLine('Mudan to Hongqiao',roads.find(r=>r.id===1580045773).points,[-.75,0,.75])
  for(const [u,v] of [[1253,651],[1218,666]]){
    const [x,z]=fromAerial(u,v)
    walkLine('Hongqiao brick apron',[[x-1,z],[x+1,z]],[-.8,0,.8])
    if(trees.some(([a,b])=>Math.hypot(a-x,b-z)<1.45))fail.push('Tree on Hongqiao apron')
  }
  for(const l of streetEntrances)walkLine(l.id,[mixPoint(...l.points,.16),l.points[1]],[-.58,0,.58])
  for(const b of bridges)walkLine('Bridge '+b.id,b.points)
  walkLine('Deyue deck',deyue.points,[-1.8,1.8])
  const relief=scene.getObjectByName('Deyue_CarvedLotus')
  if(relief?.geometry.attributes.position.count!==48*4||!relief?.material.map?.image.width)fail.push('Deyue reliefs')
  if(!scene.getObjectByName('Deyue_BlueStone')?.material.map?.image.width)fail.push('Deyue paving')
  for(const name of ['Deyue_WillowsAndHedges','Deyue_BankWalk','Portico_春华堂','Library stair granite','Mudan_BrickWalk','Zijing_QuarterGarden','Photo_Lingyun_Relief','Inscription_如意坊']){
    if(!scene.getObjectByName(name))fail.push('Missing '+name)
  }
  for(const name of ['Zhaobi_Bamboo','Zhaobi_Plum','Zhaobi_Calligraphy'])if(!scene.getObjectByName(name)?.material.map?.image.width)fail.push(name)
  for(const s of lakeSteps)walkLine('Water stairs',[s.at(-5),s.at(s.length-.1)],[-6,0,6])
  for(const {point:[x,z],key} of scenicPoints)walkLine(key,[[x,z],[x+.01,z]])
  const {x:yx,z:yz}=yiCourt
  walkLine('Yiyuan east-west',[[yx-27,yz],[yx+27,yz]],[-.62,.62])
  walkLine('Yiyuan north-south',[[yx,yz-14],[yx,yz+14]],[-.62,.62])
  const dragon=scene.getObjectByName('DragonBoat_Hull')
  if(!dragon||Math.abs(dragon.position.y-waterLevel)>.01)fail.push('Dragon boat vertical alignment')
  const [a,b]=hong.points,axis=new T.Vector2(b[0]-a[0],b[1]-a[1]).normalize()
  const shafts=[],transform=new T.Matrix4()
  for(const group of scene.children.filter(o=>o.isInstancedMesh&&o.geometry.type==='CylinderGeometry')){
    for(let i=0;i<group.count;i++){
      group.getMatrixAt(i,transform)
      if(Math.abs(new T.Vector3().setFromMatrixScale(transform).x-.29)<.001)shafts.push(new T.Vector3().setFromMatrixPosition(transform))
    }
  }
  for(let i=1;i<spans;i++)for(const side of [-1,1]){
    const [x,z]=mixPoint(a,b,i/spans),off=side*(hong.width/2-.17)
    const hits=shafts.filter(p=>Math.hypot(p.x-x-off*axis.y,p.z-z+off*axis.x)<.01)
    if(hits.length!==1)fail.push(`Hongqiao pier ${i}/${side}: ${hits.length}`)
  }
  for(const id of [6,15,24,37,38]){
    const roofs=scene.children.filter(o=>o.material?.name==='SlateTile'&&(id===6?o.name==='Training_Tile_Skirt':o.userData.zone?.startsWith(`WingRoof_${id}_`)))
    if(roofs.length!==(id===6?1:3))fail.push(`Missing wing roof ${id}`)
  }
  for(const side of [-1,1]){
    for(const d of [3.6,6.3,20.06])expect('gate arch '+d*side,[gateway.x+d*side,gateway.z],false)
    expect('central booth '+side,[gateIsland.x,gateIsland.z+side*1.1],true)
    expect('lane separator '+side,[gateway.x+side*5.04,gateway.z],true)
    const across=d=>[[gateway.x+d*side,13],[gateway.x+d*side,-4]]
    walkLine('gate vehicle lane '+side,across(3.6),[-.97,0,.97])
    walkLine('gate pedestrian lane '+side,across(6.3),[-.3,0,.3])
    // Approach the exposed face like the movement loop. The triangle octree is one-sided.
    let x=gateway.x+side*6
    for(let i=0;i<30;i++){
      x+=side*.155
      const contact=world.capsuleIntersect(new Capsule(new T.Vector3(x,.35,gateway.z),new T.Vector3(x,1.52,gateway.z),.335))
      if(contact)x+=contact.normal.x*contact.depth
    }
    const stop=side*(x-gateway.x)
    if(Math.abs(stop-(7.39-.335))>.03)fail.push('gate pier '+stop)
    expect('screen bypass',[screenWall.x+side*11.5,screenWall.z],false)
    for(const gap of trackGaps)expect('track gap',trackPoint(stadium.radius*side,gap),false)
    for(const v of [-40,-17,17,40])expect('track side '+side,trackPoint(stadium.radius*side,v),side<0)
    expect('stand end rail',trackPoint(46,side*standApron.end),true)
    expect('stand end path',trackPoint(54,side*standApron.end),false)
    expect('track end',trackPoint(0,side*(stadium.halfStraight+stadium.radius)),false)
  }
  for(const p of [screenWall,screenBeds,flagBase])for(const s of [-1,1]){
    if(p===screenWall&&s===1||p===screenBeds&&s===-1)continue
    // Cover the exterior face rather than putting the centre exactly on a one-sided triangle.
    expect('plinth contact',[p.x,p.z+s*(p.depth+.15)],true)
    expect('plinth clearance',[p.x,p.z+s*(p.depth+.49)],false)
  }
  for(const id of [23,40]){
    // The walk ends at the road centre. Follow both road directions beyond that junction.
    const {point}=entrance(id),junction=streetEntrances.find(l=>l.id==='east-walk-'+id).points.at(-1)
    const road=roads.find(r=>r.id===441600904).points
    const i=road.findIndex((p,i)=>i>0&&segmentDistance(...junction,road[i-1],p)<.01)
    if(i<1)throw Error('Detached faculty entrance '+id)
    const length=Math.hypot(junction[0]-point[0],junction[1]-point[1])
    for(let d=.92;d<23;d+=.14){
      if(d<=length)expect('faculty entrance '+id,mixPoint(point,junction,d/length),false)
      else for(const end of [road[i-1],road[i]]){
        const distance=Math.hypot(end[0]-junction[0],end[1]-junction[1])
        if(d-length>distance)throw Error('Faculty crossing extends past road segment '+id)
        expect('faculty crossing '+id,mixPoint(junction,end,(d-length)/distance),false)
      }
    }
  }
  for(const id of [...springWings,...autumnWings,33,34]){
    const {point:[x,z],yaw}=entrance(id)
    for(let d=.93;d<8;d+=.12)for(const side of [-.55,0,.55]){
      expect('Teaching entrance '+id,[x-Math.sin(yaw)*d+Math.cos(yaw)*side,z+Math.cos(yaw)*d+Math.sin(yaw)*side],false)
    }
  }
  for(const {site,point:[x,z],yaw} of labSideDoors){
    for(let d=.93;d<4.8;d+=.1)expect('Lab side door '+site,[x-Math.sin(yaw)*d,z+Math.cos(yaw)*d],false)
  }
  // Test both levels, including the return at the elbow between Chunhua 4 and 5.
  if(new Set(galleries.map(g=>g.id)).size!==footprints.filter(isTeachingLink).length)fail.push('Unverified teaching link')
  for(const gallery of galleries){
    const {points}=galleryWalks.find(p=>p.id===gallery.id)
    const free=(x,z)=>onDeck(gallery,x,z)&&!world.capsuleIntersect(new Capsule(
      new T.Vector3(x,deckHeight+.346,z),new T.Vector3(x,deckHeight+1.56,z),.335))
    for(const door of gallery.exits){
      if(!free(door.x,door.z)||onDeck(gallery,...door.point))fail.push('Door clearance '+gallery.id+' '+door.site)
    }
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],p=mixPoint(a,b,.5)
      for(let j=0;j<=160;j++){
        const q=mixPoint(a,b,j/160)
        expect('Gallery clearance '+gallery.id,q,false)
        if(!free(...q)){fail.push('Deck obstruction '+gallery.id+' '+q);break}
      }
      const up=world.rayIntersect(new T.Ray(new T.Vector3(p[0],1.6,p[1]),new T.Vector3(0,1,0)))
      if(!up||Math.abs(up.distance-2.18)>.03)fail.push('Gallery overhead '+gallery.id)
    }
  }
  const apron=scene.getObjectByName('Athletics_StandApron')
  const down=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0))
  function paved([x,z]){
    down.ray.origin.set(x,1,z)
    return apron&&down.intersectObject(apron).length>0
  }
  if(!apron?.material.map)fail.push('Missing stand paving')
  for(const tree of trees)if(paved(tree))fail.push('Tree on stand paving '+tree)
  for(let v=-standApron.end+.1;v<standApron.end;v+=.25){
    if(!paved(trackPoint(trackEdge(v),v))){fail.push('Unpaved track edge '+v);break}
  }
  const end=standApron.end-1
  walkLine('Stand frontage',[trackPoint(52.85,-end),trackPoint(52.85,end)],[-3,0,2])
  for(const s of stands){
    const clear=(u,v)=>{
      const [x,z]=s.local(u,v),y=ground(x,z)
      return !world.capsuleIntersect(new Capsule(new T.Vector3(x,y+.35,z),new T.Vector3(x,y+1.56,z),.335))
    }
    for(const aisle of s.aisles){
      walkLine('Track to stand '+aisle,[s.approach(aisle),s.local(5.8,aisle)],[-.38,0,.38])
      const front=s.local(-s.depth/2,aisle),start=s.approach(aisle)
      const run=Math.hypot(front[0]-start[0],front[1]-start[1])
      for(let d=.01;d<run-2;d+=.15){
        const point=s.local(-s.depth/2-d,aisle)
        if(!paved(point)){fail.push('Gap in stand paving '+point);break}
      }
    }
    for(let v=s.aisles[0];v<s.aisles.at(-1);v+=.2)if(!clear(5.17,v)){fail.push('Rear passage '+v);break}
  }
  for(let i=0;i<145;i++)expect('shop approach',mixPoint([shopDoor.x,-432.3],[shopDoor.x,shopDoor.z],i/144),false)
  for(const path of gatePassages)walkLine('gate through bollards',[[gateway.x,32],...path,[screenWall.x,screenBeds.z+screenBeds.depth+.51]])
  for(const [x,z] of gatePosts)expect('gate bollard',[x,z+.21],true)
  for(let j=1;j<gatePosts.length;j++)expect('gate opening',mixPoint(gatePosts[j-1],gatePosts[j],.5),false)
  for(const side of [-1,1])for(let i=0;i<200;i++)expect('screen passage',[screenWall.x+11.7*side,entryCrossing[1]-i*.136],false)
  for(const axis of hallAxes){
    for(const u of [-3.6,-zijing.aisle,-2.4,2.4,zijing.aisle,3.6]){
      walkLine('Zijing '+axis.side+' aisle '+u,[axis.point(u,31.5),axis.point(u,13.2)])
    }
    expect('Zijing planter '+axis.side,axis.point(0,zijing.lower.end+.13),true)
  }
  for(const p of guide){
    const y=ground(p.x,p.z)
    if(world.capsuleIntersect(new Capsule(new T.Vector3(p.x,y+.346,p.z),new T.Vector3(p.x,y+1.56,p.z),.335)))fail.push('Guide '+p.key+' arrival is blocked')
  }
  for(const id of [11,14,44]){
    const {point:[x,z],yaw}=entrance(id)
    for(let d=id===11?-12:.96;d<=20;d+=.13)expect('Gate approach '+id,[x-d*Math.sin(yaw),z+d*Math.cos(yaw)],false)
  }
  for(let i=0;i<=280;i++)expect('Chunlin to store',mixPoint(entrance(11).point,[shopDoor.x,shopDoor.z],i/280),false)
  for(let i=0;i<=160;i++){
    const x=wishPoint.x,z=wishPoint.z+15-i*.1,y=ground(x,z)
    if(world.capsuleIntersect(new Capsule(new T.Vector3(x,y+.35,z),new T.Vector3(x,y+1.56,z),.335))){fail.push('wish hill '+z);break}
  }
  for(const link of residenceLinks){
    for(const offset of [-.65,0,.65])for(let v=-8;v<=8;v+=.1){
      const [x,z]=link.at(offset,v),y=ground(x,z)
      if(world.capsuleIntersect(new Capsule(new T.Vector3(x,y+.346,z),new T.Vector3(x,y+1.55,z),.335))){
        fail.push(`Gate ${link.north} blocked at ${offset}, ${v}`);break
      }
    }
  }
  for(const id of chunfengSites){
    const {block:{box}}=entrance(id)
    for(let z=box.top-2;z<=box.bottom+5;z+=.18)expect('Chunfeng passage '+id,[box.x,z],false)
    const up=new T.Ray(new T.Vector3(box.x,1.63,box.z),new T.Vector3(0,1,0))
    if(world.rayIntersect(up))fail.push('Closed dorm courtyard '+id)
  }
  for(const b of footprints.filter(b=>b.court)){
    const {box,court:{c,s,outer}}=b
    for(const u of [-.79,0,.79])for(let v=outer.top-3.8;v<=outer.bottom+3.8;v+=.14){
      expect('Residence passage '+b.site,[box.x+u*c-v*s,box.z+u*s+v*c],false)
    }
    if(world.rayIntersect(new T.Ray(new T.Vector3(box.x,1.63,box.z),new T.Vector3(0,1,0))))fail.push('Court overhead '+b.site)
    const skyRay=new T.Raycaster(new T.Vector3(box.x,1.63,box.z),new T.Vector3(0,1,0),.1,30)
    if(skyRay.intersectObjects(scene.children).length)fail.push('Roof over courtyard '+b.site)
  }
  const {x,z,c,s,landing,length}=terraces[1],{pitch,radius,front,beds}=libraryArcade
  function blocked(u,v){
    const px=x+u*c-v*s,pz=z+u*s+v*c,y=ground(px,pz)
    return !!world.capsuleIntersect(new Capsule(new T.Vector3(px,y+.346,pz),new T.Vector3(px,y+1.56,pz),.335))
  }
  for(const lane of [-1,0,1]){
    for(let v=length+2;v>(lane?1.6:-20);v-=.1){
      const u=lane*(pitch-(pitch-8.16)*Math.max(0,Math.min(1,(front-1-v)/9)))
      if(blocked(u,v)){fail.push('Library arch '+lane+' blocked at '+v);break}
    }
    for(const side of [-1,1]){
      const edge=pitch*lane+side*radius
      if(!blocked(edge-side*.12,front)||blocked(edge-side*.54,front))fail.push('Library opening '+edge)
    }
  }
  for(const [u,half] of beds)for(const side of [-1,1])for(let v=landing+.2;v<length;v+=.42){
    if(!blocked(side*(u-half-.17),v)){fail.push('Library planting strip '+[side*u,v]);break}
  }
  for(let i=1;i<towerWalk.length;i++)for(let j=0;j<100;j++){
    const p=mixPoint(towerWalk[i-1],towerWalk[i],j/100)
    if(Math.hypot(p[0]-clinicDoor[0],p[1]-clinicDoor[1])>1)expect('tower walkway',p,false)
  }
  for(const [a,b] of [[tower,clinicDoor],[clinicDoor,tower]]){
    const eye=mixPoint(a,b,a===tower?.14:.06),target=mixPoint(a,b,a===tower?.94:.9)
    const start=new T.Vector3(eye[0],1.7,eye[1]),end=new T.Vector3(target[0],3.6,target[1])
    const hit=world.rayIntersect(new T.Ray(start,end.clone().sub(start).normalize()))
    if(hit&&hit.distance<start.distanceTo(end))fail.push('view boundary '+hit.distance)
  }
  return fail
}
