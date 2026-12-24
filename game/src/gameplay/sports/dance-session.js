// The dance room of 秋实堂: a two-person routine played like QQ炫舞.
import * as T from 'three'
import {createElement,Disc3,LogOut} from 'lucide'
import {seeded} from '../../shared/utils/random.js'
import {solveLeg,soleOffset} from '../../vehicles/bicycle/cycling.js'
import {rhythmBoard} from './rhythm-board.js'
import {makeChart,grade,beatAt} from './rhythm.js'
import './dance-session.css'

const {PI,cos}=Math,{lerp,smoothstep}=T.MathUtils
const icon=shape=>createElement(shape,{'aria-hidden':'true'})

// Each count sets one arm out, the other in. Mirror the phrase across the pair.
// Rows: outside shoulder pitch, flare, elbow bend, inside pitch, flare, bend, twist.
const phrase=[
  [.32,1.47,.22,.62,.23,1.37,.23],
  [.62,.36,1.28,.38,.5,1.16,-.08],
  [.43,2.43,.23,-.35,.71,1.62,-.26],
  [.29,.28,1.03,.78,-.31,1.1,.12],
  [.07,1.36,1.58,.07,1.36,1.58,0],
  [1.16,.14,.32,-.48,.55,1.19,.38],
  [.42,2.26,.38,.56,1.98,.58,-.15],
  [.54,-.35,1.31,.33,-.28,1.42,0]
]

export function dancer(student,side){
  const {root}=student,at=name=>root.getObjectByName(name)
  const frame=at('RiderFrame'),body=at('Torso'),head=at('Head')
  const limbs=[-1,1].map(s=>{
    const node=name=>at((s<0?'Left':'Right')+name)
    return {s,arm:node('Shoulder'),elbow:node('Elbow'),leg:node('Hip'),
      knee:node('Knee'),foot:node('Foot'),angles:{}}
  })
  const restore=[]
  function save(node){
    const p=node.position.clone(),rotation=node.rotation.clone(),scale=node.scale.clone()
    const shown=node.visible,geometry=node.geometry,lid=node.morphTargetDictionary?.Blink,blink=node.morphTargetInfluences?.[lid]
    restore.push(()=>{
      node.position.copy(p);node.rotation.copy(rotation);node.scale.copy(scale);node.visible=shown
      if(geometry)node.geometry=geometry
      if(blink!=null)node.morphTargetInfluences[lid]=blink
    })
  }
  save(root);frame.traverse(save)
  for(const node of root.children)if(node.isMesh)save(node)
  root.visible=true;root.rotation.set(0,PI,0)
  root.position.set(side*.867,.012,-6.35)

  // A longer routine passes its own lead and ending; the rest is one phrase.
  function pose(t,beat,accent,{lead=smoothstep(beat,6.95,7.99),end=smoothstep(beat,15,16)}={}){
    student.animate(t,0,0,false,0)
    const role=side*(1-2*lead)
    const phase=beat+.063*role,groove=cos(PI*phase),bounce=.5+.5*cos(2*PI*phase)
    const start=smoothstep(beat,-.75,0)
    const step=(phase+8)%8,index=Math.floor(step),next=(index+1)%8
    const mix=smoothstep(step-index,.31,.98),a=phrase[index],b=phrase[next]
    const kick=start*smoothstep(step,4.29,5)*(1-smoothstep(step,5.02,5.76))
    const amplitude=.28+.72*start,shift=side*.104*groove*amplitude
    const hip=.833-.095*bounce*amplitude-.027*accent+.033*end
    frame.position.set(shift,0,-.206*role)
    body.position.set(0,hip-.01,0)
    body.rotation.set(-.084-.155*bounce*amplitude+.21*kick,
      side*lerp(a[6],b[6],mix)*start,side*(.132*groove+.091*kick)*amplitude)
    head.rotation.set(-body.rotation.x*.68-.087*bounce,-body.rotation.y*.72,-body.rotation.z*.48)
    for(const {s,arm,elbow,leg,knee,foot,angles} of limbs){
      const out=s===-side,offset=out?0:3
      const pitch=lerp(a[offset],b[offset],mix),flare=lerp(a[offset+1],b[offset+1],mix)
      arm.rotation.set(lerp(.12,pitch,start),s*.14,s*(lerp(.26,flare,start)+.126*accent))
      elbow.rotation.x=lerp(.65,lerp(a[offset+2],b[offset+2],mix),start)
      // The stance foot stays fixed while the hips travel across it. Solve the
      // raised knee independently and cancel the lateral roll at the ankle.
      const lift=Math.max(0,-groove*s*side)**2*amplitude*(1-end),reach=out?0:kick*lift
      const dx=s*(.134+.053*lift)-shift,down=hip-soleOffset-.148*lift-.195*reach
      solveLeg(Math.hypot(dx,down),.079*lift+.281*reach,0,angles)
      leg.position.set(leg.position.x,hip,0)
      leg.rotation.set(angles.hip,0,Math.atan2(dx,down),'ZXY')
      knee.rotation.x=angles.knee
      foot.quaternion.copy(leg.quaternion).multiply(knee.quaternion).invert()
      foot.rotateY(-s*.19);foot.rotateX(.32*reach)
    }
  }
  function reset(){
    for(const restoreNode of restore)restoreNode()
  }
  return {pose,reset}
}

export function danceSession({state,hero,camera,chime,finish,host,versus}){
  const panel=document.createElement('section')
  panel.id='danceGame';panel.setAttribute('aria-label','街舞队合练')
  panel.innerHTML=`<div class="dance-title"><h2>街舞队</h2><span></span></div>
    <button type="button" class="dance-exit">退出</button>
    <p class="dance-score" aria-live="polite"><b></b><span></span></p>
    <div class="dance-bar"></div>
    <div class="dance-result" hidden><b></b><h3></h3><p></p><button type="button">再跳一次</button></div>`
  const find=s=>panel.querySelector(s),exit=find('.dance-exit'),bar=find('.dance-bar'),result=find('.dance-result')
  const leader=find('.dance-title span'),total=find('.dance-score b'),detail=find('.dance-score span')
  find('h2').prepend(icon(Disc3));exit.prepend(icon(LogOut))
  document.body.append(panel)
  const pair=[dancer(hero,-1),dancer(host,1)]
  const position=camera.position.clone(),rotation=camera.rotation.clone(),fov=camera.fov
  let chart,board,elapsed,lastGood,lastMiss,spinAt,done,doneAt=0,disposed=false
  let width,height,aspect

  function frame(){
    width=innerWidth;height=innerHeight;aspect=camera.aspect
    // The verdict flashes above the arrows and may cross the dancers' feet.
    const box=(bar.querySelector('.rb-keys')??bar).getBoundingClientRect(),bottom=height-box.top,top=height<520?52:78
    const space=Math.max(.35,1-(top+bottom)/height)
    const span=Math.max(2.35/space,3.92/aspect)
    const distance=Math.max(4.05,span*.86)
    camera.fov=T.MathUtils.radToDeg(2*Math.atan(.5*span/distance));camera.updateProjectionMatrix()
    camera.position.set(0,1.24,distance-6.35)
    camera.lookAt(0,.975-(bottom-top)*span/(2*height),-6.35)
  }
  function score(){
    const {stats}=board.play
    if(!done)versus?.report({score:stats.score,text:`${stats.score.toLocaleString('zh-CN')} 分`,done:false})
    total.textContent=stats.score.toLocaleString('zh-CN')
    detail.textContent=`合拍 ${stats.hits} / ${chart.rounds.length}${stats.combo>1?` · ${stats.combo} 连击`:''}`
  }
  function judged({kind,combo}){
    if(kind==='miss')lastMiss=elapsed
    else{
      lastGood=elapsed
      // Every third step of a clean streak earns a spin.
      if(kind==='perfect'&&combo%3===0)spinAt=elapsed
    }
    score()
  }
  function start(){
    board?.dispose()
    // In a contest everybody dances the same steps.
    chart=makeChart(versus?seeded(versus.seed):Math.random)
    board=rhythmBoard({chart,chime,onResult:judged,parent:bar})
    elapsed=-4*chart.beat;done=false;lastGood=lastMiss=spinAt=-Infinity
    result.hidden=true;bar.hidden=false
    leader.textContent='按顺序敲方向，球进框按节拍'
    score();frame();update(0,0)
  }
  // Main passes Space and E here; the board reads its own keys. A last beat
  // that lands late must not start the song over.
  function press(){if(performance.now()-doneAt>900)again()}
  function again(){
    if(!done||disposed||state.paused)return
    if(versus){dispose();finish()}else start()
  }
  function complete(){
    done=true;doneAt=performance.now();board.active=false
    const {stats}=board.play,rank=grade(stats,chart.rounds.length)
    state.memory.set('dance',stats.hits)
    state.memory.set('danceBest',Math.max(stats.score,state.memory.get('danceBest')??0))
    result.querySelector('b').textContent=rank;result.dataset.rank=rank
    result.querySelector('h3').textContent={S:'全场尖叫！',A:'阿乔给你鼓掌',B:'跟上节奏了',C:'再练一遍'}[rank]
    result.querySelector('p').textContent=`得分 ${stats.score.toLocaleString('zh-CN')} · 最高 ${state.memory.get('danceBest').toLocaleString('zh-CN')}
${['PERFECT','GREAT','GOOD','BAD','MISS'].map(k=>`${k}\u00a0${stats[k.toLowerCase()]}`).join(' · ')}
最长连击 ${stats.best}`
    result.hidden=false;bar.hidden=true;leader.textContent='合练完成'
    if(versus){
      result.querySelector('button').textContent='返回'
      versus.report({score:stats.score,text:`${stats.score.toLocaleString('zh-CN')} 分`,done:true})
    }
    chime?.(523,.47,.085,1046)
  }
  function update(t,dt){
    if(disposed||state.paused)return
    if(width!==innerWidth||height!==innerHeight||aspect!==camera.aspect)frame()
    if(!done){
      // A contest holds the music until everybody is on the floor.
      const waiting=versus&&!versus.go()
      board.active=!waiting
      if(!waiting)elapsed+=dt
      board.update(elapsed)
    }
    const beat=beatAt(chart,elapsed),end=chart.rounds.length*4
    // The routine loops every sixteen beats, leads changing half way.
    const loop=beat<0?beat:Math.min(beat,end)%16
    const lead=smoothstep(loop,6.95,7.99)-smoothstep(loop,14.95,15.99)
    if(!done&&beat>=0)leader.textContent=loop<8?'阿乔领舞 · 跟着她':'你领舞'
    const accent=Math.max(0,1-(elapsed-lastGood)/.27),stumble=Math.max(0,1-(elapsed-lastMiss)/.5)
    const options={lead,end:smoothstep(beat,end-1,end)}
    // A missed bar breaks your step for a moment.
    pair[0].pose(t,stumble>0?Math.floor(loop):loop,accent,options)
    pair[1].pose(t,loop,Math.max(accent,.4*Math.max(0,1-4*Math.abs(beat-Math.round(beat)))),options)
    const spin=smoothstep(elapsed,spinAt,spinAt+.6)
    hero.root.rotation.set(0,PI+(spin<1?spin*2*PI:0),Math.sin(stumble*PI*3)*.12*stumble)
    if(!done&&board.done&&beat>=end-.5)complete()
  }
  function dispose(){
    if(disposed)return
    disposed=true;board.dispose();panel.remove()
    for(const dancer of pair)dancer.reset()
    camera.position.copy(position);camera.rotation.copy(rotation);camera.fov=fov;camera.updateProjectionMatrix()
  }
  result.querySelector('button').onclick=again
  exit.onclick=()=>{if(!disposed){dispose();finish()}}
  start()
  return {update,press,dispose,get board(){return board},get chart(){return chart},get elapsed(){return elapsed}}
}
