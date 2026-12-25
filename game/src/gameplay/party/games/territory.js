import * as T from 'three'
import {stadium,trackLocal,trackPoint} from '../../../world/map/layout.js'
import {yawOf} from '../stage.js'

const W=40,H=60,N=W*H,UNIT=1.4,X=W*UNIT/2,Z=H*UNIT/2,TIME=90
const {clamp}=T.MathUtils
const cell=(x,z)=>z*W+x,col=i=>i%W,row=i=>Math.floor(i/W)
function location(i){
  const [x,z]=trackPoint((col(i)+.5)*UNIT-X,(row(i)+.5)*UNIT-Z)
  return {x,z}
}
function indexAt(p){
  const [u,v]=trackLocal(p.x,p.z)
  return cell(clamp(Math.floor((u+X)/UNIT),0,W-1),clamp(Math.floor((v+Z)/UNIT),0,H-1))
}
const border=Array.from({length:N},(_,i)=>i).filter(i=>!col(i)||col(i)===W-1||!row(i)||row(i)===H-1)

// The host tracks all eight trails independently. The wire still uses a byte
// per tile: land in the low nibble, a single trail or crossing marker above.
const CROSS=9
function board(actors){
  const cells=new Uint8Array(N),trails=new Uint8Array(N),base=new Uint8Array(N),area=new Uint16Array(actors.length+1)
  const paths=actors.map(()=>[]),homes=[],paint=new Set(),pending=new Set()
  const before=new Uint8Array(N),after=new Uint8Array(N),queue=new Uint16Array(N)
  let revision=0,received=0,syncAt=0
  function change(i,value){
    const old=cells[i]
    if(old===value)return
    if(old&15)area[old&15]--
    if(value&15)area[value&15]++
    cells[i]=value;paint.add(i);pending.add(i)
  }
  for(const a of actors){
    const angle=2*Math.PI*a.index/actors.length,x=Math.round((W-1)/2+13*Math.sin(angle)),z=Math.round((H-1)/2+21*Math.cos(angle))
    const home=cell(x,z),owner=a.index+1
    homes.push(home);base[home]=owner
    for(let v=-2;v<=2;v++)for(let u=-2;u<=2;u++)change(cell(x+u,z+v),owner)
  }
  function trail(i,mask){
    trails[i]=mask
    const mark=mask&(mask-1)?CROSS:32-Math.clz32(mask)
    change(i,(cells[i]&15)|(mark<<4))
  }
  function clearLine(k){
    for(const i of paths[k])trail(i,trails[i]&~(1<<k))
    paths[k].length=0
  }
  // Flood from the perimeter twice. Only pockets newly sealed by this path change hands.
  function exterior(owner,marked,withLine){
    let head=0,tail=0
    marked.fill(0)
    function visit(i){
      if(marked[i]||(cells[i]&15)===owner||withLine&&(trails[i]&(1<<(owner-1))))return
      marked[i]=1;queue[tail++]=i
    }
    for(const i of border)visit(i)
    while(head<tail){
      const i=queue[head++]
      if(col(i))visit(i-1)
      if(col(i)<W-1)visit(i+1)
      if(i>=W)visit(i-W)
      if(i<N-W)visit(i+W)
    }
  }
  function close(k){
    const owner=k+1,old=area[owner]
    exterior(owner,before,false);exterior(owner,after,true)
    for(let i=0;i<N;i++)if(!base[i]&&((trails[i]&(1<<k))||before[i]&&!after[i]))change(i,(cells[i]&240)|owner)
    clearLine(k)
    return area[owner]-old
  }
  function enter(k,i){
    const bit=1<<k
    if((cells[i]&15)===k+1)return paths[k].length?close(k):0
    if(!(trails[i]&bit)){paths[k].push(i);trail(i,trails[i]|bit)}
    return 0
  }
  // Every crossed tile is visited, including on a diagonal or between remote snapshots.
  function sweep(k,from,to){
    let x=col(from),z=row(from),gain=0,ix=0,iz=0
    const dx=col(to)-x,dz=row(to)-z,nx=Math.abs(dx),nz=Math.abs(dz)
    while(ix<nx||iz<nz){
      if((2*ix+1)*nz<(2*iz+1)*nx){x+=Math.sign(dx);ix++}
      else{z+=Math.sign(dz);iz++}
      gain+=enter(k,cell(x,z))
    }
    return gain
  }
  // A patch costs three bytes per changed cell. Full frames use row-major runs or
  // a bounded 2,400-byte raw bitmap. A missed patch heals at the next full frame.
  function pack(time,force=false){
    const full=force||time>=syncAt||pending.size*3>=N
    if(!full&&!pending.size)return
    let bytes=[],mode=0
    if(full){
      syncAt=time+2;mode=1
      for(let i=0;i<N;){
        let n=1
        while(i+n<N&&n<256&&cells[i+n]===cells[i])n++
        bytes.push(n-1,cells[i]);i+=n
      }
      if(bytes.length>=N){bytes=cells;mode=2}
    }else for(const i of pending)bytes.push(i>>>8,i&255,cells[i])
    pending.clear()
    return [++revision,mode,btoa(String.fromCharCode(...bytes))]
  }
  function unpack([seq,mode,payload]){
    if(seq<=received||!mode&&seq!==received+1)return
    const bytes=atob(payload)
    if(!mode){
      for(let j=0;j<bytes.length;j+=3)change(bytes.charCodeAt(j)*256+bytes.charCodeAt(j+1),bytes.charCodeAt(j+2))
    }else if(mode===1){
      let i=0
      for(let j=0;j<bytes.length;j+=2)for(let n=bytes.charCodeAt(j)+1;n>0;n--)change(i++,bytes.charCodeAt(j+1))
    }else for(let i=0;i<N;i++)change(i,bytes.charCodeAt(i))
    pending.clear();received=seq
  }
  return {cells,area,paths,homes,paint,sweep,pack,unpack}
}

// One batched floor and one batch of high-contrast diamonds for live traces.
function surface(S,map){
  const {art,group,actors}=S,colors=[new T.Color(0x286959),...actors.map(a=>new T.Color(a.color))]
  const plane=new T.PlaneGeometry(UNIT-.04,UNIT-.04).rotateX(-Math.PI/2)
  const tile=new T.InstancedMesh(plane,new T.MeshBasicMaterial(),N)
  const mark=new T.RingGeometry(.27,.52,4).rotateX(-Math.PI/2)
  const line=new T.InstancedMesh(mark,new T.MeshBasicMaterial({color:0xfffce6}),N)
  const dummy=new T.Object3D(),tint=new T.Color(),positions=Array.from({length:N},(_,i)=>location(i))
  const crossing=new T.Color(0x372865),shared=new T.Color(0xffcb5d),plain=new T.Color(0xffffff)
  group.add(tile,line);line.count=0;line.frustumCulled=false;line.instanceMatrix.setUsage(T.DynamicDrawUsage)
  for(const [i,p] of positions.entries()){
    dummy.position.set(p.x,.045,p.z);dummy.rotation.y=-stadium.yaw;dummy.updateMatrix()
    tile.setMatrixAt(i,dummy.matrix);tile.setColorAt(i,colors[0]);map.paint.add(i)
  }
  tile.instanceColor.setUsage(T.DynamicDrawUsage)
  const rings=actors.map(a=>{
    const p=positions[map.homes[a.index]]
    art.disc(1.04,0xfff7cd,p.x,.084,p.z,undefined,undefined,.92)
    art.disc(.68,a.color,p.x,.085,p.z)
    return art.disc(.72,0xfff7cd,0,.11,0,undefined,undefined,.6)
  })
  for(const s of [-1,1]){
    art.line(...trackPoint(-X,Z*s),...trackPoint(X,Z*s),.23,0xffe9a3,.08)
    art.line(...trackPoint(X*s,-Z),...trackPoint(X*s,Z),.23,0xffe9a3,.08)
  }
  return {
    render(){
      actors.forEach(a=>rings[a.index].position.set(a.pos.x,.11,a.pos.z))
      if(!map.paint.size)return
      for(const i of map.paint){
        const value=map.cells[i],owner=value&15,trace=value>>4
        if(trace===CROSS)tint.copy(crossing)
        else tint.copy(colors[trace||owner]).multiplyScalar(trace?.76:owner?1:((col(i)+row(i))%2?.92:1))
        tile.setColorAt(i,tint)
      }
      let count=0
      for(let i=0;i<N;i++)if(map.cells[i]>>4){
        const p=positions[i],cross=map.cells[i]>>4===CROSS
        dummy.rotation.y=-stadium.yaw+(cross?Math.PI/4:0)
        dummy.position.set(p.x,.075,p.z);dummy.updateMatrix();line.setColorAt(count,cross?shared:plain);line.setMatrixAt(count++,dummy.matrix)
      }
      if(count)line.instanceColor.needsUpdate=true
      line.count=count;line.instanceMatrix.needsUpdate=true;tile.instanceColor.needsUpdate=true;map.paint.clear()
    },
    dispose(){for(const mesh of [tile,line]){mesh.geometry.dispose();mesh.material.dispose();mesh.dispose()}}
  }
}

// Prefer open turf and large loops over chasing another player's line.
function route(S,map,k,here){
  const x=col(here),z=row(here),own=k+1
  let best=-Infinity,plan
  for(let j=0;j<12;j++){
    const u=clamp(x+(S.rng()<.5?-1:1)*(3+Math.floor(S.rng()*7)),0,W-1)
    const v=clamp(z+(S.rng()<.5?-1:1)*(3+Math.floor(S.rng()*7)),0,H-1)
    // Prefer the centre early, then keep expanding from a captured edge.
    let score=S.rng()*10-1.35*Math.hypot(u-W/2,v-H/2)
    for(let i=Math.min(x,u);i<=Math.max(x,u);i++)for(let h=Math.min(z,v);h<=Math.max(z,v);h++){
      const owner=map.cells[cell(i,h)]&15
      score+=owner===own?-.4:owner?1.35:1
    }
    if(u!==x&&v!==z&&score>best){
      best=score;plan=[cell(u,z),cell(u,v),cell(x,v),here]
      if(S.rng()<.5)plan=[plan[2],plan[1],plan[0],here]
    }
  }
  if(!plan)return [map.homes[k]]
  plan.push(plan[1])
  return plan
}

export default {
  id:'territory',name:'画地为牢',ref:'原创 · 校园圈地',players:6,dash:'dodge',
  brief:'跑出自己的颜色，绕一圈回来收地。路线交叉也能接着画，90 秒后比面积。',
  buttons:{punch:'推开',jump:'跳'},
  create(S){
    const map=board(S.actors),view=surface(S,map),home=a=>location(map.homes[a.index])
    const spawn=a=>{const p=home(a);return {...p,y:0,yaw:yawOf(stadium.x-p.x,stadium.z-p.z)}}
    const ranking=()=>[...S.actors].sort((a,b)=>b.score-a.score||a.index-b.index)
    const updateScores=()=>{for(const a of S.actors)a.score=map.area[a.index+1]}
    function reset(a){a.data.last=map.homes[a.index];a.data.plan=[]}
    S.actors.forEach(reset);updateScores()
    const unpack=data=>{map.unpack(data);updateScores()}
    return {
      bounds:{x:stadium.x,z:stadium.z,halfX:X,halfZ:Z,yaw:stadium.yaw},camDist:13,pitch:.72,
      rules:'离开领地后沿途画线，回到自己的颜色就能占下围住的区域。\n路线交叉时双方都能接着画，金色方框标出交叉点。每人保留起点格。90 秒后占地最多的人胜。',
      spawn:(i,n,a)=>spawn(a),floor:()=>0,
      collide(a){
        const [u,v]=trackLocal(a.pos.x,a.pos.z)
        const [x,z]=trackPoint(clamp(u,.4-X,X-.4),clamp(v,.4-Z,Z-.4))
        a.pos.x=x;a.pos.z=z
      },
      bot(a){
        const d=a.data,k=a.index,here=indexAt(a.pos),line=map.paths[k]
        if(d.plan[0]===here)d.plan.shift()
        if(!d.plan.length)d.plan=line.length?[map.homes[k]]:route(S,map,k,here)
        const p=location(d.plan[0]),dx=p.x-a.pos.x,dz=p.z-a.pos.z,len=Math.max(.2,Math.hypot(dx,dz))
        const intent={x:dx/len,z:dz/len}
        if(line.length>15&&len>5&&S.rng()<.04)intent.dash=yawOf(dx,dz)
        return intent
      },
      tick(){
        for(const a of S.actors){
          const d=a.data,i=indexAt(a.pos)
          if(i===d.last)continue
          const gain=map.sweep(a.index,d.last,i)
          d.last=i
          if(gain>=4)S.emit({e:'parcel',id:a.id,gain})
        }
        updateScores()
        if(S.time>=TIME){
          const rank=ranking(),winners=rank.filter(a=>a.score===rank[0].score)
          S.emit({e:'territoryFinal',data:map.pack(S.time,true)})
          S.end(rank,{winners,note:`${winners.length>1?'并列第一':rank[0].name} · ${rank[0].score} 格`})
        }
      },
      apply(ev,a){
        if(ev.e==='territoryFinal'&&!S.authority)unpack(ev.data)
        if(ev.e==='parcel'&&a.isSelf)S.shout(`占下 ${ev.gain} 格`,'','good')
      },
      pack:()=>map.pack(S.time),unpack,render:view.render,dispose:view.dispose,
      hud(){
        const me=S.self,order=ranking(),open=(map.cells[indexAt(me.pos)]&15)!==me.index+1
        return {time:TIME-S.time,order,tag:a=>`${a.score}格`,
          info:`第 ${order.indexOf(me)+1} 名 · ${Math.round(me.score*UNIT*UNIT)} 平方米 · ${open?'连线中':'领地内'}`}
      }
    }
  }
}
