import manifest from './audio.json' with {type:'json'}

const tracks=manifest.tracks,clips=manifest.sfx
const files=import.meta.glob(['./mp3/*.mp3','./sfx/*.wav'],{eager:true,query:'?inline',import:'default'})
const rhythm=new Set(['clubDance','clubBattle','clubDragon','clubSwim','dance','dragon','race'])
const practice=new Set(['gym','exercise','basket','cup','badminton'])
export function trackFor(state,panel,phase){
  const {activity,inside,hour}=state
  if(panel==='piano'||panel==='rhythm'||rhythm.has(activity)&&phase!=='ready'&&phase!=='done')return null
  if(state.specialRound)return 3
  if(panel==='album'||panel==='dinnerAlbum')return 4
  if(panel==='dinner')return 1
  if(panel==='invitation'||activity?.startsWith('club')||practice.has(activity)||rhythm.has(activity))return 3
  if(state.seat||panel==='medical'||inside&&(state.raining||inside.site.type==='library'||/自习|阅览/.test(inside.room)))return 2
  return hour>=6&&hour<19?0:null
}

async function readAudio(file){
  const url=files['./'+file]
  if(url?.startsWith('data:')){
    const bytes=atob(url.slice(url.indexOf(',')+1)),data=new Uint8Array(bytes.length)
    for(let i=0;i<bytes.length;i++)data[i]=bytes.charCodeAt(i)
    return data.buffer
  }
  if(import.meta.env.DEV&&url)return (await fetch(url)).arrayBuffer()
  throw Error('Missing audio: '+file)
}

export function score(ctx,buses,load=readAudio){
  const music=ctx.createGain(),pending=new Map(),effects=new Map(),voices=new Set()
  music.connect(buses.music)
  let requested=null,current=null,revision=0,timer,disposed=false,duckers=0
  function decode(file){
    if(!pending.has(file))pending.set(file,load(file).then(bytes=>ctx.decodeAudioData(bytes)).finally(()=>pending.delete(file)))
    return pending.get(file)
  }
  function fadeOut(){
    if(!current)return
    const {source,level}=current,now=ctx.currentTime
    const value=level.gain.value
    level.gain.cancelScheduledValues(now)
    level.gain.setValueAtTime(value,now)
    level.gain.linearRampToValueAtTime(0,now+1)
    source.stop(now+1.02);current=null
  }
  function select(index){
    if(disposed||requested===index)return
    requested=index;clearTimeout(timer)
    const token=++revision
    if(index===null){fadeOut();return}
    if(current?.index===index)return
    // Let transient room changes settle before allocating a stereo buffer.
    timer=setTimeout(async()=>{
      try{
        const track=tracks[index],buffer=await decode(track.files.find(path=>path.endsWith('.mp3')))
        if(token!==revision||disposed)return
        const source=ctx.createBufferSource(),level=ctx.createGain(),now=ctx.currentTime
        source.buffer=buffer;source.loop=true
        source.loopStart=track.loopStart/manifest.sampleRate;source.loopEnd=track.loopEnd/manifest.sampleRate
        source.connect(level);level.connect(music)
        level.gain.setValueAtTime(0,now);level.gain.linearRampToValueAtTime(1,now+1)
        source.onended=()=>{source.disconnect();level.disconnect();voices.delete(source)}
        source.start(now);voices.add(source);fadeOut();current={source,level,index}
      }catch{if(token===revision)fadeOut()}
    },85)
  }
  function duck(delta){
    duckers+=delta
    music.gain.setTargetAtTime(duckers?10**(-10/20):1,ctx.currentTime,duckers?.035:.14)
  }
  let generation=0
  async function cue(id,edit){
    const clip=clips.find(item=>item.id===id),token=generation
    if(!clip||disposed)return
    try{
      if(!effects.has(id))effects.set(id,decode(clip.file))
      const buffer=await effects.get(id)
      if(disposed||token!==generation||document.hidden||edit?.signal?.aborted)return
      const source=ctx.createBufferSource(),lower=edit?!!edit.duck:id==='chairs'||id==='six'
      source.buffer=buffer
      const gain=edit?ctx.createGain():null,stop=()=>source.stop()
      const pan=edit?.pan&&ctx.createStereoPanner?ctx.createStereoPanner():null
      source.onended=()=>{
        edit?.signal?.removeEventListener('abort',stop)
        voices.delete(source);source.disconnect();gain?.disconnect();pan?.disconnect()
        if(lower&&!disposed)duck(-1)
      }
      if(edit){
        const {offset=0,length=buffer.duration,rate=1,volume=1,signal,delay=0}=edit
        const duration=Math.min(buffer.duration-offset,length),now=ctx.currentTime+delay,end=now+duration/rate
        if(duration<=0)return
        source.playbackRate.value=rate;source.connect(gain)
        if(pan){pan.pan.value=edit.pan;gain.connect(pan);pan.connect(buses.effects)}
        else gain.connect(buses.effects)
        gain.gain.setValueAtTime(volume,now);gain.gain.setValueAtTime(volume,end-Math.min(.055,(end-now)/3))
        gain.gain.linearRampToValueAtTime(0,end)
        signal?.addEventListener('abort',stop,{once:true})
        source.start(now,offset,duration)
      }else{source.connect(buses.effects);source.start()}
      voices.add(source);if(lower)duck(1)
    }catch{effects.delete(id)}
  }
  function silence(){
    generation++;select(null)
    for(const source of voices)source.stop()
  }
  function dispose(){
    silence();disposed=true;music.disconnect();effects.clear();voices.clear()
  }
  return {select,cue,silence,dispose}
}
