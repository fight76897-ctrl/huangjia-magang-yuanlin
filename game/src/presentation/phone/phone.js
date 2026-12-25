// The player's phone: a lock-free home screen, apps that draw into it, and
// banners that slide in while the campus keeps moving.
import {createElement,Smartphone,ChevronLeft,Wifi,Signal,BatteryFull,X} from 'lucide'
import './phone.css'

const icon=(glyph,cls)=>{const e=createElement(glyph,{'aria-hidden':'true'});if(cls)e.classList.add(cls);return e}
export function el(tag,props={},...children){
  const node=document.createElement(tag)
  for(const [key,value] of Object.entries(props)){
    if(value==null||value===false)continue
    if(key==='class')node.className=value
    else if(key==='style')node.style.cssText=value
    else if(key.startsWith('on'))node[key]=value
    else if(key==='text')node.textContent=value
    else node.setAttribute(key,value===true?'':value)
  }
  node.append(...children.flat(Infinity).filter(c=>c!=null&&c!==false))
  return node
}
export const glyph=icon

const clock=h=>[Math.floor(h),Math.floor(h*60)%60].map(n=>String(n).padStart(2,'0')).join(':')
const moods=[[5,'天刚亮'],[8,'上午好'],[11.5,'中午好'],[13.5,'下午好'],[18,'傍晚好'],[21.5,'夜深了']]

export function createPhone({state,box,apps,clear,chime,place,hand,extra}){
  const dialog=el('dialog',{id:'handset','aria-label':'手机',tabindex:'-1'}),game=document.querySelector('#game')
  const time=el('b'),spot=el('span',{class:'ph-place'})
  const status=el('div',{class:'ph-status'},time,spot,el('span',{class:'ph-signs'},icon(Signal),icon(Wifi),icon(BatteryFull)))
  const screen=el('div',{class:'ph-screen'}),bar=el('button',{class:'ph-bar',title:'回到桌面，再点一次收起手机','aria-label':'回到桌面，再点一次收起手机',onclick:()=>current?home():dialog.close()})
  const shut=el('button',{class:'ph-shut',title:'收起手机','aria-label':'收起手机',onclick:()=>dialog.close()},icon(X))
  const device=el('div',{class:'ph-device'},el('i',{class:'ph-lens'}),status,screen,bar)
  dialog.append(device,shut);document.body.append(dialog)
  const button=document.querySelector('#phone'),badge=el('em',{hidden:true});button.append(badge)
  const holder=el('div',{id:'phoneBanner',role:'status','aria-live':'polite'});game.append(holder)
  let current=null,opening=false,hideBanner,invitation=null
  function mountInvite(){
    if(!invitation)return
    const parent=dialog.open?device:document.querySelector('dialog[open]')??game
    if(parent&&invitation.parentNode!==parent)parent.append(invitation)
  }
  function invite(box){
    if(invitation!==box)invitation?.remove()
    invitation=box
    if(box){
      clearTimeout(hideBanner);holder.replaceChildren()
      box.setAttribute('role','alert');box.setAttribute('aria-live','polite')
      box.addEventListener('click',e=>{
        if(!e.target.closest('button'))return
        if(dialog.open)dialog.close()
        else if(opening)put()
      },true)
      mountInvite()
    }
    tick()
  }
  const observer=new MutationObserver(mountInvite)
  observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']})
  const list=()=>typeof apps==='function'?apps():apps

  function tick(){
    time.textContent=clock(state.hour);spot.textContent=place()
    const unread=box.unread+(extra?.()??0)+Number(!!invitation)
    badge.hidden=!unread;badge.textContent=unread>9?'9+':unread
    button.classList.toggle('ringing',unread>0)
  }
  function home(){
    if(state.specialRound)return dialog.close()
    current=null;device.dataset.app='home';tick()
    const greeting=moods.reduce((last,[h,label])=>state.hour>=h?label:last,'夜深了')
    const latest=box.rows.find(m=>!m.read)
    const tile=app=>el('button',{class:'ph-app',onclick:()=>open(app.id),'data-app':app.id},
      el('span',{class:'ph-icon',style:`--a:${app.colors[0]};--b:${app.colors[1]}`},icon(app.icon),app.badge?.()?el('em',{text:app.badge()}):null),el('small',{text:app.name}))
    const all=list().filter(a=>!a.hidden)
    screen.replaceChildren(el('div',{class:'ph-home'},
      el('div',{class:'ph-clock'},el('strong',{text:clock(state.hour)}),el('span',{text:greeting+(state.raining?' · 正在下雨，记得带伞':'')})),
      latest?el('button',{class:'ph-latest',onclick:()=>open('messages',latest)},el('b',{text:latest.from}),el('span',{text:latest.text})):null,
      el('div',{class:'ph-grid'},all.filter(a=>!a.dock).map(tile)),
      el('div',{class:'ph-dock'},all.filter(a=>a.dock).map(tile))))
    screen.scrollTop=0
  }
  function page(title,body,{back=home,action}={}){
    device.dataset.app=current??'page'
    screen.replaceChildren(el('div',{class:'ph-page'},
      el('header',{},el('button',{class:'ph-back',title:'返回','aria-label':'返回',onclick:back},icon(ChevronLeft)),el('h2',{text:title}),action??el('i')),
      el('div',{class:'ph-body'},body)))
    screen.firstChild.lastChild.scrollTop=0;tick()
  }
  function open(id,param){
    if(state.specialRound&&id!=='medical')return
    const app=list().find(a=>a.id===id)
    show()
    if(!app)return home()
    if(app.launch){dialog.close();app.launch();return}
    current=id;app.render({page,param,open,close:()=>dialog.close(),again:p=>open(id,p)})
  }
  function show(){
    if(dialog.open||opening)return
    clear();holder.replaceChildren();state.phoneOpen=true
    // The character takes the phone out first. Then the screen comes up and time stands still.
    if(hand?.possible){opening=true;state.hold=true;hand.take(reveal);chime(660)}
    else reveal()
  }
  function reveal(){
    opening=false;state.hold=false
    if(!state.phoneOpen)return
    state.paused=true;dialog.showModal();mountInvite();dialog.focus();chime(880)
  }
  function put(){
    if(opening){opening=false;state.hold=false}
    state.phoneOpen=false;current=null;hand?.stow()
  }
  function releasePhone(){
    if(dialog.open||!state.phoneOpen||opening)return
    put()
    if(!document.querySelector('#overlay').open)state.paused=false
    clear();mountInvite();tick()
  }
  // The native close event runs later. A key pressed immediately after U
  // must already go to the game, even if the next animation frame is slow.
  function close(){
    if(opening)return put()
    if(dialog.open){dialog.close();releasePhone()}
  }
  dialog.addEventListener('close',releasePhone)
  dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()})
  dialog.addEventListener('keydown',e=>{
    e.stopPropagation()
    if(e.code==='KeyU'&&!(e.target instanceof HTMLInputElement)){e.preventDefault();close()}
    else if(e.code==='Backspace'&&!(e.target instanceof HTMLInputElement))home()
  })
  function toggle(){
    if(opening)return put()
    if(dialog.open)return close()
    show();home()
  }
  function banner(m,glyphOf){
    if(!m)return
    if(invitation){tick();return}
    tick();chime(988);setTimeout(()=>chime(1318),110)
    if(dialog.open){if(!current)home();return}
    clearTimeout(hideBanner)
    // A banner opens the app it came from: the inbox unless it says otherwise.
    const card=el('button',{class:'ph-banner',onclick:()=>{holder.replaceChildren();open(m.app??'messages',m.app?m.param:m)}},
      el('span',{class:'ph-icon',style:'--a:#2f8f7f;--b:#1a5f57'},icon(glyphOf(m.icon))),el('span',{},el('b',{text:m.from}),el('span',{text:m.text})),el('kbd',{text:'U'}))
    holder.replaceChildren(card)
    hideBanner=setTimeout(()=>{card.classList.add('gone');setTimeout(()=>card.remove(),320)},7000)
  }
  box.watch(tick);tick();button.prepend(icon(Smartphone));button.onclick=()=>{toggle();button.blur()}
  return {open,toggle,banner,invite,tick,close,get shown(){return dialog.open}}
}
