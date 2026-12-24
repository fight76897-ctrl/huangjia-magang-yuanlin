import * as T from 'three'
import {stadium,trackLocal,trackPoint} from '../../../world/map/layout.js'
import {flat,yawOf} from '../stage.js'

const X=25,Z=40,HOME=32,LIMIT=100,GOAL=3,PASS=8
const colors=[0xff7322,0x2684ff],names=['橙','蓝'],clamp=T.MathUtils.clamp
const point=(u,v)=>{const [x,z]=trackPoint(u,v);return {x,z}}
const sign=t=>t?1:-1
const bases=[point(0,-HOME),point(0,HOME)]
function inside(p,margin){
  const [u,v]=trackLocal(p.x,p.z)
  Object.assign(p,point(clamp(u,margin-X,X-margin),clamp(v,margin-Z,Z-margin)))
}

function field(S){
  const {art}=S
  const mark=(u,v,s,t,w,col)=>{const a=point(u,v),b=point(s,t);art.line(a.x,a.z,b.x,b.z,w,col,.046)}
  for(const u of [-X,X])mark(u,-Z,u,Z,.21,0xfff6cc)
  for(let u=-X;u<X;u+=2.5)mark(u,0,u+1.35,0,.14,0xfff6cc)
  const rings=S.actors.map(a=>art.disc(.68,colors[a.team],0,.072,0,undefined,undefined,.55))
  const flags=bases.map(({x,z},team)=>{
    const c=colors[team],side=sign(team),base=HOME*side
    mark(-X,side*Z,X,side*Z,.34,c)
    for(const u of [-21,-14,14,21]){
      mark(u-1,base-2*side,u,base,.36,c);mark(u+1,base-2*side,u,base,.36,c)
    }
    art.disc(3.6,c,x,.04,z,undefined,{transparent:true,opacity:.36,depthWrite:false})
    art.disc(3.6,c,x,.065,z,undefined,undefined,3.24)
    const goal=point(0,side*(HOME+4.4))
    art.sign(names[team]+'队旗台',goal.x,3.5,goal.z,1.38,team?'#1555a5':'#b84408')
    for(const u of [-4.5,4.5]){
      const p=point(u,base+4*side)
      art.cyl(.1,.17,4.4,c,p.x,2.2,p.z,undefined,10)
      art.cyl(.12,.12,.37,0xffefb6,p.x,3.85,p.z,undefined,10)
    }
    const root=new T.Group();S.group.add(root)
    art.cyl(.042,.055,2.18,0xf7ebc9,0,1.09,0,root,8)
    art.ball(.112,0xffd74f,0,2.21,0,root)
    const cloth=new T.PlaneGeometry(1.58,.94,10,2).translate(.79,0,0)
    art.add(cloth,c,0,1.62,0,root,{side:T.DoubleSide,emissive:team?0x07276e:0x792400})
    const marker=art.cone(.32,.64,0xffeb6c,0,2.8,0,root,4);marker.rotation.z=Math.PI
    return {root,mesh:cloth.attributes.position}
  })
  const arrow=art.cone(.29,1.06,0xffde38,0,.39,0,undefined,4)
  return (items,target)=>{
    for(const a of S.actors)rings[a.index].position.set(a.pos.x,.073,a.pos.z)
    items.forEach((f,i)=>{
      const {root,mesh}=flags[i],a=S.byId(f.holder),p=a?.pos??f
      root.position.set(p.x,a?p.y+1.15:.06,p.z)
      root.rotation.y=Math.atan2(S.camera.position.x-p.x,S.camera.position.z-p.z)
      for(let j=0;j<mesh.count;j++)mesh.setZ(j,.14*mesh.getX(j)*Math.sin(mesh.getX(j)*4-S.now*6))
      mesh.needsUpdate=true
    })
    const p=S.self.pos,d=flat(p,target),x=target.x-p.x,z=target.z-p.z
    arrow.visible=d>4&&S.phase==='play'
    if(arrow.visible){arrow.position.set(p.x+2*x/d,.39,p.z+2*z/d);arrow.rotation.set(Math.PI/2,Math.atan2(x,z),0,'YXZ')}
  }
}

export default {
  id:'flag',name:'夺旗接力',ref:'原创 · 运动场接力',players:6,teams:2,
  brief:'抢走对方队旗，带回自家旗台。击中持旗人能打落旗，队友之间可以接力。',
  buttons:{punch:'截旗',jump:'跳',special:'传旗'},
  keys:'WASD 移动 · 左键或 R 截旗 · 右键或 F 传给队友 · Shift 冲刺 · 空格 跳',
  create(S){
    const sides=[[],[]],score=[0,0],best=[0,0]
    for(const a of S.actors){
      a.team??=a.index%2
      a.data.slot=sides[a.team].length;sides[a.team].push(a)
      a.data.wing=S.rng()<.5?-1:1
    }
    const smaller=t=>sides[t].length<sides[1-t].length
    const draw=field(S),flags=bases.map(p=>({...p,holder:null,until:0,free:0,pass:0,last:null}))
    const carrying=a=>flags[1-a.team].holder===a.id
    let revision=0
    const pack=()=>({revision,score:[...score],flags:flags.map(f=>({...f})),points:S.actors.map(a=>a.score)})
    function unpack(data){
      if(data.revision<revision)return false
      revision=data.revision
      flags.forEach((f,i)=>{Object.assign(f,data.flags[i]);score[i]=data.score[i]})
      S.actors.forEach((a,i)=>a.score=data.points[i]);return true
    }
    function notice(text){revision++;S.emit({e:'relay',text,state:pack()})}
    function reset(t){Object.assign(flags[t],bases[t],{holder:null,until:0,free:S.time+.6,last:null,pass:0})}
    function take(f,a){
      Object.assign(f,{holder:a.id,until:0,pass:S.time+.7,last:null})
      a.invuln=Math.max(a.invuln,smaller(a.team)?1.2:.65)
    }
    function receiver(a){
      const home=bases[a.team]
      return sides[a.team].filter(b=>b!==a&&S.canAct(b)&&flat(b.pos,a.pos)<=PASS)
        .sort((b,c)=>flat(b.pos,home)-flat(c.pos,home))[0]
    }
    function target(a){
      const t=a.team,own=flags[t],theirs=flags[1-t],ally=S.byId(theirs.holder),enemy=S.byId(own.holder)
      if(carrying(a))return bases[t]
      if(enemy&&(!ally||flat(enemy.pos,a.pos)<13))return enemy.pos
      if(own.until&&flat(own,a.pos)<9)return own
      return ally?.pos??theirs
    }
    function finish(){
      const delta=score[0]-score[1]||Math.round((best[0]-best[1])*100),winner=delta>0?0:1
      const winners=delta?sides[winner]:undefined
      const note=`${score[0]} : ${score[1]} · `+(winners?`${names[winner]}队${score[0]===score[1]?'运旗更远，':''}获胜`:'平局')
      const rank=[...S.actors].sort((a,b)=>(delta?Number(b.team===winner)-Number(a.team===winner):0)||b.score-a.score)
      S.end(rank,{winners,note,draw:!delta})
    }
    return {
      bounds:{x:stadium.x,z:stadium.z,halfX:X,halfZ:Z,yaw:stadium.yaw},pitch:.38,camDist:11,
      rules:'碰到对方旗就能拿走，带回己方旗台得一分。先拿三分获胜，同分比运旗距离。\n击中持旗人会掉旗，碰到己方落旗就能回收。可传给八米内的队友，单人队可短暂护旗。',
      floor:()=>0,collide:a=>inside(a.pos,.44),friendly:(a,b)=>a.team===b.team,
      spawn(i,n,a){
        const u=(a.data.slot-(sides[a.team].length-1)/2)*7.2,v=sign(a.team)*26,p=point(u,v)
        return {...p,y:0,yaw:yawOf(stadium.x-p.x,stadium.z-p.z)}
      },
      speedOf:a=>(smaller(a.team)?1.22:1.07)*(carrying(a)?.96:1),
      special(a){
        if(!S.authority||!S.canAct(a)||!carrying(a))return
        const f=flags[1-a.team],b=receiver(a)
        if(S.time<f.pass)return
        if(sides[a.team].length===1){f.pass=S.time+6;a.invuln=1.2;notice(`${a.name} 正在护旗`);return}
        if(!b){if(a.isSelf)S.shout('附近没有可接旗的队友');return}
        take(f,b);a.score++;notice(`${a.name} 把旗传给了 ${b.name}`)
      },
      apply(ev,a){
        if(ev.e==='relay'){
          if(S.authority||unpack(ev.state))S.shout(ev.text,'','small')
        }else if(S.authority&&ev.e==='hit'&&a&&carrying(a)&&S.phase==='play'){
          const f=flags[1-a.team],n=Math.hypot(ev.px,ev.pz)||1
          Object.assign(f,{holder:null,last:a.id,x:a.pos.x+ev.px*2.3/n,z:a.pos.z+ev.pz*2.3/n,until:S.time+8,free:S.time+.2})
          inside(f,.85);const hit=S.byId(ev.by);if(hit)hit.score++
          notice(`${names[1-a.team]}旗掉落`)
        }
      },
      bot(a){
        const t=a.team,slot=a.data.slot,team=sides[t],home=bases[t],f=flags[1-t],own=flags[t]
        const carrier=S.byId(f.holder),thief=S.byId(own.holder),p=a.pos,[,v]=trackLocal(p.x,p.z)
        const guard=team.length>1&&slot===team.length-1
        let to=f,special=false
        if(carrier===a){
          const mate=receiver(a)
          special=S.time>=f.pass&&(team.length===1?sides[1-t].some(b=>flat(p,b.pos)<3.5):mate&&flat(mate.pos,home)+1.4<flat(p,home))
          to=flat(home,p)<12?home:point(a.data.wing*8,v+sign(t)*10)
        }else if(thief&&(guard||flat(p,thief.pos)<10)){
          const lead=Math.min(.65,flat(p,thief.pos)*.06)
          to={x:thief.pos.x+thief.move.x*lead,z:thief.pos.z+thief.move.z*lead}
        }else if(own.until&&(guard||flat(p,own)<8))to=own
        else if(carrier){
          const [cx,cz]=trackLocal(carrier.pos.x,carrier.pos.z)
          to=point(cx+(slot%2?1:-1)*(3+slot),clamp(cz+sign(t)*(4+slot),-HOME,HOME))
        }else if(guard&&team.length>2)to=point(8*Math.sin(.7*S.time),sign(t)*17)
        else if(!f.until&&flat(f,p)>13)to=point((slot-(team.length-1)/2)*7+a.data.wing*3,v-sign(t)*12)
        const dx=to.x-p.x,dz=to.z-p.z,d=Math.max(.6,Math.hypot(dx,dz)),intent={x:dx/d,z:dz/d,special}
        const rival=sides[1-t].find(b=>b.invuln<=0&&flat(p,b.pos)<1.7)
        if(rival){intent.face=yawOf(rival.pos.x-p.x,rival.pos.z-p.z);intent.punch=true}
        else if(thief&&flat(p,thief.pos)<3.15&&carrier!==a)intent.dash=yawOf(thief.pos.x-p.x,thief.pos.z-p.z)
        return intent
      },
      tick(){
        for(const [t,f] of flags.entries()){
          const a=S.byId(f.holder)
          if(a){
            const d=flat(a.pos,bases[a.team]);best[a.team]=Math.max(best[a.team],HOME*2-d)
            if(d<=3.6&&S.canAct(a)){
              score[a.team]++;best[a.team]=0;a.score+=3;reset(t);notice(`${names[a.team]}队得分！ ${score.join(' : ')}`)
            }
          }else if(f.until&&S.time>=f.until){reset(t);notice(`${names[t]}旗回到旗台`)}
          else if(S.time>=f.free){
            const close=S.actors.filter(b=>S.canAct(b)&&b.pos.y<1.35&&(f.until||b.team!==t)&&
              (b.id!==f.last||S.time>f.free+.9)&&flat(b.pos,f)<1.55).sort((a,b)=>flat(a.pos,f)-flat(b.pos,f))
            const next=close[0]
            if(!next)continue
            if(next.team===t){reset(t);next.score++;notice(`${next.name} 收回了${names[t]}旗`)}
            else{take(f,next);notice(`${next.name} 夺到${names[t]}旗`)}
          }
        }
        if(S.time>=LIMIT||Math.max(...score)>=GOAL)finish()
      },
      pack,unpack,render(){draw(flags,target(S.self))},
      decorate(a){if(carrying(a))a.tag.position.y+=1.35},
      hud(){
        const me=S.self,t=me.team,mine=carrying(me),f=flags[1-t],solo=sides[t].length===1,goal=target(me)
        const action=mine?'回己方旗台':goal===flags[t]?'回收队旗':goal===S.byId(flags[t].holder)?.pos?'拦截持旗人':f.holder?'接应队友':`夺${names[1-t]}旗`
        if(solo)S.label('special',mine&&S.time<f.pass?`护旗 ${Math.ceil(f.pass-S.time)}`:'护旗')
        S.lit('special',mine&&S.time>=f.pass&&(solo||!!receiver(me)))
        return {time:LIMIT-S.time,info:`橙 ${score[0]} : ${score[1]} 蓝 · ${action} ${Math.round(flat(me.pos,goal))} 米`,
          tag:a=>names[a.team]+(carrying(a)?' · 持旗':` · ${a.score}`)}
      }
    }
  }
}
