// 猜拳: everybody throws at once. Exactly two shapes on the table knock the
// losing side out; one shape or all three is a draw.
const HAND=['✊','✌️','✋'],NAME=['石头','剪刀','布']
// Rock beats scissors, scissors beat paper, paper beats rock.
const beats=(a,b)=>(a+1)%3===b

function host({seats,config,say,name,random}){
  const n=seats.length,duel=n===2
  let alive=new Set(seats.map(s=>s.index)),picks=Array(n).fill(null),shown=null,round=1,wait=0,winner=null
  const score=Array(n).fill(0),out=[],history=Array(n).fill(null)
  function resolve(){
    shown=[...picks];for(const i of alive)history[i]=picks[i]
    const kinds=[...new Set([...alive].map(i=>picks[i]))]
    wait=2.4
    if(kinds.length!==2){say('平局！再来','',{beep:[400,.15,.08,400]});return}
    const win=beats(kinds[0],kinds[1])?kinds[0]:kinds[1]
    const losers=[...alive].filter(i=>picks[i]!==win),winners=[...alive].filter(i=>picks[i]===win)
    say(`${NAME[win]}赢！`,'good',{beep:[784,.22,.1,1175]})
    if(duel){
      const w=winners[0];score[w]++
      if(score[w]>=3)winner=w
    }else{
      for(const i of losers){alive.delete(i);out.push(i)}
      if(alive.size===1)winner=[...alive][0]
    }
  }
  function act(seat,a){
    if(winner!=null||wait>0||!alive.has(seat)||a.k!=='pick'||![0,1,2].includes(a.v)||picks[seat]!=null)return false
    picks[seat]=a.v
    if([...alive].every(i=>picks[i]!=null))resolve()
    return true
  }
  return {
    limit:10,
    delay:()=>.5+random()*1.2,
    pending:()=>wait>0?[]:[...alive].filter(i=>picks[i]==null),
    act,
    tick(dt){
      if(wait<=0||(wait-=dt)>0)return false
      // The last throw has been seen: let the table close the game.
      if(winner!=null)return true
      picks=Array(n).fill(null);shown=null;round++
      return true
    },
    view(seat){
      const reveal=shown!=null
      return {
        round,picks:seats.map(s=>reveal?shown[s.index]:s.index===seat?picks[seat]:picks[s.index]!=null?-1:null),
        reveal,alive:[...alive],winner,duel,score,
        seats:seats.map(s=>({tag:duel?`${score[s.index]} 分`:alive.has(s.index)?'':'出局',turn:!reveal&&alive.has(s.index)&&picks[s.index]==null,out:!alive.has(s.index)})),
        status:reveal?'亮拳！':!alive.has(seat)?'你出局了，看看谁赢':picks[seat]!=null?'等其他人出拳…':duel?`第 ${round} 局 · 先赢 3 局`:`第 ${round} 轮 · 出什么？`
      }
    },
    // Medium: now and then read what a friend threw last time.
    bot(seat){
      const seen=seats.filter(s=>!s.bot&&s.index!==seat&&history[s.index]!=null).map(s=>history[s.index])
      if(seen.length&&random()<.3){const h=seen[Math.floor(random()*seen.length)];return {k:'pick',v:(h+2)%3}}
      return {k:'pick',v:Math.floor(random()*3)}
    },
    auto:()=>({k:'pick',v:Math.floor(random()*3)}),
    over(){
      if(winner==null||wait>0)return null
      const rank=duel?[winner,1-winner]:[winner,...[...out].reverse()]
      return {rank,note:duel?`${score[winner]} : ${score[1-winner]}`:`${name(winner)} 笑到最后`}
    }
  }
}

function screen(ui){
  let revealed=null
  return {
    render(v){
      const row=document.createElement('div');row.className='tb-rps'
      ui.seats.forEach((s,i)=>{
        const box=document.createElement('div')
        box.className=(v.alive.includes(i)?'':'out ')+(v.winner===i?'win':'')
        const hand=document.createElement('span'),p=v.picks[i]
        hand.textContent=p==null?v.alive.includes(i)?'🤔':'💤':p<0?'🤜':HAND[p]
        const who=document.createElement('b');who.textContent=ui.name(i)
        const note=document.createElement('em');note.textContent=v.duel?'●'.repeat(v.score[i])+'○'.repeat(3-v.score[i]):v.alive.includes(i)?'':'出局'
        box.append(hand,who,note);row.append(box)
      })
      ui.center.replaceChildren(row)
      const can=!v.reveal&&v.alive.includes(ui.me)&&v.picks[ui.me]==null
      ui.actions.replaceChildren(...HAND.map((h,k)=>{
        const b=ui.button('',()=>ui.send({k:'pick',v:k}),{disabled:!can})
        b.className='hand';b.append(h)
        const label=document.createElement('small');label.textContent=NAME[k];b.append(label)
        return b
      }))
      ui.hand.replaceChildren()
      if(v.reveal)revealed=v.picks.slice()
      if(can)ui.actions.append(ui.button('提示',()=>{
        const last=revealed?.find((p,i)=>i!==ui.me&&v.alive.includes(i)&&p!=null&&p>=0)
        if(last==null){ui.shout('石头胜剪刀，剪刀胜布，布胜石头');return}
        const choice=(last+2)%3
        ui.actions.children[choice].classList.add('tour-pick')
        ui.shout(`上轮有人出${NAME[last]}，可试${NAME[choice]}`)
      }))
    }
  }
}

export default {
  id:'rps',name:'猜拳',ref:'石头剪刀布',players:4,table:true,
  brief:'石头剪刀布。多人淘汰制，单挑三胜。',
  rules:'大家同时出拳：场上恰好两种手势时，输的一方出局；一种或三种都有算平局。\n单挑时先赢 3 局的一方胜。',
  host,screen
}
