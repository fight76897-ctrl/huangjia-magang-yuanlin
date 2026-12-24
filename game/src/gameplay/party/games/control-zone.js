import * as T from 'three'
import {keepInRect} from '../arena.js'
import {flat,yawOf} from '../stage.js'

const center={x:3.5,z:-345},X=31,Z=17.5,R=6.8,PERIOD=16,COOLDOWN=7
const names=['橙','蓝'],colors=[0xff7628,0x3289ff],neutral=0xffda43,contested=0xe95078
const spots=[[0,0],[19,-8],[-18,8],[-19,-8],[18,8],[0,0]]
const limit=PERIOD*spots.length
const active=a=>a.alive&&a.down<=0&&a.stun<=0&&!a.held&&a.pos.y<1.35

function field(S){
  const {art}=S,{x,z}=center
  for(const s of [-1,1]){
    art.line(x-X,z+s*Z,x+X,z+s*Z,.22,0x195e63,.052)
    art.line(x+s*X,z-Z,x+s*X,z+Z,.32,colors[+(s>0)],.053)
    for(let j=-2;j<=2;j++)art.line(x+s*X,z+j*6,x+s*(X-1.6),z+j*6,.15,0xfff1b7,.054)
  }
  const zone=new T.Group(),next=new T.Group();S.group.add(zone,next)
  const fill=art.mat(neutral,{transparent:true,opacity:.29,depthWrite:false})
  const rim=art.mat(neutral,{emissive:0x473107})
  art.disc(R,fill,0,.044,0,zone)
  art.disc(R,rim,0,.062,0,zone,undefined,R-.33)
  const sweep=art.disc(R-.42,0xfffce8,0,.071,0,zone,undefined,R-.59)
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4,u=Math.sin(a),v=Math.cos(a)
    art.cyl(.09,.15,.72,rim,u*R,.36,v*R,zone,8)
    art.cyl(.105,.105,.14,0xffffee,u*R,.76,v*R,zone,8)
  }
  const beacon=art.cone(.54,1.18,rim,0,3.8,0,zone,4);beacon.rotation.z=Math.PI
  const sign=art.sign('当前占点',0,5.2,0,1.35,'#173036','#fff4cc',zone)
  art.disc(R,0xdaf9e2,0,.052,0,next,{transparent:true,opacity:.8,depthWrite:false},R-.2)
  art.sign('下一站',0,2.8,0,1.09,'#125e57','#f1ffde',next)
  const arrow=art.cone(.28,.97,rim,0,.36,0,undefined,4)
  const marks=S.actors.map(a=>({
    team:art.disc(.68,colors[a.team],0,.085,0,undefined,undefined,.54),
    wave:art.disc(1,colors[a.team],0,.13,0,undefined,undefined,.9)
  }))
  return (at,after,owner,left)=>{
    const color=owner===-2?contested:colors[owner]??neutral
    zone.position.set(at.x,0,at.z);fill.color.setHex(color);rim.color.setHex(color)
    beacon.position.y=3.85+Math.sin(S.now*4)*.16;beacon.rotation.y=S.now*1.6
    sign.position.y=beacon.position.y+1.18
    sweep.geometry.setDrawRange(0,Math.ceil(48*left/PERIOD)*6)
    next.visible=!!after&&left<5&&S.phase==='play'
    if(after)next.position.set(after.x,0,after.z)
    const me=S.self.pos,d=flat(me,at),dx=at.x-me.x,dz=at.z-me.z
    arrow.visible=d>R&&S.phase==='play'
    if(arrow.visible){arrow.position.set(me.x+dx/d*2,.38,me.z+dz/d*2);arrow.rotation.set(Math.PI/2,Math.atan2(dx,dz),0,'YXZ')}
    for(const a of S.actors){
      const {team,wave}=marks[a.index],u=(S.time-a.data.pulse)/.46
      team.position.set(a.pos.x,.085,a.pos.z);wave.visible=u>=0&&u<1
      if(wave.visible){wave.position.set(a.data.px,.15,a.data.pz);wave.scale.setScalar(.45+u*4.2)}
    }
  }
}

export default {
  id:'zone',name:'移动占点',ref:'原创 · 广场争夺',players:6,teams:2,
  brief:'占点每 16 秒换位置。独占得满分，争夺时按在场队员比例比拼，用震波把对方推出圈外。',
  buttons:{punch:'击退',jump:'跳',special:'震波'},
  keys:'WASD 移动 · 左键或 R 击退 · 右键或 F 震波 · Shift 冲刺 · 空格 跳',
  create(S){
    const sides=[[],[]],score=[0,0],counts=[0,0],mirror=S.rng()<.5?1:-1
    const route=spots.map(([u,v])=>({x:center.x+mirror*u,z:center.z+v}))
    let index=0,owner=-1,stamp=-1,last=0
    for(const a of S.actors){
      a.team??=a.index%2;a.data.slot=sides[a.team].length;sides[a.team].push(a)
      Object.assign(a.data,{pulse:-COOLDOWN,px:0,pz:0,angle:(S.rng()-.5)*.66})
    }
    const draw=field(S),smaller=t=>sides[t].length<sides[1-t].length
    const inZone=a=>active(a)&&flat(a.pos,route[index])<=R
    const left=()=>Math.max(0,(index+1)*PERIOD-S.time)
    // With an odd roster both sides get the same number of pulses per minute.
    const cooldown=a=>COOLDOWN*sides[a.team].length/Math.max(sides[0].length,sides[1].length)
    const ready=a=>S.time-a.data.pulse>=cooldown(a)
    function pulse(a,t,x,z){
      if(t<=a.data.pulse)return
      Object.assign(a.data,{pulse:t,px:x,pz:z})
    }
    function pack(){
      return {t:S.time,index,owner,counts:[...counts],score:[...score],
        players:S.actors.map(a=>[a.score,a.data.pulse,a.data.px,a.data.pz])}
    }
    function unpack(data){
      if(data.t<stamp)return
      stamp=data.t;index=data.index;owner=data.owner
      for(const t of [0,1]){counts[t]=data.counts[t];score[t]=data.score[t]}
      data.players.forEach(([personal,...wave],i)=>{const a=S.actors[i];a.score=personal;pulse(a,...wave)})
    }
    function finish(){
      const tie=score[0].toFixed(1)===score[1].toFixed(1),winner=score[0]>score[1]?0:1
      const rank=[...S.actors].sort((a,b)=>(tie?0:Number(b.team===winner)-Number(a.team===winner))||b.score-a.score)
      S.emit({e:'zoneFinal',state:pack()})
      S.end(rank,{winners:tie?undefined:sides[winner],draw:tie,
        note:`橙 ${score[0].toFixed(1)} : ${score[1].toFixed(1)} 蓝 · ${tie?'平局':names[winner]+'队获胜'}`})
    }
    return {
      bounds:{...center,halfX:X,halfZ:Z,yaw:0},pitch:.44,camDist:11,
      rules:'六轮，每轮 16 秒。独占每秒一分，争夺时在圈内站稳的队员比例高的一队得半分。\n震波能推开对手，人数少的一方恢复更快。白圈预告下一站。',
      floor:()=>0,collide:a=>keepInRect(a.pos,center.x-X+.45,center.x+X-.45,center.z-Z+.45,center.z+Z-.45),
      spawn(i,n,a){
        const dx=a.team?24:-24,dz=(a.data.slot-(sides[a.team].length-1)/2)*6.5
        return {x:center.x+dx,z:center.z+dz,y:0,yaw:yawOf(-dx,-dz)}
      },
      speedOf:a=>smaller(a.team)?1.16:1.06,friendly:(a,b)=>a.team===b.team,
      special(a){
        if(!S.authority||!S.canAct(a)||!ready(a))return
        S.emit({e:'zonePulse',id:a.id,t:S.time,x:a.pos.x,z:a.pos.z})
        for(const b of sides[1-a.team])if(b.alive&&flat(a.pos,b.pos)<4.7){
          S.hit(b,a,{force:15,up:3.1,down:.48,stun:.62,quiet:true})
        }
      },
      apply(ev,a){
        if(ev.e==='zonePulse')pulse(a,ev.t,ev.x,ev.z)
        if(ev.e==='hit'&&a&&smaller(a.team)){
          const gap=1/sides[a.team].length
          a.invuln=Math.max(a.invuln,ev.down+.32+.6*gap)
          a.stun*=1-.24*gap
          if(a.local)a.push.multiplyScalar(1-.19*gap)
        }
        if(ev.e==='zoneFinal'&&!S.authority)unpack(ev.state)
      },
      bot(a){
        const t=a.team,team=sides[t],slot=a.data.slot,p=a.pos
        // Each runner has a separate position. One challenges, one rotates early.
        const scout=team.length>1&&slot===index%team.length&&route[index+1]&&left()<2.3
        const site=route[scout?index+1:index],angle=(slot+.5)*Math.PI*2/team.length+t*Math.PI+index*.8+a.data.angle
        const reach=team.length===1?1.6:4.25
        let aim={x:site.x+Math.cos(angle)*reach,z:site.z+Math.sin(angle)*reach}
        const enemy=sides[1-t].filter(active).sort((b,c)=>flat(p,b.pos)-flat(p,c.pos))[0]
        const distance=enemy?flat(p,enemy.pos):Infinity
        if(!scout&&enemy&&inZone(enemy)&&slot===(index+1)%team.length)aim=enemy.pos
        const dx=aim.x-p.x,dz=aim.z-p.z,d=Math.max(.9,Math.hypot(dx,dz))
        const intent={x:dx/d,z:dz/d}
        if(!scout&&distance<4.5&&inZone(a)&&ready(a))intent.special=true
        else if(distance<1.7){intent.face=yawOf(enemy.pos.x-p.x,enemy.pos.z-p.z);intent.punch=true}
        else if(!scout&&enemy&&distance<3.1&&inZone(enemy)&&!inZone(a))intent.dash=yawOf(enemy.pos.x-p.x,enemy.pos.z-p.z)
        return intent
      },
      tick(){
        const now=Math.min(S.time,limit)
        // Split a tick at a rotation so neither site earns time belonging to the other.
        while(last<now){
          const until=Math.min(now,(index+1)*PERIOD),dt=until-last
          counts.fill(0)
          for(const a of S.actors)if(inZone(a)){counts[a.team]++;a.score+=dt}
          const diff=counts[0]*sides[1].length-counts[1]*sides[0].length
          owner=diff>0?0:diff<0?1:counts[0]?-2:-1
          if(owner>=0)score[owner]+=dt*(counts[1-owner]?.5:1)
          last=until
          if(last===(index+1)*PERIOD&&last<limit){
            index++;owner=-1;counts.fill(0);S.emit({e:'shout',title:`第 ${index+1} 站`,sub:'占点已转移',tone:'small'})
          }
        }
        if(now>=limit)finish()
      },
      pack,unpack,render(){draw(route[index],route[index+1],owner,left())},
      hud(){
        const me=S.self,remaining=Math.ceil(me.data.pulse+cooldown(me)-S.time)
        S.label('special',remaining>0?`震波 ${remaining}`:'震波');S.lit('special',ready(me))
        const state=owner===-2?'争夺中':owner===-1?'无人占领':names[owner]+'队占领'
        return {time:limit-S.time,info:`橙 ${score[0].toFixed(1)} : ${score[1].toFixed(1)} 蓝 · ${state} · ${Math.ceil(left())} 秒`,
          tag:a=>`${names[a.team]} ${inZone(a)?'在点':Math.floor(a.score)+'秒'}`}
      }
    }
  }
}
