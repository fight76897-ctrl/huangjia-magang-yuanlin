import {defaultSettings,saveSettings,sensitivityRange} from '../../gameplay/settings/settings.js'
import {backupKey,exportSave,fileLimit,parseSave,planImport,readSaves} from '../../gameplay/settings/save-data.js'
import './save-panel.css'

const messages={invalid:'文件格式或存档内容无效，未更改本机存档。',version:'不支持此存档版本，未更改本机存档。',
  size:'文件超过 32 MB，未导入。',empty:'空存档不能覆盖当前进度。',checksum:'文件校验失败，未更改本机存档。',
  changed:'本机存档已变化，请重新选择文件。',expired:'此确认已失效，请重新选择。',
  backup:'无法保存自动备份。请检查可用空间，原进度未更改。',rollback:'写入失败，已恢复导入前的存档。',
  recovery:'未能完整恢复。请先导出自动备份，暂勿继续游戏。',storage:'浏览器存储不可用，请检查本机权限。'}
const time=iso=>new Date(iso).toLocaleString('zh-CN',{hour12:false})
function download(raw,backup){
  const link=document.createElement('a'),url=URL.createObjectURL(new Blob([raw],{type:'application/json;charset=utf-8'}))
  link.download=`MGCollege-${backup?'backup':'save'}-${new Date().toISOString().replace(/[:.]/g,'-')}.json`
  link.href=url;document.body.append(link)
  try{link.click()}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}
}

export function savePanel({panel,cmd,state,back,reload}){
  const {min,max,step}=sensitivityRange
  const slider=(key,name)=>`<label class="mgc-range"><span>${name}</span><input type="range" min="${min}" max="${max}" step="${step}" id="mgc-${key}" aria-label="${name}"><output for="mgc-${key}"></output></label>`
  panel('saveSettings','SlidersHorizontal','存档与控制',`<div id="mgc-saves">
    <section class="mgc-controls"><div class="mgc-heading"><h3>视角控制</h3><button type="button" title="恢复默认灵敏度和方向" id="mgc-reset"><i data-i="RotateCcw"></i>恢复默认</button></div>
      ${slider('mouse','鼠标灵敏度')}${slider('touch','触控灵敏度')}
      <label class="mgc-switch">反转 Y 轴<input type="checkbox" role="switch" id="mgc-invertY"></label>
      <div class="mgc-note" id="mgc-preference" role="status"></div>
    </section>
    <section class="mgc-data"><div class="mgc-heading"><h3>本机存档</h3><span id="mgc-count"></span></div>
      <p class="mgc-note">包含游戏进度、设置、日记和笔记，不含相册照片。</p>
      <input type="file" accept=".json,application/json" id="mgc-file" hidden>
      <div class="mgc-actions">${cmd('mgc-export','Download','导出存档',true)}${cmd('mgc-import','FolderOpen','导入存档')}</div>
      <div class="mgc-copy"><strong>上次导入前的备份</strong><span class="mgc-note" id="mgc-date"></span>
        <div class="mgc-actions">${cmd('mgc-revert','RotateCcw','恢复备份')}${cmd('mgc-export-copy','Download','导出备份')}</div>
      </div>
    </section>
    <div id="mgc-message" role="status" aria-live="polite"></div>
  </div>`,back)
  const root=document.querySelector('#mgc-saves'),get=id=>root.querySelector('#mgc-'+id)
  const fields=['mouse','touch']
  const status=(el,text,error=false)=>{el.textContent=text;el.classList.toggle('mgc-error',error)}
  function refresh(){
    for(const k of fields){get(k).value=state.controls[k];get(k).nextElementSibling.value=state.controls[k]+'%'}
    get('invertY').checked=state.controls.invertY
    try{
      get('count').textContent=readSaves().length+' 项'
      const copy=localStorage.getItem(backupKey)
      get('export-copy').disabled=copy===null
      get('revert').disabled=copy===null||get('import').disabled
      get('date').textContent=copy===null?'暂无自动备份':'已备份'
      if(copy!==null){
        try{const data=parseSave(copy,{backup:true});get('date').textContent=`${time(data.createdAt)} · ${data.entries.length} 项`}
        catch{get('date').textContent='备份未通过校验，仅可导出';get('revert').disabled=true}
      }
    }catch{status(get('message'),messages.storage,true)}
  }
  function edit(changes){
    Object.assign(state.controls,changes)
    const saved=saveSettings(state.controls)
    status(get('preference'),saved?'已保存':'无法写入，设置仅在本次漫游生效。',!saved)
    refresh()
  }
  for(const k of fields)get(k).oninput=()=>edit({[k]:get(k).valueAsNumber})
  get('invertY').onchange=()=>edit({invertY:get('invertY').checked})
  get('reset').onclick=()=>edit(defaultSettings)
  const reopen=()=>savePanel({panel,cmd,state,back,reload})
  function error(e){status(get('message'),messages[e?.code]??messages.storage,true)}
  function review(raw,backup=false){
    const job=planImport(raw,localStorage,{backup}),s=job.summary
    if(!s.added&&!s.removed&&!s.changed){status(get('message'),'与本机存档一致，无需导入。');return}
    const cancel=()=>{job.cancel();reopen()}
    panel('saveReview','FolderOpen',backup?'确认恢复备份':'确认导入存档',`<div id="mgc-review">
      <p>${time(s.createdAt)} · ${s.count} 项</p><dl><div><dt>新增</dt><dd>${s.added}</dd></div><div><dt>覆盖</dt><dd>${s.changed}</dd></div><div><dt>移除</dt><dd>${s.removed}</dd></div></dl>
      <p>将先备份本机当前的 ${s.local} 项存档，替换上次自动备份，再完整恢复所选进度并重新载入游戏。</p>
      <p id="mgc-result" role="alert"></p><div class="foot">${cmd('mgc-cancel','X','取消')}${cmd('mgc-confirm','Check',backup?'确认恢复':'确认导入',true)}</div></div>`,cancel)
    const ok=document.querySelector('#mgc-confirm'),no=document.querySelector('#mgc-cancel')
    no.onclick=cancel;no.focus({preventScroll:true})
    ok.onclick=()=>{
      if(ok.disabled||!ok.isConnected)return
      ok.disabled=true
      try{
        const result=job.confirm()
        if(result.changed){no.disabled=true;reload()}else cancel()
      }catch(e){
        const msg=document.querySelector('#mgc-result')
        status(msg,messages[e.code]??messages.storage,true)
        if(e.code==='recovery'){
          no.textContent='导出自动备份';no.onclick=()=>download(localStorage.getItem(backupKey),true)
        }
      }
    }
  }
  get('export').onclick=()=>{try{download(exportSave(),false);status(get('message'),'已生成本机存档文件。')}catch(e){error(e)}}
  get('export-copy').onclick=()=>{try{const raw=localStorage.getItem(backupKey);if(raw)download(raw,true)}catch(e){error(e)}}
  get('revert').onclick=()=>{try{review(localStorage.getItem(backupKey),true)}catch(e){error(e)}}
  const file=get('file');let request=0
  get('import').onclick=()=>{request++;file.value='';file.click()}
  file.onchange=async()=>{
    const selected=file.files?.[0],id=++request
    if(!selected)return
    if(selected.size>fileLimit)return error({code:'size'})
    let text
    try{text=new TextDecoder('utf-8',{fatal:true}).decode(await selected.arrayBuffer())}
    catch{return error({code:'invalid'})}
    if(id!==request||!root.isConnected||!root.closest('dialog')?.open)return
    try{review(text)}catch(e){error(e)}
  }
  refresh()
  if(state.ride||state.activity||document.body.classList.contains('studying')){
    get('import').disabled=true;get('revert').disabled=true
    status(get('message'),'结束当前活动或下车后再导入存档。')
  }
}
