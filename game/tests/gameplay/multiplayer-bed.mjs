import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {navigationPage} from '../world/navigation-page.mjs'

// Only expose the game controls. Both snapshot serialization and the receiving rig are production code.
const serve=await navigationPage({probe:{name:'multiplayer-bed',enforce:'pre',transform(code,id){
  if(id.endsWith('/src/gameplay/multiplayer/webrtc-room.js')){
    return code.replace('signalFactory=openMqttSignal','signalFactory=null')
  }
  if(!id.endsWith('/src/core/main.js'))return
  const anchor='renderer.setAnimationLoop(frame)'
  assert.equal(code.split(anchor).length,2)
  return code.replace(anchor,`{load.hidden=true;window.bedTest={state,mp,rest,getUp,openStop,T}}`)
}}})
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:960,height:540},offline:true,serviceWorkers:'block'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>Object.defineProperty(navigator,'maxTouchPoints',{get:()=>0}))
  const url=await serve(page)
  await page.goto(url+'#room303',{waitUntil:'domcontentloaded',timeout:120000})
  await page.waitForFunction(()=>!!window.bedTest,null,{timeout:120000})
  const result=await page.evaluate(async()=>{
    const {state,mp,rest,getUp,T,openStop}=window.bedTest
    const bed=state.inside.locations.find(o=>o.kind==='bed')
    const {room,remotes}=mp,send=room.sendState
    let lying,awake,packet,time=1
    try{
      room.sendState=data=>{packet=data}
      await room.createRoom('测试同学')
      rest(bed);mp.update(time,.04,state);lying=packet
      getUp();mp.update(time+=.1,.04,state);awake=packet
    }finally{room.sendState=send;mp.session.leave()}
    const id='test-friend'
    function pose(values){
      const inside=state.inside,roomKey=mp.roomKey(inside)
      remotes.applySnapshot({id,name:'同学',m:'walk',in:roomKey,x:bed.x,y:bed.y,z:bed.z,...values})
      const env={roomKey,scene:inside.scene,inside,eye:state.pos,names:false,pillion:()=>false}
      for(let i=0;i<64;i++)remotes.update(time+=1/30,1/30,env)
      const {root}=remotes.get(id)
      root.updateMatrixWorld(true)
      const head=root.getObjectByName('Head').getWorldPosition(new T.Vector3())
      return {visible:root.visible,head:root.worldToLocal(head).y,y:root.position.y}
    }
    const actual=pose(lying),other=pose({...lying,in:lying.in+'-other'}),returning=pose(lying)
    const legacy=pose({st:true}),seat=pose({st:true,po:'sit',sp:.44}),withoutHeight=pose({st:true,po:'lie'})
    const up=pose(awake)
    remotes.clear();openStop('study')
    const noBed=pose({st:true,po:'lie',sp:0})
    remotes.clear()
    return {st:lying.st,pose:lying.po,height:lying.sp,awake:awake.st,bedY:bed.y,actual,other,returning,legacy,seat,withoutHeight,up,noBed}
  })
  assert.deepEqual(errors,[])
  assert.deepEqual([result.st,result.pose,result.height,result.awake],[true,'lie',0,false])
  for(const pose of [result.actual,result.returning,result.withoutHeight]){
    assert(pose.visible&&Math.abs(pose.y-result.bedY)<.01&&pose.head>0&&pose.head<.21,JSON.stringify(result))
  }
  assert.equal(result.other.visible,false)
  for(const pose of [result.legacy,result.seat,result.noBed])assert(pose.visible&&pose.head>.65,JSON.stringify(result))
  assert(result.up.visible&&result.up.head>1.2&&Math.abs(result.up.y)<.01,JSON.stringify(result))
  console.log('Dorm bed, room isolation, get-up, legacy seated and non-bed fallback passed',result)
}finally{await browser.close()}
