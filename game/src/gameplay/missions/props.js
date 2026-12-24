// Things from the phone shop that change how the campus plays.
import {carModels} from '../../vehicles/car/car-models.js'
export const wraps=[['原厂薄荷',null],['樱花粉',0xf2a0b8],['落日橙',0xf07a35],['电光蓝',0x2f7df0],['磨砂黑',0x2a2d35],['香槟金',0xd8b36a]]
export const groups=[['road','上路'],['campus','跟着你的'],['fun','好玩的'],['dorm','宿舍布置']]
export const props=[
  {id:'box',name:'防洒保温箱',price:300,level:1,icon:'Package',text:'送餐颠簸减少四成，汤也不怕。'},
  {id:'horn',name:'大喇叭',price:180,level:0,icon:'Megaphone',text:'驾驶时按 K 或点喇叭，前方同学提早让路。'},
  {id:'spring',name:'弹跳鞋',price:260,level:0,icon:'Rabbit',text:'跳得更高。落地自带弹簧声。'},
  {id:'motor',name:'小电驴竞速电机',price:1500,level:2,icon:'Gauge',text:'小电驴提速 18%，赛事也有效。'},
  {id:'pump',name:'高压水枪',price:680,level:0,icon:'Droplets',text:'水枪大战用。射得更远，一箱水更多。'},
  {id:'trail',name:'彩虹尾迹',price:220,level:0,icon:'Rainbow',text:'骑行和驾驶时留下一道彩虹。'},
  {id:'nitro',name:'氮气瓶',price:45,level:0,icon:'Zap',text:'仅限汽车和电动车比赛。发车后按 N 或点闪电，冲刺三秒。',use:true},
  {id:'balloon',name:'水气球',price:12,level:0,icon:'Droplet',text:'水枪大战里按 Q 投出，溅湿一片。',use:true},
  {id:'firework',name:'手持烟花',price:30,level:0,icon:'Sparkles',text:'室外燃放，晚上最好看。',use:true},
  {id:'cap',name:'路人伪装帽',price:160,level:0,icon:'HatGlasses',text:'被追捕时戴上。保安离你 10 米以上就会跟丢。',use:true},
  {id:'glow',name:'车底氛围灯',price:360,level:1,icon:'Lightbulb',text:'晚上开车骑车，车底一圈彩色灯光，颜色会慢慢变。'},
  {id:'shoes',name:'定向跑鞋',price:480,level:0,icon:'Footprints',group:'campus',text:'步行和跑步快 8%。赢下定向越野可以白得一双。'},
  {id:'torch',name:'强光头灯',price:120,level:0,icon:'Flashlight',group:'campus',text:'天黑后步行自动亮起，照得比保安那支还远。'},
  {id:'duck',name:'小黄鸭',price:520,level:0,icon:'Bird',group:'campus',text:'一只会摇摆走路的鸭子，一直跟在你后面。'},
  {id:'bones',name:'骨架兄',price:880,level:1,icon:'Bone',group:'campus',text:'实验室退役的骨架模型。会走路，会挥手，还会劝你早睡。'},
  {id:'coffee',name:'冰美式',price:14,level:0,icon:'Coffee',group:'fun',text:'喝完一分多钟内步行和跑步快 15%。赶早八专用。',use:true,now:'现在喝'},
  {id:'bubble',name:'泡泡机',price:26,level:0,icon:'WandSparkles',group:'fun',text:'吹二十多秒泡泡，在湖边最好看。',use:true,now:'现在吹'},
  {id:'treat',name:'请全食堂喝奶茶',price:1288,level:2,icon:'PartyPopper',group:'fun',text:'今天全场你买单。大家会记住你的。',use:true,now:'现在请客'},
  {id:'neon',name:'霓虹灯「不挂科」',price:260,level:0,icon:'Lightbulb',group:'dorm',text:'挂在宿舍墙上，粉色的光。期末周请每天拜一拜。'},
  {id:'beanbag',name:'懒人沙发',price:320,level:0,icon:'Sofa',group:'dorm',text:'坐下去容易，站起来要靠毅力。'},
  {id:'lights',name:'星星串灯',price:90,level:0,icon:'Sparkles',group:'dorm',text:'绕着床沿一圈，熄灯以后还有一点光。'},
  {id:'anatomy',name:'人体经络挂图',price:150,level:0,icon:'BookMarked',group:'dorm',text:'贴在书桌边。背不下来的时候，就盯着它发呆。'}
]
export const propById=Object.fromEntries(props.map(p=>[p.id,p]))

const key='smu:gear:1',whole=n=>Number.isSafeInteger(n)&&n>0?Math.min(n,99):0
export function gearStore(storage){
  const data={owned:{},off:{},count:{},wrap:{scooter:0,car:0},wraps:{},bodies:{},body:'mini'}
  try{
    storage??=localStorage
    const saved=JSON.parse(storage.getItem(key))
    for(const p of props){
      if(p.use)data.count[p.id]=whole(saved?.count?.[p.id])
      else{data.owned[p.id]=saved?.owned?.[p.id]===true;data.off[p.id]=saved?.off?.[p.id]===true}
    }
    for(const mode in data.wrap)if(wraps[saved?.wrap?.[mode]])data.wrap[mode]=saved.wrap[mode]
    for(const i in wraps)data.wraps[i]=saved?.wraps?.[i]===true
    for(const m of carModels)data.bodies[m.id]=saved?.bodies?.[m.id]===true
    if(data.bodies[saved?.body])data.body=saved.body
  }catch{}
  const save=()=>{try{storage?.setItem(key,JSON.stringify(data))}catch{}}
  return {data,
    has:id=>!!data.owned[id]&&!data.off[id],
    count:id=>data.count[id]||0,
    add(id,n=1){
      if(propById[id].use)data.count[id]=whole((data.count[id]||0)+n)
      else data.owned[id]=true
      save()
    },
    take(id){if(!data.count[id])return false;data.count[id]--;save();return true},
    toggle(id){data.off[id]=!data.off[id];save()},
    ownWrap(i){data.wraps[i]=true;save()},
    ownBody(id){data.bodies[id]=true;save()},
    useBody(id){data.body=id;save()},
    paint(mode,i){data.wrap[mode]=i;save()}}
}
export const wrapPrice=120
