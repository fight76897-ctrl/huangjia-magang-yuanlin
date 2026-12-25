import assert from 'node:assert/strict'
import {test} from 'node:test'
import {spawnSync} from 'node:child_process'
import {cards,courses,questionBank} from '../../src/gameplay/study/medical-cards.js'
import {drawCards,memoryKey,migrateProgress,orderDependent,progress} from '../../src/gameplay/study/medical-bank.js'
import {phoneQuestions} from '../../src/gameplay/study/phone-questions.js'

const subjects={phys:courses.phys,chem:courses.chem,histology:'组织学与胚胎学',path:courses.path,mechanism:courses.mechanism}
const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/\s|\p{P}/gu,'')

test('Five subjects include both tissue and embryo practice and fit a six-question round',()=>{
  assert.deepEqual(new Set(phoneQuestions.map(q=>q.course)),new Set(Object.keys(subjects)))
  for(const [course,subject] of Object.entries(subjects)){
    const selected=phoneQuestions.filter(q=>q.course===course)
    assert(selected.length>=6&&selected.every(q=>q.subject===subject),subject)
    const round=drawCards(phoneQuestions,new Map(),{mode:'single',subject})
    assert.equal(round.length,6);assert(round.every(q=>selected.includes(q)))
  }
  for(const unit of ['tissue','embryo'])assert(phoneQuestions.filter(q=>q.id.startsWith(`phone-histology-${unit}-`)).length>=5)
})

test('Original questions have a unique shuffle-safe answer and a matching chapter or teaching slide',()=>{
  const references=new Map()
  for(const q of phoneQuestions){
    assert(q.id.startsWith(`phone-${q.course}-`));assert.match(q.id,/^phone-[a-z0-9-]+$/)
    for(const text of [q.question,q.why,q.answer,...q.choices,q.source.title]){
      assert.equal(text,text.trim());assert(text.length>0,q.id)
      assert.doesNotMatch(text,/真题|原题|历年|hmaide|[<>]/i,q.id)
    }
    assert(q.question.endsWith('？')&&q.why.length>=15,q.id)
    assert.equal(q.choices.length,3);assert.equal(new Set(q.choices.map(normalize)).size,3,q.id)
    assert.equal(q.answer,q.choices[0]);assert(![q.question,...q.choices].some(orderDependent),q.id)
    const {title,url}=q.source
    assert.match(title,/^原创练习 · 知识参考 · /)
    if(references.has(url))assert.equal(title,references.get(url))
    references.set(url,title)
    const ref=new URL(url)
    assert.equal(ref.protocol,'https:');assert.equal(ref.search+ref.hash+ref.username+ref.password,'')
    if(ref.hostname==='openstax.org'){
      const [,book,chapter]=title.split('OpenStax · ').at(-1).match(/^(.+?) · (\d+\.\d+ .+)$/)
      const slug=text=>text.toLowerCase().replace(/[. ]/g,'-')
      assert.equal(ref.pathname,`/books/${slug(book)}/pages/${slug(chapter)}`,q.id)
    }else{
      assert.equal(q.course,'path');assert.equal(ref.hostname,'webpath.med.utah.edu')
      assert.match(ref.pathname,/^\/(CINJ|ATH|INFL)HTML\/\1\d{3}\.html$/)
      assert.match(title,/WebPath.*microscopic$/)
    }
  }
  console.log(`${phoneQuestions.length} original questions, ${references.size} references`)
})

test('No duplicate IDs or stems across phone, journal and imported cards',()=>{
  const all=[...questionBank,...phoneQuestions]
  assert.equal(new Set(all.map(memoryKey)).size,all.length)
  // Use the same script conversion as the existing importer without writing its data files.
  const input=JSON.stringify(all.map(q=>q.prompt??q.question))
  const converted=spawnSync('uconv',['-f','utf-8','-t','utf-8','-x','Traditional-Simplified'],{input,encoding:'utf8'})
  assert.equal(converted.status,0,converted.error?.message||converted.stderr)
  const stems=new Map()
  JSON.parse(converted.stdout).forEach((s,i)=>{
    const stem=normalize(s.normalize('NFKC').replace(/^\s*(?:第\s*\d+\s*题|\(\d+\)|\d+[、).:])\s*/,''))
    if(i>=questionBank.length)assert(!stems.has(stem),`${all[i].id} duplicates ${stems.get(stem)}`)
    stems.set(stem,all[i].id)
  })
})

test('Phone mastery and retry keys leave the journal and old progress intact',()=>{
  const memory=new Map([['med:0',1],['med:chem:1',-1],['med:anatomy-pass',true],['exam',1]])
  migrateProgress(memory,cards)
  const before=[...memory],oldStats=progress(memory,questionBank),retry=phoneQuestions[0]
  memory.set(memoryKey(retry),-1);memory.set(memoryKey(phoneQuestions[1]),1)
  assert.deepEqual(drawCards(phoneQuestions,memory,{mode:'wrong'}),[retry])
  assert.deepEqual(progress(memory,phoneQuestions),{total:phoneQuestions.length,mastered:1,wrong:1})
  migrateProgress(memory,cards)
  assert.deepEqual(progress(memory,questionBank),oldStats)
  for(const [key,value] of before)assert.equal(memory.get(key),value)
})
