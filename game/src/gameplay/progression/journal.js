import {achievements,fullAwards,repeatRate,sources} from './data.js'

const filters={all:'全部',done:'已达成',next:'未达成'}
const groups=[...new Set(achievements.map(b=>b.group))]
const dateText=n=>n===1?'历史补录':String(n).replace(/^(\d{4})(\d{2})(\d{2})$/,'$1.$2.$3')

export function announce(change,notice,sound){
  const {level,previousLevel,title,badges,unlocked}=change,up=level>previousLevel
  if(!up&&!unlocked.length)return
  const first=badges.find(b=>b.id===unlocked[0])
  const item=first?first.name+(unlocked.length>1?` 等 ${unlocked.length} 项成就`:''):''
  const reward=up?`声望升级 · Lv.${level} ${title}${item?'　获得「'+item+'」':''}`:`达成成就 · ${item}`
  // Street events tell their ending in the same HUD slot, immediately before the award.
  const ending=change.source==='street'&&globalThis.document?.getElementById('campusNotice')?.textContent
  const text=ending?`${ending}\n${reward}`:reward
  notice?.(text)
  const id=up?'level':'reward'
  if(typeof sound==='function')sound(id)
  else sound?.event?.(id)
  // Settlement can open its dialog synchronously after the notice was sent.
  const el=globalThis.document?.getElementById('campusNotice')
  if(!el||el.textContent!==text)return
  el.classList.add('rep-notice')
  queueMicrotask(()=>{
    if(el.isConnected)document.querySelector('dialog[open]')?.append(el)
  })
}

export function openJournal(data,{panel,cmd,back}){
  const rows=group=>data.badges.filter(b=>b.group===group).map(b=>`
    <li data-badge="${b.id}"><span class="rep-seal"><i data-i="Check"></i><i data-i="LockKeyhole"></i></span>
      <div><b>${b.name}</b><p>${b.description}</p></div><small></small></li>`).join('')
  panel('reputation','Trophy','校园声望',`<section id="rep-journal">
    <div class="rep-rank"><span class="rep-mark"><i data-i="GraduationCap"></i></span>
      <div><p id="rep-title"></p><h3 id="rep-level"></h3></div><strong id="rep-xp"></strong></div>
    <progress id="rep-meter" aria-label="升级进度"></progress><p id="rep-next"></p>
    <details><summary>声望记录</summary><table><thead><tr><th>来源</th><th>今日</th><th>累计</th></tr></thead>
      <tbody>${Object.entries(sources).map(([id,rule])=>`<tr data-source="${id}"><th scope="row">${rule.label}</th><td></td><td></td></tr>`).join('')}</tbody></table>
      <p class="rep-fine">每天每类前 ${fullAwards} 次获得全额声望，之后获得 ${repeatRate*100}%。每日任务不打折。</p></details>
    <div class="rep-tabs"><h3 id="rep-total" aria-live="polite"></h3><div role="group" aria-label="成就筛选">
      ${Object.entries(filters).map(([key,label])=>cmd('rep-'+key,null,label,key==='all')).join('')}
    </div></div><p id="rep-empty" hidden></p>
    ${groups.map(group=>`<section class="rep-group"><h4>${group}</h4><ul>${rows(group)}</ul></section>`).join('')}
  </section>`,back)
  const root=globalThis.document?.getElementById('rep-journal')
  if(!root)return null
  const get=id=>root.querySelector('#rep-'+id)
  let filter='all'
  function choose(key){
    filter=key
    for(const name of Object.keys(filters)){
      const tab=get(name)
      tab.classList.toggle('primary',name===key);tab.setAttribute('aria-pressed',String(name===key))
    }
    let visible=0
    for(const group of root.querySelectorAll('.rep-group')){
      let n=0
      for(const row of group.querySelectorAll('li')){
        row.hidden=key!=='all'&&row.classList.contains('earned')!==(key==='done')
        if(!row.hidden)n++
      }
      group.hidden=!n;visible+=n
    }
    get('empty').hidden=!!visible
    get('empty').textContent=key==='done'?'还没有达成的成就。':'全部成就已达成。'
  }
  function update(s){
    if(!root.isConnected)return false
    get('title').textContent=`声望等级 ${s.level}`
    get('level').textContent=s.title;get('xp').textContent=`${s.xp} XP`
    get('meter').max=s.next?s.next-s.min:1
    get('meter').value=s.next?s.xp-s.min:1
    get('next').textContent=s.next?`距 Lv.${s.level+1}${s.title===s.nextTitle?'':'「'+s.nextTitle+'」'} 还差 ${s.next-s.xp} XP`:'已达到最高声望等级'
    get('total').textContent=`成就 ${s.badges.filter(b=>b.earned).length} / ${s.badges.length}`
    for(const row of root.querySelectorAll('[data-source]')){
      const id=row.dataset.source
      row.cells[1].textContent=s.today[id];row.cells[2].textContent=s.stats[id]
    }
    for(const b of s.badges){
      const row=root.querySelector(`[data-badge="${b.id}"]`)
      row.classList.toggle('earned',!!b.earned)
      const status=row.querySelector('small')
      status.textContent=b.earned?dateText(b.earned):`${b.value} / ${b.target}`
      status.setAttribute('aria-label',(b.earned?'已达成，':'未达成，')+status.textContent)
    }
    choose(filter);return true
  }
  for(const key of Object.keys(filters))get(key).onclick=()=>choose(key)
  update(data)
  return {update}
}
