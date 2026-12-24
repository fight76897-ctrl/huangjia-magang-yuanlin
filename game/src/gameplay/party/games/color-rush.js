// Every 2 x 2 neighbourhood block contains all four symbols. The match seed
// fixes the whole schedule before bots consume any random numbers.
import * as T from 'three'
import {keepInRect,seeded,shuffle} from '../arena.js'
import {flat,yawOf} from '../stage.js'

const C={x:3,z:-345},N=8,SIZE=5,HALF=N*SIZE/2,ROUNDS=10,REST=1.45
const names=['红色三角','蓝色圆环','黄色星形','绿色方框']
const colors=['#d54a4a','#2467bd','#ffcb35','#168261']
const duration=n=>5.2-(n-1)*.4
const cells=Array.from({length:N*N},(_,i)=>({x:C.x+(i%N+.5)*SIZE-HALF,z:C.z+(Math.floor(i/N)+.5)*SIZE-HALF}))
const axis=x=>Math.max(0,Math.min(N-1,Math.floor((x+HALF)/SIZE)))
const cell=p=>axis(p.x-C.x)+N*axis(p.z-C.z)

function paint(ctx,i){
  ctx.fillStyle=colors[i];ctx.fillRect(0,0,256,256)
  ctx.strokeStyle='rgba(255,255,255,.48)';ctx.lineWidth=4;ctx.strokeRect(6,6,244,244)
  ctx.translate(128,128);ctx.lineJoin='round';ctx.lineWidth=17
  ctx.strokeStyle=ctx.fillStyle=i===2?'#493614':'#ffffff'
  if(i===3){ctx.strokeRect(-48,-48,96,96);return}
  ctx.beginPath()
  if(i===1){ctx.arc(0,0,52,0,Math.PI*2);ctx.stroke();return}
  const steps=i===2?10:3
  for(let j=0;j<steps;j++){
    const angle=Math.PI*2*j/steps,r=i===2&&j%2?32:72
    ctx.lineTo(Math.sin(angle)*r,-Math.cos(angle)*r)
  }
  ctx.closePath();ctx.fill()
}

function schedule(seed){
  const rng=seeded(seed),list=[]
  for(let n=0;n<ROUNDS;n++){
    const tiles=Array(N*N),previous=list.at(-1)?.target
    for(let row=0;row<N;row+=2)for(let col=0;col<N;col+=2){
      const choices=shuffle([0,1,2,3],rng)
      for(const [j,k] of [0,1,N,N+1].entries())tiles[row*N+col+k]=choices[j]
    }
    const targets=[0,1,2,3].filter(i=>i!==previous)
    list.push({tiles,target:targets[Math.floor(rng()*targets.length)]})
  }
  return list
}

export default {
  id:'colors',name:'彩格快跑',ref:'原创 · 广场变色赛',players:6,
  brief:'看颜色和图案，倒计时结束前赶到目标格。十轮越来越快，连续站对还有加分。',
  buttons:{punch:'推开',jump:'跳'},dash:'dodge',
  keys:'WASD 移动 · Shift 冲刺 · 空格 跳 · 左键或 R 推开对手 · H 俯瞰',
  create(S){
    const rounds=schedule(S.config.seed),{art}=S
    const geo=new T.PlaneGeometry(SIZE-.11,SIZE-.11).rotateX(-Math.PI/2)
    const boards=colors.map((_,i)=>{
      const map=art.canvasTexture(256,256,ctx=>paint(ctx,i))
      const mesh=new T.InstancedMesh(geo,new T.MeshBasicMaterial({map}),N*N/4)
      mesh.frustumCulled=false;S.group.add(mesh);return mesh
    })
    art.box(HALF*2+.18,.12,HALF*2+.18,0x16363c,C.x,-.01,C.z)
    const arrow=art.cone(.25,.72,0xfffaf2,0,0,0,undefined,4)
    const matrix=new T.Matrix4()
    let number=1,phase='run',until=duration(1),layout=rounds[0],lastSync=-1
    for(const a of S.actors)Object.assign(a.data,{streak:0,gain:0,total:0,stable:0,since:null})
    const safe=a=>layout.tiles[cell(a.pos)]===layout.target
    function lay(n){
      number=n;layout=rounds[n-1]
      const offsets=[0,0,0,0]
      cells.forEach(({x,z},i)=>{
        const type=layout.tiles[i]
        boards[type].setMatrixAt(offsets[type]++,matrix.makeTranslation(x,.061,z))
      })
      for(const b of boards)b.instanceMatrix.needsUpdate=true
    }
    lay(1)
    function nearest(a,avoid){
      let best,score=Infinity
      for(let i=0;i<cells.length;i++)if(layout.tiles[i]===layout.target){
        const p=cells[i],distance=flat(a.pos,p)
        const cost=distance+(avoid&&S.actors.some(b=>b!==a&&b.data.goal===p)?1.4:0)
        if(cost<score){score=cost;best=p}
      }
      return best
    }
    const pack=()=>[number,phase,until,S.time,S.actors.map(a=>[a.score,a.data.streak,a.data.gain,a.data.total,a.data.stable])]
    function unpack([n,p,end,t,rows]){
      if(n<number||n===number&&(phase==='result'&&p==='run'||t<lastSync))return false
      if(n!==number)lay(n)
      phase=p;until=end;lastSync=t
      rows.forEach(([score,streak,gain,total,stable],i)=>{
        const a=S.actors[i];a.score=score;Object.assign(a.data,{streak,gain,total,stable})
      })
      return true
    }
    const G={
      rules:'看颜色和图案，时间到时站对得 1 分。\n后半程一直站对加 1 分，连中第 3 轮起再加 1 分。\n共 10 轮，同分先看站对次数，再比站稳总时长。',
      bounds:{...C,halfX:HALF,halfZ:HALF,yaw:0},camDist:10.5,pitch:.75,
      floor:()=>.065,
      spawn(i,n){
        const angle=(i+.25)*2*Math.PI/n,x=Math.sin(angle)*11,z=Math.cos(angle)*11
        return {x:C.x+x,z:C.z+z,y:.065,yaw:yawOf(-x,-z)}
      },
      collide(a){keepInRect(a.pos,C.x-HALF+.36,C.x+HALF-.36,C.z-HALF+.36,C.z+HALF-.36)},
      protected:()=>phase==='result',
      start(){S.shout(names[layout.target],'第 1 轮','small')},
      simulate(a){
        if(phase!=='result')return false
        a.move.setScalar(0);a.push.setScalar(0);a.pos.y=.065;a.vy=a.jumpH=a.speed=a.stun=a.down=0
        a.dash=a.tackle=null;a.striking=false;a.ground=true;return true
      },
      punchForce:5.4,
      bot(a,dt){
        const d=a.data,intent={x:0,z:0,jump:false}
        if(phase!=='run')return intent
        if(d.round!==number){
          d.round=number;d.react=(.32+S.rng()*1.12)/a.skill;d.goal=null
        }
        if((d.react-=dt)>0)return intent
        if(!d.goal||flat(a.pos,d.goal)>8)d.goal=nearest(a,true)
        const x=d.goal.x-a.pos.x,z=d.goal.z-a.pos.z,l=Math.hypot(x,z)
        if(l>.68){
          const k=Math.min(.98,a.skill*.91)/l
          intent.x=x*k;intent.z=z*k
          if(!safe(a)&&l>3.3&&until-S.time<l/4+.4&&S.rng()<dt*1.8*a.skill)intent.dash=yawOf(x,z)
        }else if(until-S.time<1.15&&S.rng()<dt*1.6){
          const rival=S.actors.find(b=>b!==a&&flat(a.pos,b.pos)<1.6)
          if(rival){intent.face=yawOf(rival.pos.x-a.pos.x,rival.pos.z-a.pos.z);intent.punch=true}
        }
        return intent
      },
      tick(){
        if(phase==='run')for(const a of S.actors){
          if(!safe(a))a.data.since=null
          else a.data.since??=S.time
        }
        if(S.time<until)return
        if(phase==='run'){
          for(const a of S.actors){
            const d=a.data;d.gain=0;d.streak=safe(a)?d.streak+1:0
            if(d.streak){
              const early=d.since<=until-duration(number)/2
              d.gain=1+Number(early)+Number(d.streak>=3)
              d.total++;a.score+=d.gain
              d.stable+=Math.max(0,Math.round((until-d.since)*1000))
            }
            d.since=null
          }
          phase='result';until=S.time+REST
        }else if(number===ROUNDS){
          const order=(a,b)=>b.score-a.score||b.data.total-a.data.total||b.data.stable-a.data.stable
          const rank=[...S.actors].sort(order),winners=rank.filter(a=>!order(a,rank[0]))
          S.end(rank,{winners:winners.length>1?winners:undefined,note:`最高 ${rank[0].score} 分 · 站对 ${rank[0].data.total} 轮 · 站稳 ${(rank[0].data.stable/1000).toFixed(1)} 秒`})
          return
        }else{lay(number+1);phase='run';until=S.time+duration(number)}
        S.emit({e:'colorRound',state:pack()})
      },
      apply(ev){
        if(ev.e!=='colorRound'||!S.authority&&!unpack(ev.state))return
        if(phase==='result'){
          const d=S.self.data
          S.shout(d.gain?`站对 +${d.gain}`:'这轮没站对',names[layout.target],d.gain?'good':'bad')
        }else S.shout(names[layout.target],`第 ${number} 轮`,'small')
      },
      pack,unpack,
      render(){
        boards.forEach((mesh,i)=>mesh.material.color.setScalar(phase==='result'&&i!==layout.target ? .16 : 1))
        arrow.visible=phase==='run'&&S.phase==='play'&&!safe(S.self)
        if(arrow.visible){
          const p=S.self.pos,to=nearest(S.self,false),x=to.x-p.x,z=to.z-p.z,l=Math.hypot(x,z)||1
          arrow.position.set(p.x+x/l*2.5,.26,p.z+z/l*2.5);arrow.rotation.set(Math.PI/2,Math.atan2(x,z),0,'YXZ')
        }
      },
      hud(){
        const ok=phase==='result'?S.self.data.gain>0:safe(S.self),left=Math.max(0,until-S.time)
        return {time:Math.ceil(left),info:`${number}/${ROUNDS} · ${names[layout.target]} · ${ok?'安全':phase==='run'?'快换格':'未命中'}`,
          tag:a=>`${a.score} 分${phase==='result'&&a.data.gain?' (+'+a.data.gain+')':''}`}
      },
      dispose(){geo.dispose();for(const mesh of boards){mesh.material.dispose();mesh.dispose()}}
    }
    return G
  }
}
