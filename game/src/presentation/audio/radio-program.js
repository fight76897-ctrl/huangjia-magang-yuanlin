export const stations=[['calm','舒缓','景湖慢调'],['electronic','电子','课间脉冲'],['folk','民谣','榕树来信']]
export const captions={
  dawn:['清晨六点，第一辆单车已经过桥。','早餐窗口刚揭开蒸笼，赶早课的同学别空着肚子。','晨跑团在田径场等最后一位队友。'],
  morning:['图书馆开门了，今天的窗边座位还在。','上课铃前还有几分钟，留给自己慢慢走。','旧书交换角收到一本写满批注的笔记。'],
  noon:['午饭高峰，如意坊门前请给行人让路。','刚收到一张点歌卡：送给午休还在赶报告的同桌。','树荫里空着一条长凳，停一会儿吧。'],
  dusk:['夕阳照到宿舍外墙，晚自习之前来首轻松的。','榕下糖水开档，今天有一碗留给晚归的人。','晚霞把得月桥染成了浅橘色。'],
  night:['夜跑团的灯又亮起来了。','晚安，顺德。最后一首歌送给正在收书包的你。','图书馆的灯陆续熄了，回宿舍的路上慢一点。'],
  rain:['桥面有积水，过弯请提前减速。','正在下雨，伞架上又多了几把透明伞。','雨点在车窗上打拍子，下一首留给你。','今天的户外采访改到长廊，别淋湿了。'],
  fog:['湖面起雾了，记得开灯。','看不清前面时，别急着超车。'],
  story:['今天的留言箱里，有人问起一份没署名的订单。','一张红书签，夹住了谁的夏天？','空带盒上的字，有听众认出来了吗？','有人还记得哨声前的那次出发。','排练室的门关上了，故事还没讲完。','来自得月桥的照片已经送到，等一个回音。','最后一张小票，留给明早的广播。'],
  reputation:['新生朋友，欢迎把这里设为第一站。','又是熟面孔的来信，谢谢你常来。','社团常客，活动室给你留了个位置。','马岗通上线，今天的路况交给你啦。','听众来信：想听校园传说讲一次自己的故事。'],
  station:['这里是景湖慢调，今天把节奏放缓一点。','课间脉冲接管下一段路，节拍再快也别抢行。','榕树来信，听一听木吉他和旧日记。']
}
export function announcement(state,index,sequence){
  const h=state.hour,period=h<6||h>=19?'night':h<8?'dawn':h<11.5?'morning':h<16.5?'noon':'dusk'
  const group=[period,state.raining?'rain':state.fog>.65?'fog':period,'story','reputation','station'][sequence%5]
  const values=captions[group]
  const n=group==='story'?state.memory?.get('unsigned:chapter')??0:group==='reputation'?Math.floor(((state.progress?.level??1)-1)/4):
    group==='station'?index:(Math.floor(sequence/5)+sequence%5)%values.length
  return values[n]??values[0]
}
export function tuning(memory){
  const key='radio:station',off='radio:off',stored=memory.get(key)
  let index=Number.isInteger(stored)&&stations[stored]?stored:0,muted=memory.get(off)===true
  return {get index(){return index},get id(){return muted?'off':stations[index][0]},
    change(direction){
      if(!direction)muted=!muted
      else{index=(index+direction+stations.length)%stations.length;muted=false;memory.set(key,index)}
      memory.set(off,muted)
    }}
}
