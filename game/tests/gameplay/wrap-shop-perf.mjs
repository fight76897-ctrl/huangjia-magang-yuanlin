import {wrapFixture} from './wrap-shop-fixture.mjs'
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

export async function benchmark(plugins=[],out='local/test-output/phase3-shop-perf'){
  const old=JSON.parse(readFileSync('tests/gameplay/phase2-outdoor.json','utf8'))
  const {browser,errors,open,create}=await wrapFixture(plugins,out,true)
  const report={}
  try{
    for(const [name,x,y] of [['desktop',1280,800],['portrait',390,844],['landscape',844,390]]){
      const ctx=await create(x,y,name!=='desktop'),p=await open(ctx)
      await p.waitForFunction(()=>window.done,null,{timeout:160000})
      const current=await p.evaluate(()=>window.done),base=old[name]
      assert.equal(current.dc.length,181)
      for(const field of ['pos','cam','rot'])assert(current[field].every((n,i)=>Math.abs(n-base[field][i])<.0001),field+' mismatch')
      for(const field of ['quality','crowd','time','weather'])assert.equal(current[field],base[field],name+' '+field)
      const a=current.dc.slice(1).sort((a,b)=>a-b),calls=[a[90],a[170]],ref=base.stats.calls
      const pct=calls.map((n,i)=>100*(n/ref[i]-1))
      const times=current.ts.slice(1).map((t,i)=>t-current.ts[i]).sort((a,b)=>a-b)
      const ms=[times[90],times[170]].map(n=>+n.toFixed(2))
      report[name]={ref,calls,pct,ms,current};console.log(name,'phase2',ref,base.stats.ms,'phase3',calls,ms,'delta %',pct)
      await ctx.close()
    }
  }finally{writeFileSync(out+'/calls.json',JSON.stringify({report,errors},null,2));await browser.close()}
  assert.deepEqual(errors,[])
  for(const r of Object.values(report))assert(r.pct.every(n=>n<=10),'Outdoor draw-call budget exceeded')
}
if(import.meta.url===pathToFileURL(process.argv[1]??'').href)await benchmark()
