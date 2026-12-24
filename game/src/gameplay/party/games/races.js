// Friend races are played on the real campus roads with the ordinary driving
// controls, so this list only says which tracks can be picked and in what.
// The first vehicle listed is the track's own, the one its records count.
const car=['car','小汽车'],scooter=['scooter','小电驴']
const vehicles=(...values)=>[{id:'mode',label:'车',values}]
export const raceGames=[
  {id:'race-avenue',race:'avenue',name:'南方大道赛车',ref:'QQ飞车',brief:'两圈直道和弯道，弯里按住空格漂移攒氮气，N 喷射超车。',options:vehicles(scooter,car)},
  {id:'race-ring',race:'ring',name:'马岗大环线',ref:'QQ飞车',brief:'沿湖一整圈，长弯多，漂移和氮气用得好就能反超。',options:vehicles(car,scooter)},
  {id:'race-dorms',race:'dorms',name:'宿舍区单车赛',ref:'单车竞速',brief:'三圈直角弯，单车没有氮气，全靠走线和刹车点。'}
]
