// The positions are points of interest, never extra collision geometry.
const dorm=[
  ['rest','休息一小时并存档','Moon',-1.48,1.72],
  ['outfit','打开衣柜','PersonStanding',1.94,-2.32],
  ['tasks','查看当前任务','NotebookPen',-1.52,-1.45]
]
const rooms=new Map([
  ['24:二楼小吃街',[
    ['menu','看看今日餐牌','Utensils',0,-4.28],['drink','点杯柠檬茶','Soup',5.46,-4.28],['dinner','翻开饭局相册','Images',1.86,2.03]
  ]],
  ['1:自习室',[
    ['bookmark','翻看红色书签','BookOpen',-6.1,4.2],['study','挑一个座位','GraduationCap',0,4.65],['notes','翻开医学题库','NotebookPen',3.42,1.1]
  ]],
  ['20:2F 局解实验室',[
    ['atlas','查阅图谱索引','BookOpen',-2.45,3.98],['bones','观察骨骼','ScanEye',3.03,7.24],['review','翻开复习卡','NotebookPen',-2.45,-.86]
  ]]
])

export function roomActivities({site,room,interactions}){
  const actions=site.type==='dorm'&&room.endsWith(' 宿舍')?dorm:rooms.get(`${site.id}:${room}`)
  for(const [id,label,icon,x,z] of actions??[])interactions.push({id,label,icon,x,z})
}
