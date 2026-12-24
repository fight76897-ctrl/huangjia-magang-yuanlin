// Optional local-wallet transfers between two consenting human players.
// An invitation never reserves or deducts coins. Each device owns its wallet.
const amounts=[10,50,100]
export const stakeOption={id:'stake',label:'友谊彩头',values:[[0,'不带彩头'],...amounts.map(n=>[n,`${n} 游戏币`])]}
export const terms=n=>`真人 1 对 1，仅用校园钱包游戏币。输方扣 ${n}，赢方得 ${n}。平局、取消、途中退出或掉线不结算。重赛无彩头。`

function funded(account,amount){
  const balance=account?.total?.()
  return Number.isSafeInteger(balance)&&balance>=amount&&Number.isSafeInteger(balance+amount)&&account.persisted!==false
}

export function createStakes({account,notice,send,friends,selfId}){
  // Only the local invitation handlers can create an agreement. Receiving a
  // lookalike object in a start packet cannot confer permission to debit.
  const issued=new WeakSet(),used=new Set()
  const present=id=>id!==selfId()&&friends().some(p=>p.id===id)
  const available=(peer,o)=>o?.seats===2&&amounts.includes(o.stake)&&present(peer)&&funded(account,o.stake)
  let prompt=null
  function dismiss(){
    if(!prompt)return
    const box=prompt;prompt=null;box.close();box.remove()
  }
  function confirm(game,options,accept){
    const peers=friends(),amount=options.stake
    if(prompt||!peers.length||!amounts.includes(amount)||options.seats!==2)return
    const box=prompt=document.createElement('dialog');box.id='partyStakeConfirm'
    box.setAttribute('aria-labelledby','stakeTitle')
    box.innerHTML=`<h3 id='stakeTitle'></h3><label>约战好友<select name='opponent'></select></label>
      <p></p><small role='status'></small><footer><button type='button'>取消</button><button type='button'></button></footer>`
    const select=box.querySelector('select'),status=box.querySelector('small'),[back,yes]=box.querySelectorAll('button')
    box.querySelector('h3').textContent=`${game.name} · 友谊彩头`
    for(const p of peers)select.add(new Option(p.name,p.id))
    box.querySelector('p').textContent=terms(amount)
    yes.textContent=`同意 ${amount} 游戏币并邀请`
    const refresh=()=>{
      yes.disabled=!available(select.value,options)
      status.textContent=!present(select.value)?'对方已离开房间':!funded(account,amount)?'校园钱包余额不足或暂不可用':`可用余额 ${account.total()} 游戏币`
    }
    select.onchange=refresh;back.onclick=dismiss
    yes.onclick=()=>{
      if(prompt!==box)return
      refresh();if(yes.disabled)return
      const peer=select.value;dismiss();accept(peer)
    }
    box.oncancel=e=>{e.preventDefault();dismiss()}
    box.onkeydown=e=>e.stopPropagation()
    document.body.append(box);refresh();box.showModal();back.focus()
  }
  function agree(peer,sid,game,options,ticket){
    if(!available(peer,options)||typeof sid!=='string'||!sid||typeof ticket!=='string'||!ticket||ticket.length>64)return null
    const agreement=Object.freeze({peer,sid,game:game.id,me:selfId(),amount:options.stake,ticket,options:Object.freeze({...options})})
    issued.add(agreement)
    return agreement
  }
  function open(game,config,agreement){
    const {options,players,sid,authority}=config
    if(!agreement&&(options?.stake??0)===0)return null
    if(!issued.has(agreement))return false
    issued.delete(agreement)
    const {peer,me,amount,ticket}=agreement
    const id=JSON.stringify([me,peer,sid])
    if(used.has(id)||me!==selfId()||me!==config.selfId||sid!==agreement.sid||ticket!==config.ticket||
      game.id!==agreement.game||config.game!==game.id||!available(peer,options)||amount!==options.stake||
      ![me,peer].includes(authority)||!Array.isArray(players)||players.length!==2||
      !players.every(p=>p?.bot===false)||!players.some(p=>p.id===me)||!players.some(p=>p.id===peer))return false
    if((game.options??[]).some(o=>options[o.id]!==agreement.options[o.id]))return false
    if((game.teams||game.teamsFor?.(options))&&!(players[0].team===0&&players[1].team===1))return false
    used.add(id)
    const online=()=>me===selfId()&&present(peer)&&players.every(p=>p.bot===false)
    return settlement({agreement,game,account,send,notice,online})
  }
  return {confirm,dismiss,available,agree,open,get confirming(){return !!prompt}}
}

// Both screens report their own outcome. The winner then acknowledges the
// matching result. Only the loser may spend, and only its receipt may credit.
function settlement({agreement,game,account,send,notice,online}){
  const {peer,sid,ticket,amount}=agreement
  const label=`友谊彩头 · ${game.name}`
  const envelope={t:'stake',sid,ticket,game:game.id,amount}
  let mine=null,theirs=null,status='playing',timer=null,retries=0,info='',sentPayment=false
  let update
  function report(message){info=message;update?.(info)}
  const post=op=>send({...envelope,op,win:mine},peer)!==false
  function stop(message){
    clearInterval(timer);timer=null;status='closed';report(message)
    if(message)notice(message)
    return info
  }
  function cancel(reason='本局彩头取消，未扣游戏币。',tell=true,rejected=false){
    if(status==='closed'||status==='credited')return info
    if(status==='paid'){
      // An acknowledgement can be lost after credit. Do not create a second
      // balance by refunding a sent payment unless the peer rejected it.
      if(sentPayment&&!rejected)return stop(`已付出 ${amount} 游戏币，未收到对方回执。`)
      const ok=account.earn(`${label} · 退回`,amount)
      reason=ok?`彩头未送达，已退回 ${amount} 游戏币。`:'彩头退回失败，请核对校园钱包。'
    }
    stop(reason)
    if(tell&&online())post('cancel')
    return info
  }
  function transmit(){
    if(!online()||++retries>12)return cancel()
    if(status==='ready'&&retries>1&&!post('result'))return cancel()
    const op=status==='paid'?'paid':status==='ready'?'ready':'result'
    if(!post(op))cancel()
    else if(op==='paid')sentPayment=true
  }
  function compare(){
    if(status!=='reported'||theirs===null)return
    if(mine!==-theirs)return cancel('双方结果不一致，彩头未结算。')
    if(mine===1){status='ready';retries=0;transmit()}
  }
  function result(win){
    if(status!=='playing')return info
    if(!online()||![-1,0,1].includes(win))return cancel()
    mine=win
    if(!win)return cancel('平局，彩头不结算。')
    if(!funded(account,amount))return cancel('校园钱包余额不足或不可用，彩头未结算。')
    status='reported';report(`友谊彩头 ${amount} 游戏币，等待双方核对结果。重赛无彩头。`)
    timer=setInterval(transmit,1000)
    transmit();compare()
    return info
  }
  function receive(from,d){
    if(from!==peer||d.t!=='stake'||d.sid!==sid||d.ticket!==ticket||d.game!==game.id||d.amount!==amount)return
    if(status==='closed')return
    if(status==='credited'){
      if(d.op==='paid'&&d.win===-1)post('ack')
      return
    }
    if(!online()||d.op==='cancel'){
      cancel(d.win===0?'平局，彩头不结算。':'本局彩头已取消，未扣游戏币。',false,d.op==='cancel');return
    }
    if(![-1,1].includes(d.win))return
    if(d.op==='result'){
      if(theirs!==null&&d.win!==theirs){cancel('双方结果不一致，彩头未结算。');return}
      theirs=d.win;compare();return
    }
    if(d.win!==theirs||mine!==-theirs)return
    if(d.op==='ready'&&status==='reported'&&mine===-1){
      if(!funded(account,amount)||!account.spend(label,amount)){cancel('余额不足，彩头未结算。');return}
      status='paid';retries=0
      if(account.persisted===false){cancel();return}
      transmit()
    }else if(d.op==='paid'&&status==='ready'&&mine===1){
      if(!account.earn(label,amount)){cancel('钱包无法入账，彩头未结算。');return}
      if(account.persisted===false){account.spend(`${label} · 撤销`,amount);cancel('钱包无法保存，彩头未结算。');return}
      clearInterval(timer);status='credited';report(`友谊彩头已收入 ${amount} 游戏币。`)
      post('ack');notice(info)
    }else if(d.op==='ack'&&status==='paid'&&mine===-1){
      stop(`友谊彩头已付出 ${amount} 游戏币。`)
    }
  }
  return {result,receive,cancel:()=>cancel(),onChange(fn){update=fn;update(info)}}
}
