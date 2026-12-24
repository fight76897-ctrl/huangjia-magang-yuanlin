// The dance floor's screen: the arrows of the bar, the ball running to the mark,
// the verdict, and pads for touch. It also keeps the music.
import {createPlay,makeChart,wanted,beatAt} from './rhythm.js'
import './rhythm-board.css'

const GLYPH={left:'←',down:'↓',up:'↑',right:'→'}
const CODES={ArrowLeft:'left',KeyA:'left',ArrowDown:'down',KeyS:'down',ArrowUp:'up',KeyW:'up',ArrowRight:'right',KeyD:'right'}
const BEAT=['Space','KeyJ','Enter','NumpadEnter']
const WORDS={perfect:'PERFECT',great:'GREAT',good:'GOOD',bad:'BAD',miss:'MISS'}

export {makeChart}

export function rhythmBoard({chart,chime=()=>{},onResult,onKey,parent=document.body}){
  const play=createPlay(chart)
  const root=document.createElement('div');root.className='rb'
  root.innerHTML=`<div class="rb-judge" aria-live="polite"><b></b><span></span></div>
    <div class="rb-keys"></div>
    <div class="rb-bar" aria-hidden="true"><i class="rb-zone"></i><i class="rb-ball"></i></div>
    <div class="rb-pad"></div>`
  parent.append(root)
  const find=s=>root.querySelector(s),judgeBox=find('.rb-judge'),word=judgeBox.firstChild,sub=judgeBox.lastChild
  const keys=find('.rb-keys'),bar=find('.rb-bar'),ball=find('.rb-ball'),pad=find('.rb-pad')
  let now=-4*chart.beat,shown=-1,shownProgress=-1,lastPulse='',heard=-5,active=true,clear=0

  function say(text,tone,note=''){
    word.textContent=text;sub.textContent=note;judgeBox.dataset.tone=tone
    judgeBox.classList.remove('pop');void judgeBox.offsetWidth;judgeBox.classList.add('pop')
    clearTimeout(clear);clear=setTimeout(()=>judgeBox.classList.remove('pop'),900)
  }
  function report(result){
    const {kind,combo,points}=result
    say(WORDS[kind],kind,kind==='miss'?'':combo>1?`${combo} 连击 · +${points}`:`+${points}`)
    if(kind==='miss')chime(196,.18,.05,98)
    else chime(kind==='perfect'?1175:kind==='great'?988:784,.14,.06,kind==='perfect'?1568:1175)
    onResult?.(result,play.stats)
    draw()
  }
  function press(dir){
    if(!active||play.done)return
    const outcome=play.input(dir)
    if(outcome==='ignored')return
    if(outcome==='wrong'){keys.classList.remove('shake');void keys.offsetWidth;keys.classList.add('shake');chime(220,.09,.05,160)}
    else chime(440+play.progress*55,.05,.035,520+play.progress*55)
    onKey?.(dir,outcome)
    draw()
  }
  function beat(){
    if(!active||play.done)return
    const result=play.beat(now)
    if(result==='early')say('早了','early')
    else if(result)report(result)
  }

  function draw(){
    const i=play.index,round=chart.rounds[i],progress=play.progress
    if(i!==shown){
      shown=i;shownProgress=-1
      keys.replaceChildren(...(round?.arrows??[]).map(a=>{
        const key=document.createElement('span');key.textContent=GLYPH[a.d]
        key.className=a.rev?'rev':'';key.title=a.rev?'反向：按 '+GLYPH[wanted(a)]:''
        return key
      }))
      root.dataset.reverse=round?.arrows.some(a=>a.rev)?'1':''
    }
    if(progress!==shownProgress){
      shownProgress=progress
      const kids=keys.children
      for(let k=0;k<kids.length;k++){
        kids[k].classList.toggle('done',k<progress);kids[k].classList.toggle('next',k===progress)
      }
      keys.classList.toggle('ready',!!round&&progress===round.arrows.length)
    }
  }

  // Count in, then four beats a bar with a simple bass line under it.
  function music(){
    const whole=Math.floor(beatAt(chart,now)+1e-6)
    if(whole<=heard||now>chart.end)return
    heard=whole
    if(whole<0){chime(whole===-1?880:660,.1,.05);say(String(-whole),'count','准备');return}
    const bar=Math.floor(whole/4)
    chime([131,175,196,147][bar%4]*(whole%4===2?1.5:1),.24,.07,62)
    chime(whole%2?988:330,.06,.028,whole%2?392:164)
    if(whole%4===3)chime(523,.07,.03,784)
  }

  function update(time){
    now=time
    music()
    for(const result of play.advance(now))report(result)
    draw()
    const round=chart.rounds[play.index]
    // The mark sits three quarters along; the ball waits at the start of a new bar.
    const p=round?Math.max(0,Math.min(1,(now-round.bar)/(round.beat*4))):0
    ball.style.left=p*100+'%'
    const beats=beatAt(chart,now)
    const pulse=Math.max(0,1-4*Math.abs(beats-Math.round(beats))).toFixed(2)
    if(pulse!==lastPulse){lastPulse=pulse;bar.style.setProperty('--pulse',pulse)}
  }

  for(const [dir,label] of [['left','←'],['down','↓'],['up','↑'],['right','→'],['beat','节拍']]){
    const button=document.createElement('button');button.type='button';button.dataset.k=dir
    button.innerHTML=dir==='beat'?'节拍<kbd>空格</kbd>':label
    button.setAttribute('aria-label',dir==='beat'?'节拍（空格）':'方向 '+label)
    const act=()=>dir==='beat'?beat():press(dir)
    button.onpointerdown=e=>{e.preventDefault();act()}
    button.onclick=e=>{if(e.detail===0)act()}
    pad.append(button)
  }
  const keydown=e=>{
    if(!active||e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return
    const dir=CODES[e.code]
    if(dir){e.preventDefault();if(!e.repeat)press(dir)}
    else if(BEAT.includes(e.code)){e.preventDefault();if(!e.repeat)beat()}
  }
  window.addEventListener('keydown',keydown)
  draw()

  return {
    element:root,update,press,beat,play,say,
    get done(){return play.done},
    set active(on){active=on;root.classList.toggle('off',!on)},
    dispose(){clearTimeout(clear);window.removeEventListener('keydown',keydown);root.remove()}
  }
}
