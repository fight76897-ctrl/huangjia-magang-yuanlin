// Food delivery: fetch at a canteen, carry it across the campus, hand it over.
import * as T from 'three'
import {student} from '../../actors/player/people.js'
import {knockdown} from '../../physics/impact/knockdown.js'
import {ground} from '../../world/map/layout.js'
import {accessible,routeBetween} from '../../world/map/routes.js'
import {sites} from '../../world/map/places.js'
import {routine,stops} from '../../narrative/characters/named-profiles.js'
import {chapters,farewell,heard,nextChapter,photoLine,remember} from '../../narrative/events/unsigned-orders.js'
import {chooseReply,orderCheckpoint,resumeBook} from '../../narrative/events/order-book.js'
import {basePay,courier,dishes,kinds,kitchens,limitFor,makeOrders,replyFor,settle,spill} from './orders.js'

export const siteName=id=>sites[id].name
const clothes=[0xed7446,0x52a1c7,0xf2bc49,0x8f79b8,0x66ae94,0xe58fa0,0xf4efe0,0x4c6d8f]
const lengths=new Map()
function metres(a,b){
  const key=a+'/'+b
  if(!lengths.has(key)){
    const path=routeBetween([sites[a].x,sites[a].z],[sites[b].x,sites[b].z])
    lengths.set(key,path.length?path.slice(1).reduce((s,p,i)=>s+Math.hypot(p[0]-path[i][0],p[1]-path[i][1]),0):Infinity)
  }
  return lengths.get(key)
}
// Beside the door, on ground that a person can reach.
function doorstep(id,out=2.4){
  const {x,z,yaw}=sites[id],s=Math.sin(yaw),c=Math.cos(yaw)
  for(const [d,w] of [[out,1.6],[out,-1.6],[out+1.4,0],[out+2,2.2],[out+2,-2.2],[1.2,0]]){
    const a=x-d*s+w*c,b=z+d*c+w*s
    if(accessible(a,b))return {x:a,z:b}
  }
  return {x,z}
}

export function deliveries(kit){
  const {scene,world,state,named,actors,ui,api}=kit,job=courier(),{memory}=state
  resumeBook(job,memory)
  let board=[],boardAt=-Infinity,customer=null
  const surge=()=>(state.raining?1.35:1)*(state.hour>=21||state.hour<5?1.2:1)
  const surgeText=()=>state.raining?(state.hour>=18||state.hour<5?'雨夜加价':'雨天加价'):state.hour>=21||state.hour<5?'夜宵加价':''
  function nearestKitchen(){
    if(state.inside)return kitchens.includes(state.inside.site.id)?state.inside.site.id:null
    return kitchens.reduce((a,b)=>Math.hypot(sites[a].x-state.pos.x,sites[a].z-state.pos.z)<=Math.hypot(sites[b].x-state.pos.x,sites[b].z-state.pos.z)?a:b)
  }
  function orders(fresh=false){
    const now=performance.now()
    if(fresh||!board.length||now-boardAt>150000){board=makeOrders({distance:metres,near:nearestKitchen(),surge:surge()});boardAt=now}
    return board
  }
  function whereIs(id){
    const person=named.people.find(p=>p.id===id),stop=routine(person.profile,state.hour,state.raining)?.stop
    return stop?{person,stop,name:person.profile.name}:{person,stop:null,name:person.profile.name}
  }
  function hours(c){
    const open=whereIs(c.to).person.profile.day.filter(d=>c.at.includes(d[1])),clock=h=>`${Math.floor(h)}:${String(Math.round(h%1*60)).padStart(2,'0')}`
    const next=open.find(d=>d[0]>state.hour)??open[0]
    return {nextHour:next[0],when:`${clock(next[0])} 之后去${stops[next[1]].label}找`}
  }
  const receives=(order,stop)=>order.at.some(k=>stops[k]===stop)
  function story(){
    const c=nextChapter(job.data.chapter,job.data.done)
    if(!c)return null
    const at=whereIs(c.to),site=at.stop?.site,ready=receives(c,at.stop)
    const distance=at.stop?(site!=null?metres(14,site):roughly(at.stop)):0
    return {...c,...at,story:true,kitchen:14,metres:Math.round(distance),limit:limitFor(distance,c.kind)+25,pay:Math.round(basePay(distance,c.kind)*1.6),ready,...hours(c)}
  }
  function roughly({x,z}){
    const path=routeBetween([sites[14].x,sites[14].z],[x,z])
    return path.length?path.slice(1).reduce((s,p,i)=>s+Math.hypot(p[0]-path[i][0],p[1]-path[i][1]),0):Math.hypot(x-sites[14].x,z-sites[14].z)*1.25
  }

  function spawn(order){
    const spot=doorstep(order.site),look=order.customer.look
    const npc=student(scene,clothes[look%clothes.length],0x345976,false,order.customer.female?look*2+1:look*2)
    npc.root.name='OrderCustomer';npc.root.position.set(spot.x,ground(spot.x,spot.z),spot.z);npc.root.visible=false
    customer={...npc,previous:npc.root.position.clone(),down:false,protectedUntil:0,alert:0,
      knockDown(now,side,strike){
        if(this.down||now<this.protectedUntil)return false
        this.down=true;this.hurt=true
        this.reaction=knockdown(this,world,strike.normal,strike.impactSpeed,side,strike)
        this.protectedUntil=now+this.reaction.duration+.4
        return true
      }}
    actors.push(customer)
  }
  function dismiss(){
    if(!customer)return
    const i=actors.indexOf(customer)
    if(i>=0)actors.splice(i,1)
    customer.root.removeFromParent();customer=null
  }

  function errand({dish,kitchen,site,recipient},quest){
    const item=dishes.find(([name])=>name===dish)
    if(!item||!kitchens.includes(kitchen)||!sites[site]||!quest)return false
    const [,price,kind]=item,distance=metres(kitchen,site)
    if(!Number.isFinite(distance))return false
    return accept({dish,kitchen,site,price,kind,metres:distance,limit:limitFor(distance,kind),pay:basePay(distance,kind),
      customer:{name:recipient,look:2,female:true}},quest)
  }
  function accept(order,quest){
    if(!kit.available('送餐'))return false
    const checkpoint=order.story?orderCheckpoint(memory,order.index):null
    if(checkpoint&&(order.index!==job.data.chapter||checkpoint.phase()===3))return false
    const door=doorstep(order.kitchen,3),label=siteName(order.kitchen)
    let phase='fetch',seconds=0,food=100,motor=false,last=null,warned=false
    const carried=checkpoint?.carry()??quest?.carried
    if(carried){
      phase='carry';seconds=carried.seconds;food=carried.food;motor=carried.motor
      if(checkpoint)order={...order,pay:carried.pay,limit:carried.limit}
      else spawn(order)
      kit.pack(true)
    }else checkpoint?.save(1)
    let savedAt=-1
    function saveCarry(){
      savedAt=Math.ceil(seconds)
      checkpoint?.save(2,{seconds:savedAt,food,motor:+motor,pay:order.pay,limit:order.limit})
      quest?.save(food,savedAt,motor)
    }
    const mission={id:'delivery',icon:'Soup',questId:quest?.id,tap:quest?.tap,title:quest?.title??order.dish,color:0xffb25a,order,
      get goal(){
        if(phase==='fetch')return state.inside?null:door
        if(order.story){
          const {stop,person}=whereIs(order.to)
          if(!receives(order,stop))return null
          if(stop.site==null)return state.inside?null:person.placed&&person.root.visible?person.root.position:stop
          if(state.inside)return state.inside.site.id===stop.site&&state.inside.room===stop.room&&person.root.visible?person.root.position:null
          return sites[stop.site]
        }
        return state.inside?null:customer?.root.position??doorstep(order.site)
      },
      get goalLabel(){
        if(phase==='fetch')return state.inside?'先到室外，再去'+label:'去'+label+'取餐'
        if(order.story){
          const {stop,name}=whereIs(order.to)
          return !receives(order,stop)?`${name}暂时不在 · 日记里可等待`:state.inside&&(state.inside.site.id!==stop.site||state.inside.room!==stop.room)?'要去'+stop.label:`送给${name} · ${stop.label}`
        }
        return state.inside?'先离开建筑':'送到'+siteName(order.site)
      },
      get clock(){return phase==='carry'?order.limit-seconds:null},
      get bar(){return phase==='carry'?{label:food>=90?'餐品完好':food>=60?'洒了一点':food>=30?'洒了不少':'快没了',value:food/100,color:food>=60?'#6fd6b4':food>=30?'#f0b341':'#ec6a4c'}:{label:order.note?`备注：${order.note}`:kinds[order.kind].label,text:true}},
      update(t,dt,speed){
        const {pos}=state
        if(!state.inside){
          if(last&&phase==='carry'){
            // The map can move the courier. The clock charges the ride anyway.
            const jump=Math.hypot(pos.x-last.x,pos.z-last.z)
            if(jump>24){const cost=Math.round(jump/7.2);seconds+=cost;ui.notice(`抄近道省了腿，没省时间，计时加 ${cost} 秒。`)}
          }
          last={x:pos.x,z:pos.z}
        }
        if(phase==='fetch'){
          if(!state.inside&&Math.hypot(pos.x-door.x,pos.z-door.z)<5.2&&speed<6.5){
            phase='carry';kit.pack(true);saveCarry();ui.chime(784);ui.chime(1047)
            if(!order.story)spawn(order)
            kit.call('取餐成功',`${order.dish} · ${order.limit} 秒内送到`)
            if(!memory.get('delivery:hint')){memory.set('delivery:hint');setTimeout(()=>kit.mission()===mission&&ui.notice(kit.touch()?'点右下角的交通工具，骑小电驴更快。撞到人会洒餐。':'按 4 骑小电驴，按住 Shift 加速。撞到人会洒餐。'),2600)}
          }
          return
        }
        seconds+=dt;motor||=state.mode==='scooter'||state.mode==='car'
        if((checkpoint||quest)&&Math.ceil(seconds)!==savedAt)saveCarry()
        if(!warned&&order.limit-seconds<15){warned=true;ui.chime(620,.12,.1);ui.chime(620,.12,.1)}
        if(customer){
          const p=customer.root.position,range=Math.hypot(p.x-pos.x,p.z-pos.z)
          customer.previous.copy(p);customer.root.visible=!state.inside&&range<75
          if(customer.reaction){if(customer.reaction.update(t,dt)){customer.reaction=null;customer.down=false}}
          else if(customer.root.visible){
            customer.root.rotation.y=Math.atan2(p.x-pos.x,p.z-pos.z);customer.animate(t,0,0,false,0);customer.detail(t,range)
          }
        }
      },
      prompt(){
        if(phase!=='carry'||state.speed>5)return null
        const {pos}=state
        if(!order.story){
          if(state.inside||!customer||customer.down)return null
          return Math.hypot(customer.root.position.x-pos.x,customer.root.position.z-pos.z)<4.2?{label:`把${order.dish}交给${order.customer.name}`,icon:'HandHelping',act:()=>hand()}:null
        }
        const {stop,person,name}=whereIs(order.to)
        if(!receives(order,stop))return null
        if(stop.site!=null&&!state.inside){
          const s=sites[stop.site]
          return Math.hypot(s.x-pos.x,s.z-pos.z)<6.5?{label:`送进去 · ${stop.room.replace(/^\dF /,'')}`,icon:'DoorOpen',act:()=>api.enter(s,stop.room)}:null
        }
        if(!person.root.visible||person.down)return null
        const at=person.root.position
        return Math.hypot(at.x-pos.x,at.z-pos.z)<3.6&&Math.abs(at.y-pos.y)<1.2?{label:`把餐交给${name}`,icon:'HandHelping',act:()=>hand()}:null
      },
      damage(type,v){
        if(phase!=='carry')return
        const before=food
        food=spill(food,type,v,order.kind,kit.gear.has('box')?.6:1)
        if(food>0)saveCarry()
        if(before>=60&&food<60)ui.notice('汤汁洒出来了，慢一点骑。')
        if(before>0&&food<=0){
          const loss=Math.round(order.price*.6)
          kit.account.spend('外卖 · 赔餐费',Math.min(loss,kit.account.total()))
          job.record({stars:0,total:-loss});end()
          ui.notice(order.story?`${order.dish}全洒了，赔了 ¥${loss}。陶然轩说可以重做一份。`:`${order.dish}全洒了，赔了 ¥${loss}。`)
        }
      },
      caught(){
        if(phase==='carry'){job.record({stars:0,total:0});ui.notice('外卖也被一起登记了，这单作废。')}
        end()
      },
      cancel(){
        if(phase==='carry'&&!order.story){job.record({stars:0,total:0});ui.notice('这单已经退回食堂，不收费用。')}
        end()
      }}
    function end(delivered=false){
      if(kit.mission()!==mission)return
      checkpoint?.save(0);dismiss();kit.pack(false);kit.clear(mission);boardAt=-Infinity
      if(quest){if(delivered)quest.finish();else quest.cancel()}
    }
    function hand(){
      if(kit.mission()!==mission)return
      if(order.story&&!receives(order,whereIs(order.to).stop))return
      const result=settle(order,{seconds,food,green:!motor,level:job.level})
      const before=job.level;job.record(result)
      if(result.total>0)kit.account.earn(`外卖 · ${order.dish}`,result.total)
      memory.set('delivery:done',job.data.done);memory.set('delivery:earned',job.data.earned)
      state.progress?.award('delivery',{stars:result.stars})
      const hurt=customer?.hurt
      end(true);ui.sound?.('cash')
      const rows=[['配送费',result.base],['小费',result.tip],[motor?'骑手等级加成':'绿色出行加成',result.bonus]].filter(([,v])=>v)
      const receipt=`<div class="mi-stars" aria-label="${result.stars} 星">${'★'.repeat(result.stars)}<i>${'★'.repeat(5-result.stars)}</i></div>
        <table class="mi-bill">${rows.map(([k,v])=>`<tr><td>${k}</td><td>¥${v}</td></tr>`).join('')}<tr><th>到账</th><th>¥${result.total}</th></tr></table>`
      const rise=job.level>before?`<p class="note">升级了：${job.title}，每单多拿 ${job.level*5}%。</p>`:''
      if(order.story){checkpoint.save(3);scene_(order,receipt+rise)}
      else{
        const words=hurt?'你先把我撞倒，再把饭递给我？……饭倒是没凉。':state.tank?'你开坦克来送外卖？我能坐一下吗？':replyFor(result.reply)
        ui.panel('receipt','Soup','已送达',`<p class="speech">${order.customer.name}：“${words}”</p>${receipt}${rise}<div class="foot">${ui.cmd('mi-stop','Check','先逛逛')}${ui.cmd('mi-next','Soup','再接一单',true)}</div>`)
        document.querySelector('#overlay').className='compact'
        document.querySelector('#mi-stop').onclick=ui.close
        document.querySelector('#mi-next').onclick=()=>{ui.close();kit.phone.open('orders')}
        follow()
      }
    }
    kit.begin(mission);kit.phone.close()
    ui.notice(carried?'继续配送 · '+mission.goalLabel:`${order.story?'没有署名的订单':'接单成功'} · 先去${label}取餐`)
    return true
  }

  function scene_(order,receipt=''){
    const {name}=whereIs(order.to),chapter=chapters[order.index]
    const line=([who,text])=>who?`<p class="speech"><b>${who}</b>　${text}</p>`:`<p class="note">${text}</p>`
    const extra=order.to==='luo-ziyan'&&heard(memory,'photo')?line(['',photoLine]):''
    ui.panel('unsigned','PackageOpen',`${name} · ${order.dish}`,`<p class="note mi-slip">备注：${order.note}</p>${chapter.lines.map(line).join('')}${extra}
      <div class="mi-choices">${chapter.choices.map((c,i)=>ui.cmd('mi-choice'+i,'MessageCircle',c.label)).join('')}</div>`)
    chapter.choices.forEach((c,i)=>document.querySelector('#mi-choice'+i).onclick=()=>{
      if(!chooseReply(job,memory,order.index,c))return
      state.progress?.award('chapter',{id:order.index+1})
      ui.panel('unsigned','PackageOpen',`${name} · ${order.dish}`,`<p class="speech"><b>${order.index===5?'':name}</b>　${c.reply}</p>${c.gift?`<p class="note">${c.gift}</p>`:''}${receipt}<div class="foot">${ui.cmd('mi-done','Check','好',true)}</div>`)
      const overlay=document.querySelector('#overlay')
      document.querySelector('#mi-done').onclick=ui.close
      overlay.addEventListener('close',()=>{if(!overlay.open)kit.story.finish(order.index,follow)},{once:true})
    })
  }
  // Messages that the story sends once the player is back on the road.
  function follow(){
    const c=nextChapter(job.data.chapter,job.data.done)
    if(c)kit.tell({from:'没有署名的客人',icon:'PackageOpen',text:`有一份${c.dish}想麻烦你送。收件人写的是${whereIs(c.to).name}。`,action:'orders',label:'看看订单'},'unsigned:'+c.index)
    else if(job.data.chapter>=chapters.length&&!heard(memory,'gift'))kit.tell({...farewell,action:'gift',label:'去陶然轩拿'},'unsigned:gift')
  }
  function gift(){
    if(heard(memory,'gift')||!kit.available('取东西'))return
    const door=doorstep(14,3)
    const mission={id:'gift',icon:'Gift',title:'写着你名字的袋子',color:0xffd27a,get goal(){return state.inside?null:door},
      get goalLabel(){return state.inside?'先到室外':'去陶然轩门口'},bar:{label:'没有署名的客人留给你的',text:true},
      update(t,dt,speed){
        if(state.inside||speed>6||Math.hypot(state.pos.x-door.x,state.pos.z-door.z)>4.5)return
        kit.clear(mission);remember(memory,'gift');kit.gear.add('box');kit.account.earn('没有署名的客人',200);ui.chime(1047)
        ui.panel('unsigned','Gift','写着你名字的袋子',`<p class="speech">一只洗得发白的保温袋，内侧用马克笔写着六个人的名字，最后一行是新添的，是你。</p><p class="note">获得“防洒保温箱”和 ¥200。袋子里还有一张纸条：下次回马岗，换我请你。</p><div class="foot">${ui.cmd('mi-done','Check','收好',true)}</div>`)
        document.querySelector('#mi-done').onclick=ui.close
      },
      cancel(){kit.clear(mission)}}
    kit.begin(mission);kit.phone.close()
  }
  return {job,orders,story,accept,errand,gift,follow,surgeText,siteName,resumeReply:order=>scene_(order)}
}
