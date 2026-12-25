import {roads,lanes,footprints,insideBlock,walkable,wet,ground,nearPath,civicObstacle,fields,contains,nearFence,bridges} from '../map/layout.js'

// Road centrelines come from the campus plan. The hardware, paint and street
// furniture are inferred. All audit dimensions are world-axis bounding boxes.
const ink=0x373f42,steel=0x818d91,white=0xe5e4d8,amber=0xe5ad39,green=0x267567
const sides=[-1,1]
const services=[
  // road, segment, distance along segment, side, kind
  [441600846,2,33,1,'parcel'],[441600846,3,30,1,'pickup'],[441600846,3,71,1,'bin'],
  [441600942,2,19,-1,'parcel'],[441600942,4,16,1,'bin'],[441600942,5,17,-1,'hydrant'],
  [441600824,2,29,1,'bin'],[441600824,4,44,-1,'parcel'],
  [1234356430,2,117,1,'bin'],[1234356430,4,123,-1,'hydrant'],
  [441600904,1,152,-1,'bin'],[441600904,4,84,-1,'hydrant'],
  [441600783,1,67,-1,'bin'],[441600783,1,125,-1,'pickup']
]
const spans={bin:[1.22,.64,1.16],parcel:[3.31,.82,2.27],pickup:[2.75,.88,2.13],hydrant:[.57,.49,.91]}

function fixture(k,kind,w,d,h){
  k.scenery?.(kind)
  const {box,cyl}=k
  box(0xb4b1a6,0,-.028,0,w+.18,.19,d+.19)
  k.wall(0,0,w,d,h)
  if(kind==='hydrant'){
    cyl(ink,0,.137,0,.202,.141);cyl(0xb33c2b,0,.46,0,.108,.591)
    for(const y of [.203,.668,.761])cyl(0xc74629,0,y,0,.139,.049)
    cyl(amber,0,.807,0,.046,.091)
    cyl(0xc33a2c,0,.471,0,.076,.442,[0,0,Math.PI/2])
    for(const s of sides)cyl(steel,s*.23,.471,0,.086,.077,[0,0,Math.PI/2])
  }else if(kind==='bin'){
    box(ink,0,.58,0,1.168,.996,.569)
    for(const s of sides){
      const x=s*.285
      box(s<0?0x2d7198:green,x,.446,.016,.551,.728,.568)
      box(0x1c2427,x,.914,.05,.499,.183,.484)
      box(steel,x,.827,.277,.502,.042,.09)
      for(const a of sides)box(white,x+a*.046,.63,.306,.092,.026,.018,[0,0,a*.83])
      box(white,x,.587,.306,.159,.021,.018)
    }
    box(steel,0,1.092,0,1.219,.081,.643)
  }else if(kind==='parcel'){
    box(ink,0,1.123,0,3.22,2.09,.723)
    for(let j=-3;j<=3;j++)for(let i=0;i<6;i++){
      if(!j&&i>=2&&i<5)continue
      const x=j*.452,y=.279+i*.301
      box((i+j)%3?0xefece4:0xc8d6d1,x,y,.37,.437,.286,.04)
      box(steel,x+.167,y,.396,.034,.056,.015)
      box(green,x-.159,y+.079,.396,.082,.027,.014)
    }
    box(0x82b9c8,0,1.306,.37,.315,.423,.039)
    for(let i=-1;i<=1;i++)box(white,0,1.33+i*.081,.396,.234,.026,.015)
    box(green,0,2.034,.02,3.31,.266,.781)
    if(typeof document!=='undefined')k.sign('校园快递柜',0,2.031,.424,1.21,.222)
    box(ink,0,2.202,0,3.31,.095,.811)
  }else{
    for(const s of sides)for(const a of sides)box(ink,s*1.284,1.03,a*.325,.054,1.974,.054)
    for(const y of [.357,.877,1.397]){
      box(steel,0,y,0,2.633,.057,.724)
      for(let j=-2;j<=2;j++){
        if((j===-1&&y<1)||j===2)continue
        const x=j*.479,c=j%2?0xdfb576:0xf5e5c4
        box(c,x,y+.174,0,.309,.287,.272)
        for(const a of sides)box(c,x+a*.065,y+.354,.021,.019,.114,.02)
        box(c,x,y+.411,.021,.144,.018,.019);box(white,x,y+.196,.141,.092,.117,.009)
      }
    }
    box(green,0,1.936,0,2.75,.193,.87)
    if(typeof document!=='undefined')k.sign('外卖取餐架',0,1.94,.44,1.021,.171)
  }
  k.scenery?.(null)
}

function frame(road,i){
  const [x,z]=road.points[i-1],[u,v]=road.points[i],length=Math.hypot(u-x,v-z)
  const yaw=Math.atan2(v-z,u-x),c=Math.cos(yaw),s=Math.sin(yaw)
  return {length,yaw,at:(t,b)=>[x+c*t-s*b,z+s*t+c*b]}
}

function clear(x,z){
  return walkable(x,z)&&!wet(x,z)&&Math.abs(ground(x,z))<.006&&!nearFence(x,z)&&
    !footprints.some(b=>x>=b.box.left&&x<=b.box.right&&z>=b.box.top&&z<=b.box.bottom&&insideBlock(b,x,z))
}

export function streets(k){
  const audit=[]
  function record(kind,x,z,w,d,a){
    const c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a))
    const item={kind,x,z,w:w*c+d*s,d:d*c+w*s}
    for(const u of sides)for(const v of sides)if(!clear(x+u*item.w/2,z+v*item.d/2))return false
    if(!clear(x,z))return false
    audit.push(item);return true
  }
  for(const [id,i,t,side,kind] of services){
    const road=roads.find(r=>r.id===id),[w,d,h]=spans[kind],{at,yaw}=frame(road,i)
    const a=yaw+(side===1?Math.PI:0)
    const [x,z]=at(t,side*(road.width/2+1.29))
    if(lanes.some(l=>nearPath(l,x,z,l.id===id?.71:w/2+.78))||civicObstacle(x,z,w/2+.46)||fields.some(f=>contains(f.ring,x,z)))continue
    if(record(kind,x,z,w+.18,d+.19,a))k.local(x,z,1,1,1,()=>fixture(k,kind,w,d,h),a,'StreetServices')
  }
  const {box,cyl}=k
  for(const road of roads){
    if(road.foot||road.bridge||road.width<6||(!road.name&&!road.centerline&&![441600824,441600846].includes(road.id)))continue
    for(let i=1;i<road.points.length;i++){
      const {at,yaw,length}=frame(road,i),edge=road.width/2,rot=[0,-yaw,0]
      if(length<25)continue
      // The existing road surface supplies the dashed centreline. Break the
      // edge strips at footpaths, junctions, bridge ramps and vehicle entrances.
      for(let t=9;t<length-7;t+=6){
        const [x,z]=at(t,0)
        if(bridges.some(r=>nearPath(r,x,z,10))||lanes.some(l=>l.id!==road.id&&nearPath(l,x,z,3.3)))continue
        for(const side of sides){
          const [u,v]=at(t,side*(edge-.357))
          if(lanes.some(l=>l.id!==road.id&&nearPath(l,u,v,3.18))||!record('edge',u,v,5.96,.092,yaw))continue
          box(0xe2e0d6,u,-.006,v,5.96,.009,.092,rot,false)
          const [a,b]=at(t,side*(edge-.044))
          if(record('curb',a,b,5.96,.164,yaw)){
            for(const offset of [-2,0,2]){
              const [px,pz]=at(t+offset,side*(edge-.044))
              box(0xaeada6,px,-.026,pz,1.967,.13,.164,rot,false)
            }
          }
          if(t%30===9&&side===1){
            const [px,pz]=at(t,edge-.674)
            if(record('drain',px,pz,.812,.442,yaw)){
              box(ink,px,-.002,pz,.812,.018,.442,rot,false)
              for(let j=-5;j<=5;j++){
                const [gx,gz]=at(t+j*.069,edge-.674)
                box(steel,gx,.012,gz,.028,.014,.408,rot,false)
              }
            }
          }
        }
        if(t%42===15){
          const [u,v]=at(t,-edge*.41)
          if(!record('manhole',u,v,.74,.74,0))continue
          cyl(ink,u,-.006,v,.369,.024);cyl(0x626969,u,.006,v,.331,.015)
          for(let j=-3;j<=3;j++){
            const [a,b]=at(t,-edge*.41+j*.073)
            box(ink,a,.016,b,.542-.039*Math.abs(j),.007,.018,rot,false)
          }
        }
        if(t===21&&length>56&&road.width===6&&record('speedCushion',x,z,.414,4.84,yaw)){
          for(let j=-5;j<=5;j++){
            const [u,v]=at(t,j*.44)
            box(j%2?ink:amber,u,.009,v,.414,.059,.433,rot,false)
            for(const side of sides){
              const [a,b]=at(t+side*.17,j*.44)
              box(white,a,.041,b,.038,.008,.086,rot,false)
            }
          }
        }
      }
    }
  }
  // Painted bicycle bays use the same rack pitch as the game fleet. Flush with
  // the pavers, they remain usable after a player moves a bike elsewhere.
  for(const [x,z,angle] of [[-11,22,0],[427,-28,Math.PI/2],[19,-483,Math.PI]]){
    if(!record('bikeBay',x,z,5.58,2.35,angle))continue
    k.local(x,z,1,1,1,()=>{
      for(let i=-2;i<=2;i++)box(white,i*1.38,-.008,0,.047,.009,2.288,null,false)
      for(const side of sides)box(white,0,-.008,side*1.144,5.56,.009,.054,null,false)
    },angle,'CycleBays')
  }
  return audit
}
