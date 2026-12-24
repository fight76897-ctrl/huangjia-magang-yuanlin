// A ring-out brawl on a raft in the lake, after Party Animals and Gang Beasts:
// punch, grab, throw. The raft breaks up from the edge as time goes on.
import * as T from 'three'
import {waterLevel} from '../../../world/map/layout.js'
import {yawOf,flat,facing} from '../stage.js'
import {sectors} from './raft.js'

const C={x:70,z:-468},TOP=waterLevel+1.2,INNER=6.2,R=13.5,CALM=2.5

export default {
  id:'brawl',name:'落水大乱斗',ref:'Party Animals · Gang Beasts',players:8,
  brief:'湖面浮台上互殴：打晕、冲撞、抓起来扔进水里。浮台会一块块掉下去。',
  buttons:{punch:'出拳',jump:'跳',special:'抓/扔'},
  keys:'左键或 R 朝鼠标处出拳 · 右键或 F 抓起/朝鼠标方向扔 · Shift 冲撞 · 空格 跳 · 右键拖动或 Q/E 转视角',
  create(S){
    const art=S.art
    const shrink=22+S.actors.length*3
    const raft=sectors(art,{x:C.x,z:C.z,top:TOP,inner:INNER,outer:R,count:12,colors:[0xd9a066,0xc98a4b],start:shrink,gap:3,random:S.rng})
    const rim=art.disc(INNER-.1,0x2f9d8a,C.x,TOP+.006,C.z,undefined,undefined,INNER-.55)
    for(let i=0;i<6;i++){const a=i/6*Math.PI*2;art.cyl(.45,.45,.45,0xef5b5b,C.x+Math.cos(a)*3.1,waterLevel+.1,C.z+Math.sin(a)*3.1)}
    const held=new Map() // holder id -> {id, since}
    const holderOf=a=>{for(const [h,v] of held)if(v.id===a.id)return S.byId(h);return null}
    const drop=(holder,event)=>{
      const v=held.get(holder.id);if(!v)return
      S.emit({e:'free',by:holder.id,id:v.id,...event})
    }
    const grab=a=>{
      if(held.has(a.id)){
        const f=facing(a)
        return drop(a,{px:f.x*8.5,pz:f.z*8.5,vy:4.8,thrown:true})
      }
      if(!S.canAct(a))return
      const f=facing(a)
      let best=null,score=Infinity
      for(const b of S.alive()){
        if(b===a||b.held||held.has(b.id))continue
        const d=flat(a.pos,b.pos)
        if(d>1.55||Math.abs(a.pos.y-b.pos.y)>1.2)continue
        const front=((b.pos.x-a.pos.x)*f.x+(b.pos.z-a.pos.z)*f.z)/(d||1)
        // Somebody lying on the floor is easy to pick up from any side.
        if(b.down<=0&&front<.35)continue
        if(d-front<score){score=d-front;best=b}
      }
      if(best)S.emit({e:'grab',by:a.id,id:best.id})
    }
    const G={
      rules:'出拳连中三下会倒地；抓人后再按一次，朝鼠标指的方向扔出去。\nShift 冲撞能直接撞倒人，撞空自己会踉跄。\n被抓住时狂按出拳或空格能挣脱。掉进湖里出局，浮台会越来越小。',
      bounds:{...C,radius:R},
      camDist:10.5,pitch:.6,camFloor:TOP,killY:waterLevel-.9,punchForce:5.6,
      spawn(i,n){const a=i/n*Math.PI*2+.18,r=5+n*.55;return {x:C.x+Math.cos(a)*r,z:C.z+Math.sin(a)*r,y:TOP,yaw:yawOf(-Math.cos(a),-Math.sin(a))}},
      floor:(x,z,y)=>y<TOP-.45?null:raft.holds(x,z)?TOP:null,
      speedOf:a=>held.has(a.id)?.72:1,
      noPunch:a=>held.has(a.id),
      simulate(a,intent){
        const holder=a.held&&holderOf(a)
        if(!holder)return false
        a.pos.set(holder.pos.x,holder.pos.y+1.85,holder.pos.z);a.yaw=holder.yaw+Math.PI/2
        a.move.set(0,0,0);a.push.set(0,0,0);a.vy=0;a.ground=false;a.jumpH=1.8;a.speed=0
        return true
      },
      animate(a){
        if(!a.held)return false
        const root=a.person.root
        root.position.copy(a.pos);root.rotation.set(-Math.PI/2,a.yaw,Math.sin(S.now*11)*.25,'YXZ')
        a.person.animate(S.now,S.now*9,1.4,false,0)
        if(a.bot)a.person.detail?.(S.now,S.camera.position.distanceTo(a.pos))
        a.tag.position.set(a.pos.x,a.pos.y+.9,a.pos.z)
        return true
      },
      press(a,id){
        if(!a.held||id==='special')return false
        S.report({struggle:1});return true
      },
      special(a,v){
        if(v?.struggle){
          const holder=holderOf(a);if(!holder)return
          a.data.struggle=(a.data.struggle??0)+1
          if(a.data.struggle>=5)drop(holder,{escaped:true})
          return
        }
        grab(a)
      },
      punch(a,target){
        // A hit on somebody who is carrying a player makes them let go.
        if(target&&held.has(target.id))drop(target,{})
        return false
      },
      bot(a,dt){
        const intent={x:0,z:0,jump:false},d=a.data
        const cx=a.pos.x-C.x,cz=a.pos.z-C.z,r=Math.hypot(cx,cz)||1,edge=raft.edge(Math.atan2(cz,cx))
        if(a.held){
          d.wriggle=(d.wriggle??0)-dt
          if(d.wriggle<=0){d.wriggle=(.26+S.rng()*.3)/a.skill;G.special(a,{struggle:1})}
          return intent
        }
        if(held.has(a.id)){
          // Walk the catch to the edge and let go of it over the water.
          intent.x=cx/r;intent.z=cz/r
          d.carry=(d.carry??0)+dt
          if(r>edge-2.6||d.carry>2){d.carry=0;a.yaw=yawOf(cx,cz);intent.special=true;intent.x=intent.z=0}
          return intent
        }
        d.think=(d.think??0)-dt
        if(d.think<=0){
          d.think=.3+S.rng()*.4
          const foes=S.alive().filter(b=>b!==a&&!b.held)
          foes.sort((b,c)=>flat(a.pos,b.pos)-(b.down>0?3:0)-(flat(a.pos,c.pos)-(c.down>0?3:0)))
          d.foe=(S.rng()<.75?foes[0]:foes[1]??foes[0])?.id
        }
        // A moment to find their feet before anybody swings.
        const foe=S.time>CALM&&d.foe&&S.byId(d.foe)
        if(foe?.alive){
          const dx=foe.pos.x-a.pos.x,dz=foe.pos.z-a.pos.z,l=Math.hypot(dx,dz)||1
          intent.x=dx/l*.9;intent.z=dz/l*.9
          // Charge somebody a few steps off, unless that means charging into the lake.
          if(foe.down<=0&&l>1.9&&l<3.2&&S.rng()<dt*.45*a.skill&&raft.holds(a.pos.x+dx/l*3.4,a.pos.z+dz/l*3.4))intent.dash=yawOf(dx,dz)
          if(l<1.5){
            if(foe.down>0&&S.rng()<dt*1.6){a.yaw=yawOf(dx,dz);intent.special=true}
            else if(foe.down<=0&&S.rng()<dt*1.3*a.skill){a.yaw=yawOf(dx,dz);intent.punch=true}
            if(l<.9){intent.x=0;intent.z=0}
          }
        }
        // Keep away from the water, which matters more than the fight.
        if(r>edge-1.4){const k=Math.min(1,(r-(edge-1.4))/1.2);intent.x=intent.x*(1-k)-cx/r*k;intent.z=intent.z*(1-k)-cz/r*k}
        return intent
      },
      tick(dt){
        for(const [h,v] of held){
          const holder=S.byId(h),target=S.byId(v.id)
          v.since+=dt
          if(!holder.alive||!target.alive||holder.down>0||v.since>2.6)drop(holder,{})
        }
        S.survive(1)
      },
      apply(ev,a){
        if(ev.e==='grab'){
          S.byId(ev.by).data.carry=0
          held.set(ev.by,{id:a.id,since:0});a.held=true;a.data.struggle=0;a.down=0
          if(a.isSelf)S.shout('被抓住了！','狂按 R 或空格挣脱','bad')
          S.chime(300,.1,.08,500)
        }else if(ev.e==='free'){
          held.delete(ev.by);a.held=false
          const holder=S.byId(ev.by),f=facing(holder)
          a.pos.set(holder.pos.x+f.x*.7,holder.pos.y+(ev.thrown?1.5:.3),holder.pos.z+f.z*.7)
          a.yaw=holder.yaw
          if(ev.thrown){
            a.down=a.downTotal=1.3;a.stun=.6;S.spark(a.pos.x,a.pos.y+.6,a.pos.z,'呼！');S.chime(520,.22,.1,160)
            if(a.local){a.push.x=ev.px;a.push.z=ev.pz;a.vy=ev.vy;a.ground=false}
          }else if(a.local){a.vy=2;a.ground=false}
          a.teleport=S.now
        }
      },
      fell(a){
        if(a.alive){S.emit({e:'splash',x:a.pos.x,z:a.pos.z});S.out(a,'掉进湖里了')}
      },
      pack:()=>[...held].map(([h,v])=>[S.byId(h).index,S.byId(v.id).index]),
      unpack(list){
        held.clear()
        for(const a of S.actors)a.held=false
        for(const [h,t] of list){held.set(S.actors[h].id,{id:S.actors[t].id,since:0});S.actors[t].held=true}
      },
      render(dt){raft.update(S.time,dt,S.chime);rim.scale.setScalar(raft.scale)},
      decorate(a){if(held.has(a.id))a.tag.position.y+=.35},
      hud:()=>({info:S.time<shrink?`浮台 ${Math.ceil(shrink-S.time)} 秒后开始掉板`:raft.scale<1?'浮台在缩小！':'浮台在掉板，往中间走！'})
    }
    return G
  }
}
