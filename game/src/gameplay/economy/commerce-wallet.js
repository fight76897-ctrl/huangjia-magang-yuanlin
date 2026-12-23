import {goods,items,market,seven,available} from '../shopping/commerce-catalog.js'

export const saveKey='smu:commerce:v1'
export const allowance=500
export const methods={cash:'现金',card:'校园卡',bank:'电子支付'}
const valid=n=>Number.isSafeInteger(n)&&n>=0
const list=counts=>goods.filter(p=>counts[p.id]>0)
const stores=[market,seven]
const transfer={withdraw:['bank','cash','取款'],deposit:['cash','bank','存款'],card:['bank','card','校园卡充值']}

function read(){
  // A student's budget. Everything else has to be earned.
  const data={bank:2000,cash:200,card:0,bag:{},carts:{},history:[]}
  let saved
  try{saved=JSON.parse(localStorage.getItem(saveKey))}catch{return data}
  if(!saved||!['bank','cash','card'].every(key=>valid(saved[key])))return data
  for(const key of ['bank','cash','card'])data[key]=saved[key]
  for(const p of goods)if(valid(saved.bag?.[p.id])&&saved.bag[p.id])data.bag[p.id]=saved.bag[p.id]
  for(const store of stores){
    const cart=saved.carts?.[store]
    if(!cart||typeof cart!=='object')continue
    data.carts[store]={}
    for(const p of goods)if(valid(cart[p.id])&&cart[p.id]>0&&cart[p.id]<=99&&available(store,p.section).includes(p))data.carts[store][p.id]=cart[p.id]
  }
  if(Array.isArray(saved.history))data.history=saved.history.filter(row=>row&&valid(row.time)&&valid(row.amount)&&typeof row.label==='string').slice(0,50)
  return data
}

export function wallet(){
  const data=read()
  let persisted=true
  function save(label,amount,income=false){
    if(label){
      data.history.unshift({time:Date.now(),label,amount,...(income&&{in:true})})
      data.history.length=Math.min(50,data.history.length)
    }
    try{localStorage.setItem(saveKey,JSON.stringify(data));persisted=true}catch{persisted=false}
    return ''
  }
  function move(action,n){
    if(action==='refill'){
      // Pocket money only helps out when the wallet is almost empty.
      if(total()>=allowance)return `余额不到 ¥${allowance} 才能领生活费`
      data.bank+=allowance
      return save('领取生活费',allowance,true)
    }
    if(!Object.hasOwn(transfer,action)||!valid(n)||!n)return '请输入正整数金额'
    const [from,to,label]=transfer[action]
    if(data[from]<n)return '可用余额不足'
    if(!valid(data[to]+n))return '金额过大'
    data[from]-=n;data[to]+=n
    return save(label,n)
  }
  const total=()=>data.bank+data.cash+data.card
  function earn(label,n){
    if(!valid(n)||!n||!valid(data.bank+n))return false
    data.bank+=n;save(label,n,true);return true
  }
  // Phone payments use the bank first, then the campus card and the cash.
  function spend(label,n){
    if(!valid(n)||total()<n)return false
    if(!n)return true
    let left=n
    for(const from of ['bank','card','cash']){const part=Math.min(left,data[from]);data[from]-=part;left-=part}
    save(label,n);return true
  }
  function basket(store,take){
    if(!stores.includes(store))return '请选择商店'
    if(take)data.carts[store]??={}
    else delete data.carts[store]
    return save()
  }
  function change(store,id,delta){
    const p=items[id],cart=data.carts[store]
    if(!cart)return '请先拿取购物篮'
    if(!p||!available(store,p.section).includes(p)||!Number.isInteger(delta))return '商品不可用'
    const n=(cart[id]??0)+delta
    if(!valid(n)||n>99)return '每种商品最多可选 99 件'
    if(n)cart[id]=n
    else delete cart[id]
    return save()
  }
  function summary(store){
    const counts=store?data.carts[store]??{}:data.bag,products=list(counts)
    let count=0,total=0
    for(const p of products){count+=counts[p.id];total+=p.price*counts[p.id]}
    return {counts,products,count,total}
  }
  function pay(store,method){
    const {products,counts,total}=summary(store)
    if(!stores.includes(store)||!total)return '购物篮为空'
    if(!Object.hasOwn(methods,method))return '请选择付款方式'
    if(data[method]<total)return methods[method]+'余额不足'
    if(products.some(p=>!valid((data.bag[p.id]??0)+counts[p.id])))return '背包数量已达上限'
    data[method]-=total
    for(const p of products)data.bag[p.id]=(data.bag[p.id]??0)+counts[p.id]
    delete data.carts[store]
    return save(store.slice(2)+' · '+methods[method],total)
  }
  function consume(id){
    if(!data.bag[id]||!['drink','eat'].includes(items[id]?.action))return false
    if(!--data.bag[id])delete data.bag[id]
    save();return true
  }
  function sellHarvest({name,value}){
    if(!valid(value)||!valid(data.cash+value))return false
    data.cash+=value;save('食堂收菜 · '+name,value,true);return true
  }
  return {data,summary,move,total,earn,spend,basket,change,pay,consume,sellHarvest,get persisted(){return persisted}}
}
