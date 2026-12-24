// One chair short every round. Only a new round releases a claimed seat.
import * as T from 'three'
import {keepInCircle,pushOut} from '../arena.js'
import {yawOf,flat} from '../stage.js'

const C={x:3,z:-352},R=12
const tune=[0,4,7,4,9,7,4,2,0,4,7,12,11,7,9,5]

export default {
  id:'chairs',name:'抢椅子',ref:'Crab Game「Musical Chairs」',players:8,
  brief:'音乐一停就抢椅子，坐下立即锁位。每轮少一把，没抢到的出局。',
  buttons:{punch:'推人',jump:'跳'},
  create(S){
    const art=S.art
    art.disc(R+.3,0x9a4f7a,C.x,.02,C.z,undefined,{transparent:true,opacity:.8})
    art.disc(R+.3,0xffd257,C.x,.035,C.z,undefined,undefined,R+.05)
    const boundary=art.disc(1,0xffe9b6,C.x,.04,C.z,undefined,undefined,.975)
    // A boombox in the middle that bounces to the music.
    const box=new T.Group();box.position.set(C.x,0,C.z);S.group.add(box)
    art.box(1.1,.7,.5,0x2c3440,0,.45,0,box)
    for(const x of [-.32,.32]){const s=art.cyl(.2,.2,.06,0x8fd3c1,x,.45,.27,box,18);s.rotation.x=Math.PI/2}
    art.box(.8,.07,.07,0xf3b23c,0,.92,0,box)
    const chairs=Array.from({length:S.actors.length-1},(_,i)=>{
      const g=new T.Group();S.group.add(g);g.visible=false
      const color=[0xe0605a,0x4d8ef0,0xf3b23c,0x4fb46a][i%4]
      art.box(.56,.08,.54,color,0,.44,0,g);art.box(.56,.56,.07,color,0,.76,.25,g)
      for(const x of [-.23,.23])for(const z of [-.22,.22])art.box(.06,.42,.06,0x3a3f46,x,.21,z,g)
      return g
    })
    let phase='wait',timer=1,count=0,angle=0,seats=[],beat=0,round=0,note=0
    const ring=()=>2+count*.36
    const spot=i=>{const a=angle+i/count*Math.PI*2,r=ring();return {x:C.x+Math.cos(a)*r,z:C.z+Math.sin(a)*r,yaw:yawOf(Math.cos(a),Math.sin(a))}}
    const lay=()=>chairs.forEach((c,i)=>{
      c.visible=i<count
      if(i<count){const s=spot(i);c.position.set(s.x,0,s.z);c.rotation.y=s.yaw}
    })
    const reset=(r,n,o)=>{
      round=r;count=n;angle=o;phase='music';seats=Array(count).fill(null);lay()
      for(const a of S.actors){a.data.chair=null;a.fixed=false}
    }
    const music=()=>{
      reset(round+1,S.alive().length-1,S.rng()*Math.PI*2)
      timer=4+S.rng()*4.5
    }
    function lock(a,i){
      const s=spot(i)
      seats[i]=a.id;a.data.chair=i;a.fixed=true
      a.pos.set(s.x,0,s.z);a.yaw=s.yaw;a.speed=a.vy=a.jumpH=0;a.ground=true
      a.move.set(0,0,0);a.push.set(0,0,0);a.down=a.stun=a.hits=0
      a.dash=a.tackle=null;a.striking=a.wantJump=false;a.leanAt=a.punchAt=a.aimUntil=-9
    }
    const G={
      rules:'音乐响着时在外圈走动，音乐一停就抢座。\n坐下马上锁位，本轮不能被推下去，也不能再攻击。\n只剩一人没座时出局。超时有多人没坐下，离椅子最远的出局。',
      bounds:{...C,radius:R},
      camDist:9,pitch:.6,noWhiff:true,
      spawn(i,n){const a=i/n*Math.PI*2,r=5.5+(n-1)*.36;return {x:C.x+Math.cos(a)*r,z:C.z+Math.sin(a)*r,y:0,yaw:yawOf(-Math.sin(a),Math.cos(a))}},
      floor:()=>0,
      collide(a){
        keepInCircle(a.pos,C.x,C.z,R-.36)
        if(flat(a.pos,C)<.0001)a.pos.x+=.001
        pushOut(a.pos,C.x,C.z,1)
        // No sneaking up to a chair while the music plays.
        if(phase==='music'||phase==='wait')pushOut(a.pos,C.x,C.z,ring()+2.2)
      },
      protected:a=>a.data.chair!=null,
      press:a=>G.protected(a),
      noPunch:a=>G.protected(a)||phase==='judge',
      friendly:(a,b)=>G.protected(a)||G.protected(b),
      punch:(a,target)=>phase==='judge'||G.protected(a)||!!target&&G.protected(target),
      simulate(a){
        if(!G.protected(a))return false
        lock(a,a.data.chair);return true
      },
      animate(a){
        if(!G.protected(a))return false
        a.person.animate(S.now,0,0,false,0,false,false,true)
        if(!a.isSelf&&a.bot)a.person.detail?.(S.now,S.camera.position.distanceTo(a.pos),true)
        a.tag.position.set(a.pos.x,a.pos.y+1.85,a.pos.z)
        return true
      },
      start(){if(S.authority)music()},
      bot(a,dt){
        const intent={x:0,z:0,jump:false},d=a.data
        if(d.chair!=null)return intent
        if(phase==='music'){
          // Walk round with everybody else, a little outside the chairs.
          d.react=null
          const dx=a.pos.x-C.x,dz=a.pos.z-C.z,r=Math.hypot(dx,dz)||1,want=ring()+3.2
          const radial=Math.max(-.7,Math.min(.7,(r-want)*.5))
          intent.x=(-dz*.65-dx*radial)/r;intent.z=(dx*.65-dz*radial)/r
          return intent
        }
        if(phase!=='grab')return intent
        d.react??=.18+S.rng()*.5
        if((d.react-=dt)>0)return intent
        let best=null,dist=Infinity
        seats.forEach((id,i)=>{if(id==null){const s=spot(i),l=flat(a.pos,s);if(l<dist){dist=l;best=s}}})
        if(best){
          const dx=best.x-a.pos.x,dz=best.z-a.pos.z,l=Math.hypot(dx,dz)||1
          intent.x=dx/l;intent.z=dz/l
          if(l>1.8&&l<3.6&&S.rng()<dt*1.4*a.skill)intent.dash=yawOf(dx,dz)
          const rival=S.actors.find(b=>b!==a&&b.alive&&b.data.chair==null&&flat(a.pos,b.pos)<1.3&&flat(b.pos,best)<dist)
          if(rival&&S.rng()<dt*3){a.yaw=yawOf(rival.pos.x-a.pos.x,rival.pos.z-a.pos.z);intent.punch=true}
        }
        // A last chair on the far side needs a tangent past the boombox.
        const x=a.pos.x-C.x,z=a.pos.z-C.z,r=Math.hypot(x,z)
        if(r<1.7&&x*intent.x+z*intent.z<0){
          const sign=x*intent.z-z*intent.x<0?-1:1
          intent.x=-z*sign/r;intent.z=x*sign/r
        }
        return intent
      },
      tick(dt){
        timer-=dt
        if(phase==='music'){
          if(timer<=0){phase='grab';timer=7;S.emit({e:'stop',round,count,angle})}
        }else if(phase==='grab'){
          for(const a of S.alive()){
            if(a.data.chair!=null||a.down>0||a.stun>0)continue
            const i=seats.findIndex((id,i)=>id==null&&flat(a.pos,spot(i))<.66)
            if(i>=0)S.emit({e:'sit',id:a.id,i,round,count,angle})
          }
          if(seats.every(id=>id!=null)||timer<=0){
            phase='judge';timer=1.8
            const standing=S.alive().filter(a=>a.data.chair==null)
            const distance=a=>Math.min(...seats.map((_,i)=>flat(a.pos,spot(i))))
            const last=standing.sort((a,b)=>distance(b)-distance(a))[0]
            if(last)S.out(last,'没抢到椅子')
          }
        }else if(phase==='judge'){
          if(S.alive().length<=1){S.end(S.standings(),{note:`撑过了 ${round} 轮`});return}
          if(timer<=0)music()
        }
      },
      apply(ev,a){
        if(ev.e!=='sit'&&ev.e!=='stop'||ev.round<round)return
        if(ev.round>round)reset(ev.round,ev.count,ev.angle)
        if(phase!=='judge')phase='grab'
        if(ev.e==='sit'){
          if(seats[ev.i]!=null||G.protected(a))return
          lock(a,ev.i)
          if(a.isSelf){S.shout('座位已锁定！','','good');S.chime(880,.12,.09,1320)}
        }else if(phase==='grab'){timer=7;S.shout('抢椅子！','','bad');S.chime(1320,.3,.16,660)}
      },
      pack:()=>[phase,Math.round(timer*10)/10,count,angle,seats.map(id=>id==null?-1:S.byId(id).index),round],
      unpack([p,t,n,o,s,r]){
        const phases=['wait','music','grab','judge']
        if(r<round||r===round&&phases.indexOf(p)<phases.indexOf(phase))return
        if(r>round)reset(r,n,o)
        phase=p;timer=t
        // Claims are monotonic within a round. An older empty snapshot cannot evict a sitter.
        s.forEach((index,i)=>{if(index>=0&&seats[i]==null)lock(S.actors[index],i)})
      },
      render(dt){
        boundary.visible=phase==='music';boundary.scale.setScalar(ring()+2.2)
        if(!S.authority&&S.phase==='play')timer-=dt
        if(phase==='music'&&S.phase==='play'){
          beat+=dt
          if(beat>.26){beat=0;S.chime(523*2**(tune[note++%tune.length]/12),.16,.07)}
          box.scale.setScalar(1+.08*Math.abs(Math.sin(S.now*12)));box.rotation.y+=dt*.8
        }else box.scale.setScalar(1)
      },
      hud:()=>({time:phase==='grab'?timer:null,info:phase==='music'?'音乐响着，在外圈走动':phase==='grab'?`${G.protected(S.self)?'座位已锁定':'快坐下！'} · 空位 ${seats.filter(id=>id==null).length}`:round?`第 ${round} 轮结束`:'音乐一停就抢椅子',
        tag:a=>a.alive?G.protected(a)?'已坐':'':'出局'})
    }
    return G
  }
}
