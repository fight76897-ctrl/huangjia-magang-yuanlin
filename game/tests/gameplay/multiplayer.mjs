import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {createServer} from 'vite'
import {chromium} from 'playwright'

const out='local/test-output/multiplayer'
mkdirSync(out,{recursive:true})

// Same-device integration can exercise the real UI without a public signalling broker.
const localOnly=process.argv.includes('--local-only')
const localRoom={name:'local-room',enforce:'pre',transform(code,id){
  if(!id.endsWith('/src/gameplay/multiplayer/webrtc-room.js'))return
  const defaults='iceServers=DEFAULT_ICE,signalFactory=openMqttSignal'
  assert(code.includes(defaults));return code.replace(defaults,'iceServers=[],signalFactory=null')
}}
const server=await createServer({configFile:false,logLevel:'silent',cacheDir:'node_modules/.vite-mp',plugins:localOnly?[localRoom]:[],server:{port:0,host:'127.0.0.1',hmr:false}})
let browser
try{
  await server.listen()
  const url=server.resolvedUrls.local[0]
  browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
  const ctx=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:.75})
  if(localOnly){
    await ctx.routeWebSocket('**/*',socket=>socket.close())
    await ctx.route('**/*',r=>new URL(r.request().url()).origin===new URL(url).origin?r.continue():r.abort())
  }
  const p1=await ctx.newPage(),p2=await ctx.newPage()
  const errors=[]
  for(const [tag,p] of [['host',p1],['guest',p2]]){
    p.on('pageerror',e=>{errors.push(`${tag}: ${e.message}`);console.error(tag,'PAGEERROR:',e.message)})
    await p.goto(url+'#gate')
    await p.waitForSelector('#load[hidden]',{state:'attached',timeout:60000})
    await p.waitForSelector('.hud-ready',{state:'attached'})
    assert(await p.locator('#voiceMic').isHidden())
  }

  // 1. Room-code join (WebRTC P2P primary, seamless fallback relay if UDP/ICE is blocked)
  await p1.click('#hudMenu')
  await p1.click('#party')
  await p1.click('#partyLobby .pl-room')
  await p1.waitForSelector('#mpCreate')
  await p1.fill('#mpName','房主小陈')
  await p1.click('#mpCreate')
  await p1.waitForSelector('.mp-room-code b')
  const code=(await p1.textContent('.mp-room-code b')).trim()
  assert.match(code,/^[A-Z2-9]{6}$/,`Invalid room code: ${code}`)

  await p2.click('#hudMenu')
  await p2.click('#multiplayer')
  await p2.waitForSelector('#mpCode')
  await p2.fill('#mpName','队友小李')
  await p2.fill('#mpCode',code.toLowerCase())
  assert.equal(await p2.inputValue('#mpCode'),code)
  await p2.press('#mpCode','Enter')

  try{
    await p1.waitForFunction(()=>document.querySelectorAll('.mp-peers li').length===2,null,{timeout:12000})
    await p2.waitForFunction(()=>document.querySelectorAll('.mp-peers li').length===2,null,{timeout:12000})
  }catch(e){
    console.error('HOST status:',await p1.textContent('.mp-status').catch(()=>'none'),'peers:',await p1.locator('.mp-peers li').allTextContents())
    console.error('GUEST status:',await p2.textContent('.mp-status').catch(()=>'none'),'peers:',await p2.locator('.mp-peers li').allTextContents())
    throw e
  }
  const hostStatus=(await p1.textContent('.mp-status')).trim()
  assert(!await p1.locator('.mp-settings').evaluate(el=>el.open))
  await p1.click('.mp-settings summary')
  assert(await p1.isVisible('#mpSyncWorld'))
  await p1.click('.mp-settings summary')
  await p1.screenshot({path:`${out}/host-connected.png`})

  // Send chat from guest -> host
  await p2.fill('#mpChatInput','在北门集合！')
  await p2.click('#mpChatSend')
  await p1.waitForFunction(()=>document.querySelector('.mp-chat-log')?.textContent.includes('在北门集合！'),null,{timeout:8000})
  await p1.screenshot({path:`${out}/host-chat.png`})

  // Close panels and verify HUD badge + remote avatar rendered in scene
  await p1.click('#close')
  await p2.click('#close')
  await p1.waitForSelector('#mpBadge:not([hidden])')
  await p2.waitForSelector('#mpBadge:not([hidden])')
  assert.match(await p1.textContent('#mpBadge'),new RegExp(code))
  assert.match(await p1.textContent('#mpBadge'),/2 人/)
  await p1.waitForTimeout(800)
  await p1.screenshot({path:`${out}/host-ingame.png`})

  // Verify the room controls without requesting microphone permission.
  for(const p of [p1,p2]){
    await p.waitForSelector('#voiceMic:not([hidden])')
    assert.match(await p.textContent('#voiceMic'),/开麦/)
    assert(await p.isChecked('#autoQuality'))
  }
  await p2.click('#phone')
  await p2.click('#handset button[data-app="chat"]')
  await p2.locator('#handset button.ph-card').filter({hasText:'公共频道'}).click()
  await p2.fill('.ph-compose input','准备出发')
  await p1.locator('#chatFeed .typing').filter({hasText:'准备出发'}).waitFor()
  await p2.press('.ph-compose input','Enter')
  await p1.locator('#chatFeed p:not(.typing)').filter({hasText:'准备出发'}).waitFor()
  await p1.locator('#chatFeed .typing').waitFor({state:'detached'})
  await p2.click('#handset .ph-back')
  await p2.locator('#handset button.ph-card').filter({hasText:'房主小陈'}).click()
  await p2.fill('.ph-compose input','南方大道见')
  await p2.press('.ph-compose input','Enter')
  await p1.locator('#chatFeed .private:not(.typing)').filter({hasText:'南方大道见'}).waitFor()
  await p2.click('#handset .ph-shut')
  console.log('Phone chat, typing preview and private delivery passed')

  await p1.click('#phone');await p1.click('#handset button[data-app="chat"]')
  await p1.click('#handset .ph-party')
  await p1.waitForSelector('#handset',{state:'hidden'})
  const track=p1.locator('#partyLobby [data-game="race-avenue"]')
  assert.equal(await track.locator('select[name=seats]').inputValue(),'2')
  await track.getByRole('button',{name:'邀请好友赛车'}).click()
  await p2.locator('#partyInvite').getByRole('button',{name:'加入'}).click()
  for(const p of [p1,p2]){
    await p.waitForSelector('#contestHud.race li:nth-child(2)')
    assert.equal(await p.locator('#contestHud.race li').count(),2)
    assert.match(await p.textContent('#mission header'),/图书馆.*凌云塔/)
    await p.waitForSelector('#nitroGauge:not([hidden])')
  }
  await p1.screenshot({path:`${out}/friend-race.png`})
  for(const p of [p1,p2]){
    await p.locator('#mission button[aria-label="放弃任务"]').dblclick()
    await p.waitForSelector('#contestHud',{state:'detached'})
  }
  console.log('Friend race invitation, grid, nitro HUD and exit passed')

  // Race together with a larger field, then check both clients see one holder.
  await p1.click('#mpBadge');await p1.click('#mpParty')
  await track.locator('select[name=seats]').selectOption('5')
  await track.locator('select[name=mode]').selectOption('car')
  await track.getByRole('button',{name:'邀请好友赛车'}).click()
  await p2.locator('#partyInvite').getByRole('button',{name:'加入'}).click()
  for(const p of [p1,p2]){
    await p.waitForSelector('#contestHud.race li:nth-child(5)')
    assert.equal(await p.locator('#contestHud.race li').count(),5)
    assert.equal(await p.locator('#contestHud.race li').filter({hasText:'AI'}).count(),3)
  }
  for(const p of [p1,p2]){
    await p.locator('#mission button[aria-label="放弃任务"]').dblclick()
    await p.waitForSelector('#contestHud',{state:'detached'})
  }
  await p1.click('#mpBadge');await p1.click('#mpParty')
  const bomb=p1.locator('#partyLobby [data-game=bomb]')
  await p2.click('#phone');await p2.click('#handset button[data-app="chat"]')
  await bomb.locator('select[name=seats]').selectOption('7')
  await bomb.getByRole('button',{name:'邀请好友一起'}).click()
  await p2.locator('#handset #partyInvite').waitFor()
  await p2.screenshot({path:`${out}/phone-invitation.png`})
  await p2.locator('#handset #partyInvite').getByRole('button',{name:'加入'}).click()
  await p2.waitForSelector('#handset',{state:'hidden'})
  for(const p of [p1,p2]){
    try{
      await p.waitForFunction(()=>Array.from(document.querySelectorAll('.pt-roster em')).some(e=>e.textContent==='💣'),null,{timeout:90000})
    }catch(error){
      for(const [i,screen] of [p1,p2].entries()){
        await screen.screenshot({path:`${out}/phone-failure-${i}.png`})
        console.error(i,await screen.evaluate(()=>({open:[...document.querySelectorAll('dialog[open]')].map(d=>d.id),body:document.body.innerText.slice(-480)})))
      }
      throw error
    }
    assert.equal(await p.locator('.pt-roster li').count(),7)
    assert.equal(await p.locator('.pt-roster em').filter({hasText:'💣'}).count(),1)
  }
  await p1.keyboard.press('Escape')
  for(const p of [p1,p2])await p.waitForSelector('#partyHud',{state:'detached'})
  console.log('Five-driver race with three bots and single bomb for seven players passed')

  // Leave room on both pages
  await p1.click('#mpBadge');await p1.click('#mpLeave');await p1.click('#close')
  await p2.waitForFunction(()=>document.querySelector('#mpBadge').textContent.includes('1 人'))
  assert(!await p2.locator('#handset').isVisible(),'A departed friend must not reopen a closed conversation')
  await p2.click('#mpBadge');await p2.click('#mpLeave');await p2.click('#close')
  for(const p of [p1,p2]){
    assert(await p.locator('#mpBadge').isHidden())
    assert(await p.locator('#voiceMic').isHidden())
    assert(await p.locator('#handset').isHidden())
  }

  // 2. Manual compressed SDP code packing check (zero third-party)
  await p1.click('#hudMenu');await p1.click('#multiplayer');await p1.click('#mpTabManual')
  await p1.click('#mpGenInvite')
  await p1.waitForSelector('#mpInviteOut',{timeout:10000})
  const invite=(await p1.inputValue('#mpInviteOut')).trim()
  assert(invite.startsWith('MGC1:')||invite.startsWith('MGC0:'),`Bad invite prefix: ${invite.slice(0,12)}`)
  await p2.click('#hudMenu');await p2.click('#multiplayer');await p2.click('#mpTabManual')
  await p2.fill('#mpPasteIn',invite)
  await p2.click('#mpAcceptInvite')
  await p2.waitForSelector('#mpAnswerOut',{timeout:10000})
  const answer=(await p2.inputValue('#mpAnswerOut')).trim()
  assert(answer.startsWith('MGC1:')||answer.startsWith('MGC0:'),`Bad answer prefix: ${answer.slice(0,12)}`)
  await p1.fill('#mpPasteIn',answer)
  await p1.click('#mpAcceptAnswer')
  await p1.click('#mpLeave');await p2.click('#mpLeave')
  await p1.click('#close');await p2.click('#close')

  assert.deepEqual(errors,[])
  console.log('Multiplayer verified:',{code,hostStatus,inviteLen:invite.length,answerLen:answer.length})
}finally{
  await browser?.close()
  await server.close()
}
