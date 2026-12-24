// Serverless star-topology room manager.
// Primary transport: WebRTC P2P DataChannel (lowest latency, zero relay load).
// Automatic fallback: when direct UDP/ICE is blocked (common behind campus NAT,
// VPNs or proxies), seamlessly relays game traffic over the same signaling channel
// (BroadcastChannel for same-device tabs, public WSS MQTT across networks).
// Optional manual tab: 100% zero third-party copy/paste SDP codes (P2P only).
import {openMqttSignal} from './mqtt-ws.js'

export const MAX_PLAYERS=8
const ROOM_CHARS='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const DEFAULT_ICE=[
  {urls:'stun:stun.cloudflare.com:3478'},
  {urls:'stun:stun.stunprotocol.org:3478'},
  {urls:'stun:stun.l.google.com:19302'}
]
const RELAY_DELAY_MS=3200
const RELAY_STATE_MS=100

export function makeRoomCode(){
  let out=''
  const bytes=new Uint8Array(6)
  crypto.getRandomValues(bytes)
  for(const b of bytes)out+=ROOM_CHARS[b%ROOM_CHARS.length]
  return out
}

export function normalizeCode(raw){
  return String(raw||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6)
}

function toBase64Url(bytes){
  let s=''
  for(let i=0;i<bytes.length;i++)s+=String.fromCharCode(bytes[i])
  return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
}

function fromBase64Url(str){
  const pad='='.repeat((4-str.length%4)%4)
  const bin=atob(str.replace(/-/g,'+').replace(/_/g,'/')+pad)
  const out=new Uint8Array(bin.length)
  for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i)
  return out
}

async function packSignal(obj){
  const raw=new TextEncoder().encode(JSON.stringify(obj))
  if(typeof CompressionStream==='function'){
    const cs=new CompressionStream('deflate-raw')
    const w=cs.writable.getWriter();w.write(raw);w.close()
    const out=new Uint8Array(await new Response(cs.readable).arrayBuffer())
    return 'MGC1:'+toBase64Url(out)
  }
  return 'MGC0:'+toBase64Url(raw)
}

async function unpackSignal(text){
  const trimmed=String(text||'').trim()
  if(trimmed.startsWith('MGC1:')&&typeof DecompressionStream==='function'){
    const bytes=fromBase64Url(trimmed.slice(5))
    const ds=new DecompressionStream('deflate-raw')
    const w=ds.writable.getWriter();w.write(bytes);w.close()
    const out=new TextDecoder().decode(await new Response(ds.readable).arrayBuffer())
    return JSON.parse(out)
  }
  if(trimmed.startsWith('MGC0:')){
    return JSON.parse(new TextDecoder().decode(fromBase64Url(trimmed.slice(5))))
  }
  throw new Error('口令格式不正确，请完整粘贴 MGC 开头的口令')
}

function waitIce(pc,maxMs=1800){
  if(pc.iceGatheringState==='complete')return Promise.resolve()
  return new Promise(resolve=>{
    let done=false
    const finish=()=>{
      if(done)return
      done=true
      clearTimeout(timer)
      pc.removeEventListener('icegatheringstatechange',check)
      resolve()
    }
    const check=()=>{if(pc.iceGatheringState==='complete')finish()}
    const timer=setTimeout(finish,maxMs)
    pc.addEventListener('icegatheringstatechange',check)
  })
}

const hasCandidates=sdp=>/(?:^|\n)a=candidate:/i.test(String(sdp||''))

export function createRoomManager({iceServers=DEFAULT_ICE,signalFactory=openMqttSignal,onStatus,onPeers,onState,onChat,onWorld,onEvent}={}){
  const selfId=Math.random().toString(36).slice(2,10)
  let role='',roomCode='',selfName='马岗同学',syncWorld=true,statusText='未联机',signalKind='',joinSid=''
  let mqtt=null,localBus=null,heartbeat=null,manualPc=null
  let lastRelayState=0,lastHb=0,mqttReady=false
  // peerId -> {pc, dc, name, sid, pendingIce, relay, fallbackTimer, lastSeen}
  const peers=new Map()
  // For guest: remote players relayed by host (id -> {name, host})
  const roster=new Map()
  // One-off events are numbered. A relayed message can arrive twice, once over
  // BroadcastChannel and once over MQTT, and must only act once.
  let seq=0
  const seen=new Map()
  function fresh(from,n){
    if(!Number.isInteger(n))return true
    let done=seen.get(from)
    if(!done)seen.set(from,done=new Set())
    if(done.has(n))return false
    done.add(n)
    if(done.size>600)done.delete(done.values().next().value)
    return true
  }

  const setStatus=(text,kind=signalKind)=>{statusText=text;signalKind=kind;onStatus?.(text,kind)}
  const isConnected=p=>p.dc?.readyState==='open'||p.relay
  const peerList=()=>{
    if(role==='host'){
      return [
        {id:selfId,name:selfName,self:true,host:true},
        ...[...peers.entries()].filter(([,p])=>isConnected(p)).map(([id,p])=>({id,name:p.name||'同学',via:p.dc?.readyState==='open'?'p2p':'relay'}))
      ]
    }
    if(role==='guest'){
      return [
        {id:selfId,name:selfName,self:true},
        ...[...roster.entries()].map(([id,p])=>({id,name:p.name||'同学',host:p.host,via:p.via}))
      ]
    }
    return []
  }
  const emitPeers=()=>onPeers?.(peerList())

  function updateConnectedStatus(){
    const count=peerList().length
    if(count<=1)return
    const hasRelay=[...peers.values()].some(p=>p.relay&&p.dc?.readyState!=='open')
    const via=hasRelay?'自动中继':'P2P 直连'
    setStatus(role==='host'?`房间 ${roomCode} · ${via}（${count}/${MAX_PLAYERS}）`:`已连接房主 · ${via}（${roomCode||'口令直连'}）`,hasRelay?'relay':'p2p')
  }

  function sendSignal(msg){
    const envelope={...msg,room:roomCode,from:selfId}
    try{localBus?.postMessage(envelope)}catch{}
    mqtt?.send(envelope)
  }

  function sendToPeer(id,entry,msg,raw){
    if(entry.dc?.readyState==='open'){
      // Drop non-critical movement frames under backpressure to prevent lag buildup.
      if(msg.t==='s'&&entry.dc.bufferedAmount>32768)return
      try{entry.dc.send(raw??JSON.stringify(msg))}catch{}
      return
    }
    if(entry.relay&&roomCode!=='P2P'){
      sendSignal({t:'d',to:id,d:msg})
    }
  }

  function broadcast(msg,exceptId=''){
    let raw
    for(const [id,p] of peers){
      if(id===exceptId||!isConnected(p))continue
      if(raw===undefined&&p.dc?.readyState==='open')raw=JSON.stringify(msg)
      sendToPeer(id,p,msg,raw)
    }
  }

  function pushRoster(){
    if(role!=='host')return
    const list=peerList().map(({id,name,host,via})=>({id,name,host:!!host,via}))
    broadcast({t:'p',list})
    emitPeers()
  }

  function clearFallback(p){
    if(p?.fallbackTimer){clearTimeout(p.fallbackTimer);p.fallbackTimer=null}
  }

  function dropPeer(id,notifyLeave=true){
    const p=peers.get(id)
    if(!p)return
    clearFallback(p)
    peers.delete(id)
    seen.delete(id);seen.delete(id+':chat')
    try{p.dc?.close()}catch{}
    try{p.pc?.close()}catch{}
    if(notifyLeave&&role==='host'){
      broadcast({t:'bye',id})
      pushRoster()
    }else if(notifyLeave&&role==='guest'){
      roster.clear()
      emitPeers()
      setStatus('与房主断开连接')
    }
    onState?.({t:'bye',id})
  }

  function enableRelay(id){
    const p=peers.get(id)
    if(!p||p.dc?.readyState==='open'||p.relay||roomCode==='P2P')return
    p.relay=true
    p.lastSeen=Date.now()
    sendToPeer(id,p,{t:'hello',name:selfName})
    if(role==='host')pushRoster()
    else emitPeers()
    updateConnectedStatus()
  }

  function scheduleRelay(id,entry){
    if(roomCode==='P2P')return
    clearFallback(entry)
    entry.fallbackTimer=setTimeout(()=>enableRelay(id),RELAY_DELAY_MS)
  }

  function handleData(fromId,raw){
    const msg=typeof raw==='string'?(()=>{try{return JSON.parse(raw)}catch{return null}})():raw
    if(!msg||typeof msg.t!=='string')return
    const peer=peers.get(fromId)
    if(peer)peer.lastSeen=Date.now()
    if(msg.t==='hb')return

    if(msg.t==='bye'){
      if(role==='host'&&fromId===msg.id)dropPeer(fromId)
      else if(role==='guest'&&msg.id){
        if(msg.id===fromId)dropPeer(fromId)
        else{
          roster.delete(msg.id)
          emitPeers()
          onState?.({t:'bye',id:msg.id})
        }
      }
      return
    }
    if(msg.t==='hello'){
      const name=String(msg.name||'同学').slice(0,16)
      if(peer){
        peer.name=name
        if(!peer.relay&&peer.dc?.readyState!=='open'){peer.relay=true;clearFallback(peer)}
      }
      if(role==='host')pushRoster()
      else{
        roster.set(fromId,{name,host:true,via:peer?.dc?.readyState==='open'?'p2p':'relay'})
        emitPeers()
      }
      updateConnectedStatus()
      return
    }
    if(msg.t==='p'&&role==='guest'&&Array.isArray(msg.list)){
      roster.clear()
      for(const item of msg.list){
        if(item.id&&item.id!==selfId)roster.set(item.id,{name:String(item.name||'同学').slice(0,16),host:!!item.host,via:item.via})
      }
      emitPeers()
      updateConnectedStatus()
      return
    }
    if(msg.t==='x'){
      // The host trusts the channel, not the payload, for who sent it.
      const from=role==='host'?fromId:String(msg.from||'')
      if(!from||from===selfId||typeof msg.k!=='string'||!fresh(from,msg.n))return
      const to=msg.to?String(msg.to):''
      const payload={t:'x',n:msg.n,from,k:msg.k.slice(0,32),d:msg.d,...(to?{to}:{})}
      if(role==='host'){
        if(to&&to!==selfId){
          const target=peers.get(to)
          if(target&&isConnected(target))sendToPeer(to,target,payload)
          return
        }
        if(!to)broadcast(payload,fromId)
      }else if(to&&to!==selfId)return
      onEvent?.({from,kind:payload.k,data:payload.d,direct:!!to})
      return
    }
    if(msg.t==='s'){
      const id=role==='host'?fromId:msg.id
      if(!id||id===selfId)return
      const payload={...msg,id}
      if(role==='host')broadcast(payload,fromId)
      onState?.(payload)
      return
    }
    if(msg.t==='c'){
      const id=role==='host'?fromId:msg.id
      const text=String(msg.text||'').trim().slice(0,80)
      if(!text||!fresh(id+':chat',msg.n))return
      const name=role==='host'?(peer?.name||'同学'):String(msg.name||roster.get(id)?.name||'同学').slice(0,16)
      const payload={t:'c',id,name,text,n:msg.n}
      if(role==='host')broadcast(payload,fromId)
      onChat?.(payload)
      return
    }
    if(msg.t==='w'&&role==='guest'){
      onWorld?.(msg)
      return
    }
  }

  function wireChannel(id,dc){
    dc.onopen=()=>{
      const p=peers.get(id)
      if(!p)return
      clearFallback(p)
      p.relay=false
      p.lastSeen=Date.now()
      sendToPeer(id,p,{t:'hello',name:selfName})
      if(role==='host')pushRoster()
      else emitPeers()
      updateConnectedStatus()
    }
    dc.onmessage=ev=>handleData(id,ev.data)
    dc.onclose=()=>{
      const p=peers.get(id)
      if(p&&!p.relay)dropPeer(id)
    }
    dc.onerror=()=>{
      const p=peers.get(id)
      if(p&&!p.relay&&roomCode==='P2P')dropPeer(id)
    }
  }

  function wirePc(id,pc,onCandidate){
    pc.onicecandidate=ev=>{
      if(ev.candidate&&onCandidate)onCandidate(ev.candidate.toJSON())
    }
    pc.onconnectionstatechange=()=>{
      const p=peers.get(id)
      if(!p)return
      if(pc.connectionState==='failed'&&roomCode!=='P2P'&&!p.relay){
        enableRelay(id)
      }else if(pc.connectionState==='closed'&&!p.relay){
        dropPeer(id)
      }
    }
  }

  async function flushIce(entry){
    if(!entry?.pc?.remoteDescription||!entry.pendingIce?.length)return
    const queue=entry.pendingIce.splice(0)
    for(const c of queue){
      try{await entry.pc.addIceCandidate(c)}catch{}
    }
  }

  async function onSignal(msg){
    if(!msg||msg.room!==roomCode||msg.from===selfId)return
    if(msg.to&&msg.to!==selfId)return

    if(msg.t==='d'&&msg.d){
      const entry=peers.get(msg.from)
      if(!entry)return
      if(!entry.relay&&entry.dc?.readyState!=='open'){
        entry.relay=true;clearFallback(entry)
      }
      handleData(msg.from,msg.d)
      return
    }
    if(role==='host'&&msg.t==='join'){
      const guestId=msg.from,sid=String(msg.sid||'')
      const existing=peers.get(guestId)
      if(existing&&existing.sid===sid&&(existing.relay||['new','connecting','connected'].includes(existing.pc.connectionState)))return
      if(peers.size>=MAX_PLAYERS-1&&!existing){
        sendSignal({t:'full',to:guestId})
        return
      }
      if(existing)dropPeer(guestId,false)
      const pc=new RTCPeerConnection({iceServers})
      const dc=pc.createDataChannel('mgc',{ordered:true})
      const entry={pc,dc,name:String(msg.name||'同学').slice(0,16),sid,pendingIce:[],relay:false,fallbackTimer:null,lastSeen:Date.now()}
      peers.set(guestId,entry)
      wirePc(guestId,pc,c=>sendSignal({t:'ice',to:guestId,sid,c}))
      wireChannel(guestId,dc)
      scheduleRelay(guestId,entry)
      try{
        const offer=await pc.createOffer()
        await pc.setLocalDescription(offer)
        sendSignal({t:'offer',to:guestId,sid,sdp:pc.localDescription.toJSON()})
      }catch{
        enableRelay(guestId)
      }
      return
    }
    if(role==='guest'&&msg.t==='full'){
      setStatus('房间已满（最多 8 人）')
      leave(false)
      return
    }
    if(role==='guest'&&msg.t==='offer'){
      const hostId=msg.from,sid=String(msg.sid||'')
      if(joinSid&&sid&&sid!==joinSid)return
      const existing=peers.get(hostId)
      if(existing&&existing.sid===sid&&(existing.relay||['new','connecting','connected'].includes(existing.pc.connectionState)))return
      if(peers.size)for(const id of [...peers.keys()])dropPeer(id,false)
      const pc=new RTCPeerConnection({iceServers})
      const entry={pc,dc:null,name:'房主',sid,pendingIce:[],relay:false,fallbackTimer:null,lastSeen:Date.now()}
      peers.set(hostId,entry)
      wirePc(hostId,pc,c=>sendSignal({t:'ice',to:hostId,sid,c}))
      pc.ondatachannel=ev=>{
        const cur=peers.get(hostId)
        if(!cur)return
        cur.dc=ev.channel
        wireChannel(hostId,ev.channel)
      }
      scheduleRelay(hostId,entry)
      try{
        await pc.setRemoteDescription(msg.sdp)
        await flushIce(entry)
        const answer=await pc.createAnswer()
        await pc.setLocalDescription(answer)
        sendSignal({t:'answer',to:hostId,sid,sdp:pc.localDescription.toJSON()})
      }catch{
        enableRelay(hostId)
      }
      return
    }
    if(role==='host'&&msg.t==='answer'){
      const entry=peers.get(msg.from)
      if(!entry||entry.pc.signalingState!=='have-local-offer')return
      if(msg.sid&&entry.sid&&msg.sid!==entry.sid)return
      try{
        await entry.pc.setRemoteDescription(msg.sdp)
        await flushIce(entry)
      }catch{}
      return
    }
    if(msg.t==='ice'&&msg.c){
      const entry=peers.get(msg.from)
      if(!entry)return
      if(msg.sid&&entry.sid&&msg.sid!==entry.sid)return
      if(!entry.pc.remoteDescription){
        entry.pendingIce.push(msg.c)
        return
      }
      try{await entry.pc.addIceCandidate(msg.c)}catch{}
    }
  }

  function startChannels(code){
    mqttReady=false
    if(typeof BroadcastChannel==='function'){
      localBus=new BroadcastChannel('mgc-room-'+code)
      localBus.onmessage=ev=>onSignal(ev.data)
    }
    if(signalFactory){
      mqtt=signalFactory({topic:'mgc/v110/room/'+code,onMessage:onSignal})
      mqtt.ready.then(()=>{
        if(roomCode===code){
          mqttReady=true
          if(peerList().length<=1){
            const suffix=role==='host'?'公网信令已就绪，等待朋友加入':'正在寻找房主…'
            setStatus(suffix,'public')
          }
          if(role==='guest'&&!peers.size)sendSignal({t:'join',sid:joinSid,name:selfName})
        }
      }).catch(()=>{
        if(roomCode===code&&peerList().length<=1){
          setStatus(role==='host'?'仅本机同标签可用（公网信令暂不可达，可改用“口令直连”）':'公网信令暂不可达（可同机多标签测试，或改用“口令直连”）','local')
        }
      })
    }
    keepAlive()
  }

  function keepAlive(){
    if(heartbeat)return
    heartbeat=setInterval(()=>{
      const now=Date.now()
      // Direct channels need it too: a paused or hidden game sends no movement.
      if(now-lastHb>=3500){
        lastHb=now
        for(const [id,p] of peers)if(isConnected(p))sendToPeer(id,p,{t:'hb'})
      }
      for(const [id,p] of peers){
        if(isConnected(p)&&now-p.lastSeen>30000)dropPeer(id)
      }
    },4000)
  }

  function leave(resetText=true){
    if(roomCode&&roomCode!=='P2P'&&peers.size){
      broadcast({t:'bye',id:selfId})
    }
    if(heartbeat){clearInterval(heartbeat);heartbeat=null}
    if(mqtt){mqtt.close();mqtt=null}
    if(localBus){try{localBus.close()}catch{}localBus=null}
    if(manualPc){try{manualPc.close()}catch{}manualPc=null}
    for(const [id,p] of peers){
      clearFallback(p)
      try{p.dc?.close()}catch{}
      try{p.pc?.close()}catch{}
      onState?.({t:'bye',id})
    }
    peers.clear();roster.clear();seen.clear()
    role='';roomCode='';joinSid='';mqttReady=false
    emitPeers()
    if(resetText)setStatus('未联机','')
  }

  async function createRoom(name){
    leave(false)
    selfName=String(name||'马岗同学').trim().slice(0,16)||'马岗同学'
    role='host';roomCode=makeRoomCode()
    setStatus(`正在开启房间 ${roomCode}…`,'connecting')
    emitPeers()
    startChannels(roomCode)
    return roomCode
  }

  async function joinRoom(code,name){
    const clean=normalizeCode(code)
    if(clean.length<4)throw new Error('请输入有效的 6 位房号')
    leave(false)
    selfName=String(name||'马岗同学').trim().slice(0,16)||'马岗同学'
    role='guest';roomCode=clean;joinSid=Math.random().toString(36).slice(2,10)
    setStatus(`正在加入房间 ${clean}…`,'connecting')
    emitPeers()
    startChannels(clean)
    // Immediate local attempt for same-device multi-tab play.
    setTimeout(()=>{if(role==='guest'&&roomCode===clean&&!peers.size)sendSignal({t:'join',sid:joinSid,name:selfName})},150)
    return clean
  }

  // Zero-third-party manual SDP handshake (copy/paste Invite & Answer codes).
  async function createManualInvite(name){
    if(!role)leave(false)
    keepAlive()
    selfName=String(name||'马岗同学').trim().slice(0,16)||'马岗同学'
    if(role!=='host'){role='host';roomCode='P2P'}
    if(peers.size>=MAX_PLAYERS-1)throw new Error('房间已满（最多 8 人）')
    const id='m-'+Math.random().toString(36).slice(2,8)
    const pc=new RTCPeerConnection({iceServers})
    const dc=pc.createDataChannel('mgc',{ordered:true})
    manualPc=pc
    peers.set(id,{pc,dc,name:'朋友',sid:'',pendingIce:[],relay:false,fallbackTimer:null,lastSeen:Date.now()})
    wirePc(id,pc)
    wireChannel(id,dc)
    const offer=await pc.createOffer()
    await pc.setLocalDescription(offer)
    setStatus('正在收集直连地址…','manual')
    await waitIce(pc)
    const sdp=pc.localDescription.toJSON()
    if(!hasCandidates(sdp.sdp)){
      setStatus('当前网络未返回可用直连地址（可能被代理/防火墙拦截）；建议改用“房号联机”自动中继','manual')
    }else{
      setStatus('请把邀请口令发给朋友，并等对方发回应答口令','manual')
    }
    return packSignal({t:'o',id:selfId,sdp})
  }

  async function acceptManualInvite(code,name){
    leave(false)
    const data=await unpackSignal(code)
    if(data.t!=='o'||!data.sdp)throw new Error('这不是有效的邀请口令')
    selfName=String(name||'马岗同学').trim().slice(0,16)||'马岗同学'
    role='guest';roomCode='P2P'
    keepAlive()
    const hostId=String(data.id||'host')
    const pc=new RTCPeerConnection({iceServers})
    peers.set(hostId,{pc,dc:null,name:'房主',sid:'',pendingIce:[],relay:false,fallbackTimer:null,lastSeen:Date.now()})
    wirePc(hostId,pc)
    pc.ondatachannel=ev=>{
      const entry=peers.get(hostId)
      if(!entry)return
      entry.dc=ev.channel
      wireChannel(hostId,ev.channel)
    }
    await pc.setRemoteDescription(data.sdp)
    const answer=await pc.createAnswer()
    await pc.setLocalDescription(answer)
    setStatus('正在收集直连地址…','manual')
    await waitIce(pc)
    const sdp=pc.localDescription.toJSON()
    if(!hasCandidates(sdp.sdp)){
      setStatus('当前网络未返回可用直连地址（可能被代理/防火墙拦截）；建议改用“房号联机”自动中继','manual')
    }else{
      setStatus('请把应答口令发回给房主以完成连接','manual')
    }
    return packSignal({t:'a',id:selfId,sdp})
  }

  async function acceptManualAnswer(code){
    const data=await unpackSignal(code)
    if(data.t!=='a'||!data.sdp)throw new Error('这不是有效的应答口令')
    if(!manualPc)throw new Error('请先点击“生成邀请口令”')
    await manualPc.setRemoteDescription(data.sdp)
    manualPc=null
    setStatus('正在建立直连通道…','manual')
  }

  function sendState(snapshot){
    if(!role)return
    const now=Date.now()
    const msg={t:'s',id:selfId,...snapshot}
    const relayOk=now-lastRelayState>=RELAY_STATE_MS
    if(relayOk)lastRelayState=now
    for(const [id,p] of peers){
      if(!isConnected(p))continue
      if(p.dc?.readyState==='open')sendToPeer(id,p,msg)
      else if(p.relay&&relayOk)sendToPeer(id,p,msg)
    }
  }

  function sendChat(text){
    const clean=String(text||'').trim().slice(0,80)
    if(!clean||!role)return
    const msg={t:'c',id:selfId,name:selfName,text:clean,n:++seq}
    broadcast(msg)
    onChat?.(msg)
  }

  // Invitations, seats, cards and the like. Leave "to" empty to tell the room.
  function sendEvent(kind,data,to=''){
    if(!role)return false
    const msg={t:'x',n:++seq,from:selfId,k:String(kind),d:data,...(to?{to}:{})}
    if(role==='host'&&to){
      const target=peers.get(to)
      if(!target||!isConnected(target))return false
      sendToPeer(to,target,msg)
    }else broadcast(msg)
    return true
  }

  function sendWorld(worldState){
    if(role!=='host'||!syncWorld)return
    broadcast({t:'w',...worldState})
  }

  return {
    createRoom,joinRoom,createManualInvite,acceptManualInvite,acceptManualAnswer,
    sendState,sendChat,sendEvent,sendWorld,leave,
    setName(name){
      selfName=String(name||'马岗同学').trim().slice(0,16)||'马岗同学'
      if(role==='host')pushRoster()
      else for(const [id,p] of peers)if(isConnected(p))sendToPeer(id,p,{t:'hello',name:selfName})
    },
    setSyncWorld(v){syncWorld=!!v},
    get syncWorld(){return syncWorld},
    get role(){return role},
    get roomCode(){return roomCode},
    get name(){return selfName},
    get status(){return statusText},
    get signalKind(){return signalKind},
    get mqttReady(){return mqttReady},
    get selfId(){return selfId},
    get peers(){return peerList()}
  }
}
