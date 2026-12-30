import * as T from 'three'
import {ambientPerson} from './named-actors.js'
import {gaitPhase} from '../animation/avatar-gait.js'
import {ground,canStep} from '../../world/map/layout.js'
import {footprint} from '../../shared/utils/placement.js'
import {enableImpact,advanceImpact} from '../../physics/impact/resident-impact.js'
import {vehicleThreat,dash,alertness} from './evade.js'
import {torch} from './torch.js'

// Fictional posts and foot patrols for the game, independent of map survey data.
export const posts=[{x:12.6,z:17.1,name:'北门值勤岗',route:[[8.9,19],[8.9,38]]},
  {x:403,z:-335.5,name:'生活区值勤岗',route:[[404,-330],[436,-330]]}]
export const patrolRoutes=[...posts.map(p=>p.route),[[34,-420],[34,-457]]]
export const postView=i=>({x:posts[i].x,z:posts[i].z+4,yaw:0,name:posts[i].name})

function gateBooth(k){
  const {box,cyl}=k,frame=0x28373d,glass=0x3e6266,edge=0x697677
  box(0x373e41,0,2.734,0,3.21,.41,2.77)
  box(0x7a8280,0,2.958,0,3.29,.072,2.85)
  box(frame,0,2.513,0,3.29,.076,2.85)
  for(let i=-13;i<=13;i++)box(0x50595a,i*.108,2.743,1.392,.026,.249,.016)
  for(const s of [-1,1]){
    box(frame,s*1.237,.613,0,.092,.955,2.08)
    box(0x4e5b60,s*1.291,.619,0,.031,.786,1.921)
    box(glass,s*1.203,1.798,0,.046,1.203,1.93)
    for(const z of [-.8,-.3,.3,.8])box(edge,s*1.238,1.755,z,.034,1.293,.046)
    box(frame,0,.607,s*1.056,2.49,.947,.084)
    box(0x465157,-.467,.624,s*1.107,1.413,.746,.018)
    box(0x8a9997,-.45,1.078,s*1.16,1.691,.057,.286)
  }
  box(frame,-.418,1.827,1.067,.045,1.41,.074)
  box(0x27434b,-.464,1.788,1.026,1.413,.047,.036)
  box(0x13518a,-1.043,1.73,1.097,.249,1.126,.048)
  for(const y of [1.42,1.61,1.8,1.99])box(0xf2ece0,-1.043,y,1.128,.136,.094,.015)
  box(0xbbc3bc,.692,1.34,1.128,.157,.048,.051)
  box(0xbabfb7,.73,3.188,-.33,.85,.41,.52)
  cyl(0x364040,.637,3.187,-.057,.161,.05,[Math.PI/2,0,0])
  for(let j=-2;j<=2;j++)box(0x798785,.635,3.19+j*.042,-.023,.212,.012,.015)
}

export function guardPosts(k){
  for(const {x,z,name} of posts){
    if(footprint(x,z+.9,3.5,4.95,0,.04))throw Error('Invalid post apron: '+name)
    k.local(x,z,1,1,1,()=>{
    const {box,sign,wall}=k
    box(0xb7b6ac,0,-.06,.87,3.47,.13,4.83)
    for(let i=-3;i<=3;i++)box(0x888f8b,i*.49,.009,2.15,.012,.008,2.21)
    for(const side of [-1,1])box(0xf8ce67,side*1.45,.011,2.08,.068,.008,2.21)
    k.building?.('annex:post'+x)
    box(0x8b9695,0,.085,0,2.72,.17,2.29)
    box(0xeee7ce,0,.58,0,2.45,.98,2.04)
    box(0x25445a,0,.83,0,2.48,.21,2.07)
    box(0x416676,0,1.72,0,2.38,1.33,1.98)
    for(const s of [-1,1]){
      for(const a of [-1,0,1])box(0x274348,a*1.17,1.75,s, .098,1.47,.08)
      box(0xf4cb82,0,2.36,s*1.02,2.34,.07,.06)
      box(0x263d41,s*1.19,1.72,0,.075,1.42,.079)
    }
    box(0xdccba5,0,1.08,0,2.62,.085,2.24)
    box(0x163f50,0,2.62,0,2.88,.43,2.51)
    box(0xe1e2dc,0,2.86,0,2.94,.096,2.58)
    box(0x15404a,.7,1.11,1.055,.78,1.92,.066)
    box(0x688b93,.7,1.48,1.093,.65,.94,.023)
    box(0xd2dcd4,.43,.96,1.135,.045,.25,.081)
    const atGate=x===posts[0].x
    if(atGate)gateBooth(k)
    sign(name,0,atGate?2.73:2.62,atGate?1.414:1.264,1.98,.36);wall(0,0,2.72,2.29,2.94)
    k.building?.(null)
    },0,'GuardPost',ground(x,z))
  }
}

export function patrol(scene,world){
  const routes=patrolRoutes
  const guards=routes.map(([a,b],i)=>{
    const guard=ambientPerson(scene,'NightPatrol'+i,i,0x28537b,true)
    guard.root.visible=false;guard.floor=ground
    enableImpact(guard,world)
    const band=new T.Mesh(new T.CylinderGeometry(.066,.064,.071,16),new T.MeshStandardMaterial({color:0xe3ed89,emissive:0x393a18}))
    band.position.y=.18;band.name='PatrolBand'
    const light=torch(scene,'PatrolTorch'+i);light.hide()
    return Object.assign(guard,{a,b,len:Math.hypot(b[0]-a[0],b[1]-a[1]),light,band,delay:0,run:{x:0,z:0},alarm:0})
  })
  function update(t,state){
    const night=state.hour>=19||state.hour<6
    for(const [i,g] of guards.entries()){
      const {a,b,len,root}=g,wasVisible=root.visible,pos=root.position
      const elapsed=t-(g.last??t),dt=T.MathUtils.clamp(elapsed,0,.1)
      g.last=t;g.previous.copy(pos)
      const reacting=advanceImpact(g,dt)
      // Pause patrol time through the slide, get-up and walk back. The next
      // normal step then starts at the impact point even on a moving route.
      const threat=reacting?null:vehicleThreat(pos,state.hull,alertness(i*29+61,.55)),rush=reacting?0:dash(g.run,threat,dt)
      g.alarm=threat?.side?Math.min(1,g.alarm+dt*7):Math.max(0,g.alarm-dt*1.1)
      if(reacting||g.rejoining||rush>.3)g.delay+=elapsed
      const phase=((t-g.delay)*1.21/len+i*.53)%2,u=phase<1?phase:2-phase
      if(!reacting&&!night&&!posts[i]){root.visible=false;g.light.hide();g.rejoining=false;continue}
      if(rush>.3&&wasVisible){
        const x=pos.x+g.run.x*dt,z=pos.z+g.run.z*dt
        if(canStep(pos.x,pos.z,x,z))pos.set(x,ground(x,z),z)
        const turn=Math.atan2(-g.run.x,-g.run.z)-root.rotation.y
        root.rotation.y+=Math.atan2(Math.sin(turn),Math.cos(turn))*Math.min(1,dt*12)
        g.speed=rush;g.rejoining=true;g.phase+=gaitPhase(pos.distanceTo(g.previous),rush)
      }else if(!reacting){
        const x=night?a[0]+u*(b[0]-a[0]):posts[i].x,z=night?a[1]+u*(b[1]-a[1]):posts[i].z+1.83
        const gap=Math.hypot(x-pos.x,z-pos.z)
        let yaw=night?Math.atan2(a[0]-b[0],a[1]-b[1])+(phase>1?Math.PI:0):Math.PI
        g.rejoining=wasVisible&&gap>1.65*dt+1e-6
        if(g.rejoining){
          yaw=Math.atan2(pos.x-x,pos.z-z)
          pos.x+=(x-pos.x)*1.65*dt/gap;pos.z+=(z-pos.z)*1.65*dt/gap
        }else pos.set(x,0,z)
        pos.y=ground(pos.x,pos.z)
        if(!wasVisible)g.previous.copy(pos)
        const turn=yaw-root.rotation.y
        root.rotation.y=wasVisible?root.rotation.y+Math.atan2(Math.sin(turn),Math.cos(turn))*Math.min(1,dt*8):yaw
        g.speed=g.rejoining?1.65:night?1.21:0
        g.phase+=gaitPhase(pos.distanceTo(g.previous),g.speed)
      }
      const range=Math.hypot(state.pos.x-pos.x,state.pos.z-pos.z)
      root.visible=!state.quiet&&state.crowdDensity!==0&&!state.aerial&&!state.inside&&range<65
      if(!root.visible){g.light.hide();continue}
      g.pose(t,night?'patrol':'guard',range,state.raining)
      if(g.model&&!g.band.parent)g.model.skin.getObjectByName('LArm').add(g.band)
      // He shines at whoever is still out, and has a word with them once.
      if(night&&!g.down){
        const caught=g.light.update(t,dt,g,ground,state.pos)
        if(caught&&range<6&&(state.hour>=23||state.hour<5)&&t-(g.scolded??-1e3)>150){g.scolded=t;state.onTorch?.(g)}
      }else g.light.hide()
    }
  }
  return {guards,update}
}
