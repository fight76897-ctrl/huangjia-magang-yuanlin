// Stick, shot buttons, score and shouts for the court games. The club panel
// around it keeps the greeting, the result and the way out.
import './court-pad.css'

const own=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']
export function courtPad(actions,{hint}){
  const pad=document.createElement('section'),keys=new Set(),held=new Map()
  pad.id='courtPad';pad.hidden=true
  pad.innerHTML=`<div class="cp-board"><b></b><div><i></i><span></span><i></i></div><b></b></div><p class="cp-info"></p><p class="cp-say"><b></b><span></span></p><div class="cp-shout"><b></b><span></span></div>
    <p class="cp-hint"></p><div class="cp-stick"><i></i></div><div class="cp-actions"></div><div class="cp-meter" hidden><i></i><b></b></div>`
  const find=s=>pad.querySelector(s),stick=find('.cp-stick'),knob=stick.firstElementChild,board=pad.querySelectorAll('.cp-board b'),games=pad.querySelectorAll('.cp-board i'),names=find('.cp-board span')
  const listeners=[];let axis={x:0,z:0},pointer=null,press=()=>{},release=()=>{},shoutAt=0,sayAt=0,mouse=null
  const touch=()=>document.documentElement.classList.contains('hud-touch')||document.body.classList.contains('hud-touch')||matchMedia('(pointer:coarse)').matches
  const buttons=actions.map(({id,name,key,code,main})=>{
    const b=document.createElement('button');b.type='button';b.className=main?'main':'';b.innerHTML=`<span>${name}</span><kbd>${key}</kbd>`;b.setAttribute('aria-label',name)
    b.onpointerdown=e=>{e.preventDefault();try{b.setPointerCapture(e.pointerId)}catch{}down(id)}
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>up(id)
    b.onclick=e=>{if(e.detail===0){down(id);up(id)}}
    find('.cp-actions').append(b);return b
  })
  function down(id){if(held.has(id))return;held.set(id,true);press(id)}
  function up(id){if(!held.delete(id))return;release(id)}
  function on(node,type,fn,options){node.addEventListener(type,fn,options);listeners.push(()=>node.removeEventListener(type,fn,options))}
  on(window,'keydown',e=>{
    if(pad.hidden||e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return
    if(own.includes(e.code)){e.preventDefault();keys.add(e.code);return}
    const a=actions.find(a=>a.code.includes(e.code))
    if(a){e.preventDefault();if(!e.repeat)down(a.id)}
  })
  on(window,'keyup',e=>{keys.delete(e.code);const a=actions.find(a=>a.code.includes(e.code));if(a)up(a.id)})
  on(window,'blur',()=>{keys.clear();for(const id of [...held.keys()])up(id)})
  // With a mouse: point to aim, and the buttons swing (an action names its own).
  const clicked=new Map()
  on(window,'pointermove',e=>{if(e.pointerType==='mouse')mouse={x:e.clientX,y:e.clientY}})
  on(window,'pointerdown',e=>{
    if(pad.hidden||e.pointerType!=='mouse'||e.target.id!=='scene')return
    mouse={x:e.clientX,y:e.clientY}
    const a=actions.find(a=>a.button===e.button)
    if(a){e.preventDefault();clicked.set(e.button,a.id);down(a.id)}
  })
  on(window,'pointerup',e=>{const id=clicked.get(e.button);if(id){clicked.delete(e.button);up(id)}})
  on(window,'contextmenu',e=>{if(!pad.hidden&&e.target.id==='scene')e.preventDefault()})
  function drag(e){
    const r=stick.getBoundingClientRect(),x=(e.clientX-r.left-r.width/2)/(r.width*.34),z=(e.clientY-r.top-r.height/2)/(r.height*.34),d=Math.max(1,Math.hypot(x,z))
    axis={x:x/d,z:z/d};knob.style.transform=`translate(${axis.x*r.width*.3}px,${axis.z*r.height*.3}px)`
  }
  stick.onpointerdown=e=>{if(pointer!=null)return;pointer=e.pointerId;try{stick.setPointerCapture(pointer)}catch{}drag(e)}
  stick.onpointermove=e=>{if(e.pointerId===pointer)drag(e)}
  stick.onpointerup=stick.onpointercancel=stick.onlostpointercapture=e=>{if(e.pointerId!==pointer)return;pointer=null;axis={x:0,z:0};knob.style.transform=''}
  document.body.append(pad)
  const text=(node,value)=>{if(node.textContent!==value)node.textContent=value}
  return {
    listen(p,r){press=p;release=r},
    get stick(){
      const x=+(keys.has('KeyD')||keys.has('ArrowRight'))-+(keys.has('KeyA')||keys.has('ArrowLeft'))+axis.x,z=+(keys.has('KeyS')||keys.has('ArrowDown'))-+(keys.has('KeyW')||keys.has('ArrowUp'))+axis.z
      const d=Math.max(1,Math.hypot(x,z));return {x:x/d,z:z/d}
    },
    held:id=>held.has(id),
    get touch(){return touch()},
    // Where the mouse points on screen, once one has moved.
    get mouse(){return mouse},
    show(on){pad.hidden=!on;if(!on){keys.clear();held.clear();clicked.clear();axis={x:0,z:0}}},
    score(a,b,label,ga='',gb=''){text(board[0],a);text(board[1],b);text(names,label);text(games[0],ga);text(games[1],gb)},
    info(value){text(find('.cp-info'),value)},
    // Hints name keys or the stick, whichever is in use.
    hint(value=hint){const n=find('.cp-hint');text(n,value?.keys?value[touch()?'touch':'keys']:value||'');n.hidden=!value},
    shout(title,sub='',tone=''){const n=find('.cp-shout');n.firstElementChild.textContent=title;n.lastElementChild.textContent=sub;n.dataset.tone=tone;n.classList.remove('pop');void n.offsetWidth;n.classList.add('pop');clearTimeout(shoutAt);shoutAt=setTimeout(()=>n.classList.remove('pop'),1150)},
    // The opponent has something to say.
    say(name,words){const n=find('.cp-say');n.firstElementChild.textContent=name;n.lastElementChild.textContent=words;n.classList.add('on');clearTimeout(sayAt);sayAt=setTimeout(()=>n.classList.remove('on'),2600)},
    lit(id,on){const i=actions.findIndex(a=>a.id===id);buttons[i].classList.toggle('lit',on)},
    // A bar beside the player: value and the good zone from 0 to 1.
    meter(value,from=0,to=0,x=0,y=0){
      const m=find('.cp-meter');m.hidden=value==null;if(value==null)return
      m.style.left=x+'px';m.style.top=y+'px';m.firstElementChild.style.bottom=from*100+'%';m.firstElementChild.style.height=(to-from)*100+'%';m.lastElementChild.style.height=value*100+'%'
      m.classList.toggle('good',value>=from&&value<=to)
    },
    label(id,name){text(buttons[actions.findIndex(a=>a.id===id)].firstElementChild,name)},
    dispose(){clearTimeout(shoutAt);clearTimeout(sayAt);for(const off of listeners)off();pad.remove()}}
}
