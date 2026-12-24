// Prop Hunt: hiders turn into things lying about the square, hunters try to
// hit the right one before time is up.
import * as T from 'three'
import {pushOut,keepInRect,shuffle} from '../arena.js'
import {yawOf,flat,facing} from '../stage.js'

const X1=-17,X2=23,Z1=-372,Z2=-334,HIDE=14,SEEK=65
export const propNames=['木箱','油桶','路锥','盆栽','长椅','垃圾桶','灌木','邮筒']
const radius=[.55,.42,.32,.44,.66,.4,.58,.36]

export function buildProp(art,type,parent){
  const g=new T.Group();parent.add(g)
  const {box,cyl,ball,cone}=art
  if(type===0){box(.86,.86,.86,0xb9814a,0,.43,0,g);for(const y of [.06,.8])box(.9,.1,.9,0x7d5328,0,y,0,g);const s=box(.08,1.1,.9,0x7d5328,0,.43,0,g);s.rotation.x=.78}
  else if(type===1){cyl(.36,.36,.98,0x2f6fb7,0,.49,0,g,18);for(const y of [.12,.5,.88])cyl(.385,.385,.06,0x1f4d82,0,y,0,g,18)}
  else if(type===2){box(.5,.06,.5,0x2d2f33,0,.03,0,g);cone(.2,.74,0xf2762e,0,.43,0,g);cyl(.105,.14,.13,0xf6f3ea,0,.46,0,g,14)}
  else if(type===3){cyl(.3,.22,.42,0xc0694a,0,.21,0,g,16);ball(.34,0x3f8f4a,0,.66,0,g);ball(.22,0x55a85a,.18,.9,.08,g);ball(.2,0x55a85a,-.17,.86,-.08,g)}
  else if(type===4){box(1.36,.08,.46,0x8a5b34,0,.45,0,g);box(1.36,.4,.07,0x8a5b34,0,.76,.21,g);for(const x of [-.58,.58]){box(.08,.45,.4,0x2f3b3a,x,.22,0,g)}}
  else if(type===5){cyl(.33,.29,.86,0x2f6b52,0,.43,0,g,16);cyl(.37,.37,.09,0x1e4636,0,.9,0,g,16);box(.2,.07,.02,0xf4f1e6,0,.62,.32,g)}
  else if(type===6){ball(.42,0x4c8c3f,0,.34,0,g);ball(.33,0x5da04a,.3,.27,.1,g);ball(.31,0x437f38,-.3,.25,-.06,g);ball(.27,0x67ad52,.02,.62,.12,g)}
  else{cyl(.3,.3,1.02,0xc8392f,0,.51,0,g,18);ball(.3,0xc8392f,0,1.02,0,g);box(.3,.05,.03,0x1c1c1c,0,.82,.3,g);cyl(.34,.34,.1,0x2b2b2b,0,.05,0,g,18)}
  return g
}

export default {
  id:'prop',name:'变身躲猫猫',ref:'Prop Hunt',players:7,
  brief:'躲的人变成路上的东西，抓的人限时把他们打出来。打错会被自己震晕。',
  buttons:{punch:'打/叫',jump:'跳',special:'变身'},
  dash:'dodge',
  keys:'左键或 R 朝鼠标处打（抓的人）/ 怪叫（躲的人） · 右键或 F 变身 · Shift 冲刺 · 右键拖动或 Q/E 转视角',
  options:[{id:'role',label:'我来',values:[['','随机'],['hide','躲'],['seek','抓']]}],
  create(S){
    const art=S.art
    art.disc(2.2,0xf2d27a,(X1+X2)/2,.02,(Z1+Z2)/2,undefined,{transparent:true,opacity:.7})
    for(const [a,b,c,d] of [[X1,Z1,X2,Z1],[X2,Z1,X2,Z2],[X2,Z2,X1,Z2],[X1,Z2,X1,Z1]])art.line(a,b,c,d,.3,0xf2762e,.03)
    // Things lie about in little groups, so a newcomer among them is not obvious.
    const props=[]
    for(let gx=0;gx<6;gx++)for(let gz=0;gz<5;gz++){
      if((gx===2||gx===3)&&gz===2)continue
      const x=X1+3.5+gx*(X2-X1-7)/5+(S.rng()-.5)*3,z=Z1+3.5+gz*(Z2-Z1-7)/4+(S.rng()-.5)*3
      const type=Math.floor(S.rng()*propNames.length),n=S.rng()<.45?2:1
      for(let k=0;k<n;k++){
        const p={type,x:x+k*(radius[type]*2+.25),z:z+(S.rng()-.5)*.5,yaw:type===4?(S.rng()<.5?0:Math.PI/2):S.rng()*6.28,wobble:-9}
        p.mesh=buildProp(art,type,S.group);p.mesh.position.set(p.x,0,p.z);p.mesh.rotation.y=p.yaw
        props.push(p)
      }
    }
    const order=shuffle(S.actors.map((a,i)=>i),S.rng)
    const wanted=S.config.options?.role
    const count=Math.max(1,Math.round(S.actors.length/3.6))
    const host=S.actors.findIndex(a=>a.id===S.config.authority)
    if(wanted){order.splice(order.indexOf(host),1);if(wanted==='seek')order.unshift(host);else order.push(host)}
    order.forEach((i,k)=>{const a=S.actors[i];a.data.role=k<count?'hunter':'hider';a.data.hp=2;a.data.prop=null})
    const hunters=()=>S.actors.filter(a=>a.data.role==='hunter'),hiders=()=>S.actors.filter(a=>a.data.role==='hider')
    const looks=new Map() // actor -> {type, mesh}
    let phase='hide',timer=HIDE,taunt=6
    const nearestProp=a=>{
      let best=null,d=2.7
      for(const p of props){const l=flat(a.pos,p);if(l<d){d=l;best=p}}
      return best
    }
    const G={
      rules:'躲的人：靠近道具按 F 变成它，别乱动；偶尔会发出声音暴露位置。\n抓的人：前 14 秒蒙眼，然后打出藏起来的人（要打两下），打错会晕一下。\n时间到还有人没被找到，躲的一方赢。',
      camDist:8.5,pitch:.5,reach:2,
      spawn(i){
        const a=S.actors[i],mine=(a.data.role==='hunter'?hunters():hiders()).indexOf(a)
        return a.data.role==='hunter'?{x:(X1+X2)/2-1+mine*2,z:(Z1+Z2)/2,y:0,yaw:0}
          :{x:(X1+X2)/2+Math.cos(mine*1.4)*3.5,z:(Z1+Z2)/2+Math.sin(mine*1.4)*3.5,y:0,yaw:mine*1.4}
      },
      floor:()=>0,
      collide(a){
        keepInRect(a.pos,X1,X2,Z1,Z2)
        if(a.pos.y<.9)for(const p of props)pushOut(a.pos,p.x,p.z,radius[p.type]+.3)
      },
      speedOf:a=>a.data.role==='hider'&&a.data.prop!=null?.82:1,
      noPunch:a=>a.data.role==='hider',
      simulate(a){
        if(!(phase==='hide'&&a.data.role==='hunter'))return false
        a.speed=0;a.move.set(0,0,0);return true
      },
      press(a,id){
        if(id==='special'){
          if(a.data.role!=='hider'){S.shout('你是抓的人','用出拳打可疑的东西','small');return true}
          const p=nearestProp(a)
          if(!p&&a.data.prop==null){S.shout('离道具近一点','走到东西旁边再变身','small');return true}
          S.report({prop:p?p.type:null})
          return true
        }
        if(id==='punch'&&a.data.role==='hider'){S.report({taunt:1});return true}
        return false
      },
      special(a,v){
        if(a.data.role!=='hider'||!a.alive||!v)return
        if(v.taunt){if(S.time-(a.data.tauntAt??-9)>2.5){a.data.tauntAt=S.time;S.emit({e:'taunt',id:a.id})}return}
        S.emit({e:'morph',id:a.id,type:v.prop===a.data.prop?null:v.prop})
      },
      punch(a,target){
        if(a.data.role!=='hunter'||phase!=='seek')return true
        const f=facing(a)
        const reach=(x,z,extra)=>{const dx=x-a.pos.x,dz=z-a.pos.z,d=Math.hypot(dx,dz);return d<1.75+extra&&(d<.5||(dx*f.x+dz*f.z)/d>.45)?d-extra:null}
        let found=null,best=Infinity
        for(const h of hiders())if(h.alive&&h.invuln<=0){const d=reach(h.pos.x,h.pos.z,.25);if(d!=null&&d<best){best=d;found=h}}
        let prop=null,dist=Infinity
        for(const p of props){const d=reach(p.x,p.z,radius[p.type]-.2);if(d!=null&&d<dist){dist=d;prop=p}}
        if(found&&best<=dist+.4){
          found.data.hp--
          S.emit({e:'found',id:found.id,by:a.id,hp:found.data.hp})
          if(found.data.hp<=0)S.out(found,'被找到了')
          else S.hit(found,a,{force:5,up:3.5,down:0,stun:.15})
          return true
        }
        if(prop)S.emit({e:'wrong',by:a.id,i:props.indexOf(prop)})
        return true
      },
      bot(a,dt){
        const intent={x:0,z:0,jump:false},d=a.data
        const walk=(x,z,k=1)=>{const dx=x-a.pos.x,dz=z-a.pos.z,l=Math.hypot(dx,dz)||1;intent.x=dx/l*k;intent.z=dz/l*k;return l}
        // Walking into something: step round it.
        const unstick=()=>{
          d.still=a.speed<.6?(d.still??0)+dt:0
          if(d.still>.35){d.side=d.side>0?-1:1;d.turning=.6;d.still=0}
          if(d.turning>0){d.turning-=dt;const x=intent.x;intent.x=-intent.z*d.side;intent.z=x*d.side;if(S.rng()<dt*3)intent.jump=true}
        }
        if(d.role==='hider'){
          d.move=(d.move??(18+S.rng()*25))-dt
          if(!d.spot||d.move<0||d.fled){
            // Somewhere of their own: away from the middle and from the others.
            const taken=hiders().filter(h=>h!==a&&h.data.spot).map(h=>h.data.spot)
            let score=-Infinity
            for(let k=0;k<8;k++){
              const p=props[Math.floor(S.rng()*props.length)],ang=S.rng()*6.28,gap=radius[p.type]*2+.35
              const x=Math.min(X2-1,Math.max(X1+1,p.x+Math.cos(ang)*gap)),z=Math.min(Z2-1,Math.max(Z1+1,p.z+Math.sin(ang)*gap))
              const s=Math.min(9,...taken.map(o=>flat(o,{x,z})))+Math.min(12,flat({x,z},{x:(X1+X2)/2,z:(Z1+Z2)/2}))*.25+S.rng()*4
              if(s>score){score=s;d.spot={x,z,type:p.type,yaw:p.yaw}}
            }
            d.move=22+S.rng()*30;d.fled=false;d.hidden=false
          }
          if(!d.hidden){
            const l=walk(d.spot.x,d.spot.z,phase==='hide'?1:.9)
            unstick()
            if(l<.6||phase==='hide'&&timer<1.5){d.hidden=true;if(d.prop!==d.spot.type)G.special(a,{prop:d.spot.type});a.yaw=d.spot.yaw}
          }
          return intent
        }
        // The hunters walk from suspect to suspect.
        if(phase!=='seek')return intent
        d.think=(d.think??0)-dt
        d.checked??=new Set()
        // A hider only stands out when seen moving or not yet disguised. Otherwise
        // it is one more thing lying about.
        const noticed=h=>{const l=flat(a.pos,h.pos);return l<11&&(h.speed>.6||h.data.prop==null||h.data.hp<2&&l<6)}
        const clue=d.suspect?.h==null&&hiders().some(h=>h.alive&&noticed(h))&&S.rng()<dt*2
        if(d.think<=0||d.suspect==null||clue){
          d.think=3.5+S.rng()*2
          let best=null,score=-Infinity
          for(const h of hiders())if(h.alive){
            const seen=noticed(h)
            if(!seen&&d.checked.has(h.id))continue
            const s=(seen?13:2)-flat(a.pos,h.pos)*.45+S.rng()*7
            if(s>score){score=s;best={h:h.id}}
          }
          props.forEach((p,i)=>{if(!d.checked.has(i)){const s=2-flat(a.pos,p)*.45+S.rng()*7;if(s>score){score=s;best={i}}}})
          d.suspect=best;if(!best)d.checked.clear()
        }
        const s=d.suspect,at=s?.h!=null?S.byId(s.h)?.pos:props[s?.i]
        if(!at||s.h!=null&&!S.byId(s.h).alive){d.suspect=null;return intent}
        const l=walk(at.x,at.z)
        unstick()
        const reach=1.35+(s.i!=null?radius[props[s.i].type]-.1:.2)
        if(l<reach){
          intent.x*=.05;intent.z*=.05;a.yaw=yawOf(at.x-a.pos.x,at.z-a.pos.z)
          if(S.now-a.punchAt>.75){intent.punch=true;d.checked.add(s.i??s.h);d.suspect=null;d.think=0}
        }
        return intent
      },
      tick(dt){
        timer-=dt
        if(phase==='hide'){
          if(timer<=0){phase='seek';timer=SEEK;S.emit({e:'shout',title:'开始找！',sub:'',tone:'bad',beep:[660,.3,.12,990]})}
          return
        }
        taunt-=dt
        if(taunt<=0){
          taunt=13
          for(const h of hiders())if(h.alive)S.emit({e:'taunt',id:h.id})
        }
        const alive=hiders().filter(h=>h.alive)
        if(!alive.length||timer<=0){
          const won=alive.length?hiders():hunters(),rest=S.actors.filter(a=>!won.includes(a))
          const rank=[...won.sort((a,b)=>b.alive-a.alive),...rest]
          const rewards=Object.fromEntries(S.actors.map(a=>[a.id,won.includes(a)?(a.alive?140:100):20]))
          S.end(rank,{winners:won,rewards,note:alive.length?`躲的一方赢了，还剩 ${alive.length} 人没被找到`:'抓的一方把人全找出来了'})
        }
      },
      apply(ev,a){
        if(ev.e==='morph'){
          a.data.prop=ev.type
          if(a.isSelf){S.shout(ev.type==null?'变回来了':'变成'+propNames[ev.type],'','small');S.chime(660,.14,.08,1320)}
        }else if(ev.e==='taunt'){
          S.spark(a.pos.x,a.pos.y+1.7,a.pos.z,'喵～')
          const d=flat(S.self.pos,a.pos);if(d<22)S.chime(1100,.18,.09*(1-d/24),760)
        }else if(ev.e==='found'){
          a.data.hp=ev.hp;S.spark(a.pos.x,a.pos.y+1.6,a.pos.z,ev.hp>0?'打中了！':'抓到！')
          if(a.isSelf)S.shout(ev.hp>0?'被发现了！快跑':'被抓到了','','bad')
          a.data.fled=true
        }else if(ev.e==='wrong'){
          const p=props[ev.i];p.wobble=S.now
          const hunter=S.byId(ev.by);hunter.stun=1.1
          S.spark(p.x,1.5,p.z,'打错了');if(hunter.isSelf){S.chime(150,.25,.1,90)}
        }
      },
      hidden:a=>a.data.prop!=null&&a.alive,
      hideTag:a=>a.data.role==='hider'&&S.self.data.role==='hunter'&&!a.isSelf,
      animate(a){
        let look=looks.get(a.id)
        const type=a.alive?a.data.prop:null
        if(look&&look.type!==type){look.mesh.removeFromParent();looks.delete(a.id);look=null}
        if(type==null)return false
        if(!look){look={type,mesh:buildProp(art,type,S.group)};looks.set(a.id,look)}
        look.mesh.position.copy(a.pos);look.mesh.rotation.y=a.yaw
        a.tag.position.set(a.pos.x,a.pos.y+1.55,a.pos.z)
        a.tag.visible=!G.hideTag(a)
        return true
      },
      local(){
        const hunter=S.self.data.role==='hunter'
        S.setBlind(hunter&&phase==='hide'&&S.phase!=='over',`闭上眼睛……\n${Math.max(1,Math.ceil(timer))} 秒后开始找`)
      },
      render(dt){
        if(!S.authority&&S.phase==='play')timer-=dt
        for(const p of props){const age=S.now-p.wobble;p.mesh.rotation.z=age<.6?Math.sin(age*28)*.16*(1-age/.6):0}
      },
      pack:()=>[phase,Math.round(timer*10)/10,S.actors.map(a=>a.data.prop??-1),S.actors.map(a=>a.data.hp)],
      unpack([p,t,d,h]){phase=p;timer=t;S.actors.forEach((a,i)=>{a.data.prop=d[i]<0?null:d[i];a.data.hp=h[i]})},
      hud(){
        const left=hiders().filter(h=>h.alive).length,hunter=S.self.data.role==='hunter'
        return {time:timer,info:(hunter?'你是抓的人':'你是躲的人')+' · '+(phase==='hide'?'躲藏时间':`还藏着 ${left} 人`)+(S.self.data.prop!=null?` · 现在是${propNames[S.self.data.prop]}`:''),
          tag:a=>a.alive?a.data.role==='hunter'?'抓':'躲':'被抓'}
      }
    }
    return G
  }
}
