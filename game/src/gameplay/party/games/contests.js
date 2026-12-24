// The events friends can compete in. Each one is the ordinary solo event, played
// by everybody at once on the same seed, with the scores on a shared board.
// bot(rand) is the computer that stands in when nobody else is there: how long
// it takes, and where it has got to at a fraction p of that.

const between=(rand,low,high)=>low+rand()*(high-low)
const whole=(rand,low,high)=>Math.floor(between(rand,low,high+1))

const event=(id,sport,name,ref,brief,rest)=>({id,sport,name,ref,brief,contest:true,players:2,limit:150,...rest})

export const contests=[
  event('pk-curl','gym','哑铃弯举 PK','节奏力量赛','同一套口令和绿区，三组下来谁的分高。连击越长分越多。',{
    limit:180,countdown:true,
    bot(rand){
      const reps=whole(rand,9,13),score=reps*110
      return {secs:between(rand,45,65),at:p=>({score:Math.round(score*p/10)*10,text:`${Math.floor(reps*p)} 次`})}
    }}),
  event('pk-pull','exercise','引体向上 PK','体力耐力赛','45 秒里比次数，摆到中间发力算借力，分更高、更省体力。',{
    countdown:true,
    bot(rand){
      const reps=whole(rand,7,11)
      return {secs:between(rand,24,34),at:p=>{
        const n=Math.floor(reps*p)
        return {score:n*100+Math.floor(n*.6)*30,text:`${n} 次`}
      }}
    }}),
  event('pk-throw','basket','罚球 PK','定点投篮赛','每人 5 球，进球数和准度一起算分。',{
    countdown:true,
    bot(rand){
      const made=whole(rand,1,3)
      return {secs:between(rand,15,22),at:p=>{
        const n=Math.floor(made*p+.4*(p<1))
        return {score:n*125,text:`${n} 中`}
      }}
    }}),
  // The next three count themselves in, so the board starts them at once.
  event('pk-sprint','race','60 米短跑 PK','同场起跑','朋友就在旁边跑道。左右脚交替踩节奏，抢跑加时。',{
    limit:60,lead:3,
    bot(rand){
      const time=between(rand,8.3,9.3)
      return {secs:time,at:p=>p<1
        ?{score:Math.round(600*p**1.15),text:`${Math.round(60*p**1.15)} 米`,distance:60*p**1.15,speed:69*p**.15/time}
        :{score:Math.round(10000-time*100),text:`${time.toFixed(2)} 秒`,distance:60,speed:0}}
    }}),
  event('pk-dragon','dragon','龙舟鼓点 PK','合拍竞赛','同一套鼓点，听左右舷口令划桨，比谁合拍得多。',{
    limit:90,lead:3,
    bot(rand){
      const hits=whole(rand,9,13)
      return {secs:12,at:p=>{
        const n=Math.floor(hits*p)
        return {score:n*100+Math.floor(n*.3)*20,text:`合拍 ${n}`}
      }}
    }}),
  event('pk-swim','clubSwim','景湖游泳 PK','40 米泳赛','左右交替踩节奏划水，气快没了要换气，先到先赢。',{
    limit:90,
    bot(rand){
      const time=between(rand,27.5,33)
      return {secs:time,at:p=>p<1
        ?{score:Math.round(4000*p),text:`${(40*p).toFixed(0)} 米`,distance:40*p,speed:40/time}
        :{score:Math.round(100000-time*100),text:`${time.toFixed(1)} 秒`,distance:40,speed:0}}
    }}),
  event('pk-dance','dance','炫舞斗舞 PK','同曲对跳','同一首歌同一套键位，方向键加空格，比总分。',{
    lead:2.5,
    bot(rand){
      const score=between(rand,7000,11500)
      return {secs:40,at:p=>({score:Math.round(score*p),text:`${Math.round(score*p)} 分`})}
    }})
]
