// Glues WebRTC room networking, remote player avatars, HUD badge, and UI panel
// together so main.js stays minimal and single-player offline mode is untouched.
import {createElement,Users} from 'lucide'
import {createRoomManager} from './webrtc-room.js'
import {createRemotePlayers} from './remote-players.js'
import './multiplayer.css'

const NAME_KEY='smu:mp-name'
const loadName=()=>{try{return localStorage.getItem(NAME_KEY)||'马岗同学'}catch{return '马岗同学'}}
const saveName=v=>{try{localStorage.setItem(NAME_KEY,v)}catch{}}
const roomKeyOf=inside=>inside?`${inside.site?.name||''}|${inside.floor||''}|${inside.room||''}`:''
const escapeHtml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))

async function copyText(text){
  try{await navigator.clipboard.writeText(text);return true}catch{}
  const el=document.createElement('textarea')
  el.value=text;el.style.position='fixed';el.style.opacity='0'
  document.body.append(el);el.select()
  let ok=false
  try{ok=document.execCommand('copy')}catch{}
  el.remove()
  return ok
}

export function createMultiplayer({scene,hero,state,look,ui,getLift=()=>0}){
  const remotes=createRemotePlayers(scene)
  const chatLog=[]
  let tab='room',panelOpen=false,clock=0,lastSend=0,lastWorld=0,lastLook=''
  let inviteCode='',answerCode='',localBubble='',localBubbleUntil=0
  const dlg=document.querySelector('#overlay')
  dlg?.addEventListener('close',()=>{if(!dlg.open)panelOpen=false})

  const badge=document.createElement('button')
  badge.id='mpBadge';badge.hidden=true;badge.title='打开联机房间'
  badge.onclick=()=>open()
  document.querySelector('#game')?.append(badge)

  function updateBadge(){
    if(!room.role){badge.hidden=true;return}
    const label=room.roomCode==='P2P'?`直连 · ${room.peers.length} 人`:`房号 ${room.roomCode} · ${room.peers.length} 人`
    badge.replaceChildren(createElement(Users,{'aria-hidden':'true'}),document.createTextNode(label))
    badge.hidden=false
  }

  function appendChat(msg){
    chatLog.push(msg)
    if(chatLog.length>24)chatLog.shift()
    if(msg.id!==room.selfId)remotes.showChat(msg.id,msg.name,msg.text,clock)
    else{localBubble=msg.text;localBubbleUntil=clock+5.5}
    ui.notice(`${msg.name}：${msg.text}`)
    if(panelOpen)render()
  }

  const room=createRoomManager({
    onStatus(){updateBadge();if(panelOpen)render()},
    onPeers(list){
      updateBadge()
      for(const p of list)if(!p.self)remotes.setName(p.id,p.name)
      if(room.role){
        lastLook='';lastSend=-1
        room.sendState(localSnapshot(true))
      }
      if(panelOpen)render()
    },
    onState(msg){
      if(msg.t==='bye'){remotes.remove(msg.id);return}
      const p=room.peers.find(item=>item.id===msg.id)
      remotes.applySnapshot(msg,p?.name)
    },
    onChat:appendChat,
    onWorld(msg){
      if(Number.isFinite(msg.h))state.hour=msg.h
      if(Number.isInteger(msg.w))state.weather=msg.w
      if(typeof msg.sc==='boolean')state.syncClock=msg.sc
    }
  })

  function localSnapshot(forceLook=false){
    const female=!!state.memory.get('female')
    const curLook={...look(),female}
    const lk=JSON.stringify(curLook)
    const includeLook=forceLook||lk!==lastLook
    if(includeLook)lastLook=lk
    const p=hero.root.position
    return {
      name:room.name,
      x:+p.x.toFixed(3),y:+p.y.toFixed(3),z:+p.z.toFixed(3),
      ry:+hero.root.rotation.y.toFixed(3),
      v:+(state.speed||0).toFixed(2),
      l:+Math.max(0,getLift()||0).toFixed(2),
      m:state.mode||'walk',
      st:!!(state.seat||state.rest),
      sw:!!state.swim,
      bt:!!state.boat,
      in:roomKeyOf(state.inside),
      ...(includeLook?{a:curLook}:{})
    }
  }

  function render(){
    const connected=!!room.role
    const peersHtml=room.peers.map(p=>`<li>${escapeHtml(p.name)}<span>${p.host?'房主':p.self?'我':'已连接'}</span></li>`).join('')
    const chatHtml=chatLog.length?chatLog.map(m=>`<p><b>${escapeHtml(m.name)}:</b>${escapeHtml(m.text)}</p>`).join(''):'<p class="mp-note">暂无消息，发送一条跟队友打招呼吧。</p>'
    const tabs=`<div class="mp-tabs">
      <button id="mpTabRoom" class="${tab==='room'?'active':''}">房号联机</button>
      <button id="mpTabManual" class="${tab==='manual'?'active':''}">口令直连（零外部服务）</button>
    </div>`
    const nameInput=`<label class="mp-field">我的昵称<input id="mpName" maxlength="16" value="${escapeHtml(room.name)}"></label>`
    let content=''
    if(tab==='room'){
      if(!connected){
        content=`${nameInput}
          <div class="mp-row">
            ${ui.cmd('mpCreate','Users','创建房间',true)}
          </div>
          <label class="mp-field">输入 6 位房号加入<input id="mpCode" maxlength="6" placeholder="例如 A7K9M2" autocomplete="off"></label>
          <div class="mp-row">${ui.cmd('mpJoin','Check','加入房间')}</div>
          <p class="mp-note">免租服务器：优先尝试 WebRTC 点对点直连，若校园网/代理限制直连则自动切换公共 WSS 中继（最多 8 人）。同机多标签离线也能互联；若需完全零外部服务，请切到“口令直连”。</p>`
      }else{
        content=`<div class="mp-room-code"><b>${escapeHtml(room.roomCode)}</b><button id="mpCopyCode" class="cmd">复制房号</button></div>
          <div class="mp-status">${escapeHtml(room.status)}</div>
          ${room.role==='host'?`<label class="mp-switch"><span>由房主同步时间与天气</span><input id="mpSyncWorld" type="checkbox" role="switch" ${room.syncWorld?'checked':''}></label>`:''}
          <ul class="mp-peers">${peersHtml}</ul>
          <div class="mp-chat-log">${chatHtml}</div>
          <div class="mp-row"><input id="mpChatInput" maxlength="80" placeholder="发送一句话…" style="flex:1;padding:8px 10px;border:1px solid #aec2bc;border-radius:7px;font:inherit;font-size:14px;color:#173934;user-select:text"><button id="mpChatSend" class="cmd primary">发送</button></div>
          <div class="mp-row">${ui.cmd('mpLeave','LogOut','离开房间')}</div>`
      }
    }else{
      content=`${nameInput}
        <div class="mp-status">${escapeHtml(room.status)}</div>
        <div class="mp-row">${ui.cmd('mpGenInvite','Users','房主：生成邀请口令',true)}${inviteCode?ui.cmd('mpCopyInvite','Check','复制邀请'):''}</div>
        ${inviteCode?`<label class="mp-field">邀请口令（发给朋友）<textarea readonly id="mpInviteOut">${escapeHtml(inviteCode)}</textarea></label>`:''}
        <label class="mp-field">粘贴对方口令（邀请口令或应答口令）<textarea id="mpPasteIn" placeholder="粘贴 MGC1:... 或 MGC0:..."></textarea></label>
        <div class="mp-row">${ui.cmd('mpAcceptInvite','Check','朋友：生成应答口令')}${ui.cmd('mpAcceptAnswer','Check','房主：确认连接')}</div>
        ${answerCode?`<label class="mp-field">应答口令（发回房主）<textarea readonly id="mpAnswerOut">${escapeHtml(answerCode)}</textarea></label><div class="mp-row">${ui.cmd('mpCopyAnswer','Check','复制应答')}</div>`:''}
        ${connected?`<ul class="mp-peers">${peersHtml}</ul><div class="mp-chat-log">${chatHtml}</div><div class="mp-row"><input id="mpChatInput" maxlength="80" placeholder="发送一句话…" style="flex:1;padding:8px 10px;border:1px solid #aec2bc;border-radius:7px;font:inherit;font-size:14px;color:#173934;user-select:text"><button id="mpChatSend" class="cmd primary">发送</button></div><div class="mp-row">${ui.cmd('mpLeave','LogOut','断开连接')}</div>`:''}
        <p class="mp-note">100% 零第三方服务：用微信/QQ 互贴一次口令即可建立 WebRTC 点对点直连。</p>`
    }
    ui.panel('multiplayer','Users','联机房间（免服务器）',`${tabs}${content}`)
    const q=s=>document.querySelector(s)
    q('#mpTabRoom').onclick=()=>{tab='room';render()}
    q('#mpTabManual').onclick=()=>{tab='manual';render()}
    const nameEl=q('#mpName')
    if(nameEl){
      nameEl.value=room.name
      nameEl.oninput=()=>{const v=nameEl.value.trim().slice(0,16)||'马岗同学';saveName(v);room.setName(v)}
    }
    const safe=(id,fn)=>{const el=q(id);if(el)el.onclick=async()=>{try{await fn()}catch(err){ui.notice(err.message||'操作失败')}}}
    safe('#mpCreate',async()=>{
      const n=nameEl?.value.trim()||loadName();saveName(n)
      await room.createRoom(n);lastLook='';updateBadge();render()
    })
    safe('#mpJoin',async()=>{
      const n=nameEl?.value.trim()||loadName();saveName(n)
      const code=q('#mpCode')?.value||''
      await room.joinRoom(code,n);lastLook='';updateBadge();render()
    })
    safe('#mpCopyCode',async()=>{if(await copyText(room.roomCode))ui.notice(`已复制房号：${room.roomCode}`)})
    safe('#mpLeave',()=>{room.leave();remotes.clear();chatLog.length=0;inviteCode='';answerCode='';updateBadge();render()})
    const syncEl=q('#mpSyncWorld')
    if(syncEl)syncEl.onchange=()=>{room.setSyncWorld(syncEl.checked)}
    safe('#mpChatSend',()=>{
      const input=q('#mpChatInput'),text=input?.value.trim()
      if(!text)return
      room.sendChat(text);input.value=''
    })
    const chatInput=q('#mpChatInput')
    if(chatInput)chatInput.onkeydown=e=>{
      if(e.key==='Enter'){e.preventDefault();q('#mpChatSend')?.click()}
    }
    safe('#mpGenInvite',async()=>{
      const n=nameEl?.value.trim()||loadName();saveName(n)
      inviteCode=await room.createManualInvite(n);render()
    })
    safe('#mpCopyInvite',async()=>{if(await copyText(inviteCode))ui.notice('已复制邀请口令')})
    safe('#mpAcceptInvite',async()=>{
      const n=nameEl?.value.trim()||loadName();saveName(n)
      answerCode=await room.acceptManualInvite(q('#mpPasteIn')?.value||'',n);render()
    })
    safe('#mpCopyAnswer',async()=>{if(await copyText(answerCode))ui.notice('已复制应答口令')})
    safe('#mpAcceptAnswer',async()=>{
      await room.acceptManualAnswer(q('#mpPasteIn')?.value||'');render()
    })
  }

  function open(){
    panelOpen=true
    render()
  }

  function update(t,dt,curState){
    clock=t
    if(!room.role)return
    if(t-lastSend>=0.066){
      lastSend=t
      room.sendState(localSnapshot(false))
    }
    if(room.role==='host'&&t-lastWorld>=1.2){
      lastWorld=t
      room.sendWorld({h:+curState.hour.toFixed(3),w:curState.weather,sc:!!curState.syncClock})
    }
    if(localBubble&&t>=localBubbleUntil)localBubble=''
    remotes.update(t,dt,roomKeyOf(curState.inside),hero.root.position,curState.inside?.scene||scene)
  }

  // Keep saved nickname ready at boot.
  room.setName(loadName())

  return {open,update,room,remotes,get active(){return !!room.role}}
}
