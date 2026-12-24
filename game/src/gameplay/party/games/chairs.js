// Musical chairs: circle while the music plays, then sit. One chair short every
// round, and a sitter can still be shoved off until the round closes.
import * as T from 'three'
import {keepInCircle,pushOut} from '../arena.js'
import {yawOf,flat} from '../stage.js'

const C={x:3,z:-352},R=9
const tune=[0,4,7,4,9,7,4,2,0,4,7,12,11,7,9,5]

export default {
  id:'chairs',name:'抢椅子',ref:'Crab Game「Musical Chairs」',players:8,
  brief:'音乐一停就抢椅子坐，没抢到的出局。可以把坐下的人推下来。',
  buttons:{punch:'推人',jump:'跳'},
  create(S){
    const art=S.art
    art.disc(R+.3,0x9a4f7a,C.x,.02,C.z,undefined,{transparent:true,opacity:.8})
    art.disc(R+.3,0xffd257,C.x,.035,C.z,undefined,undefined,R+.05)
    // A boombox in the middle that bounces to the music.
    const box=new T.Group();box.position.set(C.x,0,C.z);S.group.add(box)
    art.box(1.1,.7,.5,0x2c3440,0,.45,0,box)
    for(const x of [-.32,.32]){const s=art.cyl(.2,.2,.06,0x8fd3c1,x,.45,.27,box,18);s.rotation.x=Math.PI/2}
    art.box(.8,.07,.07,0xf3b23c,0,.92,0,box)
    const chairs=Array.from({length:8},(_,i)=>{
      const g=new T.Group();S.group.add(g);g.visible=false
      const color=[0xe0605a,0x4d8ef0,0xf3b23c,0x4fb46a][i%4]
      art.box(.56,.08,.54,color,0,.44,0,g);art.box(.56,.56,.07,color,0,.76,.25,g)
      for(const x of [-.23,.23])for(const z of [-.22,.22])art.box(.06,.42,.06,0x3a3f46,x,.21,z,g)
      return g
    })
    let phase='wait',timer=1,count=0,angle=0,seats=[],beat=0,settle=0,round=0,note=0
    const spot=i=>{const a=angle+i/count*Math.PI*2,r=Math.max(1.5,count*.37);return {x:C.x+Math.cos(a)*r,z:C.z+Math.sin(a)*r,yaw:yawOf(Math.cos(a),Math.sin(a))}}
    const lay=()=>chairs.forEach((c,i)=>{
      c.visible=i<count
      if(i<count){const s=spot(i);c.position.set(s.x,0,s.z);c.rotation.y=s.yaw}
    })
    const music=()=>{
      const alive=S.alive()
      round++;count=Math.max(1,alive.length-1);angle=S.rng()*Math.PI*2;seats=Array(count).fill(null)
      phase='music';timer=4+S.rng()*4.5;lay()
      for(const a of S.actors)a.data.chair=null
    }
    const sit=(a,i)=>{seats[i]=a.id;S.emit({e:'sit',id:a.id,i})}
    const G={
      rules:'音乐响着的时候在圈外走动，音乐一停马上坐到椅子上。\nShift 能冲刺抢座，也能把人撞倒；坐下的人 1 秒半内还能被推下来。\n椅子比人少一把，最后剩下的人赢。',
      camDist:9,pitch:.6,noWhiff:true,
      spawn(i,n){const a=i/n*Math.PI*2;return {x:C.x+Math.cos(a)*5.5,z:C.z+Math.sin(a)*5.5,y:0,yaw:yawOf(-Math.sin(a),Math.cos(a))}},
      floor:()=>0,
      collide(a){
        keepInCircle(a.pos,C.x,C.z,R)
        pushOut(a.pos,C.x,C.z,1)
        // No sneaking up to a chair while the music plays.
        if(phase==='music'||phase==='wait')pushOut(a.pos,C.x,C.z,Math.max(1.5,count*.37)+1.1)
      },
      simulate(a,intent,dt){
        a.fixed=a.data.chair!=null
        if(!a.fixed)return false
        const s=spot(a.data.chair)
        a.pos.set(s.x,0,s.z);a.yaw=s.yaw;a.speed=0;a.move.set(0,0,0);a.push.set(0,0,0);a.vy=0;a.ground=true;a.jumpH=0;a.down=0
        if(a.stun>0)a.stun-=dt
        return true
      },
      animate(a){
        if(a.data.chair==null||a.down>0)return false
        a.person.animate(S.now,0,0,false,0,false,false,true)
        if(!a.isSelf&&a.bot)a.person.detail?.(S.now,S.camera.position.distanceTo(a.pos),true)
        a.tag.position.set(a.pos.x,a.pos.y+1.85,a.pos.z)
        return true
      },
      punch(a,target){
        if(!target||target.data.chair==null)return false
        const i=target.data.chair
        seats[i]=null;S.emit({e:'stand',id:target.id})
        target.invuln=0;S.hit(target,a,{force:7.5,up:3,down:0,stun:.6})
        settle=0
        return true
      },
      start(){music()},
      bot(a,dt){
        const intent={x:0,z:0,jump:false},d=a.data
        if(d.chair!=null)return intent
        if(phase==='music'){
          // Walk round with everybody else, a little outside the chairs.
          d.react=null
          const dx=a.pos.x-C.x,dz=a.pos.z-C.z,r=Math.hypot(dx,dz)||1,want=Math.max(1.5,count*.37)+2
          intent.x=(-dz/r-dx/r*(r-want)*.6)*.55;intent.z=(dx/r-dz/r*(r-want)*.6)*.55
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
        }else{
          // Every chair is taken: knock somebody off one.
          const sitter=S.actors.filter(b=>b.data.chair!=null&&b.alive).sort((b,c)=>flat(a.pos,b.pos)-flat(a.pos,c.pos))[0]
          if(sitter){
            const dx=sitter.pos.x-a.pos.x,dz=sitter.pos.z-a.pos.z,l=Math.hypot(dx,dz)||1
            intent.x=dx/l;intent.z=dz/l
            if(l<1.6&&S.rng()<dt*3.5){a.yaw=yawOf(dx,dz);intent.punch=true}
          }
        }
        return intent
      },
      tick(dt){
        timer-=dt
        if(phase==='music'){
          if(timer<=0){phase='grab';timer=6;settle=0;S.emit({e:'stop'})}
        }else if(phase==='grab'){
          for(const a of S.alive()){
            if(a.data.chair!=null||a.down>0||a.stun>0)continue
            const i=seats.findIndex((id,i)=>id==null&&flat(a.pos,spot(i))<.66)
            if(i>=0)sit(a,i)
          }
          if(seats.every(id=>id!=null))settle+=dt;else settle=0
          if(settle>1.5||timer<=0){
            phase='judge';timer=1.8
            for(const a of S.alive())if(a.data.chair==null)S.out(a,'没抢到椅子')
          }
        }else if(phase==='judge'){
          if(S.alive().length<=1){S.end(S.standings(),{note:`撑过了 ${round} 轮`});return}
          if(timer<=0)music()
        }
      },
      apply(ev,a){
        if(ev.e==='sit'){seats[ev.i]=a.id;a.data.chair=ev.i;if(a.isSelf){S.shout('坐下了！','','good');S.chime(880,.12,.09,1320)}}
        else if(ev.e==='stand'){const i=a.data.chair;if(i!=null)seats[i]=null;a.data.chair=null}
        else if(ev.e==='stop'){S.shout('抢椅子！','','bad');S.chime(1320,.3,.16,660)}
      },
      pack:()=>[phase,Math.round(timer*10)/10,count,Math.round(angle*100)/100,seats.map(id=>id==null?-1:S.byId(id).index),round],
      unpack([p,t,n,o,s,r]){
        const changed=n!==count||o!==angle
        phase=p;timer=t;count=n;angle=o;round=r;seats=s.map(i=>i<0?null:S.actors[i].id)
        if(changed)lay()
        for(const a of S.actors){const i=seats.indexOf(a.id);a.data.chair=i<0?null:i}
      },
      render(dt){
        if(!S.authority&&S.phase==='play')timer-=dt
        if(phase==='music'&&S.phase==='play'){
          beat+=dt
          if(beat>.26){beat=0;S.chime(523*2**(tune[note++%tune.length]/12),.16,.07)}
          box.scale.setScalar(1+.08*Math.abs(Math.sin(S.now*12)));box.rotation.y+=dt*.8
        }else box.scale.setScalar(1)
      },
      hud:()=>({time:phase==='grab'?timer:null,info:phase==='music'?'音乐响着，在外圈走动':phase==='grab'?`快坐下！椅子 ${count} 把`:round?`第 ${round} 轮结束`:'音乐一停就抢椅子',
        tag:a=>a.alive?a.data.chair!=null?'坐':'':'出局'})
    }
    return G
  }
}
