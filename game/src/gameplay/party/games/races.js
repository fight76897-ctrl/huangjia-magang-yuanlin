// Friend races are played on the real campus roads with the ordinary driving
// controls, so this list only says which tracks can be picked and in what.
// The first vehicle listed is the track's own, the one its records count.
const car=['car','小汽车'],scooter=['scooter','小电驴'],bike=['bike','自行车']
const vehicles=(...values)=>[{id:'mode',label:'车',values}]
export const raceGames=[
  {id:'race-avenue',race:'avenue',name:'图书馆与凌云塔环线',ref:'QQ飞车',brief:'3.09 公里 · 沿清辉路驶向图书馆，经文化广场绕过凌云塔，从虹桥横跨景湖。',options:vehicles(scooter,car,bike)},
  {id:'race-ring',race:'ring',name:'马岗校园外环赛',ref:'QQ飞车',brief:'3.08 公里 · 从北门沿珠江大道出发，绕过体育馆、桃李路和湿地公园，环校一周。',options:vehicles(car,scooter,bike)},
  {id:'race-dorms',race:'dorms',name:'四园书院穿梭赛',ref:'单车竞速',brief:'2.37 公里 · 从如意坊出发，穿过四园书院区，沿运动场和得月桥折返。',options:vehicles(bike,scooter,car)}
]
