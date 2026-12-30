import {hoursText,kindNames} from './catalog.js'

const get=id=>document.getElementById('cq-'+id)
const safe=text=>String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
function bind(id,run){
  const button=get(id)
  if(button)button.onclick=()=>{if(button.isConnected&&!button.disabled)run()}
}

export function questJournal({ui,info,begin,equip,reset,claim,cancel}){
  function open(id,back){
    const row=info(id)
    if(!row)return false
    const {chain:q,episode:e,done,step,reason,active,finished,ready}=row
    const again=()=>open(id,back)
    const controls=finished?`${ui.cmd('cq-car','CarFront','汽车贴膜')}${ui.cmd('cq-scooter','Scooter','电动车贴膜')}
      ${q.gift.outfit?ui.cmd('cq-wear','Layers','穿上'+q.gift.outfit.name):''}
      ${ui.cmd('cq-reset','RotateCcw','恢复原车膜')}`:
      active?(ready?ui.cmd('cq-claim','Gift','收下奖励',true):ui.cmd('cq-follow','Navigation','继续任务',true))+ui.cmd('cq-cancel','CircleStop','放下任务'):
      reason?'':ui.cmd('cq-start','Flag',row.resumable?'接着做':'接下委托',true)
    const detail=finished?`<p class="speech">${q.episodes[2].dialogue.end}</p>`:
      `<p class="speech">${ready?e.dialogue.end:e.dialogue.start}</p>
       <ol>${e.steps.map((s,i)=>`<li class="${i<step?'done':i===step?'now':''}"><i data-i="${i<step?'Check':'ChevronRight'}"></i><span>${kindNames[s.kind]} · ${safe(row.labels[i])}</span></li>`).join('')}</ol>
       <p class="cq-pay">校园币 +${e.reward.coins}　好感 +${e.reward.affinity}</p>
       ${reason?`<p class="cq-reason" role="status">${safe(reason)}</p>`:''}`
    ui.panel('characterQuest','Flag',q.name+' · '+q.title,`<section id="characterQuest">
      <div class="cq-list">${q.episodes.map((a,i)=>`<div class="${i<done?'done':i===done?'now':''}">
      <i data-i="${i<done?'Check':i===done?'Flag':'LockKeyhole'}"></i><div><b>${i+1} · ${a.title}</b>
      <small>${i<done?'已完成':`好感 ${a.requires.affinity}　声望 Lv.${a.requires.level}　${hoursText(a.requires.hours)}`}</small></div></div>`).join('')}</div>
      ${detail}<div class="cq-gift"><i style="background:${q.gift.color}"></i>${finished?'已获得':'三段完成'} · ${q.gift.name}改色膜</div>
      <div class="foot">${controls}${ui.cmd('cq-close','X',active?'返回校园':'收起')}</div></section>`,back)
    bind('start',()=>{if(!begin(id))again()})
    bind('claim',()=>{if(claim(id,done))open(id,back)})
    bind('cancel',()=>{cancel(id);again()})
    for(const key of ['follow','close'])bind(key,ui.close)
    for(const key of ['car','scooter','wear'])bind(key,()=>{
      if(equip(id,key)){ui.close();ui.notice(key==='wear'?'已换上'+q.gift.outfit.name:'已贴上'+q.gift.name+'改色膜')}
    })
    bind('reset',()=>{reset(id);ui.close();ui.notice('已恢复原有车膜。')})
    return true
  }
  function quiz({title,card,options,answer,active}){
    ui.panel('characterQuiz','BookOpen',title,`<section id="characterQuest"><p class="speech">${safe(card.prompt)}</p>
      <div class="mi-choices">${options.map((o,i)=>ui.cmd('cq-answer'+i,null,safe(o.text))).join('')}</div>
      <p id="cq-result" role="status"></p></section>`)
    options.forEach((o,i)=>bind('answer'+i,()=>{
      if(!active())return
      if(answer(o.id)){ui.close();return}
      for(const button of document.querySelectorAll('#characterQuest .mi-choices button'))button.disabled=true
      get('result').textContent='再想一想。'+card.explanation
      get('result').insertAdjacentHTML('afterend',ui.cmd('cq-retry',null,'再答一次',true))
      bind('retry',()=>{if(active())quiz({title,card,options,answer,active})})
      get('retry').focus()
    }))
    get('answer0').focus()
  }
  return {open,quiz}
}
