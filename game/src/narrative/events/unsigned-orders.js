// "Orders without a name": one story told in deliveries. Every chapter goes to
// a person who already lives on the campus, at the place their lines describe (`at`). Flags are kept in the encounter log.
export const chapters=[
  {to:'lin-zhixia',at:['stacks'],after:1,dish:'双皮奶',kind:'ice',price:10,
    note:'靠窗那位。红色书签那一页先放一放，吃完再看。不用说是谁点的。',
    lines:[['林知夏','我没点外卖呀……收件人写的真是我？'],['','她看了一眼备注，把红色书签往书里推了推。'],['林知夏','红色是我还没弄懂的。这件事，我只跟一个人说过。']],
    choices:[
      {label:'备注写着，不让说',reply:'那我先替她保密。你也替我记着，要是还有下一单，帮我问一句，她吃饭了没有。',flag:'keep'},
      {label:'我也想知道是谁',reply:'去年在广播站帮忙的师姐，也爱点双皮奶……不过她六月就毕业了。',flag:'clue1'}]},
  {to:'wang',at:['gate'],after:3,dish:'老火例汤',kind:'soup',price:12,
    note:'那年夜里，多谢您把门多留了五分钟。天凉，趁热喝。',
    lines:[['王叔','哟，有人给我点汤？我在这儿站了这么多年，头一回。'],['','他把保温盖拧开一条缝，热气扑了一脸。'],['王叔','前年冬天，有个背录音机的女仔赶着关门前跑回来，鞋都跑掉一只。我就多等了五分钟。']],
    choices:[
      {label:'她叫什么名字？',reply:'没问。她说要赶回去剪片子，明早七点就播。那天早上，我把收音机开得特别大声。',flag:'clue2'},
      {label:'我帮您把汤倒出来',reply:'路上骑慢点。以后在门口看见你，我先喊一声，登记的事，尽量快些办。',flag:'favor',gift:'王叔记下了你的人情，禁驾时间从 30 秒减到 15 秒。'}]},
  {to:'chen-yuhang',at:['court','arena'],after:5,dish:'牛腩饭加运动饮料',kind:'plain',price:26,
    note:'罚球之前，先拍两下。赢了输了，都要吃饭。',
    lines:[['陈宇航','谁啊，连我罚球拍两下都知道？'],['陈宇航','这习惯是大一的时候，场边一个录赛事解说的师姐教的。我一紧张就砸篮板，她说，你听，球落地那两声多稳。']],
    choices:[
      {label:'她录的解说还在吗？',reply:'应该在广播站。阿洛说过，那盘带子谁都不许碰。',flag:'clue3'},
      {label:'今天打算投几个？',reply:'投到把这盒饭挣回来为止！下午两点来综合馆主球场，咱俩单挑一局。',flag:'play'}]},
  {to:'xu-xinyi',at:['studio'],after:7,dish:'凉茶四杯',kind:'soup',price:20,
    note:'第三个八拍，抬头。镜子里有人在看你们。',
    lines:[['许欣怡','第三个八拍……我们的旧片头，就是在第三个八拍换的鼓点！'],['','她把凉茶分给镜子前的三个人，自己那杯一直没喝。'],['许欣怡','剪那段音乐的是广播站的师姐。毕业那天她没来合影，说要赶车。']],
    choices:[
      {label:'有她的照片吗？',reply:'没有。谭穗说不定拍到过，她什么都拍。',flag:'clue4'},
      {label:'那我替她看一遍',reply:'好，你就站这儿。五、六、七、八！……你看，到这一拍，大家都抬头了。',flag:'watch'}]},
  {to:'tan-sui',at:['bridge','library','snacks'],after:9,dish:'云吞面',kind:'soup',price:16,
    note:'镜头先放下。第一口热气，留给自己。',
    lines:[['谭穗','这是我说过的话！我说腾出两只手，才好拍到第一口热气。她笑我，说热气是拿来吃的。'],['','她往回翻相机。去年六月的桥头，有个人背对镜头，耳机挂在脖子上，手里提着一袋双皮奶。']],
    choices:[
      {label:'她是骆子言的师姐',reply:'那最后一单，应该是给阿洛的。你送的时候慢一点，他要是不说话，你就陪他站一会儿。',flag:'clue5'},
      {label:'这张能带给他看吗？',reply:'你带去吧。跟他说，这是大家散场以后，我又按的那一下。',flag:'photo'}]},
  {to:'luo-ziyan',at:['voice'],after:11,dish:'双皮奶两碗',kind:'ice',price:20,
    note:'一碗给阿洛，一碗替我吃。录音笔在袋子底下，听不听，随他。',
    lines:[['骆子言','两碗？我就一个人。'],['','他翻到袋子底下那支旧录音笔，手停了好几秒。'],['骆子言','……喂，阿洛，听唔听到？她每次试音都是这一句。']],
    choices:[
      {label:'现在就放给他听',flag:'listen',reply:'先是推门那一声“吱”，然后是她的声音：“我在新地方上班啦，这边食堂不好吃。你们替我，把马岗的味道都吃一遍。”骆子言把中间的停顿全留着，一秒也没剪。'},
      {label:'先吃，凉了不好吃',flag:'later',reply:'“她以前也是这么催我的。”他把录音笔放进口袋，先挖了一大勺。第二天早上的片头里，多了一声推门的“吱”。'}]}
]
export const photoLine='你把谭穗的照片放在桌上。他看了很久，说，原来那天她是从这条路走的。'
export const farewell={from:'没有署名的客人',icon:'PackageOpen',
  text:'谢谢你跑了六趟。最后一袋放在陶然轩门口，写的是你的名字。袋子留着用吧，我以前就是用它给大家带夜宵的。'}

const key=flag=>'unsigned:'+flag
export const heard=(memory,flag)=>!!memory.get(key(flag))
export const remember=(memory,flag)=>memory.set(key(flag))
// The next open chapter, or null while the player has more ordinary orders to run.
export function nextChapter(chapter,done){
  const c=chapters[chapter]
  return c&&done>=c.after?{...c,index:chapter}:null
}
export function journalLine(chapter){
  if(!chapter)return ''
  const names=['林知夏','王叔','陈宇航','许欣怡','谭穗','骆子言'].slice(0,chapter)
  return chapter<chapters.length?`替一位不留名的客人，给${names.join('、')}送过东西。`:
    '六单都送完了。骆子言说，那支录音笔他会一直留着。'
}
