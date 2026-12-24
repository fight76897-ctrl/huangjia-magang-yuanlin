// One continuous hexagonal deck over the lake. All tile ids refer to this deck.
import * as T from 'three'
import {waterLevel} from '../../../world/map/layout.js'
import {yawOf} from '../stage.js'

const C={x:98,z:-461},r=1,N=18,R=(Math.sqrt(3)*N+1)*r,TOP=waterLevel+2.6,FALL=.62
const cells=[],lookup=new Map(),around=[[1,0],[-1,0],[0,1],[0,-1],[1,-1],[-1,1]]
const key=(q,s)=>(q+N)*(2*N+1)+s+N
const index=(q,s)=>Math.max(Math.abs(q),Math.abs(s),Math.abs(q+s))>N?undefined:lookup.get(key(q,s))
for(let q=-N;q<=N;q++)for(let s=Math.max(-N,-q-N);s<=Math.min(N,-q+N);s++){
  lookup.set(key(q,s),cells.length)
  cells.push({q,s,x:C.x+Math.sqrt(3)*r*(q+s/2),z:C.z+1.5*r*s,ring:Math.max(Math.abs(q),Math.abs(s),Math.abs(q+s))})
}
for(const c of cells){
  c.near=around.map(([q,s])=>index(c.q+q,c.s+s)).filter(i=>i!=null)
  c.far=around.map(([q,s])=>index(c.q+2*q,c.s+2*s)).filter(i=>i!=null)
}
// Round all three cube coordinates, correcting the largest rounding error.
function cellAt(x,z){
  const px=x-C.x,pz=z-C.z,fq=(Math.sqrt(3)/3*px-pz/3)/r,fs=2/3*pz/r,ft=-fq-fs
  let q=Math.round(fq),s=Math.round(fs),t=Math.round(ft)
  const dq=Math.abs(q-fq),ds=Math.abs(s-fs),dt=Math.abs(t-ft)
  if(dq>ds&&dq>dt)q=-s-t;else if(ds>dt)s=-q-t
  return index(q,s)
}

export default {
  id:'hex',name:'六角地板',ref:'Fall Guys「Hex-A-Gone」',players:8,
  brief:'只有一层六角砖，踩过就会掉。跳过缺口，最后留在场上的人赢。',
  buttons:{punch:'出拳',jump:'跳'},
  create(S){
    const profile=[[0,-.16],[.9,-.16],[.964,-.08],[.964,.105],[.90,.16],[0,.16]]
    const geometry=new T.LatheGeometry(profile.map(([radius,height])=>new T.Vector2(r*radius,height)),6)
    const tinting=Array.from({length:geometry.attributes.position.count},(_,i)=>[.52,.58,.74,.84,1.12,1][i%profile.length])
    geometry.setAttribute('color',new T.Float32BufferAttribute(tinting.flatMap(c=>[c,c,c]),3))
    const material=new T.MeshLambertMaterial({vertexColors:true})
    const mesh=new T.InstancedMesh(geometry,material,cells.length)
    mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);S.group.add(mesh)
    const dummy=new T.Object3D(),white=new T.Color(0xffffff),tint=new T.Color()
    const colors=[0x48c8bc,0x53b0e5,0xf7c948,0xf09460]
    cells.forEach((c,i)=>{
      dummy.position.set(c.x,TOP-.16,c.z);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix)
      mesh.setColorAt(i,tint.setHex(colors[Math.floor(c.ring*colors.length/(N+1))]).multiplyScalar(1-((c.q+c.s*2)%3+3)%3*.06))
    })
    const state=new Uint8Array(cells.length),at=new Float64Array(cells.length),moving=new Set()
    const gone=new Uint32Array(Math.ceil(cells.length/32))
    let remaining=cells.length,nextSync=0
    const step=(i,t)=>{
      if(state[i]!==0)return
      state[i]=1;at[i]=t;moving.add(i)
      mesh.setColorAt(i,white);mesh.instanceColor.needsUpdate=true
    }
    const G={
      rules:'只有一层。踩过的砖会变白，随后掉落。\n跳过缺口，踩空或冲出边界立即出局。\n出拳和冲撞能干扰对手，最后留在场上的人赢。',
      bounds:{...C,radius:R},
      camDist:10.5,pitch:.78,camFloor:TOP,killY:TOP-.04,waterY:waterLevel,
      spawn(i,n){
        const a=i/n*Math.PI*2,d=R*(.18+n*.042),c=cells[cellAt(C.x+Math.cos(a)*d,C.z+Math.sin(a)*d)]
        return {x:c.x,z:c.z,y:TOP,yaw:yawOf(C.x-c.x,C.z-c.z)}
      },
      floor(x,z,y){
        if(y<TOP-.04)return null
        const i=cellAt(x,z)
        return i!=null&&state[i]<2?TOP:null
      },
      bot(a,dt){
        const intent={x:0,z:0,jump:false},d=a.data,here=cellAt(a.pos.x,a.pos.z)
        d.think=(d.think??0)-dt
        if(a.ground&&here!=null&&(d.think<=0||d.goal==null||state[d.goal])){
          d.think=.25+S.rng()*.16/a.skill
          const c=cells[here]
          let best=-Infinity
          d.goal=null
          for(const list of [c.near,c.far])for(const i of list){
            if(state[i])continue
            const next=cells[i],jump=list===c.far
            const open=next.near.reduce((n,j)=>n+Number(!state[j]),0)
            const busy=S.actors.some(b=>b!==a&&b.alive&&b.data.goal===i)
            const score=open+S.rng()*2.5-(jump?1.9:0)-(busy?3:0)-next.ring*.055
            if(score>best){best=score;d.goal=i;d.leap=jump}
          }
        }
        const goal=cells[d.goal]
        if(goal){
          const dx=goal.x-a.pos.x,dz=goal.z-a.pos.z,len=Math.hypot(dx,dz)
          if(len>.18){
            const pace=d.leap?1:.86
            intent.x=dx/len*pace;intent.z=dz/len*pace
          }else d.think=0
          if(a.ground&&(d.leap?len<3.6:len>.8&&S.rng()<dt*.75*a.skill))intent.jump=true
        }
        if(S.rng()<dt*.32){
          const near=S.actors.find(b=>b!==a&&b.alive&&Math.hypot(b.pos.x-a.pos.x,b.pos.z-a.pos.z)<1.5)
          if(near){intent.face=yawOf(near.pos.x-a.pos.x,near.pos.z-a.pos.z);intent.punch=true}
        }
        return intent
      },
      tick(){
        const fresh=[]
        if(S.time>1.2)for(const a of S.alive()){
          if(!a.ground||Math.abs(a.pos.y-TOP)>.05)continue
          const i=cellAt(a.pos.x,a.pos.z)
          if(i!=null&&!state[i])fresh.push(i)
        }
        if(fresh.length)S.emit({e:'tiles',k:fresh,t:S.time})
        S.survive(1)
      },
      apply(ev){if(ev.e==='tiles')for(const i of ev.k)step(i,ev.t)},
      fell(a){
        if(!a.alive||S.phase!=='play')return
        S.emit({e:'splash',x:a.pos.x,z:a.pos.z});S.out(a,'踩空了');S.survive(1)
      },
      render(){
        if(!moving.size)return
        for(const i of moving){
          const age=Math.max(0,S.time-at[i]),drop=Math.max(0,age-FALL),c=cells[i]
          if(state[i]===1&&age>=FALL){state[i]=2;remaining--;gone[i>>>5]|=1<<(i&31)}
          dummy.position.set(c.x+(drop?0:Math.sin(age*60)*.03),TOP-.16-drop*drop*9-Math.min(age,FALL)*.08,c.z)
          dummy.scale.setScalar(drop>.4?0:1-drop);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix)
          if(drop>.4)moving.delete(i)
        }
        mesh.instanceMatrix.needsUpdate=true
      },
      // Tile events are immediate. An occasional bit mask repairs a missed event.
      pack(){
        if(S.time<nextSync)return
        nextSync=S.time+1.5
        return Array.from(gone)
      },
      unpack(mask){
        mask.forEach((bits,k)=>{
          let missing=bits&~gone[k]
          while(missing){
            const bit=31-Math.clz32(missing)
            step(k*32+bit,S.time-FALL-.5);missing&=~(1<<bit)
          }
        })
      },
      hud:()=>({time:S.time,info:S.self.alive?`单层 · 剩余 ${remaining} 块砖`:'看看谁能撑到最后',tag:a=>a.alive?'':'出局'}),
      dispose(){geometry.dispose();material.dispose();mesh.dispose()}
    }
    return G
  }
}
