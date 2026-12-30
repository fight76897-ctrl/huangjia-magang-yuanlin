export const tips=[
  ['today','今天与每日任务','手机“今天”可接续主线、查找角色与聚点。每日三项任务按本地日期更新，完成后点领取。'],
  ['rep','校园声望','日记里可看声望和成就。每天每类前五次得全额经验，之后得四分之一。'],
  ['car','驾驶与维修','开车时按住 C 或后视按钮。显示设置可开启车速和耐久，耐久不足可到西广场维修。'],
  ['shop','车衣改装铺','在地图打开“改装”图层，开车停进西广场工位。可先预览，再查看明细付款。'],
  ['party','派对杯与难度','派对大厅可收藏、随机开局、选难度。房主可开三站或五站派对杯。'],
  ['quest','角色委托','“今天”列出可接续的委托。好感达到 40、80 可继续后两段，还要留意声望和时间。'],
  ['radio','校园广播','上车自动接续电台。按方括号或点箭头换台，反斜杠或电源键关闭，音量可单独调节。'],
  ['map','地点图层','大地图可以筛选活动、商店、改装和角色，点图标设目的地。室内角色先导航到楼门。'],
  ['audio','试听与鸣谢','时间与天气设置里可分别调节声音。暂停菜单的“声音鸣谢”列出作者与授权。'],
  ['save','存档与操作','暂停菜单可导出和导入本机存档，调整鼠标、触控灵敏度及反转视角。']
].map(([id,title,body])=>({id,title,body}))

// Wait for a quiet moment after a first visit. A hint never replaces an active prompt or notification.
export function featureHints(kit){
  const {state,memory}=kit,seen=new Set(),queue=[]
  let next=12
  function mark(id){
    if(seen.has(id)||memory.get('hint:'+id))return
    seen.add(id);queue.push(id)
  }
  const targets={'#phone-today':'today','#rep-journal':'rep','#wrap-shop':'shop','#partyLobby[open]':'party',
    '#characterQuest':'quest','.mapLayers':'map','.audioCredits':'audio','#save-center':'save'}
  const observer=new MutationObserver(()=>{
    for(const [selector,id] of Object.entries(targets))if(!seen.has(id)&&document.querySelector(selector))mark(id)
  })
  for(const el of document.querySelectorAll('#overlay,#handset,#partyLobby'))observer.observe(el,{childList:true,subtree:true,attributes:true,attributeFilter:['open']})
  return {tick(t){
    if(state.specialRound||state.activity||state.racing||state.paused||state.tank||state.securityStars)return
    if(state.mode==='car'){mark('car');mark('radio');mark('shop')}
    if(state.progress.xp)mark('rep')
    if(t>10&&memory.get('phone:hello'))mark('today')
    if(!queue.length||t<next||state.near||kit.mission()||state.phoneOpen||document.querySelector('#phoneBanner:not(:empty),#campusNotice,dialog[open]'))return
    const id=queue.shift(),tip=tips.find(r=>r.id===id)
    kit.tell({from:tip.title,text:tip.body,action:'manual',label:'查看手册',icon:'BookMarked'},'feature:'+id)
    memory.set('hint:'+id,true);next=t+45
  }}
}
