// Water guns in the square: free for all, one on one, or two on two. Soak the
// others, hide behind crates, refill at the fountains.
import * as T from 'three'
import {part} from '../../../actors/avatar/avatar-mesh.js'
import {gunPose} from '../../../actors/animation/upper-body.js'
import {gunArt} from '../../missions/water-fight.js'
import {keepInRect,pushOutBox} from '../arena.js'
import {yawOf,flat,facing} from '../stage.js'

const X1=-12,X2=18,Z1=-368,Z2=-336,MID={x:3,z:-352},RANGE=10,TIME=150
const covers=[[-5,-6,1.6,.4],[5,6,1.6,.4],[-6,5,.5,1.6],[6,-5,.5,1.6],[0,0,1,1],[-11,0,.6,1.2],[11,0,.6,1.2],[0,-11,1.3,.45],[0,11,1.3,.45]]
  .map(([x,z,hx,hz])=>({x:MID.x+x,z:MID.z+z,hx,hz}))
const taps=[{x:MID.x-12.5,z:MID.z-12},{x:MID.x+12.5,z:MID.z+12}]
const starts=[[-12,-13],[12,13],[12,-13],[-12,13],[0,-14],[0,14],[-13,0],[13,0]].map(([x,z])=>({x:MID.x+x,z:MID.z+z}))
const teamColors=[0xf2762e,0x3f7fe0]
// Does the straight line from a to b miss every piece of cover?
function sight(a,b){
  return !covers.some(c=>{
    const dx=b.x-a.x,dz=b.z-a.z
    let t0=0,t1=1
    for(const [p,q] of [[-dx,a.x-(c.x-c.hx)],[dx,c.x+c.hx-a.x],[-dz,a.z-(c.z-c.hz)],[dz,c.z+c.hz-a.z]]){
      if(!p){if(q<0)return false;continue}
      const r=q/p
      if(p<0){if(r>t1)return false;if(r>t0)t0=r}else{if(r<t0)return false;if(r<t1)t1=r}
    }
    return true
  })
}

export default {
  id:'water',name:'水枪大战',ref:'水枪 · Splash 对战',players:6,
  brief:'鼠标指哪喷哪，躲在箱子后面，水没了去水龙头接。',
  buttons:{punch:'喷水',jump:'跳',special:'水球'},
  // The balloon is GTA's grenade key.
  codes:{special:['KeyG','KeyF','KeyK']},keyNames:{special:'右键 / G'},
  dash:'dodge',
  keys:'鼠标瞄准，按住左键喷水 · 右键或 G 朝准星扔水球 · Shift 翻身躲开 · WASD 移动 · 右键拖动或 Q/E 转视角',
  touch:'摇杆移动 · 按住"喷水" · 拖动画面瞄准',
  options:[{id:'mode',label:'模式',values:[['ffa','个人混战'],['2v2','2 对 2'],['1v1','1 对 1 单挑']]}],
  size:o=>o?.mode==='1v1'?2:o?.mode==='2v2'?4:6,
  teamsFor:o=>o?.mode==='1v1'||o?.mode==='2v2'?2:0,
  create(S){
    const art=S.art,mode=S.config.options?.mode??'ffa',teams=mode!=='ffa',target=mode==='ffa'?10:mode==='1v1'?5:10
    art.disc(1.2,0x8fd3ff,MID.x,.02,MID.z,undefined,{transparent:true,opacity:.6})
    for(const [a,b,c,d] of [[X1,Z1,X2,Z1],[X2,Z1,X2,Z2],[X2,Z2,X1,Z2],[X1,Z2,X1,Z1]])art.line(a,b,c,d,.3,0x3fa7d6,.03)
    covers.forEach((c,i)=>{
      art.box(c.hx*2,1.45,c.hz*2,i%2?0xc98a4b:0x6c9a5b,c.x,.725,c.z)
      art.box(c.hx*2+.06,.1,c.hz*2+.06,0x7d5328,c.x,1.45,c.z)
    })
    for(const t of taps){
      art.cyl(.8,.9,.35,0xb9c6c9,t.x,.17,t.z)
      art.cyl(.62,.62,.04,0x4fc3ef,t.x,.37,t.z)
      art.cyl(.08,.08,1.2,0x9aa7ab,t.x,.9,t.z,undefined,10)
      art.ball(.16,0x4fc3ef,t.x,1.55,t.z)
      art.sign('接水',t.x,2.15,t.z,.6,'rgba(30,110,160,.9)')
    }
    // Drops of water, all drawn in one go.
    const MAX=500,dropGeometry=new T.SphereGeometry(.055,6,4),dropMaterial=new T.MeshBasicMaterial({color:0xbfeaff,transparent:true,opacity:.85})
    const drops=new T.InstancedMesh(dropGeometry,dropMaterial,MAX);drops.frustumCulled=false;S.group.add(drops)
    const pool=Array.from({length:MAX},()=>({life:0,p:new T.Vector3(),v:new T.Vector3()})),dummy=new T.Object3D()
    let next=0
    function emit(x,y,z,vx,vy,vz,life){const d=pool[next=(next+1)%MAX];d.p.set(x,y,z);d.v.set(vx,vy,vz);d.life=life}
    const balloons=[],balloonGeometry=new T.SphereGeometry(.22,16,12),balloonMaterial=art.mat(0xf4587a)
    const guns=new Map()
    // The ring under the pointer, pale red where the water cannot reach.
    const reticle=art.add(new T.RingGeometry(.28,.44,28).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0x9fe8ff,transparent:true,opacity:.95,depthTest:false}),0,0,0)
    reticle.renderOrder=5;reticle.visible=false
    S.actors.forEach(a=>{
      a.data.team=teams?(a.team??a.index%2):a.index
      Object.assign(a.data,{wet:0,tank:100,out:0,soaks:0,safe:1.5,cool:0,aim:0})
      const color=teams?teamColors[a.data.team]:a.color
      const gun=part(a.person.root,'water:gun:party:'+color,gunArt(color))
      gun.position.set(.09,1.2,-.4);gun.scale.setScalar(1.15);gun.castShadow=false
      guns.set(a.id,gun)
    })
    const enemy=(a,b)=>a!==b&&a.data.team!==b.data.team
    const up=b=>b.alive&&!(b.data.out>0)
    // The nearest enemy roughly where a player looks.
    function assist(a,yaw,cone){
      const f={x:-Math.sin(yaw),z:-Math.cos(yaw)}
      let best=null,score=cone
      for(const b of S.actors){
        if(!enemy(a,b)||!up(b))continue
        const dx=b.pos.x-a.pos.x,dz=b.pos.z-a.pos.z,d=Math.hypot(dx,dz)
        if(d>RANGE+1)continue
        const angle=Math.acos(Math.max(-1,Math.min(1,(dx*f.x+dz*f.z)/(d||1))))
        if(angle<score){score=angle;best=b}
      }
      return best
    }
    let mouse=false,clock=TIME,score=[0,0],splat=0,spray=0
    const canvas=document.querySelector('#scene')
    const down=e=>{if(e.pointerType==='mouse'&&e.button===0)mouse=true},release=()=>mouse=false
    canvas.addEventListener('pointerdown',down);window.addEventListener('pointerup',release);window.addEventListener('blur',release)
    const spawnAt=a=>{
      // As far from the enemies as possible.
      let best=starts[0],far=-1
      for(const s of starts){
        const d=Math.min(99,...S.actors.filter(b=>enemy(a,b)&&up(b)).map(b=>flat(s,b.pos)))+S.rng()*3
        if(d>far){far=d;best=s}
      }
      return {x:best.x,z:best.z,y:0,yaw:yawOf(MID.x-best.x,MID.z-best.z)}
    }
    function soak(victim,by){
      victim.data.out=3.2;victim.data.wet=0
      by.data.soaks++;by.score=by.data.soaks
      if(teams)score[by.data.team]++
      S.emit({e:'soaked',id:victim.id,by:by.id,score})
      const won=teams?score.findIndex(s=>s>=target):by.data.soaks>=target?by.data.team:-1
      if(won>=0)finish()
    }
    function wetten(victim,by,amount){
      if(!up(victim)||victim.data.safe>0)return
      victim.data.wet+=amount;victim.data.hitAt=S.time
      if(victim.data.wet>=100)soak(victim,by)
    }
    function finish(){
      let winners,note
      if(teams){
        const w=score[0]===score[1]?null:score[0]>score[1]?0:1
        winners=w==null?undefined:S.actors.filter(a=>a.data.team===w)
        note=`橙 ${score[0]} : ${score[1]} 蓝`
      }
      const rank=[...S.actors].sort((a,b)=>(winners?winners.includes(b)-winners.includes(a):0)||b.data.soaks-a.data.soaks)
      S.end(rank,{winners,note:note??`${rank[0].name} 淋透了 ${rank[0].data.soaks} 人`,rewards:teams&&!winners?Object.fromEntries(S.actors.map(a=>[a.id,40])):undefined})
    }
    const firing=a=>up(a)&&(a.flag&1)&&a.data.tank>0&&S.phase==='play'
    const G={
      rules:teams?`${mode==='1v1'?'单挑':'两两组队'}：先淋透对面 ${target} 次的一方赢。\n鼠标瞄准、按住喷水，要对准人才淋得到；箱子能挡水，水龙头旁边接水。`
        :`个人混战：谁先淋透别人 ${target} 次谁赢。\n鼠标瞄准、按住喷水，要对准人才淋得到；箱子能挡水，水龙头旁边接水。水球有溅射。`,
      // With a mouse the view is higher, so the whole square can be aimed at.
      camDist:S.touch?6.5:9.5,pitch:S.touch?.32:.72,
      spawn(i){
        // Team mates start along the same side of the square.
        const a=S.actors[i],k=S.actors.filter(b=>b.data.team===a.data.team).indexOf(a)
        const s=starts[teams?(k*2+a.data.team)%starts.length:i%starts.length]
        return {x:s.x,z:s.z,y:0,yaw:yawOf(MID.x-s.x,MID.z-s.z)}
      },
      floor:()=>0,
      collide(a){keepInRect(a.pos,X1,X2,Z1,Z2);if(a.pos.y<1.4)for(const c of covers)pushOutBox(a.pos,c)},
      noPunch:()=>true,
      friendly:(a,b)=>!enemy(a,b),
      speedOf:a=>a.flag&1?.78:1,
      press(a,id){
        if(id==='punch')return true
        if(id==='special'){
          if(S.phase!=='play')return true
          // With a mouse the balloon goes where the sight is, however far.
          const yaw=S.aim(),at=yaw!=null&&S.cursor()
          S.report(at?{balloon:1,yaw,d:Math.min(9,flat(a.pos,at))}:{balloon:1,yaw:-S.state.yaw})
          return true
        }
        return false
      },
      special(a,v){
        if(!v?.balloon||!up(a)||a.data.cool>0)return
        a.data.cool=7
        const aimed=Number.isFinite(v.d),yaw=Number.isFinite(v.yaw)?v.yaw:a.yaw,best=assist(a,yaw,aimed?.1:.5)
        const d=aimed?Math.max(1.5,Math.min(9,v.d)):best?Math.min(9,flat(a.pos,best.pos)):6
        const tx=best&&!aimed?best.pos.x:a.pos.x-Math.sin(yaw)*d,tz=best&&!aimed?best.pos.z:a.pos.z-Math.cos(yaw)*d
        a.yaw=yawOf(tx-a.pos.x,tz-a.pos.z)
        S.emit({e:'balloon',by:a.id,x:a.pos.x,z:a.pos.z,tx,tz,t:.35+d*.05})
      },
      input(a,intent){
        const firingNow=(S.held('punch')||mouse)&&up(a)&&a.data.tank>.5
        S.setFlag(firingNow?1:0)
        if(firingNow){
          // A mouse aims almost unaided; a thumb on the screen gets more help.
          const aimed=S.aim(),yaw=aimed??-S.state.yaw,best=assist(a,yaw,aimed!=null?.06:.26)
          intent.face=best?yawOf(best.pos.x-a.pos.x,best.pos.z-a.pos.z):yaw
        }
      },
      simulate(a,intent,dt){
        if(!(a.data.out>0))return false
        a.speed=0;a.move.set(0,0,0);a.down=Math.max(0,a.down-dt);return true
      },
      bot(a,dt){
        const intent={x:0,z:0,jump:false},d=a.data
        if(!up(a)){a.flag=0;return intent}
        d.think=(d.think??0)-dt
        if(d.think<=0){
          d.think=.3+S.rng()*.3
          const foes=S.actors.filter(b=>enemy(a,b)&&up(b))
          foes.sort((b,c)=>flat(a.pos,b.pos)+(sight(a.pos,b.pos)?0:5)-flat(a.pos,c.pos)-(sight(a.pos,c.pos)?0:5))
          d.foe=foes[0]?.id
          d.error=(S.rng()-.5)*.34/a.skill
          if(S.rng()<.35)d.side=-(d.side||1)
          d.side??=1
          if(d.tank<15)d.refill=true
          if(d.tank>85)d.refill=false
        }
        const foe=d.foe&&S.byId(d.foe)
        if(d.refill){
          const tap=flat(a.pos,taps[0])<flat(a.pos,taps[1])?taps[0]:taps[1],dx=tap.x-a.pos.x,dz=tap.z-a.pos.z,l=Math.hypot(dx,dz)
          if(l>1.3){intent.x=dx/l;intent.z=dz/l}
          a.flag=0
        }else if(foe){
          const dx=foe.pos.x-a.pos.x,dz=foe.pos.z-a.pos.z,l=Math.hypot(dx,dz)||1,see=sight(a.pos,foe.pos)
          const push=!see||l>7?1:l<4?-.8:0
          intent.x=dx/l*push+(-dz/l)*d.side*.6;intent.z=dz/l*push+dx/l*d.side*.6
          d.burst=(d.burst??0)+dt
          if(see&&S.time-(d.hitAt??-9)<.25&&S.rng()<dt*2.5*a.skill)intent.dash=yawOf(-dz*d.side,dx*d.side)
          const shooting=see&&l<9.2&&d.burst%1.6<1.05&&d.tank>1
          a.flag=shooting?1:0
          if(shooting)intent.face=yawOf(dx,dz)+d.error
          if(!see&&l<9&&d.cool<=0&&S.rng()<dt*.6)G.special(a,{balloon:1,yaw:yawOf(dx,dz)})
        }else a.flag=0
        // Slide past cover that is in the way.
        d.stuck=a.speed<.7&&(intent.x||intent.z)?(d.stuck??0)+dt:0
        if(d.stuck>.4){d.side=-(d.side||1);d.stuck=-.6}
        if(d.stuck<0){const x=intent.x;intent.x=-intent.z*d.side;intent.z=x*d.side}
        return intent
      },
      tick(dt){
        clock-=dt
        for(const a of S.actors){
          const d=a.data
          if(d.cool>0)d.cool-=dt
          if(d.safe>0)d.safe-=dt
          if(d.out>0){d.out-=dt;a.flag=0;if(d.out<=0){d.safe=1.6;d.tank=100;S.respawn(a,spawnAt(a))}continue}
          if(taps.some(t=>flat(a.pos,t)<1.7))d.tank=Math.min(100,d.tank+55*dt)
          if(S.time-(d.hitAt??-9)>2)d.wet=Math.max(0,d.wet-9*dt)
          if(!firing(a))continue
          d.tank=Math.max(0,d.tank-19*dt)
          const f=facing(a)
          for(const b of S.actors){
            if(!enemy(a,b)||!up(b))continue
            const dx=b.pos.x-a.pos.x,dz=b.pos.z-a.pos.z,l=Math.hypot(dx,dz)||1
            if(l>RANGE||Math.abs(b.pos.y-a.pos.y)>1.6)continue
            if(Math.acos(Math.max(-1,Math.min(1,(dx*f.x+dz*f.z)/l)))>Math.atan(.45/l)+.05||!sight(a.pos,b.pos))continue
            wetten(b,a,(teams?46:42)*dt)
          }
        }
        for(let i=balloons.length-1;i>=0;i--){
          const b=balloons[i]
          if(S.now<b.at)continue
          for(const v of S.actors){
            const by=S.byId(b.by),r=Math.hypot(v.pos.x-b.tx,v.pos.z-b.tz)
            if(by&&enemy(by,v)&&r<2.6)wetten(v,by,62*(1-r/3.4))
          }
          b.done=true
        }
        if(clock<=0&&S.phase!=='over')finish()
      },
      apply(ev,a){
        if(ev.e==='soaked'){
          const by=S.byId(ev.by);a.data.out=3.2;a.data.wet=0;a.down=a.downTotal=1.3;a.fallSide=1
          if(ev.score)score=ev.score
          if(!S.authority){by.data.soaks++;by.score=by.data.soaks}
          S.spark(a.pos.x,a.pos.y+1.6,a.pos.z,'淋透！')
          if(by.isSelf){S.shout('淋透了！',a.name,'good');S.chime(1319,.25,.1)}
          else if(a.isSelf){S.shout('你被淋透了',`${by.name} 干的 · 3 秒后回来`,'bad');S.chime(300,.3,.1,150)}
          else S.feed(`${by.name} 淋透了 ${a.name}`)
        }else if(ev.e==='spawn'){a.data.out=0;a.data.wet=0;a.data.tank=100;a.down=0}
        else if(ev.e==='balloon'){
          const mesh=new T.Mesh(balloonGeometry,balloonMaterial);mesh.position.set(ev.x,1.4,ev.z);mesh.receiveShadow=true;S.group.add(mesh)
          balloons.push({...ev,mesh,at:S.now+ev.t,from:S.now,done:false});S.chime(520,.12,.08,820)
        }
      },
      pack:()=>[S.actors.map(a=>[Math.round(a.data.wet),Math.round(a.data.tank),a.data.soaks,Math.round(a.data.out*10)/10]),score,Math.round(clock*10)/10],
      unpack([list,s,c]){
        list.forEach(([wet,tank,soaks,out],i)=>{const a=S.actors[i];a.data.wet=wet;a.data.soaks=soaks;a.data.out=out;a.score=soaks;a.data.tank=a.isSelf?Math.abs(a.data.tank-tank)>15?tank:a.data.tank:tank})
        score=s;clock=c
      },
      local(dt){
        // My own tank drains on my screen at once; the authority's figure wins.
        const me=S.self.data
        if(!S.authority&&S.phase==='play'){
          clock-=dt
          if(firing(S.self))me.tank=Math.max(0,me.tank-19*dt)
          else if(taps.some(t=>flat(S.self.pos,t)<1.7))me.tank=Math.min(100,me.tank+55*dt)
        }
      },
      hidden:a=>a.data.out>0&&a.down<=0,
      decorate(a){
        const gun=guns.get(a.id),out=a.data.out>0||a.down>0
        gun.visible=!out
        if(out)return
        gun.rotation.set(0,0,0)
        gunPose(a.person.avatar?.model||a.person.root.getObjectByName('CampusAvatar'),a.person.root,0)
      },
      render(dt){
        spray+=dt
        const make=spray>=.028;if(make)spray=0
        if(make)for(const a of S.actors){
          if(!firing(a))continue
          const f=facing(a),x=a.pos.x+f.x*.85,z=a.pos.z+f.z*.85,y=a.pos.y+1.22
          for(let k=0;k<2;k++)emit(x+f.x*k*.2,y,z+f.z*k*.2,f.x*15+(Math.random()-.5),1.1+(Math.random()-.5)*.8,f.z*15+(Math.random()-.5),.68)
        }
        if(S.self.flag&1){splat-=dt;if(splat<=0){splat=.12;S.chime(1500+Math.random()*700,.04,.018)}}
        for(let i=balloons.length-1;i>=0;i--){
          const b=balloons[i],u=Math.min(1,(S.now-b.from)/b.t)
          b.mesh.position.set(b.x+(b.tx-b.x)*u,1.4+Math.sin(u*Math.PI)*2.2-u*1.3,b.z+(b.tz-b.z)*u)
          if(u>=1&&(b.done||!S.authority)){
            for(let j=0;j<34;j++){const an=Math.random()*6.28,s=1+Math.random()*4;emit(b.tx,.2,b.tz,Math.cos(an)*s,2+Math.random()*3,Math.sin(an)*s,.7)}
            b.mesh.removeFromParent();balloons.splice(i,1);S.chime(180,.2,.09,90)
          }
        }
        let n=0
        for(const d of pool){
          if(d.life<=0)continue
          d.life-=dt;d.v.y-=9*dt;d.p.addScaledVector(d.v,dt)
          if(d.p.y<.03){d.life=0;continue}
          dummy.position.copy(d.p);dummy.updateMatrix();drops.setMatrixAt(n++,dummy.matrix)
        }
        drops.count=n;drops.instanceMatrix.needsUpdate=true
        const me=S.self.data
        const aim=S.self.alive&&!(me.out>0)&&S.phase!=='over'&&S.aim()!=null&&S.cursor()
        reticle.visible=!!aim
        if(aim){
          const from=S.self.pos,d=flat(from,aim),k=Math.min(1,RANGE/d)
          reticle.position.set(from.x+(aim.x-from.x)*k,.06,from.z+(aim.z-from.z)*k)
          reticle.material.color.setHex(d>RANGE?0xffa490:0x9fe8ff)
        }
        S.tint(Math.min(.55,me.wet/160))
        if(S.phase==='play'&&S.self.alive)S.meter(me.tank/100,0,0,innerWidth-42,innerHeight-132)
      },
      hud(){
        const me=S.self.data
        const info=me.out>0?`被淋透了，${Math.ceil(me.out)} 秒后回来`:me.tank<1?'没水了！去水龙头接水':teams?`橙 ${score[0]} : ${score[1]} 蓝（先到 ${target}）· 水量 ${Math.round(me.tank)}`:`先淋透 ${target} 人赢 · 水量 ${Math.round(me.tank)}${me.cool>0?` · 水球 ${Math.ceil(me.cool)}s`:''}`
        return {time:Math.max(0,clock),info,tag:a=>a.data.soaks+(a.data.wet>40?' 💧':'')}
      },
      dispose(){
        canvas.removeEventListener('pointerdown',down);window.removeEventListener('pointerup',release);window.removeEventListener('blur',release)
        for(const gun of guns.values())gun.removeFromParent()
        balloonGeometry.dispose();dropGeometry.dispose();dropMaterial.dispose();drops.dispose();reticle.material.dispose()
      }
    }
    return G
  }
}
