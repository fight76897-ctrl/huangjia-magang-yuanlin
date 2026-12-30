import {spawnSync} from 'node:child_process'
import {closeSync,existsSync,openSync,readFileSync,readSync,readdirSync,statSync,writeFileSync} from 'node:fs'
import {join,posix,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseAst} from 'vite'
import {gameName as html,archiveName as zip,htmlLimit as limit,sha256 as sha,modelPaths,repoRoot} from '../build/offline-game.mjs'
import {readGameFromZip} from '../build/offline-zip.mjs'
import {blendData,clearEditorPaths} from './portable-blend.mjs'

const script=fileURLToPath(import.meta.url)
const rootFiles=['.gitignore','.gitattributes','README.md',html,zip]
// GitHub's community files may sit at the root, but the repository does not need them.
const communityFiles=['SECURITY.md']
const rootDirs=['game','media','.github']
const gameFiles=['package.json','package-lock.json','index.html']
const gameDirs=['src','tools','tests','art','data','docs']
const privateDirs=['dist','local','node_modules']
const privateFolder=/(?:^|\/)\.(?:codex|agents?|claude|gemini|antigravity|cursor|windsurf|idea|vs|vscode)(?:\/|$)/i
const privateName=/^(?:agents?(?:\..+)?\.md|claude(?:\.local)?\.md|gemini\.md|\.mcp\.json|\.npmrc|\.envrc|\.env(?:\.(?!example$).+)?|.+\.code-workspace|.+\.local(?:\..+)?)$/i
const privateConfig=file=>privateFolder.test(file)||privateName.test(posix.basename(file))
const machinePath=/(?:^|[\s\0"'`(=])(?:[a-z]:[\\/]|\/(?:Users|home)\/)[^\s\0]+/im
const localTests=new Set(['game/tests/world/residence-survey.mjs','game/tests/actors/toon-nose.mjs'])
const surveySheet='game/src/world/map/residence-sketch.png'
const localReference=/^game\/src\/world\/map\/photos\/(?:bridgeApproach|deyue|lakeSteps|mudan|towerRise|yiyuanWall)\.jpg$/
const requiredGame=[...gameFiles,'src/core/main.js','docs/CHANGELOG.md','data/manifests/sources.json','tools/build/vite.config.js',
  ...Object.values(modelPaths),
  ...['M','F'].map(sex=>`art/characters/blender/Student${sex}.blend`),
  ...['TOON','A','B','01-Face-Sculpt','02-Head-Modules','Wardrobe','Movement'].map(name=>`art/characters/references/${name}.png`)]
const required=[...rootFiles,...requiredGame.map(file=>'game/'+file)]
const requiredDirs=[...rootDirs,...gameDirs.map(dir=>'game/'+dir)]
const markdown=/\.(?:md|markdown|mdx)$/i

function gitPaths(root,args,input){
  const result=spawnSync('git',['--no-optional-locks',...args],{cwd:root,input,encoding:'utf8',maxBuffer:32*1024*1024})
  if(result.error)throw result.error
  if(result.status!==0&&!(args[0]==='check-ignore'&&result.status===1))throw Error(result.stderr.trim()||`git ${args[0]} failed`)
  return new Set(result.stdout.split('\0').filter(Boolean))
}

// Mask examples while retaining line numbers for diagnostics. Handle inline
// links, images, reference definitions and embedded HTML used in the guides.
function scanMarkdown(text,link,fail){
  const definitions=new Set(),uses=[]
  const key=s=>s.trim().replace(/\s+/g,' ').toLowerCase()
  let fence=''
  const lines=text.split(/\r?\n/).map(line=>{
    if(fence){
      if(line.trim().startsWith(fence)&&!line.trim().replaceAll(fence[0],''))fence=''
      return ''
    }
    const open=line.match(/^ {0,3}(`{3,}|~{3,})/)
    if(open){fence=open[1];return ''}
    return line
  }).join('\n').replace(/<!--[\s\S]*?-->/g,m=>m.replace(/[^\n]/g,' ')).split('\n')
  for(const [i,raw] of lines.entries()){
    const line=raw.replace(/(`+)(?!`)[^`]*?\1(?!`)/g,' ')
    const def=line.match(/^ {0,3}\[([^\]]+)\]:\s*(?:<([^>]+)>|(\S+))/)
    if(def){definitions.add(key(def[1]));link(def[2]??def[3],i+1);continue}
    for(const m of line.matchAll(/(?<!\\)\]\(\s*/g)){
      const start=m.index+m[0].length
      let end=start,depth=1
      for(;end<line.length;end++){
        if(line[end]==='\\'){end++;continue}
        if(line[end]==='(')depth++
        if(line[end]===')'&&!--depth)break
      }
      if(depth)continue
      const value=line.slice(start,end).trim().replace(/\s+(?:"[^"]*"|'[^']*'|\([^()]*\))$/,'')
      link(value.replace(/^<([^>]*)>$/,'$1').replace(/\\([() ])/g,'$1'),i+1)
    }
    for(const m of line.matchAll(/(?<!\\)\[([^\]]+)\]\[([^\]]*)\]/g))uses.push([key(m[2]||m[1]),i+1])
  }
  htmlReferences(lines.map(line=>line.replace(/(`+)(?!`)[^`]*?\1(?!`)/g,' ')).join('\n'),link)
  for(const [label,line] of uses)if(!definitions.has(label))fail(`undefined Markdown reference [${label}]`,line)
  return lines
}

function htmlReferences(source,link){
  for(const tag of source.matchAll(/<(?:a|link|img|script|video|source|audio)\b[^>]*>/gi)){
    for(const attr of tag[0].matchAll(/\s(?:href|src|poster)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)){
      link(attr[1]??attr[2]??attr[3],source.slice(0,tag.index+attr.index).split('\n').length)
    }
  }
}

function anchors(lines){
  const ids=new Set()
  for(const [i,line] of lines.entries()){
    for(const m of line.matchAll(/\b(?:name|id)=["']([^"']+)["']/g))ids.add(m[1])
    const title=line.match(/^ {0,3}#{1,6}\s+(.+)/)?.[1]??(/^ {0,3}(?:=+|-+)\s*$/.test(lines[i+1])?line:'')
    if(!title)continue
    const base=title.replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/<[^>]*>/g,'').replace(/\s+#+\s*$/,'').trim().toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}_ -]/gu,'').replaceAll(' ','-')
    let id=base,n=0
    while(ids.has(id))id=base+'-'+(++n)
    ids.add(id)
  }
  return ids
}

function expand(pattern){
  const group=pattern.match(/\{([^{}]+)\}/)
  return group?group[1].split(',').flatMap(s=>expand(pattern.replace(group[0],s))):[pattern]
}

// Parse source without evaluating any of the game or starting a Vite server.
function runtimeReferences(source,link,fail,scriptOnly=false){
  function visit(node){
    if(!node?.type)return
    const at=()=>source.slice(0,node.start).split('\n').length
    const spec=node.source?.value
    if(typeof spec==='string'&&/^(?:\.{1,2}\/|\/)/.test(spec)&&(!scriptOnly||!spec.startsWith('/')||spec.startsWith('/src/'))){
      link(spec,at(),false,node.type!=='ImportExpression')
    }
    if(!scriptOnly&&node.type==='NewExpression'&&node.callee.name==='URL'&&node.arguments[1]?.object?.type==='MetaProperty'){
      const value=node.arguments[0]
      if(typeof value.value==='string')link(value.value,at())
      else if(value.type==='TemplateLiteral'){
        const pattern=value.quasis.map(q=>q.value.cooked).join('*')
        if(pattern.endsWith('/textiles/*-*.webp'))link(pattern.replace('*-*','{skin,hair,fabric,denim}-{base,normal,orm}'),at(),true)
        else link(pattern,at(),true)
      }else fail('unresolved runtime URL',at())
    }
    if(node.type==='CallExpression'&&node.callee.object?.type==='MetaProperty'&&node.callee.property?.name==='glob'){
      const arg=node.arguments[0]
      for(const item of arg?.elements??[arg]){
        if(typeof item?.value!=='string')fail('unresolved import.meta.glob',at())
        else if(!item.value.startsWith('!'))link(item.value,at(),true)
      }
    }
    for(const child of Object.values(node)){
      if(Array.isArray(child))child.forEach(visit)
      else if(child&&typeof child==='object')visit(child)
    }
  }
  visit(parseAst(source))
}

// Dynamic imports may be deliberately deferred. Only eager edges affect module initialization.
function checkCycles(graph,errors){
  const seen=new Set(),active=new Set(),path=[]
  function visit(file){
    if(active.has(file)){
      errors.push('circular import: '+[...path.slice(path.indexOf(file)),file].join(' -> '))
      return
    }
    if(seen.has(file))return
    seen.add(file);active.add(file);path.push(file)
    for(const next of graph.get(file)??[])visit(next)
    active.delete(file);path.pop()
  }
  for(const file of graph.keys())visit(file)
}

function checkModel(path,size){
  const fd=openSync(path,'r'),head=Buffer.alloc(64)
  try{readSync(fd,head,0,head.length,0)}finally{closeSync(fd)}
  if(head.toString('ascii').startsWith('version https://git-lfs'))return 'Git LFS pointer instead of model'
  if(path.endsWith('.glb')&&(head.toString('ascii',0,4)!=='glTF'||head.readUInt32LE(4)!==2||head.readUInt32LE(8)!==size))return 'invalid or truncated GLB'
}

export function checkRepository(root){
  const errors=[],files=new Map(),dirs=new Set(['.']),docs=new Map(),fragments=[]
  const graph=new Map(),eager=new Map()
  const tracked=existsSync(join(root,'.git'))?gitPaths(root,['ls-files','--cached','-z']):null
  const important=new Set(required)
  const trackedDocs=new Set()
  for(const file of tracked??[]){
    if(privateConfig(file)||localTests.has(file)||file===surveySheet||localReference.test(file)||/^(?:game\/)?local\//.test(file)){
      errors.push(`local-only file tracked by Git: ${file}`)
    }
    if(!markdown.test(file))continue
    for(let p=file;p!=='.';p=posix.dirname(p))trackedDocs.add(p)
  }
  function walk(dir){
    for(const entry of readdirSync(join(root,dir),{withFileTypes:true})){
      const file=posix.join(dir,entry.name)
      if(privateConfig(file))continue
      if(file==='game/.audio-candidates'&&entry.isDirectory()){
        if(tracked)for(const path of tracked)if(path.startsWith(file+'/'))errors.push('tracked audio candidate: '+path)
        continue
      }
      if(dir==='.'||dir==='game'){
        if((privateDirs.includes(entry.name)&&entry.isDirectory())||(file==='.git'&&(entry.isDirectory()||entry.isFile()))){
          if(trackedDocs.has(file))errors.push(`tracked Markdown in generated or private directory: ${file}`)
          else continue
        }
        const allowed=dir==='.'?(entry.isDirectory()?rootDirs:[...rootFiles,...communityFiles]):(entry.isDirectory()?[...gameDirs,'scripts']:gameFiles)
        if(!allowed.includes(entry.name)){
          errors.push(`unexpected ${dir==='.'?'root':'game'} entry: ${file}`)
          if(entry.isDirectory()&&!trackedDocs.has(file))continue
        }
      }
      if(entry.isDirectory()){
        if(!trackedDocs.has(file)&&['.vite','.cache','__pycache__','node_modules'].includes(entry.name))continue
        dirs.add(file);walk(file)
      }else if(entry.isFile()){
        files.set(file,statSync(join(root,file)).size)
        if(!localTests.has(file)&&/^(?:game\/(?:src|tools|tests)|\.github)\/.*\.(?:[cm]?js|css|py|ya?ml)$/.test(file))important.add(file)
      }
      else errors.push(`unsupported link or special file: ${file}`)
    }
  }
  walk('.')
  for(const dir of requiredDirs)if(!dirs.has(dir))errors.push(`missing required directory: ${dir}`)
  const ignored=tracked?gitPaths(root,['check-ignore','--no-index','-z','--stdin'],[...new Set([...files.keys(),...dirs,...required])].join('\0')+'\0'):new Set()
  const text=file=>readFileSync(join(root,file),'utf8')
  for(const file of required){
    if(!files.get(file)){errors.push(`missing or empty required file: ${file}`);continue}
    if(/\.(glb|blend)$/.test(file)){
      const reason=checkModel(join(root,file),files.get(file))
      if(reason)errors.push(`${reason}: ${file}`)
    }
  }
  for(const [file,size] of files){
    if(ignored.has(file)&&!tracked?.has(file)&&!important.has(file)&&!localTests.has(file))continue
    if(size>=limit)errors.push(`oversized file (${size} bytes): ${file}`)
    if(size<limit&&!ignored.has(file)){
      // Report only the public filename. Never echo the private path to CI logs.
      if(/\.(?:mdx?|markdown|txt|json|ya?ml|py|ps1|[cm]?js|html|css)$/i.test(file)&&machinePath.test(text(file))){
        errors.push(`machine-specific path in ${file}`)
      }else if(file.endsWith('.blend')&&size>17){
        try{
          const decoded=blendData(readFileSync(join(root,file)))
          if(clearEditorPaths(decoded))errors.push(`private editor paths in ${file}`)
        }catch{errors.push(`cannot verify Blender metadata: ${file}`)}
      }else if(file.endsWith('.png')){
        const data=readFileSync(join(root,file))
        for(let offset=8;offset+12<=data.length;){
          const end=offset+12+data.readUInt32BE(offset)
          if(end>data.length)break
          if(['tEXt','iTXt'].includes(data.toString('ascii',offset+4,offset+8))&&machinePath.test(data.toString('utf8',offset+8,end-4))){
            errors.push(`private image metadata in ${file}`);break
          }
          offset=end
        }
      }
    }
    if(file!==html&&file!==zip&&(/^(?:shunde-explorer.*\.html?|shunde-campus-life.*\.zip|mgc(?:ollege)?(?:[-_. ].*)?\.(?:html?|zip))$/i.test(posix.basename(file))||
      [html,zip].some(f=>size>0&&size===files.get(f)&&size<limit&&readFileSync(join(root,file)).equals(readFileSync(join(root,f)))))){
      errors.push(`duplicate release: ${file}`)
    }
    const doc=markdown.test(file),runtime=file==='game/index.html'||file.startsWith('game/src/')&&/\.(?:[cm]?js|css|html)$/i.test(file)
    const script=/^game\/(tools|tests)\/.*\.[cm]?js$/.test(file)
    if(!doc&&!runtime&&!script||size>=limit)continue
    if(runtime&&file.startsWith('game/src/'))graph.set(file,new Set())
    if(runtime||script)eager.set(file,new Set())
    if(runtime||doc)important.add(file)
    const source=text(file),fail=(msg,line=1)=>errors.push(`${file}:${line}: ${msg}`)
    function link(value,line=1,glob=false,immediate=false){
      const raw=value.trim()
      if(!raw||/^(?:https?:|mailto:|tel:|data:|blob:|\/\/)/i.test(raw))return
      if(/^(?:[a-z][\w+.-]*:|\\\\)/i.test(raw)){fail(`nonportable link: ${raw}`,line);return}
      let path,fragment
      try{
        path=decodeURIComponent(raw.split(/[?#]/)[0]).replaceAll('\\','/')
        fragment=decodeURIComponent(raw.split('#')[1]??'')
      }catch{fail(`invalid URL encoding: ${raw}`,line);return}
      // Absolute Vite URLs start at game/. Markdown paths use the repository tree.
      const base=path.startsWith('/')?(doc?'.':'game'):posix.dirname(file)
      const target=path?posix.join(base,path.startsWith('/')?posix.normalize(path).slice(1):path).replace(/\/$/,'')||'.':file
      for(const name of glob?expand(target):[target]){
        // Keep the index portable while retaining the local suite's input requirement.
        if(glob&&file==='game/src/world/map/survey.js'&&name===surveySheet){
          if(files.has('game/tests/world/residence-survey.mjs')&&!files.has(name))fail(`missing runtime asset: ${name}`,line)
          graph.get(file).add(name)
          continue
        }
        if(glob&&name.includes('*')){
          const hits=[...files.keys()].filter(f=>posix.matchesGlob(f,name))
          if(!hits.length)fail(`no runtime assets match ${name}`,line)
          for(const hit of hits){important.add(hit);graph.get(file)?.add(hit)}
        }else if(files.has(name)){
          if(!localTests.has(file))important.add(name)
          graph.get(file)?.add(name)
          if(immediate)eager.get(file)?.add(name)
          if(doc&&fragment&&markdown.test(name))fragments.push({file,line,name,fragment})
        }else if(!doc||!dirs.has(name)||ignored.has(name))fail(`missing ${doc?'local link':'runtime asset'}: ${name}`,line)
      }
    }
    try{
      if(doc)docs.set(file,anchors(scanMarkdown(source,link,fail)))
      else if(file.endsWith('.css')){
        for(const m of source.replace(/\/\*[\s\S]*?\*\//g,'').matchAll(/(?:url\(\s*|@import\s+)(?:"([^"]+)"|'([^']+)'|([^\s)]+))/gi))link(m[1]??m[2]??m[3])
      }else if(file.endsWith('.html'))htmlReferences(source,link)
      else runtimeReferences(source,link,fail,script)
    }catch(error){fail(error.message)}
  }
  checkCycles(eager,errors)
  // Keep the published module index relative to the npm working directory.
  const inGame=file=>posix.relative('game',file)
  const dependencies=Object.fromEntries([...graph.keys()].sort().map(file=>[inGame(file),[...graph.get(file)].map(inGame).sort()]))
  for(const {file,line,name,fragment} of fragments){
    if(!docs.get(name)?.has(fragment))errors.push(`${file}:${line}: missing anchor: ${name}#${fragment}`)
  }
  if(tracked){
    for(const name of important)if(ignored.has(name))errors.push(`important file ignored by Git: ${name}`)
    for(const name of tracked)if(markdown.test(name)&&files.has(name)&&!docs.has(name))errors.push(`unverified tracked Markdown: ${name}`)
  }
  let releaseHash
  if([html,zip].every(f=>files.get(f)>0&&files.get(f)<limit)){
    try{
      const game=readFileSync(join(root,html))
      if(!/<(?:!doctype\s+html|html)\b/i.test(game.toString('utf8',0,1024))||!game.includes('<script'))errors.push(`invalid game HTML: ${html}`)
      const archived=readGameFromZip(join(root,zip))
      releaseHash=sha(game)
      if(!game.equals(archived))errors.push(`release mismatch: ${html} SHA-256 ${releaseHash}, ZIP entry ${sha(archived)}`)
    }catch(error){errors.push(`cannot verify ${zip}: ${error.message}`)}
  }
  return {errors,dependencies,releaseHash,markdown:docs.size,git:!!tracked,files:files.size}
}

if(process.argv[1]&&resolve(process.argv[1])===script){
  const report=checkRepository(repoRoot)
  const index=join(repoRoot,'game/docs/architecture/dependencies.json')
  const data=JSON.stringify(report.dependencies,null,2)+'\n'
  if(process.argv.includes('--write-dependencies')&&!report.errors.length)writeFileSync(index,data)
  else if(!existsSync(index)||readFileSync(index,'utf8').replaceAll('\r\n','\n')!==data){
    report.errors.push('Stale dependency index. Run npm run docs:dependencies')
  }
  if(!report.git)console.warn('No Git metadata. Git ignore checks skipped.')
  if(report.errors.length){
    for(const issue of report.errors)console.error(issue)
    console.error(`Repository check failed with ${report.errors.length} issue(s)`);process.exitCode=1
  }else console.log(`Repository OK: ${report.files} files, ${report.markdown} Markdown documents, release SHA-256 ${report.releaseHash}`)
}
