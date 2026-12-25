import {geometry,joint,part} from '../../actors/avatar/avatar-mesh.js'
import * as T from 'three'

const armor=0xc9a46d,edge=0x937044,light=0xe0bf87,tread=0x30302d
const sand=0xb48e58,dust=0x9c815b,shadow=0x5a4936,steel=0x55554d,rubber=0x222321
const optic=0x293737,ink=0x35332d,hinge=0x796142
const plate=[0xc7a16a,0xcfac77,0xc8a26c,0xc29c66,0xc7a16c,0xc09b68,0xb89361]
const sides=[-1,1]
const wheelRadius=.225
const matte=new T.MeshLambertMaterial({vertexColors:true})

// Matching, clockwise courses in the XZ plane give the armour hard-edged
// planar faces. A narrow bevel can take a lighter colour than the plate.
function course(y,w,front,rear,cut,depth,back=.08){
  return [[-w+cut,y,front],[w-cut,y,front],[w,y,front+depth],[w,y,rear-back],
    [w-back,y,rear],[-w+back,y,rear],[-w,y,rear-back],[-w,y,front+depth]]
}
function shell(add,rows,shades){
  const positions=[],colors=[]
  function face(shade,a,b,c){
    positions.push(...a,...b,...c)
    colors.push(shade,shade,shade)
  }
  const base=rows[0],roof=rows.at(-1)
  for(let i=1;i<base.length-1;i++){
    face(shadow,base[0],base[i],base[i+1])
    face(shades.at(-1),roof[0],roof[i+1],roof[i])
  }
  for(let i=1;i<rows.length;i++){
    const lo=rows[i-1],hi=rows[i],tones=shades[i-1]
    for(let j=0;j<lo.length;j++){
      const k=(j+1)%lo.length,tone=Array.isArray(tones)?tones[j]:tones
      face(tone,lo[j],hi[j],hi[k]);face(tone,lo[j],hi[k],lo[k])
    }
  }
  const mesh=new T.BufferGeometry()
  mesh.setAttribute('position',new T.Float32BufferAttribute(positions,3));mesh.computeVertexNormals()
  add(armor,mesh,undefined,null,undefined,colors)
}

// The low run, inclined shoes and upper return form one closed belt per side.
const belt=[[-1.43,.035],[1.43,.035],[1.525,.055],[1.959,.327],[2.047,.415],[2.078,.548],
  [2.05,.684],[1.963,.782],[1.83,.818],[-1.83,.818],[-1.963,.782],[-2.05,.684],
  [-2.078,.548],[-2.047,.415],[-1.959,.327],[-1.525,.055]]
function tracks({block,line},side){
  const x=side*.978
  for(let j=0;j<belt.length;j++){
    const [z,y]=belt[j],[u,v]=belt[(j+1)%belt.length]
    const len=Math.hypot(u-z,v-y),n=Math.max(1,Math.round(len/.128)),a=-Math.atan2(v-y,u-z)
    const sn=Math.sin(a),cs=Math.cos(a),rot=[a,0,0]
    block(rubber,x,(y+v)/2,(z+u)/2,.415,.045,len+.018,0,rot)
    for(let i=0;i<n;i++){
      const f=(i+.5)/n,py=y+(v-y)*f,pz=z+(u-z)*f
      block(i%3?tread:0x3e3c36,x,py-.018*cs,pz-.018*sn,.458,.033,len/n*.91,0,rot)
      block(steel,x,py-.031*cs,pz-.031*sn,.435,.019,.022,0,rot)
      block(0x625c4d,x+side*.222,py,pz,.033,.068,.078,0,rot)
      if(Math.abs(pz)>1.43||py<.08)line(hinge,[x+side*.238,py,pz],[x+side*.247,py,pz],.018,.018,6)
    }
  }
  for(const z of [-1.822,1.822]){
    line(tread,[x-side*.19,.554,z],[x+side*.156,.554,z],.231,.231,18)
    line(edge,[x+side*.156,.554,z],[x+side*.171,.554,z],.191,.196,18)
    line(shadow,[x+side*.171,.554,z],[x+side*.185,.554,z],.149,.158,16)
    line(sand,[x+side*.185,.554,z],[x+side*.201,.554,z],.085,.09,12)
    for(let k=0;k<12;k++){
      const a=k*Math.PI/6
      block(steel,x+side*.133,.554+.237*Math.cos(a),z+.237*Math.sin(a),.06,.043,.049,0,[a,0,0])
    }
  }
}

function wheelArt({line,block}){
  const rim=(c,start,end,r,outer=r,n=20)=>line(c,[start,0,0],[end,0,0],outer,r,n)
  rim(rubber,-.154,.11,wheelRadius)
  rim(dust,.11,.121,.205,.199)
  rim(armor,.121,.133,.194,.188)
  rim(edge,.133,.135,.171,.172)
  rim(0x694f32,.135,.137,.151)
  rim(0xa9824e,.137,.144,.14,.126)
  rim(hinge,.144,.17,.075,.064,12)
  rim(sand,.17,.178,.047,.043,12)
  for(let j=0;j<8;j++){
    const a=j*Math.PI/4,y=Math.cos(a),z=Math.sin(a)
    block(shadow,.146,y*.099,z*.099,.012,.019,.019,0,[a,0,0])
    block(light,.154,y*.099,z*.099,.007,.012,.012,0,[a,0,0])
  }
}

// Raised stencil strokes are legible from either flank, even offline at low LOD.
function number13({block},side,z){
  const stroke=(u,y,w,h,angle=0)=>block(ink,side*1.234,y,z-side*u,.006,h,w,0,[side*angle,0,0])
  stroke(-.079,.697,.027,.232)
  stroke(-.104,.786,.024,.075,.82)
  for(const y of [.585,.7,.814])stroke(.056,y,.113,.024)
  for(const y of [.643,.758])stroke(.116,y,.026,.096)
  for(const sign of sides)stroke(sign*.077,.906,.029,.184,sign*1.07)
}

function partySalute(scene,muzzle,barrel){
  const group=joint(scene,'TankSalute'),piece=new T.Object3D(),color=new T.Color()
  const palette=[0xffc329,0xf44866,0x15c7b7,0x468bff,0xff7e39,0xfff3a1]
  const star=new T.Shape()
  for(let i=0;i<10;i++){
    const a=i*Math.PI/5,r=i%2?.42:1
    star[i?'lineTo':'moveTo'](r*Math.sin(a),r*Math.cos(a))
  }
  star.closePath()
  const paper=new T.MeshBasicMaterial({side:T.DoubleSide})
  const batches=[new T.InstancedMesh(new T.PlaneGeometry(.085,.185),paper,124),
    new T.InstancedMesh(new T.ShapeGeometry(star),paper,28)]
  for(const batch of batches){
    batch.frustumCulled=false
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
    for(let i=0;i<batch.count;i++)batch.setColorAt(i,color.set(palette[i%palette.length]))
    group.add(batch)
  }
  const lifetime=2.45
  let fired=-Infinity
  group.visible=false
  function ready(t){return t-fired>=lifetime}
  function stop(){group.visible=false;barrel.position.z=0;fired=-Infinity}
  function animate(t){
    if(!group.visible)return
    if(ready(t))return stop()
    const age=t-fired,spread=1-Math.exp(-3*age)
    barrel.position.z=.19*Math.max(0,1-age/.24)
    // The spray expands quickly, then slows as the paper flutters down.
    for(const batch of batches){
      for(let i=0;i<batch.count;i++){
        const a=i*2.4,r=spread*Math.sqrt((i*37%101)/101),spin=age*(3+i%9)
        const x=r*4.3*Math.cos(a)+.19*age*Math.sin(a+spin)
        const y=spread*(1.75+1.65*r*Math.sin(a))-1.02*age*age
        piece.position.set(x,y,-spread*(1.4+i%14*.32))
        piece.rotation.set(spin,a+spin*.65,spin*.44)
        const size=batch===batches[1]?.16:.94
        piece.scale.setScalar(size*Math.min(1,(lifetime-age)*2))
        piece.updateMatrix();batch.setMatrixAt(i,piece.matrix)
      }
      batch.instanceMatrix.needsUpdate=true
    }
  }
  function salute(t){
    if(!ready(t))return false
    muzzle.getWorldPosition(group.position);muzzle.getWorldQuaternion(group.quaternion)
    fired=t;group.visible=true;animate(t)
    return true
  }
  function dispose(){
    group.removeFromParent();paper.dispose()
    for(const batch of batches){batch.geometry.dispose();batch.dispose()}
  }
  return {salute,animate,stop,ready,dispose}
}

// One tracked vehicle, shared by the driving and parked states.
export function campusTank(scene){
  const root=joint(scene,'CampusTank'),turret=joint(root,'Turret',0,1.22,.06)
  const body=part(root,'tank:body',art=>{
    const {add,block,line}=art
    shell(add,[course(.217,.738,-1.59,1.71,.07,.19),course(.71,.83,-2.057,1.99,.08,.14),
      course(.824,.861,-2.084,2.051,.068,.12),course(1.051,.84,-1.345,1.982,.099,.191)],
    [0x82603e,edge,armor,armor])
    shell(add,[course(.94,.84,-1.556,1.95,.1,.2),course(1.134,.863,-1.154,1.87,.093,.168),
      course(1.162,.83,-1.11,1.83,.108,.16)],[sand,light,armor])
    for(const s of sides){
      tracks(art,s)
      // The skirt stops above the wheel hubs. Individual plates share a dark backing seam.
      block(shadow,s*1.168,.742,.096,.088,.451,3.634)
      const ends=[-1.798,-1.281,-.767,-.218,.338,.891,1.438,1.96]
      for(let i=0;i<7;i++){
        const z=(ends[i]+ends[i+1])/2,w=ends[i+1]-ends[i]-.012,h=i===0?.517:.501
        block(plate[i],s*1.205,1.012-h*.5,z,.052,h,w,.007)
        block(light,s*1.222,1.009,z,.016,.012,w-.012)
        block(edge,s*1.228,1.019-h,z,.009,.015,w-.011)
        for(const a of sides){
          const pin=z+a*(w/2-.042)
          for(const y of [.556,.954])line(hinge,[s*1.231,y,pin],[s*1.239,y,pin],.013,.013,6)
          line(sand,[s*1.213,1.015,pin-.037],[s*1.213,1.015,pin+.037],.022,.022,8)
        }
        if(i===1)number13(art,s,z)
        if(i===0||i===5){
          block(shadow,s*1.234,.674,z,.009,.079,.053)
          block(dust,s*1.241,.668,z,.008,.042,.027)
        }
      }
      block(sand,s*.97,.962,.075,.477,.086,3.837)
      for(let i=0;i<6;i++){
        const z=1.59-i*.565
        block(i%2?armor:0xc29e68,s*.998,1.019,z,.41,.044,.548)
        block(hinge,s*1.157,1.043,z-.191,.069,.012,.055)
      }
      // Bent leading mudguards and recessed lamp housings.
      block(steel,s*.974,.913,-1.917,.522,.072,.369,.018,[-.28,0,0])
      block(tread,s*.974,.797,-2.076,.517,.153,.052,.012,[-.18,0,0])
      block(dust,s*.974,.956,-1.819,.509,.039,.079,0,[-.28,0,0])
      block(steel,s*.974,.873,2.01,.491,.114,.154,.016,[.29,0,0])
      block(ink,s*.68,.881,-1.963,.245,.104,.169,.012)
      for(const d of [-.051,.051]){
        const x=s*.68+d
        line(steel,[x,.88,-2.04],[x,.88,-2.06],.045,.046,10)
        line(0xafa68e,[x,.88,-2.06],[x,.88,-2.065],.036,.036,10)
      }
      block(sand,s*.68,.952,-1.955,.249,.027,.207,0,[-.095,0,0])
      for(let i=0;i<4;i++)block(shadow,s*(.405+i*.066),.687,-2.04,.032,.078,.022,0,[-.71,0,0])
      for(const dx of [-.052,.052])block(edge,s*.54+dx,.475,-1.862,.041,.082,.15,0,[-.6,0,0])
      line(steel,[s*.54-.074,.47,-1.942],[s*.54+.074,.47,-1.942],.021,.023,8)
      block(ink,s*.743,.704,2.034,.204,.111,.084)
      block(0x843b27,s*.743,.71,2.079,.112,.051,.017)
      block(sand,s*.947,1.081,1.401,.306,.079,.806,.012)
      for(let j=0;j<10;j++)block(hinge,s*.947,1.125,1.068+.074*j,.242,.016,.038)
    }
    block(shadow,0,.763,2.048,1.176,.337,.069)
    for(let j=-8;j<=8;j++)block(steel,j*.066,.75,2.089,.029,.278,.038,0,[0,0,-.12])
    for(let j=0;j<8;j++)block(hinge,0,1.167,1.205+j*.071,1.27,.019,.037)
    for(const s of sides)block(sand,s*.327,.968,-1.659,.547,.026,.605,0,[-.276,0,0])
    block(edge,0,.767,-2.083,.19,.071,.026)
    block(dust,0,.786,-2.099,.119,.029,.008)
    line(edge,[0,1.129,0],[0,1.213,0],.758,.81,32)
    line(shadow,[0,1.207,0],[0,1.248,0],.729,.755,32)
  },matte)
  body.name='Sand armour and track shoes'
  const wheels=[],rims=new T.InstancedMesh(geometry('tank:wheel',wheelArt),matte,14)
  rims.name='Road wheel assemblies';rims.castShadow=rims.receiveShadow=true
  rims.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(rims)
  for(const s of sides)for(let i=-3;i<=3;i++){
    const wheel=joint(root,'TrackWheel',s*1.004,.282,i*.47)
    wheel.rotation.order='XYZ';wheel.rotation.y=s<0?Math.PI:0
    wheels.push(wheel)
  }
  let wheelDistance=NaN
  function roll(distance){
    if(wheelDistance===distance)return
    wheelDistance=distance
    for(let i=0;i<wheels.length;i++){
      const wheel=wheels[i]
      wheel.rotation.x=-distance/wheelRadius;wheel.updateMatrix();rims.setMatrixAt(i,wheel.matrix)
    }
    rims.instanceMatrix.needsUpdate=true
  }
  roll(0)
  const crown=part(turret,'tank:cupola',({add,block,line})=>{
    line(rubber,[0,-.027,0],[0,.046,0],.71,.713,32)
    // Broad cheeks with a swept planform and a thin lower lip.
    shell(add,[course(.039,.85,-1.041,1.194,.6,.463,.123),course(.119,1.009,-1.26,1.251,.747,.562,.109),
      course(.166,1.032,-1.264,1.247,.764,.57,.105),course(.528,.903,-.914,1.177,.65,.478,.091),
      course(.561,.862,-.878,1.149,.618,.462,.086)],
    [edge,sand,[sand,0xd6af75,armor,edge,sand,edge,armor,0xd6af75],light,0xd0ad75])
    block(shadow,0,.343,-.985,.466,.394,.295,.035)
    block(sand,0,.375,-1.097,.429,.308,.239,.041)
    // Stowage bins set back from the front face with external hand rails.
    for(const s of sides){
      block(edge,s*.954,.331,.68,.126,.363,.906,.012,[0,0,s*.092])
      block(0x796546,s*1.012,.356,.708,.067,.294,.848,.006)
      block(armor,s*.983,.526,.69,.159,.036,.894)
      for(const z of [.309,.787,1.084]){
        block(hinge,s*1.052,.36,z,.019,.318,.026)
        block(steel,s*1.066,.474,z,.019,.046,.057)
      }
      line(sand,[s*1.075,.168,.075],[s*1.075,.168,1.284],.018,.018,7)
      for(const z of [.08,.648,1.27])line(edge,[s*.934,.121,z],[s*1.081,.168,z],.016)
      line(hinge,[s*.865,.149,1.307],[s*1.082,.169,1.272],.017)
      block(sand,s*.926,.316,-.138,.072,.245,.386,.019,[0,0,s*.258])
      for(const z of [-.278,.002])line(shadow,[s*.972,.29,z],[s*1.016,.29,z],.02,.021,8)
      for(let i=0;i<4;i++){
        const z=-.433+.073*i
        line(hinge,[s*.869,.418,z],[s*.963,.502,z-.055],.036,.033,8)
        line(steel,[s*.963,.502,z-.055],[s*.972,.51,z-.061],.03,.031,8)
      }
      line(hinge,[s*.685,.569,.306],[s*.685,.569,.65],.012)
      for(const z of [.306,.65])line(hinge,[s*.685,.522,z],[s*.685,.575,z],.011)
      const x=s*.739,z=.958
      line(shadow,[x,.548,z],[x,.672,z],.032,.049,8)
      line(tread,[x,.654,z],[s*.786,s===1?1.487:1.378,1.019],.004,.009,6)
    }
    for(const y of [.184,.296,.456])line(hinge,[-.94,y,1.337],[.94,y,1.337],.016,.016,8)
    for(const x of [-.9,-.52,0,.52,.9])line(hinge,[x,.143,1.284],[x,.482,1.34],.015)
    for(const x of [-.58,-.17,.24,.618])block(0x766346,x,.352,1.225,.377,.238,.152,.019)
    // Hatches, periscopes and a compact roof station.
    for(const s of sides){
      const x=s*.353,z=s>0?.28:.093
      line(edge,[x,.548,z],[x,.637,z],.255,.279,24)
      line(light,[x,.635,z],[x,.661,z],.247,.255,24)
      for(let i=-2;i<=2;i++){
        const a=i*.586
        block(optic,x+Math.sin(a)*.254,.602,z-Math.cos(a)*.254,.079,.044,.039,0,[0,-a,0])
      }
    }
    block(sand,-.394,.666,-.432,.222,.19,.255,.018,[-.11,0,0])
    block(steel,-.394,.685,-.569,.178,.111,.036)
    block(optic,-.394,.69,-.593,.143,.079,.015)
    block(light,-.394,.771,-.478,.241,.031,.259)
    line(hinge,[.348,.637,.286],[.348,.756,.286],.147,.173,16)
    line(sand,[.348,.745,.286],[.348,.785,.286],.177,.164,16)
    block(edge,.351,.854,.231,.225,.153,.342,.025)
    block(armor,.328,.934,.215,.246,.046,.354,.009)
    block(hinge,.196,.833,.222,.097,.209,.24,.012)
    line(tread,[.353,.864,.074],[.353,.874,-.399],.016,.034,10)
    line(steel,[.353,.874,-.374],[.353,.878,-.441],.023,.025,10)
    for(const z of [.163,.328]){
      line(armor,[.445,.861,z],[.524,.861,z],.07,.073,12)
      line(shadow,[.522,.861,z],[.531,.861,z],.046,.048,10)
    }
    block(armor,.498,.656,-.346,.131,.176,.178,.015)
    line(steel,[.498,.698,-.415],[.498,.727,-.692],.025,.035,10)
  },matte)
  crown.name='Wedge turret'
  const cannon=joint(turret,'TankCannon',0,.4,-.94)
  const barrel=part(cannon,'tank:barrel',({line,add,block})=>{
    const tube=(shade,a,b,r,r2=r)=>line(shade,[0,0,-a],[0,0,-b],r2,r,24)
    tube(edge,0,.315,.154,.15);tube(armor,.27,.469,.152,.118)
    tube(sand,.464,1.117,.116,.101);tube(armor,1.106,1.385,.101,.098)
    tube(edge,1.38,1.485,.104,.136);tube(armor,1.48,1.868,.136,.129)
    tube(sand,1.868,1.95,.129,.086);tube(armor,1.949,2.692,.087,.075)
    for(const [z,r] of [[.45,.124],[.693,.119],[1.107,.108],[1.526,.14],[1.832,.134],[2.612,.086]]){
      tube(edge,z,z+.012,r);tube(light,z+.012,z+.023,r)
    }
    tube(sand,2.69,2.763,.076,.087);tube(steel,2.763,2.801,.087,.088)
    add(sand,new T.RingGeometry(.062,.088,24),new T.Vector3(0,0,-2.802),[0,Math.PI,0])
    tube(0x151512,2.801,2.803,.061)
    block(hinge,0,.086,-2.654,.053,.043,.142,.005)
    block(shadow,0,.103,-2.676,.032,.027,.038)
  },matte)
  const muzzle=joint(barrel,'Muzzle',0,0,-2.803)
  const lamps=part(root,'tank:lamps',({block})=>{
    for(const s of sides)for(const offset of [-.051,.051])block(0xfff2c9,s*.68+offset,.88,-2.069,.067,.055,.012,.003)
  })
  const placed={y:0,yaw:0,distance:0}
  function place(p,yaw,distance=0,aim=0,lights=false,elevation=0){
    root.position.set(p.x,p.y,p.z);root.rotation.y=-yaw
    placed.y=p.y;placed.yaw=yaw;placed.distance=distance
    roll(distance)
    turret.rotation.y=-aim
    cannon.rotation.x=elevation
    lamps.visible=lights
  }
  const effect=partySalute(scene,muzzle,barrel)
  // Twenty-six tonnes on torsion bars: the bow lifts on the throttle, dives on
  // the brakes, rocks after a shot and chatters over the paving.
  const sway={last:null,distance:0,yaw:0,speed:0,pitch:0,rate:0,roll:0}
  root.rotation.order='YXZ'
  function animate(t){
    effect.animate(t)
    const dt=sway.last===null?0:t-sway.last,travel=placed.distance-sway.distance
    const turned=Math.atan2(Math.sin(placed.yaw-sway.yaw),Math.cos(placed.yaw-sway.yaw))
    Object.assign(sway,{last:t,distance:placed.distance,yaw:placed.yaw})
    if(!(dt>0)||dt>.25||Math.abs(travel)>3){if(dt)rest();return}
    for(let left=dt;left>1e-6;){
      const h=Math.min(left,1/120);left-=h
      const speed=T.MathUtils.damp(sway.speed,travel/dt,9,h),pull=T.MathUtils.clamp((speed-sway.speed)/h,-11,11)
      sway.speed=speed
      sway.rate+=((.0062*pull-sway.pitch)*88-sway.rate*8.6)*h
      sway.pitch+=sway.rate*h
      sway.roll=T.MathUtils.damp(sway.roll,T.MathUtils.clamp(turned/dt*speed*.0046,-.04,.04),6,h)
    }
    const shiver=Math.min(1,Math.abs(sway.speed)/5)
    root.rotation.x=sway.pitch+.0022*shiver*Math.sin(placed.distance*28.8)
    root.rotation.z=sway.roll+.0016*shiver*Math.sin(placed.distance*21.3+1)
    root.position.y=placed.y+.007*shiver*Math.sin(placed.distance*14.4)
  }
  function rest(){
    sway.speed=sway.pitch=sway.rate=sway.roll=0;root.rotation.x=root.rotation.z=0
  }
  function salute(t){
    const fired=effect.salute(t)
    if(fired)sway.rate+=.34*Math.cos(turret.rotation.y)
    return fired
  }
  return {root,place,muzzle,animate,stop(){effect.stop();sway.last=null;rest()},ready:effect.ready,salute,
    dispose(){root.removeFromParent();rims.dispose();effect.dispose()}}
}
