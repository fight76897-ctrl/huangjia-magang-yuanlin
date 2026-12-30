import {createElement,ClipboardList,Search,Radar,CircleArrowDown,CircleCheck,X} from 'lucide'

export const caseFiles=[
  {id:'lost',name:'失物核查',icon:Search,mode:'foot',metres:24,seconds:2,
    brief:'阿沐丢了蓝色笔袋。步行搜索 24 米，再停下核对 2 秒。',ending:'云朵刺绣与登记相符，笔袋已归还阿沐。'},
  {id:'patrol',name:'低空巡查',icon:Radar,mode:'jet',metres:120,min:10,max:40,
    brief:'为云笺社记录风向。离地 10 至 40 米飞行 120 米。',ending:'风向记录齐全，云笺社收到了巡查报告。'},
  {id:'landing',name:'平安着陆',icon:CircleArrowDown,mode:'jet',min:8,seconds:2,
    brief:'完成飞行交接。离地至少 8 米保持 2 秒，再在空地着陆。',ending:'直升机已停稳，飞行交接单已签收。'}
]

const add=(n,step,goal)=>n+step>=goal-1e-9?goal:n+step
const inBand=(file,height)=>height>=file.min&&height<=(file.max??Infinity)
export function caseBook(){
  const closed=new Set()
  let current=null,previous=null
  function select(id,launch){
    const file=caseFiles.find(f=>f.id===id)
    if(!file||closed.has(id))return false
    // Do not replace an accepted case until the session confirms a safe launch.
    if(file.mode==='jet'&&!launch())return false
    if(current?.file!==file)current={file,metres:0,seconds:0,done:false}
    previous=null
    return true
  }
  function update(dt,vehicle,p,landed,height=p?.y){
    const c=current
    if(!c||c.done)return false
    const f=c.file
    if(vehicle!==f.mode||!Number.isFinite(dt)||dt<=0||!p||!Number.isFinite(p.x+p.y+p.z)||!Number.isFinite(height)){
      previous=null;c.seconds=0;return false
    }
    // The game mutates the same Vector3. Store coordinates, never the live position.
    const last=previous
    previous={x:p.x,height,z:p.z,landed}
    // A pause may end on the touchdown frame of an already qualified flight.
    if(!last&&!(f.id==='landing'&&c.seconds===f.seconds&&landed===true))return false
    const d=last?Math.hypot(p.x-last.x,p.z-last.z):0
    if(d>(vehicle==='foot'?9:50)*dt+.05){c.seconds=0;return false}
    if(f.id==='lost'){
      if(c.metres<f.metres){c.metres=add(c.metres,d,f.metres);return false}
      c.seconds=d<=.2*dt?add(c.seconds,dt,f.seconds):0
      if(c.seconds<f.seconds)return false
    }else if(f.id==='patrol'){
      if(landed||last.landed||!inBand(f,height)||!inBand(f,last.height))return false
      c.metres=add(c.metres,d,f.metres)
      if(c.metres<f.metres)return false
    }else{
      if(c.seconds<f.seconds){
        c.seconds=!landed&&!last.landed&&inBand(f,height)&&inBand(f,last.height)?add(c.seconds,dt,f.seconds):0
        return false
      }
      // The flight controller owns touchdown; neither altitude nor dismounting qualifies.
      if(landed!==true||last?.landed)return false
    }
    c.done=true;closed.add(f.id);previous=null
    return true
  }
  function abandon(){current=previous=null}
  return {select,update,abandon,closed,get current(){return current},suspend(){previous=null},reset(){abandon();closed.clear()}}
}

function progress(c,vehicle,height){
  const f=c.file
  if(c.done)return '已结案'
  if(vehicle!==f.mode)return f.mode==='foot'?'等待步行':'等待起飞'
  if(f.id==='patrol'&&!inBand(f,height))return `离地 ${f.min}–${f.max} 米`
  if(f.metres&&c.metres<f.metres)return `${f.mode==='foot'?'步行':'巡查'} ${Math.floor(c.metres)}/${f.metres} 米`
  if(f.id==='landing'&&c.seconds===f.seconds)return '等待平安着陆'
  if(f.id==='landing'&&!inBand(f,height))return `升至离地 ${f.min} 米`
  return `${f.id==='lost'?'停下核对':'保持飞行'} ${Math.floor(c.seconds*10)/10}/${f.seconds} 秒`
}

export function roundCases(panel,{pause,resume,launch}){
  const book=caseBook(),button=document.createElement('button'),dialog=document.createElement('dialog')
  const icon=shape=>createElement(shape,{'aria-hidden':'true'})
  const text=(node,value)=>{if(node.textContent!==value)node.textContent=value}
  button.type='button';button.id='dm-case-open';button.setAttribute('aria-haspopup','dialog')
  button.setAttribute('aria-controls','dm-cases');button.title='本局案件'
  button.innerHTML='<strong></strong><span></span>'
  button.prepend(icon(ClipboardList))
  const title=button.querySelector('strong'),status=button.querySelector('span')
  dialog.id='dm-cases';dialog.setAttribute('aria-labelledby','dm-case-title')
  dialog.innerHTML=`<div class="dc-heading"><h3 id="dm-case-title">本局案件</h3><span></span>
    <button type="button" aria-label="关闭案件簿" title="关闭案件簿" autofocus></button></div>
    <div class="dc-files"></div><p role="status"></p>
    <div class="dc-actions"><button type="button" class="dc-drop">放弃案件</button>
    <button type="button" class="dc-back">返回本局</button><button type="button" class="dc-confirm" hidden></button></div>`
  panel.append(button,dialog)
  const get=s=>dialog.querySelector(s),total=get('.dc-heading span'),notice=get('p'),exit=get('.dc-heading button')
  const drop=get('.dc-drop'),back=get('.dc-back'),confirm=get('.dc-confirm')
  let vehicle=panel.dataset.mode||'foot',altitude=0,paused=false,disposed=false,pending=null
  const rows=caseFiles.map(file=>{
    const row=document.createElement('button')
    row.type='button';row.dataset.case=file.id
    row.innerHTML=`<span><strong>${file.name}</strong><span></span></span><em></em>`
    row.prepend(icon(file.icon));get('.dc-files').append(row)
    row.onclick=()=>{
      if(!paused||disposed||book.closed.has(file.id))return
      const c=book.current
      if(c?.file===file&&!(file.mode==='jet'&&vehicle!=='jet'))return close()
      if(c&&!c.done&&c.file!==file)return ask(file)
      accept(file)
    }
    return {file,row,description:row.querySelector('span span'),action:row.querySelector('em')}
  })
  function paint(){
    const c=book.current
    text(title,c?.file.name??'案件簿')
    text(status,c?progress(c,vehicle,altitude):`已结 ${book.closed.size}/${caseFiles.length}`)
    const state=c?.done?'closed':c?'active':'idle'
    if(button.dataset.state!==state)button.dataset.state=state
  }
  function menu(){
    pending=null;notice.textContent=''
    const c=book.current,active=c&&!c.done
    total.textContent=`已结案 ${book.closed.size}/${caseFiles.length}`
    for(const {file,row,description,action} of rows){
      const selected=active&&c.file===file,done=book.closed.has(file.id)
      row.disabled=done;row.setAttribute('aria-current',String(!!selected))
      description.textContent=done?file.ending:file.brief
      if(done)action.replaceChildren(icon(CircleCheck),'已结案')
      else action.textContent=selected?(file.mode==='jet'&&vehicle!=='jet'?'再起飞':'继续'):active?'切换':'接案'
    }
    if(active)notice.textContent=`${c.file.name} · ${progress(c,vehicle,altitude)}`
    drop.hidden=!active;confirm.hidden=true;back.textContent='返回本局'
  }
  function ask(file){
    pending=file||'drop'
    notice.textContent=`${file?'切换至「'+file.name+'」':'放弃「'+book.current.file.name+'」'}将清空当前进度。`
    drop.hidden=true;back.textContent='取消';confirm.hidden=false;confirm.textContent=file?'确认切换':'确认放弃'
    back.focus()
  }
  function accept(file){
    if(!book.select(file.id,launch)){
      menu();notice.textContent='暂时无法起飞，请到空旷处再试。';back.focus();return
    }
    if(file.mode==='jet'){vehicle='jet';altitude=undefined}
    close()
  }
  function close(){
    if(!paused)return
    paused=false;pending=null
    if(dialog.open)dialog.close()
    button.setAttribute('aria-expanded','false');paint();resume()
  }
  function open(){
    if(disposed||paused||!pause())return false
    paused=true;book.suspend()
    try{menu();dialog.showModal();dialog.scrollTop=0;button.setAttribute('aria-expanded','true')}
    catch(error){close();throw error}
    return true
  }
  exit.append(icon(X));exit.onclick=close
  button.onclick=e=>{e.stopPropagation();open()}
  button.onkeydown=e=>{
    if(e.key==='Enter'||e.code==='Space'){e.stopPropagation();if(e.repeat)e.preventDefault()}
  }
  drop.onclick=()=>ask(null)
  back.onclick=()=>{if(pending){menu();back.focus()}else close()}
  confirm.onclick=()=>{
    if(!paused||!pending)return
    if(pending==='drop'){book.abandon();close()}else accept(pending)
  }
  dialog.onkeydown=e=>{
    e.stopPropagation()
    if(e.key==='Escape'||e.code==='Escape'){
      e.preventDefault();if(!e.repeat)close()
    }else if(e.repeat&&(e.key==='Enter'||e.code==='Space'))e.preventDefault()
    else if(e.key==='Tab'){
      const last=confirm.hidden?back:confirm
      if(e.target===(e.shiftKey?exit:last)){e.preventDefault();(e.shiftKey?last:exit).focus()}
    }
  }
  dialog.onkeyup=e=>e.stopPropagation()
  dialog.onpointerdown=e=>{e.stopPropagation();if(!e.target.closest('button'))e.preventDefault()}
  dialog.onclick=e=>e.stopPropagation()
  dialog.oncancel=e=>{e.preventDefault();e.stopPropagation();close()}
  dialog.onclose=()=>{if(!dialog.open)close()}
  function update(dt,mode,position,landed,height=position?.y){
    if(disposed||paused)return
    vehicle=mode;altitude=height
    if(!book.current||book.current.done)return
    book.update(dt,mode,position,landed,height);paint()
  }
  function reset(){
    if(disposed)return
    book.reset();vehicle='foot';altitude=0;close();paint()
  }
  function dispose(){
    if(disposed)return
    disposed=true;close();book.reset();dialog.remove();button.remove()
  }
  button.setAttribute('aria-expanded','false');paint()
  return {open,update,reset,dispose}
}
