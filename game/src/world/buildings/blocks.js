import * as T from 'three'
import {paint} from '../../shared/utils/draw.js'
import {footprints,bridges,hong,deyue,bridgeHeight,mixPoint,archSoffit,spans,chunfengSites,terraces,isTeachingLink,shopDoor,waterLevel,ruyiPassage} from '../map/layout.js'
import {teachingGallery,chunhuaPortico} from '../interiors/teaching-gallery.js'
import {residenceKit} from './chunfeng.js'
import {frontSteps,rotunda,pavilions} from '../props/landmarks.js'
import {libraryBuilding,administrationBuilding,academicGlazing,arenaBuilding} from './academic.js'
import {chunhuaBuilding} from './chunhua.js'
import {qiushiBuilding} from './qiushi.js'
import {clinicFront,flagCourt,towerCourt} from '../props/courts.js'
import {archive,buildingRecord} from './building-references.js'
import {facultyBuilding} from './faculty.js'
import {shopFront} from '../../gameplay/shopping/convenience.js'
import {lifeEntrance,residenceCourt,residencePorticoes} from '../../actors/npc/life-entrances.js'
import {guideBuilding} from '../map/guide-buildings.js'
import {zijing} from '../map/official-plan.js'
import {buildingPalette} from './building-palette.js'
import {wingRoofs} from './wing-roofs.js'
import {patina,reflectedTrees,surfaceNormal} from '../../shared/materials/photo-surfaces.js'
import {wallFrame} from '../interiors/teaching-orientation.js'
import {deyueDeck} from '../water/deyue.js'
import {hongDeck} from '../water/hong-deck.js'

export function polygonShape({ring,holes=[]}){
  const ring2d=points=>points.map(([x,z])=>new T.Vector2(x,-z))
  const outline=new T.Shape(ring2d(ring))
  outline.holes=holes.map(h=>new T.Path(ring2d(h)))
  return outline
}

const bayMaps=new Map()
function bayFinish(dorm){
  if(bayMaps.has(dorm))return bayMaps.get(dorm)
  const bottom=dorm?346:401
  const roughnessMap=paint(256,256,c=>{
    c.fillStyle='#e3e3e3';c.fillRect(0,0,256,256)
    c.fillStyle='#525252'
    for(let i=0;i<4;i++){
      const x=34+i*48
      c.fillRect(x,35,44.5,45.5);c.fillRect(x,84.5,44.5,(bottom-178)/2)
    }
  })
  roughnessMap.colorSpace=T.NoColorSpace;roughnessMap.name='SMU_Window_Roughness'
  roughnessMap.wrapS=roughnessMap.wrapT=T.RepeatWrapping
  const normalMap=surfaceNormal(512,(x,y)=>{
    if(x>=59&&x<453&&y>=62&&y<bottom)return 0
    const row=y*44/512,col=(x+16*(Math.floor(row)%2))%32
    return .31*Math.min(1,col,32-col,11.6*Math.abs(row-Math.round(row)))
  },'SMU_Bay_Bricks')
  const maps={roughnessMap,normalMap};bayMaps.set(dorm,maps);return maps
}

function facade(dorm,wall,type='teaching'){
  const base=new T.Color(wall),stone=type==='sport'||type==='arena',shop=type==='service'||type==='dining'
  const shades=[.95,1,.89,1.08,.97,1.03,1.12].map(f=>'#'+base.clone().multiplyScalar(f).getHexString())
  const frame=stone?'#444749':shop?'#48423e':dorm?'#51443b':'#58392e'
  const map=paint(1024,512,(c,w,h)=>{
    c.fillStyle='#cca693';c.fillRect(0,0,w,h)
    for(let j=0;j<88;j++)for(let i=0;i<=64;i++){
      const x=i*16-(j%2)*8,y=j*h/88
      c.fillStyle=shades[((i%64)*13+j*31+j*j+i*j)%7];c.fillRect(x,y,15.45,h/88-.56)
    }
    patina(c,'brick',6)
    for(let n=0;n<8;n++){
      c.save();c.translate(n%4*256,Math.floor(n/4)*256);c.scale(.5,.5)
      const bottom=dorm?346:401,sky=c.createLinearGradient(0,65,0,bottom)
      sky.addColorStop(0,stone?'#95a9b3':'#728d98');sky.addColorStop(.49,shop?'#456671':'#425864');sky.addColorStop(1,'#243837')
      c.fillStyle=frame;c.fillRect(59,62,394,bottom-62)
      for(let i=0;i<4;i++){
        const x=68+i*96
        c.fillStyle=sky;c.fillRect(x,70,89,bottom-79)
        reflectedTrees(c,x,70,89,bottom-79,n*4+i,.44)
        if((n*5+i)%9<2){
          const stop=205+((n*35+i*17)%115)
          c.fillStyle=dorm?'#c8b79777':'#c8c7ba59';c.fillRect(x,170,89,stop-170)
          c.fillStyle='#ece2d488';c.fillRect(x,stop,89,3)
        }
        c.fillStyle='#d8edf060';c.fillRect(x+1,72,3,bottom-82)
        c.fillStyle='#110f1340';c.fillRect(x+82,70,7,bottom-79)
      }
      c.fillStyle=frame;c.fillRect(58,161,394,8)
      const shade=c.createLinearGradient(0,0,0,153)
      shade.addColorStop(0,'#271c18b5');shade.addColorStop(1,'#291d1a00');c.fillStyle=shade;c.fillRect(0,0,512,153)
      c.fillStyle='#4b302742';c.fillRect(50,bottom+7,414,14)
      c.fillStyle=stone?'#c5c6c2':'#c2aa8e';c.fillRect(50,bottom-2,414,12)
      c.fillStyle='#fff8e380';c.fillRect(50,bottom-2,414,3)
      c.restore()
    }
  });map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(.25,.5)
  map.name='SMU_Bays_'+type
  const lights=paint(1024,1024,c=>{
    c.fillStyle='#000';c.fillRect(0,0,1024,1024)
    for(let i=0;i<8;i++)for(let j=0;j<8;j++){
      const n=(i*23+j*11+i*j*3)%17
      if(n>6)continue
      c.fillStyle=['#fdb479','#ffeaba','#d7ebf2','#dfb482','#fff4cf','#fdc692','#e8bb80'][n]
      for(let k=0;k<4;k++){
        c.fillRect(i*128+17+k*24,j*128+18,22,21)
        c.fillRect(i*128+17+k*24,j*128+43,22,dorm?41:55)
      }
    }
  })
  lights.wrapS=lights.wrapT=T.RepeatWrapping;lights.repeat.set(1/8,1/8)
  const mat=new T.MeshStandardMaterial({map,...bayFinish(dorm),side:T.DoubleSide,roughness:1,emissive:0xffffff,emissiveMap:lights,emissiveIntensity:0})
  mat.name='CampusWindows';mat.userData={surface:'masonry and glazing',type};return mat
}

function blockShell(k,b,height,material,lecture){
  const pos=[],uv=[],ix=[]
  const base=b.link?4.1:b.site===35?zijing.upper.h:0
  const library=b.id===22070478,ruyi=b.site===24
  for(const ring of [b.ring,...b.holes])ring.forEach(([x,z],i)=>{
    const [u,v]=ring[(i+1)%ring.length],length=Math.hypot(x-u,z-v)
    const cols=Math.max(1,Math.round(length/(b.site===0?3.98:library||b.site===36?4.12:3.65)))
    const floors=b.link?1:b.site===0||library?4:b.levels
    const angle=Math.atan2(z-v,u-x)
    const ax=ruyi?ruyiPassage.across(x,z):b.court?b.court.local([x,z])[0]:x-terraces[1].x
    const bx=ruyi?ruyiPassage.across(u,v):b.court?b.court.local([u,v])[0]:u-terraces[1].x
    const opens=(ruyi||b.court||library&&Math.max(z,v)>terraces[1].z-17.5)&&ax*bx<0
    function section(start,end,low){
      const n=pos.length/3,[a,c]=mixPoint([x,z],[u,v],start),[d,e]=mixPoint([x,z],[u,v],end)
      pos.push(a,low,c,d,low,e,d,height,e,a,height,c)
      const bottom=(low-base)*floors/(height-base)
      uv.push(cols*start,bottom,cols*end,bottom,cols*end,floors,cols*start,floors)
      ix.push(n,n+1,n+2,n,n+2,n+3)
      if((library||ruyi)&&low===0){
        const size=ruyi?ruyiPassage.clearance:6.6
        const geo=new T.BoxGeometry(length*(end-start),size,.23).rotateY(angle).translate((a+d)/2,size/2,(c+e)/2)
        k.obstacle(geo)
      }
    }
    if(opens){
      const half=(ruyi?ruyiPassage.half:b.court?.half??3.25)*Math.sign(ax),first=(half-ax)/(bx-ax),last=(-half-ax)/(bx-ax)
      section(0,first,0);section(first,last,ruyi?ruyiPassage.clearance:b.court?height/floors:6.5);section(last,1,0)
    }else section(0,1,base)
    if(ruyi&&opens)return
    if(b.court||lecture||b.id===1580039823||[0,1,23,36,40].includes(b.site))return
    for(let j=0;j<=floors;j++){
      k.box(j===0?0x817d77:0xe3d4b9,(x+u)/2,base+j*(height-base)/floors,(z+v)/2,length+.08,j===0?.53:.19,b.type==='dormitory'?1.23:.67,[0,angle,0])
    }
    if(length>5)for(let j=0;j<cols;j++){
      const t=j/cols
      const px=x+(u-x)*t,pz=z+(v-z)*t
      k.box(0x9f422d,px,(height+base)/2,pz,.39,height-base,.4,[0,angle,0])
      if(b.link&&b.id!==1580069562&&j%2===0){
        k.box(0x9d4531,px,2.1,pz,.5,4.2,.51,[0,angle,0]);k.wall(px,pz,.5,.5,4.2)
        k.box(0xb9aa91,px,.35,pz,.68,.7,.68,[0,angle,0])
      }
    }
  })
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(ix);geo.computeVertexNormals()
  const facadeMesh=k.mesh(geo,material,0,0,0)
  facadeMesh.name=`${b.name||'Building'}_${b.id}`
  const source=buildingRecord(b)
  facadeMesh.userData={...facadeMesh.userData,...(b.estimated?{modelId:b.id}:{osmId:b.id}),levels:b.levels,source:source.refs.map(key=>archive[key][1]).join(' '),scope:source.uncertainty}
  if(b.site>=0)facadeMesh.userData.finish=buildingPalette(b.site)
  if(lecture)facadeMesh.userData.zone=(source.kind==='lab'?'Qiushi_':'Chunhua_')+b.site
  if(b.site===35)facadeMesh.userData.zone='Zijing_Hall'
  const shape=polygonShape(b)
  const bottom=ruyi?ruyiPassage.clearance:library?6.5:b.court?height/b.levels:base
  const volume=new T.ExtrudeGeometry(shape,{depth:height+.7-bottom,bevelEnabled:false}).rotateX(-Math.PI/2).translate(0,bottom,0)
  k.obstacle(volume)
  if(b.link)k.mesh(new T.ExtrudeGeometry(shape,{depth:.32,bevelEnabled:false}).rotateX(-Math.PI/2),new T.MeshLambertMaterial({color:0x9e8466}),0,base-.2,0)
  return shape
}

function hip(k,block,y,mat){
  // Use the dominant footprint edge for local eave/ridge axes, including rotated halls.
  const ring=block.ring
  let longest=0,angle=0
  ring.forEach(([x,z],i)=>{
    const [a,b]=ring[(i+1)%ring.length],len=Math.hypot(a-x,b-z)
    if(len>longest){longest=len;angle=Math.atan2(b-z,a-x)}
  })
  const s=Math.sin(angle),c=Math.cos(angle),xs=ring.map(([x,z])=>x*c+z*s),zs=ring.map(([x,z])=>z*c-x*s)
  const l=Math.min(...xs),r=Math.max(...xs),n=Math.min(...zs),f=Math.max(...zs)
  const area=Math.abs(T.ShapeUtils.area(ring.map(p=>new T.Vector2(...p))))
  if(area<(r-l)*(f-n)*.94||block.holes.length||block.link)return
  const peak=Math.min(5.4,(f-n)*.15),inset=Math.min((r-l)*.47,(f-n)*.39)
  const pt=(u,v,h=0)=>[u*c-v*s,y+h,u*s+v*c]
  const a=pt(l-1,n-1),b=pt(r+1,n-1),d=pt(l-1,f+1),e=pt(r+1,f+1),p=pt(l+inset,(n+f)/2,peak),q=pt(r-inset,(n+f)/2,peak)
  const geo=new T.BufferGeometry(),vertices=[a,p,b,b,p,q,b,q,e,e,q,d,d,q,p,d,p,a]
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices.flat(),3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(vertices.flatMap(([x,,z])=>[(x*c+z*s)/2,(z*c-x*s)/2]),2));geo.computeVertexNormals()
  k.mesh(geo,mat,0,0,0)
  for(const [u,v] of [[a,p],[d,p],[p,q],[b,q],[e,q],[a,b],[b,e],[e,d],[d,a]])k.beam(mat.name==='SlateTile'?0x28354a:0x733b30,u,v,.34,true)
}

function exteriorDetails(k,b,h,kind){
  const burgundy=0x92412e,stone=0xd9cdb6,shade=0x624538
  const housing=kind==='residence'||kind==='staff'
  const teaching=kind==='teaching'||kind==='lab'||kind==='faculty'
  if(!housing&&!teaching&&!['dining','service','arena','meeting','sport'].includes(kind))return
  for(const [j,a] of b.ring.entries()){
    const end=b.ring[(j+1)%b.ring.length],dx=end[0]-a[0],dz=end[1]-a[1],len=Math.hypot(dx,dz)
    if(b.site===24&&ruyiPassage.across(...a)*ruyiPassage.across(...end)<0)continue
    if(len<6)continue
    const {yaw:angle}=wallFrame(b.ring,j),floors=b.levels,high=h/floors
    k.local((a[0]+end[0])/2,(a[1]+end[1])/2,1,1,1,()=>{
      const {box}=k
      const bays=Math.round(len/3.65),pitch=len/bays
      const deep=housing&&len>38
      for(let n=1;n<floors;n++){
        const y=n*high
        box(stone,0,y,.58,len,.18,deep?2.02:1.46)
        box(shade,0,y-.117,deep?1.52:1.24,len,.09,.1)
        if(deep){
          box(0xe6d9c1,0,y+.49,1.46,len,.78,.14)
          box(burgundy,0,y+.94,1.46,len,.116,.2)
        }
        if(kind==='service'||kind==='dining'){
          box(0x4c5352,0,y+1.05,1.22,len,.076,.076)
          box(0x668588,0,y+.59,1.19,len,.82,.045)
        }
      }
      for(let n=0;n<bays;n++){
        const u=-len/2+(n+.5)*pitch
        // Use the same opening edges as the bay texture, with a projecting
        // drip sill, shadowed returns and a metal transom on all elevations.
        const bottom=b.type==='dormitory'?346:401,span=pitch*394/512
        const jamb=high*(bottom-62)/512,frame=housing?0x674338:0x4c4541
        for(let floor=0;floor<floors;floor++){
          const top=(floor+1-62/512)*high,sill=top-jamb
          for(const s of [-1,1])box(frame,u+s*span/2,top-jamb/2,.066,.078,jamb,.16)
          box(frame,u,top-high*103/512,.061,span,.064,.138,null,false)
          box(stone,u,sill,.134,span+.21,.096,.34)
          if(kind==='sport'||kind==='meeting'){
            box(stone,u,top+.067,.26,span+.24,.122,.56)
            box(0x626464,u,top-jamb/2,.084,.065,jamb,.19)
          }
        }
        if(deep){
          box(burgundy,u-pitch/2,h/2+high/2,1.45,.206,h-high,.26)
          for(let i=1;i<floors;i++)if((i+n+b.site)%4===0){
            box(0xd1cdbd,u+.94,i*high+high*.71,.34,.81,.5,.52)
            box(0x64685e,u+.94,i*high+high*.71,.611,.59,.29,.02)
          }
        }else if(teaching){
          for(let i=1;i<floors;i++){
            const y=(i+.8)*high
            box(kind==='lab'?0xbaa586:stone,u,y,.48,pitch-.15,.125,.97)
            box(burgundy,u-pitch*.47,y-high*.29,.38,.176,high*.64,.81)
          }
        }else if(!housing){
          const broad=kind==='arena'||kind==='meeting'
          box(broad?burgundy:stone,u-pitch/2,(h+3.7)/2,1.06,broad?.57:.3,h-3.7,.59)
          if(broad)box(0xe4d5ba,u-pitch/2,h-.7,1.24,.89,.82,.81)
        }
      }
      box(burgundy,0,h-.34,.83,len+.46,.44,1.88)
      box(stone,0,h-.04,1.76,len+.55,.14,.173)
    },angle,`Elevation_${b.site}`)
  }
}

export function buildBlocks(k,roof,tiles,sites,chunfeng,slate,dormSigns,towerFront){
  flagCourt(k);towerCourt(k,roof,towerFront)
  k.building?.(24);shopFront(k,shopDoor);k.building?.(null)
  pavilions(k,tiles)
  residenceKit(k,chunfeng,roof)(sites)
  residencePorticoes(k,roof)
  const walls=new Map(),caps=new Map(),admin=academicGlazing(false),library=academicGlazing(true)
  slate.name='SlateTile'
  for(const b of footprints){
    k.building?.(isTeachingLink(b)?'gallery:'+b.id:b.site>=0?b.site:'annex:'+b.id)
    if(chunfengSites.includes(b.site))continue
    if(isTeachingLink(b)){teachingGallery(k,b,polygonShape(b),sites);continue}
    const h=b.site===0?15.6:b.site===1?16.8:b.site===36?28.7:b.site===35?zijing.upper.h+5.18:b.height||b.levels*(b.link?3.78:b.site===7?5.7:b.type==='dormitory'?3.32:3.72)
    const source=buildingRecord(b),lecture=['teaching','lab'].includes(source.kind)
    const palette=buildingPalette(b.link?b.id===1580039824?0:39:b.site)
    const dorm=b.type==='dormitory',key=palette.wall+':'+dorm+':'+source.kind
    if(!walls.has(key)&&![0,1,36].includes(b.site))walls.set(key,facade(dorm,palette.wall,source.kind))
    if(!caps.has(palette.roofColor))caps.set(palette.roofColor,new T.MeshLambertMaterial({color:palette.roofColor}))
    const shape=blockShell(k,b,h,b.site===0?admin:b.site===1||b.site===36?library:walls.get(key),lecture)
    if(b.id===1580039823){rotunda(k,tiles);continue}
    const roofSlab=k.mesh(new T.ExtrudeGeometry(shape,{depth:.53,bevelEnabled:false}).rotateX(-Math.PI/2),caps.get(palette.roofColor),0,h,0)
    roofSlab.name=`Roof_${b.id}`
    if(lecture)roofSlab.userData.zone=(source.kind==='lab'?'Qiushi_':'Chunhua_')+b.site
    if(b.court){
      residenceCourt(k,sites[b.site],roof,h,dormSigns[b.site])
      if(b.site===11)lifeEntrance(k,sites[11],roof,dormSigns[11])
      continue
    }
    if(b.site===0||b.site===1)frontSteps(k,b.site)
    if(b.site===1||b.site===36){libraryBuilding(k,b,h,roof);continue}
    if(b.site===0){administrationBuilding(k,b,h,roof);continue}
    if(b.site===23||b.site===40){facultyBuilding(k,b,sites[b.site],roof);continue}
    if([41,42,43].includes(b.site)){guideBuilding(k,b,sites[b.site],h,roof);continue}
    if(source.kind==='teaching'){
      chunhuaBuilding(k,b,sites[b.site],h,roof)
      if(b.site===2)chunhuaPortico(k,b,sites[b.site],h,roof)
      continue
    }
    if(source.kind==='lab'){qiushiBuilding(k,b,sites[b.site],h,roof);continue}
    if(b.site===14){
      const {x,z}=b.box
      k.local(x+30.7,z,1,1,1,()=>roof(0,h+.63,0,62.13,19.64,3.53,false,true),Math.PI/2,'Taoran_Roof')
      roof(x-2,h+.69,z-5.65,51.46,34.12,4.53,false,true)
      for(const side of [-1,1])roof(x-28.12,h+1.16,z+side*23.72,24.27,23.62,4.41,false,true)
    }
    if(b.site===7)arenaBuilding(k,b,h,roof,sites[7])
    else if(b.site!==14&&palette.roof!=='flat'&&!wingRoofs(k,b,h,roof,slate))hip(k,b,h+.54,palette.roof==='slate'?slate:tiles)
    if(b.site<0)continue
    if(b.site===25){clinicFront(k,sites[b.site],h);continue}
    if(![7,14].includes(b.site))exteriorDetails(k,b,h,source.kind)
    if(b.site===14){lifeEntrance(k,sites[b.site],roof);continue}
    if(b.site===24){lifeEntrance(k,sites[24],roof);continue}
    const {name,point:[x,z],yaw}=sites[b.site],rot=[0,-yaw,0],sn=Math.sin(yaw),cs=Math.cos(yaw)
    const front=(u,v)=>[x+u*cs-v*sn,z+u*sn+v*cs]
    for(let i=-3;i<=3;i++){
      const [a,d]=front(i*.97,.37)
      k.box(0x203937,a,1.98,d,.92,3.96,.18,rot)
      const [fx,fz]=front(i*.97,.49)
      k.box(0xe9c882,fx,1.85,fz,.051,3.35,.09,rot)
    }
    for(const s of [-1,1]){
      const [a,d]=front(s*4.15,2.5);k.cyl(0xa33e26,a,2.47,d,.32,4.94);k.wall(a,d,.61,.61,5)
    }
    const [a,d]=front(0,1.86);k.box(0x963821,a,4.83,d,10.5,.66,4.55,rot)
    const [u,v]=front(0,4.18)
    if(!/^学生公寓 [A-Z]$/.test(name)&&![7,37,38].includes(b.site))k.sign(name,u,4.83,v,6.76,1.16,-yaw)
    if(b.type==='dormitory'||b.site===24||b.site===38){
      k.box(0xf1dcc2,a,5.32,d,11.08,.28,5.14,rot)
      k.box(0x735a47,a,5.58,d,10.94,.23,5.03,rot)
    }else if(['arena','meeting','dining'].includes(source.kind)){
      const width=source.kind==='arena'?28.5:source.kind==='meeting'?31.5:21
      for(const s of [-1,1])for(const offset of [.27,.44]){
        const [qx,qz]=front(s*width*offset,3.19)
        k.cyl(0x953824,qx,4.24,qz,.41,8.48);k.wall(qx,qz,.88,.88,8.48)
        k.box(0xb7ae9e,qx,.47,qz,1.12,.94,1.12,rot)
      }
      k.box(0x704033,a,8.17,d,width,.4,6.62,rot)
      k.box(0xdbcdb6,a,8.5,d,width+.76,.28,6.96,rot)
      if(source.kind!=='dining')k.box(0x9e4830,a,8.84,d,width+1.3,.46,7.29,rot)
    }else k.local(a,d,1,1,1,()=>roof(0,5.25,0,11.46,5.3,1.28,false,true),yaw)
  }
  k.building?.(null)
}

function bridgeStone(){
  const map=paint(512,512,c=>{
    c.fillStyle='#948c7c';c.fillRect(0,0,512,512)
    const tones=['#cac3b6','#d3ccbf','#c1bcb2','#c9c4bb','#c4bfb2']
    for(let j=0;j<8;j++)for(let i=0;i<=4;i++){
      c.fillStyle=tones[(i%4*3+7*j+j*j)%tones.length]
      c.fillRect(i*128-j%2*64+1,j*64+1,126,62)
    }
    patina(c,'stone',5)
  })
  map.wrapS=map.wrapT=T.RepeatWrapping;map.name='Hongqiao_Ashlar'
  return new T.MeshStandardMaterial({map,roughness:.88})
}

export function buildBridges(k,deyueMaterials){
  const stone=bridgeStone()
  for(const path of bridges)for(let i=1;i<path.points.length;i++){
    k.building?.('bridge:'+path.id)
    const a=path.points[i-1],b=path.points[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)
    const main=path===hong,short=len<5,curved=path.points.length>2
    const count=main?spans:len>=22?3:1,parts=path===deyue?36:Math.max(2,Math.ceil(len/2.36))
    const height=t=>bridgeHeight(path.progress[i-1]+t*(path.progress[i]-path.progress[i-1]),path)
    const invert=t=>{
      if(main)return archSoffit(t)
      const d=2*(t*count%1)-1
      return waterLevel-.15+(height(t)-waterLevel-.33)*Math.sqrt(Math.max(0,1-d*d))
    }
    const at=(t,y,u)=>[a[0]+dx*t+dz*u/len,height(t)+y,a[1]+dz*t-dx*u/len]
    const yaw=Math.atan2(-dz,dx),rot=[0,yaw,0]
    if(!short){
      const shape=new T.Shape()
      shape.moveTo(0,height(0)-.075)
      for(let n=1;n<=parts;n++)shape.lineTo(n*len/parts,height(n/parts)-.075)
      for(let j=count*30;j>=0;j--){
        const t=j/(count*30)
        shape.lineTo(t*len,invert(t))
      }
      shape.closePath()
      const d=path.width-.37
      const arch=new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false}).translate(0,0,-d/2)
      const {position,normal,uv}=arch.attributes
      for(let i=0;i<position.count;i++){
        const face=Math.abs(normal.getZ(i))>.9
        uv.setXY(i,position.getX(i)/3.2,(face?position.getY(i):position.getZ(i))/3.2)
      }
      arch.rotateY(Math.atan2(-dz,dx))
      k.mesh(arch,stone,a[0],0,a[1]).name=main?'Hongqiao':`StoneArch_${path.id}_${i}`
      for(const s of [-1,1]){
        const off=s*(d/2+.025)/len
        const edge=t=>[a[0]+dx*t+off*dz,invert(t)+.096,a[1]+dz*t-off*dx]
        for(let j=0;j<count*26;j++)k.beam(j%2?0xede6d7:0xd9d2c2,edge(j/(count*26)),edge((j+1)/(count*26)),.159,true)
        for(let j=0;j<=count;j++){
          const t=j/count,h=height(t),x=a[0]+dx*t+dz*off,z=a[1]+dz*t-dx*off
          k.box(0xb6aa98,x,(h+waterLevel)/2-.22,z,.43,h-waterLevel+.08,.22,rot)
          k.box(0x8f9588,x,waterLevel+.13,z,.65,.42,.34,rot)
        }
      }
    }
    if(curved&&i>1){
      k.cyl(0xaba18d,a[0],height(0)-.064,a[1],path.width*.5,.34)
      k.cyl(0x948b7a,a[0],(height(0)+waterLevel)/2-.2,a[1],.49,height(0)-waterLevel+.09)
    }
    if(path===deyue)deyueDeck(k,path,at,yaw,deyueMaterials)
    if(main)hongDeck(k)
    for(let j=0;j<parts;j++){
      const [x,z]=mixPoint(a,b,(j+.5)/parts),h=height(j/parts),h2=height((j+1)/parts)
      const rot=new T.Quaternion().setFromUnitVectors(new T.Vector3(1,0,0),new T.Vector3(dx,0,dz).normalize())
      rot.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),Math.atan2(h2-h,len/parts)))
      k.box(main?0xbfbdb3:path.foot?0xd5c8ae:0xbcb8ae,x,(h+h2)/2-(main?.141:.054),z,Math.hypot(len/parts,h2-h)+.035,.33,path.width,rot)
      if(path===deyue)continue
      const a0=j/parts,a1=(j+1)/parts
      if(!main)for(let n=0;n<4;n++){
        const t=(j+n/4)/parts
        k.beam(0x918d81,at(t,.111,-path.width*.48),at(t,.111,path.width*.48),.013,true)
      }
      for(const s of [-1,1]){
        const offset=s*(path.width/2-.09)/len,post=t=>{
          const [u,v]=mixPoint(a,b,t);return [u+offset*dz,height(t)+1.12,v-offset*dx]
        }
        const start=post(j/parts),end=post((j+1)/parts)
        const edge=s*(path.width/2-.09),cap=0xe9e3d4
        k.beam(0xe8dfcf,start,end,.16,true);k.box(0xd4c7ae,start[0],h+.65,start[2],.24,1.35,.24,[0,yaw,0])
        k.beam(0x9d9381,at(a0,.196,edge),at(a1,.196,edge),.245,true)
        k.beam(0xf0e8d5,at(a0,.329,edge),at(a1,.329,edge),.11,true)
        k.beam(0x857c6d,at(a0,-.18,edge),at(a1,-.18,edge),.105,true)
        k.beam(0xe4d8bd,at(a0,.116,edge-s*.46),at(a1,.116,edge-s*.46),.048,true)
        k.box(0xc7b89f,...at(a0,.347,edge),.32,.46,.33,[0,yaw,0])
        k.box(cap,...at(a0,1.29,edge),.327,.105,.327,[0,yaw,0])
        if(!main){
          k.orb(cap,...at(a0,1.424,edge),.126,.151,.126)
          if(j===parts-1){
            k.box(0xd4c7ae,...at(a1,.675,edge),.24,1.35,.24,[0,yaw,0])
            k.box(cap,...at(a1,1.29,edge),.327,.105,.327,[0,yaw,0]);k.orb(cap,...at(a1,1.424,edge),.126,.151,.126)
          }
          if(!short){
            k.beam(0xd9cbb4,at(a0,.928,edge),at(a1,.928,edge),.075,true)
            for(const p of [.22,.78])k.box(0xeee5d5,...at((j+p)/parts,.643,edge),.085,.579,.113,[0,yaw,0])
            const rhombus=[[.27,.645],[.5,.901],[.73,.645],[.5,.386]]
            for(let n=0;n<4;n++){
              const [[u,y],[v,w]]=[rhombus[n],rhombus[(n+1)%4]]
              k.beam(0xe5dece,at((j+u)/parts,y,edge),at((j+v)/parts,w,edge),.074,true)
            }
          }
        }
        if(!curved&&(main||j>0&&j<parts-1)){
          const m=at((a0+a1)/2,0,edge)
          k.wall(m[0],m[2],len/parts+.04,.17,1.18,m[1],yaw)
        }
        if(main){
          k.box(0xe6e2d8,start[0],h+1.414,start[2],.289,.203,.289,rot)
          k.box(0xf3efe5,start[0],h+1.53,start[2],.267,.042,.267,rot)
          const lower=t=>{const v=post(t);v[1]-=.72;return v}
          k.beam(0xe8dfcf,lower(j/parts),lower((j+1)/parts),.12,true)
          for(let v=1;v<6;v++){
            const p=lower((j+v/6)/parts)
            k.box(0xe3dfd5,p[0],p[1]+.36,p[2],.093,.74,.093,rot)
          }
          if(j===parts-1){
            k.box(0xd4c7ae,end[0],h2+.65,end[2],.24,1.35,.24,rot)
            k.box(0xe9e3d4,end[0],h2+1.29,end[2],.327,.105,.327,rot)
            k.box(0xe6e2d8,end[0],h2+1.414,end[2],.289,.203,.289,rot)
            k.box(0xf3efe5,end[0],h2+1.53,end[2],.267,.042,.267,rot)
          }
        }
      }
    }
    if(main)for(let n=1;n<spans;n++){
      const t=n/spans,[px,pz]=mixPoint(a,b,t),top=height(t)-.12
      for(const side of [-1,1]){
        const off=side*(path.width/2-.17)/len,x=px+off*dz,z=pz-off*dx
        k.cyl(0xbdb5a8,x,(top+waterLevel-.22)/2,z,.29,top-waterLevel+.22)
        k.cyl(0xd8d1c2,x,top-.07,z,.344,.14)
        k.cyl(0xa6a190,x,waterLevel+.067,z,.38,.28)
      }
    }
  }
  k.building?.(null)
}
