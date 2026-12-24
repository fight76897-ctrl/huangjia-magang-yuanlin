// Hot potato, after Crab Game's tag: hit somebody to hand the bomb on before
// it goes off. Crates in the square give room to dodge.
import * as T from 'three'
import {keepInCircle,pushOutBox} from '../arena.js'
import {yawOf,flat} from '../stage.js'

const C={x:3,z:-352},R=12.5
const crates=[[-4.5,-3.5,.9,.9],[4.5,3.5,.9,.9],[-4,5,1.4,.5],[4,-5,1.4,.5],[0,0,.7,.7]].map(([x,z,hx,hz])=>({x:C.x+x,z:C.z+z,hx,hz}))

export default {
  id:'bomb',name:'传炸弹',ref:'Crab Game「Hot Potato」',players:8,
  brief:'拿到炸弹就追上别人打中或扑中传出去，倒计时结束还在手里的出局。',
  buttons:{punch:'出拳/传',jump:'跳'},
  create(S){
    const art=S.art
    art.disc(R+.3,0xd8cbb2,C.x,.02,C.z,undefined,{transparent:true,opacity:.85})
    art.disc(R+.3,0xc75a3a,C.x,.035,C.z,undefined,undefined,R)
    for(let i=0;i<28;i++){const a=i/28*Math.PI*2;art.cyl(.12,.14,.7,i%2?0xf2b23c:0x2f6f66,C.x+Math.cos(a)*(R+.45),.35,C.z+Math.sin(a)*(R+.45),undefined,8)}
    for(const b of crates){
      art.box(b.hx*2,1.15,b.hz*2,0xb98048,b.x,.575,b.z)
      art.box(b.hx*2+.04,.12,b.hz*2+.04,0x7c5128,b.x,1.1,b.z)
    }
    // One bomb per holder; at most two at once.
    const bombs=[0,1].map(()=>{
      const g=new T.Group();S.group.add(g);g.visible=false
      art.ball(.3,0x1c1f24,0,0,0,g);art.cyl(.09,.09,.14,0x555b63,0,.31,0,g,10)
      const fuse=art.ball(.07,new T.MeshBasicMaterial({color:0xffb020}),.07,.46,0,g)
      const glow=art.ball(.44,new T.MeshBasicMaterial({color:0xff3b30,transparent:true,opacity:.25,depthWrite:false}),0,0,0,g)
      return {g,fuse,glow}
    })
    const blast=art.ball(1,new T.MeshBasicMaterial({color:0xffc33c,transparent:true,opacity:0,depthWrite:false}),C.x,-9,C.z)
    let holders=[],fuse=0,round=0,pause=1.2,boomAt=-9,beepAt=0
    const isHolder=a=>holders.includes(a.id)
    const newRound=()=>{
      round++
      const alive=S.alive(),count=alive.length>5?2:1
      const picked=[...alive].sort(()=>S.rng()-.5).slice(0,count)
      holders=picked.map(a=>a.id)
      fuse=Math.max(8,15.5-round*1.4)
      for(const a of picked)S.emit({e:'got',id:a.id})
    }
    const G={
      rules:'炸弹冒红光的人要在爆炸前打中别人，把炸弹传出去。\nShift 冲刺扑中也算传，扑空会踉跄；躲的人也能靠冲刺逃开。\n拿着炸弹跑得稍快一点；箱子可以用来绕人。最后活下来的人赢。',
      camDist:10,pitch:.55,reach:1.85,tackleDown:.8,
      spawn(i,n){const a=i/n*Math.PI*2;return {x:C.x+Math.cos(a)*7,z:C.z+Math.sin(a)*7,y:0,yaw:yawOf(-Math.cos(a),-Math.sin(a))}},
      floor:()=>0,
      collide(a){keepInCircle(a.pos,C.x,C.z,R);if(a.pos.y<1.05)for(const b of crates)pushOutBox(a.pos,b)},
      speedOf:a=>isHolder(a)?1.12:1,
      start(){pause=.4},
      punch(a,target){
        if(!target||!isHolder(a)||isHolder(target))return false
        if(a.data.from===target.id&&S.time-a.data.fromAt<.9)return false
        holders=holders.map(id=>id===a.id?target.id:id)
        target.data.from=a.id;target.data.fromAt=S.time
        S.emit({e:'got',id:target.id,by:a.id})
        S.hit(target,a,{force:4.5,up:2.5,stun:.45,down:0})
        return true
      },
      bot(a,dt){
        const intent={x:0,z:0,jump:false},d=a.data
        d.think=(d.think??0)-dt
        if(isHolder(a)){
          if(d.think<=0){
            d.think=.35+S.rng()*.3
            const others=S.alive().filter(b=>b!==a&&!isHolder(b)&&!(a.data.from===b.id&&S.time-a.data.fromAt<.9))
            d.prey=others.sort((b,c)=>flat(a.pos,b.pos)-flat(a.pos,c.pos))[S.rng()<.8?0:1]?.id??others[0]?.id
          }
          const prey=d.prey&&S.byId(d.prey)
          if(!prey?.alive)return intent
          const dx=prey.pos.x-a.pos.x,dz=prey.pos.z-a.pos.z,len=Math.hypot(dx,dz)||1
          intent.x=dx/len;intent.z=dz/len
          if(len<1.55&&S.rng()<dt*7){a.yaw=yawOf(dx,dz);intent.punch=true}
          else if(len>1.9&&len<3.1&&S.rng()<dt*1.2*a.skill)intent.dash=yawOf(dx,dz)
        }else{
          if(d.think<=0){
            d.think=.25+S.rng()*.35
            let x=0,z=0,danger=0
            for(const b of S.alive())if(isHolder(b)){
              const dx=a.pos.x-b.pos.x,dz=a.pos.z-b.pos.z,l=Math.hypot(dx,dz)||1
              if(l<9){x+=dx/l*(9-l);z+=dz/l*(9-l);danger+=9-l}
            }
            // Away from the rim: slide around it rather than into the fence.
            const cx=a.pos.x-C.x,cz=a.pos.z-C.z,c=Math.hypot(cx,cz)
            if(c>R-3.5){const turn=cx*z-cz*x>0?1:-1;x+=-cz/c*turn*6-cx/c*(c-R+3.5)*2.5;z+=cx/c*turn*6-cz/c*(c-R+3.5)*2.5}
            if(!danger){d.wander??=S.rng()*6.28;d.wander+=(S.rng()-.5)*1.5;x=Math.cos(d.wander)*.5;z=Math.sin(d.wander)*.5}
            const l=Math.hypot(x,z)||1,noise=(S.rng()-.5)*.8
            d.dir={x:(x*Math.cos(noise)-z*Math.sin(noise))/l*(danger?1:.5),z:(x*Math.sin(noise)+z*Math.cos(noise))/l*(danger?1:.5)}
            d.hop=danger>4&&S.rng()<.12
          }
          if(d.dir){intent.x=d.dir.x;intent.z=d.dir.z}
          if(d.dir&&S.rng()<dt*1.1*a.skill&&S.alive().some(b=>isHolder(b)&&flat(a.pos,b.pos)<2.6))intent.dash=yawOf(d.dir.x,d.dir.z)
          if(d.hop){intent.jump=true;d.hop=false}
        }
        return intent
      },
      tick(dt){
        if(S.survive(1))return
        if(pause>0){pause-=dt;if(pause<=0)newRound();return}
        // Somebody who held it may have been knocked out some other way.
        holders=holders.filter(id=>S.byId(id)?.alive)
        if(!holders.length){pause=1.2;return}
        fuse-=dt
        if(fuse>0)return
        for(const id of holders){const a=S.byId(id);S.emit({e:'boom',x:a.pos.x,z:a.pos.z});S.out(a,'被炸飞了')}
        holders=[];pause=2.2;S.survive(1)
      },
      apply(ev){
        if(ev.e==='got'){
          const a=S.byId(ev.id)
          if(a===S.self){S.shout('炸弹在你手里！','打中或扑中别人传出去','bad');S.chime(220,.25,.14,440)}
          else if(ev.by===S.self.id){S.shout('传出去了！','快跑','good')}
        }else if(ev.e==='boom'){
          boomAt=S.now;blast.position.set(ev.x,1,ev.z)
          S.chime(90,.55,.22,40);S.spark(ev.x,2.2,ev.z,'轰！')
        }
      },
      pack:()=>[holders,Math.round(fuse*10)/10,round],
      unpack([h,f,r]){holders=h;fuse=f;round=r},
      render(dt){
        if(!S.authority&&S.phase==='play')fuse-=dt
        for(const [i,b] of bombs.entries()){
          const a=holders[i]&&S.byId(holders[i])
          b.g.visible=!!a&&a.alive&&fuse>0
          if(!b.g.visible)continue
          b.g.position.set(a.pos.x,a.pos.y+2.5+Math.sin(S.now*6)*.05,a.pos.z)
          const urgent=fuse<4?14:5
          b.glow.material.opacity=.18+.25*(Math.sin(S.now*urgent)>0)
          b.fuse.scale.setScalar(.8+Math.random()*.6)
          b.g.scale.setScalar(fuse<4?1.15+Math.sin(S.now*urgent)*.1:1)
        }
        const age=S.now-boomAt
        blast.visible=age<.45
        if(blast.visible){blast.scale.setScalar(.5+age*9);blast.material.opacity=.7*(1-age/.45)}
        if(holders.length&&fuse>0&&S.phase==='play'){
          beepAt-=dt
          if(beepAt<=0){beepAt=Math.max(.16,fuse/14);if(isHolder(S.self)||fuse<5)S.chime(isHolder(S.self)?1200:900,.05,.05)}
        }
      },
      decorate(a){if(isHolder(a))a.tag.position.y+=.75},
      hud(){
        const mine=isHolder(S.self)
        return {time:holders.length?Math.max(0,fuse):null,
          info:!holders.length?'下一轮马上开始':mine?'你拿着炸弹！快传给别人':`炸弹在 ${holders.map(id=>S.byId(id)?.name).join('、')} 手里`,
          tag:a=>a.alive?isHolder(a)?'💣':'':'出局'}
      }
    }
    return G
  }
}
