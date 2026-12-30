import manifest from '../../src/presentation/audio/audio.json'
import catalog from '../../src/presentation/audio/sources.json'

const root='/src/presentation/audio/',local='/.audio-candidates/audition/'
const options=await fetch(local+'audio.json').then(r=>r.json()).catch(()=>({tracks:[]}))
const active=[...manifest.tracks,...options.tracks]
const scenes={day:['日间漫游','01_bridge'],night:['夜间漫游'],rain:['雨天与自习','03_a01'],evening:['傍晚食堂','02_noodles'],chase:['追捕'],race:['比赛','04_oars'],story:['主线','05_timer'],ending:['结局','05_timer']}
const $=id=>document.getElementById(id)
const make=(name,text='')=>{const el=document.createElement(name);el.textContent=text;return el}
const player=url=>{const a=make('audio');a.controls=true;a.preload='none';if(url)a.src=url;return a}
document.addEventListener('play',e=>{for(const a of document.querySelectorAll('audio'))if(a!==e.target)a.pause()},true)
$('count').textContent=`${manifest.tracks.length} 首在用 · ${options.tracks.length} 首本机备选 · ${manifest.sfx.length} 个音效样本 · ${manifest.sampleRate} Hz`
for(const [scene,[title,old]] of Object.entries(scenes)){
  const row=make('article'),wrap=make('div'),left=make('div'),right=make('div'),select=make('select')
  wrap.className='compare';left.className=right.className='track'
  left.append(make('h2',title+' · 旧版'),old?player(root+'mp3/'+old+'.mp3'):make('small','原场景没有专用配乐'))
  const all=catalog.tracks.filter(r=>r.scene===scene)
  for(const r of all){
    const ready=active.some(t=>t.id===r.id)
    select.add(new Option(`${ready?r.alternate?'备选':'在用':'缺档'} · ${r.name}`,r.id))
  }
  select.value=all.find(r=>active.some(t=>r.id===t.id))?.id??all[0].id
  select.setAttribute('aria-label',title+'新版曲目')
  const sound=player(),jump=make('button','试听接缝'),info=make('output'),source=make('a')
  source.rel='noreferrer';source.target='_blank'
  select.onchange=()=>{
    const r=all.find(v=>v.id===select.value),t=active.find(v=>v.id===select.value)
    sound.pause();sound.removeAttribute('src');sound.load();sound.hidden=jump.disabled=!t
    source.textContent=r.author+' · '+r.license;source.href=r.url
    info.textContent=t?`${t.loopStart} → ${t.loopEnd} 帧 · ${t.durationSeconds.toFixed(3)} 秒`:`待补：${r.source}`
    if(!t)return
    sound.src=(r.alternate?local:root)+t.file;sound.loop=true
    jump.onclick=async()=>{sound.currentTime=Math.max(0,t.loopEnd/manifest.sampleRate-2);await sound.play()}
  }
  select.onchange();right.append(select,sound,info,jump,source);wrap.append(left,right);row.append(wrap);$('tracks').append(row)
}
for(const s of manifest.sfx){
  const tr=make('tr'),old=make('td'),current=make('td'),sound=player(root+s.file)
  sound.loop=s.loop;current.append(sound)
  if(['seat','meal','page','photo','chairs','six'].includes(s.id))old.append(player(root+'sfx/'+s.id+'.wav'))
  tr.append(make('td',s.file.split('/').pop()),old,current,make('td',s.loop?`${s.loopStart} → ${s.loopEnd}`:'单次'));$('effects').append(tr)
}
