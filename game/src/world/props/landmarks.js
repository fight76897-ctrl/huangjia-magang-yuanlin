import * as T from 'three'
import {terraces,pavilion,locationOf,guixin,libraryArcade} from '../map/layout.js'
import {zijing,hallAxes} from '../map/official-plan.js'
import {paint} from '../../shared/utils/draw.js'
import {patina,glazedTile,reflectedTrees} from '../../shared/materials/photo-surfaces.js'

const granite=0xcac6ba,white=0xeee7d5,red=0x9c3926,rose=0xc15d38,dark=0x552e29,glaze=0x2b554e,brass=0xc49754

// Offset along the facade's local tangent and outward normal, preserving the measured skew.
export function frontSteps(k,id){
  const {x,z,c,s,w,rise,steps,tread,landing,h,yaw,rest=0}=terraces[id]
  const rotation=[0,-yaw,0]
  const at=(u,y,v)=>[x+u*c-v*s,y,z+u*s+v*c]
  function box(color,u,y,v,width,dy,d){k.box(color,...at(u,y,v),width,dy,d,rotation)}
  box(white,0,h/2,landing/2,w,h,landing+.24)
  for(let j=0;j<steps;j++){
    const top=h-j*rise,d=landing+tread*(j+.5)+(j>=steps/2?rest:0)
    box(id===1?0xaaa9a6:granite,0,top/2,d,w,top,tread+.004)
    box(id===1?0xd4d2c9:white,0,top-.018,d+tread*.5,w,.036,.056)
  }
  const mid=landing+tread*steps/2
  if(rest)box(granite,0,h/4,mid+rest/2,w,h/2,rest+.02)
  for(const sign of [-1,1]){
    for(const [edge,half] of id===1?libraryArcade.beds:[[w/2-.19],[w/2-4]]){
      if(id===1){
        // The planted strips on the stair are bounded by sloped stone copings.
        const u=sign*edge,run=steps*tread,stone=0xdcdad2
        for(let j=0;j<steps;j++){
          const d=landing+tread*(j+.5),y=h-j*rise+.44
          const [px,,pz]=at(u,0,d)
          k.wall(px,pz,half*2+.26,tread+.004,y+.58,0,-yaw)
          box(granite,u,y/2,d,half*2,y,tread+.007)
          box(0x4c612d,u,y+.18,d,half*2-.33,.39,tread+.01)
          for(const side of [-1,1]){
            const col=[0x5f7f34,0x435f2d,0x78953c,0x526e33][(j*3+side+sign+4)%4]
            k.blob(col,...at(u+side*half*.32,y+.34+.05*Math.sin(5*j+side),d),half*.61,.31,.42,[0,j,0])
          }
        }
        for(const side of [-1,1]){
          const centre=u+half*side
          for(const [dy,width] of [[.43,.26],[.63,.31]])k.beam(stone,at(centre,h+dy,landing),at(centre,dy,landing+run),width,true)
          for(let j=0;j<=steps;j+=6){
            const d=landing+tread*j,y=h-rise*j
            box(stone,centre,y+.54,d,.35,1.07,.41)
            box(white,centre,y+1.06,d,.41,.11,.46)
          }
        }
        for(const j of [0,steps])box(stone,u,h-rise*j+.38,landing+j*tread,half*2,.75,.23)
        continue
      }
      for(let j=0;j<=steps;j+=2){
        const d=landing+tread*j+(j>steps/2?rest:0),y=h-j*rise
        box(white,edge*sign,y+.43,d,.24,1.05,.24)
        k.orb(granite,...at(edge*sign,y+1,d),.15,.18,.15)
      }
      for(const y of [.31,.84]){
        const line=[[landing,h],[mid,h/2],[mid+rest,h/2],[landing+steps*tread+rest,0]]
        for(let i=1;i<line.length;i++)k.beam(granite,...line.slice(i-1,i+1).map(([v,r])=>at(edge*sign,r+y,v)),.135,true)
      }
    }
  }
}

// A radial roof uses an eased height profile and separate profile rings for the exposed soffit.
function circularRoof(k,mat,x,z,y,r,inner,rise,spokes){
  const verts=[],uvs=[],indices=[],rows=9,segments=spokes*6
  const pt=(u,t)=>{
    const a=u*2*Math.PI,radius=T.MathUtils.lerp(r,inner,t)
    const up=rise*(.48*t+.52*t*t)+(spokes===6?.12:.013)*(1-t)**3*Math.cos(a*spokes)
    return [x+Math.sin(a)*radius,y+up,z+Math.cos(a)*radius]
  }
  for(let j=0;j<=rows;j++)for(let i=0;i<=segments;i++){
    const u=i/segments,t=j/rows,n=j*(segments+1)+i
    verts.push(...pt(u,t));uvs.push(u*spokes*2.5,t*(r-inner)/1.25)
    if(i<segments&&j<rows)indices.push(n,n+1,n+segments+1,n+1,n+segments+2,n+segments+1)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));geo.setIndex(indices);geo.computeVertexNormals()
  k.mesh(geo,mat,0,0,0).name='Radial glazed roof'
  for(let i=0;i<spokes;i++)for(let j=0;j<rows;j++)k.beam(spokes===6?0x893e29:0xb85725,pt(i/spokes,j/rows),pt(i/spokes,(j+1)/rows),.078,true)
}

// DJI_0854 shows a double green roof, red gallery and an open approach from
// the brick walk. Both roofs share an octagonal grid with the post ring.
function mudanPavilion(k){
  const {box,beam,cyl,wall}=k,pi=Math.PI,n=8,step=2*pi/n
  wall(0,0,6.3,6.3,.36,3.72)
  const tile=glazedTile(0x486846,true),ridge=0x344f38,beamRed=0x863c32
  const at=(i,d,h)=>[Math.sin(i*step)*d,h,Math.cos(i*step)*d]
  const mat=new T.MeshStandardMaterial({color:0xd6cec2,roughness:.87})
  k.mesh(new T.CylinderGeometry(4.51,4.62,.21,n,1,false,step/2),mat,0,-.029,0).name='牡丹亭'
  // Shallow granite courses keep both open bays level with the walking plane.
  for(let i=0;i<n;i++){
    const rot=[0,i*step,0]
    box(0xb4ab9d,...at(i,4.12,.026),3.45,.104,.18,rot,false)
    box(0x958d82,...at(i,3.94,.077),3.25,.004,.026,rot,false)
    box(0xb6aea0,...at(i+.5,3.69,.077),.018,.004,1.11,[0,(i+.5)*step,0],false)
  }
  for(const side of [-1,1]){
    for(let j=0;j<2;j++){
      const z=side*(4.38+j*.36),top=.046-j*.03
      box(0x988f83,0,top-.073,z,2.55,.106,.36,null,false)
      for(let s=-1;s<=1;s++)box(s===0?0xd3cabc:granite,s*.86,top-.014,z,.851,.028,.36,null,false)
      box(white,0,top-.003,z+side*.18,2.57,.012,.026,null,false)
      for(const x of [-1.39,1.39]){
        box(0xaba398,x,top-.018,z,.21,.2,.36)
        box(0xe0d7c8,x,top+.098,z,.238,.042,.36)
      }
    }
  }
  function roof(base,r,inner,rise){
    const verts=[],uv=[],ix=[],rows=8,cols=16
    for(let j=0;j<n;j++){
      const pt=(u,t)=>{
        const theta=(u-.5)*step,edge=Math.abs(u*2-1)**4,tip=(1-t)**3*edge
        const radius=(r*(1-t)+inner*t)*Math.cos(step/2)/Math.cos(theta)+.14*tip
        return at(j+u-.5,radius,base+rise*(.32*t+.68*t*t)+.58*tip)
      }
      for(let v=0;v<=rows;v++)for(let i=0;i<=cols;i++){
        const u=i/cols,t=v/rows,a=verts.length/3
        verts.push(...pt(u,t));uv.push(u*r*.52,t*1.78)
        if(i<cols&&v<rows)ix.push(a,a+1,a+cols+1,a+1,a+cols+2,a+cols+1)
        if(!v&&i<cols){
          const p=pt(u,0),q=pt((i+1)/cols,0)
          beam(ridge,p,q,.115,true)
          cyl(0x596d48,...p,.061,.125,[pi/2,j*step,0])
          p[1]-=.145;q[1]-=.145;beam(0x553529,p,q,.154,true)
        }
        if(!i&&v<rows)beam(ridge,pt(0,t),pt(0,(v+1)/rows),.136)
      }
      const finial=at(j-.5,r+.33,base+.91)
      beam(ridge,pt(0,0),finial,.085);k.orb(0x749065,...finial,.07,.12,.07)
      for(let i=0;i<7;i++)beam(dark,at(j+(i-3)*.126,r*.49,base+.055),pt((i+.5)/7,0),.085,true)
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals()
    k.mesh(g,tile,0,0,0).name='Mudan_GreenTile_'+base
  }
  for(let i=0;i<n;i++){
    const [x,,z]=at(i+.5,3.41,0)
    cyl(0x9a3e35,x,2.05,z,.165,4.1);wall(x,z,.39,.39,4.23)
    for(const [y,r,h,c] of [[.16,.26,.28,granite],[.33,.21,.093,white],[3.36,.21,.14,glaze],[3.62,.26,.21,beamRed]])cyl(c,x,y,z,r,h)
    for(const [y,d,w,col] of [[3.61,3.44,.25,glaze],[3.85,3.54,.23,beamRed],[4.01,3.9,.12,dark],[5.04,2.72,.16,beamRed],[5.59,2.76,.21,dark]])beam(col,at(i-.5,d,y),at(i+.5,d,y),w,true)
    cyl(beamRed,...at(i+.5,2.72,5.08),.108,1.21)
    for(let j=-4;j<=4;j++)box(0x944538,...at(i+j*.098,2.53,5.32),.062,.54,.079,[0,i*step,0])
    if(i%4){
      for(const h of [.44,1.03])beam(dark,at(i-.5,3.41,h),at(i+.5,3.41,h),.114,true)
      for(let j=-3;j<=3;j++)cyl(beamRed,...at(i+j*.12,3.17,.735),.035,.55)
      box(0x8a4b34,...at(i,2.97,.46),2.26,.103,.42,[0,i*step,0])
      k.bench(...at(i,2.97,.5115),2.26,-i*step)
    }
  }
  roof(4.04,4.92,2.46,1.1);roof(5.64,4.09,.19,1.96)
  cyl(0x40593d,0,7.62,0,.178,.39);k.orb(0x67784d,0,7.9,0,.185,.253,.185)
  k.sign('牡丹亭',0,3.28,3.35,2.04,.59)
}

export function pavilions(k,tiles){
  k.building?.('pavilion:mudan')
  k.local(...pavilion,1,1,1,mudanPavilion.bind(null,k),1.287,'Mudan_Pavilion')
  for(const [name,[x,z],r] of [['芙蓉亭',locationOf('芙蓉亭'),3.8],['荷亭',locationOf('荷亭'),3.4],['桂馨亭',guixin,3.7]]){
    k.building?.('pavilion:'+name)
    const angle=name==='桂馨亭'?Math.PI:0
    const at=(j,y,d)=>[x+Math.sin(angle+j*Math.PI/3)*d,y,z+Math.cos(angle+j*Math.PI/3)*d]
    k.mesh(new T.CylinderGeometry(r+.2,r+.31,.16,48),new T.MeshLambertMaterial({color:granite}),x,-.061,z).name=name
    for(let i=0;i<6;i++){
      const [a,,b]=at(i+.5,0,r*.8)
      k.cyl(red,a,2.03,b,.17,4.07);k.cyl(white,a,.18,b,.26,.36);k.wall(a,b,.35,.35,4.2)
      for(const [h,c] of [[3.65,glaze],[3.89,dark],[4.11,rose]])k.beam(c,at(i+.5,h,r*.82),at(i-.5,h,r*.82),.24,true)
      if(i%3)for(const h of [.54,1.08])k.beam(dark,at(i+.5,h,r*.8),at(i-.5,h,r*.8),.13,true)
    }
    circularRoof(k,tiles,x,z,4.11,r+.65,.21,2.52,6)
    k.wall(x,z,r*1.7,r*1.7,.3,4.04)
    k.mesh(new T.CylinderGeometry(r+.14,r,.16,48),new T.MeshLambertMaterial({color:dark}),x,4.15,z)
    k.orb(brass,x,6.88,z,.27,.46,.27)
    const south=name==='桂馨亭'
    k.sign(name,...at(0,3.31,r*.72),2.34,.68,angle)
    for(const s of [-1,1]){
      const inset=south?2.476:r*.57
      k.bench(x+s*inset,.5055,z,2.31,-s*Math.PI/2)
      for(let j=0;j<4;j++)k.box(0x8d5333,x+s*(inset-.186+j*.124),.46,z,.112,.091,2.31)
      for(const d of [-.87,.87])k.box(0x827a70,x+s*inset,.215,z+d,.37,.43,.21)
    }
  }
  k.building?.(null)
}

function rotundaSteps(k){
  const {box,cyl,beam,orb,wall}=k
  const map=paint(512,512,c=>{
    c.fillStyle='#948e83';c.fillRect(0,0,512,512)
    for(let j=0;j<8;j++)for(let i=-1;i<4;i++){
      const x=i*128+(j%2)*64,y=j*64,v=178+Math.round(8*Math.sin(j*35+i*13))
      c.fillStyle=`rgb(${v+7},${v+3},${v-6})`;c.fillRect(x+1,y+1,126,62)
      c.fillStyle='#fff3';c.fillRect(x+1,y+1,126,1)
    }
    patina(c,'stone',6)
  })
  map.wrapS=map.wrapT=T.RepeatWrapping
  const paving=new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.009,roughness:.84})
  const sideStone=new T.MeshStandardMaterial({color:0x99948c,roughness:.9})
  function post(x,z,h,heavy=false){
    const w=heavy?.44:.26
    box(0x9b9a94,x,h+.095,z,w+.1,.19,w+.1)
    box(0xe1dfd7,x,h+.64,z,w,1.09,w)
    box(0xc4c1b8,x,h+1.16,z,w+.08,.095,w+.08)
    box(white,x,h+1.25,z,w+.025,.083,w+.025)
    if(heavy){cyl(granite,x,h+1.339,z,.144,.114);orb(white,x,h+1.51,z,.184,.201,.184)}
  }
  function panel(a,b){
    const mid=(p,q,t)=>p.map((v,i)=>v+(q[i]-v)*t),lift=(p,y)=>[p[0],p[1]+y,p[2]]
    for(const [h,w,col] of [[.16,.21,granite],[.89,.12,granite],[1.02,.16,white]])beam(col,lift(a,h),lift(b,h),w,true)
    const len=Math.hypot(b[0]-a[0],b[2]-a[2])
    if(len>.41){
      for(const h of [.278,.707])beam(0xd4cfc2,lift(a,h),lift(b,h),.158,true)
      for(const v of [.13,.87]){
        const [x,y,z]=mid(a,b,v)
        box(0xe3ded0,x,y+.495,z,.16,.398,.16)
      }
    }
  }
  for(const [index,f] of [zijing.lower,zijing.upper].entries()){
    const {start:r,half,base,h}=f
    const drum=new T.CylinderGeometry(r,r,h-base+.025,160,1,true)
    k.mesh(drum,sideStone,0,(base+h-.025)/2,0).name='Zijing retaining wall'
    const floor=new T.CircleGeometry(r,160).rotateX(-Math.PI/2),{uv,position}=floor.attributes
    for(let i=0;i<uv.count;i++)uv.setXY(i,position.getX(i)/6,position.getZ(i)/6)
    k.mesh(floor,paving,0,h,0,false).name='Zijing circular terrace'
    const gap=Math.asin(half/r),sideGap=Math.asin(hallAxes[1].flights[index].half/r)
    const at=a=>[r*Math.sin(a),h,-r*Math.cos(a)]
    const pi=Math.PI
    for(const [first,last] of [[gap,pi/2-sideGap],[pi/2+sideGap,1.5*pi-sideGap],[1.5*pi+sideGap,2*pi-gap]]){
      const panels=Math.round((last-first)*r/2.36),delta=(last-first)/panels
      for(let i=0;i<=panels;i++){
        const a=first+delta*i,p=at(a)
        post(p[0],p[2],h,i===0||i===panels)
        if(i===panels)continue
        const b=a+delta,q=at(b),m=(a+b)/2,len=Math.hypot(p[0]-q[0],p[2]-q[2])
        panel(p,q)
        const cx=(p[0]+q[0])/2,cz=(p[2]+q[2])/2
        wall(cx,cz,len+.06,.33,h-base+1.19,base,-m)
        for(const [y,t,w,color] of [[base+.12,.23,.35,0x7f7d76],[h-.29,.085,.32,0xadaba2],[h-.1,.19,.45,0xd7d4c9]]){
          box(color,cx,y,cz,len+.04,t,w,[0,-m,0])
        }
        box(0xbab5a8,p[0],(base+h)/2,p[2],.11,h-base,.14,[0,-a,0])
      }
    }
    for(const s of [-1,1])for(let j=0;j<23;j++){
      const a=s*(gap+.064+j*.038),d=r+.69+.1*Math.sin(j*16),x=Math.sin(a)*d,z=-Math.cos(a)*d
      k.blob(j%3?0x3e6743:0x52753e,x,base+.38,z,.74,.58,.78,[.08,j,.2])
    }
  }
  return ({start,end,half,base,h,tread,count})=>{
    const join=Math.sqrt(start*start-half*half)
    box(0xbab6ad,0,(base+h)/2-.005,-(start+join)/2,2*half,h-base,start-join+.016)
    for(let j=0;j<count;j++){
      const top=h-zijing.rise*j,v=start+(j+.5)*tread
      box(j%2?0xb1afa9:0xb9b7b1,0,(base+top)/2,-v,2*half,top-base,tread+.002)
      box(0xdad7ce,0,top-.026,-v-tread*.5,2*half,.052,.047)
      box(0x848481,0,top-.092,-v-tread*.5-.003,2*half,.079,.011)
      for(const sign of [-1,1]){
        for(const d of [.86,half*.56])box(0x817d76,sign*d,top+.001,-v,.016,.002,tread,null,false)
        for(const d of [.049,.092])box(0x85817a,sign*half/2,top+.001,-v-tread/2+d,half-.03,.003,.013,null,false)
      }
    }
    for(const s of [-1,1]){
      const x=s*half
      panel([x,h,-join],[x,h,-start])
      wall(x,-(join+end)/2,.36,end-join+.16,h-base+1.19,base)
      for(let j=0;j<=4;j++){
        const v=start+(end-start)*j/4,y=h-(h-base)*j/4
        post(x,-v,y,j===4)
        if(j)panel([x,y,-v],[x,y+(h-base)/4,-v+(end-start)/4])
      }
    }
  }
}

export function rotunda(k,tiles){
  let buildFlight
  k.local(zijing.x,zijing.z,1,1,1,()=>{
    buildFlight=rotundaSteps(k)
    roundHall(k,tiles)
  },zijing.yaw,'Zijing_Hall')
  for(const axis of hallAxes)k.local(zijing.x,zijing.z,1,1,1,()=>{
    axis.flights.forEach(buildFlight)
    // The two ranks of clipped shrubs divide the flights in panorama 05.
    const {upper,lower,planterHalf}=zijing
    for(const [f,end,count] of [[lower,lower.end,3],[upper,upper.end,2],[null,lower.start,2]]){
      const length=(end-(f?f.start:upper.end))/count
      for(let i=0;i<count;i++){
        const v=end-(i+.5)*length,base=f?f.base+(f.h-f.base)*i/count:lower.h
        const h=f?(f.h-f.base)/count+.236:.43,top=base+h
        k.box(0x8c8a81,0,base+h/2,-v,planterHalf*2,h,length+.003)
        k.box(0xc2beb1,0,top-.046,-v,planterHalf*2+.035,.1,length)
        k.box(0x544535,0,top+.003,-v,planterHalf*2-.157,.027,length-.136)
        k.wall(0,-v,planterHalf*2,length,h+1.29,base)
        for(const side of [-1,1]){
          const x=.707*side,y=top+.646
          k.orb(0x496924,x,y,-v,.656,.733,.657)
          for(let j=0;j<40;j++){
            const u=(j+.5)/20-1,a=j*2.4,r=.57*Math.sqrt(1-u*u)
            k.blob([0x344f21,0x4d7220,0x739425,0x9eaf31][Math.floor((u+1)*2)],x+r*Math.sin(a),y+.616*u,-v+r*Math.cos(a),.183,.16,.177,[.17,a,.12])
          }
        }
      }
    }
  },zijing.yaw+axis.angle,'Zijing_Hall')
}

function roundHall(k,tiles){
  const x=0,z=0,r=zijing.body,base=zijing.upper.h
  const map=paint(512,256,(c,w,h)=>{
    const sky=c.createLinearGradient(0,0,0,h)
    sky.addColorStop(0,'#9aa4ae');sky.addColorStop(.58,'#778891');sky.addColorStop(1,'#596a68')
    c.fillStyle=sky;c.fillRect(0,0,w,h);reflectedTrees(c,0,0,w,h,2,.54)
    for(let j=0;j<36;j++){c.fillStyle=j%3?'#e0d4c424':'#4e4e5a21';c.fillRect(j*w/36,h*.54,4,h*.46)}
  })
  const glass=new T.MeshStandardMaterial({map,roughness:.32,emissive:0xc8beaf,emissiveMap:map,emissiveIntensity:.2})
  function disc(radius,base,h,color){
    k.mesh(new T.CylinderGeometry(radius,radius,h,80),new T.MeshLambertMaterial({color}),x,base+h/2,z)
  }
  const around=(u,radius,y)=>[x+radius*Math.sin(u),y,z+radius*Math.cos(u)]
  for(const [i,[radius,y,h]] of [[r,base,5.28],[r*.774,base+7.31,3.74],[r*.56,base+13.25,3.15]].entries()){
    disc(radius+.38,y,.29,dark);disc(radius+.11,y+.29,h-.29,0xb86a5d)
    const n=32-i*8
    const paneHeight=i?h*.52:1.29,paneY=y+h-(i?.66:.74)-paneHeight/2
    const windowRing=new T.CylinderGeometry(radius+.215,radius+.215,paneHeight,128,1,true)
    const uv=windowRing.attributes.uv
    for(let j=0;j<uv.count;j++)uv.setX(j,uv.getX(j)*n/4)
    map.wrapS=T.RepeatWrapping
    k.mesh(windowRing,glass,0,paneY,0,false).name='Zijing_Clerestory_'+i
    for(const dy of [-.5,0,.5])disc(radius+.25,paneY+paneHeight*dy-.036,.072,0x713939)
    if(!i)disc(radius+.24,y+2.8,.72,0x884835)
    for(let j=0;j<n;j++){
      const a=2*Math.PI*j/n,span=2*Math.PI*radius/n
      if(!i&&j!==n/2){
        k.box(j%3===1?0x9a9589:0x797e76,...around(a,radius+.21,y+1.53),span-.14,2.39,.115,[0,a,0])
        k.box(0x7b3c36,...around(a,radius+.29,y+2.35),span-.08,.067,.067,[0,a,0])
      }
      for(let f=-1;f<=1;f++){
        const angle=a+f*Math.PI*.67/n
        k.box(0x703837,...around(angle,radius+.244,paneY),.057,paneHeight,.092,[0,angle,0])
        if(!i&&j!==n/2)k.box(0x733730,...around(angle,radius+.321,y+1.53),.072,2.41,.069,[0,angle,0])
      }
      const edge=a+Math.PI/n
      if(!(j%2))k.cyl(0xcb816e,...around(edge,radius+.41,y+h/2),.167,h)
      for(let t=0;t<3;t++){
        const angle=edge+t*Math.PI*2/(3*n)
        k.box(0x593432,...around(angle,radius+.64,y+h-.092),.14,.213,.86,[0,angle,0])
        k.box(0x733e34,...around(angle,radius+1.23,y+h+.168),.164,.18,1.4,[0,angle,0])
      }
    }
    disc(radius+1.69,y+h,.182,dark);disc(radius+1.98,y+h+.248,.15,0x793a30)
    disc(radius+2.04,y+h+.4,.098,0x392e31)
    for(let j=0;j<6*n;j++){
      const a=j*Math.PI/(3*n)
      k.cyl(0xb95529,...around(a,radius+2.058,y+h+.476),.068,.181,[Math.PI/2,a,0,'YXZ'])
    }
    circularRoof(k,tiles,x,z,y+h+.51,radius+2.05,i===2?.43:radius*.7,i===2?5.43:2.73,n)
  }
  k.cyl(brass,x,base+23.06,z,.29,2.33);k.orb(brass,x,base+24.43,z,.45,.62,.45)
  disc(.84,base+22.21,.44,dark)
  k.box(dark,x,base+1.57,z-r-.33,2.51,3.01,.29)
  for(const side of [-1,1]){
    k.box(0x6d7977,x+.59*side,base+1.55,z-r-.54,1.12,2.75,.1)
    for(let j=-2;j<=2;j++)k.box(0x733730,x+.59*side+j*.204,base+1.55,z-r-.614,.05,2.75,.061)
    k.orb(brass,x+.16*side,base+1.55,z-r-.63,.073,.073,.073)
  }
  k.sign('紫荆坛',x,base+3.076,z-r-.76,2.24,.64,Math.PI)
}
