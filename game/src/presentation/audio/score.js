import manifest from './audio.json' with {type:'json'}
import special from './special.json' with {type:'json'}

const files=import.meta.glob(['./music/*.mp3','./fx/*.mp3'],{eager:true,query:'?inline',import:'default'})
const roundFiles=import.meta.glob(['./mp3/04_oars.mp3','./special/*.mp3'],{eager:true,query:'?inline',import:'default'})
const tracks=[...manifest.tracks,...special.tracks],sampleRate=manifest.sampleRate||44100
const lists=new Map(),variants=new Map(),requests=new WeakMap()
const crossfade=2,historyKey='smu:score:order:1'
const related={day:['evening','rain','night'],night:['evening','rain','day'],rain:['evening','night','day'],
  evening:['day','night'],chase:['race'],race:['chase'],story:['ending','evening','night'],ending:['story','evening','day']}
const rhythm=new Set(['clubDance','clubBattle','clubDragon','clubSwim','dance','dragon'])
const storyPanels=new Set(['mainStory','unsigned','order-trail','story'])
const conversations=new Set(['talk','visitor','guard','encounter','unsigned','order-trail','receipt','dialogue','cutscene'])
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
const hidden=()=>!!globalThis.document?.hidden
function add(map,key,item){
  if(!map.has(key))map.set(key,[])
  map.get(key).push(item)
}
for(const [i,track] of tracks.entries()){
  if(track.scene)add(lists,track.scene,i)
  if(track.station)add(lists,'station:'+track.station,i)
}
for(const clip of manifest.sfx??[])add(variants,clip.id,clip)
// The keyboard needs one stable, pitched recording, never a random UI variant.
const keySample=manifest.sfx?.find(c=>c.id==='piano')??manifest.sfx?.find(c=>c.keyboardHz>0)
if(keySample)variants.set('piano',[keySample])
for(const clip of special.sfx)add(variants,'round:'+clip.id,clip)
for(const [id,other] of Object.entries({stepTile:'stepStone',stepStair:'stepWood',six:'photo',seat:'chairs',reward:'cash',level:'reward',chain:'wheel',scooter:'wheel'})){
  if(!variants.has(id)&&variants.has(other))variants.set(id,variants.get(other))
}
for(const [scene,neighbors] of Object.entries(related)){
  const candidates=[scene,...neighbors].flatMap(key=>lists.get(key)??[])
  lists.set('pool:'+scene,candidates)
}
if(special.tracks.length)lists.set('special',[manifest.tracks.length])

function sceneFor(state,panel,phase){
  const {activity,hour=10.5,radioStation}=state
  if(panel==='piano'||panel==='rhythm')return null
  if(state.specialRound)return 'special'
  if(state.racing||activity==='race')return 'race'
  if(rhythm.has(activity)&&phase!=='ready'&&phase!=='done')return null
  const car=state.mode==='car'&&!state.tank
  if(car&&radioStation==='off')return null
  if(state.securityStars>0||state.wanted||activity==='detention')return 'chase'
  if(panel==='ending'||state.ending||storyPanels.has(panel)&&state.memory?.get('unsigned:chapter')>=6)return 'ending'
  if(storyPanels.has(panel)||state.storyActive||state.memory?.get('order:phase')>0)return 'story'
  if(car&&!activity&&radioStation&&lists.has('station:'+radioStation))return 'station:'+radioStation
  if(panel==='dinner'||state.inside?.site?.type==='food'&&hour>=16&&hour<20)return 'evening'
  if(panel==='dinnerAlbum'||panel==='album')return 'ending'
  if(panel==='medical'||state.seat||state.inside?.site?.type==='library'||/自习|阅览/.test(state.inside?.room))return 'rain'
  if(panel==='invitation'||['gym','exercise','basket','cup','badminton'].includes(activity))return 'race'
  const wet=state.raining||state.rain>0||state.rain==null&&[2,4,5,7].includes(state.weather)
  return wet?'rain':hour<6||hour>=19?'night':hour>=17?'evening':'day'
}

// Keep the numeric HUD API, including when a station and a scene share their first track.
export function trackFor(state={},panel,phase){
  const key=sceneFor(state,panel,phase),dialogue=conversations.has(panel)
  const previous=requests.get(state)
  if(previous?.key===key&&previous.dialogue===dialogue)return previous.index
  const index=(lists.get('pool:'+key)??lists.get(key))?.[0]??null
  requests.set(state,{index,key,dialogue})
  return index
}

function rotation(){
  let history={}
  try{
    const saved=JSON.parse(localStorage.getItem(historyKey))
    if(saved&&typeof saved==='object'&&!Array.isArray(saved))history=saved
  }catch{}
  const id=i=>tracks[i].file??tracks[i].id
  function order(key,index){
    const list=lists.get('pool:'+key)??lists.get(key)??[index]
    const own=lists.get(key)??list
    const first=(own.findIndex(i=>id(i)===history[key])+1)%Math.max(1,own.length)
    const sequence=[...own.slice(first),...own.slice(0,first),...list.slice(own.length)]
    return [...sequence.filter(i=>id(i)!==history.last),...sequence.filter(i=>id(i)===history.last)]
  }
  function remember(key,index){
    history[key]=history.last=id(index)
    try{localStorage.setItem(historyKey,JSON.stringify(history))}catch{}
  }
  return {order,remember}
}

function readAudio(file){
  const key='./'+file.replace(/^\.\//,'')
  const url=files[key]??roundFiles[key]
  if(!url?.startsWith('data:'))return null
  const bytes=atob(url.slice(url.indexOf(',')+1)),data=new Uint8Array(bytes.length)
  for(let i=0;i<bytes.length;i++)data[i]=bytes.charCodeAt(i)
  return data.buffer
}

function loopPoints(source,clip){
  const duration=source.buffer.duration
  const end=Math.min(duration,clip.loopEnd>0?clip.loopEnd/sampleRate:duration)
  const start=Math.max(0,(clip.loopStart||0)/sampleRate)
  source.loop=true;source.loopStart=start<end?start:0;source.loopEnd=end
}

export function score(ctx,buses,load=readAudio){
  const music=ctx.createGain(),radio=ctx.createGain(),voices=new Set(),layers=new Map(),last=new Map()
  const pending=new Map(),buffers=new Map(),unavailable=new Set(),jobs=new Set()
  const playlist=rotation()
  let gap,panelDuck=false,sceneDuck=false
  let active=null,outgoing=null,requested=null,generation=0,revision=0,disposed=false,duckers=0,bytes=0
  music.connect(buses.music)
  radio.connect(buses.radio??buses.music)

  // Decode on first use. Active nodes keep their own buffer even after LRU eviction.
  function decode(file){
    if(!file||unavailable.has(file))return null
    if(buffers.has(file)){
      const buffer=buffers.get(file)
      buffers.delete(file);buffers.set(file,buffer);return buffer
    }
    if(!pending.has(file)){
      const job=Promise.resolve().then(()=>load(file)).then(data=>data?.byteLength?ctx.decodeAudioData(data):null).then(buffer=>{
        if(disposed)return null
        if(!buffer){unavailable.add(file);return null}
        buffers.set(file,buffer);bytes+=buffer.length*buffer.numberOfChannels*4
        while(bytes>48*1024*1024&&buffers.size>1){
          const [key,old]=buffers.entries().next().value
          buffers.delete(key);bytes-=old.length*old.numberOfChannels*4
        }
        return buffer
      }).catch(()=>{unavailable.add(file);return null}).finally(()=>pending.delete(file))
      pending.set(file,job)
    }
    return pending.get(file)
  }
  function schedule(job){
    const task=job.catch(()=>{}).finally(()=>jobs.delete(task))
    jobs.add(task);return task
  }
  async function ready(){while(jobs.size)await Promise.allSettled([...jobs])}
  function pick(id){
    const list=variants.get(id)
    if(!list?.length)return null
    let i=Math.floor(Math.random()*list.length)
    if(i===last.get(id))i=(i+1)%list.length
    last.set(id,i);return list[i]
  }
  function duck(delta=0){
    duckers+=delta
    const lower=duckers>0||panelDuck||sceneDuck
    music.gain.setTargetAtTime(lower?10**(-10/20):1,ctx.currentTime,lower?.035:.14)
    if(buses.radio)radio.gain.setTargetAtTime(lower?10**(-10/20):1,ctx.currentTime,lower?.035:.14)
  }
  function dialogue(on){
    if(sceneDuck===on||disposed)return
    sceneDuck=on;duck()
  }
  function voice(buffer,out,pan,signal,lower=false){
    const source=ctx.createBufferSource(),level=ctx.createGain()
    const stereo=pan!=null&&ctx.createStereoPanner?ctx.createStereoPanner():null
    source.buffer=buffer;source.connect(level)
    if(stereo){stereo.pan.value=clamp(pan,-1,1);level.connect(stereo);stereo.connect(out)}
    else level.connect(out)
    const v={source,level,stereo,stop,release}
    function release(){
      if(!voices.delete(v))return
      signal?.removeEventListener('abort',stop);source.onended=null
      source.disconnect();level.disconnect();stereo?.disconnect()
      if(lower)duck(-1)
    }
    function stop(){try{source.stop()}catch{}release()}
    source.onended=release;voices.add(v)
    signal?.addEventListener('abort',stop,{once:true})
    if(lower)duck(1)
    return v
  }
  function fade(v,seconds){
    if(!v||!voices.has(v))return
    const now=ctx.currentTime,gain=v.level.gain,value=gain.value
    gain.cancelScheduledValues(now);gain.setValueAtTime(value,now)
    gain.linearRampToValueAtTime(0,now+seconds);v.source.stop(now+seconds+.01)
  }
  function switchMusic(next,seconds){
    // A rapid station change should never leave a stack of fading songs.
    if(outgoing&&voices.has(outgoing))outgoing.stop()
    outgoing=active;active=next;fade(outgoing,seconds)
    if(outgoing){
      const previous=outgoing
      previous.source.onended=()=>{previous.release();if(outgoing===previous)outgoing=null}
    }
  }
  async function play(key,index,token){
    const roam=key==='day'||key==='night'
    for(const candidate of playlist.order(key,index)){
      const track=tracks[candidate],buffer=await decode(track.file)
      if(disposed||token!==revision)return
      if(!buffer)continue
      const v=voice(buffer,String(key).startsWith('station:')?radio:music),now=ctx.currentTime
      try{
        loopPoints(v.source,track);v.source.loop=!roam
        v.level.gain.setValueAtTime(0,now);v.level.gain.linearRampToValueAtTime(1,now+crossfade)
        if(roam){
          v.source.onended=()=>{
            v.release()
            if(active!==v||disposed||token!==revision)return
            active=null
            gap=setTimeout(()=>{
              if(token===revision&&!disposed)schedule(play(key,index,token))
            },30000+Math.floor(Math.random()*60001))
          }
          v.source.start(now,0,v.source.loopEnd)
        }else v.source.start(now)
        switchMusic(v,crossfade);playlist.remember(key,candidate);return
      }catch{v.stop()}
    }
    switchMusic(null,crossfade)
  }
  function select(index,state){
    if(disposed)return
    const request=requests.get(state)
    const contextual=request?.index===index&&request!=null
    const lower=contextual&&request.dialogue
    if(lower!==panelDuck){panelDuck=lower;duck()}
    const selected=tracks[index]?(contextual?request.key:tracks[index].scene??index):null
    const bus=String(selected).startsWith('station:')?'radio':'music'
    const key=state?.volumes?.[bus]===0?null:selected
    if(key===requested)return
    clearTimeout(gap);requested=key;revision++
    if(key===null){switchMusic(null,.3);return}
    return schedule(play(key,index,revision))
  }

  function cue(id,edit={}){
    if(disposed||hidden()||edit.signal?.aborted||edit.volume===0)return
    const clip=pick(id),token=generation
    if(!clip)return
    return schedule((async()=>{
      const buffer=await decode(clip.file)
      if(!buffer||disposed||token!==generation||hidden()||edit.signal?.aborted)return
      const {offset=0,length=buffer.duration,rate=clip.scope==='special-only'?1:.975+Math.random()*.05,volume=1,delay=0,pan,signal}=edit
      const duration=Math.min(buffer.duration-offset,length)
      if(!(duration>0&&offset>=0&&rate>0&&volume>0))return
      const now=ctx.currentTime+Math.max(0,delay),end=now+duration/rate
      const out=buses[edit.bus??clip.bus]??buses.effects
      const shots=[...voices].filter(v=>v.shot)
      if(shots.length>=24)shots[0].stop()
      const v=voice(buffer,out,pan,signal,edit.duck??(id==='chairs'||id==='six'))
      try{
        v.shot=true;v.source.playbackRate.value=rate
        v.level.gain.setValueAtTime(volume,now)
        v.level.gain.setValueAtTime(volume,end-Math.min(.055,(end-now)/3))
        v.level.gain.linearRampToValueAtTime(0,end)
        v.source.start(now,offset,duration)
      }catch{v.stop()}
    })())
  }

  // A moving emitter owns a single slot, including while its sample is decoding.
  function mix(slot){
    const {v,settings:{volume=1,rate=1,pan=0}}=slot,now=ctx.currentTime
    v.level.gain.setTargetAtTime(volume,now,.055)
    v.source.playbackRate.setTargetAtTime(clamp(rate,.25,4),now,.08)
    v.stereo?.pan.setTargetAtTime(clamp(pan,-1,1),now,.08)
  }
  function layer(key,id,settings={}){
    if(disposed)return
    const old=layers.get(key)
    if(!id||settings.volume<=0){
      if(old){layers.delete(key);fade(old.v,.15)}
      return
    }
    if(old?.id===id){old.settings=settings;if(old.v)mix(old);return}
    if(old){layers.delete(key);fade(old.v,.15)}
    const clip=pick(id)
    if(!clip)return
    const slot={id,settings}
    layers.set(key,slot)
    return schedule((async()=>{
      const buffer=await decode(clip.file)
      if(disposed||layers.get(key)!==slot||!buffer)return
      const v=slot.v=voice(buffer,buses[slot.settings.bus??clip.bus]??buses.effects,slot.settings.pan??0)
      try{
        if(clip.loop!==false)loopPoints(v.source,clip)
        v.level.gain.value=0;v.source.playbackRate.value=slot.settings.rate??1
        mix(slot);v.source.start()
        v.source.onended=()=>{v.release();if(layers.get(key)===slot)layers.delete(key)}
      }catch{v.stop();layers.delete(key)}
    })())
  }
  function sound(id,settings={}){
    if(id==='piano'&&keySample){
      const rate=261.625565*2**((settings.semitones??0)/12)/(keySample.keyboardHz||261.625565)
      return cue(id,{volume:.58,length:1.8*rate,rate})
    }
    if(settings.loop??variants.get(id)?.[0]?.loop)return layer(settings.key??id,id,settings)
    return cue(id,settings)
  }
  function silence(){
    clearTimeout(gap)
    generation++;revision++;requested=active=outgoing=null;layers.clear()
    for(const v of voices)v.stop()
  }
  function dispose(){
    if(disposed)return
    silence();disposed=true;music.disconnect();radio.disconnect();buffers.clear();pending.clear();last.clear()
  }
  return {select,cue,sound,event:sound,layer,dialogue,ready,silence,dispose}
}
