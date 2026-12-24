// Four floors of hexagon tiles over the lake, each tile gone a moment after it
// is stepped on: Fall Guys' Hex-A-Gone.
import * as T from 'three'
import {waterLevel} from '../../../world/map/layout.js'
import {yawOf} from '../stage.js'

const C={x:70,z:-468},r=1,N=8,FALL=.6
const floors=[14.5,11,7.5,4].map(h=>waterLevel+h),colors=[0xf7c948,0x4fc3ef,0xef6f86,0x8fd16a]
const cells=[]
for(let q=-N;q<=N;q++)for(let s=Math.max(-N,-q-N);s<=Math.min(N,-q+N);s++)cells.push({q,s,x:C.x+Math.sqrt(3)*r*(q+s/2),z:C.z+1.5*r*s})
const lookup=new Map(cells.map((c,i)=>[c.q+','+c.s,i]))
// The tile under a point, by rounding in cube coordinates.
function cellAt(x,z){
  const px=x-C.x,pz=z-C.z,fq=(Math.sqrt(3)/3*px-pz/3)/r,fs=2/3*pz/r,ft=-fq-fs
  let q=Math.round(fq),s=Math.round(fs),t=Math.round(ft)
  const dq=Math.abs(q-fq),ds=Math.abs(s-fs),dt=Math.abs(t-ft)
  if(dq>ds&&dq>dt)q=-s-t;else if(ds>dt)s=-q-t
  return lookup.get(q+','+s)
}
const around=[[1,0],[-1,0],[0,1],[0,-1],[1,-1],[-1,1]]

export default {
  id:'hex',name:'六角地板',ref:'Fall Guys「Hex-A-Gone」',players:8,
  brief:'踩过的六角砖很快就掉，四层都踩空就掉进湖里。多跳少走，撑到最后。',
  buttons:{punch:'出拳',jump:'跳'},
  create(S){
    const art=S.art,state=floors.map(()=>cells.map(()=>({state:0,at:0}))),fresh=[]
    let remaining=floors.length*cells.length
    const geometry=new T.CylinderGeometry(r*.95,r*.9,.32,6)
    const dummy=new T.Object3D(),white=new T.Color(0xffffff),tint=new T.Color()
    const layers=floors.map((y,l)=>{
      const material=new T.MeshLambertMaterial({transparent:true})
      const mesh=new T.InstancedMesh(geometry,material,cells.length)
      mesh.frustumCulled=false
      cells.forEach((c,i)=>{
        dummy.position.set(c.x,y-.16,c.z);dummy.scale.setScalar(1);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix)
        mesh.setColorAt(i,tint.setHex(colors[l]).multiplyScalar(1-((c.q+c.s*2)%3+3)%3*.06))
      })
      S.group.add(mesh)
      return mesh
    })
    const tile=(l,i)=>state[l][i]
    const step=(l,i)=>{const t=tile(l,i);if(t.state===0){t.state=1;t.at=S.now;return true}return false}
    // Which floor somebody stands on right now.
    const layerOf=a=>floors.findIndex(y=>Math.abs(a.pos.y-y)<.12)
    const G={
      rules:'站过的砖过一会儿就掉，别停在原地。\n跳着走能少踩几块；掉到下一层还能继续，掉进湖里出局。\n出拳或 Shift 冲撞能把别人打下去，撞空会踉跄。',
      camDist:10.5,pitch:.78,camFloor:waterLevel+2,killY:waterLevel-.2,speedOf:()=>.85,
      spawn(i,n){
        const a=i/n*Math.PI*2,c=cells[cellAt(C.x+Math.cos(a)*9,C.z+Math.sin(a)*9)]
        return {x:c.x,z:c.z,y:floors[0],yaw:yawOf(-Math.cos(a),-Math.sin(a))}
      },
      floor(x,z,y){
        const i=cellAt(x,z);if(i==null)return null
        for(let l=0;l<floors.length;l++)if(floors[l]<=y+.35&&tile(l,i).state<2)return floors[l]
        return null
      },
      bot(a,dt){
        const intent={x:0,z:0,jump:false},d=a.data,l=layerOf(a)
        d.think=(d.think??0)-dt
        const here=cellAt(a.pos.x,a.pos.z)
        if(l>=0&&d.think<=0&&here!=null){
          d.think=.16+S.rng()*.22/a.skill
          const c=cells[here],options=[]
          for(const reach of [1,2])for(const [dq,ds] of around){
            const i=lookup.get((c.q+dq*reach)+','+(c.s+ds*reach))
            if(i==null||tile(l,i).state)continue
            const t=cells[i]
            const open=around.filter(([a,b])=>{const j=lookup.get((t.q+a)+','+(t.s+b));return j!=null&&!tile(l,j).state}).length
            options.push({i,reach,score:open-(reach-1)*1.6+S.rng()*2.4-Math.hypot(t.x-C.x,t.z-C.z)*.12})
          }
          options.sort((a,b)=>b.score-a.score)
          d.goal=options[0]??null
        }
        const g=d.goal&&cells[d.goal.i]
        if(g){
          const dx=g.x-a.pos.x,dz=g.z-a.pos.z,len=Math.hypot(dx,dz)||1
          if(len>.25){intent.x=dx/len*.82;intent.z=dz/len*.82}else d.think=0
          if(d.goal.reach>1&&a.ground&&len<3){intent.jump=true;d.goal.reach=1}
          // Hopping along leaves more floor behind for later.
          else if(a.ground&&len>.8&&S.rng()<dt*1.1*a.skill)intent.jump=true
        }
        if(S.rng()<dt*.25){
          const near=S.actors.find(b=>b!==a&&b.alive&&Math.hypot(b.pos.x-a.pos.x,b.pos.z-a.pos.z)<1.4&&Math.abs(b.pos.y-a.pos.y)<1)
          if(near){a.yaw=yawOf(near.pos.x-a.pos.x,near.pos.z-a.pos.z);intent.punch=true}
        }
        return intent
      },
      tick(){
        // Nobody's floor drops in the first moment.
        if(S.time>1.2)for(const a of S.alive()){
          if(a.jumpH>.05)continue
          const l=layerOf(a);if(l<0)continue
          const i=cellAt(a.pos.x,a.pos.z)
          if(i!=null&&step(l,i))fresh.push(l*1000+i)
        }
        if(fresh.length){S.emit({e:'tiles',k:fresh.splice(0)})}
        S.survive(1)
      },
      apply(ev){
        if(ev.e==='tiles')for(const k of ev.k)step(Math.floor(k/1000),k%1000)
      },
      fell(a){if(a.alive){S.emit({e:'splash',x:a.pos.x,z:a.pos.z});S.out(a,'掉进湖里了')}},
      render(){
        const target=S.self.alive?S.self:S.alive()[0]??S.self
        layers.forEach((mesh,l)=>{
          let moved=false,shaded=false
          cells.forEach((c,i)=>{
            const t=state[l][i]
            if(t.state===0||t.done)return
            const age=S.now-t.at
            if(t.state===1&&age>=FALL){t.state=2;remaining--}
            if(!t.lit){t.lit=true;mesh.setColorAt(i,white);shaded=true}
            const drop=Math.max(0,age-FALL)
            const shake=t.state===1?Math.sin(age*60)*.03:0
            dummy.position.set(c.x+shake,floors[l]-.16-drop*drop*9-(t.state===1?age*.08:0),c.z)
            dummy.scale.setScalar(drop>.4?0:1-drop);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);moved=true
            if(drop>.4)t.done=true
          })
          if(moved)mesh.instanceMatrix.needsUpdate=true
          if(shaded)mesh.instanceColor.needsUpdate=true
          // Floors above the player turn glassy, so they never hide the view.
          const opacity=target.pos.y<floors[l]-1.2?.28:1
          if(mesh.material.opacity!==opacity){mesh.material.opacity=opacity;mesh.material.depthWrite=opacity===1}
        })
        if(S.phase==='play'){
          const l=layerOf(S.self)
          if(S.self.alive&&l>=0&&S.self.ground){const i=cellAt(S.self.pos.x,S.self.pos.z);if(i!=null&&S.time>1.2&&!S.authority&&tile(l,i).state===0)step(l,i)}
        }
      },
      pack:()=>undefined,
      hud:()=>{
        const l=floors.findIndex(y=>S.self.pos.y>=y-.5)
        return {time:S.time,info:S.self.alive?`第 ${l<0?3:l+1} 层 · 还有 ${remaining} 块砖`:'看看谁能撑到最后',
          tag:a=>a.alive?'':'出局'}
      },
      dispose(){geometry.dispose();layers.forEach(m=>{m.material.dispose();m.dispose()})}
    }
    return G
  }
}
