import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {createServer} from 'vite'
import {chromium} from 'playwright'

const out='local/test-output/multiplayer'
mkdirSync(out,{recursive:true})

const server=await createServer({configFile:false,logLevel:'silent',cacheDir:'node_modules/.vite-mp',server:{port:0,host:'127.0.0.1',hmr:false}})
let browser
try{
  await server.listen()
  const url=server.resolvedUrls.local[0]
  browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
  const ctx=await browser.newContext({viewport:{width:1280,height:800}})
  const p1=await ctx.newPage(),p2=await ctx.newPage()
  const errors=[]
  for(const [tag,p] of [['host',p1],['guest',p2]]){
    p.on('pageerror',e=>{errors.push(`${tag}: ${e.message}`);console.error(tag,'PAGEERROR:',e.message)})
    await p.goto(url)
    await p.waitForSelector('#load[hidden]',{state:'attached',timeout:60000})
    await p.waitForSelector('.hud-ready',{state:'attached'})
  }

  // 1. Room-code join (WebRTC P2P primary, seamless fallback relay if UDP/ICE is blocked)
  await p1.click('#hudMenu')
  await p1.click('#multiplayer')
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
  await p2.fill('#mpCode',code)
  await p2.click('#mpJoin')

  try{
    await p1.waitForFunction(()=>document.querySelectorAll('.mp-peers li').length===2,null,{timeout:12000})
    await p2.waitForFunction(()=>document.querySelectorAll('.mp-peers li').length===2,null,{timeout:12000})
  }catch(e){
    console.error('HOST status:',await p1.textContent('.mp-status').catch(()=>'none'),'peers:',await p1.locator('.mp-peers li').allTextContents())
    console.error('GUEST status:',await p2.textContent('.mp-status').catch(()=>'none'),'peers:',await p2.locator('.mp-peers li').allTextContents())
    throw e
  }
  const hostStatus=(await p1.textContent('.mp-status')).trim()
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

  // Leave room on both pages
  await p1.click('#mpBadge');await p1.click('#mpLeave');await p1.click('#close')
  await p2.click('#mpBadge');await p2.click('#mpLeave');await p2.click('#close')
  assert(await p1.locator('#mpBadge').isHidden())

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
