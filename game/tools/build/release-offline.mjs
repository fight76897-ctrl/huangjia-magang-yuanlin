import {execFileSync} from 'node:child_process'
import {copyFileSync,lstatSync,mkdirSync,readFileSync,readdirSync,renameSync,rmdirSync,unlinkSync,writeFileSync} from 'node:fs'
import {join,posix} from 'node:path'
import {build} from 'vite'
import {archiveName,assertOutputDirectory,gameName,htmlLimit,licenseNotices,repoRoot,root,sha256,validateOfflineHtml} from './offline-game.mjs'
import {createGameZip,readGameFromZip,verifyGameZip} from './offline-zip.mjs'

const candidate='dist/index.html'
const stage=join(root,'local','temp','release-offline')
const outputs=[gameName,archiveName]
const notes=['docs/guides/PLAY.txt','docs/development/Deep-update.md','docs/development/Update-notes.md',
  'docs/campus/Indoor-evidence.md','docs/campus/Commerce-evidence.md','src/presentation/audio/CREDITS.md']

function readNote(path){
  const bytes=readFileSync(join(root,path)),text=bytes.toString('utf8')
  if(!text.trim())throw Error(`Empty release document: ${path}`)
  if(!path.endsWith('.md'))return bytes
  // The player ZIP is flat. Keep bundled links local and show repository-only
  // references as source paths instead of broken links outside the archive.
  return Buffer.from(text.replace(/\[([^\]\n]+)\]\((?![a-z]+:|\/|#)([^\s)]+)\)/gi,(_,label,href)=>{
    const [file,fragment='']=href.split(/(?=#)/),target=posix.join(posix.dirname(path),file)
    if(target===`../${gameName}`||notes.includes(target))return `[${label}](${posix.basename(target)}${fragment})`
    return `${label} (\`${posix.join('game',target)}${fragment}\`)`
  }))
}

function documents(html,info,version){
  const entries=new Map([[gameName,html]])
  for(const path of notes)entries.set(posix.basename(path),readNote(path))
  const manifest=[`MGCollege ${version} · Ma Gang College`,`Build offline-${info.sha256.slice(0,12)}`,`Open ${gameName} in a WebGL 2 browser. See PLAY.txt for controls.`,
    'The update notes describe earlier milestones. This manifest identifies the packaged game.',
    '',`${gameName} (${info.bytes} bytes)`, `SHA-256 ${info.sha256}`,'','Embedded GLB files (SHA-256)',
    ...Object.entries(info.models).map(([name,hash])=>`${hash}  ${name}.glb`)]
  entries.set('VERSION.txt',Buffer.from(manifest.join('\n')+'\n'))
  entries.set('LICENSES.txt',Buffer.from([
    'MGCollege - third-party notices',
    'Music and sound effects: see CREDITS.md for authors, source pages, licenses and edits.',
    'Map data (c) OpenStreetMap contributors, ODbL 1.0',
    'https://www.openstreetmap.org/copyright',
    'https://opendatacommons.org/licenses/odbl/1-0/',
    'MakeHuman Community HM08 base geometry and morph targets (CC0).',
    licenseNotices(true)
  ].join('\n')+'\n'))
  return entries
}

// Replace each file atomically on the project volume. Keep the old pair until
// both new files are verified, including the case where one file was absent.
function publish(info,zipHash){
  const backups=new Set(),installed=[]
  for(const name of outputs){
    const path=join(repoRoot,name),stat=lstatSync(path,{throwIfNoEntry:false})
    if(!stat)continue
    if(!stat.isFile())throw Error(`Refusing to replace a non-file: ${path}`)
    copyFileSync(path,join(stage,name+'.previous'))
    backups.add(name)
  }
  try{
    for(const name of outputs){
      renameSync(join(stage,name),join(repoRoot,name))
      installed.push(name)
    }
    const archive=join(repoRoot,archiveName)
    if(sha256(readFileSync(join(repoRoot,gameName)))!==info.sha256||sha256(readFileSync(archive))!==zipHash||
       sha256(readGameFromZip(archive))!==info.sha256)throw Error('Published release checksum mismatch')
  }catch(error){
    const failures=[]
    for(const name of installed.reverse()){
      try{
        if(backups.has(name))renameSync(join(stage,name+'.previous'),join(repoRoot,name))
        else renameSync(join(repoRoot,name),join(stage,name))
      }catch(failure){failures.push(failure)}
    }
    if(failures.length){
      keepBackups=true
      throw new AggregateError([error,...failures],`Rollback incomplete. Backups retained in ${stage}`)
    }
    throw error
  }
}

async function release(){
  await build({root,configFile:join(root,'tools/build/vite.config.js')})
  const files=readdirSync(join(root,'dist'))
  if(files.length!==1||files[0]!=='index.html')throw Error(`Unexpected build output: ${files.join(', ')}`)
  const path=join(root,candidate),html=readFileSync(path),info=validateOfflineHtml(html)
  execFileSync(process.execPath,['tests/integration/offline-explorer.mjs'],{
    cwd:root,stdio:'inherit',env:{...process.env,OFFLINE_HTML:candidate}
  })
  if(!html.equals(readFileSync(path)))throw Error('Build changed during offline testing')

  const version=html.toString('utf8',0,4096).match(/<meta name="game-version" content="(v\d+\.\d+)"/)?.[1]
  if(!version)throw Error('Missing game-version in index.html')
  const entries=documents(html,info,version)
  const archive=await createGameZip(entries),zipHash=sha256(archive)
  if(archive.length>=htmlLimit)throw Error(`ZIP too large: ${archive.length} bytes`)
  const nextHtml=join(stage,gameName),nextZip=join(stage,archiveName)
  writeFileSync(nextHtml,html,{flag:'wx'})
  writeFileSync(nextZip,archive,{flag:'wx'})
  if(!verifyGameZip(nextZip,entries).equals(readFileSync(nextHtml)))throw Error('Staged game and ZIP differ')
  publish(info,zipHash)
  console.log(JSON.stringify({version,html:{file:gameName,...info},zip:{file:archiveName,bytes:archive.length,
    sha256:zipHash,entries:[...entries.keys()]}},null,2))
}

// Exclusive staging directory also prevents two releases from interleaving.
for(const dir of ['local','local/temp','local/test-output'])assertOutputDirectory(dir)
mkdirSync(join(root,'local','temp'),{recursive:true})
mkdirSync(stage)
let keepBackups=false
try{
  await release()
}finally{
  if(!keepBackups){
    for(const name of outputs)for(const suffix of ['','.previous']){
      const path=join(stage,name+suffix)
      if(lstatSync(path,{throwIfNoEntry:false}))unlinkSync(path)
    }
    rmdirSync(stage)
  }
}
