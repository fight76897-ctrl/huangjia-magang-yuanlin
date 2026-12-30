import './commerce.css'
import {wallet,methods,allowance} from '../economy/commerce-wallet.js'
import {available,sections,items,bank,market,seven} from './commerce-catalog.js'
import {commerceProps} from './commerce-props.js'
export {commerceDoors} from '../../world/map/places.js'

const money=n=>'¥'+n.toLocaleString('zh-CN')
const verbs={drink:'喝一瓶',eat:'享用',umbrella:'撑伞',read:'翻阅',write:'写笔记',hold:'拿起',wear:'戴上',photo:'拍照'}
const tabs={withdraw:'取款',deposit:'存款',card:'校园卡充值',history:'交易记录'}
const $=id=>document.getElementById(id)
const product=p=>`<span class="cm-name"><i style="background:#${p.color.toString(16).padStart(6,'0')}"></i>${p.name}</span>`

// Call tick after hero.animate, including outdoors. Route commerce points before
// generic guide dialogue. api.eat consumes state.meal, api.photo opens the camera.
// The existing shopDoor, .shop flag and shopkeeper belong to 7-Eleven only.
export function createCommerce({state,panel,cmd,close,api,audio}){
  const account=wallet(),{data}=account,props=commerceProps(state,audio,data.carts)
  const tone=(id='confirm')=>audio.sound(id)
  const on=(id,fn)=>{$(id).onclick=fn}
  const error=text=>{$('cm-status').textContent=text}
  function show(title,body,back,icon='Layers'){
    panel('commerce',icon,title,`<section class="cm">${body}<div role="status" id="cm-status"></div>${account.persisted?'':'<small>浏览器未允许保存，本次变化仅在当前页面有效。</small>'}</section>`,back)
  }
  function balances(){
    return `<div class="cm-balances">${[['bank','银行余额'],['cash','随身现金'],['card','校园卡']].map(([id,name])=>`<div>${name}<b id="cm-${id}">${money(data[id])}</b></div>`).join('')}</div>`
  }
  function atm(p,tab=p.action,message=''){
    const history=tab==='history'
    const body=history?'<div id="cm-log"></div>':`<form id="cm-form">
      <label for="cm-amount">${tabs[tab]}金额（元）</label>
      <input id="cm-amount" inputmode="numeric" autocomplete="off" maxlength="12" placeholder="自定义金额">
      <div class="cm-quick">${[100,200,500,1000].map(n=>`<button type="button" data-amount="${n}">${money(n)}</button>`).join('')}</div>
      <div class="foot">${cmd('cm-submit','Check','确认'+tabs[tab],true)}</div></form>`
    show('中国银行 · 校园自助服务',`<div class="cm-bank">${balances()}<div class="cm-tabs">${Object.entries(tabs).map(([key,name])=>`<button aria-pressed="${key===tab}" data-tab="${key}">${name}</button>`).join('')}</div>${body}
      <div class="cm-row"><small>游戏虚拟货币 · 本地钱包</small>${cmd('cm-refill','Plus','领取生活费 '+money(allowance))}</div></div>`,null,'Building2')
    error(message)
    $('cm-refill').onclick=()=>atm(p,tab,account.move('refill')||'生活费已到账 '+money(allowance))
    document.querySelectorAll('.cm [data-tab]').forEach(b=>b.onclick=()=>{tone();atm(p,b.dataset.tab)})
    if(history){
      const log=$('cm-log')
      if(!data.history.length)log.textContent='暂无交易记录'
      for(const row of data.history){
        const line=document.createElement('div');line.className='cm-row'
        for(const text of [new Date(row.time).toLocaleString('zh-CN'),row.label,(row.in?'+':'')+money(row.amount)]){
          const span=document.createElement('span');span.textContent=text;line.append(span)
        }
        log.append(line)
      }
      return
    }
    const input=$('cm-amount')
    input.oninput=()=>tone()
    for(const b of document.querySelectorAll('.cm [data-amount]'))b.onclick=()=>{
      input.value=b.dataset.amount;tone();error('');input.focus()
    }
    $('cm-form').onsubmit=e=>{
      e.preventDefault()
      const amount=input.value.trim()
      if(!/^\d{1,12}$/.test(amount))return error('请输入正整数金额')
      const issue=account.move(tab,Number(amount))
      if(issue)return error(issue)
      tone('cash')
      if(tab==='card')return atm(p,tab,'校园卡已充值 '+money(Number(amount)))
      close();props.transfer(p,tab,Number(amount))
    }
  }
  function stepper(id,n){
    return `<div class="cm-step"><button title="减少${items[id].name}" data-less="${id}"><i data-i="Minus"></i></button><output>${n}</output><button title="增加${items[id].name}" data-more="${id}"><i data-i="Plus"></i></button></div>`
  }
  function steps(fn){
    for(const button of document.querySelectorAll('.cm-step button'))button.onclick=()=>{
      const {more,less}=button.dataset
      fn(more||less,more?1:-1,button.parentElement.querySelector('output'))
    }
  }
  const totalLine=({count,total})=>`<strong>共 ${count} 件 · ${money(total)}</strong>`
  function shelf(p,message=''){
    const {store,section}=p,products=available(store,section)
    const list=products.map(item=>`<div class="cm-row">${product(item)}<b>${money(item.price)}</b>${stepper(item.id,1)}${cmd('add-'+item.id,'Plus','加入购物篮')}</div>`).join('')
    show(store.slice(2)+' · '+sections[section],list+`<div class="foot">${totalLine(account.summary(store))}${cmd('cm-cart','Layers','购物篮')}${cmd('cm-go','Check','继续逛',true)}</div>`)
    error(message)
    steps((id,delta,out)=>{out.value=Math.max(1,Math.min(99,Number(out.value)+delta))})
    for(const item of products)on('add-'+item.id,e=>{
      const n=Number(e.currentTarget.parentElement.querySelector('output').value)
      const issue=account.change(store,item.id,n)
      if(issue)return error(issue)
      tone();shelf(p,`已加入 ${item.name} × ${n}`)
    })
    on('cm-go',close);on('cm-cart',()=>cart(p))
  }
  function take(p){
    show(p.store.slice(2),`<div class="cm-row"><strong>购物篮</strong>${cmd('cm-take','Plus','拿取购物篮',true)}</div>`)
    on('cm-take',()=>{
      account.basket(p.store,true);props.syncHands();tone()
      if(p.action==='shelf')shelf(p)
      else close()
    })
  }
  function cart(p,back){
    const {store,action}=p,order=account.summary(store),checkout=action==='checkout'
    const lines=order.products.map(item=>{
      const n=order.counts[item.id]
      return `<div class="cm-row">${product(item)}<span>${money(item.price)} / 件</span>${stepper(item.id,n)}<b>${money(n*item.price)}</b><button class="xbtn" title="移除${item.name}" id="del-${item.id}"><i data-i="Trash2"></i></button></div>`
    }).join('')
    const scan=checkout&&order.count
    show(store.slice(2)+' · '+(checkout?'收银台':'购物篮'),(lines||'<p>购物篮为空</p>')+`<div class="foot">${totalLine(order)}${cmd('cm-cancel','Trash2','取消购物')}${cmd('cm-next',scan?'ScanEye':'ChevronRight',scan?'扫码结算':'继续逛',true)}</div>`,back||(action==='shelf'?()=>shelf(p):null))
    function change(id,delta){
      const issue=account.change(store,id,delta)
      if(issue)return error(issue)
      cart(p,back)
    }
    steps(change)
    for(const item of order.products)on('del-'+item.id,()=>change(item.id,-order.counts[item.id]))
    on('cm-cancel',()=>{account.basket(store,false);props.syncHands();close()})
    on('cm-next',scan?()=>pay(p):close)
  }
  function pay(p){
    const order=account.summary(p.store)
    tone('cash')
    show('扫码结算',`<div class="cm-scan"></div><div class="cm-row"><b>${p.store.slice(2)}</b>${totalLine(order)}</div>
      <div class="cm-pay">${Object.entries(methods).map(([key,title])=>cmd('pay-'+key,null,`${title} · ${money(data[key])}`)).join('')}</div><small>电子支付从游戏银行余额扣款</small>`,()=>cart(p),'ScanEye')
    for(const key of Object.keys(methods))on('pay-'+key,()=>{
      const issue=account.pay(p.store,key)
      if(issue)return error(issue)
      props.syncHands();tone('confirm')
      show('已放入背包',`<div class="cm-row"><b>${methods[key]}支付成功</b>${totalLine(order)}</div><div class="foot">${cmd('cm-bag','Layers','打开背包',true)}${cmd('cm-done','Check','完成')}</div>`,null,'Check')
      on('cm-done',close);on('cm-bag',bag)
    })
  }
  function use(p){
    if(p?.kind!=='commerce'||!state.inside?.locations.includes(p))return
    if(p.store===bank)return atm(p)
    if(!data.carts[p.store])return take(p)
    if(p.action==='shelf')return shelf(p)
    cart(p)
  }
  function bag(){
    const {products,counts}=account.summary()
    const stores=[market,seven].filter(s=>data.carts[s])
    const rows=products.map(p=>`<div class="cm-row">${product(p)}<span>× ${counts[p.id]}</span>${cmd('use-'+p.id,null,props.equipped(p)?'收起':verbs[p.action])}</div>`).join('')
    show('随身背包',balances()+stores.map((s,i)=>`<div class="cm-row">${cmd('cart-'+i,'Layers',s.slice(2)+'购物篮')}${totalLine(account.summary(s))}</div>`).join('')+(rows||'<p>背包里还没有商品</p>'))
    stores.forEach((store,i)=>on('cart-'+i,()=>cart({store,action:'basket'},bag)))
    for(const item of products)on('use-'+item.id,()=>{
      if(state.eating||state.seat||state.fall||state.boat||state.activity||state.mode&&state.mode!=='walk')return error('请先结束当前活动')
      if(state.rest&&!(state.rest.point.kind==='seat'&&item.action==='eat'))return error('请先起身')
      if(item.action==='eat'&&state.meal)return error('请先享用已取的餐点')
      if(item.action==='eat'){
        if(!account.consume(item.id))return
        props.putAway();state.meal=item.name;close();api.eat()
      }else if(item.action==='photo'){
        close();requestAnimationFrame(()=>api.photo())
      }else{
        if(item.action==='drink'&&!account.consume(item.id))return
        props.equip(item);close()
      }
    })
  }
  return {account,bag,use,tick:props.tick,sellHarvest:account.sellHarvest}
}
