// 五子棋: five in a row on a 15×15 board, against a friend or the computer.
const N=15
const DIRS=[[1,0],[0,1],[1,1],[1,-1]]
const inside=(x,y)=>x>=0&&y>=0&&x<N&&y<N

// The winning line through cell i, or null.
export function fiveThrough(board,i){
  const who=board[i],x=i%N,y=(i/N)|0
  if(!who)return null
  for(const [dx,dy] of DIRS){
    const line=[i]
    for(const way of [1,-1])for(let k=1;k<N;k++){
      const cx=x+dx*k*way,cy=y+dy*k*way
      if(!inside(cx,cy)||board[cy*N+cx]!==who)break
      line.push(cy*N+cx)
    }
    if(line.length>=5)return line
  }
  return null
}
const PATTERNS=[
  [100000,['11111']],
  [12000,['011110']],
  [1300,['011112','211110','10111','11011','11101']],
  [700,['01110','010110','011010']],
  [80,['001112','211100','010112','211010','011012','210110','10011','11001','10101']],
  [40,['00110','01100','01010','010010']],
  [6,['000112','211000','00100']]
]
// What putting "who" at (x,y) would build.
function worth(board,x,y,who){
  let total=0,strong=0
  for(const [dx,dy] of DIRS){
    let line=''
    for(let k=-4;k<=4;k++){
      const cx=x+dx*k,cy=y+dy*k
      line+=k===0?'1':!inside(cx,cy)?'2':board[cy*N+cx]===0?'0':board[cy*N+cx]===who?'1':'2'
    }
    for(const [score,list] of PATTERNS)if(list.some(p=>line.includes(p))){total+=score;if(score>=700)strong++;break}
  }
  // Two threats at once are nearly a win.
  if(strong>=2)total+=6000
  return total
}
export function choose(board,who,random,careless=0){
  if(!board.some(v=>v))return (N*N-1)/2
  const scored=[]
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    if(board[y*N+x])continue
    let near=false
    for(let dy=-2;dy<=2&&!near;dy++)for(let dx=-2;dx<=2;dx++)if(inside(x+dx,y+dy)&&board[(y+dy)*N+x+dx]){near=true;break}
    if(!near)continue
    const score=worth(board,x,y,who)*1.12+worth(board,x,y,3-who)+random()*8-Math.hypot(x-7,y-7)
    scored.push({i:y*N+x,score})
  }
  scored.sort((a,b)=>b.score-a.score)
  // Medium strength: now and then the second idea, never when it matters.
  const pick=scored.length>1&&scored[0].score<600&&random()<careless?1:0
  return scored[pick]?.i??board.indexOf(0)
}

function host({seats,say,name,random,config}){
  const careless=({easy:.52,normal:.18,hard:.02})[config?.options?.level]??.18
  const board=Array(N*N).fill(0)
  const black=random()<.5?0:1
  let turn=black,last=null,line=null,winner=null,moves=0
  // Sides alternate even when one has an extra player. Teammates take turns.
  const stone=seat=>seat%2===black?1:2
  const players=seats.map(s=>s.index)
  const teams=[0,1].map(side=>players.filter(i=>i%2===side))
  function act(seat,a){
    if(winner!=null||seat!==turn||a.k!=='put'||!Number.isInteger(a.i)||a.i<0||a.i>=N*N||board[a.i])return false
    board[a.i]=stone(seat);last=a.i;moves++
    line=fiveThrough(board,a.i)
    if(line){winner=seat;say(`${name(seat)} 五连！`,'good',{beep:[784,.35,.14,1568]})}
    else if(moves>=N*N)winner=-1
    else{
      const team=teams[1-turn%2]
      turn=team[Math.floor(moves/2)%team.length]
    }
    return true
  }
  return {
    limit:30,
    delay:()=>.6+random()*1,
    pending:()=>[turn],
    act,
    view(seat){
      return {board,black,last,line,turn,moves,
        seats:seats.map(s=>({tag:stone(s.index)===1?'● 黑':'○ 白',turn:s.index===turn})),
        status:winner!=null?winner<0?'和棋':`${name(winner)} 赢了`:turn===seat?`轮到你（${stone(seat)===1?'黑':'白'}棋）`:`${name(turn)} 在想…`}
    },
    bot:seat=>({k:'put',i:choose(board,stone(seat),random,careless)}),
    auto:seat=>({k:'put',i:choose(board,stone(seat),random)}),
    over(){
      if(winner==null)return null
      if(winner<0)return {rank:players,winners:[],note:'棋盘下满，和棋',rewards:players.map(()=>40)}
      const winners=teams[winner%2]
      return {rank:[winner,...winners.filter(i=>i!==winner),...teams[1-winner%2]],winners,
        note:`${stone(winner)===1?'黑':'白'}方胜 · ${moves} 手`,rewards:players.map(i=>winners.includes(i)?120:20)}
    }
  }
}

function screen(ui){
  const canvas=document.createElement('canvas');canvas.className='tb-board';canvas.setAttribute('aria-label','五子棋棋盘')
  let view=null,hover=-1
  const size=()=>Math.round(Math.max(260,Math.min(innerWidth-24,innerHeight-230,560)))
  function paint(){
    if(!view)return
    const s=size(),dpr=Math.min(2,devicePixelRatio||1),g=canvas.getContext('2d')
    if(canvas.width!==s*dpr){canvas.width=canvas.height=s*dpr;canvas.style.width=canvas.style.height=s+'px'}
    g.setTransform(dpr,0,0,dpr,0,0)
    const cell=s/N,at=v=>cell/2+v*cell
    g.fillStyle='#e8b86a';g.fillRect(0,0,s,s)
    g.strokeStyle='#6b4a1f';g.lineWidth=1;g.beginPath()
    for(let k=0;k<N;k++){g.moveTo(at(0),at(k));g.lineTo(at(N-1),at(k));g.moveTo(at(k),at(0));g.lineTo(at(k),at(N-1))}
    g.stroke()
    g.fillStyle='#6b4a1f'
    for(const [x,y] of [[3,3],[11,3],[7,7],[3,11],[11,11]]){g.beginPath();g.arc(at(x),at(y),3,0,7);g.fill()}
    view.board.forEach((v,i)=>{
      if(!v)return
      const x=at(i%N),y=at((i/N)|0),r=cell*.43
      const shade=g.createRadialGradient(x-r*.35,y-r*.35,r*.1,x,y,r)
      shade.addColorStop(0,v===1?'#666':'#fff');shade.addColorStop(1,v===1?'#0c0c0c':'#cfcabd')
      g.fillStyle=shade;g.beginPath();g.arc(x,y,r,0,7);g.fill()
    })
    if(view.last!=null){g.fillStyle='#e8452f';g.beginPath();g.arc(at(view.last%N),at((view.last/N)|0),cell*.12,0,7);g.fill()}
    if(view.line){
      g.strokeStyle='#e8452f';g.lineWidth=4;g.beginPath()
      const sorted=[...view.line].sort((a,b)=>a-b),a=sorted[0],b=sorted[sorted.length-1]
      g.moveTo(at(a%N),at((a/N)|0));g.lineTo(at(b%N),at((b/N)|0));g.stroke()
    }
    if(hover>=0&&view.turn===ui.me&&!view.board[hover]&&!view.line){
      g.strokeStyle='#e8452f';g.lineWidth=2;g.beginPath();g.arc(at(hover%N),at((hover/N)|0),cell*.4,0,7);g.stroke()
    }
  }
  const cellAt=e=>{
    const r=canvas.getBoundingClientRect(),x=Math.floor((e.clientX-r.left)/r.width*N),y=Math.floor((e.clientY-r.top)/r.height*N)
    return inside(x,y)?y*N+x:-1
  }
  canvas.onpointermove=e=>{const i=cellAt(e);if(i!==hover){hover=i;paint()}}
  canvas.onpointerleave=()=>{hover=-1;paint()}
  canvas.onclick=e=>{const i=cellAt(e);if(view&&view.turn===ui.me&&i>=0&&!view.board[i]&&!view.line)ui.send({k:'put',i})}
  window.addEventListener('resize',paint)
  return {
    render(v){
      view=v
      if(!canvas.isConnected)ui.center.replaceChildren(canvas)
      hover=-1
      ui.actions.replaceChildren()
      if(v.turn===ui.me&&!v.line)ui.actions.append(ui.button('提示',()=>{
        hover=choose(v.board,ui.me%2===v.black?1:2,()=>.5)
        paint()
      }))
      paint()
    },
    dispose(){window.removeEventListener('resize',paint)}
  }
}

export default {
  id:'gomoku',name:'五子棋',ref:'连珠五子棋',players:2,table:true,teams:2,
  brief:'两人单挑，三人以上分黑白两队接力落子。',
  rules:'黑白交替落子，同队轮流出手。横、竖、斜先连成 5 个的一方赢。\n每步 30 秒，超时自动落子。',
  host,screen
}
