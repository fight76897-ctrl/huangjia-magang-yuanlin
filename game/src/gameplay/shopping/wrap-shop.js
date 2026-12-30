import {createElement,Check,ChevronRight,ChevronLeft,RotateCcw,Palette,CarFront,Layers,Shapes,CircleDot,Lightbulb,Wrench,LockKeyhole,ArrowLeftRight,Wallet,BadgeCheck} from 'lucide'
import {wrapCatalog,wrapColor} from '../../vehicles/car/wrap-style.js'
import {wrapBay} from '../../world/roads/wrap-bay.js'
import {wrapPreview} from './wrap-preview.js'
import {canService,wrapOrder} from './wrap-order.js'
import './wrap-shop.css'

const tabs=[['preset','车色',Palette],['finish','质感',Layers],['decal','拉花',Shapes],['rim','轮毂',CircleDot],['glow','灯光',Lightbulb],['body','车型',CarFront],['repair','维修',Wrench]]
const messages={funds:'余额不足，未扣款',locked:'声望等级不足',wallet:'存档不可用，未完成改装',refund:'存档失败，请核对钱包',stale:'报价有变化，请重新确认',busy:'当前车辆无法办理',full:'车辆状态良好',space:'车位空间不足，请调整停车位置'}
const icon=i=>createElement(i,{'aria-hidden':'true',width:19,height:19})
const money=n=>'¥'+n.toLocaleString('zh-CN')
const hex=n=>'#'+n.toString(16).padStart(6,'0')
const btn=(text,run,attrs={})=>{
  const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=run
  for(const [k,v] of Object.entries(attrs))b.setAttribute(k,v)
  return b
}
function tool(i,name,fn){const b=btn('',fn,{title:name,'aria-label':name});b.append(icon(i));return b}

export function createWrapShop(kit,now){
  const {state,garage,ui,gear,account}=kit
  function open(){
    if(state.paused||!canService(kit,now()))return
    const own=garage.active.id==='car',order=wrapOrder(kit,now),original={...gear.data.style}
    let draft={...original},tab=own?'preset':'repair',compare=false,review=null,closed=false,viewer
    ui.panel('wrapShop','CarFront',wrapBay.name,`<section id="wrap-shop">
      <section class="ws-stage"><div class="ws-caption"><small></small><strong></strong></div><div class="ws-orbit"></div></section>
      <section class="ws-panel"><div class="ws-account"></div><nav aria-label="改装项目"></nav><div class="ws-options"></div>
      <div class="ws-status" role="status"></div><div class="ws-foot"></div></section></section>`)
    const root=document.querySelector('#wrap-shop'),at=s=>root.querySelector(s)
    const options=at('.ws-options'),nav=at('nav'),footer=at('.ws-foot'),feedback=at('.ws-status')
    function close(){if(closed)return;closed=true;order.cancel();viewer?.dispose()}
    ui.onPanelClose(close)
    try{viewer=wrapPreview(at('.ws-stage'),garage,state.quality)}catch(error){close();ui.close();ui.notice('预览暂不可用');throw error}
    const previous=tool(ChevronLeft,'向左旋转',()=>viewer.orbit(-.45)),next=tool(ChevronRight,'向右旋转',()=>viewer.orbit(.45))
    const compareButton=tool(ArrowLeftRight,'对照原车',()=>{compare=!compare;show()})
    compareButton.hidden=!own
    at('.ws-orbit').append(previous,tool(RotateCcw,'复位视角',viewer.reset),next,compareButton)
    const vehicle=garage.active
    function show(){
      const s=compare?original:draft
      compareButton.setAttribute('aria-pressed',String(compare))
      at('small').textContent=own?(compare?'当前外观':'改装预览'):'车辆维修'
      at('strong').textContent=own?wrapCatalog.body.find(x=>x.id===s.body).name:'借用车辆'
      if(own)viewer.show(s)
      else viewer.show({body:['saloon','mini','suv','coupe','suv','sports'][vehicle.model]??'mini',color:hex(vehicle.color)})
    }
    function status(text=''){feedback.textContent=text}
    function use(changes){draft={...draft,...changes};compare=false;review=null;order.cancel();show();refresh()}
    function choose(key,id){use(key==='preset'?{preset:id,color:null}:{[key]:id})}
    function row(label,note,pressed,run,id,locked=false){
      const b=btn('',run,{'data-id':id,'aria-pressed':String(pressed),class:'ws-row'})
      const title=document.createElement('span'),price=document.createElement('span')
      title.textContent=label;price.textContent=note
      if(locked)price.prepend(icon(LockKeyhole));else if(pressed)price.prepend(icon(Check))
      b.append(title,price);options.append(b);return b
    }
    function colorPicker(key,label,value){
      const line=document.createElement('label');line.className='ws-picker'
      const picker=document.createElement('input');picker.type='color';picker.value=value;picker.setAttribute('aria-label',label)
      const title=document.createElement('span');title.textContent=label
      const code=document.createElement('span');code.textContent=value.toUpperCase()
      const tag=document.createElement('strong');tag.textContent=key==='color'?(gear.data.styleOwned.custom?'已拥有':money(wrapCatalog.color.price)):(gear.data.owned.glow?'已拥有':money(wrapCatalog.glow.price))
      picker.oninput=()=>{
        if(closed||review)return
        draft={...draft,[key]:picker.value};compare=false;code.textContent=picker.value.toUpperCase()
        options.querySelectorAll('[aria-pressed]').forEach(b=>b.setAttribute('aria-pressed','false'))
        show();updateFooter()
      }
      line.append(picker,title,code,tag);options.append(line)
    }
    function drawOptions(){
      options.replaceChildren()
      if(tab==='repair'){
        const q=state.condition?.quote()
        const meter=document.createElement('progress');meter.max=q?q.durability+q.missing:100;meter.value=q?.durability??0
        const label=document.createElement('strong');label.textContent=q?`车辆耐久 ${q.durability} / ${meter.max}`:'维修暂不可用'
        const hint=document.createElement('p');hint.textContent=!q?'':q.cost?`修复 ${q.missing} 点 · ${money(q.cost)}`:'车辆状态良好'
        options.append(label,meter,hint);return
      }
      if(tab==='glow'){
        row(gear.data.owned.glow?'原有渐变灯':'原车灯光','免费',!draft.glow,()=>use({glow:null}),'default')
        const palette=document.createElement('div');palette.className='ws-colors';options.append(palette)
        for(const [i,color] of ['#27ebc0','#ffb436','#ff5395','#4faaff','#926bff','#fff4cf'].entries()){
          const title=['青绿','琥珀','玫红','冰蓝','紫罗兰','暖白'][i]
          const b=btn('',()=>use({glow:color}),{'data-id':color,'aria-label':title,title,'aria-pressed':String(draft.glow===color)})
          b.style.setProperty('--swatch',color);palette.append(b)
        }
        colorPicker('glow','自选灯色',draft.glow??'#27ebc0');return
      }
      if(tab==='preset')colorPicker('color','自选车色',hex(wrapColor(draft)))
      for(const item of wrapCatalog[tab]){
        const selected=draft[tab]===item.id&&(tab!=='preset'||!draft.color)
        const part=order.quote(tab==='preset'?{preset:item.id,color:null}:{[tab]:item.id}).items.find(o=>o.key===tab||o.key===tab+':'+item.id)
        const lock=part?.level>(state.progress?.level??1)
        const note=lock?`声望 ${part.level} 级 · ${money(part.price)}`:part?money(part.price):item.price?'已拥有':'免费'
        const b=row(item.name,note,selected,()=>choose(tab,item.id),item.id,lock)
        if(tab==='preset'){const swatch=document.createElement('i');swatch.style.background=hex(item.color);b.firstChild.prepend(swatch)}
      }
    }
    function updateFooter(){
      status();footer.replaceChildren()
      const repair=tab==='repair',q=repair?state.condition?.quote():order.quote(draft),cost=(repair?q?.cost:q.price)??0
      const back=btn('取消',ui.close,{'data-action':'cancel'}),go=btn(repair?`维修 ${money(cost)}`:cost?`查看明细 ${money(cost)}`:'免费换上',checkout,{'data-action':'review'})
      if(!repair&&q.locked){status(`需声望 ${q.level} 级，当前可预览`);go.disabled=true}
      if(repair&&!cost)go.disabled=true
      if(!repair&&Object.keys(original).every(k=>original[k]===q.style[k])){go.disabled=true;go.textContent='使用中'}
      footer.append(back,go)
    }
    function checkout(){
      if(review||closed||!order.active())return status(messages.busy)
      const repair=tab==='repair';compare=false;show()
      const bill=repair?state.condition?.quote():order.review(draft)
      if(!bill||bill.locked){status(messages.locked);return}
      review=bill;status();nav.hidden=true;options.replaceChildren();options.scrollTop=0;footer.replaceChildren()
      compareButton.hidden=true
      const h=document.createElement('h3');h.textContent=repair?'确认维修':'改装明细';options.append(h)
      const list=repair?[{name:`车辆维修 · ${bill.missing} 点`,price:bill.cost}]:bill.items
      for(const item of list.length?list:[{name:'换上已有外观',price:0}]){
        const line=document.createElement('div'),price=document.createElement('strong');line.className='ws-line';price.textContent=money(item.price);line.append(item.name,price);options.append(line)
      }
      const cost=repair?bill.cost:bill.price
      const pay=btn(cost?`确认支付 ${money(cost)}`:'确认换上',()=>{
        if(closed||bill!==review||pay.disabled)return
        pay.disabled=true;const result=repair?order.repair(bill):order.pay(bill)
        if(result.ok){ui.close();ui.sound?.('cash');ui.notice(repair?'车辆已修好':'车衣已换好');return}
        status(messages[result.reason]??'未完成，请重新确认')
      },{'data-action':'pay'})
      footer.append(btn('返回',backToPreview,{'data-action':'back'}),pay);pay.focus()
    }
    function backToPreview(){review=null;order.cancel();nav.hidden=false;compareButton.hidden=!own;refresh()}
    function refresh(){
      for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.tab===tab))
      drawOptions();updateFooter()
    }
    at('.ws-account').append(icon(BadgeCheck),`声望 ${state.progress?.level??1} 级`,icon(Wallet),money(account.total()))
    for(const [key,label,symbol] of tabs){
      if(!own&&key!=='repair')continue
      const b=btn(label,()=>{if(review)return;tab=key;options.scrollTop=0;refresh()},{'data-tab':key});b.prepend(icon(symbol));nav.append(b)
    }
    root.onkeydown=e=>{if(e.key==='Escape'&&review){e.preventDefault();e.stopPropagation();backToPreview()}}
    show();refresh()
  }
  return {open,prompt:()=>!state.paused&&canService(kit,now())?{label:wrapBay.name,icon:'CarFront',act:open}:null}
}
