// Talking with the others in a room, mostly from the phone: making or joining
// the room, the public channel, private messages, and what a friend is typing
// while they type it. Enter opens a quick line for the public channel.
//
// Private messages are encrypted between the two players (ECDH, then AES-GCM),
// so neither the host who passes them on nor a public relay can read them.
import {MessagesSquare} from 'lucide'
import {el} from '../../presentation/phone/phone.js'
import {copyText} from '../multiplayer/room-view.js'
import './chat.css'

const MAX=80,PREVIEW_KEY='smu:typing-preview',CURVE={name:'ECDH',namedCurve:'P-256'}
const b64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes)))
const unb64=text=>Uint8Array.from(atob(text),c=>c.charCodeAt(0))
const composing=e=>e.isComposing||e.keyCode===229

export function createChat({mp,ui}){
  const threads=new Map(),unread=new Map(),typing=new Map()
  let phone=null,view=null,shown=null,last=null
  let preview=true
  try{preview=localStorage.getItem(PREVIEW_KEY)!=='off'}catch{}

  // ------------------------------------------------------------ private keys
  const subtle=globalThis.crypto?.subtle
  const keys=new Map(),waiting=new Map()
  let own=null
  const keypair=()=>own??=subtle
    ?subtle.generateKey(CURVE,false,['deriveKey']).then(async pair=>({pair,pub:b64(await subtle.exportKey('raw',pair.publicKey))}))
    :Promise.resolve(null)
  const announce=async(to,ask=false)=>{const mine=await keypair();mp.send('chat.key',{k:mine?.pub??'',ask},to)}
  async function derive(k){
    if(!k||!subtle)return null
    try{
      const {pair}=await keypair(),theirs=await subtle.importKey('raw',unb64(k),CURVE,false,[])
      return await subtle.deriveKey({name:'ECDH',public:theirs},pair.privateKey,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
    }catch{return null}
  }
  // The key shared with one friend; null when one side cannot encrypt, and
  // undefined when they have not answered.
  async function keyFor(id){
    if(!keys.has(id))await new Promise(done=>{
      waiting.set(id,[...(waiting.get(id)??[]),done]);announce(id,true);setTimeout(done,3000)
    })
    return keys.has(id)?keys.get(id):undefined
  }
  async function seal(key,text){
    if(!key)return {t:text}
    const iv=crypto.getRandomValues(new Uint8Array(12))
    return {iv:b64(iv),c:b64(await subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(text)))}
  }
  async function unseal(from,data){
    if(typeof data?.t==='string')return data.t.slice(0,MAX)
    const key=await keyFor(from)
    if(!key||!data?.c)return null
    try{return new TextDecoder().decode(await subtle.decrypt({name:'AES-GCM',iv:unb64(data.iv)},key,unb64(data.c))).slice(0,MAX)}catch{return null}
  }

  // ---------------------------------------------------------------- the HUD
  const feed=el('div',{id:'chatFeed','aria-live':'polite'}),lines=el('div'),drafts=el('div')
  feed.append(lines,drafts)
  const quickInput=el('input',{maxlength:MAX,placeholder:'对房间里的人说…（回车发送，Esc 取消）','aria-label':'公共频道消息',autocomplete:'off'})
  const quickBar=el('div',{id:'quickChat',hidden:true},quickInput)
  document.querySelector('#game')?.append(feed,quickBar)
  function line(who,text,cls){
    const p=el('p',{class:cls},el('b',{text:who}),el('span',{text}))
    lines.append(p)
    while(lines.childElementCount>5)lines.firstElementChild.remove()
    setTimeout(()=>{p.classList.add('gone');setTimeout(()=>p.remove(),600)},9000)
  }
  function drawDrafts(){
    drafts.replaceChildren(...[...typing].map(([key,entry])=>{
      const [scope,id]=key.split('|')
      return el('p',{class:scope==='dm'?'typing private':'typing'},el('b',{text:(scope==='dm'?'私信 · ':'')+mp.name(id)}),el('span',{text:entry.text?entry.text+'▏':'正在输入…'}))
    }))
  }
  function quick(){
    if(!mp.active)return
    quickBar.hidden=false;quickInput.value='';quickInput.focus()
  }
  function shutQuick(){if(!quickBar.hidden){quickBar.hidden=true;quickInput.blur()}}
  quickInput.oninput=()=>typingOut('all',quickInput.value)
  quickInput.onkeydown=e=>{
    e.stopPropagation()
    if(composing(e))return
    if(e.key==='Enter'){e.preventDefault();if(quickInput.value.trim())send('all',quickInput.value);shutQuick()}
    else if(e.key==='Escape'){e.preventDefault();typingOut('all','');shutQuick()}
  }
  quickInput.onblur=()=>{typingOut('all','');shutQuick()}

  // ------------------------------------------------------------ what is sent
  // Drafts go out a few times a second at most, and the last one always does.
  let pending=null,timer=0,sentAt=0
  function typingOut(scope,text){
    pending={scope,text}
    timer||=setTimeout(flush,Math.max(0,150-(performance.now()-sentAt)))
  }
  async function flush(){
    timer=0
    if(!pending||!mp.active)return
    const {scope,text}=pending,on=text.trim()?1:0,draft=text.slice(0,MAX)
    pending=null;sentAt=performance.now()
    if(scope==='all')return mp.send('chat.typing',{s:'all',on,...(on&&preview?{x:draft}:{})})
    const key=await keyFor(scope)
    if(key!==undefined)mp.send('chat.typing',{s:'dm',on,...(on&&preview?{x:await seal(key,draft)}:{})},scope)
  }
  async function send(scope,text){
    const clean=String(text).trim().slice(0,MAX)
    if(!clean||!mp.active)return false
    typingOut(scope,'')
    if(scope==='all'){mp.room.sendChat(clean);return true}
    const key=await keyFor(scope)
    if(key===undefined){ui.notice('还没和对方连好，稍等一下再发。');return false}
    if(!mp.send('chat.dm',await seal(key,clean),scope)){ui.notice('对方暂时连不上，这条没发出去。');return false}
    keep(scope,{mine:true,text:clean,plain:!key})
    return true
  }

  // --------------------------------------------------------- what comes back
  const viewing=scope=>!!(phone?.shown&&view?.scope===scope&&view.list.isConnected)
  function keep(id,message){
    const thread=threads.get(id)??[]
    thread.push(message)
    if(thread.length>60)thread.shift()
    threads.set(id,thread)
    if(viewing(id))draw()
  }
  function mark(scope){
    if(!viewing(scope))unread.set(scope,(unread.get(scope)??0)+1)
    phone?.tick()
  }
  function privateMessage(from,text){
    typing.delete('dm|'+from);drawDrafts()
    keep(from,{mine:false,text})
    mark(from)
    if(viewing(from))return
    line('私信 · '+mp.name(from),text,'private')
    phone?.banner({from:'私信 · '+mp.name(from),text,app:'chat',param:from},()=>MessagesSquare)
    refresh()
  }
  mp.on('chat',message=>{
    const mine=message.id===mp.room.selfId
    line(mine?'我':message.name,message.text,mine?'mine':'')
    if(!mine){
      typing.delete('all|'+message.id);mp.bubbleTyping(message.id,'');drawDrafts()
      mark('all')
    }
    // The room has already logged it by now.
    if(view?.scope==='all')draw()
    refresh()
    return true
  })
  // Messages are opened one after another, so they stay in the order sent.
  let queue=Promise.resolve()
  mp.handle(({from,kind,data})=>{
    if(kind==='chat.key'){
      if(data){
        keys.set(from,derive(data.k))
        for(const done of waiting.get(from)??[])done()
        waiting.delete(from)
        if(data.ask)announce(from)
      }
      return true
    }
    if(kind==='chat.dm'){
      queue=queue.then(async()=>{const text=await unseal(from,data);if(text)privateMessage(from,text)})
      return true
    }
    if(kind==='chat.typing'){
      const scope=data?.s==='all'?'all':'dm',key=scope+'|'+from
      queue=queue.then(async()=>{
        if(!data?.on){
          typing.delete(key)
          if(scope==='all')mp.bubbleTyping(from,'')
        }else{
          const text=data.x==null?'':scope==='all'?String(data.x).slice(0,MAX):await unseal(from,data.x)??''
          typing.set(key,{text,at:performance.now()})
          if(scope==='all')mp.bubbleTyping(from,text||'…')
        }
        drawDrafts()
        if(view&&view.scope===(scope==='all'?'all':from))drawWriting()
      })
      return true
    }
    return false
  })
  // A draft whose end never arrived fades out on its own.
  setInterval(()=>{
    let changed=false
    for(const [key,entry] of typing)if(performance.now()-entry.at>7000){typing.delete(key);changed=true}
    if(changed){drawDrafts();drawWriting()}
  },1000)

  mp.on('join',({id})=>{announce(id);refresh()})
  mp.on('gone',({id})=>{
    threads.delete(id);unread.delete(id);keys.delete(id);typing.delete('all|'+id);typing.delete('dm|'+id)
    drawDrafts();phone?.tick()
    if(view?.scope===id&&view.list.isConnected){ui.notice('对方离开了房间。');last?.again()}
    else refresh()
  })
  mp.on('reset',()=>{
    threads.clear();unread.clear();typing.clear();keys.clear();lines.replaceChildren();drawDrafts();shutQuick();phone?.tick()
    if(view?.list.isConnected)last?.again()
    else refresh()
  })
  mp.on('status',()=>refresh())

  // ------------------------------------------------------------ in the phone
  const go=(text,onclick,extra='')=>el('button',{class:'ph-go wide '+extra,onclick},text)
  const lastOf=scope=>{
    const writing=scope==='all'?[...typing.keys()].find(k=>k.startsWith('all|')):typing.has('dm|'+scope)?'dm|'+scope:null
    if(writing)return `${scope==='all'?mp.name(writing.slice(4))+' ':''}正在输入…`
    const message=scope==='all'?mp.session.log.at(-1):threads.get(scope)?.at(-1)
    if(!message)return scope==='all'?'房间里的人都看得到':'点这里发私信'
    return (scope==='all'?message.name+'：':message.mine?'我：':'')+message.text
  }
  const conversation=(scope,title,note)=>{
    const count=unread.get(scope)
    return el('button',{class:'ph-card',onclick:()=>shown.ctx.again(scope)},el('div',{class:'ph-row'},
      el('div',{},el('h3',{},title,note?el('span',{class:'ph-tag',text:note,style:'margin-left:7px'}):null),el('p',{class:'ph-last',text:lastOf(scope)})),
      count?el('b',{class:'ph-count',text:count>9?'9+':count}):null))
  }
  function lobby(){
    const room=mp.room
    const name=el('input',{class:'ph-search',maxlength:16,value:room.name,placeholder:'我的昵称','aria-label':'我的昵称',oninput:()=>mp.session.rename(name.value)})
    const code=el('input',{class:'ph-search',maxlength:6,placeholder:'输入朋友的 6 位房号','aria-label':'房号',autocomplete:'off'})
    const enter=async join=>{
      try{
        const me=mp.session.rename(name.value)
        await (join?room.joinRoom(code.value,me):room.createRoom(me))
        mp.session.joined();shown.ctx.again()
      }catch(err){ui.notice(err.message||'操作失败')}
    }
    code.onkeydown=e=>{if(e.key==='Enter'&&!composing(e))enter(true)}
    return [
      el('div',{class:'ph-card'},el('h3',{text:'和朋友进同一个房间'}),el('p',{text:'一个人创建房间，把房号发给朋友，其他人输入房号加入。'})),
      el('div',{class:'ph-h',text:'我的昵称'}),name,
      go('创建房间',()=>enter(false)),
      el('div',{class:'ph-h',text:'加入朋友的房间'}),code,
      go('加入',()=>enter(true),'quiet'),
      el('p',{class:'ph-note',text:room.status}),
      go('口令直连等其他方式',()=>{shown.ctx.close();mp.open()},'quiet')
    ]
  }
  function roomPage(){
    const room=mp.room,friends=mp.friends(),voice=mp.session.voice
    const toggle=el('input',{type:'checkbox',role:'switch',checked:preview,onchange:()=>{preview=toggle.checked;try{localStorage.setItem(PREVIEW_KEY,preview?'on':'off')}catch{}}})
    return [
      el('div',{class:'ph-hero',style:'--a:#2f8f7f;--b:#1a5f57'},el('h3',{text:room.roomCode==='P2P'?'口令直连':'房号 '+room.roomCode}),el('p',{text:room.status}),
        el('div',{class:'ph-actions'},
          room.roomCode==='P2P'?null:el('button',{class:'ph-go quiet',onclick:async()=>{if(await copyText(room.roomCode))ui.notice('已复制房号：'+room.roomCode)}},'复制房号'),
          el('button',{class:'ph-go quiet',onclick:()=>{mp.session.leave();shown.ctx.again()}},'离开房间'))),
      conversation('all','公共频道'),
      el('div',{class:'ph-h',text:`好友 · ${friends.length}`}),
      friends.length?friends.map(f=>conversation(f.id,f.name,f.host?'房主':'')):el('div',{class:'ph-card'},el('p',{text:'房间里还没有别人，把房号发给朋友。'})),
      voice?el('div',{class:'ph-card ph-row'},el('span',{text:'语音：离得越近声音越大（电脑按 Y）'}),
        el('button',{class:'ph-go'+(voice.live?' quiet':''),onclick:async()=>{await voice.toggle();shown.ctx.again()}},voice.live?'闭麦':'开麦')):null,
      el('label',{class:'ph-card ph-row'},el('span',{text:'让朋友实时看到我正在打的字'}),toggle),
      go('派对游戏：邀请好友一起玩',()=>{shown.ctx.close();mp.session.party?.()})
    ]
  }
  function thread(ctx,scope){
    const list=el('div',{class:'ph-msgs'}),writing=el('p',{class:'ph-writing'})
    const input=el('input',{maxlength:MAX,placeholder:scope==='all'?'发到公共频道…':'发私信…','aria-label':'消息内容',autocomplete:'off'})
    const submit=async()=>{
      const text=input.value
      if(!text.trim())return
      input.value=''
      if(!await send(scope,text))input.value=text
      input.focus()
    }
    input.oninput=()=>typingOut(scope,input.value)
    input.onkeydown=e=>{if(e.key==='Enter'&&!composing(e)){e.preventDefault();submit()}}
    view={scope,list,writing}
    unread.delete(scope)
    ctx.page(scope==='all'?'公共频道':mp.name(scope),el('div',{class:'ph-thread'},list,writing,el('div',{class:'ph-compose'},input,el('button',{class:'ph-go',onclick:submit},'发送'))),
      {back:()=>{typingOut(scope,'');view=null;ctx.again()}})
    draw();phone?.tick()
    if(!matchMedia('(pointer:coarse)').matches)input.focus()
  }
  function draw(){
    if(!view?.list.isConnected)return
    const all=view.scope==='all'
    const items=all?mp.session.log.map(m=>({mine:m.id===mp.room.selfId,who:m.name,text:m.text})):threads.get(view.scope)??[]
    view.list.replaceChildren(...items.length?items.map(m=>el('div',{class:'ph-msg'+(m.mine?' mine':'')},all&&!m.mine?el('small',{text:m.who}):null,el('p',{text:m.text})))
      :[el('p',{class:'ph-note',text:all?'公共频道里说的话，房间里的人都看得到。':'私信经过加密，只有你们两个看得到。'})])
    view.list.scrollTop=view.list.scrollHeight
    drawWriting()
  }
  function drawWriting(){
    if(!view?.writing.isConnected)return
    const found=[...typing].filter(([k])=>view.scope==='all'?k.startsWith('all|'):k==='dm|'+view.scope)
    view.writing.replaceChildren(...found.flatMap(([k,v])=>[el('b',{text:mp.name(k.slice(k.indexOf('|')+1))}),v.text?' 正在打：'+v.text+'▏':' 正在输入… ']))
  }
  // The list of conversations is redrawn when something changes, unless somebody
  // is typing in one of its boxes.
  function refresh(){
    if(!shown?.anchor.isConnected||!phone?.shown||document.activeElement?.tagName==='INPUT'&&document.activeElement.type!=='checkbox')return
    shown.ctx.again()
  }
  function render(ctx){
    last=ctx
    if(ctx.param&&mp.active)return thread(ctx,ctx.param)
    view=null
    // While this is still on the screen, the list may be redrawn.
    const anchor=el('i',{hidden:true})
    shown={ctx,anchor}
    ctx.page('聊天',[anchor,...(mp.active?roomPage():lobby())])
  }

  return {
    render,quick,
    attach(value){phone=value},
    get unread(){let n=0;for(const v of unread.values())n+=v;return n}
  }
}
