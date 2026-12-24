// Racing friends on the campus roads: one grid, one start, every game reporting
// how far its own driver has got, and one finishing order.
import '../party/contest.css'
import {races,course,clockText} from './race.js'

const medals=['🥇','🥈','🥉'],prizes=[200,100,50]
const gather=7    // longest wait for a friend to reach the grid, seconds
const patience=45 // once somebody is home, the others get this long

const node=(tag,props={},...children)=>{const e=Object.assign(document.createElement(tag),props);e.append(...children);return e}
const number=v=>Number.isFinite(+v)?+v:0

export function friendRace({kit,id,config,net,done,chime}){
  const me=config.selfId,host=config.authority===me
  const base=races.find(r=>r.id===id)
  if(!base)return null
  const chosen=config.options?.mode
  const mode=base.mode!=='bike'&&(chosen==='car'||chosen==='scooter')?chosen:base.mode
  const race={...base,mode,rivals:[],custom:mode!==base.mode}
  const total=course(base.track??base.id).length*base.laps
  const rows=new Map(config.players.map(p=>[p.id,{id:p.id,name:p.name,color:p.color,s:-20,time:null,left:false}]))
  const others=()=>[...rows.values()].filter(r=>r.id!==me&&!r.left)
  const tell=data=>{for(const r of others())net.send({...data,sid:config.sid},r.id)}
  const here=new Set()
  let go=false,over=false,closed=false,opened=0,started=0,sent=0,drawn=0,deadline=0,timer=0,expiry=0

  const title=node('b',{textContent:base.name}),clock=node('span'),list=node('ol')
  const quit=node('button',{type:'button',textContent:'收起',hidden:true,onclick:()=>close()})
  const board=node('section',{id:'contestHud',className:'race'},node('header',{},title,clock),list,quit)
  const result=node('div',{id:'contestResult',hidden:true})

  // Gone last, then whoever is home by time, then by distance.
  const order=()=>[...rows.values()].sort((a,b)=>a.left-b.left||(a.time??1e9)-(b.time??1e9)||b.s-a.s)
  const progress=r=>r.left?'已离开':r.time!=null?clockText(r.time):Math.round(Math.max(0,Math.min(1,r.s/total))*100)+'%'
  const mine=()=>kit.mission()?.id==='race'?kit.mission():null

  function render(){
    if(closed)return
    list.replaceChildren(...order().map((r,i)=>node('li',{className:(r.id===me?'me ':'')+(r.left?'left':'')},
      node('s',{textContent:i+1}),Object.assign(node('i'),{style:`background:#${(r.color??0xffffff).toString(16).padStart(6,'0')}`}),
      node('span',{textContent:r.id===me?'我':r.name}),node('em',{textContent:progress(r)}),node('u',{textContent:r.time!=null&&!r.left?'✓':''}))))
    if(over)show()
  }
  function show(){
    const ranked=order(),at=ranked.findIndex(r=>r.id===me),self=ranked[at]
    const again=host?node('button',{type:'button',className:'main',textContent:'再跑一局',onclick:()=>done.again()}):null
    const back=node('button',{type:'button',textContent:'返回',onclick:()=>close()})
    result.replaceChildren(node('h3',{textContent:self.time==null?'这局没跑完':at===0?'冲线第一！':`第 ${at+1} 名`}),node('small',{textContent:base.name}),
      node('ol',{},...ranked.map((r,i)=>node('li',{className:r.id===me?'me':''},
        node('s',{textContent:r.time==null?'—':medals[i]??i+1}),node('span',{textContent:r.id===me?'我':r.name}),
        node('em',{textContent:r.time!=null?clockText(r.time):r.left?'中途离开':'未完赛'})))),
      node('div',{},...[again,back].filter(Boolean)),
      ...(host?[]:[node('p',{textContent:'房主可以再开一局'})]))
    result.hidden=false
  }

  function signal(){
    if(go||over)return
    go=true;started=performance.now()
    if(host)tell({t:'go'})
  }
  function settle(){
    if(over)return
    over=true
    // Whoever is still out on the road stops here.
    mine()?.timeUp?.()
    const ranked=order(),at=ranked.findIndex(r=>r.id===me)
    if(ranked[at].time!=null&&others().length){
      const prize=prizes[at]??0
      if(prize)kit.account.earn(`好友赛车 · 第 ${at+1} 名`,prize)
      chime?.(at===0?784:440,.4,.1,at===0?1568:330)
      if(at===0)kit.celebrate()
    }
    quit.hidden=true
    render()
    expiry=setTimeout(close,120000)
  }
  function check(){if(go&&[...rows.values()].every(r=>r.left||r.time!=null))settle()}
  function home(){deadline||=performance.now()+patience*1000}

  function tick(){
    const now=performance.now()
    if(!go){
      const waited=(now-opened)/1000
      if(host?waited>gather||others().every(r=>here.has(r.id)):waited>gather+4)signal()
    }else if(!over){
      const rest=deadline?Math.max(0,Math.ceil((deadline-now)/1000)):null
      clock.textContent=rest!=null?`剩 ${rest} 秒`:clockText(Math.max(0,(now-started)/1000-3))
      if(deadline&&now>=deadline)settle()
    }
    if(!over&&now-drawn>400){drawn=now;render()}
  }

  // What the race itself asks of the friends, every frame.
  const versus={
    slot:Math.max(0,config.players.findIndex(p=>p.id===me)),
    go:()=>go,
    report(s){
      rows.get(me).s=s
      const now=performance.now()
      if(now-sent>160){sent=now;tell({t:'p',s:+s.toFixed(1)})}
    },
    place:s=>1+others().filter(r=>r.time!=null||r.s>s).length,
    size:()=>1+others().length,
    others:()=>others().map(r=>net.position(r.id)).filter(Boolean),
    finish(time){
      rows.get(me).time=time;rows.get(me).s=total
      tell({t:'fin',time:+time.toFixed(2)});home();quit.hidden=false
      if(!over)kit.call('冲线！',others().some(r=>r.time==null)?'等好友跑完…':'',2)
      render();check()
    },
    leave(){tell({t:'leave'});close()}
  }

  function start(){
    document.body.append(board,result)
    opened=performance.now()
    if(!host)net.send({t:'here',sid:config.sid},config.authority)
    timer=setInterval(tick,120)
    render();tick()
  }
  function close(){
    if(closed)return
    closed=true;clearInterval(timer);clearTimeout(expiry)
    board.remove();result.remove()
    // Closed from outside while still driving: the race goes with the board.
    if(!over&&rows.get(me).time==null)mine()?.timeUp?.()
    done.closed()
  }
  function drop(from){
    const row=rows.get(from)
    if(!row||row.left)return
    row.left=true
    if(from===config.authority)signal()
    render();check()
  }
  function receive(from,d){
    const row=rows.get(from)
    if(closed||!row)return
    if(d.t==='here'){
      here.add(from)
      if(host&&go)net.send({t:'go',sid:config.sid},from)
    }else if(d.t==='go'){if(from===config.authority)signal()}
    else if(d.t==='p'){if(row.time==null)row.s=number(d.s)}
    else if(d.t==='fin'){
      if(row.time!=null||over)return
      row.time=number(d.time);row.s=total;home()
      if(rows.get(me).time==null)kit.call(`${row.name} 冲线了！`,`还有 ${patience} 秒`,2)
      render();check()
    }else if(d.t==='leave')drop(from)
    else if(d.t==='abort'&&from===config.authority&&!go){kit.ui.notice('房主那边开不了赛，这局取消。');mine()?.timeUp?.();close()}
  }

  if(!kit.race.begin(race,versus))return null
  start()
  return {receive,drop,close,get phase(){return over?'over':'play'},get watching(){return over}}
}
