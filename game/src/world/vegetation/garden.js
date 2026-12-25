import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { paint, pick,rand } from '../../shared/utils/draw.js'
import { boundary,footprints,fields,wet,contains,treesClear,lanes,parks,gateway,tower,clearVista,screenWall,culture,clinicDoor,segmentDistance,nearPath,towerBase } from '../map/layout.js'
import { sites } from '../map/places.js'
import {polygonShape} from '../buildings/blocks.js'
import {gardens,foliage,shrub} from '../terrain/landscape.js'
import {trackBoundary} from '../props/courts.js'
import {onBasketballApron,sportsFields} from '../props/sports.js'
import {axisLawn,centerLawn,flagSquare,towerApron} from '../map/official-plan.js'
import {wishTree} from './wish-tree.js'
import {water,waterLevel,yiCourt,lakeSteps,dragonMooring} from '../map/layout.js'
import {buildParking,gateParking} from '../roads/north-parking.js'
import {buildYiyuanWall} from '../buildings/yiyuan-wall.js'
import {dragonBoat} from '../../vehicles/boat/dragon-boat.js'
import {buildBanks} from '../water/waterfront.js'
import {axisGardens} from './axis-gardens.js'
import {deyueBanks} from '../water/deyue-banks.js'

const pi=Math.PI
function surface(kind) {
  const texture=paint(1024,1024,(c,W,H)=>{
    c.fillStyle=({grass:'#8eb750',stone:'#908e84',road:'#797d80'})[kind];c.fillRect(0,0,W,H)
    if(kind==='stone'){
      for(let j=0;j<16;j++)for(let i=-1;i<8;i++){
        const x=i*128+(j%2)*64,y=j*64
        const v=192+Math.floor(rand()*19)
        c.fillStyle=`rgb(${v+6},${v+3},${v-6})`;c.fillRect(x+1,y+1,126.7,62.7)
        c.fillStyle='#e7e3db';c.fillRect(x+1,y+1,126,1.25)
      }
    }
    if(kind==='grass')for(let i=0;i<1800;i++){
      c.fillStyle=pick(['#cfde6518','#568a3c1a','#ffea7219','#306f631b']);c.beginPath();c.arc(rand()*W,rand()*H,rand()*43,0,pi*2);c.fill()
    }
    const data=c.getImageData(0,0,W,H)
    for(let i=0;i<data.data.length;i+=4){
      const v=(rand()-.5)*(kind==='grass'?44:17)
      for(let j=0;j<3;j++)data.data[i+j]+=v
    }
    c.putImageData(data,0,0)
  })
  texture.wrapS=texture.wrapT=T.RepeatWrapping
  return new T.MeshLambertMaterial({map:texture})
}

// The paths already have centreline clearance. Project the extra paving beyond
// them, including the plaza panels and the rotated entrance aprons.
function pavedAreas(footways,firstPanel){
  const areas=[]
  function add(ring){
    const box=new T.Box2().setFromPoints(ring.map(([x,z])=>new T.Vector2(x,z)))
    areas.push({box,ring})
  }
  add(flagSquare);add(towerApron)
  function triangles(mesh,first=0){
    if(!mesh)return
    mesh.updateWorldMatrix(true,false)
    const {index,attributes:{position}}=mesh.geometry,v=new T.Vector3()
    for(let i=first;i<(index?.count??position.count);i+=3){
      const ring=[]
      for(let j=i;j<i+3;j++){
        v.fromBufferAttribute(position,index?index.getX(j):j).applyMatrix4(mesh.matrixWorld)
        ring.push([v.x,v.z])
      }
      add(ring)
    }
  }
  triangles(footways,firstPanel)
  triangles(footways.parent?.getObjectByName('Library_Jinghu_Plaza'))
  const point=new T.Vector2()
  return (x,z,radius)=>{
    point.set(x,z)
    return areas.some(({box,ring})=>box.distanceToPoint(point)<=radius&&(contains(ring,x,z)||
      ring.some((p,i)=>segmentDistance(x,z,p,ring[(i+1)%ring.length])<=radius)))
  }
}

function groundMesh(k){
  const floor=new T.PlaneGeometry(2800,2400).rotateX(-pi/2)
  const tile=(geo,scale)=>{
    const {uv,position:p}=geo.attributes
    for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)/scale,-p.getZ(i)/scale)
    return geo
  }
  const grass=surface('grass');grass.color.set(0xc0ddc1)
  k.mesh(tile(floor,43),grass,152,waterLevel-2.5,-433,false).name='Surroundings'
  const stone=surface('stone'),road=surface('road')
  const lawn=new T.MeshLambertMaterial({color:0x7da75d})
  const turf=surface('grass');turf.color.set(0xb9d4cd)
  // The first channel runs out to the exact northern edge of the campus.
  const holes=water.map(w=>w.ring.map(([x,z])=>[x,z>49?z-.05:z]))
  k.mesh(tile(new T.ShapeGeometry(polygonShape({ring:boundary,holes})).rotateX(-pi/2),25),turf,0,-.075,0,false).name='Campus_202121397'
  for(const area of parks){
    if(area===parks[0])continue
    k.mesh(new T.ShapeGeometry(polygonShape(area)).rotateX(-pi/2),lawn,0,-.068,0,false)
  }
  for(const [i,ring] of [axisLawn,centerLawn].entries()){
    const g=new T.ShapeGeometry(polygonShape({ring})).rotateX(-pi/2)
    k.mesh(tile(g,13),grass,0,-.033,0,false).name=i?'CentralGreen':'SouthAvenueGreen'
  }
  let onPaving
  for(const foot of [false,true]){
    const planes=[]
    for(const lane of lanes.filter(r=>!!r.foot===foot&&!r.bridge&&!r.wetland&&!r.steps)){
      // The wider sports link joins a narrower cross street. Match the rounded
      // ends used by nearPath and surfaceAt, and stop the paint before each junction.
      if(lane.centerline)for(const [x,z] of [lane.points[0],lane.points.at(-1)]){
        planes.push(new T.CircleGeometry(lane.width/2,32).rotateX(-pi/2).translate(x,0,z))
      }
      for(let i=1;i<lane.points.length;i++){
        const [x,z]=lane.points[i-1],[u,v]=lane.points[i],len=Math.hypot(u-x,v-z),a=Math.atan2(z-v,u-x)
        planes.push(new T.PlaneGeometry(len+.24,lane.width).rotateX(-pi/2).rotateY(a).translate((x+u)/2,0,(z+v)/2))
        if(i>1)planes.push(new T.CircleGeometry(lane.width/2,12).rotateX(-pi/2).translate(x,0,z))
        if(!foot&&(lane.name||lane.centerline)&&lane.width>6){
          const start=lane.centerline?6:3,end=len-(lane.centerline?6:2)
          for(let n=start;n<end;n+=7)k.box(0xf5d897,x+(u-x)*n/len,.001,z+(v-z)*n/len,2.9,.012,.14,[0,a,0],false)
        }
      }
    }
    const firstPanel=planes.reduce((n,g)=>n+g.index.count,0)
    if(foot){
      for(const [x,z,w,d] of [[gateway.x,20,61,61],[gateway.x,-19,43,31],[1,-469,65,76],[screenWall.x,screenWall.z,30,25],[0,-45,48,13],[3.4,-392,125,25],[212.2,-599,42,21],[2.2,-555,79,39]])planes.push(new T.PlaneGeometry(w,d).rotateX(-pi/2).translate(x,0,z))
      for(const site of sites)if(site.id!==22)planes.push(new T.PlaneGeometry(14,12).rotateX(-pi/2).rotateY(-site.yaw).translate(site.x,0,site.z))
      for(const [id,w,depth] of [[7,39,32],[11,24,17],[24,31,14],[2,11,11]]){
        const {point:[x,z],yaw}=sites[id],d=depth/2
        planes.push(new T.PlaneGeometry(w,depth).rotateX(-pi/2).rotateY(-yaw).translate(x-d*Math.sin(yaw),0,z+d*Math.cos(yaw)))
      }
      for(const s of lakeSteps)planes.push(new T.PlaneGeometry(11,s.width).rotateX(-pi/2).translate(s.x-s.sign*5.5,0,s.z))
    }
    const mesh=k.mesh(tile(mergeGeometries(planes),10),foot?stone:road,0,foot?-.029:-.014,0,false)
    mesh.name=foot?'Footways':'Roads'
    if(foot)onPaving=pavedAreas(mesh,firstPanel)
  }
  trackBoundary(k,stone)
  sportsFields(k)
  return onPaving
}

export function garden(k){
  const {box,orb,cyl,wall,blob}=k
  const treePositions=[],beds=[]
  function trunk(x,z,w,d,h){
    k.building?.(treePositions.at(-1));wall(x,z,w,d,h);k.building?.(null)
  }
  const onPaving=groundMesh(k)
  buildParking(k);gateParking(k)
  k.building?.('garden:yiyuan');buildYiyuanWall(k,yiCourt);k.building?.(null)
  const pavedBank=buildBanks(k)
  axisGardens(k,beds)
  deyueBanks(k)
  dragonBoat(k,...dragonMooring,0,waterLevel)
  wishTree(k)
  const paved=(x,z,r=.8)=>onPaving(x,z,r)||pavedBank(x,z,r)
  // Shift deliberate plantings to the nearest open verge. Trunks and their
  // colliders always move together. Never redirect a tree into a doorway.
  function verge(x,z){
    if(!paved(x,z))return [x,z]
    for(let d=1.5;d<=7.5;d+=1.5)for(let i=0;i<16;i++){
      const a=i*pi/8,u=x+d*Math.cos(a),v=z+d*Math.sin(a)
      if(paved(u,v)||!treesClear(u,v)||wet(u,v)||!contains(boundary,u,v))continue
      if(footprints.some(({box:b})=>u>b.left-1.8&&u<b.right+1.8&&v>b.top-1.8&&v<b.bottom+1.8))continue
      if(treePositions.some(([px,pz])=>(px-u)**2+(pz-v)**2<10))continue
      return [u,v]
    }
    return null
  }
  // The original crowns consumed the same stream as the subsequent planting sites.
  // Keep those strides here. All new geometry is seeded independently by position.
  function plantingStride(draws,flowers){
    if(!flowers)rand()
    for(let i=0;i<draws;i++)rand()
  }
  function tree(x,z,h,flowers=false,gateTree=false){
    plantingStride(gateTree?4283:129,flowers)
    // The paired trees framing the gate predate its no-scatter area.
    if((!gateTree&&clearVista(x,z))||!treesClear(x,z)||wet(x,z))return
    const point=verge(x,z)
    if(!point)return
    treePositions.push([...point,h,flowers,true])
    trunk(...point,h*.046,h*.046,h*.58)
  }
  function border(x,z,len,wide){
    const prop=k.scenery?.('bed')
    const w=wide?len:2,d=wide?2:len
    box(0xb4afa2,x,.24,z,w,.5,d);box(0xe4d6bc,x,.51,z,w+.17,.13,d+.17)
    wall(x,z,w,d,.78)
    for(let i=0;i<len*2.7;i++){
      const a=rand()*len-len/2,px=x+(wide?a:rand()-.5),pz=z+(wide?rand()-.5:a)
      shrub(k,beds,px,.79,pz,true,true)
      beds.at(-1).prop=prop
    }
    k.scenery?.(null)
  }
  const flag=paint(160,600,(c,w,h)=>{
    c.fillStyle='#b42026';c.fillRect(0,0,w,h);c.strokeStyle='#ffc969';c.lineWidth=5;c.strokeRect(8,8,w-16,h-16)
    c.textAlign='center';c.font='bold 90px KaiTi,serif';c.fillStyle='#fff6dd'
    Array.from('博学笃行').forEach((ch,i)=>c.fillText(ch,80,160+i*115))
  })
  const banner=new T.MeshLambertMaterial({map:flag,side:T.DoubleSide})
  function lamp(x,z,festive){
    k.scenery?.('lamp')
    k.register?.('lamp',x,z,.36,.36)
    cyl(0x304441,x,2.44,z,.07,5);cyl(0x29403d,x,.4,z,.16,.86)
    cyl(0xe8af5c,x,4.9,z,.13,.13);orb(0xfff4ca,x,5.23,z,.31,.34,.31)
    cyl(0x293d39,x,5.56,z,.26,.09);wall(x,z,.27,.27,5.4)
    if(festive){
      const s=Math.sign(x)
      for(const h of [2.08,4.49])box(0x3b392b,x-.41*s,h,z,1.05,.043,.043)
      k.mesh(new T.PlaneGeometry(.69,2.36),banner,x-.42*s,3.28,z)
    }
    k.scenery?.(null)
  }
  for(const s of [-1,1]){
    const x=gateway.x+28*s
    border(x,28,15,false);border(screenWall.x+16.4*s,screenWall.z,14,false)
    tree(gateway.x+33*s,21,8,false,true);tree(gateway.x+39*s,30,10,false,true)
    tree(gateway.x+34*s,13,8,false,true);tree(gateway.x+19*s,-15,8,false,true)
    lamp(gateway.x+26*s,21,false);lamp(gateway.x+26*s,35,false)
    for(let z=-54;z>-232;z-=10){
      tree(12*s,z,8+rand()*2,false);tree(36*s,z+3,9+rand()*3,z%3===0)
      if((z+54)%30===0)lamp(16*s,z,true)
    }
  }
  gardens(k,tree,beds)
  // Framing trees and cut hedges on the plaza corners, planted outside the
  // walking aisles. The reference facades remain visible between the crowns.
  for(const [id,offset,distance,h] of [[7,21.6,13.1,6.9],[7,22.2,23.3,7.1],[11,12.7,6.1,7.4],
    [24,15.8,8.3,8.6],[2,9.9,6.8,5.8],[2,15.8,7.1,6.2],[1,22.4,23.3,8.4],[1,26.6,19.1,9.3],
    [0,40.4,15.6,9.1],[0,42.8,22.6,8.2],[0,44.1,38.8,9.9],[0,43.7,53,8.4]]){
    const {point:[a,b],yaw}=sites[id]
    for(const side of [-1,1]){
      const x=a+side*offset*Math.cos(yaw)-distance*Math.sin(yaw),z=b+side*offset*Math.sin(yaw)+distance*Math.cos(yaw)
      if(wet(x,z)||lanes.some(r=>nearPath(r,x,z,.75)))continue
      const point=verge(x,z)
      if(point){treePositions.push([...point,h,false,true]);trunk(...point,.34,.34,h*.48)}
      for(let j=0;j<13;j++){
        const u=x+1.71*Math.sin(j*.4833),v=z+1.71*Math.cos(j*.4833)
        if(!wet(u,v)&&treesClear(u,v)){
          if(!point||paved(u,v,.59)){rand();rand();continue}
          shrub(k,beds,u,.38,v,false)
        }
      }
    }
  }
  // The deciduous canopy sits behind the pavilion and frames the brick walk.
  for(const [x,z,h] of [[116,-359,10],[120,-368,11],[127,-380,9],[125,-388,10],
    [149,-359,10],[158,-361,11],[167,-366,11],[167,-375,10],[155,-384,7.8],[162,-381,7]]){
    if(wet(x,z)||!treesClear(x,z)||pavedBank(x,z,.85))continue
    treePositions.push([x,z,h,false,true]);trunk(x,z,.35,.35,h*.56)
    for(let i=0;i<11;i++){
      const u=x+2.1*Math.cos(i*2.4),v=z+2.1*Math.sin(i*2.4)
      if(!wet(u,v)&&treesClear(u,v)&&!pavedBank(u,v,.8))shrub(k,beds,u,.59,v,false,true)
    }
  }
  // The two mature crowns flank the lower gallery, behind the carved piers.
  for(const s of [-1,1])for(const [a,b,h] of [[7.98,16.92,11.42],[10.18,16.44,10.38],[13.6,10.5,9.9]]){
    const [x,z]=towerBase.at(a*s,b)
    if(wet(x,z)||lanes.some(l=>nearPath(l,x,z,.8)))continue
    const point=verge(x,z)
    if(point){treePositions.push([...point,h,false,true]);trunk(...point,.42,.42,h*.57)}
  }
  // Retain the planted wedge between the event space, lakeside and the bend
  // in Zhujiang Avenue. Keep trunks and underplanting away from the crossing.
  for(const [x,z,h] of [[166,-542,8],[171,-551,10],[177,-557,9],[184,-561,7],[162,-565,8],
    [168,-571,7],[178,-574,10],[185,-576,8],[157,-556,8],[159,-581,9],[170,-585,8],
    [219,-552,7],[226,-544,8],[225,-559,9],[227,-579,7],[232,-586,8],[192,-594,7]]){
    if(wet(x,z)||!treesClear(x,z)||segmentDistance(x,z,tower,clinicDoor)<5||Math.hypot(x-culture[0],z-culture[1])<24.8)continue
    treePositions.push([x,z,h,h===7?'gold':false,true]);trunk(x,z,.31,.31,h*.54)
    for(let i=0;i<9;i++){
      const u=x+Math.sin(i*2.4)*2.5,v=z+Math.cos(i*2.4)*2.5
      if(!lanes.some(l=>nearPath(l,u,v,.65)))shrub(k,beds,u,.38,v,i%4===0,false)
    }
  }
  for(const [x,z] of [[314,-535],[341,-535],[302,-539],[353,-539],[309,-520],[346,-520],[338,-593],[399,-596],[363,-644],[403,-644]])tree(x,z,7.8+rand()*2.7,false)
  for(const x of [316.5,345.8]){
    border(x,-538,8.5,false);lamp(x,-531,false)
  }
  const reserved=[...sites,{x:tower[0],z:tower[1]}]
  function allowed(x,z){
    if(x> -209&&x< -195&&z> -656&&z< -642)return false
    if(clearVista(x,z)||x>288&&x<367&&z> -550&&z< -502)return false
    if(x>402&&x<436&&Math.abs(z+36.86)<20.5)return false
    if(!contains(boundary,x,z)||Math.abs(x)<42&&z>-243||Math.abs(x)<42&&z<-307&&z>-598)return false
    if(x>389&&x<643&&z>-326&&z<-98)return false
    if(reserved.some(p=>Math.hypot(p.x-x,p.z-z)<8))return false
    if(footprints.some(({box:b})=>x>b.left-4&&x<b.right+4&&z>b.top-4&&z<b.bottom+4))return false
    return !wet(x,z)&&treesClear(x,z)&&!fields.some(f=>contains(f.ring,x,z))
  }
  const occupied=new Set()
  function grove(x,z){
    const id=`${Math.round(x/6)}:${Math.round(z/6)}`
    if(occupied.has(id)||!allowed(x,z))return
    occupied.add(id)
    // Keep the teaching forecourts, galleries and arena approaches below eye level.
    const front=Math.abs(Math.abs(x)-60)<Math.min(23,15+(-z-220)*.19)&&z< -211&&z> -280
    const court=(Math.abs(x-146)<8&&z< -294&&z> -322)||(x< -155&&x> -186&&Math.abs(z+292)<7)
    const arena=z> -6&&z<39&&Math.abs(x-471)<16
    const low=front||court||arena,h=low?.78+rand()*.4:5+rand()*8,flowers=rand()<.045
    plantingStride(14,flowers)
    // Keep the seeded scatter sequence while checking the entire trunk footprint.
    if(onBasketballApron(x,z,.65)||paved(x,z,.65))return
    for(const dx of [-.24,.24])for(const dz of [-.24,.24]){
      if(!contains(boundary,x+dx,z+dz)||wet(x+dx,z+dz))return
    }
    treePositions.push([x,z,h,flowers])
    if(h>2.5)trunk(x,z,.32,.32,h*.49)
  }
  for(const lane of lanes.filter(r=>!r.foot&&!r.bridge))for(let i=1;i<lane.points.length;i++){
    const [x,z]=lane.points[i-1],[u,v]=lane.points[i],d=Math.hypot(u-x,v-z)
    for(let t=4;t<d;t+=12)for(const s of [-1,1]){
      const offset=s*(lane.width/2+3.4)
      grove(x+((u-x)*t+(v-z)*offset)/d,z+((v-z)*t-(u-x)*offset)/d)
    }
  }
  for(let i=0;i<9100;i++)grove(rand()*1300-480,rand()*970-920)
  for(let i=0;i<300;i++){
    const x=gateway.x+(i%2?1:-1)*(4.5+rand()*9)
    blob(pick([0xe8818a,0xffb6bf,0xf8c269]),x,.013,rand()*39,.046,.012,.083,[0,rand()*pi,0],false)
  }
  // Scene 05: the library forecourt is framed by two large stands of trees,
  // with a clear cross-axis from the central arcade to the round hall.
  for(const s of lakeSteps){
    const side=s.sign
    for(const [x,z,h] of [[s.x-side*1.82,s.z+s.width/2+3.1,6.47],[s.x-side*1.82,s.z+s.width/2+10.2,7.32],
      [s.x-side*1.95,-482.6,7.2],[s.x-side*1.8,-490.1,7.7],
      [2.9+side*20.5,-503.2,10.9],[2.9+side*24.7,-500.6,10.38],[2.9+side*29.6,-502.9,10.29],
      [2.9+side*32.4,-499.6,9.87],[2.9+side*23.5,-511.5,10.43],[2.9+side*31.7,-511.9,11.92],
      [2.9+side*25.6,-458.7,6.79],[2.9+side*17.6,-457.7,7.23],[2.9+side*24.8,-449.6,6.38]]){
      if(wet(x,z)||lanes.some(l=>nearPath(l,x,z,.59)))continue
      const point=verge(x,z)
      if(!point)continue
      treePositions.push([...point,h,false,true]);trunk(...point,.36,.36,h*.49)
      for(let i=0;i<13;i++){
        const u=point[0]+1.68*Math.sin(i*2.4),v=point[1]+1.67*Math.cos(i*2.4)
        if(!paved(u,v,.59)&&!wet(u,v)&&treesClear(u,v)&&Math.abs(v-s.z)>s.width/2+.8)shrub(k,beds,u,.363,v,false)
      }
    }
  }
  foliage(k,treePositions,beds)
  return treePositions
}
