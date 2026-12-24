// Jump the sweeping bar and stay under the high one, after Fall Guys' Jump
// Showdown. Both speed up, and the raft loses pieces.
import * as T from 'three'
import {waterLevel} from '../../../world/map/layout.js'
import {yawOf,flat} from '../stage.js'
import {sectors} from './raft.js'

const C={x:70,z:-468},TOP=waterLevel+1.6,INNER=5.6,R=10.8,LOW=.42,HIGH=2.05
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
// Angle of each bar as a function of the time alone, so all screens agree.
const sweep=(t,base,gain,top)=>{const knee=(top-base)/gain;return t<knee?base*t+gain*t*t/2:base*knee+gain*knee*knee/2+top*(t-knee)}
const low=t=>sweep(t,1.15,.024,2.75),high=t=>-sweep(t,.62,.015,1.75)+2.2
const speed=t=>Math.min(2.75,1.15+.024*t)

export default {
  id:'spinner',name:'旋转横杆',ref:'Fall Guys「Jump Showdown」',players:8,
  brief:'低处的杆子扫过来要跳过去，高处的杆子别跳着撞上。越转越快。',
  buttons:{punch:'出拳',jump:'跳'},
  create(S){
    const art=S.art
    const start=S.actors.length<=3?28:40
    const raft=sectors(art,{x:C.x,z:C.z,top:TOP,inner:INNER,outer:R,count:12,colors:[0x6db6e8,0xf7c948],start,gap:2.6,random:S.rng})
    const rim=art.disc(INNER-.06,0xfff1c9,C.x,TOP+.006,C.z,undefined,undefined,INNER-.4)
    art.cyl(.62,.72,2.6,0x2f6f66,C.x,TOP+1.3,C.z)
    art.ball(.55,0xef5b5b,C.x,TOP+2.75,C.z)
    const arm=(height,radius,color,length)=>{
      const pivot=new T.Group();pivot.position.set(C.x,TOP+height,C.z);S.group.add(pivot)
      const bar=art.cyl(radius,radius,length,color,length/2,0,0,pivot,14);bar.rotation.z=Math.PI/2
      art.ball(radius*1.35,color,length,0,0,pivot)
      for(let x=1.6;x<length-.6;x+=1.5){const band=art.cyl(radius*1.04,radius*1.04,.45,0xffffff,x,0,0,pivot,14);band.rotation.z=Math.PI/2}
      return pivot
    }
    const lowBar=arm(LOW,.2,0xef5b5b,R+.3),highBar=arm(HIGH,.17,0x7a5bd6,R+.3)
    let last=0
    // Did a bar just sweep over this player, at the height they are now?
    function struck(a){
      const dx=a.pos.x-C.x,dz=a.pos.z-C.z,d=Math.hypot(dx,dz),h=a.pos.y-TOP
      if(d<.8||d>R+.6||h<-.2)return null
      const phi=Math.atan2(dz,dx),t=S.time
      const prev=a.data.sweep
      a.data.sweep={phi,t}
      for(const [rotation,dir,width,hits] of [[low,1,.47,h<LOW+.12],[high,-1,.44,h>HIGH-1.75&&h<HIGH]]){
        const angle=rotation(t),gap=wrap(phi-angle)
        // The far tip can move farther than its own diameter in a single tick.
        const crossed=prev&&t-prev.t<=.08&&Math.abs(gap)<.6&&gap*wrap(prev.phi-rotation(prev.t))<=0
        if(!hits||!crossed&&Math.abs(gap)>width/d)continue
        // Flung the way the bar is moving, and outward.
        return {x:-Math.sin(angle)*dir*.85+dx/d*.55,z:Math.cos(angle)*dir*.85+dz/d*.55}
      }
      return null
    }
    const knock=(a,dir)=>S.hit(a,null,{dir,force:9.5,up:4.2,down:1.1})
    const G={
      rules:'红色低杆扫过来时按空格跳过去；紫色高杆经过时不要跳。\n被扫中会飞出去，掉进湖里出局。\n出拳或 Shift 冲撞能把别人顶到杆子上、撞下水，撞空会踉跄。',
      bounds:{...C,radius:R},
      camDist:11,pitch:.62,camFloor:TOP,killY:waterLevel-.9,
      spawn(i,n){const a=(i+.65)/n*Math.PI*2;return {x:C.x+Math.cos(a)*5,z:C.z+Math.sin(a)*5,y:TOP,yaw:yawOf(-Math.cos(a),-Math.sin(a))}},
      floor:(x,z,y)=>y<TOP-.45?null:raft.holds(x,z)?TOP:null,
      collide(a){
        const dx=a.pos.x-C.x,dz=a.pos.z-C.z,d=Math.hypot(dx,dz)
        if(d<1){a.pos.x=C.x+(d?dx/d:1);a.pos.z=C.z+(d?dz/d:0)}
      },
      special(a,v){if(v?.bar&&a.alive)knock(a,{x:v.bar[0],z:v.bar[1]})},
      local(){
        const a=S.self
        if(!a.alive||S.phase!=='play'||a.down>0||a.invuln>0||S.now-(a.data.barAt??-9)<1.2)return
        const dir=struck(a)
        if(dir){a.data.barAt=S.now;S.report({bar:[dir.x,dir.z]});S.chime(140,.18,.14,60)}
      },
      bot(a,dt){
        const intent={x:0,z:0,jump:false},d=a.data
        const cx=a.pos.x-C.x,cz=a.pos.z-C.z,r=Math.hypot(cx,cz)||1,phi=Math.atan2(cz,cx),edge=raft.edge(phi)
        // Stay on the planks, a comfortable way from the hub.
        const want=Math.max(1.15,Math.min(edge-1.3,d.ring??=3+S.rng()*4.6))
        const inward=Math.max(-.9,Math.min(.9,(r-want)*.55))
        intent.x=-cx/r*inward;intent.z=-cz/r*inward
        d.drift=(d.drift??0)+(S.rng()-.5)*dt*3;d.drift*=.99
        intent.x+=-cz/r*Math.sin(d.drift)*.4;intent.z+=cx/r*Math.sin(d.drift)*.4
        // Time until the low bar arrives here.
        const arrive=((phi-low(S.time))%(Math.PI*2)+Math.PI*2)%(Math.PI*2)/speed(S.time)
        if(d.lead==null||arrive>1.2){d.lead=null}
        if(d.lead==null&&arrive<.9){d.lead=.25+(S.rng()-.5)*.16/a.skill;if(S.rng()<.07/a.skill)d.lead=-1}
        const above=Math.abs(wrap(phi-high(S.time+arrive)))<.5
        if(d.lead!=null&&arrive<d.lead&&a.ground&&!(above&&S.rng()<.6)){intent.jump=true;d.lead=-1}
        // Somebody dawdling near the rim is worth a charge.
        if(S.time>6&&S.rng()<dt*.6*a.skill&&r<edge-2){
          const prey=S.actors.find(b=>b!==a&&b.alive&&b.down<=0&&flat(a.pos,b.pos)>1.6&&flat(a.pos,b.pos)<3&&Math.hypot(b.pos.x-C.x,b.pos.z-C.z)>r+1.2)
          if(prey)intent.dash=yawOf(prey.pos.x-a.pos.x,prey.pos.z-a.pos.z)
        }
        if(S.rng()<dt*.35){
          const near=S.actors.find(b=>b!==a&&b.alive&&flat(a.pos,b.pos)<1.5)
          if(near){a.yaw=yawOf(near.pos.x-a.pos.x,near.pos.z-a.pos.z);intent.punch=true}
        }
        return intent
      },
      tick(){
        // Bots are swept by the authority; people by their own screens.
        for(const a of S.alive())if(a.bot&&a.down<=0&&a.invuln<=0&&S.now-(a.data.barAt??-9)>1.2){
          const dir=struck(a)
          if(dir){a.data.barAt=S.now;knock(a,dir)}
        }
        S.survive(1)
      },
      fell(a){if(a.alive){S.emit({e:'splash',x:a.pos.x,z:a.pos.z});S.out(a,'掉进湖里了')}},
      render(dt){
        raft.update(S.time,dt,S.chime)
        rim.scale.setScalar(raft.scale)
        lowBar.rotation.y=-low(S.time);highBar.rotation.y=-high(S.time)
        const turn=Math.floor(low(S.time)/(Math.PI*2))
        if(turn!==last){last=turn;S.chime(300+speed(S.time)*90,.07,.04)}
      },
      hud:()=>({time:S.time,info:`横杆转速 ${speed(S.time).toFixed(1)}${S.time<start?'':raft.scale<1?' · 浮台在缩小':' · 浮台在掉板'}`})
    }
    return G
  }
}
