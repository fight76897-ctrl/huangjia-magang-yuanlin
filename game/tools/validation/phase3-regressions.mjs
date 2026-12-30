import {spawnSync} from 'node:child_process'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'

// The 15 failures from docs/verification/phase3/tests.md, including the sampled
// action review rather than the separate production video export.
const cases=[
  'actors/campus-social-playwright','actors/friend-scenes','actors/motion-regression',
  'actors/pet-contact','actors/player-prop-contact','actors/resident-prop-contact',
  'actors/skin-lighting','actors/toon-actions','actors/toon-ear-check','actors/toon-expression',
  'gameplay/poses','integration/deep-audit','integration/explore',
  'integration/motion-integration','vehicles/mobility'
]
const out=resolve('local/test-output/phase3-regressions')
mkdirSync(out,{recursive:true})
const env={...process.env,CAMPUS_SOCIAL_OUT:out+'/social',FRIEND_SCENES_OUT:out+'/friends'}
// Do not inherit a diagnostic subset or an old survey page from another test run.
for(const name of ['ROOMS_ONLY','CHUNFENG_ONLY','GAME_URL'])delete env[name]
const results=[]
for(const id of cases){
  const args=id==='actors/toon-actions'?['--sample']:[]
  console.log(`\n[${results.length+1}/${cases.length}] ${id} ${args.join(' ')}`)
  const start=Date.now()
  const {status,signal,error}=spawnSync(process.execPath,[`tests/${id}.mjs`,...args],{
    env:{...env,MOTION_OUT:out+'/'+id},stdio:'inherit',windowsHide:true
  })
  if(error)throw error
  if(signal)throw Error(`${id} stopped by ${signal}`)
  results.push({id,args,status,seconds:(Date.now()-start)/1000})
  writeFileSync(out+'/results.json',JSON.stringify(results,null,2)+'\n')
}
console.table(results.map(({id,status,seconds})=>({id,status,seconds})))
const failed=results.filter(r=>r.status!==0)
console.log(`Passed ${cases.length-failed.length}/${cases.length}`)
if(failed.length)process.exitCode=1
