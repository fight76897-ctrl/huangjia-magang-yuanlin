import {ArrowRight,BookOpenCheck,Bone,Check,CircleCheck,CircleX,Dna,ExternalLink,FlaskConical,HeartPulse,Microscope,Play,RotateCcw,X} from 'lucide'
import {cards,questionBank} from '../../gameplay/study/medical-cards.js'
import {answerOptions,eligibleCards,memoryKey,migrateProgress,progress,roundSizes,startRound} from '../../gameplay/study/medical-bank.js'
import {phoneQuestions} from '../../gameplay/study/phone-questions.js'
import {el,glyph} from './phone.js'
import './medical-app.css'

// Adapt only the phone supplement. Imported options keep their original IDs and order rules.
const bank=questionBank.concat(phoneQuestions.map(q=>({...q,prompt:q.question,explanation:q.why,
  options:q.choices.map((text,i)=>({id:'ABC'[i],text})),correctId:'ABC'[q.choices.indexOf(q.answer)]})))
const courses={phys:HeartPulse,chem:FlaskConical,histology:Microscope,path:Dna,mechanism:BookOpenCheck,anatomy:Bone}
const names=[...new Set([...phoneQuestions,...questionBank].map(q=>q.subject))]
const subjects=names.map((subject,index)=>{
  const items=bank.filter(q=>q.subject===subject),id=items.find(q=>q.course)?.course??`extra-${index}`
  return {subject,items,id,icon:courses[id]??BookOpenCheck}
})
const modes=[['single','单科'],['mixed','混合'],['wrong','错题']]
const button=(id,onclick,...children)=>el('button',{id,type:'button',onclick},...children)
const status=(text,n)=>el('div',{},el('strong',{text:n}),el('small',{text}))
const bar=(value,max)=>el('progress',{value,max,'aria-label':`${value} / ${max}`})

function references(card){
  const box=el('div',{class:'pm-sources'})
  if(card.year==='original')box.append(el('span',{text:`校园日记 · 原版题库 · ${card.subject}`}))
  for(const ref of [card.source,...(card.otherSources??[])].filter(Boolean)){
    const href=ref.url??ref.urlOrAttachment
    const title=[ref.account,ref.title,ref.date,ref.locator].filter(Boolean).join(' · ')
    if(/^https:\/\//.test(href))box.append(el('a',{href,target:'_blank',rel:'noopener noreferrer'},el('span',{text:title}),glyph(ExternalLink)))
    else box.append(el('span',{text:[title,href].filter(Boolean).join(' · ')}))
  }
  return box
}

export function medicalApp(memory){
  migrateProgress(memory,cards)
  const filters={mode:'mixed',count:6,subject:''}
  return ctx=>{
    const close=el('button',{id:'pm-close',class:'ph-back',title:'收起手机','aria-label':'收起手机',onclick:ctx.close},glyph(X))
    const show=(node,back)=>ctx.page('医学题库',node,{back,action:close})
    const home=()=>ctx.again()
    const stats=progress(memory,bank)
    const summary=el('div',{id:'pm-stats'},status('全部题目',stats.total),status('已掌握',stats.mastered),status('待复习',stats.wrong))
    const start=button('pm-start',()=>play(bank,{...filters}))
    const counter=el('small',{id:'pm-count',role:'status'})
    const deck=el('section',{class:'pm-deck'},summary)
    function segment(label,items,key,change){
      return el('div',{class:'pm-segment',role:'group','aria-label':label},items.map(([value,name])=>
        el('button',{'data-key':key,'data-value':value,onclick:()=>{change(value);refresh()}},name)))
    }
    const mode=segment('练习模式',modes,'mode',value=>{
      filters.mode=value;filters.subject=value==='single'?filters.subject||names[0]:''
    })
    const count=segment('每轮题数',roundSizes.map(n=>[n,n+' 题']),'count',n=>{filters.count=n})
    const rows=subjects.map(({subject,items,id,icon})=>{
      const {mastered,total,wrong}=progress(memory,items)
      return el('button',{'data-course':id,'data-subject':subject,onclick:()=>{
        if(filters.mode==='wrong')filters.subject=filters.subject===subject?'':subject
        else{filters.mode='single';filters.subject=subject}
        refresh()
      }},glyph(icon),el('span',{text:subject}),el('small',{class:'pm-wrong',text:wrong?`${wrong} 错`:''}),
      el('span',{class:'pm-progress'},`${mastered} / ${total}`,bar(mastered,total)),glyph(Check,'pm-check'))
    })
    deck.append(mode,el('div',{class:'pm-subjects'},rows),count,counter,start)
    function refresh(){
      for(const b of deck.querySelectorAll('[data-key]'))b.setAttribute('aria-pressed',String(b.dataset.value===String(filters[b.dataset.key])))
      for(const b of rows)b.setAttribute('aria-pressed',String(filters.subject===b.dataset.subject))
      const total=eligibleCards(bank,memory,filters).length,n=Math.min(filters.count,total)
      counter.textContent=total?`${filters.subject||'全部科目'} · 可练 ${total} 题`:`${filters.subject||'全部科目'}暂无错题`
      start.disabled=!n;start.replaceChildren(glyph(Play),n?`开始练习 · ${n} 题`:'暂无错题')
    }
    refresh();show(deck)

    function play(items,options){
      const round=startRound(items,memory,options),mistakes=[]
      if(!round.total)return home()
      function render(){
        const card=round.card
        if(!card){
          const score=el('section',{class:'pm-score'},glyph(BookOpenCheck),el('h3',{text:'本轮完成'}),
            el('strong',{id:'pm-score',text:`${round.hits} / ${round.total}`}),
            el('p',{text:`答对 ${round.hits} 题 · 答错 ${mistakes.length} 题`}))
          if(mistakes.length)score.append(button('pm-redo',()=>play(mistakes,{mode:'mixed',count:24}),glyph(RotateCcw),'重做本轮错题'))
          if(eligibleCards(bank,memory,filters).length)score.append(button('pm-again',()=>play(bank,{...filters}),'再来一轮',glyph(ArrowRight)))
          score.append(button('pm-done',home,'回题库'))
          show(score,home);return
        }
        const choices=answerOptions(card),last=round.index+1===round.total
        const previous=memory.get(memoryKey(card)),label=card.year==='original'?'原版题目':card.id.startsWith('phone-')?'原创练习':'收录题目'
        const meta=el('div',{class:'pm-meta'},el('b',{text:card.subject}),el('span',{text:previous===-1?'错题重练':label}),
          el('span',{id:'pm-index',text:`${round.index+1} / ${round.total}`}))
        const feedback=el('div',{id:'pm-feedback',role:'status',hidden:true})
        const next=button('pm-next',()=>{if(next.isConnected&&round.next())render()},last?'查看成绩':'下一题',glyph(ArrowRight))
        next.hidden=true
        const buttons=choices.map(({id,text},i)=>el('button',{class:'pm-answer','data-option':id,onclick:()=>answer(i)},
          el('b',{'aria-hidden':'true',text:String.fromCharCode(65+i)}),el('span',{text})))
        const body=el('section',{class:'pm-quiz','data-question':card.id},meta,bar(round.index+1,round.total),
          el('h3',{id:'pm-question',text:card.prompt}),el('div',{class:'pm-answers'},buttons),feedback,next)
        show(body,home)
        function answer(i){
          if(!body.isConnected)return
          const right=round.answer(choices[i].id)
          if(right===undefined)return
          if(!right)mistakes.push(card)
          const correct=choices.findIndex(o=>o.id===card.correctId)
          buttons.forEach((b,j)=>{
            b.disabled=true
            if(j===correct||i===j){
              b.classList.add(j===correct?'correct':'incorrect')
              b.append(glyph(j===correct?CircleCheck:CircleX))
            }
          })
          feedback.append(el('b',{text:right?'回答正确':`正确答案 · ${choices[correct].text}`}),
            el('p',{text:card.explanation||'原文未附解析'}),references(card))
          feedback.hidden=next.hidden=false
          const scroller=body.parentElement
          const panel=scroller.getBoundingClientRect(),notes=feedback.getBoundingClientRect()
          const bottom=Math.max(notes.bottom,next.getBoundingClientRect().bottom)
          if(bottom>panel.bottom-8){
            scroller.scrollTop+=Math.min(notes.top-panel.top-8,bottom-panel.bottom+8)
          }
          next.focus({preventScroll:true})
        }
      }
      render()
    }
  }
}
