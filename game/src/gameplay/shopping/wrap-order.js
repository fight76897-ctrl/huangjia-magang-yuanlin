import {quoteStyle} from '../../vehicles/car/wrap-style.js'
import {inWrapBay} from '../../world/roads/wrap-bay.js'

export function canService({state:s,garage,rules,mission},time){
  return s.mode==='car'&&garage.active?.mode==='car'&&garage.active.id!=='panzer'&&inWrapBay(s.pos)&&
    Math.abs(s.speed??0)<.35&&!garage.busy?.(time)&&!s.activity&&!s.ride&&!s.tank&&!s.specialRound&&!s.racing&&
    !s.inside&&!s.air&&!s.deck&&!s.aerial&&!s.fall&&!s.wheelOpen&&!s.phoneOpen&&!s.grabbed&&!s.hold&&!rules?.wanted&&!mission?.()
}

// No mutation on selection or quotation. Tickets are single-use and scoped to
// the original driver, vehicle and exact options shown on the confirmation page.
export function wrapOrder(kit,now){
  const {state,account,gear,garage}=kit,vehicle=garage.active
  let issued=null,busy=false
  const active=()=>garage.active===vehicle&&canService(kit,now())
  const rank=()=>state.progress?.level??1
  const quote=draft=>quoteStyle(gear.data,draft,rank())
  function review(draft){
    const bill=quote(draft)
    issued=Object.freeze({...bill,style:Object.freeze(bill.style),items:Object.freeze(bill.items)})
    return issued
  }
  const fail=reason=>({ok:false,reason})
  function pay(ticket){
    if(!ticket||issued!==ticket||busy)return fail('stale')
    issued=null
    if(!active()||vehicle.id!=='car')return fail('busy')
    const bill=quote(ticket.style)
    if(bill.locked)return fail('locked')
    if(bill.price!==ticket.price||JSON.stringify(bill.items)!==JSON.stringify(ticket.items))return fail('stale')
    if(bill.style.body!==gear.data.body&&!garage.fitsBody(bill.style.body,state.pos,-kit.hero.root.rotation.y))return fail('space')
    if(account.persisted===false)return fail('wallet')
    if(bill.price>0&&account.total?.()<bill.price)return fail('funds')
    busy=true
    try{
      if(bill.price&&!account.spend('车衣改装铺 · 外观',bill.price))return fail('funds')
      if(account.persisted===false||!gear.saveStyle(bill.style,rank())){
        if(bill.price&&!account.earn?.('车衣改装铺 · 撤销',bill.price))return fail('refund')
        return fail('wallet')
      }
      return {ok:true,cost:bill.price}
    }finally{busy=false}
  }
  function repair(ticket){
    if(!active()||!ticket||ticket.id!==vehicle.id||!state.condition||busy)return fail('stale')
    busy=true
    try{return state.condition.repair(ticket,account)}finally{busy=false}
  }
  return {quote,review,pay,repair,active,cancel(){issued=null}}
}
