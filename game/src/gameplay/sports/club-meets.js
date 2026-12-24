import * as T from 'three'
import {student,gaitPhase,swimRootDepth} from '../../actors/player/people.js'
import {trackPoint,waterLevel} from '../../world/map/layout.js'
import {dancer} from './dance-session.js'
import {rhythmBoard} from './rhythm-board.js'
import {makeChart,createPlay,wanted,beatAt} from './rhythm.js'
import {dragonCourse} from './outdoor-sports.js'
import {noteLane} from './note-lane.js'
import {makeTextSprite} from '../multiplayer/remote-players.js'

const {clamp,damp,smoothstep}=T.MathUtils
const tau=Math.PI*2
const finish=(won,score,summary)=>({result:{won,score,summary}})

// Targets are absolute simulation times, so a tempo change or dropped frame
// cannot move a previously scheduled cue. One input consumes at most one cue.
function countMusic(sequence,tempo,windowSize,chime){
  const times=[tempo[0]*3]
  for(let i=0;i<sequence.length;i++)times.push(times[i]+tempo[Math.floor(i/4)])
  let elapsed=0,next=0,heard=-1,hits=0,combo=0,best=0,perfect=0,last=-1,feedback='',accent=-1
  const notes=sequence.map((dir,i)=>({id:i,at:times[i],text:['左','齐','右'][dir+1],tone:['left','','right'][dir+1],state:''}))
  function mark(hit,exact,label){
    notes[next].state=hit?'hit':'miss'
    if(hit){hits++;combo++;best=Math.max(best,combo);accent=elapsed;if(exact)perfect++}
    else combo=0
    last=elapsed;feedback=label;next++
    chime(hit?exact?880:587:196,.1,.054,hit?988:98)
  }
  function press(dir){
    if(next===sequence.length)return
    const gap=Math.abs(elapsed-times[next])
    if(gap>windowSize){feedback='稍等一拍';last=elapsed;return}
    const hit=dir===sequence[next],exact=gap<windowSize*.44
    mark(hit,exact,hit?exact?'精准':'合拍':'方向反了')
  }
  function advance(dt){
    elapsed+=dt
    while(next<sequence.length&&elapsed>times[next]+windowSize)mark(false,false,'漏拍')
    let beat=0
    while(beat<sequence.length&&elapsed>=times[beat+1])beat++
    const interval=tempo[Math.min(tempo.length-1,Math.floor(beat/4))]
    const phase=beat+(elapsed-times[beat])/interval
    if(Math.floor(phase)!==heard){
      heard=Math.floor(phase);chime(heard%4?220:147,.14,.08,66)
    }
    const focus=sequence[next]
    return {phase,elapsed,hits,perfect,best,combo,next,focus,
      feedback:elapsed-last<.25?feedback:'',accent:Math.max(0,1-(elapsed-accent)/.28),done:elapsed>=times.at(-1)}
  }
  // `due` is how long until the next call, negative once it is late.
  return {press,advance,notes,get elapsed(){return elapsed},get due(){return times[next]-elapsed}}
}

// The two dance events play like the dance room: arrows, then the beat key.
export function danceMeet({kind,hero,host,camera,chime,deck,activity:{npcName}}){
  const battle=kind==='clubBattle',pair=[dancer(hero,-1),dancer(host,1)]
  const song=battle?{bpm:[96,102,108,114],reverseFrom:8}
    :{bpm:92,lengths:[3,3,3,3,4,4,4,4,5,5,5,5,6,6,6,6],reverseFrom:12}
  // How steady the partner is when the two are scored against each other.
  const steady=[['perfect',.3,.01],['great',.62,.09],['good',.84,.15],['bad',.9,.23],['miss',1,null]]
  let chart,board,rival,elapsed=0,lastGood=-Infinity,lastMiss=-Infinity
  function reset(){
    stage(false)
    chart=makeChart(Math.random,song);rival=createPlay(chart)
    elapsed=-4*chart.beat;lastGood=lastMiss=-Infinity
  }
  function stage(on){
    if(!on){board?.dispose();board=undefined;return}
    board??=rhythmBoard({chart,chime,parent:deck,onResult:({kind})=>{if(kind==='miss')lastMiss=elapsed;else lastGood=elapsed}})
  }
  function partner(){
    for(let round;(round=chart.rounds[rival.index])&&elapsed>=round.hit;){
      const roll=Math.random(),[,,offset]=steady.find(([,limit])=>roll<=limit)
      if(offset==null){rival.advance(round.hit+1);continue}
      for(const arrow of round.arrows)rival.input(wanted(arrow))
      rival.beat(round.hit+offset)
    }
  }
  function frame(){
    const box=(deck.querySelector('.rb-keys')??deck).getBoundingClientRect(),height=innerHeight,top=height<520?80:116
    const bottom=Math.max(0,height-box.top),space=Math.max(.32,1-(top+bottom)/height)
    const span=Math.max(2.3/space,3.6/camera.aspect),distance=Math.max(4.05,span*.86)
    camera.fov=T.MathUtils.radToDeg(2*Math.atan(.5*span/distance));camera.updateProjectionMatrix()
    camera.position.set(0,1.24,distance-6.35);camera.lookAt(0,.95-(bottom-top)*span/(2*height),-6.35)
  }
  function update(t,dt){
    elapsed+=dt
    board?.update(elapsed)
    partner()
    const beat=beatAt(chart,elapsed),end=chart.rounds.length*4
    const loop=beat<0?beat:Math.min(beat,end)%16
    const options={lead:smoothstep(loop,6.95,7.99)-smoothstep(loop,14.95,15.99),end:smoothstep(beat,end-1,end)}
    const accent=Math.max(0,1-(elapsed-lastGood)/.27)
    pair[0].pose(t,elapsed-lastMiss<.45?Math.floor(loop):loop,accent,options)
    pair[1].pose(t,loop,Math.max(0,1-3*Math.abs(beat-Math.round(beat))),options)
    frame()
    const {stats}=board?.play??{stats:{score:0,hits:0,perfect:0,best:0,combo:0}},other=rival.stats.score
    if(board?.done&&beat>=end-.5){
      return finish(battle?stats.score>other:stats.hits>=10,stats.score,
        `${battle?`对舞 ${stats.score} 比 ${other}`:`合拍 ${stats.hits} / ${chart.rounds.length}`} · 精准 ${stats.perfect} · 连击 ${stats.best}`)
    }
    const section=Math.min(4,Math.floor(Math.max(0,beat)/16)+1)
    return {phase:'dance',board:true,score:battle?`${stats.score} : ${other}`:`合拍 ${stats.hits} / ${chart.rounds.length}`,
      stat:`${battle?`第 ${section} 段`:loop<8?npcName+'领舞':'你领舞'} · 连击 ${stats.combo}`,cue:'',buttons:[]}
  }
  return {reset,stage,press(){},update,guard:900,get board(){return board},get chart(){return chart},get elapsed(){return elapsed},
    dispose(){stage(false);pair.forEach(p=>p.reset())}}
}

export function dragonMeet({scene,hero,camera,chime,deck}){
  const course=dragonCourse(scene,hero,camera)
  let music,distance,lastHits,lane
  function stage(on){
    if(!on){lane?.dispose();lane=undefined;return}
    lane??=noteLane(deck,{before:deck.querySelector('.cg-actions')})
  }
  function reset(round){
    stage(false);distance=lastHits=0
    const calls=[-1,1,-1,1,-1,-1,1,0,1,-1,1,0,-1,1,-1,1,0,0,-1,0]
    music=countMusic(calls.map(v=>round%2?-v:v),[.8,.76,.72,.65,.59],.18,chime)
  }
  function update(t,dt){
    const s=music.advance(dt),phase=clamp(s.phase,0,20)
    // The crew carries a missed stroke, but only synchronized strokes close the gap.
    lastHits=damp(lastHits,s.hits,6,dt)
    distance=Math.min(41,1.42*phase+lastHits*.91)
    camera.fov=clamp(48+(.8-camera.aspect)*18,48,68);camera.updateProjectionMatrix()
    course.draw(t,distance/41,phase*tau)
    lane?.draw(s.elapsed,music.notes)
    if(s.done)return finish(distance>=41,s.hits*4+s.perfect,`${distance.toFixed(1)} 米 · 合桨 ${s.hits} / 20 · 最长连击 ${s.best}`)
    const call=['左舷','齐桨','右舷'][s.focus+1]||'收桨'
    return {...s,phase:'rowing',score:`${distance.toFixed(1)} / 41 米`,stat:`合桨 ${s.hits} · ${phase>=16?'冲刺':'鼓手领拍'}`,
      cue:s.feedback||`鼓手 · ${call}`,buttons:['左舷','齐桨','右舷']}
  }
  return {reset,stage,press:dir=>music.press(dir),update,get due(){return music.due},
    dispose(){stage(false);course.dispose()}}
}

// Only event props are owned by the meet. The students share the game's
// cached meshes and materials, which must survive the next race.
function courseProps(scene,name){
  const group=new T.Group(),resources=new Set()
  group.name=name;scene.add(group)
  function prop(geometry,color,x,y,z){
    const material=new T.MeshStandardMaterial({color,roughness:.7})
    resources.add(geometry);resources.add(material)
    const mesh=new T.Mesh(geometry,material)
    mesh.position.set(x,y,z);group.add(mesh)
    return mesh
  }
  return {group,prop,dispose(){group.removeFromParent();for(const r of resources)r.dispose()}}
}

export function lakeSwim({hero,scene,camera,chime,versus}){
  const {group,prop,dispose}=courseProps(scene,'ClubSwim')
  const rival=student(group,0xf98141,0x214568,true,1)
  rival.root.name='ClubSwimmer'
  const start=65,z=-448,y=waterLevel
  for(const lane of [-2.2,1.8,5.8])for(let i=0;i<=40;i+=2){
    prop(new T.SphereGeometry(.121,12,8),i%10?0xffad40:0xff5938,start+i,y+.025,z+lane)
  }
  const swimmers=[hero,rival]
  const outfit=hero.root.getObjectByName('Portrait').userData,bag=outfit.bag
  for(const swimmer of swimmers)swimmer.root.getObjectByName('Portrait').userData.bag=4
  // Freestyle has a rhythm: the next arm catches water a moment after the last.
  const beat=[.52,.74],cycle=1.1,pace=1.45
  let distance,time,breath,velocity,strokes,side,cooldown,phase,cue,delay,queued,since,told,leader,tag
  function reset(){
    distance=time=velocity=strokes=cooldown=phase=delay=told=0;breath=100;side=-1;cue='';queued=since=undefined
  }
  // In a contest the other lane is whichever friend is furthest ahead.
  function opponent(){
    const best=versus.rivals().sort((a,b)=>b.distance-a.distance)[0]
    if(!best)return {distance:0,speed:0}
    if(best.id!==leader){
      leader=best.id;untag()
      tag=makeTextSprite(best.name,'#0b2529d9','#fff',26,16,8)
      tag.position.y=1.5;tag.renderOrder=10;rival.root.add(tag)
    }
    return best
  }
  function untag(){
    if(!tag)return
    tag.removeFromParent();tag.material.map.dispose();tag.material.dispose();tag=undefined
  }
  function press(dir){
    // A press just before the arm is ready is taken as soon as it is.
    if(cooldown>0){if(cooldown<=.1)queued=dir;return}
    queued=undefined
    if(!dir){breath=Math.min(100,breath+55);velocity*=.75;cooldown=.42;cue='换气';delay=.34;since=undefined;return}
    if(dir!==side){velocity*=.85;cue='换另一侧';delay=.3;return}
    if(breath<8){cue='憋不住了，先换气';delay=.5;return}
    const gap=since??(beat[0]+beat[1])/2
    const [gain,label]=gap<beat[0]-.12?[.25,'太急，打水花']:gap<beat[0]?[.85,'稍早']:gap<=beat[1]?[1.22,'划水到位']
      :gap<=.95?[.85,'稍晚']:[1,'接上了']
    strokes++;side=-side;since=0;breath=Math.max(0,breath-8);velocity=Math.min(2.7,velocity+gain)
    cooldown=.2;cue=label;delay=.3
    chime(240+strokes%2*60,.095,.036,gain>1?130:80)
  }
  function update(t,dt){
    time+=dt;cooldown=Math.max(0,cooldown-dt);delay-=dt
    if(since!==undefined)since+=dt
    if(!cooldown&&queued!==undefined)press(queued)
    velocity=damp(velocity,.21,1.13,dt);distance=Math.min(40,distance+dt*velocity);phase+=dt*(.56+velocity*1.06)
    const foe=versus?opponent():null
    const other=foe?Math.min(40,Math.max(0,foe.distance)):Math.min(40,time*pace),stroke=foe?foe.speed:pace
    swimmers.forEach((p,i)=>{
      p.root.position.set(start+(i?other:distance),y-swimRootDepth+.018*Math.sin(t*2.5),z+i*3.7)
      p.root.rotation.y=-Math.PI/2
      p.animate(t,i?time*(pace*1.48):phase,i?stroke:velocity,false,0,false,false,false,null,{swim:true})
    })
    const narrow=camera.aspect<.8
    camera.fov=narrow?65:52;camera.updateProjectionMatrix()
    camera.position.set(start+distance-(narrow?8:4.6),y+(narrow?3.5:2.1),z+(narrow?1.85:-1.75))
    camera.lookAt(start+distance+1.5,y-.07,z+(narrow?1.85:1.2))
    // Friends each swim their own forty metres; a minute is enough for anyone.
    const over=distance>=40||(versus?time>=60:other>=40)
    if(versus&&dt>0&&(over||time>=told)){
      told=time+.25
      const home=distance>=40
      versus.report({score:home?Math.round(100000-time*100):Math.round(distance*100),
        text:home?`${time.toFixed(1)} 秒`:`${distance.toFixed(1)} 米`,done:over,distance,speed:over?0:velocity})
    }
    if(over)return finish(distance>=40&&(versus||time<40/pace),Math.round(distance*2+Math.max(0,40-time)),
      `${distance.toFixed(1)} 米 · ${time.toFixed(1)} 秒 · ${strokes} 次划水`)
    const low=breath<18
    return {phase:'swim',score:`${distance.toFixed(1)} / 40 米`,stat:`对手 ${other.toFixed(1)} 米 · 气息 ${Math.round(breath)}%`,
      cue:delay>0?cue:low?'气不够了，换气！':side<0?'光标进绿区划左手':'光标进绿区划右手',buttons:['左划','换气','右划'],
      focus:low?0:side,meter:Math.min(1,(since??(beat[0]+beat[1])/2)/cycle),zone:[beat[0]/cycle,beat[1]/cycle]}
  }
  return {reset,press,update,dispose(){
    if(bag===undefined)delete outfit.bag
    else outfit.bag=bag
    untag()
    dispose()
  }}
}
