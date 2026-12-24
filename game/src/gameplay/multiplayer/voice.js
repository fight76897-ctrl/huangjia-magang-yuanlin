// Voice in a room, by distance. Every pair of friends has its own direct audio
// link, set up with messages over the room. Nothing is recorded, and no sound
// passes through the host or the relay. The closer two characters stand, the
// louder they hear each other.
import {createElement,Mic,MicOff} from 'lucide'
import './voice.css'

// Full volume within NEAR metres, silent from FAR.
const NEAR=4,FAR=36,LOUD=.03,HOLD=350
export const voiceVolume=d=>d<=NEAR?1:d>=FAR?0:((FAR-d)/(FAR-NEAR))**1.6

export function createVoice({mp,hero,camera,notice,iceServers,together=()=>[]}){
  const links=new Map(),failed=new Set()
  let ctx=null,mic=null,own=null,asking=false,next=0,spoke=0,tipped=false
  const track=()=>mic?.getAudioTracks()[0]??null
  // Of each pair, the same one always sends the offer.
  const caller=id=>mp.room.selfId<id
  const send=(to,data)=>mp.send('voice',data,to)

  function audio(){
    const Context=window.AudioContext||window.webkitAudioContext
    if(!ctx&&Context)ctx=new Context()
    if(ctx?.state==='suspended')ctx.resume().catch(()=>{})
    return ctx
  }
  // Browsers hold sound back until the page has been clicked or a key pressed.
  function wake(){
    if(ctx?.state==='suspended')ctx.resume().catch(()=>{})
    for(const l of links.values())if(l.player?.paused)l.player.play().catch(()=>{})
  }
  addEventListener('pointerdown',wake);addEventListener('keydown',wake)

  const samples=new Uint8Array(256)
  function loudness(meter){
    meter.getByteTimeDomainData(samples)
    let sum=0
    for(const v of samples)sum+=(v-128)**2
    return Math.sqrt(sum/samples.length)/128
  }
  function listen(stream){
    const c=audio()
    if(!c)return {}
    const source=c.createMediaStreamSource(stream),meter=c.createAnalyser()
    meter.fftSize=256
    source.connect(meter)
    return {source,meter}
  }

  // ------------------------------------------------------------------ links
  function link(id){
    const pc=new RTCPeerConnection(iceServers?{iceServers}:{})
    const l={id,pc,sender:null,queue:[],player:null,source:null,meter:null,gain:null,pan:null,mark:null,volume:0,loud:-1e9}
    links.set(id,l)
    pc.onicecandidate=e=>{if(e.candidate&&links.get(id)===l)send(id,{ice:e.candidate.toJSON()})}
    pc.ontrack=e=>attach(l,e.track)
    pc.onconnectionstatechange=()=>{
      if(pc.connectionState!=='failed'||links.get(id)!==l)return
      drop(id);failed.add(id)
      notice(`和${mp.name(id)}的语音连不通（网络不允许直连）`)
    }
    return l
  }
  function attach(l,incoming){
    const stream=new MediaStream([incoming])
    // Chrome feeds a friend's stream to Web Audio only while an element plays it.
    const player=new Audio()
    player.srcObject=stream
    l.player=player
    const c=audio()
    if(c){
      Object.assign(l,listen(stream))
      player.muted=true
      l.gain=c.createGain();l.gain.gain.value=0
      l.source.connect(l.gain)
      l.pan=c.createStereoPanner?.()??null
      if(l.pan){l.gain.connect(l.pan);l.pan.connect(c.destination)}else l.gain.connect(c.destination)
    }else player.volume=0
    player.play().catch(()=>{})
  }
  function drop(id){
    const l=links.get(id)
    if(!l)return
    links.delete(id)
    l.pc.onicecandidate=l.pc.ontrack=l.pc.onconnectionstatechange=null
    try{l.pc.close()}catch{}
    if(l.player){l.player.pause();l.player.srcObject=null}
    for(const node of [l.source,l.gain,l.pan])node?.disconnect()
    if(l.mark){l.mark.removeFromParent();l.mark.material.map.dispose();l.mark.material.dispose()}
  }
  const flush=l=>{for(const c of l.queue.splice(0))l.pc.addIceCandidate(c).catch(()=>{})}

  async function offer(id){
    const l=link(id)
    l.sender=l.pc.addTransceiver('audio',{direction:'sendrecv'}).sender
    await l.sender.replaceTrack(track())
    await l.pc.setLocalDescription(await l.pc.createOffer())
    if(links.get(id)===l)send(id,{sdp:l.pc.localDescription.toJSON()})
  }
  function connect(id){
    if(links.has(id)||failed.has(id))return
    if(caller(id))offer(id).catch(()=>drop(id))
    else send(id,{want:true})
  }
  async function receive(from,data){
    if(data?.want){
      if(caller(from)&&!links.has(from))await offer(from)
      return
    }
    if(data?.sdp?.type==='offer'){
      drop(from);failed.delete(from)
      const l=link(from)
      await l.pc.setRemoteDescription(data.sdp)
      // Both directions from the start, so opening the microphone later needs no new offer.
      const line=l.pc.getTransceivers()[0]
      line.direction='sendrecv';l.sender=line.sender
      await l.sender.replaceTrack(track())
      await l.pc.setLocalDescription(await l.pc.createAnswer())
      if(links.get(from)!==l)return
      send(from,{sdp:l.pc.localDescription.toJSON()})
      flush(l)
      return
    }
    const l=links.get(from)
    if(!l)return
    if(data?.sdp?.type==='answer'){
      if(l.pc.signalingState!=='have-local-offer')return
      await l.pc.setRemoteDescription(data.sdp)
      flush(l)
    }else if(data?.ice){
      if(l.pc.remoteDescription)l.pc.addIceCandidate(data.ice).catch(()=>{})
      else l.queue.push(data.ice)
    }
  }

  // ------------------------------------------------------------- microphone
  async function open(){
    if(mic||asking||!mp.active)return
    if(!navigator.mediaDevices?.getUserMedia||typeof RTCPeerConnection!=='function'){
      notice('这个网址用不了麦克风：请用 https 网址，或在本机打开游戏');return
    }
    asking=true;paint()
    const context=audio()
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}})
      if(!mp.active){for(const t of stream.getTracks())t.stop();return}
      mic=stream
      track().onended=close
      if(context)own=listen(mic)
      for(const l of links.values())l.sender?.replaceTrack(track()).catch(()=>{})
      failed.clear()
      for(const f of mp.friends())connect(f.id)
      if(!tipped){tipped=true;notice('麦克风已开，离得越近听得越清楚。戴耳机可以避免回声。')}
    }catch(err){
      notice(err?.name==='NotAllowedError'?'没有拿到麦克风权限，可以在浏览器地址栏里允许':'打开麦克风失败：没有找到可用的麦克风')
    }finally{asking=false;paint()}
  }
  // Releases the microphone itself; friends can still be heard.
  function close(){
    for(const t of mic?.getTracks()??[]){t.onended=null;t.stop()}
    mic=null
    own?.source?.disconnect();own=null
    for(const l of links.values())l.sender?.replaceTrack(null).catch(()=>{})
    paint()
  }
  const toggle=()=>mic?close():open()

  // ------------------------------------------------------------------ button
  const button=document.createElement('button')
  button.id='voiceMic';button.type='button';button.hidden=true
  button.onclick=()=>{button.blur();toggle()}
  document.querySelector('#mpBar')?.append(button)
  function paint(){
    button.hidden=!mp.active
    button.classList.toggle('live',!!mic)
    if(!mic)button.classList.remove('talking')
    const label=document.createElement('span'),key=document.createElement('kbd')
    label.textContent=asking?'等待授权…':mic?'闭麦':'开麦';key.textContent='Y'
    button.title=mic?'关掉麦克风（Y）':'打开麦克风和朋友说话（Y），离得越近声音越大'
    button.replaceChildren(createElement(mic?Mic:MicOff,{'aria-hidden':'true'}),label,key)
  }

  // ------------------------------------------------------------------- mixing
  function marker(l,now){
    const friend=mp.remotes.get(l.id)
    const show=!!friend?.label?.visible&&l.volume>.02&&now-l.loud<HOLD
    if(show&&!l.mark){
      l.mark=mp.sprite('🎤','rgba(12,32,39,0.8)','#9dffd0',22,10,5)
      mp.remotes.group.add(l.mark)
    }
    if(!l.mark)return
    l.mark.visible=show
    if(show){l.mark.position.copy(friend.label.position);l.mark.position.y+=friend.bubble?.visible?.62:.3}
  }
  function update({t,state}){
    const now=performance.now()
    for(const l of links.values())marker(l,now)
    // Volumes ten times a second are smooth enough; the ramps fill the gaps.
    if(t<next&&next-t<1)return
    next=t+.1
    if(own?.meter){
      if(loudness(own.meter)>LOUD)spoke=now
      button.classList.toggle('talking',now-spoke<HOLD)
    }
    if(!links.size)return
    const view=camera.matrixWorld.elements,me=hero.root.position,here=mp.roomKey(state.inside)
    // Friends in the same party game hear each other wherever the game puts them.
    const playing=new Set(together())
    for(const l of links.values()){
      const friend=mp.remotes.get(l.id)
      let volume=0,side=0
      if(playing.has(l.id))volume=1
      else if(friend?.ready&&friend.inside===here){
        const at=friend.root.visible?friend.root.position:friend.target
        const dx=at.x-me.x,dz=at.z-me.z,d=Math.hypot(dx,at.y-me.y,dz)
        volume=voiceVolume(d)
        // Left and right as seen by the camera.
        if(d>1)side=Math.max(-1,Math.min(1,(dx*view[0]+dz*view[2])/d))*.75
      }
      l.volume=volume
      if(l.gain){
        l.gain.gain.setTargetAtTime(volume,ctx.currentTime,.08)
        l.pan?.pan.setTargetAtTime(side,ctx.currentTime,.08)
      }else if(l.player)l.player.volume=volume
      if(l.meter&&loudness(l.meter)>LOUD)l.loud=now
    }
  }

  mp.handle(({from,kind,data})=>{
    if(kind!=='voice')return false
    receive(from,data).catch(()=>drop(from))
    return true
  })
  mp.on('join',({id})=>{if(mic)connect(id)})
  mp.on('gone',({id})=>{drop(id);failed.delete(id)})
  mp.on('reset',()=>{close();for(const id of [...links.keys()])drop(id);failed.clear()})
  mp.on('status',paint)
  mp.on('peers',paint)
  mp.on('frame',update)
  paint()

  return {open,close,toggle,update,get live(){return !!mic},get links(){return links}}
}
