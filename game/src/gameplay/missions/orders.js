// Rules of the delivery job. No scene, no DOM, so node can test every number.
export const kitchens=[14,24,41]
const doors={dorm:[8,9,11,12,13,15,26,27,28,30,32],study:[2,3,4,5,16,17,18,19,20,21,33,34,39,40],other:[1,7,25,0]}
// name, price in yuan, how it travels
export const dishes=[
  ['番茄牛腩饭',22,'plain'],['白切鸡饭',18,'plain'],['煲仔饭',24,'plain'],['肠粉加蛋',12,'plain'],['扬州炒饭',15,'plain'],['叉烧双拼饭',23,'plain'],
  ['牛腩汤粉',19,'soup'],['云吞面',16,'soup'],['皮蛋瘦肉粥',11,'soup'],['老火例汤套餐',25,'soup'],
  ['冻柠茶两杯',14,'ice'],['双皮奶',10,'ice'],['西瓜汁四杯',28,'ice'],
  ['生日蛋糕',68,'cake']
]
export const kinds={
  plain:{label:'',spill:1,pay:1,time:1},
  soup:{label:'汤水 · 容易洒',spill:1.55,pay:1.2,time:1.05},
  ice:{label:'冰的 · 要快',spill:1,pay:1.25,time:.8},
  cake:{label:'轻拿轻放',spill:2.2,pay:1.7,time:1.2}
}
const people=[['值班护士学姐',1],['赶早八的同学',0],['考研的学长',0],['宿舍长',1],['新生阿俊',0],['实验室师姐',1],['社团干事小美',1],['熬夜改论文的师兄',0],['刚下球场的同学',0],['拄拐杖的同学',1],['值日生',0],['爱睡懒觉的阿文',0]]
const notes=['放门口就好，敲两下。','我在楼下等你，穿拖鞋那个。','麻烦多给一双筷子。','不要香菜！真的不要香菜。','到了喊一声“马岗第一帅”。','手在忙，帮我挂门把上。','慢慢来，注意安全。','快！我五分钟后答辩。']
const thanks=[['凉了，也洒了……下次小心点吧。','这还剩半碗吗？'],['谢谢啊，辛苦了。','收到，麻烦你跑一趟。'],['还是热的！谢谢！','这么快？我刚把手机放下。','五星好评，下次还找你。']]

export const ranks=[[0,'新手骑手'],[3,'熟手骑手'],[8,'金牌骑手'],[16,'校园飞侠'],[28,'马岗外卖王']]
export function rankOf(done){
  for(let i=ranks.length-1;i>=0;i--)if(done>=ranks[i][0])return i
  return -1
}

export const reference=5.6      // metres per second that the clock allows for
export function limitFor(distance,kind='plain'){return Math.round((distance/reference+34)*kinds[kind].time/5)*5}
export function basePay(distance,kind='plain'){return Math.round((11+distance*.034)*kinds[kind].pay)}

const pick=(list,random)=>list[Math.floor(random()*list.length)]
// distance(kitchen, site) in metres along the paths, Infinity when unreachable
export function makeOrders({distance,random=Math.random,count=3,near,surge=1}){
  const list=[],used=new Set()
  for(let tries=0;list.length<count&&tries<60;tries++){
    const group=pick(['dorm','dorm','study','study','other'],random),site=pick(doors[group],random)
    if(used.has(site))continue
    const kitchen=near!=null&&(!list.length||random()<.6)?near:pick(kitchens,random)
    const metres=distance(kitchen,site)
    if(!(metres>90&&metres<1500))continue
    const [dish,price,kind]=pick(dishes,random),[name,female]=pick(people,random)
    used.add(site)
    list.push({id:`${kitchen}-${site}-${dish}`,kitchen,site,dish,price,kind,metres:Math.round(metres),limit:limitFor(metres,kind),
      pay:Math.round(basePay(metres,kind)*surge),surge,customer:{name,female:!!female,look:Math.floor(random()*11)},note:pick(notes,random)})
  }
  return list.sort((a,b)=>a.metres-b.metres)
}

// Damage in points of a hundred. A box and a careful dish change how much of it counts.
export const knocks={person:v=>9+1.5*Math.min(14,v),fall:()=>46,wall:v=>2.4*Math.min(9,v),scrape:()=>2.5}
export function spill(food,type,speed,kind,box=1){
  return Math.max(0,food-knocks[type](speed)*kinds[kind].spill*box)
}
export function settle({pay,limit,kind,price},{seconds,food,green=false,level=0}){
  const left=limit-seconds,late=Math.max(0,-left)
  if(food<=0)return {stars:0,base:0,tip:0,bonus:0,fine:Math.round(price*.6),total:-Math.round(price*.6),reply:0}
  const quality=food>=90?1:food>=60?.85:food>=30?.6:.35
  const base=Math.round(pay*quality*(late?Math.max(.4,1-late/limit):1))
  const tip=food>=60&&left>0?Math.round(pay*.55*Math.min(1,left/limit/.5)*(kind==='ice'?1.2:1)):0
  const bonus=Math.round(base*level*.05)+(green?Math.max(3,Math.round(pay*.2)):0)
  const stars=Math.max(1,Math.min(5,Math.round(5*quality-(late?1.4:0)-(left>0&&left<limit*.12?.4:0))))
  return {stars,base,tip,bonus,fine:0,total:base+tip+bonus,reply:stars>=4?2:stars>=3?1:0}
}
export const replyFor=(level,random=Math.random)=>pick(thanks[level],random)

const key='smu:delivery:1'
const count=n=>Number.isSafeInteger(n)&&n>=0?n:0
export function courier(storage){
  const data={done:0,ruined:0,earned:0,best:0,stars:0,chapter:0,streak:0}
  try{
    storage??=localStorage
    const saved=JSON.parse(storage.getItem(key))
    for(const field in data)data[field]=count(saved?.[field])
  }catch{}
  const save=()=>{try{storage?.setItem(key,JSON.stringify(data))}catch{}}
  return {data,save,
    get level(){return rankOf(data.done)},
    get title(){return ranks[rankOf(data.done)][1]},
    get next(){return ranks[rankOf(data.done)+1]?.[0]??null},
    record(result){
      if(result.stars){
        data.done++;data.stars+=result.stars;data.earned+=Math.max(0,result.total);data.best=Math.max(data.best,result.total)
        data.streak=result.stars>=4?data.streak+1:0
      }else{data.ruined++;data.streak=0}
      save()
    },
    finishChapter(){data.chapter++;save()}}
}
