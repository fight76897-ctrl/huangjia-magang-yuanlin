// Hot potato, after Crab Game's tag: hit somebody to hand the bomb on before
// it goes off. Crates in the square give room to dodge.
import * as T from 'three'
import {keepInCircle,pushOutBox} from '../arena.js'
import {yawOf,flat} from '../stage.js'

const C={x:3,z:-345},R=20
const crates=[[0,0,1.25,1.25],[-8,-7,1.65,.65],[8,7,1.65,.65],[-7,8,.65,1.65],[7,-8,.65,1.65]]
  .map(([x,z,hx,hz])=>({x:C.x+x,z:C.z+z,hx,hz}))

// Segment vs inflated crates, for both the dash sweep and a bot's lookahead.
function clear(a,b,pad=0){
  const dx=b.x-a.x,dz=b.z-a.z
  return !crates.some(c=>{
    const x=c.x-a.x,z=c.z-a.z,w=c.hx+pad,h=c.hz+pad
    const tx=x/(dx||1e-9),tz=z/(dz||1e-9),sx=w/Math.abs(dx||1e-9),sz=h/Math.abs(dz||1e-9)
    return Math.max(0,tx-sx,tz-sz)<=Math.min(1,tx+sx,tz+sz)
  })
}

export default {
  id:'bomb',name:'传炸弹',ref:'Crab Game「Hot Potato」',players:8,
  brief:'拿到炸弹就追上别人打中或扑中传出去，倒计时结束还在手里的出局。',
  buttons:{punch:'出拳/传',jump:'跳'},
  create(S){
    const art=S.art
    art.disc(R+.3,0xd8cbb2,C.x,.02,C.z,undefined,{transparent:true,opacity:.85})
    art.disc(R+.3,0xc75a3a,C.x,.035,C.z,undefined,undefined,R)
    for(let i=0;i<24;i++){const a=i/24*Math.PI*2;art.cyl(.12,.14,.7,i%2?0xf2b23c:0x2f6f66,C.x+Math.cos(a)*(R+.45),.35,C.z+Math.sin(a)*(R+.45),undefined,8)}
    for(const r of [10,17])art.disc(r,0xfff5ce,C.x,.03,C.z,undefined,undefined,r-.11)
    for(const b of crates){
      art.box(b.hx*2,1.15,b.hz*2,0xb98048,b.x,.575,b.z)
      art.box(b.hx*2+.04,.12,b.hz*2+.04,0x7c5128,b.x,1.1,b.z)
    }
    const bomb=new T.Group();S.group.add(bomb);bomb.visible=false
    art.ball(.3,0x1c1f24,0,0,0,bomb);art.cyl(.09,.09,.14,0x555b63,0,.31,0,bomb,10)
    const spark=art.ball(.07,art.mat(0xffb020,{emissive:0xff7500}),.07,.46,0,bomb)
    const glow=art.ball(.44,art.mat(0xff3b30,{transparent:true,opacity:.25,depthWrite:false}),0,0,0,bomb)
    const blast=art.ball(1,art.mat(0xffc33c,{emissive:0xff8a22,transparent:true,opacity:0,depthWrite:false}),C.x,-9,C.z)
    let holder=null,fuse=0,round=0,revision=0,pause=.4,boomAt=-9,beepAt=0
    const isHolder=a=>holder===a
    // A new assignment supersedes older snapshots, even inside the same round.
    function assign(a,by){
      holder=a;revision++
      if(a){a.data.from=by?.id;a.data.fromAt=by?S.time:-9;a.data.think=0}
      if(by)by.data.think=0
      return {id:a?.id??null,by:by?.id,round,revision,fuse}
    }
    const newRound=()=>{
      round++
      const alive=S.alive(),picked=alive[Math.floor(S.rng()*alive.length)]
      fuse=alive.length<=3?18:16
      S.emit({e:'got',...assign(picked)})
    }
    const G={
      rules:'炸弹冒红光的人要在爆炸前打中别人，把炸弹传出去。\nShift 冲刺扑中也算传，扑空会踉跄；躲的人也能靠冲刺逃开。\n拿着炸弹跑得稍快一点；箱子可以用来绕人。最后活下来的人赢。',
      bounds:{...C,radius:R},
      camDist:10,pitch:.55,reach:1.85,tackleDown:.8,
      spawn(i,n){
        const a=i/n*Math.PI*2+Math.PI/8,r=n<=3?7.8:16
        return {x:C.x+Math.cos(a)*r,z:C.z+Math.sin(a)*r,y:0,yaw:yawOf(-Math.cos(a),-Math.sin(a))}
      },
      floor:()=>0,
      collide(a){keepInCircle(a.pos,C.x,C.z,R-.36);for(const b of crates)pushOutBox(a.pos,b)},
      friendly:(a,b)=>!clear(a.pos,b.pos),
      speedOf:a=>isHolder(a)?(fuse<6?1.43:1.25):1,
      punch(a,target){
        if(!target||!target.alive||!a.alive||target===a||!clear(a.pos,target.pos))return true
        if(!isHolder(a))return false
        if(!S.authority||fuse<=0||a.data.from===target.id&&S.time-a.data.fromAt<.9||S.time-a.data.fromAt<.25)return true
        S.emit({e:'got',...assign(target,a)})
        S.hit(target,a,{force:4.5,up:2.5,stun:.45,down:0})
        return true
      },
      bot(a,dt){
        const intent={x:0,z:0,jump:false},d=a.data
        d.think=(d.think??0)-dt
        if(!holder)return intent
        const chase=isHolder(a),p=a.pos
        if(d.think<=0||d.revision!==revision){
          d.revision=revision;d.think=.14+S.rng()*.08
          const cost=b=>flat(p,b.pos)+(clear(p,b.pos)?0:3)+(d.from===b.id&&S.time-d.fromAt<.9?6:0)
          const target=chase?S.alive().filter(b=>b!==a).sort((b,c)=>cost(b)-cost(c))[0]:holder
          if(!target)return intent
          d.target=target
          const l=flat(p,target.pos),lead=chase?Math.min(.65,l*.07):0
          const aim={x:target.pos.x+target.move.x*lead,z:target.pos.z+target.move.z*lead}
          const heading=Math.atan2(aim.z-p.z,aim.x-p.x)+(chase?0:Math.PI)
          const range=chase?Math.min(3.5,l):3.6
          // Sample both flanks, keeping a preference for the previous turn at a crate.
          let best=-Infinity,dir=null
          for(let i=0;i<16;i++){
            const angle=heading+i*Math.PI/8,x=Math.cos(angle),z=Math.sin(angle)
            const q={x:p.x+x*range,z:p.z+z*range}
            if(flat(q,C)>R-.4||!clear(p,q,.34))continue
            const momentum=d.dir?x*d.dir.x+z*d.dir.z:0
            const score=chase?-flat(q,aim)+(clear(q,aim,.34)?2:0)+.6*momentum
              :Math.min(13,flat(q,aim))-.18*flat(q,C)+momentum+S.rng()*.9
            if(score>best){best=score;dir={x,z}}
          }
          d.dir=dir??d.dir
          d.pace=!chase&&l>12?.55:1
        }
        if(!d.dir||!d.target?.alive)return intent
        const q=d.target.pos,l=flat(p,q)
        intent.x=d.dir.x*d.pace;intent.z=d.dir.z*d.pace
        if(chase&&clear(p,q)){
          const yaw=yawOf(q.x-p.x,q.z-p.z)
          if(l<1.7){intent.face=yaw;intent.punch=true}
          else if(l<3.4&&clear(p,q,.32)&&S.rng()<dt*2.5*a.skill)intent.dash=yaw
        }else if(!chase&&l<2.8&&S.rng()<dt*.7*a.skill){
          intent.dash=yawOf(intent.x,intent.z)
        }
        return intent
      },
      tick(dt){
        if(S.survive(1))return
        if(pause>0){pause-=dt;if(pause<=0)newRound();return}
        if(!holder?.alive){newRound();return}
        fuse-=dt
        if(fuse>0)return
        const out=holder
        fuse=0;pause=2.2
        S.emit({e:'boom',...assign(null),x:out.pos.x,z:out.pos.z})
        S.out(out,'被炸飞了');S.survive(1)
      },
      apply(ev){
        if(ev.e!=='got'&&ev.e!=='boom'||ev.revision<revision)return
        if(ev.revision>revision){revision=ev.revision;round=ev.round;fuse=ev.fuse;holder=ev.id==null?null:S.byId(ev.id)}
        if(ev.e==='got'){
          const a=S.byId(ev.id)
          if(a===S.self){S.shout('炸弹在你手里！','打中或扑中别人传出去','bad');S.chime(220,.25,.14,440)}
          else if(ev.by===S.self.id){S.shout('传出去了！','快跑','good')}
        }else if(ev.e==='boom'){
          boomAt=S.now;blast.position.set(ev.x,1,ev.z)
          S.chime(90,.55,.22,40);S.spark(ev.x,2.2,ev.z,'轰！')
        }
      },
      pack:()=>[holder?.id??null,Math.round(fuse*100)/100,round,revision],
      unpack([id,f,r,v]){
        if(v<revision||v===revision&&f>fuse+.25)return
        holder=id==null?null:S.byId(id);fuse=f;round=r;revision=v
      },
      render(dt){
        if(!S.authority&&S.phase==='play')fuse=Math.max(0,fuse-dt)
        bomb.visible=!!holder?.alive&&S.phase==='play'
        if(bomb.visible){
          bomb.position.set(holder.pos.x,holder.pos.y+2.5+Math.sin(S.now*6)*.05,holder.pos.z)
          const urgent=fuse<4?14:5
          glow.material.opacity=.18+.25*(Math.sin(S.now*urgent)>0)
          spark.scale.setScalar(.8+Math.random()*.6)
          bomb.scale.setScalar(fuse<4?1.15+Math.sin(S.now*urgent)*.1:1)
        }
        const age=S.now-boomAt
        blast.visible=age<.45
        if(blast.visible){blast.scale.setScalar(.5+age*9);blast.material.opacity=.7*(1-age/.45)}
        if(bomb.visible&&fuse>0){
          beepAt-=dt
          if(beepAt<=0){beepAt=Math.max(.16,fuse/14);if(isHolder(S.self)||fuse<5)S.chime(isHolder(S.self)?1200:900,.05,.05)}
        }
      },
      decorate(a){if(isHolder(a))a.tag.position.y+=.75},
      hud(){
        const mine=isHolder(S.self)
        return {time:holder?Math.max(0,fuse):null,
          info:!holder?'下一轮马上开始':mine?'你拿着炸弹！快传给别人':`炸弹在 ${holder.name} 手里`,
          tag:a=>a.alive?isHolder(a)?'💣':'':'出局'}
      }
    }
    return G
  }
}
