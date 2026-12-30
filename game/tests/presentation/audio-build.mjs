// From game/: node tests/presentation/audio-build.mjs. No network, generated tones or production writes.
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {copyFileSync,existsSync,lstatSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,realpathSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {checkBudgets} from '../../scripts/build-audio.mjs'

const game=realpathSync(fileURLToPath(new URL('../../',import.meta.url)))
const script=join(game,'scripts/build-audio.mjs'),temp=join(game,'local/temp/p3-pipeline')
const sha=file=>createHash('sha256').update(readFileSync(file)).digest('hex')
const text=file=>readFileSync(file,'utf8'),json=file=>JSON.parse(text(file))
// Exact OGG entries verified against the CC0 license.txt in Kenney's RPG Sounds pack.
const fixtures=[
  ['dooropen_1','4ab93bab96522d8eb109ff96dc57cb6765deb02448fe14c10472084be5bb2a0b'],
  ['dooropen_2','68962fb0458c9bac59dec3adefa9849703c7c89d34712de03dd0075d095e79e9'],
  ['bookflip3','c85db5dceb3f1df073e960630277eaa88a5afda0477c1ddd68dad707621767be']
].map(([name,hash])=>({source:`sfx/kenney-rpg-${name}.ogg`,hash}))
// Ylmir's CC0 Rain (loopable), original 1.ogg, used for sustained material in all three buses.
fixtures.push({source:'sfx/ylmir-rain-1.ogg',hash:'4f659f68cf5219007d0bb0969a1862491ceee4057fda4c491c6001e8608fa2cb'})
fixtures.push({source:'sfx/kenney-audio-click2.ogg',hash:'c394b46bc6737f7f7edfbfa3031ce621b7a43d498d456d6198364eee9cd3e306'})
const original=f=>join(game,'.audio-candidates',f.source)
for(const f of fixtures){
  assert(existsSync(original(f)),`Missing local CC0 test fixture: ${f.source}`)
  assert.equal(sha(original(f)),f.hash,'Fixture does not match the verified recording')
}
for(const path of [resolve(temp,'../..'),resolve(temp,'..'),temp]){
  if(!existsSync(path))mkdirSync(path)
  assert.equal(realpathSync(path),path)
}
const root=mkdtempSync(join(temp,'test-')),audio=join(root,'src/presentation/audio'),raw=join(root,'.audio-candidates')
const manifest=join(audio,'audio.json'),credit=join(audio,'CREDITS.md'),audition=join(raw,'audition')
mkdirSync(audio,{recursive:true});mkdirSync(join(raw,'sfx'),{recursive:true})
for(const f of fixtures)if(f!==fixtures[1])copyFileSync(original(f),join(raw,f.source))
console.log(root)
function cli(args=[],failure,cwd=root){
  const {status,error,stdout,stderr}=spawnSync(process.execPath,[script,...args],{cwd,encoding:'utf8',windowsHide:true,
    env:{...process.env,TEMP:cwd,TMP:cwd,TMPDIR:cwd}})
  if(error)throw error
  const log=stdout+stderr
  if(failure){assert.notEqual(status,0,log);assert.match(log,failure)}else assert.equal(status,0,log)
  return log
}
function snapshot(){
  return readdirSync(root,{recursive:true}).sort().flatMap(name=>{
    const path=join(root,name),stat=lstatSync(path,{bigint:true})
    return stat.isFile()?[[name,stat.mtimeNs,sha(path)]]:[]
  })
}
const base={author:'Kenney',url:'https://opengameart.org/content/50-rpg-sound-effects',license:'CC0',verified:true,start:0}
const rain={...base,author:'Ylmir',url:'https://opengameart.org/content/rain-loopable',source:fixtures[3].source,
  title:'Rain (loopable)',start:.1,end:4.3,fade:.1}
const track={...rain,id:'test',name:'Rain (loop test)',file:'music/test.mp3',scene:'day',station:'calm',
  alternate:false,credit:'Ylmir / Rain (loopable)'}
const door={...base,id:'doorOpen',title:'Door open',source:fixtures[0].source,file:'fx/one.mp3',end:.8,loop:false,bus:'effects'}
const page={...door,id:'page',title:'Book flip',source:fixtures[2].source,file:'fx/short.mp3',end:.230604}
const late={...door,source:fixtures[1].source,file:'fx/two.mp3',loop:true,fade:.05}
const click={...door,id:'confirm',title:'UI Audio - click2',url:'https://kenney.nl/assets/ui-audio',
  source:fixtures[4].source,file:'fx/confirm-2.mp3',end:.055737}
const config={tracks:[track,{...track,alternate:true,file:'music/alt.mp3'}],sfx:[door,page,late,
  ...['ambient','rain'].map(bus=>({...rain,id:bus,bus,loop:true,file:`fx/${bus}.mp3`})),
  click,
  {...door,source:'sfx/absent.ogg',license:'CC BY 4.0',file:'fx/missing.mp3'},
  {...door,verified:false,file:'fx/unverified.mp3'},{...door,license:'CC BY-NC 4.0',file:'fx/restricted.mp3'}]}
const save=(data=config)=>writeFileSync(join(audio,'sources.json'),JSON.stringify(data,null,2)+'\n')
const delayed=join(raw,late.source)
// Withhold the second variant until an incremental build, leaving the source catalog unchanged.
save()
const log=cli()
assert.match(log,/SKIP missing: sfx\/absent.ogg/)
assert.match(log,/SKIP missing: sfx\/kenney-rpg-dooropen_2.ogg/)
assert.equal(log.match(/SKIP unverified/g)?.length,2)
assert.deepEqual(readdirSync(join(audio,'fx')).sort(),['ambient.mp3','confirm-2.mp3','one.mp3','rain.mp3','short.mp3'])
assert.deepEqual(readdirSync(join(audio,'music')),['test.mp3'])
assert(existsSync(join(audition,'alt.mp3')))
assert.equal(json(join(audition,'audio.json')).tracks[0].file,'alt.mp3')
assert.match(text(credit),/Ylmir \/ Rain/);assert.match(text(credit),/creativecommons.org\/publicdomain\/zero/)
assert.doesNotMatch(text(credit),/alt\.mp3|restricted|unverified|missing\.mp3/)
assert.match(text(join(audition,'CREDITS.md')),/alt\.mp3/)
assert.equal(json(manifest).tracks.length,1)
assert.equal(json(manifest).tracks[0].station,'calm')
assert.equal(json(manifest).tracks[0].loopEnd,180810)
assert.equal(json(manifest).sfx[0].loopEnd,35280)
assert.equal(json(manifest).sfx[1].loopEnd,10170)
console.log('PASS local-only selection, separate audition, metadata, short clip and sample-accurate crossfade')

copyFileSync(original(fixtures[1]),delayed)
const first=join(audio,door.file),before=lstatSync(first,{bigint:true}).mtimeNs
const increment=cli(['--only-missing'])
assert.match(increment,/REUSE fx\/one.mp3/);assert.match(increment,/BUILD fx\/two.mp3/)
assert.equal(lstatSync(first,{bigint:true}).mtimeNs,before)
const result=json(manifest)
assert.equal(result.sampleRate,44100)
assert.deepEqual(result.sfx.map(s=>s.id),['doorOpen','page','doorOpen','ambient','rain','confirm'])
assert.deepEqual(result.sfx.map(s=>s.targetLUFS),[-19,-19,-19,-24,-24,-19])
const clickResult=result.sfx.at(-1)
assert.equal(Math.round(clickResult.end*44100),2458)
assert.equal(clickResult.decodedCutFrames,2330)
assert.equal(clickResult.loopEnd,2330)
assert.match(log,/DECODE sfx\/kenney-audio-click2.ogg: 2330\/2458 frames/)
assert.equal(result.tracks[0].targetLUFS,-18)
assert.equal(result.sfx[2].loopEnd,33075)
for(const clip of [...result.tracks,...result.sfx]){
  // Independent decoder path: count bytes of interleaved signed 16-bit PCM, not MP3 packets.
  const channels=clip.file.startsWith('music/')?2:1
  const file=join(audio,clip.file)
  const probe=spawnSync('ffprobe',['-v','error','-protocol_whitelist','file','-show_entries','stream=bit_rate,sample_rate,channels',
    '-of','json',file],{cwd:root,windowsHide:true,encoding:'utf8'})
  const [stream]=JSON.parse(probe.stdout).streams
  assert.equal(+stream.bit_rate,channels===2?96000:64000);assert.equal(+stream.sample_rate,44100);assert.equal(stream.channels,channels)
  assert(Number.isFinite(clip.truePeakDBTP)&&clip.truePeakDBTP<=-1)
  if(clip.author==='Ylmir')assert(Math.abs(clip.integratedLUFS-clip.targetLUFS)<1.5,JSON.stringify(clip))
  console.log(clip.file,stream.bit_rate,'bps',clip.integratedLUFS??'short','LUFS',clip.truePeakDBTP,'dBTP')
  const {stdout,status}=spawnSync('ffmpeg',['-nostdin','-v','error','-protocol_whitelist','file','-i',join(audio,clip.file),
    '-map','0:a:0','-f','s16le','pipe:1'],{cwd:root,windowsHide:true})
  assert.equal(status,0);assert.equal(clip.loopStart,0);assert.equal(clip.loopEnd,stdout.length/(channels*2))
  assert.equal(clip.durationSeconds,clip.loopEnd/44100)
}
const stable=snapshot()
assert.match(cli(['--check']),/offline size NOT checked/);assert.deepEqual(snapshot(),stable)
cli(['--check','--only-missing'],/either/)
checkBudgets(19999999,84999999)
assert.throws(()=>checkBudgets(20000000,1),/Player audio byte limit/)
assert.throws(()=>checkBudgets(1,85000000),/Offline HTML byte limit/)
assert.deepEqual(snapshot(),stable)
console.log('PASS repeated SFX ids, incremental reuse, PCM counts, read-only check and both budgets')

for(const [changes,why] of [[{source:'https://example.invalid/a.mp3'},/Unsafe source/],[{source:'sfx/../door.ogg'},/Unsafe source/],
  [{file:'fx/../invalid.mp3'},/Unsafe output/],[{file:'fx/ONE.mp3'},/Duplicate output/],
  [{file:'fx/invalid.mp3',end:0},/Invalid cut/],[{file:'fx/invalid.mp3',loop:true,fade:.6},/Invalid cut/]]){
  save({...config,sfx:[...config.sfx,{...door,...changes}]});cli(['--check'],why)
}
save({...config,tracks:[{...track,start:.2}]});cli(['--only-missing'],/Changed source/)
save({...config,sfx:[{...door,bus:'rain'},...config.sfx.slice(1)]});cli(['--only-missing'],/Changed source/)
save();assert.equal(sha(first),result.sfx[0].fileSha256)
const credits=text(credit),originalClip=readFileSync(first)
try{
  writeFileSync(credit,'stale');cli(['--check'],/Missing or stale/)
  writeFileSync(first,originalClip.subarray(0,128));cli(['--check'],/Changed source/)
  cli(['--only-missing'],/Changed source/)
}finally{writeFileSync(credit,credits);writeFileSync(first,originalClip)}
for(const f of fixtures)assert.equal(sha(original(f)),f.hash)
console.log('PASS unsafe inputs, conflicting destinations, changed cuts, stale credits and corrupted MP3 rejected')

const specialPath=join(audio,'special.json'),oars='mp3/04_oars.mp3'
const projectFiles=[oars,'sfx/seat.wav','sfx/page.wav','sfx/chairs.wav']
const copy=(from,to)=>{mkdirSync(resolve(to,'..'),{recursive:true});copyFileSync(from,to)}
const originals=projectFiles.map(file=>join(game,'src/presentation/audio',file))
const hasOriginals=originals.every(file=>existsSync(file))
let special={tracks:[],sfx:[]}
if(hasOriginals){
  const hashes=originals.map(sha)
  for(const [i,file] of projectFiles.entries())copy(originals[i],join(audio,file))
  const report=cli(['--only-missing'])
  special=json(specialPath)
  assert.equal(special.sampleRate,44100)
  assert.equal(special.tracks.length,1)
  const [song]=special.tracks
  assert.equal(song.name,'十桨一声');assert.equal(song.id,'04_oars');assert.equal(song.file,oars)
  assert.equal(song.loopStart,0);assert.equal(song.loopEnd,2540160);assert.equal(song.durationSeconds,57.6)
  assert.equal(sha(join(audio,oars)),hashes[0]);assert.equal(song.fileSha256,hashes[0])
  assert.deepEqual(special.sfx.map(r=>r.id),['seat','page','chairs'])
  const expected={seat:57330,page:60946,chairs:148176}
  for(const clip of special.sfx){
    assert.equal(clip.file,`special/${clip.id}.mp3`);assert.equal(clip.source,`sfx/${clip.id}.wav`)
    assert.equal(clip.loopEnd,expected[clip.id]);assert.equal(clip.durationSeconds,clip.loopEnd/44100)
    const pcm=spawnSync('ffmpeg',['-nostdin','-v','error','-protocol_whitelist','file','-i',join(audio,clip.file),
      '-map','0:a:0','-f','s16le','pipe:1'],{cwd:root,windowsHide:true})
    assert.equal(pcm.status,0);assert.equal(pcm.stdout.length,2*expected[clip.id])
    assert.equal(clip.loop,false);assert(clip.truePeakDBTP<=-1)
  }
  for(const clip of [...special.tracks,...special.sfx]){
    assert.equal(clip.scope,'special-only');assert.equal(clip.license,'Project original')
    assert(text(credit).includes(clip.source));assert(text(credit).includes(clip.file))
  }
  assert.deepEqual(json(manifest),result);assert.match(text(credit),/皇家马岗园林 · MGCollege/)
  assert.deepEqual(projectFiles.map(file=>sha(join(audio,file))),hashes)
  const size=list=>list.reduce((bytes,r)=>bytes+lstatSync(join(audio,r.file)).size,0)
  const specialBytes=size([...special.tracks,...special.sfx]),total=specialBytes+size([...result.tracks,...result.sfx])
  assert(report.includes(`special ${specialBytes};`));assert(report.includes(`Player audio: ${total} /`))
  console.log('PASS unchanged 04_oars, exact mono SFX frames, project credits and byte accounting',specialBytes,total)
}else console.log('SKIP unavailable legacy originals; testing portable insertion without them')

// Simulate a checkout containing only the shipped files, not the WAVs, audition or raw downloads.
const portable=mkdtempSync(join(temp,'portable-')),player=join(portable,'src/presentation/audio')
const shipped=[...result.tracks,...result.sfx,...special.tracks,...special.sfx].map(c=>c.file)
for(const file of [...shipped,'audio.json','CREDITS.md',...(hasOriginals?['special.json']:[])])copy(join(audio,file),join(player,file))
const unchanged=()=>shipped.map(file=>[file,sha(join(player,file)),lstatSync(join(player,file),{bigint:true}).mtimeNs])
const baseline=unchanged(),runPortable=(args,error)=>cli(args,error,portable)
const catalog=join(player,'sources.json')
writeFileSync(catalog,JSON.stringify(config))
assert(!existsSync(join(portable,'.audio-candidates')))
assert.match(runPortable(['--check']),/CHECK music\/test.mp3/)
assert(!existsSync(join(portable,'.audio-candidates')))
const addition={...door,id:'extra',source:'sfx/new-recording.ogg',file:'fx/new.mp3'}
copy(original(fixtures[0]),join(portable,'.audio-candidates',addition.source))
writeFileSync(catalog,JSON.stringify({tracks:[],sfx:[addition]}))
const insertion=runPortable([])
assert.match(insertion,/KEEP music\/test.mp3/);assert.match(insertion,/BUILD fx\/new.mp3/)
assert.deepEqual(unchanged(),baseline)
const combined=json(join(player,'audio.json'))
assert.deepEqual(combined.tracks,result.tracks);assert.deepEqual(combined.sfx.slice(0,-1),result.sfx)
assert.equal(combined.sfx.at(-1).file,addition.file)
if(hasOriginals)assert.deepEqual(json(join(player,'special.json')),special)
assert.match(runPortable(['--only-missing']),/REUSE fx\/new.mp3/)
runPortable(['--check']);assert.deepEqual(unchanged(),baseline)
if(hasOriginals){
  const file=join(player,'special/seat.mp3'),bytes=readFileSync(file)
  try{writeFileSync(file,bytes.subarray(0,128));runPortable(['--check'],/special\/seat.mp3: Changed source/)}
  finally{writeFileSync(file,bytes)}
}
console.log('PASS no raw assets, delta catalog, build, only-missing, read-only check and unchanged shipped files',portable)
