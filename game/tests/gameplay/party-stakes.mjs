// Use independent wallets and explicit packet delivery. No live rooms or player saves.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {build} from 'vite'
import {wallet} from '../../src/gameplay/economy/commerce-wallet.js'
import {createStakes,stakeOption} from '../../src/gameplay/party/stakes.js'

const folder='local/test-output/party-b/stakes'
mkdirSync(folder,{recursive:true})
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>null,setItem(){}}})
const game={id:'bomb',name:'传炸弹'},sid='match-1',ticket='guest-ok'
assert.deepEqual(stakeOption.values.map(([k])=>k),[0,10,50,100])

function pair(amount=50){
  const queues=[],ids=['p0','p1'],accounts=[wallet(),wallet()],notices=[[],[]]
  const options={seats:2,stake:amount}
  let online=true
  const sides=ids.map((me,i)=>{
    const peer=ids[1-i],context=createStakes({account:accounts[i],selfId:()=>me,notice:s=>notices[i].push(s),
      friends:()=>online?[{id:peer}]:[],send:(data,to)=>{assert.equal(to,peer);queues.push({i,data});return online}})
    const consent=()=>context.agree(peer,sid,game,options,ticket)
    const config={game:game.id,sid,selfId:me,authority:ids[0],players:ids.map(id=>({id,bot:false})),ticket,options:{...options}}
    return {context,config,consent}
  })
  const rounds=sides.map(({context,config,consent})=>context.open(game,config,consent()))
  const totals=()=>accounts.map(w=>w.total())
  const deliver=({i,data})=>rounds[1-i].receive(ids[i],data)
  function flush(){
    let n=0
    while(queues.length){assert(++n<80,'unbounded message loop');deliver(queues.shift())}
  }
  return {sides,rounds,flush,deliver,queues,accounts,notices,totals,disconnect(){online=false}}
}

for(const amount of [10,50,100])for(const win of [-1,1]){
  const p=pair(amount),[a,b]=p.rounds
  assert.match(a.result(win),/等待/);p.flush()
  assert.deepEqual(p.totals(),[2200,2200],'one report cannot move coins')
  b.result(-win)
  while(p.queues.length){const msg=p.queues.shift();p.deliver(msg);p.deliver(msg)}
  a.result(-win);b.result(win);a.cancel();b.cancel()
  assert.deepEqual(p.totals(),[2200+amount*win,2200-amount*win])
  assert(p.accounts.every(w=>w.data.history.length===1&&w.data.history[0].amount===amount))
  assert(p.notices.every(lines=>lines.length===1))
  const {context,config,consent}=p.sides[0]
  assert.equal(context.open(game,config,consent()),false,'session id reused')
}
for(const outcomes of [[0,0],[1,1],[-1,-1],[0,1],[-1,0],[null,1]]){
  const p=pair();p.rounds.forEach((r,i)=>r.result(outcomes[i]));p.flush()
  assert.deepEqual(p.totals(),[2200,2200],'inconsistent or invalid outcome')
  p.rounds.forEach(r=>r.cancel())
}
{
  const p=pair(),[a,b]=p.rounds
  a.result(-1);b.result(1)
  while(p.queues.length){
    const msg=p.queues.shift()
    if(msg.data.op!=='ack')p.deliver(msg)
  }
  p.disconnect();a.cancel();b.cancel()
  assert.deepEqual(p.totals(),[2150,2250],'lost receipt must not mint a refund')
}
{
  const p=pair(),[a,b]=p.rounds
  p.accounts[1].earn=()=>false
  a.result(-1);b.result(1);p.flush()
  assert.deepEqual(p.totals(),[2200,2200],'failed credit must be returned')
}
for(const change of ['cancel','disconnect','takeover','empty','foreign','amount','ticket','game']){
  const p=pair(),[a,b]=p.rounds
  a.result(-1);b.result(1)
  if(change==='cancel')b.cancel()
  if(change==='disconnect')p.disconnect()
  if(change==='takeover')p.sides[0].config.players[1].bot=true
  if(change==='empty')p.accounts[0].spend('test',2199)
  if(['foreign','amount','ticket','game'].includes(change)){
    const {data}=p.queues.pop()
    a.receive(change==='foreign'?'outsider':'p1',{...data,[change]:'invalid'})
    a.receive('p1',{...data,op:'ready'})
    assert.deepEqual(p.totals(),[2200,2200],'forged report')
    a.cancel()
  }
  p.flush();a.cancel();b.cancel()
  assert.deepEqual(p.totals(),[change==='empty'?1:2200,2200],change)
}
{
  const w=wallet(),context=createStakes({account:w,friends:()=>[{id:'p1'}],selfId:()=>'p0',notice(){},send(){}})
  const config={sid,ticket,selfId:'p0',authority:'p0',game:'bomb',players:[{id:'p0',bot:false},{id:'p1',bot:false}],options:{seats:2,stake:50}}
  const agree=()=>context.agree('p1',sid,game,config.options,ticket)
  for(const amount of [-1,0,1,10.5,1000,'50',NaN,null])assert(!context.available('p1',{seats:2,stake:amount}))
  assert.equal(context.open(game,{...config,options:{seats:2,stake:0}}),null)
  assert.equal(context.open(game,config,null),false)
  assert.equal(context.open(game,config,{...agree()}),false,'consent must be issued locally')
  for(const diff of [{sid:'other'},{game:'uno'},{authority:'outsider'},{ticket:'new'},
    {options:{seats:3,stake:50}},{options:{seats:2,stake:100}},{players:[config.players[0],config.players[0]]},
    {players:[config.players[0],{id:'p1',bot:true}]},{players:[...config.players,{id:'p2',bot:false}]}]){
    assert.equal(context.open(game,{...config,...diff},agree()),false,JSON.stringify(diff))
  }
  const ok=agree();w.spend('test',2195)
  assert.equal(context.open(game,config,ok),false);assert.equal(agree(),null)
}
console.log('Wallet, consent, peer, outcome, cancellation, insufficient funds and replay checks passed')

// Run two real lobbies with the full game list and queued network deliveries.
const entry='stakes-probe.js'
const [{output}]=await build({configFile:false,logLevel:'error',publicDir:false,cacheDir:folder+'/vite',plugins:[{
  name:'stakes-probe',enforce:'pre',resolveId:id=>id.endsWith(entry)?id:null,
  load:id=>id.endsWith(entry)?`
    import * as T from 'three'
    import {createParty} from '/src/gameplay/party/party.js'
    import {createPhone} from '/src/presentation/phone/phone.js'
    import {friendRace} from '/src/gameplay/missions/friend-race.js'
    import {wallet} from '/src/gameplay/economy/commerce-wallet.js'
    window.probe={T,createParty,createPhone,wallet,friendRace}
  `:null
}],build:{write:false,lib:{entry,formats:['es'],fileName:'stakes-probe'}}})
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome'}),errors=[]
async function client(me,peer){
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
  page.setDefaultTimeout(4500)
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',r=>{
    const path=new URL(r.request().url()).pathname
    if(path==='/')return r.fulfill({contentType:'text/html',body:`<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><style>*{box-sizing:border-box}</style><main id=game><button id=phone></button><canvas id=scene></canvas></main><dialog id=overlay></dialog><script type=module src=/probe.js></script>`})
    if(path==='/probe.js')return r.fulfill({contentType:'text/javascript;charset=utf-8',body:output.find(f=>f.isEntry).code})
    return r.abort()
  })
  await page.goto('https://stakes.test/')
  await page.addStyleTag({content:output.filter(f=>f.fileName.endsWith('.css')).map(f=>f.source).join('\n')})
  await page.evaluate(({me,peer})=>{
    const {T,wallet,createParty,createPhone,friendRace}=probe,events={},account=wallet(),messages=[],phone=[],notices=[]
    const handset=createPhone({state:{hour:10},box:{unread:0,rows:[],watch(){}},apps:[],place:()=>'校园',clear(){},chime(){}})
    let receive,session
    const friends=[{id:peer,name:peer}],mp={active:true,room:{selfId:me,peers:friends},friends:()=>friends,name:id=>id,
      handle:fn=>receive=fn,on:(event,fn)=>events[event]=fn,remotes:{setHidden(){},get(){}},
      send(kind,data,to){messages.push(structuredClone({kind,data,from:me,to}));return true}}
    const finish=()=>{session?.dispose();session=null}
    const kit={account,finish,chime(){},state:{},scene:new T.Scene(),camera:new T.PerspectiveCamera(),hero:{root:new T.Group()},setPitch(){},pitch:()=>.5,
      mission:()=>null,call(){},celebrate(){},race:{begin(race,versus){window.driver=versus;return true}}}
    const party=createParty({mp,account,notice:text=>notices.push(text),chime(){},finish,ready:()=>true,name:()=>me,look:()=>null,
      compete:()=>session={dispose(){}},drive:(game,config,net,done)=>friendRace({kit,id:game.race,config,net,done,chime(){}}),
      launch:make=>session=make(kit),onInvite:box=>{
        if(box&&box.id!=='partyInvite')throw Error('not the original toast')
        handset.invite(box)
        if(box&&document.querySelector('#partyInvite')!==box)throw Error('invite replaced')
        phone.push(box?.textContent??null)
      }})
    window.p={party,account,messages,phone,handset,notices,events,finish,receive,friends}
  },{me,peer})
  return page
}
const take=page=>page.evaluate(()=>p.messages.splice(0))
const deliver=(page,msg)=>page.evaluate(m=>p.receive(m),msg)
const records=page=>page.evaluate(()=>{
  const history=p.account.data.history
  if(history.some(row=>!row.label.includes('友谊彩头')))throw Error('ordinary rewards changed a stake balance')
  return history
})
async function pump(a,b){
  for(let pass=0;pass<10;pass++){
    const one=await take(a),two=await take(b)
    if(!one.length&&!two.length)return
    for(const message of one)await deliver(b,message)
    for(const message of two)await deliver(a,message)
  }
  assert.fail('unexpected packet loop')
}
async function propose(page,id,amount){
  await page.evaluate(id=>p.party.open(id),id)
  const card=page.locator(`[data-game=${id}].pl-card`)
  await card.locator('[name=seats]').selectOption('2',{timeout:3000})
  assert.equal(await card.locator('[name=stake]').inputValue(),'0')
  await card.locator('[name=stake]').selectOption(String(amount))
  await card.getByRole('button',{name:/邀请好友/}).click()
  assert.equal((await take(page)).length,0,'sent invitation before local confirmation')
  await page.locator('#partyStakeConfirm').getByRole('button',{name:`同意 ${amount} 游戏币并邀请`}).click()
}
try{
  const a=await client('p0','p1'),b=await client('p1','p0')
  await propose(a,'bomb',50);await pump(a,b)
  const invitation=b.locator('#partyInvite')
  assert.equal(await b.locator('#game>#partyInvite').count(),1)
  assert.equal(await b.locator('#phone.ringing').count(),1)
  await b.evaluate(()=>p.handset.toggle())
  assert.equal(await b.locator('#handset[open] #partyInvite').count(),1)
  assert.match(await invitation.textContent(),/传炸弹.*输方扣 50.*赢方得 50/)
  await invitation.getByRole('button',{name:'同意 50 游戏币并加入'}).click()
  assert.equal(await b.evaluate(()=>p.handset.shown),false)
  assert.match(await invitation.textContent(),/等待开局/)
  await pump(a,b)
  assert.equal(await b.evaluate(()=>p.phone.at(-1)),null)
  for(const page of [a,b])assert.equal(await page.evaluate(()=>p.party.current?.config.options.stake),50)
  await a.evaluate(()=>{const stage=p.party.current.session.stage;stage.end(stage.actors)})
  await pump(a,b)
  assert.deepEqual((await records(a)).map(r=>[r.amount,!!r.in]),[[50,true]])
  assert.deepEqual((await records(b)).map(r=>[r.amount,!!r.in]),[[50,false]])
  assert.match(await a.locator('.pl-receipt').textContent(),/已收入 50 游戏币/)
  assert.match(await b.locator('.pl-receipt').textContent(),/已付出 50 游戏币/)
  await a.evaluate(()=>document.querySelector('#partyHud .pt-card button.main').click());await pump(a,b)
  for(const page of [a,b]){
    assert.equal(await page.evaluate(()=>p.party.current?.config.options.stake),0)
    await page.evaluate(()=>p.finish());await take(page)
  }
  await propose(a,'gomoku',10);await pump(a,b)
  await invitation.getByRole('button',{name:'同意 10 游戏币并加入'}).click()
  await pump(a,b)
  for(const page of [a,b])assert.equal(await page.evaluate(()=>!!p.party.current?.stake&&!!document.querySelector('#partyTable')),true)
  await b.evaluate(()=>p.finish());await pump(a,b)
  await a.evaluate(()=>{p.party.current?.stake?.result(1);p.finish()});await pump(a,b)
  for(const page of [a,b])assert.equal((await records(page)).length,1,'withdrawal after early exit')
  await propose(a,'gomoku',10);await pump(a,b)
  await invitation.getByRole('button',{name:'同意 10 游戏币并加入'}).click();await pump(a,b)
  // The guest makes a single five while the host plays separated stones.
  await a.evaluate(()=>{
    const table=p.party.current.session.stage,next=[0,0]
    for(let turn=0;turn<10&&table.phase!=='over';turn++){
      const [seat]=table.logic.pending(),i=seat===1?15+next[1]++:2*next[0]++
      table.receive(table.seats[seat].id,{t:'act',action:{k:'put',i}})
    }
    if(table.phase!=='over'||table.logic.over().rank[0]!==1)throw Error('gomoku outcome')
  })
  await pump(a,b)
  assert.deepEqual((await records(a)).map(r=>[r.amount,!!r.in]),[[10,false],[50,true]])
  assert.deepEqual((await records(b)).map(r=>[r.amount,!!r.in]),[[10,true],[50,false]])
  for(const page of [a,b]){await page.evaluate(()=>p.finish());await take(page)}
  await propose(a,'bomb',10);await pump(a,b)
  await invitation.getByRole('button',{name:'同意 10 游戏币并加入'}).click()
  const reply=(await take(b))[0];await deliver(a,reply)
  const start=(await take(a)).find(m=>m.data.t==='start')
  start.data.config.options.stake=100
  await deliver(b,start)
  assert.equal(await b.evaluate(()=>p.party.current),null,'changed amount accepted')
  await pump(a,b);await a.evaluate(()=>p.finish());await pump(a,b)
  await propose(a,'bomb',100);await pump(a,b)
  await b.evaluate(()=>p.handset.toggle())
  await a.locator('.pl-wait button.alt').click();await pump(a,b)
  assert.equal(await invitation.count(),0);assert.equal(await b.evaluate(()=>p.phone.at(-1)),null)
  assert.equal(await b.locator('#phone.ringing').count(),0)
  for(const page of [a,b])assert.equal((await records(page)).length,2)
  await b.evaluate(()=>p.handset.close())
  // Feed deterministic finish times and scores to the real race/contest controllers.
  for(const [id,draw] of [['race-avenue',false],['pk-curl',false],['pk-curl',true]]){
    await propose(a,id,100);await pump(a,b)
    await invitation.getByRole('button',{name:'同意 100 游戏币并加入'}).click();await pump(a,b)
    const race=id.startsWith('race-')
    await a.waitForFunction(race=>race?driver.go():p.party.current.session.stage.phase==='play',race)
    await pump(a,b)
    await b.waitForFunction(race=>race?driver.go():p.party.current.session.stage.phase==='play',race)
    for(const [page,score] of [[a,10],[b,draw?10:12]])await page.evaluate(({race,score})=>{
      if(race)driver.finish(score)
      else p.party.current.session.stage.versus.report({score,text:String(score),done:true})
    },{race,score})
    await pump(a,b)
    for(const page of [a,b])await page.waitForFunction(()=>p.party.current.session.stage.phase==='over')
    await pump(a,b)
    for(const page of [a,b]){
      const entries=await records(page)
      assert.equal(entries.length,race?3:4,'race/contest wallet history')
      assert.match(await page.locator('#contestResult .pl-receipt').textContent(),draw?/平局/:/已(收入|付出) 100 游戏币/)
      if(!draw){assert.equal(entries[0].amount,100);assert.equal(!!entries[0].in,race?page===a:page===b)}
      await page.evaluate(()=>{p.party.current.session.stage.close();p.finish()});await take(page)
    }
  }
  assert.deepEqual(errors,[])
  writeFileSync(folder+'/results.json',JSON.stringify({host:await records(a),guest:await records(b),callbacks:await b.evaluate(()=>p.phone),errors},null,2))
  console.log('Stage, table, race, contest, phone DOM, draw, free rematch, cancellation and changed amount checks passed')
}finally{await browser.close()}
