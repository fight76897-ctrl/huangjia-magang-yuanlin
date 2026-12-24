// Prop Hunt: hiders turn into things lying about the square, hunters try to
// hit the right one before time is up.
import * as T from 'three'
import {aStar} from 'ngraph.path'
import {pushOut,pushOutBox,keepInRect,shuffle} from '../arena.js'
import {yawOf,flat,facing} from '../stage.js'

const X1=-36,X2=36,Z1=-366,Z2=-324,CZ=-345,HIDE=16
export const propNames=['木箱','油桶','路锥','盆栽','长椅','垃圾桶','灌木','邮筒','保温箱','纸箱','石墩','消防栓']
const radius=[.61,.42,.34,.44,.72,.4,.63,.36,.56,.49,.38,.39]
// Disconnected screens leave an outer loop, a central promenade and cross streets.
const walls=[]
for(const s of [-1,1]){
  for(const x of [-27,0,27])walls.push({x,z:CZ+s*11,hx:3.8,hz:.66})
  for(const x of [-20,20])walls.push({x,z:CZ+s*15,hx:.68,hz:2.4})
  for(const x of [-13,13])walls.push({x,z:CZ+s*3.65,hx:.72,hz:1.85})
  walls.push({x:s*21,z:CZ,hx:3.4,hz:.65})
}
function visible(a,b){
  const x=b.x-a.x,z=b.z-a.z
  return !walls.some(c=>{
    const dx=c.x-(a.x+b.x)/2,dz=c.z-(a.z+b.z)/2
    return Math.abs(dx)<=c.hx+Math.abs(x)/2&&Math.abs(dz)<=c.hz+Math.abs(z)/2&&
      Math.abs(dx*z-dz*x)<=c.hx*Math.abs(z)+c.hz*Math.abs(x)
  })
}

// Build the walkable grid once per layout. A* returns goal first, so pop
// waypoints as the walker reaches them. Never cut diagonally through a corner.
function paths(open){
  const width=X2-X1+1,nodes=[],index=(x,z)=>x-X1+(z-Z1)*width
  for(let z=Z1+1;z<Z2;z++)for(let x=X1+1;x<X2;x++){
    const id=index(x,z),node={id,x,z}
    if(open(node,.52))nodes[id]=node
  }
  const search=aStar({getNode:id=>nodes[id],forEachLinkedNode(id,visit){
    for(const dx of [-1,0,1])for(const dz of [-width,0,width]){
      const node=nodes[id+dx+dz]
      if(node&&(dx||dz)&&nodes[id+dx]&&nodes[id+dz])visit(node)
    }
  }},{distance:flat,heuristic:flat})
  function nearest(p,from){
    let best,score=Infinity
    const x=Math.round(p.x),z=Math.round(p.z)
    for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
      const n=nodes[index(x+i,z+j)]
      if(!n||!visible(p,n))continue
      const cost=flat(p,n)+.16*flat(from,n)
      if(cost<score){score=cost;best=n}
    }
    return best
  }
  return (a,to,dt)=>{
    const d=a.data,p=a.pos
    d.still=a.speed<.4?(d.still??0)+dt:0
    if(!d.path||flat(d.goal,to)>1.6||d.still>.6){
      const start=nearest(p,p),end=nearest(to,p)
      d.path=start&&end?search.find(start.id,end.id):[]
      d.goal={x:to.x,z:to.z};d.still=0
    }
    while(d.path.length&&flat(p,d.path.at(-1))<.37)d.path.pop()
    return d.path.at(-1)??to
  }
}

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
  else if(type===7){cyl(.3,.3,1.02,0xc8392f,0,.51,0,g,18);ball(.3,0xc8392f,0,1.02,0,g);box(.3,.05,.03,0x1c1c1c,0,.82,.3,g);cyl(.34,.34,.1,0x2b2b2b,0,.05,0,g,18)}
  else if(type===8){box(.84,.48,.58,0x318cab,0,.25,0,g);box(.9,.09,.63,0xf8fff2,0,.53,0,g);box(.15,.12,.04,0x243848,0,.47,.3,g)}
  else if(type===9){box(.72,.57,.59,0xc79b65,0,.285,0,g);box(.13,.58,.6,0xe8c88a,0,.29,0,g);box(.19,.1,.02,0xfff7de,.18,.34,.3,g)}
  else if(type===10){cyl(.24,.35,.54,0xb6bdba,0,.27,0,g,12);cyl(.29,.31,.08,0xf4ce53,0,.39,0,g,12)}
  else{cyl(.19,.22,.72,0xcd3424,0,.36,0,g,14);ball(.22,0xe44a35,0,.71,0,g);cyl(.11,.11,.7,0x902e28,0,.45,0,g,12).rotation.z=Math.PI/2;cyl(.25,.25,.06,0xefcf88,0,.65,0,g,12)}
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
    const props=[],spots=[]
    const open=(p,r)=>p.x>X1+r&&p.x<X2-r&&p.z>Z1+r&&p.z<Z2-r&&
      !walls.some(b=>Math.abs(p.x-b.x)<b.hx+r&&Math.abs(p.z-b.z)<b.hz+r)&&!props.some(o=>flat(p,o)<r+radius[o.type])
    for(const b of walls){
      const horizontal=b.hx>b.hz,color=b.x< -7?0x498866:b.x>7?0x367694:0xd67845
      art.box(2*b.hx,2.05,2*b.hz,color,b.x,1.025,b.z)
      art.box(2*b.hx+.1,.14,2*b.hz+.1,0xffecbf,b.x,2.08,b.z)
      if(horizontal){
        for(let i=-3;i<=3;i++)art.box(.95,.3,2*b.hz+.14,i%2?color:0xffecbf,b.x+i,1.81,b.z)
      }else art.box(2*b.hx+.05,.35,2*b.hz+.05,0x284954,b.x,.18,b.z)
    }
    // Garden, plaza and delivery props repeat in rows with spare matching slots.
    const sets=[[3,4,6,5],[7,11,2,10],[0,1,8,9]]
    for(const side of [-1,1])for(const x of [-27,-13,0,13,27]){
      const types=shuffle([...sets[x< -7?0:x>7?2:1]],S.rng)
      for(const [row,dz] of [8.6,13.5,18.5].entries()){
        const yaw=side*(row===0?1:-1)>0?0:Math.PI,z=CZ+side*dz
        const type=types[row]
        for(const [dx,t] of [[-2.4,type],[0,type],[2.4,types[3]]]){
          if(dx===0&&row!==2)continue
          const p={type:t,x:x+dx,z,yaw,wobble:-9}
          if(!open(p,radius[t]+.22))continue
          p.mesh=buildProp(art,t,S.group);p.mesh.position.set(p.x,0,p.z);p.mesh.rotation.y=yaw
          props.push(p)
        }
      }
    }
    for(const p of props)for(const s of [-1,1]){
      const spot={x:p.x+s*1.85,z:p.z,type:p.type,yaw:p.yaw}
      if(open(spot,radius[p.type]+.24))spots.push(spot)
    }
    const waypoint=paths(open)
    const order=shuffle(S.actors.map((a,i)=>i),S.rng)
    const wanted=S.config.options?.role
    const count=Math.max(1,Math.round(S.actors.length/3.6))
    const seekTime=65+Math.ceil((S.actors.length-count)/count)*14
    const host=S.actors.findIndex(a=>a.id===S.config.authority)
    if(wanted){order.splice(order.indexOf(host),1);if(wanted==='seek')order.unshift(host);else order.push(host)}
    order.forEach((i,k)=>{const a=S.actors[i];a.data.role=k<count?'hunter':'hider';a.data.hp=2;a.data.prop=null})
    const hunters=S.actors.filter(a=>a.data.role==='hunter'),hiders=S.actors.filter(a=>a.data.role==='hider')
    const looks=new Map() // actor -> {type, mesh}
    let phase='hide',timer=HIDE,taunt=6
    const nearestProp=a=>{
      let best=null,d=2.7
      for(const p of props){const l=flat(a.pos,p);if(l<d&&visible(a.pos,p)){d=l;best=p}}
      return best
    }
    const G={
      rules:`躲的人：靠近道具按 F 变成它，别乱动；偶尔会发出声音暴露位置。\n抓的人：前 ${HIDE} 秒蒙眼，然后打出藏起来的人（要打两下），打错会晕一下。\n时间到还有人没被找到，躲的一方赢。`,
      bounds:{x:(X1+X2)/2,z:CZ,halfX:(X2-X1)/2,halfZ:(Z2-Z1)/2,yaw:0},
      camDist:8.5,pitch:.5,reach:2,
      spawn(i){
        const a=S.actors[i],mine=(a.data.role==='hunter'?hunters:hiders).indexOf(a)
        if(a.data.role==='hunter')return {x:(mine-(count-1)/2)*2.6,z:CZ,y:0,yaw:mine*Math.PI}
        const angle=mine/hiders.length*2*Math.PI+.35,x=Math.cos(angle)*5,z=Math.sin(angle)*5
        return {x,z:CZ+z,y:0,yaw:yawOf(x,z)}
      },
      floor:()=>0,
      collide(a){
        const r=Math.max(.36,radius[a.data.prop]??0)
        keepInRect(a.pos,X1+r,X2-r,Z1+r,Z2-r)
        for(const b of walls)pushOutBox(a.pos,b,r)
        if(a.pos.y<.9)for(const p of props)pushOut(a.pos,p.x,p.z,radius[p.type]+r)
      },
      speedOf:a=>a.data.role==='hider'&&a.data.prop!=null?.82:1,
      noPunch:a=>phase==='hide'||a.data.role==='hider',
      simulate(a){
        a.fixed=phase==='hide'&&a.data.role==='hunter'
        if(!a.fixed)return false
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
        if(S.phase!=='play'||a.data.role!=='hider'||!a.alive||!v)return
        if(v.taunt){if(S.time-(a.data.tauntAt??-9)>2.5){a.data.tauntAt=S.time;S.emit({e:'taunt',id:a.id})}return}
        if(v.prop!=null&&!props.some(p=>p.type===v.prop&&flat(a.pos,p)<2.7&&visible(a.pos,p)))return
        S.emit({e:'morph',id:a.id,type:v.prop===a.data.prop?null:v.prop})
      },
      punch(a,target){
        if(a.data.role!=='hunter'||phase!=='seek')return true
        const f=facing(a)
        const reach=(x,z,extra)=>{const dx=x-a.pos.x,dz=z-a.pos.z,d=Math.hypot(dx,dz);return d<1.75+extra&&(d<.5||(dx*f.x+dz*f.z)/d>.45)&&visible(a.pos,{x,z})?d-extra:null}
        let found=null,best=Infinity
        for(const h of hiders)if(h.alive&&h.invuln<=0){const d=reach(h.pos.x,h.pos.z,.25);if(d!=null&&d<best){best=d;found=h}}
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
        const walk=to=>{
          const next=waypoint(a,to,dt),dx=next.x-a.pos.x,dz=next.z-a.pos.z,l=Math.hypot(dx,dz)||1
          intent.x=dx/l;intent.z=dz/l
          if(d.still>.4&&a.ground)intent.jump=true
        }
        if(d.role==='hider'){
          d.move=(d.move??0)-dt
          if(!d.spot||d.move<0||d.fled){
            // Somewhere of their own: away from the middle and from the others.
            const taken=hiders.filter(h=>h!==a&&h.alive&&h.data.spot).map(h=>h.data.spot)
            let score=-Infinity
            for(let k=0;k<20;k++){
              const spot=spots[Math.floor(S.rng()*spots.length)]
              const cover=hunters.every(h=>!visible(h.pos,spot))
              const s=Math.min(11,...taken.map(o=>flat(o,spot)))+(cover?4:0)+S.rng()*6-flat(a.pos,spot)*.13
              if(s>score){score=s;d.spot=spot}
            }
            d.move=32+S.rng()*25;d.fled=false;d.hidden=false;d.path=null
            if(d.prop!=null)G.special(a,{prop:null})
          }
          if(!d.hidden){
            const near=flat(a.pos,d.spot)<.38?d.spot:(phase==='hide'&&timer<2||d.still>.5)&&nearestProp(a)
            if(near){
              G.special(a,{prop:near.type});d.hidden=d.prop!=null;a.yaw=near.yaw
            }else walk(d.spot)
          }
          return intent
        }
        // The hunters walk from suspect to suspect.
        if(phase!=='seek')return intent
        d.think=(d.think??0)-dt
        d.checked??=new Set()
        // A hider only stands out when seen moving or not yet disguised. Otherwise
        // it is one more thing lying about.
        const noticed=h=>{const l=flat(a.pos,h.pos);return l<17&&visible(a.pos,h.pos)&&(h.speed>.6||h.data.prop==null||h.data.hp<2&&l<9)}
        const clue=d.suspect?.h==null&&hiders.some(h=>h.alive&&noticed(h))&&S.rng()<dt*2
        if(d.think<=0||d.suspect==null||clue){
          d.think=5+S.rng()*2
          let best=null,score=-Infinity
          const focus=d.clue&&S.time<d.clue.until?d.clue:a.pos
          for(const h of hiders)if(h.alive){
            const seen=noticed(h)
            if(!seen&&(d.checked.has(h.id)||flat(a.pos,h.pos)>12||!visible(a.pos,h.pos)))continue
            const s=seen?28-flat(a.pos,h.pos):3-flat(focus,h.pos)*.58+S.rng()*5
            if(s>score){score=s;best={h:h.id}}
          }
          props.forEach((p,i)=>{
            if(d.checked.has(i)||hunters.some(b=>b!==a&&b.data.suspect?.i===i))return
            const s=2-flat(focus,p)*.58+S.rng()*5
            if(s>score){score=s;best={i}}
          })
          d.suspect=best;d.path=null;if(!best)d.checked.clear()
        }
        const s=d.suspect,at=s?.h!=null?S.byId(s.h)?.pos:props[s?.i]
        if(!at||s.h!=null&&(!S.byId(s.h).alive||!visible(a.pos,at))){d.suspect=null;return intent}
        const reach=s.i!=null?1.36+radius[props[s.i].type]:1.52
        if(flat(a.pos,at)<reach&&visible(a.pos,at)){
          a.yaw=yawOf(at.x-a.pos.x,at.z-a.pos.z)
          if(S.now-a.punchAt>.75){intent.punch=true;d.checked.add(s.i??s.h);d.suspect=null;d.think=0}
        }else walk(at)
        return intent
      },
      tick(dt){
        timer-=dt
        if(phase==='hide'){
          if(timer<=0){phase='seek';timer=seekTime;S.emit({e:'shout',title:'开始找！',sub:'',tone:'bad',beep:[660,.3,.12,990]})}
          return
        }
        taunt-=dt
        if(taunt<=0){
          taunt=timer<30?7:11
          for(const h of hiders)if(h.alive)S.emit({e:'taunt',id:h.id})
        }
        const alive=hiders.filter(h=>h.alive)
        if(!alive.length||timer<=0){
          const won=alive.length?[...hiders]:[...hunters],rest=S.actors.filter(a=>!won.includes(a))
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
          // A call gives a district, not a live target. Split up when two hunters hear it.
          if(S.authority&&phase==='seek'){
            const range=timer<25?70:38
            const listeners=hunters.filter(h=>h.bot&&flat(h.pos,a.pos)<range)
            const cost=h=>flat(h.pos,a.pos)+(h.data.clue?.until>S.time?25:0)
            const h=listeners.sort((b,c)=>cost(b)-cost(c))[0]
            if(h&&(!h.data.clue||h.data.clue.until<S.time||flat(h.pos,a.pos)<flat(h.pos,h.data.clue))){
              const noise=flat(h.pos,a.pos)<22?5:9
              h.data.clue={x:a.pos.x+(S.rng()-.5)*noise,z:a.pos.z+(S.rng()-.5)*noise,until:S.time+11}
              h.data.think=0
            }
          }
          S.spark(a.pos.x,a.pos.y+1.7,a.pos.z,'喵～')
          const d=flat(S.self.pos,a.pos);if(d<22)S.chime(1100,.18,.09*(1-d/24),760)
        }else if(ev.e==='found'){
          S.byId(ev.by).data.clue=null
          a.data.hp=ev.hp;S.spark(a.pos.x,a.pos.y+1.6,a.pos.z,ev.hp>0?'打中了！':'抓到！')
          if(a.isSelf)S.shout(ev.hp>0?'被发现了！快跑':'被抓到了','','bad')
          a.data.fled=true
        }else if(ev.e==='wrong'){
          const p=props[ev.i];p.wobble=S.now
          const hunter=S.byId(ev.by);hunter.stun=.8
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
        const left=hiders.filter(h=>h.alive).length,hunter=S.self.data.role==='hunter'
        return {time:timer,info:(hunter?'你是抓的人':'你是躲的人')+' · '+(phase==='hide'?'躲藏时间':`还藏着 ${left} 人`)+(S.self.data.prop!=null?` · 现在是${propNames[S.self.data.prop]}`:''),
          tag:a=>a.alive?a.data.role==='hunter'?'抓':'躲':'被抓'}
      }
    }
    return G
  }
}
