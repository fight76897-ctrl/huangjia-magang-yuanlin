import {createElement,LogOut,Play,RotateCcw,Trophy} from 'lucide'
import {outdoorTennis,racketGame} from './court/racket-match.js'
import {streetBall} from './court/street-ball.js'
import {danceMeet,dragonMeet,lakeSwim} from './club-meets.js'
import {clubStory} from './club-stories.js'
import {taunt} from '../../narrative/events/taunts.js'
import './club-games.css'

// The badminton opponent. Liang Jiawen takes the pictures.
const xiaoyao={name:'小姚',look:{female:true,hair:3,layer:4,lower:4,tint:0xf78c55,shoe:3,face:11,design:13,accent:0xfff3dc}}
export const clubActivities=[
  {kind:'clubDance',title:'街舞社合练',venue:'秋实堂一栋',site:3,room:'一楼舞房',goal:'按顺序敲方向键，球到框里按空格；合拍 10 小节过关',
    npcId:'xu-xinyi',npcName:'许欣怡',invite:'五、六、七、八！镜子前刚好空了一个位置，要不要和我排一段双人舞？'},
  {kind:'clubBattle',title:'街舞社挑战',venue:'秋实堂一栋',site:3,room:'一楼舞房',goal:'四段越来越快，方向键 + 空格，分数超过许欣怡就赢',
    npcId:'xu-xinyi',npcName:'许欣怡',invite:'我把四段副歌接在一起了，一段比一段快。来场对舞，看看谁能跟到最后？'},
  {kind:'clubBasket',title:'篮球单挑',venue:'综合馆',site:7,room:'主球场',goal:'突破、变向、投篮，回防抢断封盖，先得 11 分',
    npcId:'chen-yuhang',npcName:'陈宇航',invite:'刚练完罚球，正缺个人防我。打半场吗？十一分定胜负，你先攻。'},
  {kind:'clubBadminton',title:'羽毛球单打',venue:'综合馆',site:7,room:'羽毛球室',goal:'跑到落点，按住方向调动对手，先得 7 分',
    npcId:'liang-jiawen',npcName:'梁嘉文',foe:xiaoyao,invite:'我把相机架在场边了。小姚正缺个对手，你上场打一局，我来拍扣杀那一瞬？'},
  {kind:'clubTable',title:'乒乓球擂台',venue:'综合馆',site:7,room:'社团活动室',goal:'落台后出手，左右变线，先得 7 分',
    npcId:'zhou-yuan',npcName:'周予安',invite:'这一章终于背完了。我去拿球拍，咱们在这儿打个七分擂台？'},
  {kind:'clubTrail',title:'校园定向越野',venue:'运动场',site:null,room:null,goal:'看指北针，在真实校园里找齐六个点标',mission:true,
    npcId:'huang-zixuan',npcName:'黄子轩',invite:'今天不绕圈了。六个点标，我藏在校园里了，只给指北针和一句提示。欧阳和小邱也报了名，来不来？'},
  {kind:'clubDragon',title:'龙舟队竞渡',venue:'景湖',site:null,room:null,goal:'听鼓手号令，左右桨协力冲线',
    npcId:'a-ze',npcName:'阿泽',invite:'岸边还有一件救生衣，船上还差一位桨手。上船跟大伙儿划一程吗？'},
  {kind:'clubSwim',title:'景湖游泳赛',venue:'景湖',site:null,room:null,goal:'看节奏条左右交替划水，气快没了就换气，抢先游完 40 米',
    npcId:'a-ze',npcName:'阿泽',invite:'今天的赛道从这儿到红浮标，正好四十米。咱俩各占一条泳道，比一场？'},
  {kind:'clubTennis',title:'网球对抗',venue:'网球场',site:null,room:null,goal:'先发球，再把对手调动到两侧，先赢两局',open:true,
    npcId:'cheng-yifan',npcName:'程亦凡',look:{female:false,hair:2,layer:4,lower:2,access:8,shoe:2,tint:0xf1ede0,design:4,accent:0x2f6a72},invite:'风停了，正好打一盘。先赢两局的请喝冻柠茶，来不来？'}
]
// Knocking a shuttle about with whoever is in the hall. Not a club event.
const practice={kind:'badmintonRally',title:'羽毛球练习',venue:'综合馆',site:7,room:'羽毛球室',goal:'先发球，跑到落点再回球，先得 7 分',open:true,
  npcName:xiaoyao.name,foe:xiaoyao}
const activityOf=kind=>[...clubActivities,practice].find(a=>a.kind===kind)
const games={clubDance:danceMeet,clubBattle:danceMeet,clubBasket:streetBall,
  clubBadminton:racketGame('badminton',{x:4.22,y:0,z:0}),clubTable:racketGame('table',{x:0,y:0,z:0}),clubTennis:racketGame('tennis',outdoorTennis),badmintonRally:racketGame('badminton',({court})=>({x:court?.x??4.22,y:0,z:0})),clubDragon:dragonMeet,clubSwim:lakeSwim}
export const isClubGame=kind=>Object.hasOwn(games,kind)

function controls(activity){
  const panel=document.createElement('section')
  panel.id='clubGame';panel.dataset.kind=activity.kind;panel.ariaLabel=activity.title
  panel.innerHTML=`<header><div><h2></h2><span class="cg-best"></span></div>
    <button type="button" class="cg-exit" aria-label="退出比赛">退出</button></header>
    <div class="cg-score"><strong></strong><span></span></div>
    <div class="cg-deck"><div class="cg-brief">
      <div class="cg-story" aria-live="polite"><b></b><span></span></div>
      <div class="cg-cue" role="status"></div></div>
      <div class="cg-meter" hidden><i></i><b></b></div>
      <div class="cg-actions"></div></div>`
  const find=s=>panel.querySelector(s),exit=find('.cg-exit'),best=find('.cg-best')
  find('h2').textContent=activity.title
  exit.prepend(createElement(LogOut));best.append(createElement(Trophy),document.createElement('span'))
  const buttons=[-1,0,1].map(dir=>{
    const b=document.createElement('button')
    b.type='button';b.dataset.dir=dir
    b.append(document.createElement('span'),document.createElement('kbd'))
    b.lastChild.textContent=['A / ←','空格','D / →'][dir+1]
    find('.cg-actions').append(b)
    return b
  })
  document.body.append(panel)
  const aside=document.createElement('span')
  aside.className='cg-aside';aside.hidden=true;best.after(aside)
  return {panel,exit,buttons,best:best.lastChild,aside,story:find('.cg-story'),score:find('strong'),stat:find('.cg-score span'),cue:find('.cg-cue'),
    meter:find('.cg-meter'),zone:find('.cg-meter i'),marker:find('.cg-meter b')}
}

// The host owns room transitions, Escape and Space/E. Additional direction
// keys belong to the active match only. All clocks use the host's simulation dt.
export function createClubGames(ctx){
  const {kind,state,hero,host,camera,finish,versus}=ctx
  const activity=activityOf(kind)
  if(!activity)throw Error('Unknown club event '+kind)
  const scene=state.inside?.scene??ctx.scene
  const memory=state.memory,story=clubStory(kind,memory)
  const saved=[hero.root,host?.root,camera].filter(Boolean).map(o=>({
    o,p:o.position.clone(),rotation:o===camera?o.quaternion.clone():o.rotation.clone(),visible:o.visible
  }))
  const fov=camera.fov
  const ui=controls(activity)
  const game=games[kind]({...ctx,scene,activity,memory,chime:ctx.chime??(()=>{}),deck:ui.panel.querySelector('.cg-deck')})
  let mode='ready',best=memory?.get(kind+'Best')??0,time=0,replyTime=0,again=0
  let plays=memory?.get(kind+'Plays')??0,wins=memory?.get(kind+'Wins')??0,losses=memory?.get(kind+'Losses')??0
  if(host&&kind!=='clubDance'&&kind!=='clubBattle')host.root.visible=false
  hero.root.visible=true
  const text=(node,value)=>{if(node.textContent!==value)node.textContent=value}
  function prompt(label,icon,line){
    ui.panel.dataset.mode=mode;ui.meter.hidden=true
    // A game with its own pads puts them away between rounds.
    game.stage?.(false);ui.panel.removeAttribute('data-board')
    ui.story.dataset.line=line;ui.story.firstChild.textContent=activity.foe?.name??activity.npcName;ui.story.lastChild.textContent=story[line]
    ui.story.hidden=false;ui.aside.hidden=true;ui.best.parentElement.hidden=false
    for(const [i,b] of ui.buttons.entries())b.hidden=i!==1
    ui.buttons[1].firstChild.replaceChildren(createElement(icon),label)
    text(ui.best,`最佳 ${best}`)
  }
  function complete({score,won,summary}){
    mode='done';best=Math.max(score,best);ui.panel.removeAttribute('data-free')
    // A last beat key that lands late must not start the song over.
    again=performance.now()+(game.guard??0)
    // A contest keeps its own score and leaves the club's record alone.
    if(versus){
      text(ui.score,'游完了');text(ui.stat,'');text(ui.cue,summary)
      again=performance.now()+900
      prompt('返回',LogOut,'win');ui.story.hidden=true
      return ctx.chime?.(660,.35,.08,1046)
    }
    const first=won&&wins===0
    plays++;if(won)wins++
    memory?.set(kind,score);memory?.set(kind+'Best',best)
    memory?.set(kind+'Plays',plays)
    if(won)memory?.set(kind+'Wins',wins)
    text(ui.score,first?'首胜':won?'胜出':'挑战结束');text(ui.stat,`${score} 分`);text(ui.cue,summary)
    prompt('再来一局',RotateCcw,first?'first':won?'win':'loss')
    if(!won){
      losses++;memory?.set(kind+'Losses',losses)
      const words=taunt(kind,losses);if(words)ui.story.lastChild.textContent=words
    }
    ctx.chime?.(won?660:277,.35,.08,won?1046:165)
    const invited=ctx.onResult?.({kind,score,best,won,summary})
    if(kind==='clubBasket'&&invited&&ctx.onDinner){
      const row=document.createElement('div')
      row.className='cg-dinner'
      for(const [name,action] of [['约饭',ctx.onDinner],['迟啲先',()=>row.remove()]]){
        const button=document.createElement('button');button.textContent=name;button.onclick=action;row.append(button)
      }
      ui.story.after(row)
    }
  }
  function update(t,dt){
    if(mode==='disposed'||state.paused)return
    time=t
    // A contest sets everybody off together.
    if(versus&&mode==='ready'&&versus.go())return press(0)
    const view=game.update(t,mode==='play'?dt:0)
    if(mode!=='play')return
    if(view.result)return complete(view.result)
    if(replyTime>0){
      replyTime=Math.max(0,replyTime-dt)
      if(!replyTime){ui.aside.hidden=true;ui.best.parentElement.hidden=false}
    }
    ui.panel.toggleAttribute('data-free',!!view.free)
    if(view.free){for(const b of ui.buttons)b.hidden=true;return}
    text(ui.score,view.score);text(ui.stat,view.stat);text(ui.cue,view.cue)
    ui.panel.dataset.phase=view.phase;ui.panel.toggleAttribute('data-board',!!view.board)
    for(const [i,b] of ui.buttons.entries()){
      b.hidden=!view.buttons[i]
      text(b.firstChild,view.buttons[i]||'')
      b.classList.toggle('cg-lit',view.focus===i-1)
    }
    ui.meter.hidden=view.meter==null
    if(!ui.meter.hidden){
      const [left,right]=view.zone??[0,0]
      ui.zone.style.left=100*left+'%';ui.zone.style.width=100*(right-left)+'%'
      ui.marker.style.left=100*Math.max(0,Math.min(1,view.meter))+'%'
    }
  }
  function press(direction=0){
    if(mode==='disposed'||state.paused||![-1,0,1].includes(direction))return
    if(mode!=='play'){
      if(direction||performance.now()<again)return
      if(versus&&mode==='done'){dispose();return finish()}
      if(versus&&!versus.go())return
      if(mode==='done'&&game.say)game.say(story.again)
      else if(mode==='done'){
        ui.aside.textContent=`${activity.foe?.name??activity.npcName} · ${story.again}`
        ui.aside.hidden=false;ui.best.parentElement.hidden=true;replyTime=2.4
      }
      mode='play';ui.panel.dataset.mode=mode;ui.story.hidden=true
      ui.panel.querySelector('.cg-dinner')?.remove()
      game.reset(plays);game.stage?.(true);ctx.chime?.(440,.13,.06,659)
    }else game.press(direction)
    update(time,0)
  }
  function key(event){
    if(event.altKey||event.ctrlKey||event.metaKey||event.isComposing||game.free)return
    const direction={KeyA:-1,ArrowLeft:-1,KeyD:1,ArrowRight:1,ArrowUp:0,KeyW:0}[event.code]
    if(direction===undefined)return
    event.preventDefault()
    if(!event.repeat)press(direction)
  }
  function dispose(){
    if(mode==='disposed')return
    mode='disposed';window.removeEventListener('keydown',key);ui.panel.remove()
    for(const b of [...ui.buttons,ui.exit])b.onclick=b.onpointerdown=null
    game.dispose()
    for(const {o,p,rotation,visible} of saved){
      o.position.copy(p);o.visible=visible
      if(o===camera)o.quaternion.copy(rotation)
      else o.rotation.copy(rotation)
    }
    camera.fov=fov;camera.updateProjectionMatrix();camera.updateMatrixWorld()
    hero.animate(time,0,0,false,0)
  }
  window.addEventListener('keydown',key)
  ui.buttons.forEach((b,i)=>{
    // Score the contact, not the release of a long tap. Keyboard and assistive
    // clicks have no pointer click count and must still activate the control.
    b.onpointerdown=e=>{if(e.button===0&&e.isPrimary)press(i-1)}
    b.onclick=e=>{if(e.detail===0)press(i-1)}
  })
  ui.exit.onclick=()=>{dispose();finish()}
  game.reset(plays);update(0,0);text(ui.score,activity.venue);text(ui.stat,activity.room||'社团联赛')
  text(ui.cue,activity.goal);prompt(versus?'等待开始…':'开始',Play,plays?'rematch':'intro')
  if(versus)ui.story.hidden=true
  return {press,update,dispose,get mode(){return mode},get inner(){return game}}
}
