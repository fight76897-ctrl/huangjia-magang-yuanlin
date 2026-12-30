// Running a contest between friends: one start for everybody, the scores as
// they arrive, and the final order. The event itself is played by its own
// session, which is handed `versus` to read the seed and report its score.
import './contest.css'
import {contestAI} from './tour.js'
import {guide} from './tour-ui.js'

const node=(tag,props={},...children)=>{const e=Object.assign(document.createElement(tag),props);e.append(...children);return e}
const medals=['🥇','🥈','🥉']
// Longest wait for a friend's game to get to the venue, seconds.
const gather=6

export function createContest({game,config,net,done,chime,finish}){
  const me=config.selfId,host=config.authority===me
  const rows=new Map(config.players.map(p=>[p.id,{...p,score:0,text:'准备中',done:false,left:false,distance:0,speed:0,at:0}]))
  const friends=()=>[...rows.values()].filter(r=>!r.bot&&r.id!==me&&!r.left)
  const tell=data=>{for(const r of friends())net.send({...data,sid:config.sid},r.id)}
  const here=new Set(),plans=new Map()
  let phase='wait',opened=0,started=0,timer=0,expiry=0,session=null,closed=false

  const title=node('b',{textContent:game.name}),clock=node('span'),list=node('ol')
  const quit=node('button',{type:'button',textContent:'不看了',hidden:true,onclick:()=>close()})
  const board=node('section',{id:'contestHud'},node('header',{},title,clock),list,quit)
  const count=node('div',{id:'contestCount'})
  const result=node('div',{id:'contestResult',hidden:true})
  const tour=done.tour
  let lesson,lastTick=0

  // Left the room last, then by score.
  const order=()=>[...rows.values()].sort((a,b)=>a.left-b.left||b.score-a.score||b.done-a.done)
  function line(row,i){
    const note=row.left?'已离开':row.text
    return node('li',{className:(row.id===me?'me ':'')+(row.left?'left':'')},
      node('s',{textContent:i+1}),Object.assign(node('i'),{style:`background:#${(row.color??0xffffff).toString(16).padStart(6,'0')}`}),
      node('span',{textContent:row.id===me?'我':row.name}),node('em',{textContent:note}),node('u',{textContent:row.done&&!row.left?'✓':''}))
  }
  function render(){
    if(closed)return
    list.replaceChildren(...order().map(line))
    if(phase==='over')show()
  }
  function show(){
    const ranked=order(),mine=ranked.findIndex(r=>r.id===me)
    const rivals=ranked.filter(r=>r.id!==me&&!r.left)
    const draw=rivals.some(r=>r.score===ranked[mine].score)
    const verdict=!rivals.length?'对手都走了':mine===0?draw?'打成平手！':'你赢了！':`第 ${mine+1} 名，再来！`
    const again=host?node('button',{type:'button',className:'main',textContent:'再比一局',onclick:()=>done.again()}):null
    const back=node('button',{type:'button',textContent:'返回',onclick:()=>{const running=session;close();if(running)finish()}})
    result.replaceChildren(node('h3',{textContent:verdict}),node('small',{textContent:game.name}),
      done.receipt??'',
      node('ol',{},...ranked.map((r,i)=>node('li',{className:r.id===me?'me':''},
        node('s',{textContent:r.left?'—':medals[i]??i+1}),node('span',{textContent:r.id===me?'我':r.name}),
        node('em',{textContent:r.left?'中途离开':r.done?r.text:`${r.text}（超时）`})))),
      node('div',{},...[again,back].filter(Boolean)),
      ...(host?[]:[node('p',{textContent:'房主可以再开一局'})]))
    result.hidden=false
    tour?.result(result,result.querySelector('div'))
  }

  function flash(text){
    count.textContent=text
    count.classList.remove('go');void count.offsetWidth;count.classList.add('go')
  }
  // Everyone is at the venue (or has had long enough).
  function signal(){
    if(phase!=='wait')return
    if(host)tell({t:'go'})
    started=performance.now()
    phase=game.countdown?'count':'play'
  }
  function settle(){
    if(phase==='over')return
    phase='over';count.textContent=''
    document.body.classList.add('contest-over')
    const ranked=order(),first=ranked[0]
    const draw=ranked.some(r=>r.left||!r.done)||ranked[1]?.score===first.score
    done.result?.(draw?0:first.id===me?1:-1,!!rows.get(me)?.done&&!ranked.some(r=>r.left))
    lesson?.finish()
    tour?.record(ranked.map(r=>r.id),rows.get(me).score,undefined,draw)
    chime?.(first.id===me?784:392,.4,.1,first.id===me?1568:262)
    quit.hidden=true
    render()
  }
  function bots(now){
    for(const row of rows.values()){
      if(!row.bot||row.done||row.left)continue
      let plan=plans.get(row.id)
      if(!plan){
        plan=contestAI(game,config.seed,config.players.findIndex(p=>p.id===row.id),config.options?.level)
        plans.set(row.id,plan)
      }
      const next=plan((now-started)/1000-(game.lead??0))
      if(next.text===row.text&&!next.done&&!next.speed)continue
      // Running events move all the time; a few updates a second are plenty.
      if(!next.done&&now-row.at<400)continue
      Object.assign(row,next,{at:now})
      tell({t:'bot',id:row.id,...next,done:row.done})
      render()
    }
  }
  function tick(){
    const now=performance.now()
    const elapsed=lastTick?now-lastTick:0
    lastTick=now;lesson?.tick(elapsed/1000)
    if(lesson?.paused){opened+=elapsed;started+=elapsed;return}
    if(phase==='wait'){
      const waited=(now-opened)/1000
      if(host?waited>gather||friends().every(r=>here.has(r.id)):waited>gather+4)signal()
      else flash('等好友到场…')
    }
    if(phase==='count'){
      const left=Math.ceil(3-(now-started)/1000)
      if(left<=0){phase='play';started=now;flash('开始！');chime?.(830,.24,.09)}
      else if(count.textContent!==String(left)){flash(String(left));chime?.(390,.12,.08)}
    }
    if(phase==='play'){
      const spent=(now-started)/1000
      if(count.textContent&&spent>.9)count.textContent=''
      if(host)bots(now)
      const rest=Math.max(0,Math.ceil(game.limit-spent))
      clock.textContent=`${Math.floor(rest/60)}:${String(rest%60).padStart(2,'0')}`
      if(!rest||[...rows.values()].every(r=>r.done||r.left))settle()
    }
  }

  const versus={
    seed:config.seed,
    go:()=>phase==='play'||phase==='over',
    report(state){
      if(closed||phase==='over')return
      Object.assign(rows.get(me),state,{at:performance.now()})
      tell({t:'score',...state})
      render()
    },
    // Where everybody else has got to, for the events that draw them.
    rivals(){
      const now=performance.now()
      return [...rows.values()].filter(r=>r.id!==me&&!r.left).map(r=>({id:r.id,name:r.name,look:r.look,bot:r.bot,color:r.color,variant:r.variant,done:r.done,
        // Carry a runner on between reports, but never far.
        speed:r.done?0:r.speed,distance:r.distance+(r.done?0:r.speed*Math.min(.6,(now-r.at)/1000))}))
    }
  }

  function attach(running){
    session=running
    if(tour){
      lesson=guide(board,game,tour,game.brief,board,finish)
      board.classList.add('tour-event')
      board.querySelector('header').append(node('small',{textContent:tour.goal}))
      const update=running.update
      if(update)running.update=function(...args){if(!lesson.paused)return update.apply(this,args)}
    }
    const dispose=running.dispose
    // The player leaving the event is how they leave the contest.
    running.dispose=()=>{dispose.call(running);session=null;left()}
    document.body.append(board,count,result)
    opened=performance.now()
    if(!host)net.send({t:'here',sid:config.sid},config.authority)
    timer=setInterval(tick,100)
    render();tick()
  }
  function left(){
    if(closed)return
    // A key still being drummed must not sweep the results away: they stay up
    // until closed by hand, or for half a minute.
    if(phase==='over'){quit.hidden=false;expiry=setTimeout(close,30000);return}
    // Finished already: stay to watch the others come in.
    if(rows.get(me).done){quit.hidden=false;return}
    tell({t:'leave'})
    close()
  }
  function close(){
    if(closed)return
    closed=true;clearInterval(timer);clearTimeout(expiry)
    lesson?.finish()
    board.remove();count.remove();result.remove()
    document.body.classList.remove('contest-over')
    done.closed()
  }
  function drop(id){
    const row=rows.get(id)
    if(!row)return
    row.left=true
    // Only the host moves the computers along.
    if(id===config.authority){for(const r of rows.values())if(r.bot)r.left=true;signal()}
    render()
  }
  const number=v=>Number.isFinite(+v)?+v:0
  function take(row,d){
    Object.assign(row,{score:number(d.score),text:String(d.text??'').slice(0,20),done:!!d.done,
      distance:number(d.distance),speed:number(d.speed),at:performance.now()})
    render()
  }
  function receive(from,d){
    const row=rows.get(from)
    if(closed||!row)return
    if(d.t==='here'){
      here.add(from)
      if(host&&phase!=='wait')net.send({t:'go',sid:config.sid},from)
    }else if(d.t==='go'){if(from===config.authority)signal()}
    else if(d.t==='score'){if(phase!=='over')take(row,d)}
    else if(d.t==='bot'){
      const bot=rows.get(d.id)
      if(from===config.authority&&bot?.bot&&phase!=='over')take(bot,d)
    }else if(d.t==='leave')drop(from)
  }

  return {versus,attach,receive,drop,close,get phase(){return phase},get rows(){return order()},get watching(){return !session}}
}
