// Badminton, table tennis and tennis against one opponent: free movement, a
// real ball, and strokes that depend on where you stand and when you press.
import * as T from 'three'
import {part} from '../../../actors/avatar/avatar-mesh.js'
import {ground,fields} from '../../../world/map/layout.js'
import {jab} from '../../../narrative/events/taunts.js'
import {courtPlayer,curtain,racketArm,rival} from './court-player.js'
import {courtPad} from './court-pad.js'
import {sports,advance,aim,foresee,inside,scoreboard} from './ball-flight.js'

const {clamp,damp,smoothstep}=T.MathUtils
const wood=0xc98f56
const paddle=color=>({block,egg,line})=>{
  line(wood,[-.055,0,0],[.055,0,0],.014,.016,12)
  egg(0x5b3a24,.125,0,0,.082,.078,.0045);egg(color,.127,0,.005,.079,.075,.004);egg(0x20242a,.127,0,-.005,.079,.075,.004)
}
const strung=(frame,grip,scale,round)=>({add,line})=>{
  const c=.5*scale,rx=.145*scale,ry=(round?.118:.108)*scale
  line(grip,[-.07,0,0],[.12*scale,0,0],round?.0165:.0135,round?.0165:.0135,12)
  for(let i=0;i<7;i++)line(0xf6f1e2,[i*.026*scale-.058,0,0],[i*.026*scale-.053,0,0],round?.0175:.0145)
  if(round){for(const s of [-1,1])line(frame,[.12*scale,0,0],[c-rx*.9,s*ry*.5,0],.0085,.0085,8)}
  else line(frame,[.11*scale,0,0],[c-rx,0,0],.0046,.0046,10)
  add(frame,new T.TorusGeometry(rx,round?.0105:.0052,9,44),new T.Vector3(c,0,0),null,new T.Vector3(1,ry/rx,1))
  const n=round?8:9
  for(let i=-n+1;i<n;i++){
    const a=i/n,b=Math.sqrt(1-a*a)
    line(0xfaf8ee,[c+rx*a,-ry*b,0],[c+rx*a,ry*b,0],.0011,.0011,4);line(0xfaf8ee,[c-rx*b,ry*a,0],[c+rx*b,ry*a,0],.0011,.0011,4)
  }
}
function shuttlecock({egg,loft,line}){
  egg(0xffce36,0,0,0,.034,.036,.034)
  loft(0x194454,[[.009,.033,.033],[.026,.031,.031]])
  for(let i=0;i<14;i++){
    const a=i*Math.PI/7,x=Math.cos(a),z=Math.sin(a)
    line(0xffffff,[x*.024,.023,z*.024],[x*.068,.147,z*.068],.014,.004,6)
  }
  loft(0xffffed,[[.092,.053,.053],[.098,.056,.056]])
}

function table({block,line}){
  const blue=0x1b5f8f,white=0xfffbf0,steel=0x2a3a44
  block(blue,0,.742,0,1.525,.036,2.74,.006)
  for(const side of [-1,1]){
    block(white,.7525*side,.7605,0,.02,.0012,2.74,.0004);block(white,0,.7605,1.36*side,1.525,.0012,.02,.0004)
    block(steel,0,.7,side*.68,1.36,.05,.05,.01)
    for(const x of [-.6,.6]){block(steel,x,.36,side*.98,.05,.68,.05,.01);line(steel,[x,.08,side*.98],[x*.98,.62,side*.36],.012);line(0x11181d,[x,.03,side*.98],[x,0,side*.98],.03,.03,12)}
    line(steel,[side*.79,.7,0],[side*.79,.925,0],.009,.009,10);block(steel,side*.79,.715,0,.05,.07,.06,.01)
  }
  block(white,0,.7605,0,.005,.0012,2.74,.0004)
  for(let i=-38;i<=38;i++)line(0x27424f,[i*.0206,.765,0],[i*.0206,.905,0],.0009,.0009,4)
  for(let i=0;i<=7;i++)line(0x27424f,[-.785,.768+i*.0186,0],[.785,.768+i*.0186,0],.0009,.0009,4)
  block(white,0,.906,0,1.57,.015,.007,.002)
}

// How each sport feels: speeds in m/s, times in seconds, distances in metres.
const rules={
  badminton:{equip:'court:badminton',length:.5,draw:strung(0xf0b13c,0x17333f,1),foe:strung(0x3f8fd6,0x402a2a,1),run:5.4,base:3.9,front:.7,back:7.6,side:3.5,arm:.86,top:2.62,low:.22,stand:.80,camera:[3.75,9.4,61],look:[.6,-.7],chase:[.66,.32],
    depth:{hit:[3,6.3],power:[2.5,5.8],soft:[.8,2.2]},mark:.46,
    names:['高远球','杀球','网前吊球'],actions:['击球','杀球','吊球'],hint:{keys:'WASD 自己跑到绿圈，鼠标指向对面瞄准落点\n左键/空格 击球　右键/F 杀球　中键/C 吊球\n落点圈收拢时出手，按早了会打歪',touch:'摇杆跑位，按住方向决定落点\n圆圈收拢时出手'}},
  table:{equip:'court:table',length:.205,draw:paddle(0xc8322b),foe:paddle(0x2456a8),run:3.0,base:1.98,front:1.5,back:3.35,side:1.55,arm:.66,top:1.75,low:.62,stand:.46,camera:[2.75,4.05,50],look:[.74,-.15],shift:-.5,chase:[.37,.30],
    depth:{hit:[.55,1.22],power:[.7,1.28],soft:[.2,.65]},mark:.085,
    names:['推挡','弧圈抢攻','搓短球'],actions:['推挡','抢攻','搓球'],hint:{keys:'WASD 自己跑位，鼠标指向对面瞄准落点\n左键/空格 推挡　右键/F 抢攻　中键/C 搓短球\n落点圈收拢时出手，按早了会打歪',touch:'摇杆跑位，按住方向决定落点\n圆圈收拢时出手'}},
  tennis:{equip:'court:tennis',length:.55,draw:strung(0xe8553d,0x22272c,1.18,true),foe:strung(0x3f6fd6,0x22272c,1.18,true),run:6.6,base:12.3,front:1.1,back:16.2,side:6.6,arm:.92,top:2.85,low:.2,stand:.96,camera:[5.6,9.2,38],look:[1.0,-8],chase:[.64,.32],
    depth:{hit:[5,11.4],power:[5,11.2],soft:[1.5,5.5]},mark:.7,
    names:['上旋球','重击','放小球'],actions:['击球','重击','小球'],hint:{keys:'WASD 自己跑位，鼠标指向对面瞄准落点\n左键/空格 击球　右键/F 重击　中键/C 小球/挑高\n落点圈收拢时出手，按早了会打歪',touch:'摇杆跑位，按住方向决定落点\n圆圈收拢时出手'}}
}
// The same rackets for whoever plays on a court without a match.
export const rackets=Object.fromEntries(Object.entries(rules).map(([kind,{length,draw,equip}])=>[kind,{length,draw,equip}]))
export const tennisCourt=(()=>{
  const ring=fields.find(f=>f.id===1580069546)?.ring
  if(!ring)return null
  const [a,b,c]=ring,x=ring.reduce((s,p)=>s+p[0],0)/4,z=ring.reduce((s,p)=>s+p[1],0)/4
  const long=Math.hypot(b[0]-c[0],b[1]-c[1])>Math.hypot(a[0]-b[0],a[1]-b[1])?[b,c]:[a,b]
  return {x,z,yaw:Math.atan2(long[0][0]-long[1][0],long[0][1]-long[1][1])}
})()

export function racketGame(sport,place){
  return ctx=>match(ctx,sport,typeof place==='function'?place(ctx):place)
}
function match({scene,hero,camera,chime,activity,memory,rival:inviter},sport,{x:cx,y:cy=0,z:cz,yaw=0}){
  const npcName=activity.foe?.name??activity.npcName,look=activity.foe?.look??activity.look,friend=activity.foe?null:inviter
  const s=sports[sport],r=rules[sport],court=new T.Group();court.name='SportsCourt';court.position.set(cx,cy,cz);court.rotation.y=yaw;scene.add(court)
  const cs=Math.cos(yaw),sn=Math.sin(yaw)
  const world=(u,v,y=0,out=new T.Vector3())=>out.set(cx+u*cs+v*sn,cy+y,cz-u*sn+v*cs)
  const foe=rival(scene,friend,look);foe.root.name='ClubRival'
  const desk=sport==='table'?part(court,'court:table:desk',table):null
  if(desk){desk.name='ClubTable';desk.castShadow=desk.receiveShadow=true}
  const ball=sport==='badminton'?part(court,'badminton:shuttle',shuttlecock):part(court,'court:ball:'+sport,({egg,line})=>{
    egg(sport==='table'?0xffa53a:0xd9ee4a,0,0,0,s.radius,s.radius,s.radius)
    if(sport==='tennis')for(let i=0;i<20;i++){const a=i*Math.PI/10,b=a+Math.PI/10,f=t=>[s.radius*1.01*Math.cos(t),s.radius*.55*Math.sin(2*t),s.radius*1.01*Math.sin(t)].map((v,k,n)=>v*s.radius*1.01/Math.hypot(...n));line(0xfdfff0,f(a),f(b),.0022,.0022,4)}
  })
  ball.name='CourtBall';ball.castShadow=true
  const flat=(geometry,color,opacity)=>{const m=new T.Mesh(geometry.rotateX(-Math.PI/2),new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false}));m.renderOrder=3;court.add(m);return m}
  const shade=flat(new T.CircleGeometry(1,24),0x07191c,.42),spot=flat(new T.RingGeometry(.62,1,36),0xffd257,.9),dot=flat(new T.CircleGeometry(.3,24),0xffd257,.75)
  // With keys and a mouse: where to stand, and where the shot is meant to go.
  const stance=flat(new T.RingGeometry(.84,1,40),0xffffff,.7),target=flat(new T.RingGeometry(.4,1,32),0xff5b2e,.95)
  // A ribbon of recent positions makes fast balls readable.
  const count=16,trailAt=new Float32Array(count*3),trailColor=new Float32Array(count*4),trailShape=new T.BufferGeometry()
  trailShape.setAttribute('position',new T.BufferAttribute(trailAt,3));trailShape.setAttribute('color',new T.BufferAttribute(trailColor,4))
  const trail=new T.Points(trailShape,new T.PointsMaterial({size:s.radius*(sport==='table'?3:4.4),vertexColors:true,transparent:true,depthWrite:false}));trail.frustumCulled=false;court.add(trail)
  const pad=courtPad([{id:'hit',name:r.actions[0],key:'左键 / 空格',code:['KeyJ'],button:0,main:true},{id:'power',name:r.actions[1],key:'右键 / F',code:['KeyF','KeyK'],button:2},{id:'soft',name:r.actions[2],key:'中键 / C',code:['KeyC','KeyL'],button:1}],{hint:r.hint})
  const players=[hero,foe].map((person,i)=>{
    const body=courtPlayer(person,{own:!i})
    const arm=racketArm(body,{kind:sport,draw:()=>{const m=part(scene,r.equip+i,i?r.foe:r.draw);m.name=i?'RivalRacket':'PlayerRacket';m.castShadow=true;return m},parent:scene})
    return {i,sign:i?-1:1,body,arm,u:0,v:0,vu:0,vv:0,charge:null,kind:null,want:null,plan:null,late:0,rest:0}
  })
  const [me,it]=players
  const b={x:0,y:1,z:0,vx:0,vy:0,vz:0,spin:0}
  let board,phase,age,flight,hitter,bounces,rally,longest,winners,wait,faults,over,camU=0,time=0,seed,called,live=false,camV=sport==='tennis'?r.base:0,first=true,lastShot='',shakeAge=9
  // The opponent grows with the player's record.
  const level=()=>clamp(.62+.07*(memory?.get('court:'+sport+':wins')||0),.62,.96)
  const point=new T.Vector3()
  // An arm and a racket away from the ball at the side, under it when it is high.
  const beside=y=>T.MathUtils.lerp(r.stand,.30,smoothstep(y,1.45,1.95))

  const show=curtain(camera),end={badminton:3.6,table:1.98,tennis:3.8}[sport]
  let run=[0,0],words=Math.floor(Math.random()*6)
  function reset(){
    show.stop();run=[0,0]
    board=scoreboard(sport);rally=longest=winners=0;over=null;seed=0;first=true;faults=0
    for(const p of players){p.charge=p.kind=p.plan=null}
    serveUp();pad.score(...shown());pad.info('');pad.hint()
  }
  const shown=()=>{const t=board.text();return [t[0],t[1],`你　对　${npcName}`,sport==='tennis'?`${board.games[0]} 局`:'',sport==='tennis'?`${board.games[1]} 局`:'']}
  const home=p=>({u:0,v:r.base})
  function serveUp(){
    phase='serve';age=0;rally=0;bounces=0;flight=null;called=false;lastShot='';hitter=null
    const p=players[board.server],even=(board.points[0]+board.points[1])%2===0
    for(const q of players){q.plan=null;q.charge=null;q.kind=null;q.vu=q.vv=0;q.serveU=0}
    // Diagonal service where the sport asks for it
    const corner=sport==='tennis'?(even?1:-1)*1.0:sport==='badminton'?(even?1:-1)*.62:.25
    p.serveU=corner*p.sign;p.serveV=sport==='tennis'?12.15:sport==='badminton'?2.7:1.72
    const o=players[1-board.server];o.serveU=-(sport==='tennis'?(even?1:-1)*2.9:sport==='badminton'?(even?1:-1)*.7:0)*p.sign;o.serveV=r.base
    wait=board.server?1.15:0
    pad.info(board.server?`${npcName} 发球`:sport==='badminton'?'你发球：按击球键':'你发球：按一次抛球，再按一次击出')
  }
  const goalOf=(p,u,v)=>({x:u,z:-p.sign*v})
  // The mouse on the far side of the net, as across and depth.
  const ray=new T.Raycaster(),ndc=new T.Vector2(),level0=new T.Plane(new T.Vector3(0,1,0)),hitAt=new T.Vector3()
  function pointed(){
    const m=!pad.touch&&pad.mouse
    if(!m)return null
    ray.setFromCamera(ndc.set(m.x/innerWidth*2-1,1-m.y/innerHeight*2),camera)
    level0.constant=-(cy+(s.top??s.floor))
    if(!ray.ray.intersectPlane(level0,hitAt))return null
    const dx=hitAt.x-cx,dz=hitAt.z-cz
    return {u:clamp(dx*cs-dz*sn,-s.half[0]*.95,s.half[0]*.95),v:-(dx*sn+dz*cs)}
  }
  // Send the ball away. `sharp` from 0 to 1 says how well the stroke was hit.
  function strike(p,kind,sharp,serve=false,timing=''){
    const from={x:b.x,y:b.y,z:b.z},foeP=players[1-p.i],high=b.y>(sport==='badminton'?1.75:sport==='table'?1.12:1.55)
    const aimed=p.i?null:pointed()
    let dir=p.i?p.dir:aimed?{x:clamp(aimed.u/(s.half[0]*.8),-1,1),z:0}:pad.stick
    const wide=s.half[0]*(serve?.7:.8),lead=clamp(dir.x*(aimed?1:1.15),-1,1)
    let u=wide*lead||(-foeP.u*.35+(Math.random()-.5)*wide*.5),v,time,o={spin:0,margin:.14},name=r.names[kind==='power'?1:kind==='soft'?2:0]
    const deep=clamp(-dir.z*(p.i?-1:1),-1,1)
    if(sport==='badminton'){
      if(serve){v=5.4;time=2.0;u=-Math.sign(p.serveU*1||1)*1.2*1;o.margin=1.1;name='高远发球'}
      else if(kind==='power'&&high){v=4.1+deep*.7;time=.40;o.margin=.05;name='杀球'}
      else if(kind==='power'){v=5.1;time=.80;o.margin=.10;name='平抽'}
      else if(kind==='soft'){v=1.35;time=high?.85:1.0;o.margin=.09;name=high?'吊球':'搓球'}
      else{v=5.5+deep*.4;time=b.y<1.2?2.35:1.95;o.margin=.9;name=b.y<1.2?'挑高球':'高远球'}
    }else if(sport==='table'){
      if(serve){v=.95;time=.62;o={spin:2,margin:.05,drop:true};name='发球'}
      else if(kind==='power'){v=1.08;time=high?.30:.38;o={spin:7,margin:.035};name=high?'扣杀':'弧圈球'}
      else if(kind==='soft'){v=.42;time=.60;o={spin:-3,margin:.05}}
      else{v=.98+deep*.12;time=.52;o={spin:3,margin:.07}}
    }else{
      if(serve){v=5.2;u=-Math.sign(p.serveU)*(2.2+lead*Math.sign(-p.serveU)*1.3);time=faults&&!p.i?.95:p.i?.80:.62;o={spin:3,margin:.10};name='发球'}
      else if(kind==='power'){v=9.7+deep*.7;time=high?.62:.80;o={spin:5,margin:.12};name=high?'高压球':'重击'}
      else if(kind==='soft'){const close=foeP.v<6;v=close?10.2:2.9;time=close?2.1:1.25;o={spin:close?0:-3,margin:close?2.4:.25};name=close?'挑高球':'小球'}
      else{v=9.0+deep*1.2;time=1.12;o={spin:6,margin:.45}}
    }
    // The mouse places the ball, within what that stroke can reach.
    if(aimed&&!serve){
      u=aimed.u
      v=clamp(aimed.v,...(name==='挑高球'&&sport==='tennis'?[8.5,11.2]:r.depth[kind]))
    }
    // Rushed strokes fly less true, hard ones forgive less.
    const loose=(1-sharp)*(kind==='power'?1.25:.9)+(serve?.02:.05)
    const spread=s.half[0]*.52*loose,over=s.half[1]*.17*loose
    const rand=()=>(Math.random()+Math.random()-1)*1.4
    const goal=goalOf(p,u+rand()*spread,Math.max(.25,v+rand()*over))
    const fly=aim(s,from,goal,time*(1+.18*(1-sharp)),o)
    // A poor stroke can find the net.
    if(!serve&&Math.random()<loose*loose*(kind==='soft'?.42:.26))fly.y-=sport==='table'?.7:1.5
    Object.assign(b,{vx:fly.x,vy:fly.y,vz:fly.z,spin:fly.spin});b.drop=!!o.drop
    hitter=p.i;bounces=0;called=false;if(!serve)rally++
    longest=Math.max(longest,rally);flight=foresee(s,b)
    p.charge=p.kind=p.plan=null;p.rest=.2;p.to={u:clamp(-goal.x*.22,-1.2,1.2)*(sport==='tennis'?1.8:1),v:r.base}
    const o2=players[1-p.i];o2.plan=null;o2.react=o2.i?.14+.26*(1-level())*Math.random()+.05:0;o2.kind=o2.i?null:o2.kind
    if(o2.i)choose(o2)
    const loud=kind==='power'?1:.6
    chime(sport==='table'?1150:sport==='tennis'?300:760,.07,.07*loud+.03,sport==='table'?820:sport==='tennis'?150:300)
    if(kind==='power'&&!serve){shakeAge=0;if(!p.i&&sharp>.84)pad.shout(`漂亮的${name}！`,'','small');chime(220,.12,.08,90)}
    lastShot=name;if(!p.i)pad.info(`${name}${sharp<.45?' · 没站稳':{good:' · 时机完美',early:' · 按早了',wild:' · 按太早了',late:' · 按晚了'}[timing]??''}`)
    phase='rally';age=0
  }
  // ------------------------------------------------------------- opponent plan
  function choose(p){
    const q=level(),meU=me.u
    const away=meU>.25*s.half[0]?-1:meU<-.25*s.half[0]?1:Math.random()<.5?-1:1
    p.dir={x:(Math.random()<.45+.45*q?away:-away)*(.5+.5*Math.random()),z:0}
    const d=Math.random()-Math.max(0,rally-3)*.03
    p.next=d<.16+.12*q?'power':d<.32?'soft':'hit'
    // Now and then nobody reaches it in time
    p.slip=Math.random()<.05+.22*(1-q)+Math.max(0,rally-4)*.03
  }
  // Where and when a player can meet the ball that is in the air.
  function meet(p){
    if(!flight||hitter===p.i)return null
    let best=null
    const own=z=>z*p.sign>(sport==='table'?1.2:.05)
    for(const k of flight.path){
      if(k.t<flight.t||!own(k.z))continue
      if(sport==='table'&&k.bounces!==1)continue
      if(sport==='tennis'&&k.bounces>1||sport==='badminton'&&k.bounces)break
      if(k.y<r.low||k.y>r.top)continue
      const left=k.t-flight.t,side=k.x-p.u*1
      const stand={u:k.x-p.sign*beside(k.y)*(p.sign*(k.x-p.u)>=-.25?1:-.8),v:Math.abs(k.z)+.36}
      const gap=Math.hypot(stand.u-p.u,stand.v-p.v),late=Math.max(0,gap/r.run-left)
      const ideal=sport==='badminton'?(p.next==='power'||p.kind==='power'?2.45:p.next==='soft'?1.9:2.0):sport==='table'?1.03:k.bounces?1.0:1.5
      const cost=late*6+Math.abs(k.y-ideal)*(sport==='tennis'&&!k.bounces?.9:.55)+left*.10+(sport==='tennis'&&!k.bounces?.9:0)
      if(!best||cost<best.cost)best={cost,t:k.t,x:k.x,y:k.y,z:k.z,stand,late}
    }
    return best
  }
  function strideTo(p,goal,speed,dt){
    const du=goal.u-p.u,dv=goal.v-p.v,d=Math.hypot(du,dv),want=Math.min(speed,d*7)
    const ax=d>.02?du/d*want:0,az=d>.02?dv/d*want:0,rate=(sport==='table'?26:30)*dt
    const ex=ax-p.vu,ez=az-p.vv,e=Math.hypot(ex,ez)||1,k=Math.min(1,rate/e)
    p.vu+=ex*k;p.vv+=ez*k
  }
  function walk(p,dt){
    p.u=clamp(p.u+p.vu*dt,-r.side,r.side);p.v=clamp(p.v+p.vv*dt,r.front,r.back)
  }
  function press(id){
    if(over||phase==='point')return
    if(phase==='serve'){
      if(board.server)return
      if(sport==='badminton'){swingServe(me,.24);return}
      phase='toss';age=0;me.tossed=true;pad.info('再按一次击球');chime(420,.06,.04,620);return
    }
    if(phase==='toss'){
      if(board.server||me.arm.busy)return
      swingServe(me,.16);return
    }
    if(hitter===0)return
    // With keys, the first press sets the timing: mashing swings early.
    if(pad.touch||me.charge==null)me.charge=0
    me.kind=id
  }
  // The shot leaves by itself when the ball arrives, holding only adds power.
  pad.listen(id=>press(id),()=>{})
  function swingServe(p,lead){
    phase='serving';age=0;p.lead=lead
    const best=sport==='tennis'?2.62:1.06
    p.servePower=sport==='badminton'?.95:clamp(1-Math.abs(tossAt(p.tossAge+lead)-best)/(sport==='tennis'?.55:.28),.15,1)
    point.set(b.x,b.y,b.z)
    if(sport!=='badminton')point.y=tossAt(p.tossAge+lead)
    p.arm.start(world(b.x,b.z,point.y,new T.Vector3()),lead)
  }
  const tossV=()=>sport==='tennis'?4.55:2.7
  const tossAt=t=>(sport==='tennis'?1.35:1.0)+tossV()*t-4.905*t*t
  function hold(p,dt){
    // Ball in the free hand before the serve
    const side=sport==='tennis'?.30:sport==='badminton'?.16:.22
    b.x=p.u+p.sign*side;b.z=p.sign*(p.v-(sport==='table'?.30:.52))
    b.y=phase==='serve'?(sport==='tennis'?1.12:sport==='badminton'?.98:1.0):b.y
    b.vx=b.vy=b.vz=0
  }
  function award(side,why){
    if(phase==='point')return
    phase='point';age=0;called=true
    for(const p of players)p.plan=p.charge=p.kind=null
    if(!side&&rally>0&&hitter===0)winners++
    over=board.add(side)
    pad.score(...shown());pad.shout(side?`${npcName} 得分`:'得分！',why,side?'bad':'good')
    run[side]++;run[1-side]=0
    if(over==null&&(side?run[1]>1||Math.random()<.4:rally>7&&Math.random()<.5))pad.say(npcName,jab(side?activity.kind:'grudge',words++))
    pad.info(rally>3?`这一球打了 ${rally} 拍`:'')
    chime(side?230:784,.22,.09,side?130:1175)
  }
  function ruling(event){
    const receiver=1-hitter,side=players[receiver].sign
    if(event==='net'){
      if(sport==='tennis'&&rally===0&&!faults){fault('下网');return}
      setTimeoutPoint(receiver,'下网');return
    }
    const here=Math.sign(b.z)===side
    if(event==='table'){
      if(b.drop){b.drop=false;chime(980,.04,.06,700);return}
      chime(980,.04,.07,700)
      if(!here)return award(receiver,'没过网')
      if(++bounces>1)award(hitter,'两跳')
      return
    }
    if(sport==='table')return award(bounces?hitter:receiver,bounces?players[receiver].i?'没接到':'漏接了':'出台')
    if(bounces===0){
      let good=here&&inside(s,b)
      if(rally===0&&sport==='tennis')good=here&&Math.abs(b.z)<6.45&&Math.abs(b.x)<4.16&&Math.sign(b.x)!==Math.sign(players[hitter].serveU*1)
      if(!good){
        if(sport==='tennis'&&rally===0&&!faults)return fault('出界')
        return award(receiver,'出界')
      }
      chime(sport==='tennis'?190:140,.07,.06,90)
    }
    bounces++
    if(sport==='badminton')return award(hitter,hitter?'没接到':lastShot+'落地')
    if(bounces>1)award(hitter,hitter?'两跳':lastShot)
  }
  let pending=null
  function setTimeoutPoint(side,why){pending={side,why,at:.34}}
  function fault(why){
    faults=1;pad.shout('一发失误',why,'bad');phase='pause';age=0
  }

  // ----------------------------------------------------------------- a frame
  function physics(dt){
    for(let left=dt;left>1e-6;){
      const h=Math.min(left,1/240);left-=h
      if(phase==='rally'||phase==='point'||phase==='pause'){
        const event=advance(s,b,h)
        if(flight)flight.t=(flight.t??0)+h
        if(event&&phase==='rally'&&!pending)ruling(event)
      }
    }
  }
  function control(dt){
    // The player: the stick leads. On a touch screen the feet help when it is
    // free; with keys you get to the ball yourself.
    const a=pad.stick,stick=Math.hypot(a.x,a.z)>.15,receiving=phase==='rally'&&hitter===1
    me.plan=receiving?meet(me):null
    const slow=me.kind?.82:1
    if(stick&&!me.arm.busy)strideTo(me,{u:me.u+a.x*2,v:me.v+a.z*2},r.run*slow,dt)
    else if(receiving&&!pad.touch)strideTo(me,me,r.run,dt)
    else if(receiving&&me.plan&&flight.t>.12)strideTo(me,me.plan.stand,r.run*(stick?.5:.74),dt)
    else if(phase==='rally')strideTo(me,me.to??home(me),r.run*.45,dt)
    else strideTo(me,{u:me.serveU??0,v:me.serveV??r.base},r.run*.7,dt)
    // The opponent
    if(phase==='rally'&&hitter===0){
      it.react-=dt;it.plan=meet(it)
      if(it.react<=0&&it.plan)strideTo(it,it.plan.stand,r.run*(r.chase[0]+r.chase[1]*level()-Math.min(.2,Math.max(0,rally-4)*.02))*(it.slip?.5:1),dt)
      else strideTo(it,{u:it.u,v:it.v},r.run,dt)
      if(it.plan&&!it.kind)it.kind=it.next
    }else if(phase==='rally')strideTo(it,it.to??home(it),r.run*.6,dt)
    else strideTo(it,{u:it.serveU??0,v:it.serveV??r.base},r.run*.6,dt)
    if(me.charge!=null)me.charge+=dt
    for(const p of players){
      walk(p,dt)
      if(phase!=='rally'||hitter===p.i||!p.kind||p.arm.busy&&p.meet)continue
      swingAt(p)
    }
  }
  // Begin the swing as soon as the contact is a wind-up away.
  function swingAt(p){
    const lead=sport==='table'?.15:.21,range=r.arm+r.length*.8
    let best=null
    for(const k of flight.path){
      const left=k.t-flight.t
      if(left<0)continue
      if(left>lead+.012)break
      if(k.z*p.sign<=(sport==='table'?1.02:.03)||sport==='table'&&k.bounces!==1||k.bounces>1||sport==='badminton'&&k.bounces)continue
      if(k.y<r.low-.1||k.y>r.top)continue
      const front=p.v-Math.abs(k.z),gap=Math.hypot(k.x-p.u,front*.8)
      if(gap>range)continue
      // Ideal: in front of the body, an arm away, at a comfortable height
      const height=sport==='badminton'?(p.kind==='power'?2.4:1.9):sport==='table'?1.05:1.05
      const score=Math.abs(front-.36)*1.1+Math.abs(Math.abs(k.x-p.u)-beside(k.y))*.55+Math.abs(k.y-height)*(sport==='badminton'?.42:.3)
      if(!best||score<best.score)best={score,left,x:k.x,y:k.y,z:k.z,t:k.t,front}
    }
    if(!best)return
    // Wait while the ball still gets better, unless it is about to pass.
    const later=flight.path.find(k=>k.t>flight.t+lead+.03)
    if(best.left>=lead-.02&&later){
      const front=p.v-Math.abs(later.z),height=sport==='badminton'?(p.kind==='power'?2.4:1.9):1.05
      const next=Math.abs(front-.36)*1.1+Math.abs(Math.abs(later.x-p.u)-beside(later.y))*.55+Math.abs(later.y-height)*(sport==='badminton'?.42:.3)
      if(next<best.score-.004&&front>.05&&later.y>r.low+.1&&!(sport==='tennis'&&later.bounces>1)&&!(sport==='badminton'&&later.bounces))return
    }
    const run=Math.hypot(p.vu,p.vv)/r.run
    let sharp=1-best.score*.62-run*.16
    // The ring on the floor closes when the ball arrives: press then.
    const held=me.charge??0
    // Keys and mouse ask for a tighter window than a thumb on a screen.
    const timing=pad.touch?held<.03?'late':held<.34?'good':held<.75?'fine':'early'
      :held<.02?'late':held<.26?'good':held<.45?'fine':held<.8?'early':'wild'
    if(!p.i)sharp+={late:-.18,good:.12,fine:-.04,early:-.18,wild:-.34}[timing]
    else sharp=clamp(sharp,.2,1)*(.80+.2*level())-Math.max(0,rally-7)*.018
    p.meet={...best,sharp:clamp(sharp,.05,1),kind:p.kind,left:best.left,timing:p.i?'':timing}
    p.arm.start(world(best.x,best.z,best.y,new T.Vector3()),Math.max(.05,best.left))
  }
  function contact(dt){
    for(const p of players){
      if(!p.meet)continue
      p.meet.left-=dt
      if(p.meet.left>0)continue
      const {x,y,z,sharp,kind,timing}=p.meet;p.meet=null
      if(phase!=='rally'||hitter===p.i||pending)continue
      Object.assign(b,{x,y,z});strike(p,kind,sharp,false,timing)
    }
  }
  function update(t,dt){
    time=t;shakeAge+=dt
    if(dt>0){
      age+=dt
      control(dt)
      if(pending){pending.at-=dt;if(pending.at<=0){const {side,why}=pending;pending=null;award(side,why)}}
      const server=players[board.server]
      if(phase==='serve'){
        hold(server,dt)
        if(board.server&&age>wait){if(sport==='badminton'){it.dir={x:0,z:0};swingServe(it,.24)}else{phase='toss';age=0}}
      }
      if(phase==='toss'||phase==='serving'&&sport!=='badminton'){
        if(phase==='toss')server.tossAge=age
        else server.tossAge+=dt
        b.y=tossAt(server.tossAge);b.x=server.u+server.sign*(sport==='tennis'?.22:.16);b.z=server.sign*(server.v-(sport==='table'?.34:.5))
        const lead=.16,peak=tossV()/gravityOf
        if(phase==='toss'&&board.server&&age>peak*(sport==='tennis'?1.02:1.35)-lead){it.dir={x:(Math.random()-.5)*2,z:0};swingServe(it,lead)}
        if(phase==='toss'&&b.y<(sport==='tennis'?1.0:.86)){phase='serve';age=0;pad.info('抛球落空了，再来一次')}
      }
      if(phase==='serving'&&age>=server.lead){
        server.meet=null;strike(server,'hit',server.servePower,true)
      }
      contact(dt);physics(dt)
      if(phase==='pause'&&age>.95){const f=faults;serveUp();faults=f}
      if(phase==='point'&&age>(over==null?1.35:1.8)){
        if(over!=null)return finish()
        faults=0;serveUp()
      }
      if(first&&rally>1){first=false;pad.hint('')}
    }
    else for(const p of players)p.vu=p.vv=0
    draw(t,dt)
    if(dt>0)live=true
    pad.show(live)
    return {phase,free:true,score:'',stat:'',cue:'',buttons:[]}
  }
  const gravityOf=9.81
  function finish(){
    live=false;pad.show(false);show.start()
    const won=over===0
    if(won)memory?.set('court:'+sport+':wins',(memory.get('court:'+sport+':wins')||0)+1)
    const line=sport==='tennis'?`你 ${board.games[0]} : ${board.games[1]} ${npcName}`:`你 ${board.points[0]} : ${board.points[1]} ${npcName}`
    return {result:{won,score:winners*10+longest*2+(won?30:0),summary:`${line} · 最长 ${longest} 拍 · 直接得分 ${winners} 个`}}
  }
  const tmp=new T.Vector3(),velocity=new T.Vector3(),axis=new T.Vector3(0,1,0)
  function draw(t,dt){
    if(show.on){
      // Only the winner is in the picture, with the racket still in hand.
      const star=over===0?me:it
      spot.visible=dot.visible=shade.visible=ball.visible=trail.visible=stance.visible=target.visible=false
      world(star.i?.1:-.1,end*star.sign,sport==='badminton'?.018:0,tmp)
      show.draw(t,star.body,tmp.x,tmp.y,tmp.z,(star.i?Math.PI:0)-yaw,!star.i,()=>star.arm.solve(()=>{}))
      const other=players[1-star.i];world(other.sign*2.6,other.sign*r.base,0,other.body.root.position);other.body.root.updateMatrixWorld(true);other.arm.solve()
      return
    }
    ball.visible=shade.visible=trail.visible=true
    for(const p of players){
      p.arm.update(dt)
      const {root}=p.body,heading=(p.i?Math.PI:0)-yaw
      world(p.u,p.v*p.sign,sport==='badminton'?.018:0,root.position)
      const vu=p.vu,vv=p.vv*p.sign
      p.body.move(t,dt,vu*cs+vv*sn,-vu*sn+vv*cs,heading,{twist:p.arm.twist,lean:p.arm.busy?-.06:-.10})
      const serving=board.server===p.i&&(phase==='serve'||phase==='toss')
      p.arm.solve(serving?()=>{
        world(b.x,b.z,phase==='toss'?Math.min(b.y,sport==='tennis'?1.75:1.25):b.y,tmp);p.arm.carry(tmp)
      }:undefined)
    }
    ball.position.set(b.x,b.y,b.z)
    const speed=Math.hypot(b.vx,b.vy,b.vz)
    if(sport==='badminton'){
      if(speed>.4)ball.quaternion.setFromUnitVectors(axis,velocity.set(b.vx,b.vy,b.vz).normalize().negate())
      else if(phase==='serve')ball.quaternion.identity()
    }else ball.rotation.x+=speed*dt*3
    const floor=s.top&&Math.abs(b.x)<s.half[0]&&Math.abs(b.z)<s.half[1]?s.top:s.floor
    shade.position.set(b.x,floor+.012,b.z);shade.scale.setScalar(s.radius*(sport==='badminton'?2.2:1.35)*(1+.16*Math.max(0,b.y-floor)));shade.material.opacity=.46/(1+.35*Math.max(0,b.y-floor))
    // Where it comes down, and how close it is to doing so
    const coming=phase==='rally'&&hitter===1&&flight?.landing&&!bounces
    spot.visible=dot.visible=!!coming
    if(coming){
      const {x,z}=flight.landing,left=clamp(((me.plan?.t??flight.landing.t)-.38-flight.t)/1.1,0,1),size=(sport==='tennis'?.62:sport==='table'?.13:.44)
      spot.position.set(x,floorAt(x,z)+.014,z);dot.position.copy(spot.position);spot.scale.setScalar(size*(1+1.5*left));dot.scale.setScalar(size)
      const ready=me.kind?0x7be0ad:0xffd257;spot.material.color.setHex(ready);dot.material.color.setHex(ready)
    }
    const stand=!pad.touch&&phase==='rally'&&hitter===1&&me.plan?.stand
    stance.visible=!!stand
    if(stand){
      stance.position.set(stand.u,floorAt(stand.u,stand.v)+.012,stand.v);stance.scale.setScalar(Math.max(.16,r.arm*.45))
      stance.material.color.setHex(Math.hypot(stand.u-me.u,stand.v-me.v)<r.arm*.5?0x7be0ad:0xffffff)
    }
    const aimed=phase!=='point'&&!show.on&&pointed()
    target.visible=!!aimed
    if(aimed){
      const v=-clamp(aimed.v,...r.depth.hit)
      target.position.set(aimed.u,floorAt(aimed.u,v)+.016,v);target.scale.setScalar(r.mark)
    }
    const flying=phase==='rally'||phase==='point'
    for(let i=count-1;i>0;i--){trailAt.copyWithin(i*3,(i-1)*3,i*3)}
    trailAt.set([b.x,b.y,b.z],0)
    const hot=clamp((speed-6)/18,.12,1)
    for(let i=0;i<count;i++)trailColor.set([1,.97-.25*hot,.86-.5*hot,flying&&dt>0?.8*hot*(1-i/count)**1.4:0],i*4)
    trailShape.attributes.position.needsUpdate=trailShape.attributes.color.needsUpdate=true
    pad.lit('hit',!!coming&&!me.kind);pad.lit('power',!!me.plan&&me.plan.y>(sport==='badminton'?1.95:9)&&!me.kind)
    const [height,back,fov]=r.camera,narrow=smoothstep(1.25-camera.aspect,0,.7),shake=shakeAge<.22?.035*Math.sin(shakeAge*70)*(1-shakeAge/.22):0
    camU=damp(camU,me.u*(sport==='tennis'?.62:.42),5,dt||.016)
    // On the large court the camera walks along behind the player.
    const follow=sport==='tennis';camV=damp(camV,follow?Math.max(8.5,me.v):0,3.2,dt||.016)
    world(camU+(r.shift??0)*(1-narrow),camV+back+narrow*(follow?1.6:sport==='table'?.9:0),height+narrow*.5+shake,camera.position)
    camera.lookAt(world(camU*.55,r.look[1]+(follow?camV:0),r.look[0],tmp))
    const wide=fov+narrow*(sport==='badminton'?26:20)
    if(camera.fov!==wide){camera.fov=wide;camera.updateProjectionMatrix()}
    if(dt>0)me.meetShown=!!me.plan
  }
  const floorAt=(x,z)=>s.top&&Math.abs(x)<s.half[0]+.02&&Math.abs(z)<s.half[1]+.02?s.top:s.floor
  function dispose(){
    pad.dispose()
    for(const p of players){p.arm.dispose();p.body.dispose()}
    foe.root.removeFromParent();court.removeFromParent();trailShape.dispose()
    for(const m of [shade,spot,dot,stance,target])m.geometry.dispose()
    for(const m of [shade,spot,dot,stance,target,trail])m.material.dispose()
  }
  for(const p of players){p.u=p.sign*.3;p.v=r.base}
  return {reset,press:()=>press('hit'),update,dispose,free:true,say:words=>pad.say(npcName,words),
    // for tests
    get view(){return {phase,b,me,it,flight,board,hitter,rally,pad}}}
}
export const outdoorTennis=()=>({x:tennisCourt.x,y:ground(tennisCourt.x,tennisCourt.z)-.03,z:tennisCourt.z,yaw:tennisCourt.yaw})
