// The room controls, drawn into any container: the overlay panel and the phone's
// app show the same thing.
import {createElement,Users,Check,LogOut,Gamepad2} from 'lucide'
import {normalizeCode} from './webrtc-room.js'

export const escapeHtml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))

export async function copyText(text){
  try{await navigator.clipboard.writeText(text);return true}catch{}
  const el=document.createElement('textarea')
  el.value=text;el.style.position='fixed';el.style.opacity='0'
  document.body.append(el);el.select()
  let ok=false
  try{ok=document.execCommand('copy')}catch{}
  el.remove()
  return ok
}
const icons={Users,Check,LogOut,Gamepad2}

export function roomInput(input,join){
  input.autocapitalize='characters';input.enterKeyHint='go';input.spellcheck=false
  input.oninput=()=>{input.value=normalizeCode(input.value)}
  input.onpaste=e=>{
    const code=normalizeCode(e.clipboardData?.getData('text/plain'))
    if(code.length!==6)return
    e.preventDefault();input.value=code
  }
  input.onkeydown=e=>{
    if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();join()}
  }
}

export function createRoomView({room,session,notice}){
  const views=new Set()
  let tab='room',inviteCode='',answerCode=''

  const cmd=(id,icon,label,primary=false)=>`<button id="${id}" class="cmd ${primary?'primary':''}">${icon?`<i data-mp-icon="${icon}"></i>`:''}${label}</button>`

  function chatHtml(){
    return session.log.length?session.log.map(m=>`<p><b>${escapeHtml(m.name)}:</b>${escapeHtml(m.text)}</p>`).join(''):'<p class="mp-note">暂无消息，发送一条跟队友打招呼吧。</p>'
  }
  function draw(box){
    // A redraw must not throw away what somebody is typing.
    const expanded=box.querySelector('.mp-settings')?.open
    const typed=new Map()
    for(const e of box.querySelectorAll('input:not([type=checkbox]),textarea:not([readonly])'))
      typed.set(e.id,{value:e.value,focus:document.activeElement===e,at:e.selectionStart})
    const connected=!!room.role
    const peersHtml=room.peers.map(p=>`<li>${escapeHtml(p.name)}<span>${p.host?'房主':p.self?'我':'已连接'}</span></li>`).join('')
    const chat=`<div class="mp-chat-log">${chatHtml()}</div>
      <div class="mp-row"><input id="mpChatInput" class="mp-say" maxlength="80" placeholder="发送一句话…"><button id="mpChatSend" class="cmd primary">发送</button></div>`
    const tabs=`<div class="mp-tabs">
      <button id="mpTabRoom" class="${tab==='room'?'active':''}">房号联机</button>
      <button id="mpTabManual" class="${tab==='manual'?'active':''}">口令直连</button>
    </div>`
    // The same switch as in the display settings.
    const names=`<label class="mp-switch"><span>头顶显示名字</span><input id="mpNames" type="checkbox" role="switch" ${document.getElementById('nameTags')?.checked===false?'':'checked'}></label>`
    const nameInput=`<label class="mp-field">我的昵称<input id="mpName" maxlength="16" value="${escapeHtml(room.name)}"></label>`
    const settings=`<details class="mp-settings" ${expanded?'open':''}><summary>房间设置</summary>
      ${room.role==='host'?`<label class="mp-switch"><span>同步时间与天气</span><input id="mpSyncWorld" type="checkbox" role="switch" ${room.syncWorld?'checked':''}></label>`:''}
      ${names}</details>`
    let content=''
    if(tab==='room'){
      if(!connected){
        content=`${nameInput}
          <div class="mp-row">${cmd('mpCreate','Users','创建房间',true)}</div>
          <div class="mp-join"><label class="mp-field">好友房号<input id="mpCode" maxlength="6" placeholder="6 位房号" autocomplete="off"></label>
          ${cmd('mpJoin','Check','加入房间')}</div>${settings}`
      }else{
        content=`<div class="mp-room-code"><b>${escapeHtml(room.roomCode)}</b><button id="mpCopyCode" class="cmd">复制房号</button></div>
          <div class="mp-status">${escapeHtml(room.status)}</div>
          <div class="mp-row">${cmd('mpParty','Gamepad2','派对游戏',true)}</div>
          <ul class="mp-peers">${peersHtml}</ul>
          ${chat}${settings}
          <div class="mp-row">${cmd('mpLeave','LogOut','离开房间')}</div>`
      }
    }else{
      content=`${nameInput}
        <div class="mp-status">${escapeHtml(room.status)}</div>
        <div class="mp-row">${cmd('mpGenInvite','Users','房主：生成邀请口令',true)}${inviteCode?cmd('mpCopyInvite','Check','复制邀请'):''}</div>
        ${inviteCode?`<label class="mp-field">邀请口令（发给朋友）<textarea readonly id="mpInviteOut">${escapeHtml(inviteCode)}</textarea></label>`:''}
        <label class="mp-field">粘贴对方口令（邀请口令或应答口令）<textarea id="mpPasteIn" placeholder="粘贴 MGC1:... 或 MGC0:..."></textarea></label>
        <div class="mp-row">${cmd('mpAcceptInvite','Check','朋友：生成应答口令')}${cmd('mpAcceptAnswer','Check','房主：确认连接')}</div>
        ${answerCode?`<label class="mp-field">应答口令（发回房主）<textarea readonly id="mpAnswerOut">${escapeHtml(answerCode)}</textarea></label><div class="mp-row">${cmd('mpCopyAnswer','Check','复制应答')}</div>`:''}
        ${connected?`<div class="mp-row">${cmd('mpParty','Gamepad2','派对游戏',true)}</div><ul class="mp-peers">${peersHtml}</ul>${chat}<div class="mp-row">${cmd('mpLeave','LogOut','断开连接')}</div>`:''}
        ${settings}`
    }
    box.innerHTML=`<div class="mp-view">${tabs}${content}</div>`
    box.querySelectorAll('[data-mp-icon]').forEach(e=>e.replaceWith(createElement(icons[e.dataset.mpIcon],{'aria-hidden':'true'})))
    for(const [id,was] of typed){
      const e=box.querySelector('#'+id)
      if(!e)continue
      e.value=was.value
      if(was.focus){e.focus();try{e.setSelectionRange(was.at,was.at)}catch{}}
    }
    wire(box)
    const log=box.querySelector('.mp-chat-log')
    if(log)log.scrollTop=log.scrollHeight
  }

  function wire(box){
    const q=s=>box.querySelector(s)
    q('#mpTabRoom').onclick=()=>{tab='room';draw(box)}
    q('#mpTabManual').onclick=()=>{tab='manual';draw(box)}
    const nameEl=q('#mpName')
    if(nameEl)nameEl.oninput=()=>session.rename(nameEl.value)
    const safe=(id,fn)=>{const el=q(id);if(el)el.onclick=async()=>{try{await fn()}catch(err){notice(err.message||'操作失败')}}}
    const myName=()=>session.rename(nameEl?.value||room.name)
    safe('#mpCreate',async()=>{await room.createRoom(myName());session.joined();refresh()})
    safe('#mpJoin',async()=>{await room.joinRoom(q('#mpCode')?.value||'',myName());session.joined();refresh()})
    if(q('#mpCode'))roomInput(q('#mpCode'),()=>q('#mpJoin').click())
    safe('#mpParty',()=>session.party?.())
    safe('#mpCopyCode',async()=>{if(await copyText(room.roomCode))notice(`已复制房号：${room.roomCode}`)})
    safe('#mpLeave',()=>{session.leave();inviteCode='';answerCode='';refresh()})
    const syncEl=q('#mpSyncWorld')
    if(syncEl)syncEl.onchange=()=>{room.setSyncWorld(syncEl.checked)}
    const namesEl=q('#mpNames'),setting=document.getElementById('nameTags')
    if(namesEl&&setting)namesEl.onchange=()=>{setting.checked=namesEl.checked;setting.oninput?.()}
    safe('#mpChatSend',()=>{
      const input=q('#mpChatInput'),text=input?.value.trim()
      if(!text)return
      input.value='';room.sendChat(text)
    })
    const chatInput=q('#mpChatInput')
    if(chatInput)chatInput.onkeydown=e=>{
      if(e.key==='Enter'){e.preventDefault();q('#mpChatSend')?.click()}
    }
    safe('#mpGenInvite',async()=>{inviteCode=await room.createManualInvite(myName());refresh()})
    safe('#mpCopyInvite',async()=>{if(await copyText(inviteCode))notice('已复制邀请口令')})
    safe('#mpAcceptInvite',async()=>{answerCode=await room.acceptManualInvite(q('#mpPasteIn')?.value||'',myName());session.joined();refresh()})
    safe('#mpCopyAnswer',async()=>{if(await copyText(answerCode))notice('已复制应答口令')})
    safe('#mpAcceptAnswer',async()=>{await room.acceptManualAnswer(q('#mpPasteIn')?.value||'');refresh()})
  }

  // Keep drawing into "box" for as long as it stays on the page.
  function mount(box){views.add(box);draw(box)}
  function refresh(){
    for(const box of views){
      if(box.isConnected&&box.closest('dialog')?.open!==false)draw(box)
      else views.delete(box)
    }
  }
  return {mount,refresh}
}
