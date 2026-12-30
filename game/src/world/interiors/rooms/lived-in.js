import {Color} from 'three'

const ink=0x253e47,paper=0xfff5d9,brass=0xd3a15a,porcelain=0xf3efe2,terracotta=0xc75f43,lagoon=0x288481
const sides=[-1,1]

// The shell resets the two existing light intensities before running these updates.
function daylight({scene,controls,updates,windows},bulb){
  const sun=scene.children.find(o=>o.isDirectionalLight),sky=scene.children.find(o=>o.isHemisphereLight)
  if(!sun||!sky)return
  const light=controls.find(c=>c.id==='lights'),warm=new Color(bulb),cool=new Color(0xa6bfdf)
  const noon=new Color(0xfff2dd),late=new Color(0xffbe87),overcast=new Color(0xc6d9ec)
  let shade
  updates.push((t,dt,state={})=>{
    shade??=controls.find(c=>c.id==='curtains')
    const night=state.night??0,hour=state.hour??12,wet=state.raining||[2,4,5,7].includes(state.weather)
    const low=Math.min(1,Math.max(0,(Math.abs(hour-12)-2.5)/3.5))
    const indoor=light?.active!==false,cloud=wet?.85:state.weather?.36:0
    sun.color.copy(noon).lerp(late,low).lerp(overcast,cloud).lerp(cool,night)
    sun.intensity*=1-.24*cloud-.09*low
    sky.color.setHex(0xf4faff).lerp(cool,.25*cloud+.6*night).lerp(warm,indoor?.08+.59*night:0)
    sky.groundColor.setHex(0xf4dcc1).lerp(cool,night*(indoor?.24:.8))
    for(const pane of windows)pane.color.multiply(sun.color).multiplyScalar(1-.14*cloud)
    if(shade&&!shade.active)sky.intensity*=.96
  })
}

function pot(k,x,y,z,r,flower=false){
  const {cyl,blob}=k
  cyl(terracotta,x,y+.58*r,z,r,1.16*r);cyl(0xe89762,x,y+1.07*r,z,1.09*r,.23*r)
  cyl(0x4b382c,x,y+1.2*r,z,.89*r,.04*r)
  for(let i=0;i<8;i++){
    const a=i*2.4,c=Math.cos(a),s=Math.sin(a)
    blob([0x447e4a,0x86a847,0x286950][i%3],x+.78*r*c,y+(1.65+.1*(i%4))*r,z+.78*r*s,.43*r,1.14*r,.28*r,[.9*s,0,-.9*c])
  }
  if(flower){
    cyl(0x54733f,x,y+2.36*r,z,.055*r,2.26*r)
    for(let i=0;i<6;i++)blob(0xffc34e,x+.42*r*Math.cos(i*1.047),y+(3.5+.42*Math.sin(i*1.047))*r,z,.35*r,.35*r,.19*r)
    blob(0x85442f,x,y+3.5*r,z+.11*r,.38*r,.38*r,.19*r)
  }
}

function dorm(k,ctx){
  const {box,cyl,beam,blob}=k
  for(const p of ctx.locations){
    if(p.kind!=='bed')continue
    const s=Math.sign(p.x),x=p.x-s*.48,z=p.z
    const color=p.z>0?(s>0?lagoon:terracotta):(s>0?0x3e6796:0xd29a43)
    // Folded cotton on the solid side of the top rail, clear of the ladder and curtain track.
    const cloth=(c,u,y,v,w,h,d)=>box(c,x-s*v,y,z+s*u,d,h,w)
    cloth(color,-.28,2.07,.046,.53,.437,.025)
    cloth(color,-.28,2.288,.017,.53,.033,.087)
    for(const y of [1.89,1.936,2.214])cloth(paper,-.28,y,.061,.528,.016,.006)
    for(let i=0;i<4;i++)cloth(0xe0c6a2,-.49+i*.134,1.844,.048,.036,.038,.021)
    // A bedside pocket, spiral notebook, tab and pen clipped on the outside.
    cloth(ink,.218,1.89,.041,.346,.39,.039)
    for(const u of [.105,.331])cloth(ink,u,2.17,.038,.041,.259,.042)
    cloth(paper,.194,2.005,.067,.225,.18,.025);cloth(0xe38b49,.118,2.098,.067,.051,.039,.018)
    cloth(0x597477,.218,1.821,.087,.325,.229,.049);cloth(brass,.217,1.92,.115,.326,.022,.008)
    cloth(paper,.214,1.817,.114,.094,.041,.009);cloth(terracotta,.342,1.976,.076,.024,.179,.025)
    const u=p.x+s*.27,v=p.z-s*.38
    cyl(color,u,1.277,v,.06,.224);cyl(ink,u,1.403,v,.064,.033);cyl(paper,u,1.376,v,.061,.012)
    for(let i=0;i<3;i++)box([0xb05143,paper,0x427277][i],u,1.458+i*.046,v+s*.32,.206,.043,.29,[0,.06*i,0])
  }
  for(const s of sides){
    const x=s*1.291
    box(0x825538,x,2.185,-2.625,.371,.036,.293)
    box(ink,x,2.109,-2.725,.05,.136,.05)
    beam(0x745334,[s,2.384,-2.481],[s*1.16,2.398,-2.79],.005)
    cyl(brass,s*1.16,2.398,-2.77,.021,.06,[Math.PI/2,0,0])
    pot(k,x,2.203,-2.614,.104,s>0)
    for(let n=0;n<2;n++){
      const a=x-s*(.055+.077*n),z=-2.46+n*.023
      beam(0x4e753f,[a,2.37,-2.58],[a,2.17,z],.008)
      const count=(s<0?9:7)-n*2
      beam(0x4e753f,[a,2.17,z],[a,2.17-count*.076,z],.007)
      for(let j=0;j<count;j++){
        const side=j%2?1:-1
        blob(j%3?0x568b4c:0x89af4a,a+.036*side,2.13-j*.076,z,.048,.079,.027,[.14,0,side*.72])
      }
    }
  }
  // Film prints hanging from the lintel. Keep the full-width passage below two metres clear.
  const height=x=>2.384-.125*(1-x*x)
  for(let i=-5;i<5;i++)beam(0x745334,[i/5,height(i/5),-2.481],[(i+1)/5,height((i+1)/5),-2.481],.005)
  for(const [i,x] of [-.83,-.48,.47,.81].entries()){
    const y=height(x)-.111,a=.11*(i%2?1:-1)
    const print=(c,u,v,d,w,h)=>box(c,x+u*Math.cos(a)-v*Math.sin(a),y+u*Math.sin(a)+v*Math.cos(a),-2.47+d,w,h,.006,[0,0,a])
    print(paper,0,0,0,.212,.234);print(i%2?0xf6b374:0x6cabbf,0,.018,.005,.182,.158)
    print(i%2?0x385a68:0x457652,0,-.026,.01,.182,.066)
    print(0xe7b66b,.033,.009,.015,.044,.064);print(0x9f4836,.033,.046,.02,.075,.014)
    print(0xffe496,-.049,.054,.013,.033,.031);print(brass,0,.117,.024,.027,.071)
  }
  const mirror=ctx.residence||ctx.site.id===11?-1:1
  for(const [i,x] of [-.532,.339,.595].entries())pot(k,x*mirror,.842,-4.62,.076,i===1)
  daylight(ctx,0xffd6a2)
}

function book(k,x,y,z,color,w=.37,d=.26,thick=.061){
  const {box}=k
  box(paper,x,y+thick/2,z,w-.018,thick-.01,d-.014)
  for(const dy of [.004,thick-.004])box(color,x,y+dy,z,w,.008,d)
  box(color,x-w/2+.009,y+thick/2,z,.018,thick,d)
  box(brass,x-w*.24,y+thick+.002,z,w*.23,.003,d*.68)
  return y+thick
}

function snacks(k,ctx){
  const {box,cyl,beam}=k
  const stalls=[0x296678,0xa64f28,0x6c527e,0x63824d,0x217069]
  for(const [i,c] of stalls.entries()){
    const x=(i-2)*2.73
    // Short cotton shop curtains below the original signs; the menu remains unobstructed.
    box(0x503b30,x,2.452,-5.078,2.66,.045,.05)
    for(let j=-3;j<=3;j++){
      const u=x+j*.371,h=.247+(3-Math.abs(j))*.024
      box(j%2?paper:c,u,2.45-h/2,-5.058,.357,h,.03)
      box(j%2?c:paper,u,2.49-h,-5.037,.349,.019,.01)
    }
    const end=i%2?-1:1
    for(let j=0;j<3;j++){
      const u=x+end*(.77-.212*j)
      box(paper,u,2.268,-5.145,.14,.35+.049*j,.012,[0,0,(j-1)*.055])
      box(0xb84a35,u,2.439,-5.127,.055,.061,.034)
      for(let l=0;l<4;l++)box(l?ink:terracotta,u,2.317-.051*l,-5.129,l===3?.062:.104,.011,.005)
    }
    // Rear service shelf: stacks of porcelain, bamboo steamers and order bowls.
    box(ink,x,1.175,-7.012,2.59,.065,.817)
    box(0x9eada6,x,1.775,-5.34,2.59,.046,.375)
    for(const s of sides)beam(ink,[x+s*.92,.803,-7.395],[x+s*.92,1.151,-6.749],.022,true)
    for(let j=-1;j<=1;j++){
      const u=x+j*.666,wood=i<3&&j!==0
      for(let n=0;n<(wood?3:(i+j+3)%3+2);n++){
        const y=1.21+(wood?.134:.076)*n,r=wood?.244:.182
        cyl(wood?0xe7af6c:porcelain,u,y+(wood?.066:.037),-6.91,r,wood?.132:.074)
        cyl(wood?0x9b5c31:c,u,y+(wood?.113:.06),-6.91,r+.006,.019)
      }
    }
    if(i!==4){
      const u=x-.81
      cyl(0xf4e5bb,u,1.892,-5.43,.144,.203)
      for(const s of sides)cyl(c,u,1.897+s*.069,-5.43,.147,.018)
      for(let j=0;j<7;j++)cyl(j%3?0x824326:ink,u-.081+j*.027,2.051,-5.43,.009,.372,[0,0,.13-.04*j])
    }
  }
  // The album faces the aisle on the first right-hand table, away from the tray.
  const y=book(k,2.503,.912,2.03,0x25665b,.427,.348,.066)
  for(const s of sides){
    box(paper,2.503+s*.087,y+.005,2.03,.157,.009,.221,[0,.14*s,0])
    box(s<0?0x75a7b0:0xd08a49,2.503+s*.087,y+.012,2.008,.122,.005,.14,[0,.14*s,0])
  }
  box(terracotta,2.39,y-.01,2.238,.052,.008,.118)
  for(const x of [-2.48,2.48])for(const z of [-1.28,2.03]){
    if(x>0&&z>0)continue
    for(const s of sides){
      const u=x+s*.096
      cyl(s>0?0xb54930:0xe2b04d,u,1.021,z,.069,.221);cyl(paper,u,1.02,z,.07,.07)
      cyl(ink,u,1.143,z,.064,.033);cyl(ink,u,1.19,z,.017,.081)
    }
  }
  // A lemon wheel and a pair of paper straws on the drink stall.
  for(const x of [5.08,5.52]){
    cyl(0xe7ab3c,x,1.947,-5.43,.105,.296);cyl(paper,x,2.091,-5.43,.118,.035)
    cyl(lagoon,x,1.958,-5.43,.107,.106)
    beam(terracotta,[x,2.08,-5.43],[x+.057,2.248,-5.43],.015)
    cyl(0xffda44,x-.064,2.049,-5.325,.074,.022,[Math.PI/2,0,0]);cyl(0xfff5b1,x-.064,2.049,-5.31,.058,.012,[Math.PI/2,0,0])
  }
  daylight(ctx,0xffc486)
}

function study(k,ctx){
  const {box,cyl,beam}=k
  // Frame the far sign with the two rear pendants, keeping the centre aisle clear.
  for(const [x,z] of [[-2.4,-3.62],[2.4,-3.62],[0,1.9]]){
    cyl(ink,x,4.134,z,.015,.836)
    cyl(brass,x,3.708,z,.075,.169)
    for(let j=0;j<4;j++)cyl(0x205953,x,3.622-j*.042,z,.153+j*.061,.045)
    cyl(brass,x,3.479,z,.348,.025);cyl(0xffe6a5,x,3.456,z,.287,.028)
  }
  for(const s of sides){
    for(let j=0;j<4;j++){
      const z=4.18-3.35*j,x=s*1.51
      if((s===1&&j===0)||j===3){
        // The lost campus card is at (1.49,4.34), in front of the reading light.
        const bx=s*2.47
        cyl(j?0xb95e41:0x367286,bx,.941,z+.247,.082,.32)
        cyl(ink,bx,1.119,z+.247,.087,.045);cyl(paper,bx,1.074,z+.247,.083,.021)
      }else if((j===1&&s===-1)||(j===2&&s===1)){
        pot(k,x,.781,z+.123,.104)
      }else{
        let y=.781
        for(const c of [0x98463b,0x295365,0xc08a38])y=book(k,x,y,z+.138,c,.302,.283,.056)
        box(terracotta,x,y-.024,z+.313,.037,.006,.142)
      }
      const u=s*2.05
      for(let i=0;i<3;i++){
        const x=u-.22+.193*i
        box([0xf8c857,0xa8d6c6,0xed9a7a][(i+j)%3],x,1.119,-.458+z,.152,.161,.01,[0,0,(i-1)*.127])
        box(0x8d7560,x,1.182,z-.447,.056,.022,.01)
        for(let n=0;n<3;n++)box(0x56594f,x,1.14-.031*n,z-.45,n===2?.064:.1,.006,.006)
      }
    }
    for(const x of [3.43,7.64])pot(k,s*x,2.532,-9.465,.151,x>5)
  }
  // A red ribbon spills over the left corner of the first desk.
  book(k,-5.277,.781,4.336,0x1d5c56,.397,.281,.071)
  box(0xc43233,-5.416,.858,4.463,.054,.009,.593)
  box(0xc43233,-5.416,.719,4.764,.054,.287,.012)
  box(brass,-5.416,.603,4.773,.054,.018,.008)
  // B05: a clinical question book with index tabs and a marker beside the open pages.
  book(k,3.108,.781,.819,0xa5473d,.287,.309,.093)
  for(let j=0;j<4;j++)box([0xe4a443,lagoon,0xe7826e,0xf1c863][j],3.27,.844,.725+j*.067,.053,.007,.041)
  beam(0x355777,[3.003,.79,1.1],[3.17,.79,1.197],.012)
  daylight(ctx,0xffe7b8)
}

function anatomy(k,ctx){
  const {box,cyl,beam,blob}=k,bone=0xf2e5c3,steel=0x809a9f,blue=0x357e91
  // The inner ends of the islands are clear of stools. Leave the existing heart at (2.45,3.98).
  for(const x of [-2.391,2.391])for(const z of [3.98,-.86,-4.98]){
    const s=Math.sign(x),u=x+s*.395
    box(ink,u,.954,z-.558,.21,.048,.211)
    const pivot=[u+s*.196,1.681,z-.555],shade=[x,1.963,z-.228]
    beam(steel,[u,.97,z-.558],pivot,.031);beam(steel,pivot,shade,.029)
    cyl(ink,...pivot,.065,.082,[Math.PI/2,0,0]);cyl(steel,...shade,.078,.116)
    cyl(0x377e7d,x,1.876,z-.228,.179,.085);cyl(ink,x,1.82,z-.228,.25,.047)
    cyl(porcelain,x,1.792,z-.228,.22,.025)
    if(x>0&&z===3.98)continue
    box(0x486976,x,.955,z,.51,.05,.381)
    box(porcelain,x,.988,z,.459,.02,.352)
    if((x<0&&z===3.98)||(x>0&&z===-.86)){
      // Articulated teaching spine with coloured intervertebral spacers.
      cyl(steel,x,1.325,z-.078,.015,.672)
      for(let i=0;i<15;i++){
        const y=1.095+i*.042,a=i*.39,v=z+.046*Math.sin(a),r=.073-i*.0018
        cyl(bone,x,y,v,r,.036);cyl(i<5?terracotta:blue,x,y+.021,v,r*.92,.009)
        for(const side of sides)box(bone,x+r*side,y,v-.025,r*1.19,.021,.038,[0,side*.35,0])
      }
      for(const side of sides)blob(bone,x+side*.087,1.092,z,.1,.116,.067,[0,0,-side*.48])
    }else{
      // Two halves of a bone joint on a coloured display base.
      for(const side of sides){
        const v=x+side*.063
        cyl(bone,v,1.169,z,.036,.34,[0,0,-side*.096])
        blob(blue,v+side*.015,1.334,z,.087,.055,.091)
        blob(bone,v+side*.015,1.435,z,.093,.108,.093)
        beam(bone,[v,1.482,z],[x,1.632,z],.049)
      }
      cyl(bone,x,1.681,z,.065,.161)
      box(terracotta,x,1.389,z+.097,.064,.239,.018,[0,0,.12])
    }
  }
  // Index tabs sit at the free edge of the atlas, not across its illustrated pages.
  for(let i=0;i<5;i++)box([brass,blue,terracotta,lagoon,brass][i],-3.811,1.012,3.793+i*.09,.118,.009,.069)
  book(k,-3.426,.931,-.372,0x8c483e,.39,.252,.037)
  for(let n=0;n<6;n++){
    const x=-3.483+n*.018,y=.979+n*.01,z=-.376+n*.009
    box(n%2?paper:0x98c6c4,x,y,z,.271,.009,.17,[0,.027*n,0])
    box(n%2?terracotta:blue,x+.14,y,z,.045,.009,.072)
  }
  for(const s of sides)for(const z of [3.98,-.86,-4.98]){
    const x=4.68*s
    box(steel,x,.951,z,.774,.043,.491);box(0x456f77,x,.976,z,.729,.009,.443)
    for(let i=0;i<4;i++){
      const u=x-.252+i*.159
      box(i%2?0xf1ca7b:porcelain,u,.999,z-.043,.059,.037,.255)
      cyl(steel,u,.999,z+.115,.021,.141,[Math.PI/2,0,0])
    }
    for(const a of sides){
      const u=x+a*.369
      box(steel,u,.991,z,.026,.069,.488)
      cyl(porcelain,u,1.071,z-.469,.077,.282);cyl(a<0?blue:terracotta,u,1.23,z-.469,.067,.044)
      box(a<0?blue:terracotta,u,1.083,z-.393,.1,.067,.008)
    }
  }
  daylight(ctx,0xf0f8ff)
}

export function livedIn(k,ctx){
  const {site,room}=ctx
  if(site.type==='dorm'&&room.endsWith(' 宿舍'))dorm(k,ctx)
  else if(site.id===24&&room==='二楼小吃街')snacks(k,ctx)
  else if(site.id===1&&room==='自习室')study(k,ctx)
  else if(site.id===20&&room==='2F 局解实验室')anatomy(k,ctx)
}
