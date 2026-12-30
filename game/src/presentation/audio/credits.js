import audio from './audio.json' with {type:'json'}
import special from './special.json' with {type:'json'}

export function audioCredits(panel,back){
  panel('audioCredits','Volume2','声音鸣谢','<section class="audioCredits"></section>',back)
  const root=document.querySelector('.audioCredits')
  for(const [title,items] of [['校园配乐',audio.tracks],['现场与交互音效',audio.sfx],['原有模式',special.tracks.concat(special.sfx)]]){
    const heading=document.createElement('h3');heading.textContent=title;root.append(heading)
    const grouped=new Map()
    for(const item of items){
      const key=item.url??item.author
      if(!grouped.has(key))grouped.set(key,[])
      grouped.get(key).push(item)
    }
    for(const group of grouped.values()){
      const item=group[0],p=document.createElement('p'),a=document.createElement(item.url?'a':'b')
      if(item.url){a.href=item.url;a.target='_blank';a.rel='noreferrer noopener'}
      a.textContent=item.name||item.title
      const who=document.createElement('span')
      who.textContent=(item.credit||item.author)+' · '+(item.url?item.license:'项目原声')
      p.append(a,document.createElement('br'),who)
      if(item.url){
        const terms=document.createElement('a');terms.target='_blank';terms.rel='noreferrer noopener'
        terms.href='https://creativecommons.org/'+(item.license==='CC0'?'publicdomain/zero/1.0/':'licenses/by/4.0/')
        terms.textContent='许可说明';p.append(' · ',terms)
      }
      const files=document.createElement('small');files.textContent=group.map(r=>r.file.split('/').at(-1)).join(' · ')
      p.append(document.createElement('br'),files);root.append(p)
    }
  }
  root.prepend('录音已剪辑、调整音量。')
}
