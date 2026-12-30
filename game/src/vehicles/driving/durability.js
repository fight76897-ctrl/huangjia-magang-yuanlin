import {driving} from './tuning.js'

const {condition:rule,contacts}=driving
const key=id=>'vehicle:durability:'+id
const valid=id=>typeof id==='string'&&id.length>0&&id.length<100&&id!=='panzer'

// Independent of parking positions and wallets. All writes are numeric, per physical vehicle.
export function createDurability({state,garage,memory=state.memory,account,now=()=>performance.now()/1000}){
  const last=new Map(),issued=new WeakMap(),revision=new Map()
  let paying=false
  function write(id,value){
    memory.set(key(id),value);revision.set(id,(revision.get(id)??0)+1)
  }
  function vehicle(){
    const v=garage.active
    if(state.ride||state.tank||state.specialRound||!valid(v?.id))return null
    if(state.mode!=='car'&&state.mode!=='scooter'||v.mode&&v.mode!==state.mode)return null
    return v.id
  }
  function read(id=vehicle()){
    if(!valid(id))return rule.full
    const saved=memory.get(key(id))
    return Number.isInteger(saved)&&saved>=0&&saved<=rule.full?saved:rule.full
  }
  function hit(kind,normalSpeed,time=now()){
    const id=vehicle()
    if(!id||paying||state.racing||state.activity||state.paused||!Object.hasOwn(contacts,kind))return 0
    const spec=contacts[kind]
    if(!Number.isFinite(normalSpeed)||normalSpeed<=spec.threshold||!Number.isFinite(time))return 0
    if(time-(last.get(id)??-Infinity)<rule.cooldown)return 0
    const before=read(id),loss=Math.min(before,spec.max,Math.ceil((normalSpeed-spec.threshold)*spec.rate))
    if(!loss)return 0
    last.set(id,time);write(id,before-loss)
    return loss
  }
  function quote(id=vehicle()){
    if(!valid(id))return null
    const durability=read(id),missing=rule.full-durability
    const ticket=Object.freeze({id,durability,missing,cost:missing*rule.price})
    issued.set(ticket,revision.get(id)??0);return ticket
  }
  function repair(ticket,wallet=account){
    if(paying||state.racing||state.activity||state.specialRound)return {ok:false,reason:'busy'}
    if(!issued.has(ticket)||issued.get(ticket)!==(revision.get(ticket.id)??0)||ticket.durability!==read(ticket.id))return {ok:false,reason:'stale'}
    if(!ticket.cost)return {ok:false,reason:'full'}
    if(wallet?.persisted===false||typeof wallet?.spend!=='function')return {ok:false,reason:'wallet'}
    if(wallet.total?.()<ticket.cost)return {ok:false,reason:'funds'}
    paying=true
    try{
      if(!wallet.spend('改装店 · 车辆维修',ticket.cost))return {ok:false,reason:'funds'}
      issued.delete(ticket)
      write(ticket.id,rule.full)
      return {ok:true,id:ticket.id,cost:ticket.cost,durability:rule.full}
    }finally{paying=false}
  }
  return {hit,read,quote,repair,get id(){return vehicle()},get durability(){return read()},
    get smoking(){return read()<rule.smokeBelow},get topScale(){return read()<rule.slowBelow?rule.slowFactor:1}}
}
