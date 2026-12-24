// Red light, green light, after Crab Game: walk while the wooden puppet faces
// away and freeze when it turns. A shove during red makes the other one move.
import * as T from 'three'
import {stadium,trackPoint} from '../../../world/map/layout.js'
import {yawOf} from '../stage.js'

const START=-46,FINISH=42,DOLL=48,HALF=22,LIMIT=105
const chant='一二三木头人'
const cos=Math.cos(stadium.yaw),sin=Math.sin(stadium.yaw)
// Run lengthwise inside the two football goals. u is progress, v is lateral.
const world=(u,v)=>{const [x,z]=trackPoint(v,-u);return {x,z}}
const local=p=>({u:(p.x-stadium.x)*sin-(p.z-stadium.z)*cos,v:(p.x-stadium.x)*cos+(p.z-stadium.z)*sin})
const ahead=yawOf(sin,-cos)
const gates=[[-19,[-12,8]],[16,[-8,12]]]

export default {
  id:'red',name:'一二三木头人',ref:'Crab Game「Red Light Green Light」',players:8,
  brief:'绿灯往前走，木头人一回头马上停。可以推人，让他在红灯时动起来。',
  buttons:{punch:'推人',jump:'跳'},
  create(S){
    const art=S.art
    // Lane, lines and fences.
    for(const [u,color] of [[START,0xf4f7ef],[FINISH,0xffd257]]){
      const a=world(u,-HALF),b=world(u,HALF);art.line(a.x,a.z,b.x,b.z,.35,color,.03)
    }
    const signal=art.mat(0x39d56b,{emissive:0x133714})
    for(const v of [-HALF-.4,HALF+.4]){
      const a=world(START-2,v),b=world(DOLL+1,v)
      art.line(a.x,a.z,b.x,b.z,.18,0xf4f7ef,.02)
      for(let u=START-2;u<=DOLL;u+=8){const p=world(u,v);art.cyl(.07,.09,.8,0xc75a3a,p.x,.4,p.z,undefined,8)}
      const flag=world(FINISH,v);art.sign('终点',flag.x,2.8,flag.z,1.1)
    }
    for(const [u,row] of gates)for(const v of row){
      const p=world(u,v)
      for(const [y,h,color] of [[.58,1.16,0x237377],[1.24,.16,0xf7dd98]])art.box(4,h,1.1,color,p.x,y,p.z).rotation.y=-stadium.yaw
      art.ball(.23,signal,p.x,1.54,p.z)
    }
    // The wooden puppet.
    const doll=new T.Group(),at=world(DOLL,0);doll.position.set(at.x,0,at.z);doll.scale.setScalar(1.95);S.group.add(doll)
    const body=new T.Group();doll.add(body)
    art.cyl(.85,1.15,2.5,0xc98a4b,0,1.25,0,body,20)
    for(const y of [.35,1.2,2.05])art.cyl(.95+(2.2-y)*.1,.97+(2.2-y)*.1,.16,0x8b5a2b,0,y,0,body,24)
    const head=new T.Group();head.position.y=3.35;body.add(head)
    art.box(1.7,1.5,1.5,0xe0aa6c,0,0,0,head)
    art.box(1.78,.35,1.58,0x5a3a22,0,.86,0,head)
    for(const x of [-.38,.38]){art.ball(.2,0xfdfbf2,x,.12,.76,head);art.ball(.1,0x1d1d1d,x,.12,.93,head)}
    art.box(.56,.12,.08,0x7a2b1c,0,-.38,.77,head)
    // Pigtails tell front from back even from the starting line.
    for(const s of [-1,1]){art.ball(.34,0x5a3a22,s*1.08,.3,-.2,head);art.ball(.26,0x5a3a22,s*1.3,-.18,-.2,head);art.ball(.19,0x5a3a22,s*1.42,-.58,-.2,head);art.ball(.12,0xd2493a,s*1.1,.6,-.2,head)}
    art.cyl(.14,.14,.9,0x8b5a2b,-1.02,1.7,0,body,10).rotation.z=1.1
    art.cyl(.14,.14,.9,0x8b5a2b,1.02,1.7,0,body,10).rotation.z=-1.1
    art.ball(.32,signal,0,4.55,0,body)
    // The face is on +z of the puppet; turn it to look back down the lane.
    const facePlayers=ahead,faceAway=facePlayers+Math.PI
    let light='green',timer=2.6,length=2.6,turned=faceAway,said='',caughtAt=-9,order=0,redFor=0
    const next=name=>{
      light=name
      const quick=Math.min(.7,S.time/90)
      timer=length=name==='green'?2+S.rng()*(2.1-quick):name==='turn'?.42:1.45+S.rng()*1.3
      redFor=0
    }
    const G={
      rules:'绿灯（木头人背对你）时往前冲，念到最后一个字就要停住。\nShift 能冲刺赶路或撞人，但红灯时还在动就淘汰——被推着动也算。\n走到终点的按先后排名。',
      bounds:{x:stadium.x,z:stadium.z,halfX:HALF,halfZ:DOLL+2,yaw:stadium.yaw},
      camDist:9,pitch:.28,
      spawn(i,n){
        const v=(i-(n-1)/2)*Math.min(5,38/n),p=world(START-1,v)
        return {x:p.x,z:p.z,y:0,yaw:ahead}
      },
      floor:()=>0,
      collide(a){
        const p=local(a.pos),done=a.data.done
        let u=Math.min(FINISH+3,Math.max(done?FINISH:START-2,p.u)),v=Math.max(-HALF,Math.min(HALF,p.v))
        for(const [at,row] of gates)if(Math.abs(u-at)<.91)for(const side of row){
          const du=u-at,dv=v-side
          if(Math.abs(dv)>=2.36)continue
          if(.91-Math.abs(du)<2.36-Math.abs(dv))u=at+Math.sign(du||-1)*.91
          else v=side+Math.sign(dv||1)*2.36
        }
        if(u!==p.u||v!==p.v){const w=world(u,v);a.pos.x=w.x;a.pos.z=w.z}
      },
      friendly(a,b){
        if(b.data.done||a.data.done)return true
        const p=local(a.pos),q=local(b.pos)
        return gates.some(([u,row])=>(p.u-u)*(q.u-u)<0&&row.some(v=>Math.abs(p.v+(q.v-p.v)*(u-p.u)/(q.u-p.u)-v)<2))
      },
      bot(a,dt){
        const p=local(a.pos),intent={x:0,z:0,jump:false}
        if(a.data.done)return intent
        const d=a.data
        if(light!==d.seen){
          d.seen=light
          // How long this one takes to notice the light change.
          if(light==='green')d.wait=.12+S.rng()*.36
          if(light==='turn')d.wait=.07+S.rng()*.31+(S.rng()<.024?.48:0)
        }
        if(d.wait>0)d.wait-=dt
        const going=light==='green'?d.wait<=0:light==='turn'?d.wait>0:light==='red'&&d.wait>0
        if(going){
          const gate=gates.find(([u])=>u>p.u-1.1)
          if(d.gate!==gate){
            d.gate=gate;d.lane=p.v
            if(gate){
              const row=[-HALF-1,...gate[1],HALF+1]
              const lanes=row.slice(1).map((v,i)=>(row[i]+v)/2)
              const cost=v=>Math.abs(v-p.v)+S.actors.filter(b=>b!==a&&b.alive&&b.data.gate===gate&&Math.abs(b.data.lane-v)<2).length*3
              d.lane=lanes.sort((a,b)=>cost(a)-cost(b))[0]+(S.rng()-.5)*1.8
            }
          }
          const tx=world(gate?Math.max(p.u+.6,gate[0]-2):FINISH+1.5,d.lane??p.v),dx=tx.x-a.pos.x,dz=tx.z-a.pos.z,len=Math.hypot(dx,dz)||1,k=.62+a.skill*.3
          intent.x=dx/len*k;intent.z=dz/len*k
          // The daring ones lunge while the chant still has a way to go.
          if(light==='green'&&timer>1&&Math.abs((d.lane??p.v)-p.v)<1&&S.rng()<dt*.16*a.skill)intent.dash=yawOf(dx,dz)
        }else if(light==='red'&&S.rng()<dt*.09){
          const near=S.actors.find(b=>b!==a&&b.alive&&!b.data.done&&b.pos.distanceTo(a.pos)<1.6)
          if(near){a.yaw=yawOf(near.pos.x-a.pos.x,near.pos.z-a.pos.z);intent.punch=true}
        }
        return intent
      },
      tick(dt){
        timer-=dt
        if(light==='red')redFor+=dt
        if(timer<=0)next(light==='green'?'turn':light==='turn'?'red':'green')
        for(const a of S.alive()){
          if(a.data.done)continue
          if(a.local&&light==='red'&&redFor>.22&&(a.speed>.55||!a.ground))a.flag=1
          if(a.flag&1){a.flag=0;S.out(a,'红灯时动了');continue}
          if(local(a.pos).u>=FINISH){a.data.done=true;a.score=100-order++;S.emit({e:'done',id:a.id,n:order})}
        }
        const left=S.alive().filter(a=>!a.data.done)
        if(!left.length||S.time>=LIMIT){
          for(const a of left)S.out(a,'时间到了')
          const done=S.actors.filter(a=>a.data.done).sort((a,b)=>b.score-a.score)
          S.end([...done,...[...S.outs].reverse()],{note:done.length?`${done.length} 人走到终点`:'没有人走到终点'})
        }
      },
      local(){
        const a=S.self
        if(S.authority||!a.alive||a.data.done||S.phase!=='play')return
        // My own screen knows best whether I moved.
        if(light==='red'&&redFor>.22&&(a.speed>.55||!a.ground)&&S.now-caughtAt>1){
          caughtAt=S.now
          S.setFlag(1)
        }
      },
      apply(ev,a){
        if(ev.e!=='done')return
        a.data.done=true
        if(a.isSelf){S.shout('到达终点！',`第 ${ev.n} 个`,'good');S.chime(988,.2,.12,1320)}else S.feed(`${a.name} 到终点了`)
      },
      pack:()=>[light,Math.round(timer*100)/100,Math.round(length*100)/100],
      unpack([l,t,len]){redFor=l==='red'?len-t:0;light=l;timer=t;length=len},
      render(dt){
        if(!S.authority&&S.phase==='play'){timer-=dt;if(light==='red')redFor+=dt}
        const goal=light==='green'?faceAway:facePlayers
        turned+=Math.atan2(Math.sin(goal-turned),Math.cos(goal-turned))*Math.min(1,dt*(light==='green'?7:14))
        body.rotation.y=turned
        signal.color.setHex(light==='green'?0x39d56b:light==='turn'?0xffc23c:0xff4a3d)
        signal.emissive.copy(signal.color).multiplyScalar(.35)
        // The chant: one syllable after another, faster or slower every time.
        if(S.phase!=='play')return
        const n=light==='green'?Math.min(5,Math.floor((1-timer/length)*6)+1):6
        if(light+n!==said){
          said=light+n
          if(light==='green')S.chime(392*2**([0,2,4,5,7,9][n-1]/12),.14,.09)
          if(light==='turn')S.chime(880,.18,.1)
          if(light==='red'&&S.self.alive&&!S.self.data.done)S.shout('停！','','bad')
        }
      },
      hud(){
        const n=light==='green'?Math.min(5,Math.max(0,Math.floor((1-timer/length)*6)+1)):6
        const words=chant.slice(0,n)
        return {time:LIMIT-S.time,info:S.self.data.done?'你已到终点，看看别人':light==='red'?'红灯！别动':light==='turn'?'木头人回头了，停！':'绿灯 · '+words,
          tag:a=>a.data.done?'到了':a.alive?Math.max(0,Math.round(FINISH-local(a.pos).u))+' 米':'出局'}
      }
    }
    return G
  }
}
