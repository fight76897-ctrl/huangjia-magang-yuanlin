import {MathUtils} from 'three'
import {routeBetween} from '../../../world/map/routes.js'
import {ground} from '../../../world/map/layout.js'
import {yawOf,flat} from '../stage.js'
import {seeded} from '../arena.js'
import {spawnPool,spawnPoint,teamSpawn,moveOnCampus,trace,standings,sight,weapons,duration,respawnTime,protection} from './rifle-rules.js'
import {campusMaps,shootingMap} from './campus-maps.js'
import {shootoutView} from './shootout-view.js'

const teamSize=mode=>['1v1','2v2','3v3','4v4'].includes(mode)?Number(mode[0]):0
const up=a=>a.alive&&a.data.out<=0
const colors=[0xf2762e,0x3f7fe0]
export default {
  id:'shootout',name:'射击大作战',ref:'校园 · 第一人称积分赛',players:6,firstPerson:true,
  brief:'两队从地图两侧出发，三分钟比击倒数。也可以选择个人混战。',
  // The FPS view owns mouse chords. The court pad still handles touch and keys.
  buttons:{punch:'开火',jump:'跳',special:'换弹'},mouse:{},dash:false,
  codes:{punch:['KeyJ'],special:['KeyR']},keyNames:{punch:'左键',special:'R'},
  keys:'WASD 移动 · 左键开火 · 右键瞄准 · 1 / 2 换枪 · R 换弹 · Shift 奔跑',
  touch:'摇杆移动 · 拖动瞄准 · 按住开火',
  options:[{id:'mode',label:'模式',values:[['3v3','3 对 3'],['4v4','4 对 4'],['2v2','2 对 2'],['1v1','1 对 1'],['ffa','个人混战']]},
    {id:'map',label:'地图',values:campusMaps.slice(1).concat(campusMaps[0]).map(m=>[m.id,m.name])}],
  venue:o=>shootingMap(o?.map).name,
  teamsFor:o=>teamSize(o?.mode)?2:0,
  create(S){
    const {self,actors,kit,state}=S,{world}=kit
    const options=S.config.options,teams=teamSize(options?.mode)*2===actors.length,map=shootingMap(options?.map)
    const pool=spawnPool(world,options?.map)
    const rng=seeded(S.config.seed),starts=[]
    const spawn=(a,others,previous)=>teams&&options?.map?teamSpawn(pool,map,a.data.team,others,rng,previous):spawnPoint(pool,others,rng,previous)
    let clock=duration,seq=0,next=0
    function reset(a){
      Object.assign(a.data,{hp:100,ammo:weapons.map(w=>w.capacity),reload:0,cool:0,out:0,safe:protection,think:0,burst:0,pace:0,foe:null,path:null,routeAt:-1,lift:0})
      a.down=a.stun=0;a.fixed=false;a.dash=null;a.aimUntil=-1
    }
    for(const a of actors){
      a.data.team=teams?a.team??a.index%2:a.index
      a.data.weapon=0;reset(a)
      if(teams)a.color=colors[a.data.team]
      const pos=spawn(a,starts)
      starts.push({pos,data:a.data})
    }
    const view=shootoutView(S,choose,fire)
    const enemy=(a,b)=>a.data.team!==b.data.team
    function choose(index){
      if(S.phase==='over'||!up(self)||self.data.weapon===index)return
      S.report({op:'switch',index})
    }
    function reload(a){
      const d=a.data,w=weapons[d.weapon]
      if(d.ammo[d.weapon]<w.capacity&&d.reload<=0&&up(a))d.reload=w.reload
    }
    function shoot(a,yaw,pitch){
      const d=a.data,index=d.weapon,w=weapons[index]
      if(!S.authority||S.phase!=='play'||!up(a)||d.cool>0||d.reload>0)return
      if(!d.ammo[index]){reload(a);return}
      d.safe=0;d.cool=w.delay;d.ammo[index]--;a.yaw=yaw
      const {victim,from,to}=trace(world,a,actors,yaw,MathUtils.clamp(pitch,-1.2,1.2))
      const hp=victim?Math.max(0,victim.data.hp-w.damage):null
      if(hp===0)a.score++
      S.emit({e:'shot',by:a.id,id:victim?.id,from,to,hp,score:a.score,weapon:index,ammo:d.ammo[index]})
      if(!d.ammo[index])reload(a)
    }
    function fire(){
      const d=self.data
      if(state.paused||S.phase!=='play'||!up(self)||S.now<next||d.reload>0||!d.ammo[d.weapon])return
      next=S.now+weapons[d.weapon].delay
      view.align()
      S.report({op:'fire',yaw:self.yaw,pitch:kit.pitch()})
    }
    const G={
      rules:map.name+' · 步枪连射，狙击枪单发。击倒得 1 分，3 秒后随机复活。复活保护持续 2 秒，开火后解除。\n'+(teams?'全队总击倒数高的一方赢。':'个人击倒数最高的玩家赢。'),
      floor:ground,aimBy:view.aimBy,camera:view.camera,
      spawn:i=>starts[i].pos,
      collide:(a,x,z)=>moveOnCampus(world,a.pos,x,z),friendly:()=>true,noPunch:()=>true,protected:a=>!up(a),
      speedOf:a=>a.isSelf?(view.focus?.78:view.running?1.5:1.05):1.1,
      simulate(a,intent,dt){
        if(up(a))return false
        a.move.setScalar(0);a.push.setScalar(0);a.speed=a.vy=0;a.down=Math.max(0,a.down-dt)
        return true
      },
      input(a,intent){intent.face=-state.yaw},
      local(){if((view.firing||S.held('punch'))&&!self.data.weapon)fire()},
      press(a,id){
        if(id==='punch'){fire();return true}
        if(id==='special'){if(S.phase==='play'&&up(a))S.report({op:'reload'});return true}
      },
      special(a,v){
        if(!S.authority||S.phase==='over'||!up(a))return
        if(v?.op==='switch'&&(v.index===0||v.index===1))S.emit({e:'switch',id:a.id,index:v.index})
        else if(v?.op==='reload')reload(a)
        else if(v?.op==='fire'&&Number.isFinite(v.yaw)&&Number.isFinite(v.pitch))shoot(a,v.yaw,v.pitch)
      },
      bot(a,dt){
        const d=a.data,intent={x:0,z:0}
        if(!up(a))return intent
        d.think-=dt
        if(d.think<=0){
          d.think=.35+S.rng()*.35
          const foes=actors.filter(b=>enemy(a,b)&&up(b)).sort((l,r)=>flat(a.pos,l.pos)-flat(a.pos,r.pos))
          const foe=foes.find(b=>b.data.safe<=0&&sight(world,a.pos,b.pos))??foes[0]
          if(foe!==d.foe)d.routeAt=-1
          d.foe=foe;d.side=S.rng()<.5?-1:1;d.error=(S.rng()-.5)*.072/a.skill
        }
        const b=d.foe
        if(!b||!up(b))return intent
        const p=a.pos,q=b.pos,length=flat(p,q)||1,clear=sight(world,p,q)
        let dest=q
        if(!clear||length>40){
          if(S.now>d.routeAt){
            d.routeAt=S.now+2+S.rng();d.path=routeBetween([p.x,p.z],[q.x,q.z]).slice(1)
          }
          while(d.path?.length&&Math.hypot(p.x-d.path[0][0],p.z-d.path[0][1])<1.5)d.path.shift()
          if(d.path?.length)dest={x:d.path[0][0],z:d.path[0][1]}
        }
        const dx=dest.x-p.x,dz=dest.z-p.z,l=Math.hypot(dx,dz)||1
        if(!clear||length>23){intent.x=dx/l;intent.z=dz/l}
        else{
          const speed=length<8?-.45:0
          intent.x=(speed*dx-.68*dz*d.side)/l;intent.z=(speed*dz+.68*dx*d.side)/l
        }
        d.pace-=dt
        if(clear&&length<55&&S.time>2.4&&d.safe<=0&&b.data.safe<=0){
          intent.face=yawOf(q.x-p.x,q.z-p.z)+d.error
          if(d.pace<=0&&!d.reload){
            shoot(a,intent.face,Math.atan2(p.y+.5-q.y,length)+(S.rng()-.5)*.037)
            d.pace=++d.burst%3?.19:.75+S.rng()*.65
          }
        }
        return intent
      },
      tick(dt){
        clock=Math.max(0,clock-dt)
        for(const a of actors){
          const d=a.data
          if(d.out>0){
            if((d.out-=dt)<=0)S.respawn(a,spawn(a,actors.filter(b=>b!==a&&up(b)),a.pos))
            continue
          }
          d.cool=Math.max(0,d.cool-dt);d.safe=Math.max(0,d.safe-dt)
          if(d.reload>0&&(d.reload=Math.max(0,d.reload-dt))===0)d.ammo[d.weapon]=weapons[d.weapon].capacity
        }
        if(!clock){const result=standings(actors,teams);S.end(result.rank,result)}
      },
      apply(ev,a){
        if(ev.e==='shot'){
          const by=S.byId(ev.by)
          by.data.safe=0;by.data.ammo[ev.weapon]=ev.ammo;by.score=ev.score
          view.beam(ev)
          if(!a)return
          a.data.hp=ev.hp
          if(!ev.hp){
            a.data.out=respawnTime;a.down=a.downTotal=1.25;a.fixed=true;a.dash=null
            if(a.isSelf)view.release()
            S.feed(`${by.isSelf?'我':by.name} 击倒了 ${a.isSelf?'我':a.name}`)
          }
        }else if(ev.e==='switch'){
          a.data.weapon=ev.index;a.data.reload=0
          if(!a.data.ammo[ev.index])reload(a)
        }else if(ev.e==='spawn'){
          reset(a)
          if(a.isSelf){state.yaw=-a.yaw;kit.setPitch(0);view.respawn();next=0}
        }else if(ev.e==='end'){
          view.reset()
          const m=state.memory
          if(m){m.set('shootout:plays',(m.get('shootout:plays')||0)+1);m.set('shootout:best',Math.max(m.get('shootout:best')||0,self.score))}
        }
      },
      pack:()=>[++seq,clock,actors.map(({data:d})=>[d.hp,...d.ammo,d.reload,d.out,d.safe,d.weapon])],
      unpack([version,t,rows]){
        if(version<=seq)return
        seq=version;clock=t
        rows.forEach(([hp,r,s,reload,out,safe,weapon],i)=>{
          const a=actors[i];Object.assign(a.data,{hp,ammo:[r,s],reload,out,safe,weapon});a.fixed=out>0
        })
      },
      hidden:a=>a.isSelf||!up(a)&&a.down<=0,
      hideTag:a=>!up(a)||!sight(world,self.pos,a.pos),
      decorate:view.decorate,render:view.render,dispose:view.dispose,
      hud(){
        const scores=[0,0]
        if(teams)for(const a of actors)scores[a.data.team]+=a.score
        return {time:clock,info:map.name+' · '+(teams?`橙 ${scores[0]} : ${scores[1]} 蓝 · 你在${self.data.team?'蓝':'橙'}队`:`个人赛 · 领先 ${Math.max(...actors.map(a=>a.score))} 次`),
          tag:a=>(teams?a.data.team?'蓝 ':'橙 ':'')+a.score+(up(a)?'':` · ${Math.ceil(a.data.out)}s`)}
      }
    }
    return G
  }
}
