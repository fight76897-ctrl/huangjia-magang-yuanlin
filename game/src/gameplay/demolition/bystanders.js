import {Box3,Group,MathUtils,Ray,Vector3} from 'three'
import {Capsule} from 'three/addons/math/Capsule.js'
import {npcStudent} from '../../actors/animation/npc-motion.js'
import {gaitPhase} from '../../actors/animation/avatar-gait.js'
import {nearRoutes,routes} from '../../actors/npc/crowds-routes.js'
import {standTall} from '../../actors/wardrobe/stature.js'
import {npcFlight} from '../../physics/impact/npc-flight.js'
import {canStep,civicObstacle,footprints,ground,insideBlock,walkable,wet} from '../../world/map/layout.js'
import {seeded} from '../../shared/utils/random.js'

const {clamp,damp,smoothstep}=MathUtils
const shirts=[0x3f7a86,0xf1ede0,0xd0503f,0xf0b550,0x7a9fd6,0x3a4b6b,0xc48a98,0x8fa779]
const pathIds=new Map(routes.map((path,i)=>[path,i+1]))
const turns=[0,.72,-.72,1.47,-1.47]
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)

// Only these local rigs belong to the round. The same route slot keeps its identity
// when the player crosses the campus and comes back, even if its rig was reused.
export function bystanders({scene,world,state,small,pursuit}){
  const group=new Group(),pool=[],gone=new Set(),limit=small?6:10,range=small?35:47
  // Recruitment appends to the same array. Patrols outside the round never enter it.
  const targets=[pursuit?.guards??[],pool]
  const probe=new Capsule(new Vector3(),new Vector3(),.31),ray=new Ray()
  const collision=world&&{capsuleIntersect:c=>world.capsuleIntersect(c)}
  const anchor=new Vector3(Infinity,0,0)
  let disposed=false
  group.name='DemolitionBystanders';scene.add(group)

  function open(x,z,y,self){
    if(wet(x,z)||civicObstacle(x,z,.32))return false
    for(const other of pool){
      if(other===self||!other.root.visible||other.down)continue
      const pos=other.root.position
      if((pos.x-x)**2+(pos.z-z)**2<(self?.68:3.2)**2)return false
    }
    probe.start.set(x,y+.36,z);probe.end.set(x,y+1.38,z)
    return !collision?.capsuleIntersect(probe)
  }

  function populate(){
    const focus=state.pos,first=dist(anchor,focus)>range,options=[]
    for(const p of pool)if(p.root.visible&&dist(p.root.position,focus)>range){
      p.root.visible=false;p.flight=null
    }
    const active=new Set(pool.filter(p=>p.root.visible).map(p=>p.id))
    anchor.copy(focus)
    if(active.size>=limit)return
    const yaw=state.yaw??0
    function offer(id,x,z,dx,dz,half,path){
      if(gone.has(id)||active.has(id))return
      const d=Math.hypot(x-focus.x,z-focus.z),ahead=(x-focus.x)*Math.sin(yaw)-(z-focus.z)*Math.cos(yaw)
      if(d>range-3||d<(first?5:ahead>0?21:13))return
      options.push({id,x,z,dx,dz,half,rank:d-.32*ahead+(path?path.foot?0:3:10)})
    }
    for(const path of nearRoutes(focus)){
      const n=Math.ceil(path.length/8),{dx,dz}=path
      for(let i=0;i<n;i++){
        const id=pathIds.get(path)*8+i,u=path.length*(i+.5)/n,offset=Math.sin(id*3.72)*Math.min(3,path.width*.32)
        offer(id,path.x+dx*u-dz*offset,path.z+dz*u+dx*offset,dx,dz,Math.min(10,u,path.length-u),path)
      }
    }
    // Large lawns and the centre of the track have no pedestrian road edges.
    for(let i=Math.round(focus.x/11)-2;i<=Math.round(focus.x/11)+2;i++){
      for(let j=Math.round(focus.z/11)-2;j<=Math.round(focus.z/11)+2;j++){
        const id=1000000+(i+150)*512+j+200,a=id*2.4
        offer(id,11*i+3*Math.sin(a),11*j+3*Math.cos(a),Math.cos(a),Math.sin(a),7)
      }
    }
    options.sort((a,b)=>a.rank-b.rank)
    for(const path of options){
      const {id,x,z,dx,dz}=path,y=ground(x,z)
      if(!walkable(x,z)||!open(x,z,y,null)||footprints.some(b=>!b.link&&insideBlock(b,x,z)))continue
      let p=pool.find(p=>!p.root.visible)
      if(!p){
        const skin=npcStudent();if(!skin)return
        p={skin,root:skin.root,base:new Vector3(),carry:-1,look:0}
        group.add(p.root);pool.push(p)
      }
      const random=seeded(id),style=Math.floor(random()*20000),sign=random()<.5?-1:1
      Object.assign(p,{id,style,path,sign,side:id%2?1:-1,tint:shirts[style%shirts.length],
        pace:1.1+random()*.55,posePhase:random()*6.28,speed:0,alarm:0,down:false,flight:null,
        nextThink:0,nextPose:0,dx:sign*dx,dz:sign*dz})
      const root=p.root
      root.name=`Bystander_${id}`;root.userData.actorId=id;root.visible=true
      root.position.set(x,y,z);root.rotation.set(0,Math.atan2(-p.dx,-p.dz),0)
      standTall(root,id,!!(style%2));p.base.copy(root.scale)
      active.add(id)
      if(active.size>=limit)break
    }
  }

  function flee(p,point){
    p.fromX=point.x;p.fromZ=point.z;p.alarm=3.2+(p.id%7)*.21;p.nextThink=0
  }
  function alarm(point){
    for(const p of pool)if(p.root.visible&&!p.down&&dist(p.root.position,point)<28)flee(p,point)
  }
  // Test only the current flight segment, up to the first solid obstruction.
  const body=new Box3(),contactPoint=new Vector3()
  function contact(line,limit){
    if(disposed)return Infinity
    let closest=Infinity
    for(const group of targets)for(const p of group){
      if(!p.root.visible||p.down)continue
      const {x,y,z}=p.root.position
      body.min.set(x-.36,y,z-.36);body.max.set(x+.36,y+1.77*p.root.scale.y,z+.36)
      if(body.containsPoint(line.origin))return 0
      if(!line.intersectBox(body,contactPoint))continue
      const distance=line.origin.distanceTo(contactPoint)
      if(distance<=limit&&distance<closest)closest=distance
    }
    return closest
  }
  function impact(point,power=1,obstacles=world){
    if(disposed)return
    const strength=clamp(power,1,3),radius=3.8+strength*1.15
    alarm(point)
    let rigs=0
    for(const group of targets)for(const p of group)if(p.flight?.parts.length>1)rigs++
    for(const group of targets)for(const p of group){
      if(!p.root.visible||p.down)continue
      const pos=p.root.position,dx=pos.x-point.x,dz=pos.z-point.z
      ray.origin.set(point.x,(point.y??ground(point.x,point.z))+.16,point.z)
      ray.direction.set(dx,pos.y+.85-ray.origin.y,dz)
      const d=ray.direction.length()
      if(d>radius)continue
      ray.direction.normalize()
      if(d>.4&&obstacles?.rayIntersect?.(ray)?.distance<d-.2)continue
      const near=!small&&rigs<2&&dist(state.flightPosition??state.pos,pos)<18,center=Math.hypot(dx,dz)<.01
      const seed=p.pursuer?p.seed:p.id,side=p.pursuer?(p.nav.sector<0?-1:1):p.side
      // The compact solver still samples the recorded impact and fall clips.
      const flight=npcFlight(p.root,obstacles===world?collision:obstacles,{mode:'car',impactSpeed:11+strength+3*(1-d/radius),
        dx:center?Math.cos(seed):dx,dz:center?Math.sin(seed):dz,range:near?0:Infinity,offset:side*.65})
      if(near)rigs++
      if(p.pursuer){pursuit.blast(p,flight);continue}
      p.flight=flight;p.down=true;p.alarm=p.speed=p.nextPose=0;gone.add(p.id)
    }
  }

  function walk(p,t,dt){
    const pos=p.root.position,path=p.path,player=state.pos,d=dist(pos,player)
    p.alarm=Math.max(0,p.alarm-dt)
    if(d<4.6)flee(p,player)
    if(t>=p.nextThink){
      p.nextThink=t+(small?.18:.12)+(p.id%5)*.008
      const x=pos.x-path.x,z=pos.z-path.z,along=x*path.dx+z*path.dz
      if(p.sign*along>path.half)p.sign*=-1
      const ahead=p.sign*path.half
      let dx=path.dx*ahead-x,dz=path.dz*ahead-z
      if(p.alarm){dx=pos.x-p.fromX;dz=pos.z-p.fromZ}
      const angle=Math.atan2(dz,dx)+(p.alarm?.14*p.side:0)
      p.dx=Math.cos(angle);p.dz=Math.sin(angle)
    }
    p.speed=damp(p.speed,p.alarm?4.2+p.id%4*.22:p.pace,9,dt)
    const step=p.speed*dt
    for(const turn of turns){
      const s=Math.sin(turn)*p.side,c=Math.cos(turn),dx=c*p.dx-s*p.dz,dz=s*p.dx+c*p.dz
      const x=pos.x+dx*step,z=pos.z+dz*step,y=ground(x,z)
      if(Math.hypot(x-player.x,z-player.z)<Math.min(d,2.75)||Math.abs(y-pos.y)>.25||
        !canStep(pos.x,pos.z,x,z)||!open(x,z,y,p))continue
      const delta=Math.atan2(-dx,-dz)-p.root.rotation.y
      p.root.rotation.y+=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-12*dt))
      pos.set(x,y,z);p.dx=dx;p.dz=dz
      p.posePhase+=gaitPhase(step/p.base.y,p.speed)
      return
    }
    p.speed=0;p.sign*=-1;p.side*=-1;p.nextThink=0
  }

  function update(t,dt){
    if(disposed)return
    dt=clamp(dt,0,.1)
    if(dist(anchor,state.pos)>8)populate()
    for(const p of pool){
      const {root,flight}=p
      if(!root.visible)continue
      p.range=dist(root.position,state.pos)
      if(flight){
        flight.update(dt)
        const rest=flight.landed==null?0:flight.elapsed-flight.landed
        if(rest>=.66){root.visible=false;p.flight=null;continue}
        root.scale.copy(p.base).multiplyScalar(1-smoothstep(rest,.12,.66))
        if(!flight.grounded)root.rotation.y+=dt*p.side*3.5
      }else if(p.range>range){root.visible=false;continue}
      else walk(p,t,dt)
      if(t<p.nextPose)continue
      p.nextPose=t+1/(p.down?30:p.range>20?12:small?20:30)
      p.skin.update(p,t,p.tint,small||p.range>8?1:0,root,ground)
    }
  }
  function reset(){
    gone.clear();anchor.x=Infinity
    for(const p of pool){p.root.visible=false;p.flight=null}
  }
  function dispose(){
    if(disposed)return
    disposed=true;reset();group.removeFromParent()
    // Geometry and wardrobe materials are shared. Only the skeleton palette is private.
    for(const p of pool)p.root.getObjectByName('FaceM').skeleton.dispose()
    pool.length=0;group.clear()
  }
  return {update,impact,alarm,contact,reset,dispose}
}
