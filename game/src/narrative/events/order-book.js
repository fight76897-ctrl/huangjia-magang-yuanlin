import {chapters,heard,remember} from './unsigned-orders.js'

const notes={
  keep:'林知夏想知道，替她点餐的人吃饭了没有。',clue1:'六月毕业的广播站师姐也爱吃双皮奶。',
  favor:'王叔记住了这一碗热汤。',clue2:'关门前跑回来的女孩，赶着剪早上七点的节目。',
  play:'陈宇航约你下午两点到综合馆。',clue3:'那盘旧解说带一直由阿洛保管。',
  watch:'第三个八拍，舞社所有人都抬起了头。',clue4:'师姐没赶上合照，谭穗可能拍到了她。',
  photo:'谭穗把散场后的那张照片交给了你。',clue5:'最后一位收件人是骆子言。',
  listen:'阿洛放完了那段录音，连停顿也留着。',later:'阿洛收起录音笔，先吃了第一口双皮奶。'
}
export const endings=[
  ['明早再听','第二天七点，广播里响起推门声。接着是一声瓷勺碰碗的轻响。你听见阿洛说：“师姐，趁热吃。”'],
  ['六人合播','翻书、开门、两下篮球、舞鞋落地、快门、试音。六个人把声音交给阿洛。第七轨没有人说话，留给了那位赶车的师姐。'],
  ['一人耳机','阿洛把一只耳机递过来。你没接。他明白了，坐在窗边，把那段停顿从头听到尾。']
]
export function outcome(memory){
  if(heard(memory,'later'))return endings[0]
  if(!heard(memory,'listen'))return null
  return endings[[1,2,3,4,5].filter(i=>heard(memory,'clue'+i)).length>=3?1:2]
}
export function clues(memory,completed=memory.get('unsigned:chapter')||0){
  // The safe-driving award also grants favor. Only a completed order can be a diary entry.
  return chapters.slice(0,completed).flatMap(c=>{
    const reply=c.choices.find(o=>heard(memory,o.flag))
    return reply?[notes[reply.flag]]:[]
  })
}
// Older saves kept the chapter in both the courier book and the encounter log.
export function resumeBook(job,memory){
  const n=memory.get('unsigned:chapter')
  if(Number.isInteger(n)&&n<=chapters.length&&n>job.data.chapter){
    job.data.chapter=n
    job.save()
  }
}
export function chooseReply(job,memory,index,choice){
  if(job.data.chapter!==index||!chapters[index]?.choices.includes(choice))return false
  remember(memory,choice.flag);job.finishChapter();memory.set('unsigned:chapter',job.data.chapter)
  memory.set('order:phase',0)
  return true
}

// No scene, string, NPC reference or live timer is serialized into the encounter log.
export function orderCheckpoint(memory,index){
  const read=(key,def=0)=>{
    const n=memory.get('order:'+key)
    return Number.isFinite(n)&&n>=0?n:def
  }
  const phase=()=>read('index',-1)===index&&[1,2,3].includes(read('phase'))?read('phase'):0
  return {phase,
    save(stage,values={}){
      memory.set('order:index',index)
      for(const [key,value] of Object.entries(values))if(Number.isFinite(value))memory.set('order:'+key,value)
      memory.set('order:phase',stage)
    },
    carry(){
      return phase()===2?{seconds:read('seconds'),food:Math.min(100,read('food',100)),motor:!!read('motor'),
        pay:read('pay'),limit:read('limit')}:null
    }
  }
}
