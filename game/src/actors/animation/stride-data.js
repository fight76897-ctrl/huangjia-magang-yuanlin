import {Quaternion,Vector3} from 'three'
import {soleOffset} from '../../vehicles/bicycle/cycling.js'

const {sin,cos,atan2,hypot,min,max,floor,PI}=Math
// The bottom tread is inset 3 mm from the bevel on SolesM and SolesF.
export const heelPad=.085,toePad=-.195
// Toe hinge of the shoe, above the sole. The heel lifts around it while the
// toes stay flat, and only then does the shoe roll on over its tip.
export const hinge={y:.046,z:-.108},bendLimit=.72
export const bendFor=pitch=>pitch<0?min(bendLimit,-pitch):0
// Recorded gaits by the direction in which the body travels, (right, forward).
const gaits={
  'Slow Walk':[0,1],Walk:[0,1],'Fast Walk':[0,1],Jog:[0,1],Run:[0,1],Sprint:[0,1],
  Backward:[0,-1],'Strafe Left':[-1,0],'Strafe Right':[1,0]
}

// The sole is a rocker: flat in the middle, with a rounded heel and toe cap.
const heelArc={r:.038,z:.0534},toeArc={r:.1376,z:-.1253}

// Ankle above and behind the flat footprint while the shoe is pitched and
// rolls over the ground without slipping. Positive pitch lifts the toes.
export function rollOver(pitch,out){
  if(pitch>=0){
    const {r,z}=heelArc,a=soleOffset-r
    out.y=r+a*cos(pitch)+z*sin(pitch)
    out.z=z+r*pitch+a*sin(pitch)-z*cos(pitch)
    return out
  }
  const heel=-pitch,tip=heel-bendFor(pitch),{r,z}=toeArc,a=hinge.y-r,b=hinge.z-z
  out.y=r+a*cos(tip)+b*sin(tip)+(soleOffset-hinge.y)*cos(heel)-hinge.z*sin(heel)
  out.z=z-r*tip-a*sin(tip)+b*cos(tip)-(soleOffset-hinge.y)*sin(heel)-hinge.z*cos(heel)
  return out
}

const hip=new Vector3(),step=new Vector3(),turn=new Quaternion(),ahead=new Vector3(),pad={y:0,z:0}
// Where the shoe stands in the pose that the joints hold now: the footprint it
// would leave (x,z), its clearance, pitch and heading, in model space.
export function readFoot(pelvis,{leg,knee,ankle,flat},out){
  turn.copy(pelvis.quaternion)
  hip.copy(leg.position).applyQuaternion(turn).add(pelvis.position)
  turn.multiply(leg.quaternion);hip.add(step.copy(knee.position).applyQuaternion(turn))
  turn.multiply(knee.quaternion);hip.add(step.copy(ankle.position).applyQuaternion(turn))
  turn.multiply(ankle.quaternion).multiply(flat)
  ahead.set(0,0,-1).applyQuaternion(turn)
  out.pitch=atan2(ahead.y,hypot(ahead.x,ahead.z))
  // Past vertical the heading is undefined, so fade to straight ahead.
  const level=min(1,max(0,(hypot(ahead.x,ahead.z)-.34)/.3))
  out.yaw=atan2(-ahead.x,-ahead.z)*level
  rollOver(out.pitch,pad)
  out.x=hip.x-pad.z*sin(out.yaw);out.z=hip.z-pad.z*cos(out.yaw)
  out.h=hip.y-pad.y;out.ankle=hip.y;out.ax=hip.x;out.az=hip.z
  return out
}

// Lowest part of a shoe whose toe bends as far as the ground asks.
function clearance(ankle,pitch){
  if(pitch>=0)return ankle-rollOver(pitch,pad).y
  return ankle+(hinge.y-soleOffset)*cos(pitch)-hinge.z*sin(pitch)-hinge.y
}
const median=list=>list.sort((a,b)=>a-b)[floor(list.length/2)]
const samples=96

function jointsOf(scene){
  const at=name=>scene.getObjectByName(name),pelvis=at('Pelvis')
  const feet=['L','R'].map(k=>{
    const ankle=at(k+'Ankle')
    return {leg:at(k+'Thigh'),knee:at(k+'Shin'),ankle,flat:ankle.getWorldQuaternion(new Quaternion()).invert()}
  })
  return {pelvis,feet,joints:[pelvis,...feet.flatMap(f=>[f.leg,f.knee,f.ankle])]}
}

// Recorded strides differ in length and in how long each shoe stays down.
// Measure both once, so that any take can be matched to the speed of the root.
export function measureStrides(scene,clips){
  const {pelvis,feet,joints}=jointsOf(scene),table=new Map()
  const saved=joints.map(b=>[b,b.position.clone(),b.quaternion.clone()])
  for(const clip of clips){
    const tracks=[]
    for(const track of clip.tracks){
      const [bone,key]=track.name.split('.'),joint=joints.find(b=>b.name===bone)
      if(joint&&(key==='quaternion'||joint===pelvis&&key==='position'))tracks.push([joint[key],track.createInterpolant()])
    }
    const paths=feet.map(()=>[]),gait=gaits[clip.name]
    for(let i=0;i<samples;i++){
      for(const [target,sampler] of tracks)target.fromArray(sampler.evaluate(clip.duration*i/samples))
      feet.forEach((f,j)=>{
        const p=readFoot(pelvis,f,{})
        p.low=clearance(p.ankle,p.pitch);paths[j].push(p)
      })
    }
    const mean=(path,key)=>path.reduce((s,p)=>s+p[key],0)/samples
    const entry={duration:clip.duration,length:0,dir:gait??null,feet:paths.map(path=>({x:mean(path,'x'),z:mean(path,'z'),on:0,down:1,floor:0}))}
    table.set(clip.name,entry)
    if(!gait)continue
    const [right,forward]=gait,n=samples
    paths.forEach((path,j)=>{
      const at=i=>path[(i%n+n)%n],along=i=>right*at(i).x-forward*at(i).z   // ahead of the body
      const slip=i=>along(i-1)-along(i+1)
      const lowest=min(...path.map(p=>p.low))
      const level=median(path.filter(p=>p.low<lowest+.022).map(p=>p.low))
      const pace=median(path.map((p,i)=>p.low<level+.012?slip(i):null).filter(v=>v!==null))
      // The heel meets the ground sharply. The toe leaves it more gently.
      const loaded=path.map((p,i)=>p.low<level+(p.pitch>0||slip(i-6)<0?.011:.020)&&slip(i)>.4*pace)
      let best=0,start=0
      for(let i=0;i<n;i++){
        if(!loaded[i]||loaded[(i+n-1)%n])continue
        let count=1
        while(count<n&&loaded[(i+count)%n])count++
        if(count>best){best=count;start=i}
      }
      const a=start+Math.round(best*.22),b=start+best-1-Math.round(best*.22)
      const foot=entry.feet[j],core=Array.from({length:b-a+1},(_,i)=>at(a+i))
      foot.on=start/n;foot.down=(best-1)/n;foot.floor=level
      // Warp a stride about the place where the shoe carries the body.
      foot.x=core.reduce((s,p)=>s+p.x,0)/core.length
      foot.z=core.reduce((s,p)=>s+p.z,0)/core.length
      entry.length+=(along(a)-along(b))*n/(b-a)/2
    })
  }
  for(const [b,p,q] of saved){b.position.copy(p);b.quaternion.copy(q)}
  return table
}

const wrap=v=>v-Math.round(v)
// Match a mix of recorded gaits to the stride that the root needs now. A walk
// takes longer or shorter steps. A run keeps the reach of its legs: it spends
// less time on the ground and more in the air, so the clock is bent instead.
export function matchStride(table,takes,stride,out={}){
  let total=0,right=0,forward=0,on=0,down=0
  for(const [name,w] of takes){
    const s=table.get(name)
    if(!w||!s?.dir)continue
    const [l,r]=s.feet
    total+=w;right+=w*s.length*s.dir[0];forward+=w*s.length*s.dir[1]
    on+=w*(wrap(l.on-.5)+wrap(r.on))/2;down+=w*(l.down+r.down)/2
  }
  out.shift=out.bend=0;out.warp=1;out.stance=0
  if(!total)return out
  on/=total;down/=total
  const ratio=min(2,max(.3,stride*total/max(.3,hypot(right,forward)))),flight=min(1,max(0,(.47-down)/.09))
  const tempo=ratio**(flight*(ratio>1?.92:.45)),stance=min(.47,down/tempo)
  out.stance=on+stance/2
  out.bend=min(.86,max(-.6,(down-stance)*2*PI/sin(2*PI*stance)))*(flight>0)
  out.shift=out.bend*sin(2*PI*stance)/(4*PI)
  out.warp=ratio/tempo
  return out
}
// Both arguments count strides. The bent clock runs in step with the real one.
export const takeTime=(m,stride)=>stride+m.shift+m.bend*sin(4*PI*(stride-m.stance))/(4*PI)

// Combine the takes that are playing, in proportion to their weight.
export function blendStrides(table,active,out){
  let total=0,moving=0,right=0,forward=0
  const feet=out.feet??=[{},{}]
  for(const f of feet)f.x=f.z=f.on=f.down=f.floor=0
  for(const action of active){
    const s=table.get(action.getClip().name),w=action.getEffectiveWeight()
    if(!s||!w)continue
    total+=w
    s.feet.forEach((f,j)=>{feet[j].x+=w*f.x;feet[j].z+=w*f.z})
    if(!s.dir)continue
    moving+=w;right+=w*s.length*s.dir[0];forward+=w*s.length*s.dir[1]
    s.feet.forEach((f,j)=>{feet[j].floor+=w*f.floor;feet[j].on+=w*wrap(f.on-(j?0:.5));feet[j].down+=w*f.down})
  }
  out.moving=moving
  feet.forEach((f,j)=>{
    if(total){f.x/=total;f.z/=total;f.floor/=total}
    if(moving){f.on=f.on/moving+(j?0:.5);f.down/=moving}
  })
  const norm=hypot(right,forward)||1
  out.right=right/norm;out.forward=forward/norm
  return out
}
