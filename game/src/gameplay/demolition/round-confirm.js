import {createElement,Play,RotateCcw,LogOut} from 'lucide'
import './round-confirm.css'

const messages={
  pause:['游戏已暂停','重新开始或退出将清空本局进度。'],
  restart:['重新开始本局？','本局进度将清空，场景和人物将重置。','确认重新开始',RotateCcw],
  exit:['退出特殊模式？','本局进度将清空，你将返回校园。','确认退出',LogOut]
}

export function roundConfirm(panel,{resume,finish,restart}){
  const dialog=document.createElement('dialog')
  dialog.id='dm-pause'
  dialog.setAttribute('aria-labelledby','dm-pause-title')
  dialog.setAttribute('aria-describedby','dm-pause-message')
  panel.append(dialog)
  let disposed=false

  function close(callback){
    if(!dialog.open||disposed)return
    dialog.close()
    callback()
  }
  function show(action){
    const [title,message,label,icon]=messages[action]
    dialog.innerHTML=`<strong>虚构模拟 · 请勿模仿</strong>
      <h2 id="dm-pause-title">${title}</h2><p id="dm-pause-message">${message}</p>
      <div class="dm-options"></div>
      <details><summary>安全提示与免责声明</summary>
        <p>本游戏为个人创作，与学校无隶属关系。场景取材于现实，人物、爆炸、倒塌与追逐均属虚构，不代表真实事件或校方立场。</p>
        <p>请勿模仿危险行为、伤害他人或破坏公共设施。分享时请标明游戏画面，不得冒充校园实况或用于威胁、骚扰。</p>
        <p>仅限单人体验。被保安拦下后本局结束，重开或退出会恢复场景和人物。</p>
      </details>`
    const options=dialog.querySelector('.dm-options')
    function button(id,text,symbol,click){
      const b=document.createElement('button')
      b.type='button';b.id=id;b.onclick=click
      b.append(createElement(symbol,{'aria-hidden':'true'}),text)
      options.append(b);return b
    }
    // The second tap at a menu button's position must never confirm the action.
    if(action!=='pause')button('dm-confirm-action',label,icon,()=>close(action==='exit'?finish:restart))
    const safe=button('dm-resume','继续游戏',Play,()=>close(resume))
    safe.autofocus=true
    if(action==='pause'){
      button('dm-request-restart','重新开始',RotateCcw,()=>show('restart'))
      button('dm-request-exit','退出模式',LogOut,()=>show('exit'))
    }
    if(!dialog.open)dialog.showModal()
    dialog.scrollTop=0;safe.focus({preventScroll:true})
  }
  dialog.oncancel=e=>{e.preventDefault();close(resume)}
  dialog.onpointerdown=e=>{if(e.target===dialog)e.preventDefault()}
  dialog.onkeyup=e=>e.stopPropagation()
  dialog.onkeydown=e=>{
    e.stopPropagation()
    if(e.key==='Escape'){
      e.preventDefault()
      if(!e.repeat)close(resume)
    }else if(e.repeat&&(e.key==='Enter'||e.code==='Space'))e.preventDefault()
    else if(e.key==='Tab'){
      const first=dialog.querySelector('button'),last=dialog.querySelector('summary')
      if(e.target===(e.shiftKey?first:last)){
        e.preventDefault();(e.shiftKey?last:first).focus()
      }
    }
  }
  return {
    open(action){if(!disposed&&!dialog.open&&Object.hasOwn(messages,action))show(action)},
    dispose(){disposed=true;if(dialog.open)dialog.close();dialog.remove()}
  }
}
