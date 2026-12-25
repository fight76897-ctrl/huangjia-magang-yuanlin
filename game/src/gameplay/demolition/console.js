import {createElement,X,Check} from 'lucide'

const codes=[['THUGSTOOLS','全套手持武器'],['PANZER','召唤坦克'],['JUMPJET','召唤武装直升机'],['BIGBANG','引爆附近汽车'],['LEAVEMEALONE','消除通缉']]

export function roundConsole(panel,execute,resume){
  const dialog=document.createElement('dialog')
  dialog.id='dm-console';dialog.setAttribute('aria-label','神秘代码')
  dialog.innerHTML=`<h2>神秘代码<button type='button' title='关闭' aria-label='关闭'></button></h2>
    <form><input aria-label='输入神秘代码' placeholder='输入代码' autocomplete='off' autocapitalize='characters' spellcheck='false' maxlength='32' />
    <button title='确认' aria-label='确认'></button></form><p role='status'></p><div></div>`
  const input=dialog.querySelector('input'),msg=dialog.querySelector('p'),close=dialog.querySelector('h2 button')
  close.append(createElement(X));close.onclick=()=>dialog.close()
  dialog.querySelector('form button').append(createElement(Check))
  const submit=()=>{
    const code=input.value.trim().toUpperCase()
    if(!codes.some(([key])=>key===code)){msg.textContent='代码无效';input.select();return}
    execute(code);dialog.close()
  }
  for(const [key,label] of codes){
    const button=document.createElement('button'),name=document.createElement('b')
    button.type='button';button.dataset.code=key;name.textContent=key;button.append(name,label)
    button.onclick=()=>{input.value=key;msg.textContent='';input.focus()}
    dialog.querySelector('div').append(button)
  }
  dialog.querySelector('form').onsubmit=e=>{e.preventDefault();submit()}
  dialog.onkeydown=e=>e.stopPropagation()
  dialog.onclose=resume
  panel.append(dialog)
  return ()=>{input.value=msg.textContent='';dialog.showModal();input.focus()}
}
