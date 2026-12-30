import {Group,Vector3,InstancedMesh,SphereGeometry,MeshBasicMaterial,Matrix4} from 'three'
import {Capsule} from 'three/addons/math/Capsule.js'
import {kit} from '../../shared/utils/draw.js'
import {ground} from '../../world/map/layout.js'
import {gaitPhase} from '../animation/avatar-gait.js'
import {ambientPerson} from './named-actors.js'
import {vehicleThreat} from './evade.js'

// Local +Z faces the visitor. All three counters stand on level ground outside the through lanes.
const spots=[
  {id:'sweets',x:449.5,z:-423.8,side:-1,from:17,to:21.5,title:'榕下糖水',label:'逛逛糖水夜档',icon:'Soup',tint:0xaf3e34,action:'serve'},
  {id:'club',x:52.5,z:-267,side:1,from:9.5,to:19.5,title:'光影社',label:'看看光影社的照片',icon:'Camera',tint:0x205976,action:'camera'},
  {id:'books',x:13,z:-492,side:1,from:9,to:18.5,title:'旧书交换角',label:'翻翻交换书架',icon:'BookOpen',tint:0x226355,action:'read'}
]
// Curved shoulders on either side of the spring and autumn teaching entrances.
const walks=[{x:60,z:-271.7,dx:0,dz:1,length:15,offset:2.11},
  {x:-104.4,z:-286,dx:-1,dz:0,length:11,offset:3.22}]
const breaks=[9*60+50,11*60+40,16*60+30,18*60+30]
const colors=[0x2a7369,0xcc7540,0x6182ae,0xe2c496,0xb5615a,0x435268,0xd8ab63,0x79905f]
const cream=0xffefcf,wood=0x915639,steel=0x283f43,brass=0xffc65b,inkBlue=0x274a65
const sides=[-1,1]

function display(group,spot){
  const k=kit(group),{box,cyl,beam,blob,sign}=k,{id,tint,title}=spot
  const night=id==='sweets',books=id==='books',front=.39
  for(const s of sides){
    for(const z of [-.308,.308])box(wood,s*1.19,.433,z,.088,.866,.088)
    box(steel,s*1.27,1.234,-.297,.069,2.468,.069)
    beam(wood,[s*1.27,1.99,-.284],[s*1.27,2.35,.407],.051,true)
  }
  box(wood,0,.877,0,2.76,.091,.83);box(0xd4a064,0,.927,0,2.785,.026,.852)
  box(tint,0,.518,front,2.462,.651,.038)
  for(const y of [.226,.797])box(brass,0,y,.413,2.435,.024,.014)
  for(const s of sides)for(let j=0;j<3;j++)box(cream,s*(.892+j*.109),.513,.421,.023,.299,.014,[0,0,s*.206])
  if(night){
    // Pleated canopy and paper lanterns share the existing instance batches.
    for(let j=-6;j<=6;j++){
      const c=j%2?cream:tint,x=j*.249
      box(c,x,2.463,-.085,.25,.054,1.772,[.173,0,0]);box(c,x,2.232,.785,.249,.173,.044)
      cyl(c,x,2.141,.785,.124,.045,[Math.PI/2,0,0])
    }
    const bulbs=new InstancedMesh(new SphereGeometry(1,12,8),new MeshBasicMaterial({color:0xffbd50}),9)
    const matrix=new Matrix4()
    bulbs.name='RhythmLanterns';group.add(bulbs)
    for(let j=-3;j<=3;j++)bulbs.setMatrixAt(j+3,matrix.makeScale(.039,.066,.039).setPosition(j*.269,2.065,.781))
    for(const s of sides){
      const x=s*1.271
      cyl(steel,x,2.028,.521,.011,.625);bulbs.setMatrixAt(s<0?7:8,matrix.makeScale(.188,.246,.188).setPosition(x,1.823,.521))
      for(let j=-3;j<=3;j++)cyl(0xe36425,x,1.823+j*.061,.521,.195-j*j*.008,.011)
      for(const a of sides)cyl(0x7d3124,x,1.823+a*.225,.521,.096,.044)
      cyl(0xcf3625,x,1.481,.521,.019,.239)
    }
    for(let j=0;j<3;j++){
      const x=-.91+.422*j
      cyl(0xb4c4be,x,1.108,-.001,.195,.336);cyl(steel,x,1.276,0,.207,.026)
      cyl([0xdb9a60,0x7d3b29,0xffe9aa][j],x,1.293,0,.178,.019)
      beam(steel,[x-.065,1.31,0],[x+.088,1.563,-.057],.014)
      box(cream,x,1.136,.194,.177,.103,.014);box(tint,x,1.14,.205,.118,.025,.008)
    }
    for(const s of sides)for(let i=0;i<(s<0?5:3);i++){
      const x=.873+s*.167
      cyl(cream,x,.992+i*.062,-.072,.139,.092);cyl(0x296466,x,1.021+i*.062,-.072,.141,.012)
    }
    box(steel,.322,1.139,.193,.448,.371,.045,[-.16,0,0])
    sign('双皮奶',.322,1.194,.252,.367,.125)
    sign('¥ 6',.322,1.066,.266,.254,.098,0,true)
    for(const x of [.67,.939]){cyl(cream,x,.966,.214,.098,.05);cyl(brass,x,1,.214,.08,.022)}
  }else{
    box(wood,0,1.685,-.32,2.61,1.44,.06);box(books?0x285b4b:0xc48e62,0,1.637,-.28,2.472,1.169,.04)
    if(books){
      for(let j=0;j<2;j++){
        const y=1.024+j*.505
        box(0xd2a069,0,y,-.083,2.52,.044,.416)
        for(let i=0;i<19;i++){
          const x=(i-9)*.125,h=.281+((i*5+j)%7)*.027
          box(colors[(i+3*j)%8],x,y+.022+h/2,-.078,.113,h,.269)
          box(cream,x,y+.121,.059,.08,.032,.009)
        }
      }
      for(let i=0;i<4;i++)box(i%2?cream:0x923a33,-.768,.969+.05*i,.26,.349,.047,.234,[0,i*.057,0])
      sign('旧书里的故事',0,.517,.43,1.37,.29,0,true)
    }else{
      for(let i=0;i<6;i++){
        const x=(i%3-1)*.759,y=i<3?1.85:1.33
        box(cream,x,y,-.24,.623,.451,.026,[0,0,.07*(i%3-1)])
        box(i%2?0x75a7c3:0xf3ae71,x,y+.015,-.221,.534,.328,.014)
        box(i%2?0x226054:0x285476,x,y-.098,-.206,.534,.106,.017)
        for(const s of sides)box(0xd59963,x+s*.124,y-.018,-.196,.098,.131,.01)
        box(0x814136,x,y+.056,-.184,.427,.042,.016)
        cyl(tint,x,y+.195,-.18,.022,.057,[Math.PI/2,0,0])
      }
      box(steel,-.38,1.079,.172,.465,.277,.228);box(inkBlue,-.38,1.233,.167,.19,.068,.12)
      for(const [z,r,c] of [[.286,.129,steel],[.352,.104,cream],[.375,.09,inkBlue]])cyl(c,-.357,1.073,z,r,.089,[Math.PI/2,0,0])
      for(let j=0;j<3;j++)box(j%2?cream:brass,.42,.955+.026*j,.19,.392,.024,.266,[0,-.105*j,0])
      sign('周五  景湖外拍',0,.517,.43,1.37,.29,0,true)
    }
  }
  if(night)sign('今晚现炖',0,.517,.43,1.225,.324,0,true)
  box(tint,0,night?2.347:2.274,night?.817:-.203,1.998,.435,.065)
  sign(title,0,night?2.347:2.274,night?.857:-.165,1.915,.374,0,true)
  if(!night){
    cyl(0xb75a3f,1.066,1.043,.237,.116,.206)
    for(let i=0;i<6;i++)blob(i%2?0x74a54a:0x348166,1.066+.084*Math.cos(i),1.228,.237+.074*Math.sin(i),.044,.155,.065,[Math.sin(i),0,-Math.cos(i)])
  }
  k.finish()
}

const treats=[['双皮奶',6,'第一口是奶皮，第二口才吃到藏在底下的红豆。'],['陈皮绿豆沙',4,'阿姨多舀了半勺。陈皮有点苦，正好压住了甜味。']]
function visit(spot,ui,available){
  const {panel,cmd,close,notice}=ui
  const show=(body,back)=>panel('campusRhythm',spot.icon,spot.title,body,back)
  const bind=(id,fn)=>{document.getElementById(id).onclick=fn}
  if(spot.id==='sweets'){
    const account=ui.commerce.account
    let served=false
    const menu=()=>{
      const choices=treats.map(([name,cost],i)=>cmd('rhythm-treat-'+i,'Soup',`${name} · ¥${cost}`)).join('')
      show(`<p class="speech">“双皮奶刚从冰箱拿出来，绿豆沙还是温的。想吃哪碗？”</p><div class="grid">${choices}</div><p class="note">现买现吃 · 可用余额 ¥${account.total()}</p>`)
      treats.forEach(([name,cost,line],i)=>bind('rhythm-treat-'+i,()=>{
        show(`<p class="speech">${name}一碗，堂食。共 ¥${cost}。</p><p id="rhythm-receipt" role="status" class="note"></p><div class="foot">${cmd('rhythm-pay','Check',`支付 ¥${cost}`,true)}</div>`,menu)
        bind('rhythm-pay',e=>{
          if(served||!e.currentTarget.isConnected)return
          if(!available()){close();notice('摊主已经收摊了。');return}
          if(!account.spend(`榕下糖水 · ${name}`,cost)){
            document.getElementById('rhythm-receipt').textContent=`余额不足，还差 ¥${cost-account.total()}。今晚先不买了。`
            return
          }
          served=true;e.currentTarget.disabled=true
          show(`<p class="speech">${line}</p><p class="note">${name} · 已付 ¥${cost} · 余额 ¥${account.total()}${account.persisted?'':' · 本次进度未能保存'}</p><div class="foot">${cmd('rhythm-done','Check','把碗还给阿姨',true)}</div>`)
          bind('rhythm-done',close)
        })
      }))
    }
    menu();return
  }
  const club=spot.id==='club'
  const stories=club?[
    ['景湖的倒影','“这张没对焦在桥上。你看水里，刚好有两个同学撑着同一把伞。”'],
    ['春华堂的窗','“那天等到自习结束，楼上的灯一排排灭下去，最后只亮着楼梯间。”']
  ]:[
    ['一本旧图谱','扉页上留着四届同学的笔迹。最后一行写着：“别带走夹在里面的卡片，留给下一位。”'],
    ['一本诗集','从书脊里滑出一张旧借阅条。背面写着：“那天赶着上课，少看了一页。今天补上。”']
  ]
  const browse=()=>{
    const prompt=club?'“周五傍晚，我们去景湖拍最后一班校车。手机也能拍，不用带相机。”':'架上的旧书都能翻看。有人把自己的故事也留在了里面。'
    show(`<p class="speech">${prompt}</p><div class="grid">${stories.map(([name],i)=>cmd('rhythm-story-'+i,spot.icon,name)).join('')}</div>`)
    stories.forEach(([name,line],i)=>bind('rhythm-story-'+i,()=>show(`<p class="note">${name}</p><p class="speech">${line}</p>`,browse)))
  }
  browse()
}

export function campusRhythm({scene,world,state,ui}){
  const group=new Group(),pool=[],roles=[],probe=new Capsule(new Vector3(),new Vector3(),.34)
  group.name='CampusRhythm';group.visible=false;group.walkers=pool;scene.add(group)
  const stops=spots.map(spot=>({...spot,point:{x:spot.x,z:spot.z+spot.side*.81},display:null}))
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
  const wanted=()=>state.memory?.get('security:wanted')===true
  const clear=(x,z)=>{
    const y=ground(x,z)
    probe.start.set(x,y+.36,z);probe.end.set(x,y+1.42,z)
    return !world.capsuleIntersect(probe)
  }
  let active=0,now=0,lastPose=0,frame=0
  function pose(i,x,z,yaw,speed,action,wet=false){
    const eye=state.crowdFocus??state.pos,range=Math.hypot(x-eye.x,z-eye.z)
    if(range>[15,19,25,30][state.quality])return
    const pos=state.pos
    if((x-pos.x)**2+(z-pos.z)**2<(state.mode==='walk'?.48:8))return
    const point=probe.start.set(x,ground(x,z),z)
    if(vehicleThreat(point,state.hull,.95,false).side)return
    for(const p of world.impactObstacles??[]){
      if(p.root.visible&&distance(p.root.position,point)<1.8)return
    }
    let p=roles[i]
    if(!p||now>=p.recheck||Math.hypot(x-p.safeX,z-p.safeZ)>.25||lastPose>now){
      if(!clear(x,z))return
      if(!p){
        p=roles[i]=ambientPerson(group,'RhythmStudent_'+i,i+9,colors[i%colors.length])
        pool.push(p)
      }
      p.safeX=x;p.safeZ=z;p.recheck=now+.22
    }
    active++;p.frame=frame
    const root=p.root,step=Math.hypot(root.position.x-x,root.position.z-z)
    if(root.visible&&step<.7&&speed)p.phase+=gaitPhase(step,speed)
    root.visible=true;root.position.set(x,ground(x,z),z);root.rotation.y=yaw
    p.speed=speed;p.activity=action
    if(now>=p.nextPose||p.nextPose==null||lastPose>now||step>.7||action!==p.previousAction||p.wet!==wet){
      p.pose(now,action,range,wet);p.previousAction=action;p.wet=wet
      p.nextPose=now+(range>13?.125:range>7?.067:0)
    }
  }
  function open(spot){
    return state.hour>=spot.from&&state.hour<spot.to&&state.weather!==4&&state.weather!==5&&
      !state.inside&&!state.quiet&&state.crowdDensity>0&&!wanted()&&!state.activity
  }
  function available(spot){
    return spot.display?.visible&&open(spot)&&state.mode==='walk'&&!state.ride&&!state.air&&!state.deck&&!state.swim&&
      !state.boat&&!state.fall&&!state.hold&&!state.rest&&!state.seat&&!state.eating&&!state.meal&&
      !state.aerial&&!state.crowdFocus&&!state.wheelOpen&&!state.phoneOpen&&(state.pos.z-spot.z)*spot.side>.45&&distance(spot.point,state.pos)<2.35
  }
  function offer(add){
    if(state.paused||!group.visible)return
    for(const spot of stops)if(available(spot))add(spot.point,2.35,spot.label,()=>{
      if(!state.paused&&available(spot))visit(spot,ui,()=>available(spot))
    })
  }
  function update(t,dt){
    if(state.paused)return
    const {pos,hour,quality,weather,quiet,crowdDensity}=state,eye=state.crowdFocus??pos
    now=t;active=0;frame++;group.visible=false
    const off=quiet||state.inside||crowdDensity<=0||weather===4||weather===5||state.activity||wanted()
    const wet=state.raining||weather===2||weather===7
    const weight=Math.min(1.6,crowdDensity??1)*(wet?.5:1)
    for(const spot of stops){
      const range=distance(spot,eye)
      if(off||range>[29,38,48,57][quality]||!open(spot)){
        if(spot.display)spot.display.visible=false
        continue
      }
      if(!spot.display){
        const board=spot.display=new Group()
        board.name='Rhythm_'+spot.id;board.position.set(spot.x,ground(spot.x,spot.z),spot.z)
        if(spot.side<0)board.rotation.y=Math.PI
        display(board,spot);group.add(board)
      }
      if(state.mode!=='walk'&&distance(pos,spot)<3.4){spot.display.visible=false;continue}
      if(t>=(spot.checkAt??0)||lastPose>t){
        spot.checkAt=t+.5
        spot.blocked=[-1.16,-.58,0,.58,1.16].some(dx=>!clear(spot.x+dx,spot.z))
      }
      if(spot.blocked){spot.display.visible=false;continue}
      group.visible=spot.display.visible=true
      const {x,z,side}=spot,night=spot.id==='sweets'
      const count=Math.min(3,Math.max(1,Math.round([1,2,3,3][quality]*weight)))
      pose(0,x+(night?-.52:1.95)*side,z+(night?-.93:-.37)*side,side<0?-.26:2.67,0,spot.action,wet&&!night)
      if(count>1)pose(1,x-1.45*side,z+side*1.22,side<0?2.68:-.48,0,night?'tea':spot.id==='club'?'notes':'read',wet)
      if(count>2)pose(2,x+1.54*side,z+side*1.57,side<0?3.76:.64,0,night?'snack':'welcome',wet)
    }
    if(!off&&breaks.some(m=>hour*60>=m&&hour*60<m+15))for(const lane of walks){
      const {x,z,dx,dz,length}=lane
      if(Math.hypot(eye.x-x-dx*length/2,eye.z-z-dz*length/2)>[20,25,31,36][quality])continue
      const count=Math.min([2,3,5,6][quality],Math.round([2,2,5,6][quality]*weight))
      // Each shoulder has its own racetrack. No teleport at loop wrap and no crossing the door axis.
      const r=.62,arc=Math.PI*r,loop=(length+arc)*2
      for(let i=0;i<count;i++){
        const side=i%2?1:-1,phase=(t*1.49+Math.floor(i/2)*loop/3+3.1+(i%2?loop/2:0))%loop
        const returnLeg=phase>=loop/2,q=phase%(loop/2),angle=Math.max(0,q-length)/r
        const u=q<=length?q:length+r*Math.sin(angle),v=side*(lane.offset+(returnLeg?-1:1)*r*Math.cos(angle))
        const px=x+dx*(returnLeg?length-u:u)-dz*v,pz=z+dz*(returnLeg?length-u:u)+dx*v
        const forward=(returnLeg?-1:1)*Math.cos(angle),across=-side*(returnLeg?-1:1)*Math.sin(angle)
        pose(i+3,px,pz,Math.atan2(dz*across-dx*forward,-dz*forward-dx*across),1.49,i%3?'walk':'notes',wet)
      }
    }
    for(const p of pool)if(p.frame!==frame)p.root.visible=false
    if(active)group.visible=true
    lastPose=t
  }
  return {update,offer}
}
