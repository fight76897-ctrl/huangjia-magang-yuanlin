import {createElement,Star,Shuffle,Trophy,History,LayoutGrid,BookOpen,Pause,ChevronsRight,Eye} from 'lucide'
import {eligible,details,levels,startCup,scoreCup,roadDecisions} from './tour.js'
import './tour.css'

const make=(tag,cls='',text='')=>Object.assign(document.createElement(tag),{className:cls,textContent:text})
function button(label,icon,run,compact=false){
  const b=make('button','tour-action')
  b.type='button';b.title=label;b.setAttribute('aria-label',label)
  if(icon)b.append(createElement(icon,{'aria-hidden':'true'}))
  if(!compact)b.append(label)
  b.onclick=()=>{b.blur();run(b)}
  return b
}
const option=(text,value)=>new Option(text,String(value))
function select(label,list,chosen,change){
  const input=make('select','tour-select')
  input.setAttribute('aria-label',label);input.title=label
  for(const [key,text] of list)input.add(option(text,key))
  input.value=String(chosen);input.onchange=()=>change(input.value)
  return input
}
export function tourLobby({body,nav,games,book,play,canHost,available,refresh}){
  const bar=make('div','tour-bar'),tabs=make('div','tour-tabs'),cup=make('div','tour-cup')
  let filter='all',level='normal',seats=4,size=3
  const modes=[['all','全部',LayoutGrid],['recent','最近',History],['favorites','收藏',Star]]
  const recent=()=>book.recent()
  const allowed=g=>eligible(g.id)&&available(g)
  const idMap=new Map(games.map(g=>[g.id,g]))
  const choices=()=>filter==='recent'?recent().map(id=>idMap.get(id)).filter(Boolean):games.filter(g=>filter==='all'||book.read(g.id,'favorite'))
  const choose=()=>{
    const list=choices().filter(allowed)
    if(list.length)play(list[Math.floor(Math.random()*list.length)])
  }
  const random=button('随机一局',Shuffle,choose)
  random.classList.add('tour-random')
  const begin=button('派对杯',Trophy,()=>{
    if(!canHost())return
    const plan=startCup(Math.floor(Math.random()*2**31),size,seats)
    play(idMap.get(plan.order[0]),{cup:plan,stake:0,seats,level,side:'against'})
  })
  begin.classList.add('tour-begin')
  const field=select('派对杯人数',Array.from({length:7},(_,i)=>[i+2,`${i+2} 人`]),seats,n=>seats=Number(n))
  const length=select('派对杯赛程',[[3,'3 站'],[5,'5 站']],size,n=>size=Number(n))
  const bots=select('AI 难度',levels.map(([v,t])=>[v,'AI · '+t]),level,v=>level=v)
  cup.append(bots,field,length,begin)
  for(const [key,label,icon] of modes){
    const b=button(label,icon,()=>{filter=key;refresh();body.scrollTop=0})
    b.dataset.filter=key;tabs.append(b)
  }
  tabs.append(random);bar.append(tabs,cup);nav.after(bar)
  return {
    get level(){return level},reset(){filter='all'},hide(){bar.hidden=true},
    draw(all,card){
      bar.hidden=false;nav.hidden=filter!=='all'
      for(const b of tabs.querySelectorAll('[data-filter]'))b.setAttribute('aria-pressed',String(filter===b.dataset.filter))
      begin.disabled=field.disabled=length.disabled=!canHost()
      begin.title=begin.disabled?'联机派对杯由房主发起':'派对杯 · 赛程随机且不重复'
      const list=choices();random.disabled=!list.some(allowed)
      if(filter==='all')body.replaceChildren(...all())
      else if(list.length)body.replaceChildren(...list.map(card))
      else body.replaceChildren(make('p','tour-empty',filter==='recent'?'还没有玩过的项目':'还没有收藏的项目'))
    },
    decorate(item,game){
      const meta=details(game.id)
      if(!meta)return
      const data=make('small','tour-meta',`2–8 人 · ${meta.time} · ${meta.touch}`)
      const star=button('收藏 '+game.name,Star,b=>{
        book.favorite(game.id);sync(b)
        if(filter==='favorites')refresh()
      },true)
      function sync(b){
        const marked=!!book.read(game.id,'favorite')
        b.setAttribute('aria-pressed',String(marked));b.title=(marked?'取消收藏 ':'收藏 ')+game.name
      }
      star.classList.add('tour-star');sync(star);item.classList.add('tour-game')
      item.querySelector('h3').after(data);item.append(star)
    }
  }
}

const number=n=>Number.isFinite(n)?String(+n.toFixed(1)):'0'
const fmt=(game,n)=>['crown','zone'].includes(game.id)?number(n)+' 秒':game.id==='territory'?number(n)+' 格':number(n)+' 分'
export function roundUI(round,book,done,next){
  const {game,config}=round,{options,players,selfId,authority}=config,host=selfId===authority
  const cup=options.cup,online=players.some(p=>!p.bot&&p.id!==selfId)
  let summary=null,board=null,closed=false
  const settle=done.result,close=done.closed
  done.result=(win,completed=true)=>{
    if(closed)return ''
    if(!summary)summary={receipt:settle?.(win,completed),win,completed}
    return summary.receipt
  }
  done.closed=()=>{closed=true;close?.()}
  done.tour={
    online,book,first:!book.read(game.id,'tutorial'),goal:details(game.id).goal,
    label:cup?`杯赛 ${cup.index+1}/${cup.order.length}`:'',
    record(rank,score,winners,draw){
      if(closed||!summary?.completed||board)return
      const place=rank.indexOf(selfId)+1
      const best=book.finish(game.id,place,score,summary.win===1)
      const standings=cup?scoreCup(cup,players,rank,winners,draw):null
      round.cupResult=standings
      board={place,best,score,standings}
    },
    result(root,buttons){
      if(!board||closed||root.querySelector('.tour-report'))return
      const {place,score,best,standings}=board,stats=make('section','tour-report')
      const xp=options.stake?0:Number.isFinite(done.xp)?done.xp:0
      stats.append(make('strong','','第 '+place+' 名 · '+fmt(game,score)),
        make('span','',`最佳第 ${best.best} 名 · ${fmt(game,best.high)}${best.record?' · 新纪录':''}`),
        make('span','tour-xp',`本局声望 +${xp}`))
      root.classList.add('tour-result')
      if(standings){
        const {standings:rows,final}=standings
        stats.append(make('strong','tour-cup-title',final?'派对杯 · 颁奖台':`派对杯 · 第 ${cup.index+1}/${cup.order.length} 站`))
        const podium=make('section',final?'tour-podium':'tour-points')
        for(const [i,row] of rows.entries()){
          const line=make('span',row.id===selfId?'tour-mine':'')
          line.append(make('b','',`${i+1}. ${row.id===selfId?'我':row.name}`),make('small','',`${row.points} 分 (+${row.gain})`))
          podium.append(line)
        }
        stats.append(podium)
        const again=buttons.querySelector('button.main')
        if(again){again.textContent=host?(final?'再赛一杯':'下一站'):'等待房主';again.disabled=!host}
      }else if(host){
        const other=button('换下一款',Shuffle,()=>next(round))
        buttons.insertBefore(other,buttons.lastElementChild)
      }
      root.insertBefore(stats,buttons)
    }
  }
}

// The tutorial never extends a network countdown. Solo review freezes the actual local update loop.
export function guide(root,game,tour,rules,tools,finish){
  const page=make('section','tour-guide'),label=make('b','',game.name+' · '+tour.goal)
  page.hidden=true;page.setAttribute('role','dialog');page.setAttribute('aria-label',game.name+' 玩法')
  const body=make('p','',rules||game.rules||game.brief),row=make('div','tour-guide-controls')
  const resume=button('继续',null,()=>hide())
  const back=button('退出本局',null,()=>{hide();finish()})
  row.append(resume,back);page.append(label,body,row);root.append(page)
  const open=button(tour.online?'回顾规则':'暂停和回顾',tour.online?BookOpen:Pause,()=>show(false),true)
  open.classList.add('tour-help');tools.append(open)
  let paused=false,first=false,elapsed=0
  function hide(){
    page.hidden=true;paused=false
    if(first){tour.book.teach(game.id);first=false}
  }
  function show(initial){
    if(!page.hidden){hide();return}
    first=initial;elapsed=0;page.hidden=false;paused=!initial&&!tour.online
    resume.textContent=initial?'跳过教学':tour.online?'返回比赛':'继续'
    back.hidden=initial
    label.textContent=game.name+' · '+tour.goal+(tour.online&&!initial?'（联机继续中）':'')
  }
  if(tour.first)show(true)
  return {
    get paused(){return paused},get showing(){return !page.hidden},
    review:()=>show(false),hide,
    tick(dt){if(first&&(elapsed+=dt)>=3.5)hide()},
    finish(){hide();open.remove();page.remove()}
  }
}

export function watchTools(tools,switchView,fast){
  const cycle=button('切换观战',Eye,switchView,true),speed=button('仅剩 AI 时快进',ChevronsRight,b=>{
    b.setAttribute('aria-pressed',String(fast()))
  },true)
  cycle.classList.add('tour-watch');speed.classList.add('tour-speed')
  cycle.hidden=speed.hidden=true;tools.append(cycle,speed)
  return (watching,allow)=>{cycle.hidden=!watching;speed.hidden=!allow}
}

// Missions own the road clock, physics and rewards. Keep this UI local; never send functions over MP.
export function roadTour(game,book,level,next,{online=false,host=true}={}){
  let panel,lesson,finished=false
  const stop=()=>{lesson?.finish();panel?.remove();lesson=panel=null}
  return {
    decisions:seed=>roadDecisions(seed,level),
    start(quit){
      stop();finished=false;book.start(game.id)
      panel=make('section','tour-road');document.body.append(panel)
      lesson=guide(panel,game,{book,online,goal:details(game.id).goal,first:!book.read(game.id,'tutorial')},
        `${game.brief}　${document.body.classList.contains('hud-touch')?'左摇杆控制方向，点刹车减速':'W 加速，A / D 转向，空格刹车'}。按顺序穿过检查点，用时最短获胜。`,panel,quit)
    },
    tick(dt){lesson?.tick(dt);return !!lesson?.paused},
    stop,
    result({place,seconds,xp,root,buttons}){
      stop()
      if(finished||!(seconds>0)||!Number.isFinite(seconds)||!Number.isInteger(place)||place<1||place>8)return
      finished=true
      const time=Math.round(seconds*100),best=book.finish(game.id,place,-time,place===1)
      const report=make('section','tour-report')
      report.append(make('strong','',`第 ${place} 名 · ${seconds.toFixed(2)} 秒`),
        make('span','',`最佳第 ${best.best} 名 · ${(-best.high/100).toFixed(2)} 秒`),
        make('span','tour-xp',`本局声望 +${Number.isFinite(xp)?xp:0}`))
      root.classList.add('tour-result');buttons.before(report)
      if(host)buttons.append(button('换下一款',Shuffle,next))
    }
  }
}
