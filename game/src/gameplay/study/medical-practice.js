import {answerOptions,eligibleCards,migrateProgress,progress,roundSizes,startRound,yearNames} from './medical-bank.js'

// Vite embeds this stylesheet eagerly. The importer and legacy tests also load the module in Node.
if(typeof document!=='undefined')import.meta.glob('./medical-cards.css',{eager:true})

const $=id=>document.getElementById('med-'+id)
const escape=text=>String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const modes={single:'单科',mixed:'混合',wrong:'错题重练'}
const years=['all','original','1','2']

function sourceDetails(card){
  const rows=card.year==='original'?[`<p>原版题库 · ${escape(card.subject)} · ${escape(card.id)}</p>`]:[]
  for(const source of [card.source,...(card.otherSources||[])].filter(Boolean)){
    const scope=[source.major,source.scope,source.semester&&`学期 ${source.semester}`].filter(Boolean)
    rows.push(`<p>${[source.account,source.title,source.date,source.locator,...scope].filter(Boolean).map(escape).join(' · ')}<br>${escape(source.urlOrAttachment)}<br>年级依据：${escape(source.yearEvidence)}<br>答案出处：${escape(source.answerEvidence)}</p>`)
  }
  return rows.join('')
}

export function practiceView({panel,cmd,memory,close,visit},original,bank,courses){
  migrateProgress(memory,original)
  const filters={year:'all',mode:'mixed',count:6,subject:''}
  const lesson={year:'original',mode:'single',subject:courses.anatomy,count:6,lesson:true}
  const byYear=year=>eligibleCards(bank,memory,{year})
  const subjects=items=>[...new Set(items.map(c=>c.subject))]
  const segment=(label,options,active)=>`<div class="med-segment" role="group" aria-label="${label}">${options.map(([id,text,value])=>`<button id="med-${id}" aria-pressed="${value===active}">${text}</button>`).join('')}</div>`
  function open(back){
    const items=byYear(filters.year),names=subjects(items),stats=progress(memory,items)
    if(!names.includes(filters.subject)||filters.mode==='mixed')filters.subject=''
    if(filters.mode==='single'&&!filters.subject)filters.subject=names[0]||''
    const total=eligibleCards(bank,memory,filters).length
    const count=Math.min(filters.count,total)
    const yearButtons=years.map(year=>{
      const p=progress(memory,byYear(year))
      return ['year-'+year,`${yearNames[year]}<small>${p.total?`${p.mastered} / ${p.total}`:'暂无数据'}</small>`,year]
    })
    const subjectRows=names.map((name,i)=>{
      const p=progress(memory,items.filter(c=>c.subject===name))
      return `<button id="med-subject-${i}"><span>${escape(name)}</span><progress value="${p.mastered}" max="${p.total}"></progress><span>${p.mastered} / ${p.total}</span></button>`
    }).join('')
    const empty=items.length?'当前筛选没有错题。':'这个年级暂无已核实的题目。'
    panel('medical','GraduationCap','医学生随身题库',`<section class="med-deck">
      ${segment('年级',yearButtons,filters.year)}
      <div class="med-summary"><b>已掌握 ${stats.mastered} / ${stats.total}</b><span>待复习 ${stats.wrong}</span></div>
      <div class="med-progress">${subjectRows}</div>
      ${segment('练习模式',[['single',modes.single,'single'],['all',modes.mixed,'mixed'],['retry',modes.wrong,'wrong']],filters.mode)}
      <div class="med-config"><label>科目<select id="med-subject"></select></label>
        ${segment('每轮题数',roundSizes.map(n=>['count-'+n,n+' 题',n]),filters.count)}
      </div>
      <div class="med-start">${count?`<span>本轮 ${count} 题 · 可选 ${total} 题</span>${cmd('med-start','Play','开始练习',true)}`:`<span>${empty}</span>${cmd('med-reset','RotateCcw','改用全部年级',true)}`}</div>
      <div class="foot">${cmd('med-anatomy','BookOpen','解剖随堂考 · 6 题')}${cmd('med-lab','MapPin','找毕老师')}</div>
    </section>`,back)
    const refresh=()=>open(back)
    const change=(key,value,id)=>{
      filters[key]=value;refresh();$(id).focus()
    }
    for(const year of years)$('year-'+year).onclick=()=>change('year',year,'year-'+year)
    for(const [id,mode] of [['single','single'],['all','mixed'],['retry','wrong']])$(id).onclick=()=>change('mode',mode,id)
    for(const n of roundSizes)$('count-'+n).onclick=()=>change('count',n,'count-'+n)
    const select=$('subject')
    if(filters.mode!=='single'||!names.length)select.add(new Option('全部科目',''))
    names.forEach((name,i)=>{
      select.add(new Option(name,name))
      $('subject-'+i).onclick=()=>{
        filters.mode='single';change('subject',name,'subject')
      }
    })
    select.disabled=!names.length;select.value=filters.subject
    select.onchange=()=>{
      if(filters.mode!=='wrong')filters.mode=select.value?'single':'mixed'
      change('subject',select.value,'subject')
    }
    if(count)$('start').onclick=()=>play({...filters},refresh)
    else $('reset').onclick=()=>{Object.assign(filters,{mode:'mixed',subject:'',year:'all'});refresh()}
    $('anatomy').onclick=()=>quiz('anatomy',refresh)
    $('lab').onclick=()=>{close();visit()}
  }

  function quiz(course='anatomy',back=()=>open()){
    if(course==='anatomy')return play(lesson,back)
    const mode=course==='wrong'?'wrong':course==='all'?'mixed':'single'
    play({mode,subject:courses[course]||'',count:6},back)
  }
  function play(options,back,items=options.lesson?original:bank){
    const round=startRound(items,memory,options),mistakes=[]
    if(!round.total)return back()
    function review(){
      const rows=mistakes.map(({number,card,selected,answer})=>`<article>
        <p class="speech">第${number}题 · ${escape(card.prompt)}</p>
        <p class="med-chosen">你的答案　${escape(selected)}</p>
        <p><b>正确答案</b>　${escape(answer)}</p>
        <p class="note">${escape(card.explanation||'原文未附解析')}</p>
      </article>`).join('')
      panel('medical','BookOpen',`本轮错题 · ${mistakes.length} 题`,`<section class="med-question med-review">
        <div class="foot">${cmd('med-score','ChevronLeft','返回成绩')}${cmd('med-redo','RotateCcw','重做本轮错题',true)}</div>
        ${rows}</section>`,render)
      $('score').onclick=render
      // A retry is ordinary practice, even when the original round was a lesson.
      $('redo').onclick=()=>play({mode:'mixed',count:roundSizes.at(-1)},back,mistakes.map(m=>m.card))
    }
    function render(){
      const card=round.card
      if(!card){
        const line=!options.lesson?`本轮答错 ${round.total-round.hits} 题 · 题库待复习 ${progress(memory,bank).wrong} 题`:
          round.hits===round.total?'毕老师把粉笔递给你。“下一轮，换你来当小老师。”':round.hits>=4?'毕老师点点头。“把讲得通的那几题，讲给同桌听听。”':'毕老师翻到错题那一页。“我们换个角度再看。”'
        const again=eligibleCards(items,memory,options).length>0
        panel('medical','Check',`本轮答对 ${round.hits} / ${round.total}`,`<p class="speech">${line}</p><div class="foot">
          ${cmd('med-done','BookOpen','回题库')}
          ${mistakes.length?cmd('med-review','NotebookPen','本轮错题'):''}
          ${again?cmd('med-again','RotateCcw','再来一轮',true):''}</div>`,back)
        $('done').onclick=back
        if(mistakes.length)$('review').onclick=review
        if(again)$('again').onclick=()=>play(options,back,items)
        return
      }
      const picks=answerOptions(card),last=round.index+1===round.total
      const title=options.lesson?'解剖随堂考':`${yearNames[card.year]} · ${escape(card.subject)}`
      const choice=(option,i)=>{
        const letter=card.year==='original'?'':`<span class="med-letter" aria-hidden="true">${'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[i]||i+1}.</span>`
        return cmd('med-answer-'+i,null,letter+escape(option.text))
      }
      panel('medical','BookOpen',`${title} · ${round.index+1}/${round.total}`,`<section class="med-question">
        <p class="speech">${escape(card.prompt)}</p>
        <div class="medAnswers">${picks.map(choice).join('')}</div>
        <p id="med-feedback" class="note" role="status"></p>
        <div id="med-details" hidden></div>
        <div class="foot">${options.lesson?cmd('med-bank','BookOpen','回题库'):''}${cmd('med-source','NotebookPen','来源')}${cmd('med-next','ChevronRight',last?'查看成绩':'下一题',true)}</div>
      </section>`,back)
      if(options.lesson)$('bank').onclick=back
      const next=$('next'),source=$('source'),details=$('details')
      source.disabled=next.disabled=true
      source.setAttribute('aria-expanded','false');source.setAttribute('aria-controls',details.id)
      source.onclick=()=>{
        details.hidden=!details.hidden;source.setAttribute('aria-expanded',String(!details.hidden))
        if(!details.hidden){details.innerHTML=sourceDetails(card);details.scrollIntoView({block:'nearest'})}
      }
      next.onclick=()=>{if(next.isConnected&&round.next())render()}
      const buttons=picks.map((_,i)=>$('answer-'+i))
      buttons.forEach((button,i)=>button.onclick=()=>{
        if(!button.isConnected)return
        const right=round.answer(picks[i].id)
        if(right===undefined)return
        buttons.forEach((b,k)=>{b.disabled=true;b.classList.toggle('primary',picks[k].id===card.correctId)})
        if(!right)button.classList.add('med-error')
        const answer=picks.find(v=>v.id===card.correctId).text
        if(!right)mistakes.push({number:round.index+1,card,selected:picks[i].text,answer})
        $('feedback').textContent=`${right?'答对了。':'答错了。'}正确答案是${answer}。${card.explanation||'原文未附解析'}`
        source.disabled=next.disabled=false
        $('feedback').scrollIntoView({block:'nearest'})
      })
    }
    render()
  }
  return {open,quiz}
}
