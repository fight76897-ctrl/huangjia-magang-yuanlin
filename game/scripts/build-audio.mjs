// Run from game/: node scripts/build-audio.mjs [--check | --only-missing]
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {existsSync,lstatSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,realpathSync,renameSync,rmdirSync,unlinkSync,writeFileSync} from 'node:fs'
import {basename,dirname,join,resolve} from 'node:path'
import {isDeepStrictEqual,parseArgs} from 'node:util'
import {fileURLToPath} from 'node:url'

const rate=44100,peakLimit=-1,maxAudioBytes=20_000_000,maxHtmlBytes=85_000_000
const licenses=new Map([
  ['CC0','https://creativecommons.org/publicdomain/zero/1.0/'],
  ['CC BY 4.0','https://creativecommons.org/licenses/by/4.0/']
])
const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex')
const read=file=>JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,''))
function requireThat(ok,message){if(!ok)throw Error(message)}

// Validate every existing component, including Windows junctions. No URL, drive or UNC inputs.
function local(root,path){
  let file=root
  for(const part of path.split('/')){
    requireThat(part&&!/[\\:*?"<>|\x00-\x1f]|[. ]$/.test(part)&&!/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(part),`Unsafe path: ${path}`)
    file=join(file,part)
    const stat=lstatSync(file,{throwIfNoEntry:false})
    requireThat(!stat||!stat.isSymbolicLink(),`Refusing linked path: ${path}`)
  }
  return file
}

function command(tool,args){
  const {error,status,stdout,stderr}=spawnSync(tool,args,{windowsHide:true,encoding:'utf8',maxBuffer:8*1024*1024})
  if(error)throw error
  requireThat(status===0,`${tool} failed (${status}): ${stderr.trim().slice(-1400)}`)
  return {stdout,stderr}
}
const input=['-protocol_whitelist','file','-format_whitelist','wav,ogg,mp3,flac,aiff,mov,mp4,m4a,3gp,3g2,mj2,aac,matroska,webm']
function decode(file,args){
  return command('ffmpeg',['-hide_banner','-nostdin','-nostats','-xerror','-n','-threads','1','-filter_complex_threads','1',
    ...input,'-i',file,...args]).stderr
}
const counter='astats=measure_perchannel=none:measure_overall=Number_of_samples'
function frames(log){
  const n=Number(log.match(/Number of samples:\s*(\d+)/)?.[1])
  requireThat(Number.isSafeInteger(n)&&n>0,'No decoded sample frames')
  return n
}

function recipe(row,music,decodedFrames){
  const start=Math.round(row.start*rate),end=Math.round(row.end*rate),length=decodedFrames??end-start
  const loop=music||row.loop
  const fade=loop?Math.round(row.fade==null?Math.min(length/5,music?rate:rate*.05):row.fade*rate):0
  requireThat(Number.isFinite(row.start)&&Number.isFinite(row.end)&&start>=0&&Number.isSafeInteger(end)&&length>0&&length<=end-start&&
    (row.fade==null||Number.isFinite(row.fade)&&row.fade>=0)&&(!loop||fade>0&&2*fade<length),`Invalid cut or crossfade: ${row.file}`)
  const layout=music?'stereo':'mono'
  const cut=`aresample=${rate},aformat=channel_layouts=${layout},atrim=start_sample=${start}:end_sample=${start+length},asetpts=PTS-STARTPTS`
  let graph=`[0:a:0]${cut}`
  // Rotate by F samples: body [F,N) ends with a crossfade into [0,F). The wrap is F-1 -> F.
  if(fade)graph+=`,asplit=2[body][head];[body]atrim=start_sample=${fade},asetpts=PTS-STARTPTS[b];`+
    `[head]atrim=end_sample=${fade},asetpts=PTS-STARTPTS[h];[b][h]acrossfade=ns=${fade}:c1=tri:c2=tri`
  const target=music?-18:['ambient','rain'].includes(row.bus)?-24:-19
  return {cut,graph,length,expected:length-fade,channels:music?2:1,bitrate:music?96000:64000,target}
}

// Container timestamps can include non-decodable leading/trailing samples (notably Ogg/Vorbis).
// Count the 44.1 kHz cut before choosing a crossfade or repeating a very short effect for analysis.
function decodedPlan(source,row,music,plan){
  const length=frames(decode(source,['-map','0:a:0','-af',`${plan.cut},${counter}`,'-f','null','-']))
  if(length===plan.length)return plan
  console.warn(`DECODE ${row.source}: ${length}/${plan.length} frames available`)
  return recipe(row,music,length)
}

const loudness=log=>JSON.parse(log.match(/\{\s*"input_i"\s*:[^{}]*\}/)?.[0]??'{}')
const norm=target=>`loudnorm=I=${target}:TP=${peakLimit}:LRA=8`
// Sustained beds and music should stay within 1 LU; transient effects take peak priority.
function correction(info,target){
  const headroom=peakLimit-info.peak-.25
  if(info.peak>peakLimit)return headroom
  if(target===-19||info.integrated==null)return 0
  const delta=target-info.integrated
  return Math.abs(delta)>1?Math.min(delta,Math.max(0,headroom)):0
}
// Use repeated copies only below the loudness gate's window. Never extend the final clip.
const shortLoop=n=>n<rate*.45?`,aloop=loop=${Math.ceil(rate*.8/n)-1}:size=${n}`:''

function encode(source,dest,plan){
  const {graph,expected,bitrate,target}=plan
  const repeat=shortLoop(expected)
  const pass1=decode(source,['-filter_complex',`${graph},${counter}${repeat},${norm(target)}:print_format=json[out]`,
    '-map','[out]','-f','null','-'])
  const count=frames(pass1)
  requireThat(count===expected,`Unexpected post-fade count: ${count}/${expected} frames`)
  const stats=loudness(pass1)
  const values=['input_i','input_lra','input_tp','input_thresh','target_offset'].map(k=>Number(stats[k]))
  requireThat(values.every(Number.isFinite),'Cannot normalize silent or unmeasurable audio')
  const [i,lra,tp,threshold,offset]=values
  const pass2=`${graph}${repeat},${norm(target)}:measured_I=${i}:measured_LRA=${lra}:measured_TP=${tp}:`+
    `measured_thresh=${threshold}:offset=${offset}:linear=true,aresample=${rate},atrim=end_sample=${count}`
  // Lossy encoding can reintroduce intersample peaks. Retry only the second pass, from the original.
  let gain=0
  for(let attempt=0;attempt<3;attempt++){
    decode(source,['-filter_complex',`${pass2},volume=${gain}dB[out]`,'-map','[out]','-map_metadata','-1','-map_chapters','-1',
      '-ar',String(rate),'-c:a','libmp3lame','-b:a',String(bitrate),'-write_xing','1','-f','mp3',dest])
    const info=inspect(dest,plan)
    requireThat(Math.abs(info.count-count)<=2,`Decoded length changed: ${count} -> ${info.count}`)
    const change=correction(info,target)
    if(!change||attempt===2)return info
    gain+=change
    unlinkSync(dest)
  }
}

function inspect(file,plan){
  const {stdout}=command('ffprobe',['-v','error',...input,'-show_entries','stream=codec_name,sample_rate,channels,bit_rate','-of','json',file])
  const {streams}=JSON.parse(stdout),audio=streams[0]
  requireThat(streams.length===1&&audio.codec_name==='mp3'&&Number(audio.sample_rate)===rate&&audio.channels===plan.channels,
    'Expected one 44.1 kHz MP3 stream with the configured channel count')
  requireThat(Number(audio.bit_rate)===plan.bitrate,`Unexpected MP3 bitrate: ${audio.bit_rate}`)
  // Count before any analysis filter; only loudnorm INPUT statistics describe the encoded product.
  const log=decode(file,['-map','0:a:0','-af',`${counter},${norm(plan.target)}:print_format=json`,'-f','null','-'])
  const count=frames(log),stats=loudness(log),peak=Number(stats.input_tp),integrated=Number(stats.input_i)
  requireThat(Number.isFinite(peak)&&(Number.isFinite(integrated)||count<rate*.4),'Silent or unmeasurable output')
  requireThat(Math.abs(count-plan.expected)<=2,`Unexpected duration: ${count}/${plan.expected} frames`)
  return {count,bytes:lstatSync(file).size,peak,integrated:Number.isFinite(integrated)?integrated:null}
}

export function checkBudgets(audioBytes,htmlBytes){
  requireThat(audioBytes<maxAudioBytes,`Player audio byte limit: ${audioBytes} >= ${maxAudioBytes}`)
  if(htmlBytes!=null)requireThat(htmlBytes<maxHtmlBytes,`Offline HTML byte limit: ${htmlBytes} >= ${maxHtmlBytes}`)
}

function credits(manifest,special){
  const lines=['# Audio credits','','Edits: excerpt, two-pass loudness normalization, 44.1 kHz MP3 encoding and head/tail crossfades for loops.','']
  for(const key of ['tracks','sfx']){
    lines.push(key==='tracks'?'## Music':'## Sound effects','')
    for(const r of manifest[key]){
      const title=r.name||r.title
      lines.push(`- ${title} / ${r.author} / [${r.license}](${licenses.get(r.license)}) / <${r.url}> / `+
        `\`${r.file}\` (${r.start}-${r.end} s)${r.credit?' / '+r.credit:''}`)
    }
    lines.push('')
  }
  if(special&&(special.tracks.length||special.sfx.length)){
    lines.push('## Project originals (special-only)','','皇家马岗园林 · MGCollege 本作原创，仅供原模式使用。原曲直接引用，原音效全长转为 44.1 kHz 单声道 MP3。','')
    for(const r of [...special.tracks,...special.sfx]){
      lines.push(`- ${r.name} / ${r.author} / \`${r.source}\`${r.file===r.source?'':` → \`${r.file}\``}`)
    }
    lines.push('')
  }
  return lines.join('\n')
}

const empty=()=>({sampleRate:rate,tracks:[],sfx:[]})
const audioDir='src/presentation/audio',candidates='.audio-candidates'
function collect(root,sources,sets){
  const jobs=[],files=new Set(),ids=new Set()
  const declared=new Set(['tracks','sfx'].flatMap(k=>sources[k]?.map(r=>r?.file?.toLowerCase())??[]))
  for(const key of ['tracks','sfx']){
    const music=key==='tracks',dir=music?'music':'fx'
    requireThat(Array.isArray(sources[key]),`Expected ${key} array`)
    // A portable checkout can contain only the shipped manifest and MP3s, followed by a delta catalog.
    // Never re-admit an explicitly disabled entry, nor import the legacy WAV/MP3 manifest here.
    const retained=(sets[0].old?.[key]??[]).filter(r=>r.file?.startsWith(dir+'/')&&!declared.has(r.file.toLowerCase()))
    for(const row of [...retained,...sources[key]]){
      if(row?.verified!==true||!licenses.has(row.license)){
        console.warn(`SKIP unverified or unsupported license: ${row?.source??row?.id}`);continue
      }
      const alt=row.alternate===true
      requireThat([row.id,row.author,row.url,row.file,row.source,music?row.name:row.title].every(v=>typeof v==='string'&&v.trim())&&
        /^https?:\/\/[^\s<>]+$/i.test(row.url)&&[undefined,true,false].includes(row.alternate)&&
        (music||typeof row.loop==='boolean'),`Invalid metadata: ${row.id}`)
      requireThat(/^(music|sfx)\/[^/]+\.(mp3|wav|ogg|flac|opus|m4a|aac|aiff?|webm)$/i.test(row.source),`Unsafe source: ${row.source}`)
      requireThat((row.file.startsWith(dir+'/')||alt&&row.file.startsWith('audition/'))&&/^[^/]+\/[^/]+\.mp3$/.test(row.file),`Unsafe output: ${row.file}`)
      const source=local(root,`${candidates}/${row.source}`)
      const file=alt?basename(row.file):row.file
      const dest=local(root,`${alt?candidates+'/audition':audioDir}/${file}`)
      const set=sets[Number(alt)],prior=set.old?.[key]?.find(r=>r.file===file)
      requireThat(!files.has(dest.toLowerCase()),`Duplicate output: ${file}`);files.add(dest.toLowerCase())
      if(music&&!alt){requireThat(!ids.has(row.id),`Duplicate track: ${row.id}`);ids.add(row.id)}
      const available=existsSync(source),keep=retained.includes(row)||!available
      if(!available)console.warn(`SKIP missing: ${row.source} -> ${file}`)
      if(keep&&(!prior||!existsSync(dest))){
        requireThat(!prior||alt,`Missing output and no rebuild input: ${file}`)
        continue
      }
      if(available&&!keep)requireThat(lstatSync(source).isFile(),`Not a local file: ${row.source}`)
      const sourceSha256=keep?prior.sourceSha256:hash(source)
      if(row.sourceSha256!=null)requireThat(sourceSha256===row.sourceSha256.toLowerCase(),`Source hash mismatch: ${row.source}`)
      if(keep)requireThat(prior.verified===true&&prior.license===row.license&&prior.author===row.author&&prior.url===row.url,
        `Cannot change attribution without source: ${file}`)
      const plan=recipe(row,music,keep?prior.decodedCutFrames:undefined)
      jobs.push({key,row:{...row,file,sourceSha256},plan,set,alt,source,dest,keep})
    }
  }
  return jobs
}

// Only these project-owned files bypass the third-party catalog. Never transcode the original score.
function specialJobs(root,set){
  const jobs=[]
  for(const [id,name,count] of [['04_oars','十桨一声',2540160],['seat','放下座位',57330],
    ['page','换桌与收相',60946],['chairs','五声椅脚和快门',148176]]){
    const original=id==='04_oars',key=original?'tracks':'sfx'
    const path=original?'mp3/04_oars.mp3':`sfx/${id}.wav`,file=original?path:`special/${id}.mp3`
    const source=local(root,`${audioDir}/${path}`),dest=local(root,`${audioDir}/${file}`)
    const prior=set.old?.[key]?.find(r=>r.file===file),available=existsSync(source)
    if(!available){
      console.warn(`SKIP missing project original: ${path}`)
      if(!prior||!existsSync(dest))continue
    }
    if(available)requireThat(lstatSync(source).isFile(),`Invalid project original: ${path}`)
    const row={id,name,source:path,file,scope:'special-only',author:'皇家马岗园林 · MGCollege',license:'Project original',
      loop:original,start:0,end:count/rate,sourceSha256:available?hash(source):prior.sourceSha256}
    if(original)Object.assign(row,{bpm:100,meter:'4/4',bars:24})
    else Object.assign(row,{title:name,bus:'effects'})
    const plan=original?{expected:count,bitrate:160000,channels:2,target:-18}:recipe(row,false)
    jobs.push({key,row,plan,set,source,dest,keep:!available,original,special:true})
  }
  return jobs
}

export function buildAudio(root,{check=false,onlyMissing=false}={}){
  root=realpathSync(root)
  requireThat(!(check&&onlyMissing),'Choose either --check or --only-missing')
  const bytes={tracks:0,sfx:0,special:0}
  if(check){
    const html=local(root,'dist/index.html')
    if(existsSync(html)){
      const stat=lstatSync(html)
      requireThat(stat.isFile()&&stat.size>0,'Invalid dist/index.html')
      console.log(`Offline HTML: ${stat.size} / ${maxHtmlBytes} bytes (existing file only)`)
      checkBudgets(0,stat.size)
    }else console.warn('SKIP missing: dist/index.html; offline size NOT checked')
  }
  const config=local(root,audioDir+'/sources.json'),sources=existsSync(config)?read(config):null
  const sets=[audioDir,candidates+'/audition'].map(dir=>{
    const manifest=local(root,dir+'/audio.json'),credit=local(root,dir+'/CREDITS.md')
    const old=existsSync(manifest)?read(manifest):null
    return {manifest,credit,old,next:empty()}
  })
  const manifest=local(root,audioDir+'/special.json')
  const special={manifest,old:existsSync(manifest)?read(manifest):null,next:empty()}
  if(!sources)console.warn('SKIP missing: sources.json; using registered player files only')
  const jobs=[...collect(root,sources??empty(),sets),...specialJobs(root,special)]
  // Vite's eager glob embeds orphan MP3s too. Never silently retain withdrawn material or omit its bytes.
  const selected=new Set(jobs.filter(j=>!j.alt).map(j=>j.row.file))
  for(const folder of ['music','fx','special']){
    const dir=local(root,audioDir+'/'+folder)
    if(existsSync(dir))for(const name of readdirSync(dir))if(/\.mp3$/i.test(name)){
      requireThat(selected.has(folder+'/'+name),`Unlisted audio in player directory; review manually: ${folder}/${name}`)
    }
  }
  if(!jobs.length){console.warn('No eligible local recordings; no outputs changed');return}
  const pending=[]
  let temp
  function stage(){
    if(!temp){
      const base=local(root,'local/temp/p3-pipeline')
      mkdirSync(base,{recursive:true});temp=mkdtempSync(join(base,'build-'))
    }
    return join(temp,String(pending.length))
  }
  function metadata(dest,text){
    if(existsSync(dest)&&readFileSync(dest,'utf8').replace(/\r\n/g,'\n')===text)return
    requireThat(!check,`Missing or stale: ${dest}`)
    const path=stage();writeFileSync(path,text,{flag:'wx'});pending.push([path,dest])
  }
  try{
    for(const {key,row,plan:requested,alt,source,dest,set,keep,original,special:isSpecial} of jobs){
      const reuse=original||keep||check||onlyMissing&&existsSync(dest)
      try{
        const plan=keep||isSpecial?requested:decodedPlan(source,row,key==='tracks',requested)
        const path=reuse?dest:stage()
        let info
        if(reuse){
          requireThat(existsSync(dest)&&lstatSync(dest).isFile(),`Missing output: ${row.file}`)
          const prior=set.old?.[key]?.find(r=>r.file===row.file)
          if(!original)requireThat(prior&&prior.sourceSha256===row.sourceSha256&&prior.fileSha256===hash(dest)&&
            prior.targetLUFS===plan.target&&['source','start','end','fade','loop','bus'].every(k=>prior[k]===row[k]),
            'Changed source, cut or output; rebuild without --only-missing')
          info=inspect(path,plan)
        }else{
          info=encode(source,path,plan);pending.push([path,dest])
          requireThat(hash(source)===row.sourceSha256,'Recording changed during build')
        }
        if(isSpecial)requireThat(info.count===plan.expected,`Original timing changed: ${info.count} != ${plan.expected}`)
        requireThat(info.peak<=peakLimit,`Decoded true peak ${info.peak} dBTP exceeds ${peakLimit} dBTP`)
        if(!isSpecial)requireThat(!correction(info,plan.target),`Decoded loudness ${info.integrated} LUFS misses target ${plan.target}`)
        const result={...row,fileSha256:hash(path),loopStart:0,loopEnd:info.count,durationSeconds:info.count/rate,
          ...(!isSpecial&&{decodedCutFrames:plan.length}),...(!original&&{targetLUFS:plan.target}),
          integratedLUFS:info.integrated,truePeakDBTP:info.peak}
        set.next[key].push(result)
        if(!reuse&&existsSync(dest)&&hash(dest)===result.fileSha256){unlinkSync(path);pending.pop()}
        if(!alt)bytes[isSpecial?'special':key]+=info.bytes
        console.log(`${check?'CHECK':keep?'KEEP':reuse?'REUSE':'BUILD'} ${alt?'audition/':''}${row.file}: ${info.count} frames, ${info.bytes} bytes, `+
          `${info.integrated??'short'} LUFS (${original?'unchanged original':'target '+plan.target}), ${info.peak} dBTP`)
      }catch(error){throw Error(`${row.source} -> ${row.file}: ${error.message}`,{cause:error})}
    }
    const total=bytes.tracks+bytes.sfx+bytes.special
    console.log(`Player audio: ${total} / ${maxAudioBytes} bytes (music ${bytes.tracks}, effects ${bytes.sfx}, special ${bytes.special}; audition excluded)`)
    checkBudgets(total)
    for(const {next,old,manifest,credit} of [...sets,special]){
      if(!next.tracks.length&&!next.sfx.length&&!(manifest===special.manifest&&old))continue
      if(check)requireThat(isDeepStrictEqual(old,next),`Missing or stale: ${manifest}`)
      else metadata(manifest,JSON.stringify(next,null,2)+'\n')
      if(credit)metadata(credit,credits(next,next===sets[0].next?special.next:null))
    }
    if(bytes.special&&!bytes.tracks&&!bytes.sfx)metadata(sets[0].credit,credits(sets[0].next,special.next))
    requireThat(isDeepStrictEqual(existsSync(config)?read(config):null,sources),'sources.json changed during build')
    for(const [path,dest] of pending){mkdirSync(dirname(dest),{recursive:true});renameSync(path,dest)}
    return {bytes,manifest:sets[0].next,audition:sets[1].next,special:special.next}
  }finally{
    if(temp){
      for(const name of readdirSync(temp))if(/^\d+$/.test(name))unlinkSync(join(temp,name))
      rmdirSync(temp)
    }
  }
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    const {values}=parseArgs({options:{check:{type:'boolean'},'only-missing':{type:'boolean'}}})
    buildAudio('.',{check:values.check,onlyMissing:values['only-missing']})
  }catch(error){console.error(error.message);process.exitCode=1}
}
