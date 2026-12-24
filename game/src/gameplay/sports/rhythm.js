// The rules of the dance floor, after QQ炫舞: every bar shows a row of arrows to
// type in order, then 空格 (the beat key) goes down as the ball reaches the
// mark. Red arrows are typed the other way round. Pure logic, no page.
export const DIRS=['left','down','up','right']
const opposite={left:'right',right:'left',up:'down',down:'up'}
// Arrows per bar: medium difficulty, three at first and seven by the end.
export const LENGTHS=[3,3,4,4,4,5,5,5,5,6,6,6,6,7,7,7]
export const WINDOWS={perfect:.065,great:.12,good:.18,bad:.27}
const WORTH={perfect:1.5,great:1.2,good:1,bad:.5,miss:0}

export const wanted=arrow=>arrow.rev?opposite[arrow.d]:arrow.d

// A list of tempos plays each for four bars, speeding up as the song goes.
export function makeChart(rng=Math.random,{bpm=96,lengths=LENGTHS,reverseFrom=8}={}){
  const tempo=[bpm].flat()
  let at=0
  const rounds=lengths.map((n,i)=>{
    const beat=60/tempo[Math.min(tempo.length-1,Math.floor(i/4))]
    const arrows=[]
    for(let k=0;k<n;k++){
      let d=DIRS[Math.floor(rng()*4)]
      // The same arrow twice in a row is easy to miscount: keep it rare.
      if(k&&d===arrows[k-1].d&&rng()<.65)d=DIRS[(DIRS.indexOf(d)+1+Math.floor(rng()*3))%4]
      arrows.push({d,rev:false})
    }
    if(i>=reverseFrom){
      const count=i>=12?2:1
      for(let k=0;k<count;){const j=Math.floor(rng()*n);if(!arrows[j].rev){arrows[j].rev=true;k++}}
    }
    // Four beats to a bar; the mark is the fourth.
    const bar=at
    at+=4*beat
    return {arrows,beat,bar,hit:bar+3*beat}
  })
  return {beat:rounds[0].beat,rounds,end:at}
}

// How many beats have gone by at a moment of the song.
export function beatAt(chart,t){
  if(t<0)return t/chart.beat
  let i=chart.rounds.length-1
  while(i>0&&chart.rounds[i].bar>t)i--
  return i*4+(t-chart.rounds[i].bar)/chart.rounds[i].beat
}

export function judge(error){
  const e=Math.abs(error)
  return e<=WINDOWS.perfect?'perfect':e<=WINDOWS.great?'great':e<=WINDOWS.good?'good':e<=WINDOWS.bad?'bad':null
}

// One dancer's way through a chart. Times are seconds from the first bar.
export function createPlay(chart){
  let index=0,progress=0
  const stats={score:0,combo:0,best:0,hits:0,perfect:0,great:0,good:0,bad:0,miss:0}
  function settle(kind){
    const round=chart.rounds[index]
    if(kind==='perfect'||kind==='great'||kind==='good'){stats.combo++;stats.best=Math.max(stats.best,stats.combo)}
    else stats.combo=0
    stats[kind]++
    if(kind!=='miss')stats.hits++
    const points=Math.round(round.arrows.length*100*WORTH[kind]*(1+Math.min(stats.combo,10)*.05))
    stats.score+=points
    const result={index,kind,points,combo:stats.combo}
    index++;progress=0
    return result
  }
  return {
    stats,
    get index(){return index},
    get progress(){return progress},
    get done(){return index>=chart.rounds.length},
    input(dir){
      const round=chart.rounds[index]
      if(!round||progress>=round.arrows.length)return 'ignored'
      if(wanted(round.arrows[progress])!==dir){progress=0;return 'wrong'}
      progress++
      return progress===round.arrows.length?'ready':'ok'
    },
    // The beat key. An early touch costs nothing; anything near the mark counts.
    beat(t){
      const round=chart.rounds[index]
      if(!round)return null
      const error=t-round.hit
      if(error< -WINDOWS.bad)return 'early'
      const kind=progress===round.arrows.length?judge(error):null
      return settle(kind??'miss')
    },
    // Bars whose moment has passed.
    advance(t){
      const missed=[]
      while(index<chart.rounds.length&&t>chart.rounds[index].hit+WINDOWS.bad)missed.push(settle('miss'))
      return missed
    }
  }
}

export function grade(stats,rounds){
  const ratio=(stats.perfect+stats.great*.85+stats.good*.65+stats.bad*.35)/rounds
  return ratio>=.9?'S':ratio>=.75?'A':ratio>=.55?'B':'C'
}
