import {outdoorNames,passerbyLine} from '../../narrative/dialogue/passers.js'

// A pooled crowd proxy changes owners. Follow the student, not the proxy or role.
const identity=p=>p?.student?.id!=null?p.student:p
const cycling=state=>state.mode==='bike'||state.mode==='scooter'||state.mode==='board'
const complaints=['哎，先看路呀！','慢一点，我差点没站稳！','刚才那一下，吓我一跳！']

export function createNpcReactions({state,now,wanted,notice}){
  const contacts=new WeakMap(),visits=new WeakMap(),roles=new Map(),watchers=new Map(),watchedUntil=new WeakMap()
  let lastHit=-Infinity,lastRemark=-Infinity,nextRide=0,remark=0
  const roomKey=()=>state.inside?`${state.inside.site?.id}:${state.inside.floor}:${state.inside.room}`:null
  function remembers(p){
    const record=contacts.get(identity(p))
    return !!record&&record.until>now()&&(!record.room||record.room===roomKey())
  }
  const busy=()=>state.quiet||state.activity||state.crowdFocus||state.paused||state.racing||state.aerial
  function hit(person,strike){
    if(!person||person.pursuer||strike?.punch||!strike?.other||!(strike.impactSpeed>0))return false
    const t=now(),who=identity(person)
    if(contacts.get(who)?.at===t)return false
    // Reused indoor hosts must not carry a different room's grievance.
    const room=person.root?.userData?.namedId?null:roomKey()
    contacts.set(who,{at:t,until:t+24,room});lastHit=t;watchers.delete(who)
    if(!busy()&&!wanted()&&t-lastRemark>=4){
      const name=person.profile?.name||outdoorNames[person.role]||'同学'
      notice?.(`${name}：“${complaints[remark++%complaints.length]}”`);lastRemark=t
    }
    return true
  }
  function line(name,original,person){
    if(remembers(person))return '刚刚撞到我的就是你吧？这回我可要站远一点。'
    const key=identity(person)??name,log=person?visits:roles,repeat=log.get(key)===name
    log.set(key,repeat?null:name)
    return passerbyLine(name,original,{hour:state.hour,raining:state.raining,riding:cycling(state),
      recent:now()-lastHit<12,wanted:wanted(),repeat})
  }
  // Riding keeps the dismount action. This optional call only produces a passing remark.
  function rideBy(walkers){
    const t=now()
    if(t<nextRide||busy()||!cycling(state)||state.inside||state.ride||state.fall||state.speed<1||wanted()||t-lastHit<12)return
    nextRide=t+.25
    for(const p of walkers){
      if(!p.root.visible||p.down||p.riding||p.visitor!=null||p.root.position.distanceToSquared(state.pos)>3.5**2)continue
      const name=outdoorNames[p.role]
      if(!name)continue
      notice?.(`${name}：“${passerbyLine(name,'',{riding:true})}”`);nextRide=t+18;break
    }
  }
  // Call after flight and traffic avoidance. The actor owns the final walkability test.
  function retreat(p,dt){
    if(!remembers(p)||busy()||p.down||p.flight||p.alarm||p.seated||p.seat||p.leaving||p.riding||!p.root.visible)return null
    const a=p.root.position,dx=a.x-state.pos.x,dz=a.z-state.pos.z,d=Math.hypot(dx,dz)
    if(d<.01||d>2.25||Math.abs(a.y-state.pos.y)>.7)return null
    const step=Math.min(Math.max(0,1.86-d),1.55*dt)
    return {x:a.x+dx*step/d,z:a.z+dz*step/d,step}
  }
  function watch(p){
    if(!wanted()){
      if(watchers.size)watchers.clear()
      return false
    }
    const who=identity(p),t=now(),at=p.root.position,d=at.distanceToSquared(state.pos)
    if(busy()||state.inside||state.swim||state.boat||state.deck||p.down||p.flight||p.alarm||p.leaving||
      p.seated||p.seat||p.riding||p.pursuer||p.queue||p.chat||p.returning||p.leader||!p.root.visible||
      d<4**2||d>13**2||Math.abs(at.y-state.pos.y)>.9||remembers(p)){
      watchers.delete(who);return false
    }
    for(const [k,end] of watchers)if(end<=t)watchers.delete(k)
    if(watchers.has(who))return true
    if(watchers.size>=4||t<(watchedUntil.get(who)??0))return false
    watchers.set(who,t+2.4);watchedUntil.set(who,t+8)
    return true
  }
  return {hit,line,rideBy,remembers,retreat,watch}
}
