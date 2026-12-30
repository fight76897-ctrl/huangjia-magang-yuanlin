// Cumulative reputation. The courier's existing rank and wallet are independent.
export const titles=['新生','熟面孔','社团常客','马岗通','校园传说']
export const upgradeXP=level=>100+40*(level-1)
export const levels=Array.from({length:20},(_,i)=>({
  level:i+1,xp:100*i+20*i*(i-1),title:titles[Math.floor(i/4)]
}))

export const sources={
  delivery:{label:'外卖配送',base:20,perfect:5},
  race:{label:'环校赛',base:30,win:15},
  trail:{label:'定向越野',base:30,win:15},
  chapter:{label:'主线章节',base:80},
  affinity:{label:'好感升阶',base:40},
  street:{label:'街头互助',base:15},
  party:{label:'好友派对',base:15},
  daily:{label:'每日任务'}
}
export const fullAwards=5,repeatRate=.25
export const chapterCount=6
export const friendshipThresholds=[10,40,80]

// Fixed roster for pre-reputation saves. Reading old relationships must not initialise them.
export const legacyPeople=[
  'lin-zhixia','chen-yuhang','zhou-yuan','su-qing','liang-jiawen','he-yutong',
  'huang-zixuan','xu-xinyi','lu-jingming','fang-xiaotong','prof-chen','prof-li',
  'wang','fang-auntie','lin-clerk','jie','prof-bi','tan-sui','luo-ziyan','ouyang',
  'xiaoqiu','laobai','xu-duoduo','afei'
]

// Stable ids, not row numbers, identify an unlock across future table edits.
export const achievements=[
  ['first-order','外卖配送','第一张小票','送达第一单外卖','delivery',1],
  ['perfect','外卖配送','汤还热着','收到一次五星好评','perfect',1],
  ['ten-orders','外卖配送','熟门熟路','累计送达 10 单外卖','delivery',10],
  ['veteran','外卖配送','马岗外卖王','累计送达 28 单外卖','delivery',28],
  ['finish','校园赛事','越过终点','完成一次环校赛','race',1],
  ['pole','校园赛事','率先冲线','赢得一次环校赛','raceWins',1],
  ['podium','校园赛事','常胜车手','赢得 5 次环校赛','raceWins',5],
  ['compass','校园赛事','带上指北针','完成一次定向越野','trail',1],
  ['pathfinder','校园赛事','抄近路的高手','赢得一次定向越野','trailWins',1],
  ['five-trails','校园赛事','跑遍东西区','完成 5 次定向越野','trail',5],
  ['bookmark','主线订单','红书签','完成第一章','chapter',1],
  ['halftime','主线订单','听到第三段','完成主线前三章','chapter',3],
  ['broadcast','主线订单','最后一张小票','完成全部六章','chapter',6],
  ['hello','校园相遇','叫得出名字','与一人好感达到 10','known',1],
  ['friend','校园相遇','留了个座','与一人好感达到 40','friends',1],
  ['circle','校园相遇','凑一桌','与三人好感达到 40','friends',3],
  ['bestie','校园相遇','有事找我','与一人好感达到 80','close',1],
  ['kindness','校园相遇','搭把手','完成一次街头互助','street',1],
  ['neighbor','校园相遇','路过就帮忙','完成 5 次街头互助','street',5],
  ['guest','好友派对','来开一局','完成一局好友派对','party',1],
  ['three-wins','好友派对','再来一局','赢得 3 局好友派对','partyWins',3],
  ['today','日常足迹','今日事今日毕','完成一次每日任务','daily',1],
  ['week','日常足迹','七天的日记','累计 7 天完成每日任务','dailyDays',7],
  ['garden','日常足迹','从菜园到食堂','送出第一批蔬菜','garden',1],
  ['capsules','日常足迹','写给未来','找齐 8 枚时光胶囊','capsules',8],
  ['dinner','日常足迹','六张合照','收齐饭局相册的 6 张照片','photos',6],
  ['calm','日常足迹','一路平安','完成一次安全驾驶挑战','safe',1],
  ['study','医路成长','窗边的座位','完成一次自习','study',1],
  ['lesson','医路成长','毕老师的粉笔','通过解剖课随堂问答','lesson',1],
  ['legend','医路成长','校园传说','声望达到 20 级','level',levels.length]
].map(([id,group,name,description,metric,target])=>({id,group,name,description,metric,target}))

export function rank(xp){
  for(let i=levels.length-1;i>0;i--)if(xp>=levels[i].xp)return levels[i]
  return levels[0]
}
