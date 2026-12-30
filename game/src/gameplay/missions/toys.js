// Things to spend delivery money on that live in the world next to the player:
// a duck and a skeleton that walk behind, bubbles, lights and a decent coffee.
import * as T from 'three'
import {part} from '../../actors/avatar/avatar-mesh.js'
import {ground} from '../../world/map/layout.js'
import {torch} from '../../actors/npc/torch.js'

const {clamp}=T.MathUtils
const duckArt=({egg,line})=>{
  const y=0xffd84a,o=0xf08a24
  egg(y,0,.16,.01,.105,.095,.15);egg(y,0,.19,.15,.05,.045,.06);egg(y,0,.30,-.10,.072,.070,.072)
  egg(o,0,.285,-.185,.036,.013,.045);for(const s of [-1,1]){egg(0x1b1b1f,s*.040,.322,-.158,.011,.013,.009);egg(0xf3c132,s*.098,.17,.02,.022,.055,.095)}
  egg(y,0,.385,-.09,.012,.026,.012)
}
const footArt=({egg,line})=>{line(0xf08a24,[0,.085,0],[0,.012,0],.009);egg(0xf08a24,0,.010,-.028,.036,.008,.048)}
const bone=0xf1ead6,dark=0x2b2622
const skullArt=({egg,block,line})=>{
  egg(bone,0,.135,.005,.075,.086,.092);egg(bone,0,.052,-.040,.050,.036,.048)
  for(const s of [-1,1]){egg(dark,s*.030,.118,-.079,.021,.023,.006);line(bone,[s*.066,.09,-.03],[s*.040,.075,-.075],.008,.006,8)}
  egg(dark,0,.080,-.088,.009,.013,.004);for(let i=-3;i<=3;i++)block(0xfffdf3,i*.0105,.045,-.083+Math.abs(i)*.002,.008,.016,.006)
}
const trunkArt=({egg,line,block})=>{
  for(let i=0;i<13;i++)egg(bone,0,.02+i*.040,.035-.018*Math.sin(i*.35),.021,.017,.023)
  for(let i=0;i<8;i++){
    const y=.50-i*.036,w=.085+.055*Math.sin(Math.min(1,(i+1)/6)*1.5),n=12
    for(let k=0;k<n;k++){const a=-1.35+2.7*k/n,b=-1.35+2.7*(k+1)/n,p=t=>[Math.sin(t)*w*1.18,y-.030*(1-Math.cos(t)),.045-Math.cos(t)*(w*.95)*.0+(-.10)*Math.cos(t)];if(Math.abs(a)<.22&&i>5)continue;for(const s of [1])line(bone,p(a),p(b),.0065,.0065,6)}
    line(bone,[0,y+.005,.05],[-.135*Math.sin(.9),y,.02],.006,.006,6);line(bone,[0,y+.005,.05],[.135*Math.sin(.9),y,.02],.006,.006,6)
  }
  block(bone,0,.39,-.062,.026,.16,.010,.004)
  for(const s of [-1,1]){line(bone,[0,.525,-.045],[s*.165,.535,.0],.009,.008,8);egg(bone,s*.105,.44,.062,.050,.062,.010);egg(bone,s*.072,.0,.02,.066,.052,.030);egg(bone,s*.045,-.050,-.012,.030,.020,.020)}
}
const longBone=(l,r=.012)=>({egg,line})=>{line(bone,[0,0,0],[0,-l,0],r,r*.9,10);for(const [y,k] of [[0,1.9],[-l,1.8]])for(const s of [-1,1])egg(bone,s*r*.8,y,0,r*k*.75,r*k*.7,r*k*.8)}
const paired=(l)=>({egg,line})=>{line(bone,[-.010,0,0],[-.012,-l,0],.0075,.007,8);line(bone,[.012,-.01,0],[.010,-l,0],.0055,.0055,8);egg(bone,0,0,0,.018,.014,.018);egg(bone,0,-l,0,.017,.012,.015)}
const handArt=({line,egg})=>{egg(bone,0,-.02,0,.022,.024,.012);for(let i=-2;i<=2;i++)line(bone,[i*.008,-.035,0],[i*.015,-.115+Math.abs(i)*.010,-.006],.0042,.003,6)}
const boneFoot=({egg,line})=>{egg(bone,0,-.02,.03,.025,.022,.034);for(let i=-2;i<=2;i++)line(bone,[i*.007,-.024,.01],[i*.014,-.037,-.125+Math.abs(i)*.010],.006,.0045,6)}

function skeleton(scene){
  const root=new T.Group();root.name='SkeletonFriend';const hip=new T.Group();hip.position.y=.86;root.add(hip)
  const mesh=(p,k,f)=>{const m=part(p,'toy:bones:'+k,f);m.castShadow=true;return m}
  const trunk=mesh(hip,'trunk',trunkArt),head=new T.Group();head.position.set(0,.565,.01);trunk.add(head);mesh(head,'skull',skullArt)
  const limb=(parent,x,y,z,a,la,b,lb,c)=>{const u=new T.Group();u.position.set(x,y,z);parent.add(u);mesh(u,a,la);const l=new T.Group();l.position.y=-(a==='thigh'?.40:.285);u.add(l);mesh(l,b,lb);const e=new T.Group();e.position.y=-(b==='shin'?.385:.25);l.add(e);mesh(e,c,c==='hand'?handArt:boneFoot);return {u,l,e}}
  const arms=[-1,1].map(s=>limb(trunk,s*.175,.525,0,'upper',longBone(.285,.0105),'fore',paired(.25),'hand')),legs=[-1,1].map(s=>limb(hip,s*.085,-.02,.01,'thigh',longBone(.40,.0145),'shin',longBone(.385,.0115),'foot'))
  scene.add(root)
  return {root,pose(t,phase,speed,wave){
    const w=clamp(speed/1.4,0,1),swing=.52*w+.14*clamp((speed-3)/3,0,1)
    hip.position.y=.862-.022*w*Math.abs(Math.cos(phase))+.004*Math.sin(t*2);trunk.rotation.set(-.03-.10*clamp((speed-2)/4,0,1),.07*Math.sin(phase)*w,0)
    head.rotation.set(.04*Math.sin(t*1.3),.35*Math.sin(t*.7)*(1-w),.10*Math.sin(t*.9))
    for(const [i,{u,l,e}] of legs.entries()){const p=phase+i*Math.PI,s=Math.sin(p);u.rotation.x=swing*s;const k=Math.max(0,Math.cos(p))*(.95*w);l.rotation.x=-k-.05*w;e.rotation.x=-u.rotation.x-l.rotation.x+Math.max(-.25,-.3*w*Math.max(0,-s))*.6}
    for(const [i,{u,l}] of arms.entries()){const s=Math.sin(phase+(i?0:Math.PI)),side=i?1:-1;u.rotation.set(swing*.8*s,0,side*.07);l.rotation.x=.14+.35*w}
    if(wave>0){arms[1].u.rotation.set(-.15*wave,0,2.55*wave+.07);arms[1].l.rotation.set(0,0,.35*Math.sin(t*9)*wave)}
  }}
}
function duck(scene){
  const root=new T.Group();root.name='DuckFriend';const body=part(root,'toy:duck',duckArt),feet=[-1,1].map(s=>{const f=part(root,'toy:duck:foot',footArt);f.position.x=s*.05;return f});body.castShadow=true;scene.add(root)
  return {root,pose(t,phase,speed){
    const w=clamp(speed/.8,0,1);body.rotation.set(.05*Math.sin(t*2.1)*(1-w),0,.20*Math.sin(phase)*w);body.position.y=.018*Math.abs(Math.sin(phase))*w
    feet.forEach((f,i)=>{const p=phase+i*Math.PI;f.position.set((i?1:-1)*.05,Math.max(0,Math.cos(p))*.045*w,.055*Math.sin(p)*w)})
  }}
}
const boneTalk=['“别熬夜。你看看我。”','“我生前也说，再学五分钟就睡。”','“补钙，真的，我后悔了。”','“骨头一共 206 块。昨天数了，还剩 205。”','“别怕，我只是体脂率低。”','“你刚才跑步的姿势，髌骨看了想辞职。”','“考试周？我陪你，我不用睡。”']
const nameOf={duck:'小黄鸭',bones:'骨架兄'}

export function toys(kit){
  const {scene,state,hero,gear,ui}=kit
  const trail=[],made={},q=new T.Vector3()
  let coffee=0,bubbleTime=0,emit=0,lamp=null,speakAt=40,glow=null
  // Followers walk where the player walked, so they never cross a wall.
  function follow(id,make,back,scale,stride,dt,t){
    const on=gear.has(id)&&!state.inside&&!state.swim&&!state.boat&&!state.aerial&&!state.deck&&!state.lookout
    let f=made[id]
    if(!on){if(f)f.root.visible=false;return null}
    f??=made[id]=Object.assign(make(scene),{x:state.pos.x,z:state.pos.z,phase:0,speed:0,wave:0})
    if(Math.hypot(f.x-state.pos.x,f.z-state.pos.z)>26){f.x=state.pos.x;f.z=state.pos.z}
    f.root.visible=!state.first||f.root.visible
    // Walk along the crumbs until close enough.
    let left=0;for(let i=trail.length-1;i>0;i--){left+=Math.hypot(trail[i][0]-trail[i-1][0],trail[i][1]-trail[i-1][1]);if(left>=back){f.goal=trail[i-1];break}}
    const goal=f.goal??[f.x,f.z],dx=goal[0]-f.x,dz=goal[1]-f.z,d=Math.hypot(dx,dz),want=d>.08?Math.min(11,d*3.2):0
    f.speed+=(want-f.speed)*(1-Math.exp(-8*dt));const step=Math.min(d,f.speed*dt)
    if(d>1e-4){f.x+=dx/d*step;f.z+=dz/d*step}
    const near=Math.hypot(state.pos.x-f.x,state.pos.z-f.z),look=f.speed>.3?Math.atan2(-dx,-dz):Math.atan2(-(state.pos.x-f.x),-(state.pos.z-f.z)),turn=Math.atan2(Math.sin(look-f.root.rotation.y),Math.cos(look-f.root.rotation.y))
    f.root.rotation.y+=turn*(1-Math.exp(-7*dt));f.phase+=step/stride*Math.PI
    f.root.position.set(f.x,ground(f.x,f.z),f.z);f.root.scale.setScalar(scale);f.wave=Math.max(0,f.wave-dt)
    f.pose(t,f.phase,f.speed,Math.min(1,f.wave*3,(2.2-f.wave)*3));f.near=near
    return f
  }
  const film=(()=>{const n=64,data=new Uint8Array(n*n*4);for(let i=0;i<n*n;i++){const x=(i%n+.5)/n*2-1,y=Math.floor(i/n)/n*2-1,r=Math.hypot(x,y),a=r>1?0:Math.pow(r,5)*.85+.07+.9*Math.exp(-((x+.42)**2+(y-.45)**2)*46),h=Math.atan2(y,x);data.set([200+55*Math.sin(h*2),215+40*Math.sin(h*2+2),255,255*Math.min(1,a)*(1-T.MathUtils.smoothstep(r,.93,1))],i*4)}const m=new T.DataTexture(data,n,n);m.magFilter=m.minFilter=T.LinearFilter;m.colorSpace=T.SRGBColorSpace;m.needsUpdate=true;return m})()
  const pool=Array.from({length:44},()=>({life:0,v:new T.Vector3()})),bubbles=pool.map(b=>{const s=new T.Sprite(new T.SpriteMaterial({map:film,transparent:true,depthWrite:false}));s.visible=false;return s});let hung=false
  function blow(dt,t){
    if(bubbleTime<=0&&!pool.some(b=>b.life>0))return
    if(!hung){hung=true;for(const s of bubbles)scene.add(s)}
    bubbleTime-=dt;emit-=dt
    for(const [i,b] of pool.entries()){
      const s=bubbles[i]
      if(b.life<=0){s.visible=false;if(bubbleTime>0&&emit<=0){emit=.09;b.life=3.2+Math.random()*3;b.size=.05+Math.random()*.13;const a=-hero.root.rotation.y;s.position.set(state.pos.x+Math.sin(a)*.5,state.pos.y+1.35,state.pos.z-Math.cos(a)*.5);b.v.set(Math.sin(a)*.7+(Math.random()-.5)*1.1,.35+Math.random()*.5,-Math.cos(a)*.7+(Math.random()-.5)*1.1)}continue}
      b.life-=dt;b.v.multiplyScalar(Math.exp(-.5*dt));s.position.addScaledVector(b.v,dt);s.position.y+=dt*.22;s.position.x+=Math.sin(t*1.7+i)*dt*.12
      s.visible=true;s.scale.setScalar(b.size*2*(1+.05*Math.sin(t*6+i)));s.material.opacity=Math.min(1,b.life*4)
    }
  }
  function underglow(t){
    const on=gear.has('glow')&&!kit.garage?.active?.wrap?.glow&&state.mode!=='walk'&&!state.inside&&!state.tank&&(state.night>.2)
    if(!on){if(glow)glow.visible=false;return}
    if(!glow){
      const n=64,d=new Uint8Array(n*n*4);for(let i=0;i<n*n;i++){const x=(i%n+.5)/n*2-1,y=Math.floor(i/n)/n*2-1,r=Math.hypot(x,y);d.set([255,255,255,255*Math.max(0,1-r)**1.5],i*4)}
      const map=new T.DataTexture(d,n,n);map.needsUpdate=true;map.magFilter=T.LinearFilter
      glow=new T.Mesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,blending:T.AdditiveBlending,fog:false}));glow.name='Underglow';glow.renderOrder=4;scene.add(glow)
    }
    glow.visible=true;glow.position.set(state.pos.x,state.pos.y+.05,state.pos.z);glow.rotation.y=hero.root.rotation.y
    glow.scale.set(state.mode==='car'?4.6:2,1,state.mode==='car'?6.8:3.4);glow.material.color.setHSL(t*.09%1,1,.55);glow.material.opacity=.85*Math.min(1,state.night*1.4)
  }
  function use(id){
    if(id==='coffee'){if(!gear.take(id))return false;coffee=75;ui.chime(660,.12,.08,990);ui.notice('冰美式下肚，心率上来了。接下来一分多钟，步行和跑步快 15%。');return true}
    if(id==='bubble'){if(state.inside)return void ui.notice('室内别吹，地板会滑。');if(!gear.take(id))return false;bubbleTime=22;ui.chime(990,.2,.05,1480);return true}
    if(id==='treat'){
      if(!gear.take(id))return false
      kit.memory.set('treat:times',(kit.memory.get('treat:times')||0)+1);kit.celebrate();for(const p of kit.named.people)p.greet=true
      const cast=[['小邱','兄弟！我减肥……算了，今天不减，给你面子。'],['欧阳','谢谢。我的那杯已经帮我多撑了两章。'],['芳姨','同学，你这一请，我手都舀酸了。阿姨记住你了。'],['老白','你是今晚的光。护士站也分到了。'],['许多多','校园墙炸了，标题我想好了：《奶茶侠是谁》']]
      kit.tell({from:'全食堂',icon:'PartyPopper',text:'“老板说今天全场奶茶有人请！”陶然轩排起了长队，广播里念了你的名字。'});const [from,text]=cast[Math.floor(Math.random()*cast.length)];setTimeout(()=>kit.tell({from,icon:'Gift',text}),2600)
      return true
    }
  }
  return {use,
    get pace(){return (coffee>0?1.15:1)*(gear.has('shoes')?1.08:1)},
    update(t,dt){
      coffee=Math.max(0,coffee-dt)
      const last=trail.at(-1);if(!last||Math.hypot(last[0]-state.pos.x,last[1]-state.pos.z)>.22){if(last&&Math.hypot(last[0]-state.pos.x,last[1]-state.pos.z)>9)trail.length=0;trail.push([state.pos.x,state.pos.z]);if(trail.length>70)trail.shift()}
      follow('duck',duck,1.25,1.15,.16,dt,t)
      const bones=follow('bones',skeleton,1.9,1,.62,dt,t)
      if(bones){speakAt-=dt;if(speakAt<=0&&bones.near<4&&!state.activity&&!kit.mission()){speakAt=55+Math.random()*50;bones.wave=2.2;ui.notice('骨架兄：'+boneTalk[Math.floor(Math.random()*boneTalk.length)])}}
      blow(dt,t);underglow(t)
      const dark=(state.hour>=18.7||state.hour<5.6)&&gear.has('torch')&&!state.inside&&state.mode==='walk'&&!state.swim&&!state.boat&&!state.seat&&!state.activity&&!state.first&&!state.aerial&&!kit.phone.shown
      if(dark){lamp??=torch(scene,'PlayerTorch');lamp.update(t,dt,{root:hero.root,model:{skin:hero.avatar.model},range:0,seed:3},ground)}else lamp?.hide()
    },nameOf}
}
