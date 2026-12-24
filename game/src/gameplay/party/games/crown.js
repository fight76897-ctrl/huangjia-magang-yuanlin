// One crown on the forecourt. The host awards time and resolves every pickup.
import * as T from 'three'
import {keepInCircle} from '../arena.js'
import {flat,yawOf} from '../stage.js'

const C={x:3,z:-345},R=20,TIME=75,FLIGHT=.46
const seconds=t=>`${t.toFixed(1)} 秒`

export default {
  id:'crown',name:'皇冠争夺',ref:'原创 · 广场夺冠',players:6,
  brief:'碰到王冠就能戴上，出拳或冲撞能打落它。75 秒内累计持冠最久的人赢。',
  buttons:{punch:'击落',jump:'跳'},
  create(S){
    const {art}=S
    art.disc(R,0x087e78,C.x,.036,C.z,undefined,undefined,R-.52)
    for(const r of [R-.65,5,2.5])art.disc(r,0xffdf81,C.x,.04,C.z,undefined,undefined,r-.13)
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8,x=Math.cos(a),z=Math.sin(a)
      art.line(C.x+x*(R-1.6),C.z+z*(R-1.6),C.x+x*(R-.9),C.z+z*(R-.9),.3,0x187872,.04)
    }
    const crown=new T.Group();S.group.add(crown)
    const gold=art.mat(0xffc52c,{emissive:0x754307})
    art.cyl(.46,.38,.32,gold,0,0,0,crown,24)
    art.cyl(.41,.42,.09,0xf9e37b,0,-.14,0,crown,24)
    for(let i=0;i<6;i++){
      const angle=i*Math.PI/3,x=Math.cos(angle),z=Math.sin(angle)
      art.cone(.19,.4,gold,x*.36,.31,z*.36,crown,5)
      art.ball(.069,0xffef93,x*.36,.54,z*.36,crown)
      art.ball(.078,i%2?0x326bcd:0xd8345b,x*.43,.015,z*.43,crown)
    }
    const ring=art.disc(1.16,0xffc52c,C.x,.065,C.z,undefined,undefined,.98)
    const marker=art.sign('王冠',C.x,2.55,C.z,.78,'#513109','#ffe285')
    const arrow=art.cone(.27,.84,gold,C.x,.33,C.z,undefined,4)
    let owner=null,previous=null,land=0,version=0,stamp=-1,point={...C},from={...C}
    const snapshot=()=>[version,S.time,owner?.index??-1,previous?.index??-1,land,point.x,point.z,from.x,from.z,S.actors.map(a=>Math.round(a.score*1000))]
    function sync([v,t,index,old,at,x,z,fx,fz,scores]){
      if(v<version||v===version&&t<stamp)return false
      version=v;stamp=t;owner=S.actors[index]??null;previous=S.actors[old]??null
      land=at;point={x,z};from={x:fx,z:fz}
      scores.forEach((ms,i)=>{S.actors[i].score=ms/1000})
      return true
    }
    function announce(){
      version++
      S.emit({e:'crown',state:snapshot()})
    }
    function drop(a,ev){
      const p=a.pos,length=Math.hypot(ev.px,ev.pz)||1
      from={x:p.x,z:p.z};point={x:p.x+ev.px/length*3.4,z:p.z+ev.pz/length*3.4}
      if(keepInCircle(point,C.x,C.z,R-1)&&flat(point,p)<1.8){
        point.x=p.x+(C.x-p.x)*.18;point.z=p.z+(C.z-p.z)*.18
      }
      previous=a;owner=null;land=S.time+FLIGHT;announce()
    }
    const G={
      rules:'靠近王冠自动拾取。每戴一秒就记一秒。\n出拳或冲撞持冠人，王冠会弹落，原主人暂时不能捡回。\n75 秒后按累计持冠时间排名。',
      bounds:{...C,radius:R},camDist:10,pitch:.53,reach:1.85,
      floor:()=>0,
      spawn(i,n){
        const angle=i*2*Math.PI/n,d=9+n*.7,x=d*Math.sin(angle),z=d*Math.cos(angle)
        return {x:C.x+x,z:C.z+z,y:0,yaw:yawOf(-x,-z)}
      },
      collide(a){keepInCircle(a.pos,C.x,C.z,R-.36)},
      speedOf:a=>a===owner ? .92 : 1.03,
      bot(a,dt){
        const p=a.pos,d=a.data,intent={x:0,z:0,jump:false}
        if(a===owner){
          d.think=(d.think??0)-dt
          if(d.think<=0||!d.run){
            d.think=.2+S.rng()*.14
            let best=-Infinity
            for(let i=0;i<16;i++){
              const angle=i*Math.PI/8,x=Math.sin(angle),z=Math.cos(angle),q={x:p.x+x*4,z:p.z+z*4}
              if(flat(q,C)>R-.65)continue
              const gap=Math.min(...S.actors.filter(b=>b!==a&&b.alive).map(b=>flat(q,b.pos)))
              const score=gap-.12*flat(q,C)+.15*(a.move.x*x+a.move.z*z)+S.rng()*.6
              if(score>best){best=score;d.run={x,z}}
            }
          }
          Object.assign(intent,d.run)
          if(S.actors.some(b=>b!==a&&flat(p,b.pos)<2.4)&&S.rng()<dt*.8)intent.dash=yawOf(intent.x,intent.z)
        }else{
          d.run=null
          const q=owner?.pos??point,l=flat(q,p),lead=owner?Math.min(.72,l*.055):0
          const x=q.x-p.x+(owner?.move.x??0)*lead,z=q.z-p.z+(owner?.move.z??0)*lead,len=Math.hypot(x,z)||1
          if(l>.28){intent.x=x/len;intent.z=z/len}
          if(owner&&l<1.7){intent.face=yawOf(q.x-p.x,q.z-p.z);intent.punch=true}
          else if(owner&&l<3.25&&S.rng()<dt*1.4*a.skill)intent.dash=yawOf(x,z)
        }
        return intent
      },
      tick(dt){
        if(owner)owner.score+=Math.max(0,Math.min(dt,TIME-S.time+dt))
        if(S.time>=TIME){
          const rank=S.standings(),time=rank[0].score
          const tied=rank.filter(a=>Math.abs(a.score-time)<1e-6)
          S.end(rank,{winners:tied.length>1?tied:undefined,note:`${tied.length>1?'并列第一':rank[0].name} · 持冠 ${seconds(time)}`})
          return
        }
        if(owner||S.time<land)return
        const close=S.actors.filter(a=>S.canAct(a)&&a.pos.y<1.25&&flat(a.pos,point)<1.15&&!(a===previous&&S.time<land+.85))
        if(!close.length)return
        const distance=Math.min(...close.map(a=>flat(a.pos,point)))
        const tied=close.filter(a=>flat(a.pos,point)<=distance+.025)
        owner=tied[Math.floor(S.rng()*tied.length)];owner.invuln=.65;owner.data.think=0
        announce()
      },
      apply(ev,a){
        if(S.authority&&ev.e==='hit'&&a===owner&&S.phase==='play')drop(a,ev)
        if(ev.e!=='crown'||!S.authority&&!sync(ev.state))return
        if(owner===S.self)S.shout('你戴上了王冠！','','good')
        else if(!owner)S.shout('王冠掉了！','','small')
      },
      pack:snapshot,unpack:sync,
      decorate(a){if(a===owner)a.tag.position.y+=1.06},
      render(){
        const p=owner?.pos??point,u=T.MathUtils.clamp(1-(land-S.time)/FLIGHT,0,1)
        if(owner)crown.position.set(p.x,p.y+2.3,p.z)
        else crown.position.set(from.x+(p.x-from.x)*u,1.02+1.25*(1-u)+Math.sin(Math.PI*u)*1.05,p.z+(from.z-p.z)*(1-u))
        crown.position.y+=Math.sin(S.now*4)*.07;crown.rotation.y=S.now*1.8
        ring.position.set(p.x,.065,p.z);ring.scale.setScalar(owner ? .69 : 1+.12*Math.sin(S.now*5))
        marker.visible=!owner;marker.position.set(p.x,2.55,p.z)
        const me=S.self.pos,dx=p.x-me.x,dz=p.z-me.z,l=Math.hypot(dx,dz)
        arrow.visible=owner!==S.self&&l>4.5&&S.phase==='play'
        if(arrow.visible){arrow.position.set(me.x+dx/l*3.5,.25,me.z+dz/l*3.5);arrow.rotation.set(Math.PI/2,Math.atan2(dx,dz),0,'YXZ')}
      },
      hud(){
        const info=owner?owner===S.self?'你正在持冠':`${owner.name} 正在持冠`:'追上金色王冠'
        return {time:Math.max(0,TIME-S.time),info:`${info} · 我 ${seconds(S.self.score)}`,tag:a=>`${a===owner?'冠 ':''}${a.score.toFixed(1)}s`}
      }
    }
    return G
  }
}
