import * as T from 'three'
import {joint,part} from '../../actors/avatar/avatar-mesh.js'
import {upper,fore} from '../../actors/avatar/avatar-student.js'
import {solveLeg} from '../bicycle/cycling.js'
import {speeds} from '../../physics/movement/motion.js'
import {bodyStyle} from './car-models.js'

const {lerp,clamp}=T.MathUtils,{sin,cos,PI}=Math
const sides=[-1,1],radius=.296,axle=1.045,track=.704
// Where the driver sits and holds the wheel. Other drivers use the same seat.
export const driver=-.344,gripRadius=.173
const jade=0x25b8a0,deep=0x11766e,mint=0x70e3c2,cream=0xfff6dc,gold=0xffb234
const ink=0x172934,trim=0x354653,rubber=0x222630,alloy=0xc2d4da,red=0xff3027
const paint=new T.MeshPhongMaterial({vertexColors:true,specular:0x525963,shininess:32})
const pillars=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
const glass=new T.MeshPhongMaterial({vertexColors:true,transparent:true,opacity:.24,
  specular:0xffffff,shininess:60,depthWrite:false,side:T.DoubleSide})

// A section gives height, half width, front and rear tangencies and corner depth.
// The bonnet, glass and pillars share the same rounded corners at their joins.
const sill=[.905,.749,-.782,1.275,.217],top=[1.506,.648,-.347,1.043,.171]
function end([y,w,f,b,d],s,u){
  const a=(u-.5)*PI,shape=x=>Math.sign(x)*Math.abs(x)**.53
  return [w*shape(sin(a)),y,(s<0?f:b)+s*d*shape(cos(a))]
}
function surround({surface},color,rows){
  for(const s of sides){
    surface(color,32,rows.length-1,(u,v,i,j)=>end(rows[j],s,u),false,s>0)
    surface(color,1,rows.length-1,(u,v,i,j)=>{
      const [y,w,f,b]=rows[j]
      return [s*w,y,lerp(f,b,u)]
    },false,s<0)
  }
}

function bodywork(m){
  const {surface,block,line,strand,loft}=m
  const width=y=>.819-.37*(y-.535)**2
  const belt=.746,lip=.344,edge=1.409
  for(const s of sides){
    surface(jade,32,10,(u,v)=>{
      const y=lerp(.204,belt,v)
      return end([y,width(y),-edge,edge,.235-.39*(y-.505)**2],s,u)
    },false,s>0)
    // Cut actual wheel openings, with a rolled lip all the way into the well.
    function panel(n,base){
      surface(jade,n,9,(u,v)=>{
        const [z,low]=base(u),y=lerp(low,belt,v)
        return [s*width(y),y,z]
      },false,s<0)
    }
    const span=axle-lip
    if(s>0)panel(1,u=>[lerp(-span,span,u),.204])
    for(const a of sides){
      panel(1,u=>[a*(edge+axle+lip)/2+(u-.5)*(edge-axle-lip),.204])
      const arc=u=>[a*axle-lip*cos(PI*u),radius+lip*sin(PI*u)]
      panel(32,arc)
      const rim=[[a*axle-lip,.204],...Array.from({length:33},(_,i)=>arc(i/32)),[a*axle+lip,.204]]
      surface(rubber,1,rim.length-1,(u,v,i,j)=>{
        const [z,y]=rim[j]
        return [s*lerp(.48,width(y),u),y,z]
      },false,s>0)
      strand(ink,rim.map(([z,y])=>[s*width(y),y,z,.021,.012]),8,[1,0,0])
      block(rubber,s*.485,.38,a*axle,.04,.55,.725)
    }
    block(ink,s*.757,.218,0,.079,.097,1.412,.034)
    block(alloy,s*.795,.229,0,.015,.021,1.327,.008)
    if(s<0)continue
    for(const z of [-.675,.63]){
      strand(deep,Array.from({length:10},(_,i)=>{
        const y=.284+.051*i
        return [s*width(y),y,z-.03*(1-i/9)**3,.0035]
      }),6,[1,0,0])
    }
    for(const [y,h,c] of [[.35,.042,cream],[.393,.014,gold]]){
      block(c,s*width(y),y,0,.012,h,1.389,0)
    }
    block(deep,s*.807,.708,.459,.024,.054,.203,.022)
    block(cream,s*.825,.713,.459,.028,.031,.164,.014)
    // Enamel medical school badge on each door.
    for(const [r,c,x] of [[.105,deep,.822],[.098,cream,.825],[.084,jade,.827]]){
      line(c,[s*.814,.556,-.256],[s*x,.556,-.256],r,r,32)
    }
    for(const h of [.04,.118])block(cream,s*.828,.556,-.256,.005,h,.158-h)
  }
  const shoulder=[[belt,width(belt),-edge,edge,.235-.39*(belt-.505)**2],
    [.79,.789,-1.354,1.399,.23],[.829,.779,-1.248,1.384,.226],
    [.881,.765,-.994,1.33,.22],sill]
  for(const s of sides){
    surface(jade,32,4,(u,v,i,j)=>end(shoulder[j],s,u),false,s>0)
    for(const interval of s>0?[[0,1]]:[[0,.5],[.5,1]])surface(jade,1,4,(u,v,i,j)=>{
      const [y,w,f,b]=shoulder[j]
      return [s*w,y,s>0?lerp(f,b,u):interval[0]===0?lerp(f,-.696,u):lerp(.696,b,u)]
    },false,s<0)
  }
  surround(m,ink,[sill,[.921,.748,-.772,1.268,.215]])
  block(ink,0,.204,0,1.452,.099,1.416,.045)
  block(ink,0,.211,0,1.005,.131,3.045,.052)
  for(const s of sides){
    block(ink,0,.216,s*1.469,1.494,.107,.301,.05)
    block(alloy,0,.217,s*1.622,1.058,.032,.024,.011)
  }
}

// Everything that goes up to the roof, so that the roadster can leave it off.
function coupeRoof(m){
  const {block,loft,line}=m
  // Floating ivory roof with a thin dark gutter and a hatch spoiler.
  surround(m,ink,[[1.48,.664,-.368,1.072,.176],top])
  loft(cream,[[1.499,.614,.842,.35],[1.511,.676,.921,.348],[1.536,.687,.926,.348],
    [1.576,.651,.873,.353],[1.605,.569,.773,.361],[1.625,.395,.518,.36]],48,.36)
  block(cream,0,1.521,1.257,1.168,.058,.166,.028)
  block(ink,0,1.491,1.304,.634,.036,.048,.014)
  for(const s of sides)block(ink,s*.699,1.205,.566,.062,.611,.078,.018,[.015,0,s*.17])
  // The mirror hangs from the roof.
  line(ink,[0,1.518,-.519],[0,1.427,-.446],.013)
  block(ink,0,1.423,-.449,.281,.084,.038,.018)
  block(0x96bcca,0,1.423,-.429,.254,.064,.009,.004)
}

// The two-seat sports car keeps the shell below the window line and trades the
// roof and back seat for a low screen, roll hoops, a deck and a wing.
const header=[1.43,.668,-.44,1,.18]
const screen=v=>sill.map((x,i)=>lerp(x,header[i],v))
// Stripes follow the bonnet rows of the shoulder, nose first.
const bonnet=[[.746,-1.62],[.79,-1.584],[.829,-1.474],[.881,-1.214],[.905,-.999]]
function roadsterBody({surface,block,line,strand,add}){
  for(const u of [0,1])strand(ink,Array.from({length:9},(_,i)=>[...end(screen(i/8),-1,u),.03,.022]),8,[0,0,1])
  strand(ink,Array.from({length:25},(_,i)=>[...end(header,-1,i/24),.027,.027]),8,[0,1,0])
  line(ink,[0,1.424,-.61],[0,1.372,-.566],.012)
  block(ink,0,1.362,-.553,.242,.076,.035,.015)
  block(0x96bcca,0,1.362,-.534,.216,.057,.009,.004)
  // A painted deck covers the space where the back seat was.
  const deck=(u,v)=>{
    const [x,,z]=end(sill,1,u)
    return [x,.909+.05*sin(PI*v)**.7*(1-(x/sill[1])**4),lerp(.58,z,v)]
  }
  surface(jade,32,10,deck)
  block(ink,0,.62,.6,1.44,.58,.04)
  block(ink,0,.917,.584,1.5,.034,.05,.012)
  for(const s of sides){
    // A fairing runs back from each headrest, with a roll hoop in front of it.
    const cx=s*-driver
    const hump=(v,a)=>[cx+.2*(1-.45*v)*cos(a),.93+(.19*(1-v)**1.3+.012)*sin(a),lerp(.66,1.24,v)]
    surface(jade,14,9,(u,v)=>hump(v,PI*u),false,true)
    surface(ink,14,1,(u,v)=>{const [x,y,z]=hump(0,PI*u);return [lerp(cx,x,v),lerp(.93,y,v),z]},false,true)
    add(alloy,new T.TorusGeometry(.165,.024,8,20,PI),new T.Vector3(cx,1.14,.62))
    for(const k of sides)line(alloy,[cx+k*.165,.92,.62],[cx+k*.165,1.14,.62],.024)
    // Wing struts and end plates.
    line(ink,[s*.46,.93,1.3],[s*.46,1.085,1.39],.022)
    block(cream,s*.745,1.095,1.41,.028,.11,.23,.01)
    // Racing stripes.
    surface(cream,1,bonnet.length-1,(u,v,i,j)=>[s*lerp(.05,.15,u),bonnet[j][0]+.007,bonnet[j][1]],false,s<0)
    surface(cream,1,10,(u,v)=>{
      const [,y]=deck(.5,v)
      return [s*lerp(.04,.12,u),y+.006,lerp(.58,sill[3]+sill[4],v)]
    },false,s<0)
    // Side vents and twin exhaust tips.
    for(let i=0;i<3;i++)block(ink,s*.822,.69-i*.055,.56+i*.045,.014,.024,.2,.006)
    for(const x of [.36,.47]){
      line(alloy,[s*x,.262,1.6],[s*x,.262,1.705],.043,.043,16)
      line(ink,[s*x,.262,1.705],[s*x,.262,1.709],.03,.03,16)
    }
  }
  block(jade,0,1.098,1.41,1.48,.034,.21,.012,[-.09,0,0])
  block(ink,0,.182,-1.6,1.4,.04,.22,.012)
}
function roadsterScreen({surface}){
  surface(0x70c2d9,28,8,(u,v)=>end(screen(lerp(.02,.98,v)),-1,lerp(.012,.988,u)))
}

function windows({surface},panes,door=false){
  const section=v=>sill.map((x,i)=>lerp(x,top[i],v)+[0,.012,-.032,.024,0][i]*sin(PI*v))
  for(const s of sides){
    if(door&&s>0)continue
    function panel(face,a,b,low,high){
      surface(panes?0x70c2d9:ink,face?28:8,8,(u,v)=>{
        const row=section(lerp(low,high,v)),[y,w,f,r]=row,k=lerp(a,b,u)
        return face?end(row,s,k):[s*(w+.013*sin(PI*k)),y,lerp(f,r,k)]
      },false,face?s>0:s<0)
    }
    const pad=s<0?.07:.118
    if(!panes&&!door){
      surface(trim,1,8,(u,v)=>[s*lerp(.661,.751+.013*sin(PI*v),u),.906,lerp(s<0?.696:-.782,1.275,v)])
      surface(ink,28,1,(u,v)=>{
        const [x,y,z]=end(sill,s,u)
        return [x*(1-.085*v),y,z-s*.19*v]
      })
      surface(ink,28,1,(u,v)=>{
        const [x,y,z]=end(top,s,u)
        return [x*(1-.1*v),y,z-s*.149*v]
      })
    }
    for(const face of [true,false]){
      if(door&&face)continue
      const l=face?pad:s<0&&!door?.721:.011,r=face?1-pad:door?.716:.951
      if(panes)panel(face,l,r,.026,.958)
      else{
        if(s>0||face||door)panel(face,0,l,0,1)
        panel(face,r,door?.721:1,0,1)
        panel(face,l,r,0,.026);panel(face,l,r,.958,1)
      }
    }
  }
}

function doorPanel({surface,line,block}){
  const sections=[[.217,.782],[.36,.808],[.535,.819],[.746,.8025],[.79,.789],[.829,.779],[.881,.765],sill]
  surface(jade,1,sections.length-1,(u,v,i,j)=>[-sections[j][1],sections[j][0],lerp(-.696,.696,u)],false,true)
  block(trim,-.697,.593,.021,.112,.609,1.368,.052)
  block(deep,-.664,.757,.054,.081,.139,1.228,.034)
  block(cream,-.619,.769,-.243,.022,.032,.19,.01)
  for(const s of sides)block(ink,-.75,.56,.681*s,.111,.667,.031,.012)
  for(const [y,h,c] of [[.35,.042,cream],[.393,.014,gold]])block(c,-.815,y,0,.012,h,1.358)
  block(deep,-.817,.708,.459,.024,.054,.203,.022)
  block(cream,-.833,.713,.459,.028,.031,.164,.014)
  for(const [r,c,x] of [[.105,deep,.822],[.098,cream,.825],[.084,jade,.827]])line(c,[-.814,.556,-.256],[-x,.556,-.256],r,r,32)
  for(const h of [.04,.118])block(cream,-.828,.556,-.256,.005,h,.158-h)
}

function doorPillars({line}){
  for(const s of sides)line(ink,[-.764,.903,s<0?-.766:.69],[-.651,1.495,s<0?-.343:.654],.021)
}

function fittings(m){
  const {block,line,add,egg}=m
  block(ink,0,.363,-1.629,.941,.154,.06,.03)
  for(let i=-8;i<=8;i++)block(trim,i*.049,.363,-1.661,.014,.119,.009)
  block(cream,0,.302,-1.659,.826,.014,.014,.006)
  block(ink,0,.612,1.634,1.171,.164,.037,.018)
  block(0x832335,0,.62,1.655,1.076,.048,.011)
  for(const s of sides){
    line(ink,[s*.728,.922,-.67],[s*.806,.996,-.639],.023)
    block(cream,s*.846,1.022,-.64,.172,.104,.109,.043,[0,-s*.17,0])
    block(ink,s*.841,1.022,-.589,.152,.088,.018,.008,[0,-s*.17,0])
    block(0x9ccdd9,s*.839,1.023,-.579,.139,.075,.015,.007,[0,-s*.17,0])
    line(ink,[s*.517,.615,-1.56],[s*.517,.615,-1.637],.157,.152,36)
    line(alloy,[s*.517,.615,-1.637],[s*.517,.615,-1.647],.143,.147,36)
    line(trim,[s*.517,.615,-1.647],[s*.517,.615,-1.65],.126,.126,36)
    egg(0x8db9ce,s*.517,.615,-1.648,.086,.086,.031)
    block(ink,s*.565,.619,1.615,.234,.224,.072,.035)
    block(0x932034,s*.565,.619,1.651,.203,.195,.026,.012)
    block(ink,s*.553,.335,1.614,.204,.054,.029,.012)
    block(gold,s*.574,.413,-1.616,.131,.041,.035,.017)
    block(ink,0,.392,s*1.644,.424,.124,.028,.013)
    block(cream,0,.392,s*1.661,.396,.099,.011,.005)
    // Vector strokes keep the plate legible without a canvas texture.
    const letters=[[[1,1],[-1,1],[-1,0],[1,0],[1,-1],[-1,-1]],
      [[-1,-1],[-1,1],[0,0],[1,1],[1,-1]], [[-1,1],[-1,-1],[1,-1],[1,1]],
      [[-1,1],[1,1],[1,-1],[-1,-1],[-1,1]], [[-.7,.55],[0,1],[0,-1]]]
    letters.forEach((path,i)=>{
      const point=([x,y])=>[s*((i-2)*.066+.019*x+(i>2?.013:0)),.392+.032*y,s*1.669]
      for(let j=1;j<path.length;j++)line(deep,point(path[j-1]),point(path[j]),.006,.006,6)
    })
    // Small grille and hatch emblems echo the woven diamond on the backpack.
    block(alloy,0,.615,s*1.657,.09,.09,.02,.008,[0,0,PI/4])
    block(deep,0,.615,s*1.67,.063,.063,.009,0,[0,0,PI/4])
    for(const i of sides)block(cream,.012*i,.615,s*1.676,.009,.039,.005)
    add(alloy,new T.TorusGeometry(.077,.006,6,24),new T.Vector3(s*.517,.615,-1.666))
  }
}

function roadLights(effects){
  // Keep the headlight pools local so toggling driving does not change the
  // scene light count and recompile materials across the campus.
  const light=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending})
  const pool=part(effects,'mini:beams',({surface})=>{
    for(const s of sides)surface(0xfff6da,32,10,(u,v)=>{
      const a=2*PI*u,z=-4.82+3.55*v*sin(a)
      return [s*.51+(.47-z*.29)*v*cos(a),.034,z,new T.Color(0xfff6da).multiplyScalar((1-v)**1.5)]
    },true,true)
  },light)
  const shade=part(effects,'mini:shade',({surface})=>{
    const shape=x=>Math.sign(x)*Math.abs(x)**.5
    surface(ink,48,5,(u,v)=>{
      const r=.001+v,a=2*PI*u
      return [1.1*r*shape(cos(a)),.028,2.01*r*shape(sin(a)),new T.Color().setScalar(Math.max(0,1.95-2*v))]
    },true,true)
  },new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,opacity:.44,
    premultipliedAlpha:true,blending:T.SubtractiveBlending,fog:false}))
  pool.receiveShadow=pool.castShadow=shade.receiveShadow=shade.castShadow=false
  return pool
}

function lighting({block,add}){
  for(const s of sides){
    add(0xfff8df,new T.TorusGeometry(.108,.012,8,36),new T.Vector3(s*.517,.615,-1.655))
    block(0xfff6cd,s*.517,.615,-1.677,.124,.024,.009,.004)
    for(let i=-1;i<=1;i++)block(red,s*.565+i*.056,.619,1.668,.034,.139,.012,.006)
    block(red,s*.553,.335,1.632,.168,.024,.01)
  }
}

function wheel({surface,line,add,block}){
  const section=[[-.089,.195],[-.094,.245],[-.082,.274],[-.059,.292],[-.046,radius],
    [.046,radius],[.059,.292],[.082,.274],[.094,.245],[.089,.195]]
  surface(rubber,48,section.length-1,(u,v,i,j)=>{
    const [x,r]=section[j]
    return [x,r*cos(2*PI*u),r*sin(2*PI*u),j===2||j===7?0x393f49:rubber]
  },true,true)
  line(trim,[-.089,0,0],[.089,0,0],.202,.202,40)
  for(const [x,r,d,c] of [[.087,.198,.009,alloy],[.094,.178,.013,cream],[.097,.23,.003,trim]]){
    add(c,new T.TorusGeometry(r,d,6,40),new T.Vector3(x,0,0),[0,PI/2,0])
  }
  for(let i=0;i<8;i++){
    const a=i*PI/4
    block(cream,.095,.12*cos(a),.12*sin(a),.023,.127,.053,.01,[a,0,0])
    line(alloy,[.109,.05*cos(a),.05*sin(a)],[.115,.05*cos(a),.05*sin(a)],.007)
  }
  line(alloy,[.086,0,0],[.11,0,0],.079,.079,24)
  line(deep,[.11,0,0],[.114,0,0],.063,.063,24)
  block(gold,.115,0,0,.008,.04,.04,0,[PI/4,0,0])
}

// The back seat: a base over the axle, two cushions, a backrest and the parcel shelf.
function rearSeats({block}){
  block(ink,0,.33,1.04,1.02,.16,.52,.04)
  block(trim,0,.44,1.03,.98,.11,.5,.045)
  block(trim,0,.75,1.26,1.14,.56,.13,.06,[.12,0,0])
  for(const s of sides){
    block(0xe6bb85,s*.31,.49,1,.4,.045,.4,.022)
    block(0xe6bb85,s*.31,.78,1.19,.4,.46,.05,.024,[.12,0,0])
    block(trim,s*.31,1.05,1.3,.24,.12,.1,.045)
  }
  block(ink,0,.875,1.4,1.2,.05,.16,.022)
}

function cabin({block,line,add}){
  block(trim,0,.793,-.775,1.45,.238,.453,.05)
  block(deep,0,.825,-.558,1.402,.118,.065,.028)
  block(cream,0,.775,-.521,1.379,.018,.015)
  block(ink,0,.438,-.124,.169,.356,.763,.034)
  block(trim,0,.61,-.288,.159,.033,.287,.013)
  line(alloy,[0,.61,-.281],[0,.69,-.258],.012)
  block(rubber,0,.698,-.254,.074,.052,.056,.024)
  for(const s of sides){
    const x=-s*driver
    if(s>0){
      block(trim,s*.697,.593,.18,.112,.609,1.581,.052)
      block(deep,s*.664,.757,.204,.081,.139,1.392,.034)
      block(cream,s*.619,.769,-.243,.022,.032,.19,.01)
    }
    block(ink,x,.381,.112,.556,.217,.552,.056)
    block(trim,x,.427,.096,.545,.152,.554,.067)
    block(0xe6bb85,x,.465,.064,.431,.099,.448,.046)
    block(trim,x,.82,.462,.537,.686,.165,.076,[.121,0,0])
    block(0xe6bb85,x,.835,.419,.406,.604,.11,.054,[.121,0,0])
    for(const i of sides){
      line(alloy,[x+i*.085,1.11,.489],[x+i*.085,1.258,.489],.012)
      block(cream,x+i*.17,.86,.366,.008,.473,.009,0,[.121,0,0])
    }
    block(trim,x,1.272,.471,.338,.224,.155,.071)
    block(0xe6bb85,x,1.272,.433,.282,.193,.109,.051)
    for(const y of [.729,.788,.847])block(0xc79466,x,y,.359+(y-.835)*.121,.282,.006,.005)
    for(const cx of [s*.612,s*.158]){
      line(alloy,[cx,.832,-.54],[cx,.832,-.517],.05,.05,24)
      line(ink,[cx,.832,-.517],[cx,.832,-.512],.043,.043,24)
      for(let i=-1;i<=1;i++)block(trim,cx,.832+i*.018,-.509,.069,.008,.006)
    }
  }
  block(ink,0,.884,-.535,.209,.142,.039,.014,[-.18,0,0])
  block(0x21455a,0,.886,-.512,.186,.115,.009,0,[-.18,0,0])
  for(let i=0;i<5;i++)block(i===4?gold:mint,-.071+.026*i,.917,-.51,.019,.014,.006)
  for(let i=0;i<3;i++){
    block(0x7aa7b6,-.029,.891-.018*i,-.503+.003*i,.095-i*.016,.006,.006)
    line(alloy,[(i-1)*.068,.748,-.548],[(i-1)*.068,.748,-.511],.019,.019,16)
  }
  line(ink,[driver,.872,-.592],[driver,.964,-.321],.047,.057,20)
  line(trim,[driver,.96,-.67],[driver,.96,-.553],.098,.113,36)
  line(ink,[driver,.96,-.553],[driver,.96,-.545],.09,.09,36)
  add(alloy,new T.TorusGeometry(.091,.004,6,40),new T.Vector3(driver,.96,-.543))
  for(let i=0;i<=24;i++){
    const a=lerp(-2.23,2.23,i/24)
    block(i>20?gold:mint,driver+.077*sin(a),.96+.077*cos(a),-.542,.004,i%4?.008:.016,.004,0,[0,0,-a])
  }
}

function steering({add,block,line}){
  add(rubber,new T.TorusGeometry(gripRadius,.017,10,56))
  block(gold,0,gripRadius,0,.019,.036,.036,.009)
  for(const a of [-1.74,1.74,PI]){
    block(trim,.106*sin(a),.106*cos(a),-.006,.039,.126,.022,.009,[0,0,-a])
    block(alloy,.103*sin(a),.103*cos(a),.006,.014,.095,.006,0,[0,0,-a])
  }
  line(ink,[0,0,-.03],[0,0,.026],.065,.071,32)
  line(deep,[0,0,.026],[0,0,.03],.047,.047,32)
  block(cream,0,0,.032,.041,.041,.004,0,[0,0,PI/4])
  for(const s of sides)block(deep,s*.007,0,.036,.006,.023,.004)
}

const target=new T.Vector3(),axis=new T.Vector3(),pole=new T.Vector3()
const basis=new T.Matrix4(),inverse=new T.Quaternion()
const acos=v=>Math.acos(clamp(v,-1,1))

// Both pivots are expressed in the car's axes. Solve in torso space so the
// driver can look into a bend without breaking contact with the moving rim.
function grasp({s,arm,elbow,hand},body,frame,steer){
  target.set(s*gripRadius,0,0).applyQuaternion(steer.quaternion).add(steer.position)
    .sub(frame.position).sub(body.position).applyQuaternion(inverse.copy(body.quaternion).invert())
    .sub(arm.position).negate()
  const d=target.length()
  target.normalize();pole.set(.44*s,-1,.25)
  axis.crossVectors(target,pole).normalize();pole.crossVectors(axis,target)
  arm.quaternion.setFromRotationMatrix(basis.makeBasis(axis,target,pole))
  arm.rotateX(-acos((d*d+upper*upper-fore*fore)/(2*d*upper)))
  elbow.rotation.x=acos((d*d-upper*upper-fore*fore)/(2*upper*fore))
  hand.quaternion.copy(body.quaternion).multiply(arm.quaternion).multiply(elbow.quaternion)
    .invert().multiply(steer.quaternion)
  hand.rotateZ(-s*PI/2);hand.rotateX(1.08)
}

export function playerCar(hero){
  const {root}=hero,car=joint(root,'PlayerCar'),frame=root.getObjectByName('RiderFrame')
  const body=frame.getObjectByName('Torso'),head=body.getObjectByName('Head')
  const limbs=sides.map(s=>{
    const node=name=>frame.getObjectByName((s<0?'Left':'Right')+name)
    return {s,arm:node('Shoulder'),elbow:node('Elbow'),hand:node('Hand'),
      leg:node('Hip'),knee:node('Knee'),foot:node('Foot'),angles:solveLeg(.22,.555+s*.017,.31)}
  })
  const joints=[frame,body,head,...limbs.flatMap(l=>[l.arm,l.elbow,l.hand,l.leg,l.knee,l.foot])]
    .map(node=>({node,position:new T.Vector3(),quaternion:new T.Quaternion()}))
  const applied=new T.Quaternion(),effects=joint(root,'CarRoadEffects'),pool=roadLights(effects)
  car.visible=effects.visible=false
  part(car,'mini:body',bodywork,paint).name='Coachwork'
  const hinge=joint(car,'DriverDoor',-.773,0,-.698)
  const panel=joint(hinge,'DoorPanel',.773,0,.698)
  part(panel,'mini:driver',doorPanel,paint).name='DoorFinish'
  const doorTop=joint(panel,'CoupeDoor'),coupe=joint(car,'CoupeTop'),open=joint(car,'Roadster')
  part(doorTop,'mini:doorPillars',doorPillars,paint)
  part(doorTop,'mini:doorFrame',m=>windows(m,false,true),pillars)
  part(doorTop,'mini:doorGlass',m=>windows(m,true,true),glass).castShadow=false
  part(car,'mini:fittings',fittings,paint)
  part(car,'mini:interior',cabin)
  part(car,'mini:rearSeats',rearSeats).name='RearSeats'
  part(coupe,'mini:roof',coupeRoof,paint)
  part(coupe,'mini:pillars',m=>windows(m,false),pillars)
  const panes=part(coupe,'mini:windows',m=>windows(m,true),glass)
  panes.castShadow=panes.receiveShadow=false
  part(open,'mini:roadster',roadsterBody,paint)
  const shield=part(open,'mini:roadsterScreen',roadsterScreen,glass)
  shield.castShadow=shield.receiveShadow=false
  const lamps=new T.MeshBasicMaterial({vertexColors:true})
  part(car,'mini:lighting',lighting,lamps).castShadow=false
  part(coupe,'mini:highLamp',({block})=>block(red,0,1.489,1.331,.596,.019,.008),lamps).castShadow=false
  const stops=new T.MeshBasicMaterial({color:0xff3927})
  const brake=part(car,'mini:brakes',({block})=>{
    for(const s of sides)block(0xffffff,s*.565,.619,1.68,.158,.128,.01)
  },stops)
  brake.visible=false
  brake.name='BrakeLamps'
  part(brake,'mini:highBrake',({block})=>block(0xffffff,0,1.489,1.339,.596,.025,.009),stops).name='HighBrake'
  part(brake,'mini:deckBrake',({block})=>block(0xffffff,0,1.088,1.522,.5,.02,.012),stops).name='DeckBrake'
  const reverse=part(car,'mini:reverse',({block})=>{
    for(const s of sides)block(cream,s*.564,.417,1.65,.146,.046,.013,.006)
  },new T.MeshBasicMaterial({color:0xf4f9ff}))
  reverse.name='ReverseLamps';reverse.visible=false
  const signal=part(car,'mini:signals',({block})=>{
    for(const z of [-1.648,1.65])block(gold,0,.413,z,.116,.048,.018,.008)
  },new T.MeshBasicMaterial({color:0xff9c1b}))
  signal.name='TurnSignal';signal.visible=false
  const steer=joint(car,'SteeringWheel',driver,.964,-.321)
  part(steer,'mini:steering',steering)
  const normal=new T.Vector3(),point=new T.Vector3()
  for(const limb of limbs){
    const pedal=joint(car,limb.s>0?'Accelerator':'BrakePedal',driver+limb.s*.115,.338,-.593)
    part(pedal,'mini:pedal',({block})=>block(rubber,0,0,0,.091,.124,.024,.01))
    limb.pedal=pedal
    limb.hand.userData.rim={point:new T.Vector3(),rotation:new T.Quaternion()}
    limb.foot.userData.contact={point:new T.Vector3(),rotation:new T.Quaternion()}
  }
  const needle=joint(car,'Speedometer',driver,.96,-.534)
  part(needle,'mini:needle',({block})=>block(gold,0,.033,0,.005,.072,.005),lamps)
  const wheels=[]
  for(const s of sides)for(const front of [true,false]){
    const pivot=joint(car,(s<0?'Left':'Right')+(front?'Front':'Rear')+'Axle',s*track,radius,front?-axle:axle)
    const rim=part(pivot,'mini:wheel',wheel)
    rim.rotation.y=s<0?PI:0
    wheels.push({s,front,pivot,rim})
  }

  bodyStyle(car,null)
  const feedback=root.userData.carFeedback={brake:0,gas:0,reverse:0,door:0}
  let door=false,override=null,previous=-1,pitch=0,roll=0,lastSpeed=0
  function toSeat(p){return p.multiply(car.scale).applyQuaternion(car.quaternion).add(car.position).sub(frame.position)}
  function update(t,speed,distance,turn=0,night=0,braking=false,options={}){
    const hasDriver=car.visible&&body.quaternion.equals(applied)
    const dt=previous<0?1/60:clamp(t-previous,0,.12),signed=options.signedSpeed??speed
    const acceleration=previous<0||dt<.0001?0:clamp((signed-lastSpeed)/(dt*speeds.car.accel),-1,1)
    previous=t;lastSpeed=signed
    if(options.door!=null)door=options.door
    if(Math.abs(signed)>.15)door=false
    const transit=root.userData.transit
    const boarding=!door&&transit?.mode==='car'&&t<transit.start+transit.duration&&Math.abs(signed)<.15
    feedback.door=boarding?transit.door:T.MathUtils.damp(feedback.door,door?1:0,10,dt)
    hinge.rotation.y=-1.11*feedback.door
    reverse.visible=signed<-.06
    feedback.brake=T.MathUtils.damp(feedback.brake,braking?1:0,13,dt)
    feedback.gas=T.MathUtils.damp(feedback.gas,braking?0:clamp(Math.abs(options.throttle??acceleration),0,1),10,dt)
    feedback.reverse=T.MathUtils.damp(feedback.reverse,reverse.visible?1:0,5,dt)
    const moving=clamp(Math.abs(speed)/4,0,1)
    pitch=T.MathUtils.damp(pitch,braking?-.049*moving*Math.sign(signed):.022*acceleration,8,dt)
    roll=T.MathUtils.damp(roll,-.032*turn*moving,6,dt)
    car.rotation.set(pitch,0,roll)
    car.position.y=Math.sin(distance*4.3)*.012*moving*clamp(options.roughness??.13,0,1)
    signal.visible=Math.abs(turn)>.38&&t% .75<.39
    signal.position.x=turn>0?-.57:.57
    brake.visible=braking
    car.visible=effects.visible=true
    // A second steering sample can arrive without a fresh actor pose.
    // Preserve the pose captured before the first steering correction.
    if(!hasDriver)for(const {node,position,quaternion} of joints){
      position.copy(node.position);quaternion.copy(node.quaternion)
    }
    // Positive turn is positive local yaw (left), matching the bicycle.
    const input=clamp(turn,-1,1),curve=Math.tan(.46*input)/(2*axle)
    for(const {s,front,pivot,rim} of wheels){
      if(front)pivot.rotation.y=Math.atan(2*axle*curve/(1+s*track*curve))
      const r=car.userData.radius??radius
      pivot.position.y=(r-car.position.y+pitch*pivot.position.z*car.scale.z-roll*pivot.position.x*car.scale.x)/car.scale.y
      pivot.scale.set(1,r/radius/car.scale.y,r/radius/car.scale.z)
      rim.rotation.x=-distance/r
    }
    steer.rotation.set(-.36,0,input*.68)
    needle.rotation.z=2.23-4.46*clamp(Math.abs(speed)*3.6/80,0,1)
    const light=Number(options.lights??override??clamp(night,0,1))
    lamps.color.setScalar(.22+1.1*light)
    pool.material.opacity=.39*light;pool.visible=light>.01
    pool.rotation.y=.085*input
    frame.position.set(driver*car.scale.x,car.position.y+.565*(car.scale.y-1),.112*car.scale.z)
    body.position.set(0,.574,0)
    body.rotation.set(.04+.005*sin(2*t)+pitch-.062*feedback.brake,.034*input-.19*feedback.reverse,roll*.63)
    applied.copy(body.quaternion)
    head.rotation.set(-.036,.22*input+.021*sin(t)-.84*feedback.reverse,-.022*input)
    for(const limb of limbs){
      const {leg,knee,foot,angles}=limb
      const {pedal,s}=limb,push=s>0?feedback.gas:feedback.brake
      pedal.rotation.x=-.27+.075*push;pedal.position.z=-.593-.016*push
      const rim=limb.hand.userData.rim,pad=foot.userData.contact
      rim.point.copy(toSeat(point.set(s*gripRadius,0,0).applyQuaternion(steer.quaternion).add(steer.position)))
      rim.rotation.copy(car.quaternion).multiply(steer.quaternion)
      pad.point.copy(toSeat(normal.set(0,0,.012).applyQuaternion(pedal.quaternion).add(pedal.position)))
      pad.rotation.setFromAxisAngle(normal.set(1,0,0),PI/2+pedal.rotation.x).premultiply(car.quaternion)
      if(limb.s>0){
        const brake=feedback.brake,gas=feedback.gas
        solveLeg(.22+.014*brake,.572+.028*gas-.032*brake,.31+.136*gas+.055*brake,angles)
        leg.position.x=.114-.084*brake
      }
      leg.position.set(leg.position.x,.584,0)
      leg.rotation.x=angles.hip;knee.rotation.x=angles.knee;foot.rotation.x=angles.ankle
      grasp(limb,body,frame,steer)
    }
  }
  function hide(){
    if(!car.visible)return
    car.visible=effects.visible=false
    hinge.rotation.y=0;door=false;previous=-1;pitch=roll=lastSpeed=0
    feedback.door=feedback.brake=feedback.reverse=feedback.gas=0
    limbs[1].leg.position.x=.114
    car.rotation.set(0,0,0);car.position.y=0
    // A newer walk, bicycle or seated animation already owns the skeleton.
    if(!body.quaternion.equals(applied))return
    for(const {node,position,quaternion} of joints){
      node.position.copy(position);node.quaternion.copy(quaternion)
    }
  }
  return {update,hide,setDoor(value){door=!!value},setLights(value){override=value}}
}
