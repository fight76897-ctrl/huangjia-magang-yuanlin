// Minimal MQTT 3.1.1 client over Secure WebSocket (no npm dependencies).
// Used solely to exchange WebRTC handshake payloads (SDP/ICE) when joining
// by room code; gameplay traffic always travels peer-to-peer over WebRTC.

const encoder=new TextEncoder(),decoder=new TextDecoder()

function encodeLength(len){
  const out=[]
  let x=len
  do{
    let byte=x&0x7f
    x>>>=7
    if(x>0)byte|=0x80
    out.push(byte)
  }while(x>0)
  return out
}

function encodeString(str){
  const bytes=encoder.encode(str)
  return [bytes.length>>>8,bytes.length&0xff,...bytes]
}

function packet(header,body){
  const len=encodeLength(body.length)
  const out=new Uint8Array(1+len.length+body.length)
  out[0]=header
  out.set(len,1)
  out.set(body,1+len.length)
  return out
}

function connectPacket(clientId){
  const body=[
    0,4,77,81,84,84, // "MQTT"
    4,               // Protocol level 3.1.1
    2,               // Clean session
    0,60,            // Keep alive: 60s
    ...encodeString(clientId)
  ]
  return packet(0x10,body)
}

function subscribePacket(id,topic){
  const body=[id>>>8,id&0xff,...encodeString(topic),0]
  return packet(0x82,body)
}

function publishPacket(topic,payload){
  const t=encodeString(topic)
  const p=encoder.encode(payload)
  const body=new Uint8Array(t.length+p.length)
  body.set(t,0)
  body.set(p,t.length)
  return packet(0x30,body)
}

function parseFrames(buf,onPublish,onConnack){
  let pos=0
  while(pos<buf.length){
    const header=buf[pos],type=header>>>4
    let mult=1,len=0,idx=pos+1,done=false
    while(idx<buf.length){
      const b=buf[idx++]
      len+=(b&0x7f)*mult
      if((b&0x80)===0){done=true;break}
      mult*=128
    }
    if(!done||idx+len>buf.length)break
    const end=idx+len
    if(type===2&&len>=2){
      onConnack(buf[idx+1])
    }else if(type===3){
      const tLen=(buf[idx]<<8)|buf[idx+1]
      let start=idx+2+tLen
      const topic=decoder.decode(buf.subarray(idx+2,start))
      const qos=(header>>>1)&3
      if(qos>0)start+=2
      const text=decoder.decode(buf.subarray(start,end))
      onPublish(topic,text)
    }
    pos=end
  }
  return buf.slice(pos)
}

export const defaultBrokers=[
  'wss://broker-cn.emqx.io:8084/mqtt',
  'wss://broker.emqx.io:8084/mqtt'
]

export function openMqttSignal({topic,onMessage,urls=defaultBrokers,timeoutMs=4500}){
  let ws=null,closed=false,ping=null,pid=1,pending=new Uint8Array(0),activeUrl=''
  const openOne=url=>new Promise((resolve,reject)=>{
    let settled=false
    const socket=new WebSocket(url,['mqtt'])
    socket.binaryType='arraybuffer'
    const timer=setTimeout(()=>{
      if(!settled){settled=true;try{socket.close()}catch{}reject(new Error('timeout'))}
    },timeoutMs)
    socket.onopen=()=>{
      const id='mgc-'+Math.random().toString(36).slice(2,10)+'-'+Date.now().toString(36).slice(-4)
      socket.send(connectPacket(id))
    }
    socket.onmessage=ev=>{
      const chunk=new Uint8Array(ev.data)
      const merged=new Uint8Array(pending.length+chunk.length)
      merged.set(pending,0);merged.set(chunk,pending.length)
      pending=parseFrames(merged,(_,text)=>{
        try{onMessage(JSON.parse(text))}catch{}
      },code=>{
        clearTimeout(timer)
        if(settled)return
        if(code===0){
          settled=true;ws=socket;activeUrl=url
          socket.send(subscribePacket(pid++,topic))
          ping=setInterval(()=>{
            if(ws?.readyState===WebSocket.OPEN)ws.send(new Uint8Array([0xc0,0]))
          },25000)
          resolve(url)
        }else{
          settled=true;try{socket.close()}catch{}reject(new Error('connack:'+code))
        }
      })
    }
    socket.onerror=()=>{
      clearTimeout(timer)
      if(!settled){settled=true;try{socket.close()}catch{}reject(new Error('error'))}
    }
    socket.onclose=()=>{
      clearTimeout(timer)
      if(!settled){settled=true;reject(new Error('closed'))}
    }
  })

  const ready=(async()=>{
    let lastError=null
    for(const url of urls){
      if(closed)throw new Error('closed')
      pending=new Uint8Array(0)
      try{return await openOne(url)}catch(err){lastError=err}
    }
    throw lastError||new Error('signal_unavailable')
  })()

  return {
    ready,
    get url(){return activeUrl},
    send(msg){
      if(!closed&&ws?.readyState===WebSocket.OPEN){
        try{ws.send(publishPacket(topic,JSON.stringify(msg)))}catch{}
      }
    },
    close(){
      closed=true
      if(ping){clearInterval(ping);ping=null}
      if(ws){
        try{if(ws.readyState===WebSocket.OPEN)ws.send(new Uint8Array([0xe0,0]))}catch{}
        try{ws.close()}catch{}
        ws=null
      }
    }
  }
}
