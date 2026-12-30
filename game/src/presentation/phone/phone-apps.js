// What the apps on the player's phone show. The rules live in gameplay/missions.
import {MessageCircle,MessagesSquare,Soup,Trophy,CalendarDays,ShoppingBag,Wallet,BookMarked,BookOpenCheck,Map as MapIcon,NotebookPen,Camera,Backpack,CloudSun,PackageOpen,Droplets,Gift,CloudRain,Radar,
  Gamepad2,PartyPopper,ShieldCheck,MousePointerClick,Megaphone,Package,Rabbit,Gauge,Rainbow,Zap,Droplet,Sparkles,HatGlasses,Bike,Scooter,CarFront,Bell,Shirt,Play,Compass,Lightbulb,Footprints,Flashlight,Bird,Bone,Coffee,WandSparkles,Sofa} from 'lucide'
import {el,glyph} from './phone.js'
import {manual} from './manual.js'
import {medicalApp} from './medical-app.js'
import {props,groups,wraps,wrapPrice} from '../../gameplay/missions/props.js'
import {carModels} from '../../vehicles/car/car-models.js'
import {ranks,kinds} from '../../gameplay/missions/orders.js'
import {races,clockText,vehicleName} from '../../gameplay/missions/race.js'
import {courses as trails} from '../../gameplay/missions/orienteering.js'
import {eventList} from '../../gameplay/missions/events.js'
import {campusMaps} from '../../gameplay/party/games/campus-maps.js'

const icons={MessageCircle,Soup,Trophy,PackageOpen,Droplets,Gift,CloudRain,Radar,PartyPopper,ShieldCheck,MousePointerClick,Megaphone,Package,Rabbit,Gauge,Rainbow,Zap,Droplet,Sparkles,HatGlasses,Bell,Compass,Lightbulb,Footprints,Flashlight,Bird,Bone,Coffee,WandSparkles,Sofa,BookMarked,CarFront}
export const iconOf=name=>icons[name]??Bell
const money=n=>'¥'+n.toLocaleString('zh-CN')
const ago=at=>{const m=Math.floor((Date.now()-at)/60000);return m<1?'刚刚':m<60?m+' 分钟前':m<1440?Math.floor(m/60)+' 小时前':Math.floor(m/1440)+' 天前'}
const badgeIcon=(name,a,b)=>el('span',{class:'ph-icon',style:`--a:${a};--b:${b}`},glyph(iconOf(name)))
const go=(text,onclick,extra={})=>el('button',{class:'ph-go'+(extra.quiet?' quiet':'')+(extra.wide?' wide':''),onclick,disabled:extra.disabled},text)

export function phoneApps(kit){
  const {state,box,gear,account,ui,delivery,race,events,fight,mission}=kit
  // Actions that a message can carry
  function act(name,ctx){
    if(['orders','races','events','shop','rush','today','manual'].includes(name))return ctx.open(name)
    if(name==='gift'){box.settle('gift');return delivery.gift()}
    if(eventList.some(e=>e.id===name)){
      if(!events.status(name).on)return ctx.open('events')
      return events.run(name)
    }
  }
  function messages(ctx){
    const {page,param}=ctx
    if(param){
      box.read(param)
      return page(param.from,[el('div',{class:'ph-card'},el('p',{text:param.text,style:'color:#17322f;font-size:15px'}),el('p',{text:ago(param.at)}),
        param.action?go(param.label||'查看',()=>act(param.action,ctx),{wide:true}):null)],{back:()=>ctx.again()})
    }
    page('消息',box.rows.length?box.rows.map(m=>el('button',{class:'ph-card',onclick:()=>ctx.again(m)},el('div',{class:'ph-line'},badgeIcon(m.icon,'#2f8f7f','#1a5f57'),
      el('div',{},el('h3',{text:m.from}),el('p',{text:m.text.length>38?m.text.slice(0,38)+'…':m.text})),m.read?null:el('i',{class:'ph-dot'})))):[el('div',{class:'ph-card'},el('p',{text:'还没有消息。'}))],
      {action:box.unread?el('button',{class:'ph-back',title:'全部已读',onclick:()=>{box.readAll();ctx.again()}},'已读'):undefined})
  }
  function running(ctx){
    const m=mission()
    return m?el('div',{class:'ph-card'},el('div',{class:'ph-row'},el('div',{},el('h3',{text:'进行中：'+m.title}),el('p',{text:m.goalLabel||''})),go('放弃',()=>{m.cancel();ctx.again()},{quiet:true}))):null
  }
  function orders(ctx){
    const {job}=delivery,level=job.level,next=ranks[level+1],progress=kit.story.status(),story=progress.order,surge=delivery.surgeText()
    const card=o=>el('div',{class:'ph-card'},el('div',{class:'ph-row'},el('div',{},el('h3',{text:o.dish}),
        el('p',{},kinds[o.kind].label?el('span',{class:'ph-tag',text:kinds[o.kind].label}):null,o.surge>1&&surge?el('span',{class:'ph-tag hot',text:surge}):null,`${delivery.siteName(o.kitchen)} → ${delivery.siteName(o.site)}`)),el('b',{class:'ph-pay',text:money(o.pay)})),
      el('p',{text:`${o.customer.name} · ${o.metres} 米 · ${o.limit} 秒内送到`+(o.note?` · 备注：${o.note}`:'')}),go('接单',()=>delivery.accept(o),{wide:true,disabled:!!mission()}))
    ctx.page('马岗外卖',[
      el('div',{class:'ph-hero'},el('div',{class:'ph-row'},el('div',{},el('h3',{text:job.title}),el('p',{text:`已送 ${job.data.done} 单 · 赚了 ${money(job.data.earned)} · 平均 ${job.data.done?(job.data.stars/job.data.done).toFixed(1):'0.0'} 星`}))),
        next?el('div',{class:'ph-meter'},el('i',{style:`width:${(job.data.done-ranks[level][0])/(next[0]-ranks[level][0])*100}%`})):null,next?el('p',{text:`再送 ${next[0]-job.data.done} 单升为${next[1]}`}):null),
      running(ctx),
      story?el('div',{class:'ph-card ph-letter'},el('h3',{text:`没有署名的订单 · ${story.index+1}/6`}),el('p',{text:`${story.dish} · 送给${story.name}`}),el('p',{text:`“${story.note}”`}),
        el('p',{text:progress.hint}),
        story.ready?el('p',{text:`${story.metres} 米 · ${story.limit} 秒 · ${money(story.pay)}`}):null,
        go(progress.action,kit.story.start,{wide:true,disabled:!!mission()})):null,
      el('div',{class:'ph-h',text:surge?`附近订单 · ${surge}`:'附近订单'}),delivery.orders().map(card),
      go('换一批',()=>{delivery.orders(true);ctx.again()},{quiet:true,wide:true})])
  }
  function racesApp(ctx){
    const m=state.memory
    const map=el('select',{name:'waterMap','aria-label':'水战地图'},
      campusMaps.map(({id,name})=>el('option',{value:id,text:name})))
    const seats=el('select',{name:'waterSeats','aria-label':'水战人数'},
      [1,2,3,4].map(n=>el('option',{value:n*2,selected:n===4,text:`${n}v${n}`})))
    ctx.page('赛事',[running(ctx),
      el('div',{class:'ph-hero',style:'--a:#257e76;--b:#23445e'},el('h3',{text:'射击大作战'}),
        el('p',{text:'步枪与狙击枪 · 第一人称 · 2 到 8 人'}),
        m.get('shootout:plays')?el('p',{text:`已完成 ${m.get('shootout:plays')} 场 · 单场最高 ${m.get('shootout:best')||0} 次击倒`}):null,
        go('选择人数和模式',()=>kit.raceFriends('shootout'),{quiet:true,wide:true,disabled:!!mission()})),
      el('section',{class:'ph-card ph-water'},
        el('div',{class:'ph-line'},badgeIcon('Droplets','#299dc9','#15649a'),
          el('div',{},el('h3',{text:'经典水战'}),el('p',{text:'水枪大战 · 蓝橙两队 · 电脑补位'}))),
        el('div',{class:'ph-water-options'},el('label',{},'地图',map),el('label',{},'对战人数',seats)),
        el('button',{id:'water-start',class:'ph-go wide',disabled:!!mission(),onclick:()=>fight.begin(map.value,Number(seats.value))},glyph(Play),'开始水战')),
      el('div',{class:'ph-h',text:'环校赛'}),
      el('div',{class:'ph-card'},el('h3',{text:'好友赛车'}),el('p',{text:'在联机房间里邀请朋友，同一起跑线发车，看谁先冲线。'}),
        go('邀请好友赛车',()=>kit.raceFriends?.('race-avenue'),{quiet:true,wide:true})),
      races.map(r=>{
        const b=race.book.data[r.id],why=race.why(r),Icon={scooter:Scooter,bike:Bike,car:CarFront}[r.mode]
        const count=el('select',{name:'seats','aria-label':r.name+' 人数',class:'ph-racers'},
          Array.from({length:7},(_,i)=>el('option',{value:i+2,selected:i===2,text:`${i+2} 人`})))
        return el('div',{class:'ph-card'},el('div',{class:'ph-line'},el('span',{class:'ph-icon',style:r.night?'--a:#4a4f9a;--b:#23264f':'--a:#e6a13a;--b:#b3641d'},glyph(Icon)),
          el('div',{},el('h3',{text:r.name}),el('p',{text:r.text}))),
          el('p',{},el('span',{class:'ph-tag',text:vehicleName(r.mode)}),el('span',{class:'ph-tag',text:r.laps+' 圈'}),el('span',{class:'ph-tag gold',text:'冠军 '+money(r.prize[0])}),b.best?el('span',{class:'ph-tag',text:`最好 ${clockText(b.best)}${b.place?` · 第 ${b.place} 名`:''}`}):null),
          el('div',{class:'ph-row'},count,go(why||'参赛',()=>race.begin(r,null,{seats:Number(count.value)}),{wide:true,disabled:!!why||!!mission()})))
      }),
      el('div',{class:'ph-h',text:'定向越野'}),
      trails.map(c=>{
        const b=kit.orient.book.data[c.id],on=kit.orient.open(c)
        return el('div',{class:'ph-card'},el('div',{class:'ph-line'},badgeIcon('Compass',...c.night?['#4a4f9a','#23264f']:['#f08a3c','#a8441a']),el('div',{},el('h3',{text:c.name}),el('p',{text:c.text}))),
          el('p',{},el('span',{class:'ph-tag',text:c.points.length+' 个点'}),el('span',{class:'ph-tag gold',text:'冠军 '+money(c.prize[0])}),b.best?el('span',{class:'ph-tag',text:`最好 ${c.limit?b.best+' 分':clockText(b.best)} · 第 ${b.place} 名`}):null),
          go(on?'去起点':'晚上 19:00 开放',()=>kit.orient.begin(c),{wide:true,disabled:!on||!!mission()}))
      }),
      el('div',{class:'ph-h',text:'球场和社团'}),
      el('div',{class:'ph-card'},el('p',{text:'篮球、羽毛球、乒乓球、网球和社团小游戏。'}),go('打开自由活动',()=>{ctx.close();ui.activities()},{quiet:true,wide:true}))])
  }
  function eventsApp(ctx){
    ctx.page('活动',[running(ctx),eventList.map(e=>{
      const s=events.status(e.id)
      return el('div',{class:'ph-card'},el('div',{class:'ph-line'},badgeIcon(e.icon,...e.colors),el('div',{},el('h3',{text:e.name}),el('p',{text:e.when}),s.note?el('p',{text:s.note}):null)),
        go(s.done?'已全部找到':s.on?s.label||'参加':'条件还没到',s.run,{wide:true,disabled:!s.on||!!mission()&&!['surge','rush'].includes(e.id),quiet:!s.on}))
    })])
  }
  function shop(ctx){
    const buy=(name,price,done)=>{
      if(!account.spend('商城 · '+name,price)){ui.notice('钱不够，送几单外卖就有了。');return}
      done();ui.chime(1175,.14,.1);ctx.again()
    }
    const has=p=>p.use?gear.count(p.id):gear.data.owned[p.id]
    const paint=mode=>el('div',{class:'ph-card'},el('h3',{text:mode==='car'?'小汽车改色膜':'小电驴改色膜'}),el('p',{text:`每种颜色 ${money(wrapPrice)}，买过一次两辆车都能换。现在是${wraps[gear.data.wrap[mode]][0]}。`}),
      el('div',{class:'ph-swatches'},wraps.map(([name,color],i)=>{
        const own=!i||gear.data.wraps[i]
        return el('button',{title:name,'aria-label':name,'aria-pressed':String(gear.data.wrap[mode]===i),class:own?null:'new',style:`background:#${(color??0x25b8a0).toString(16).padStart(6,'0')}`,onclick:()=>{
          const apply=()=>{kit.wrap(mode,i);ctx.again()}
          if(own)apply();else buy(name+'改色膜',wrapPrice,()=>{gear.ownWrap(i);kit.wrap(mode,i)})
        }})
      })))
    // One body at a time for your own car; bought ones stay in the garage.
    const driving=kit.garage.active?.id==='car'
    const body=m=>{
      const own=!m.price||gear.data.bodies[m.id],using=gear.data.body===m.id
      const use=()=>{if(kit.carBody(m.id)){ui.notice(m.name+'换好了。长按 B 选车，或走到车边按 F 就能开。');ui.chime(880,.14,.1)}else ui.notice('先下车再换车型。');ctx.again()}
      return el('div',{class:'ph-card'},el('div',{class:'ph-line'},badgeIcon('CarFront',...m.seats<4?['#e0605a','#a82f3a']:['#35a996','#1d6b60']),el('div',{},el('h3',{text:m.name}),el('p',{text:m.text}))),
        el('p',{},el('span',{class:'ph-tag',text:`坐 ${m.seats} 人`}),m.speed>1?el('span',{class:'ph-tag gold',text:`极速 +${Math.round((m.speed-1)*100)}%`}):null),
        using?go('使用中',null,{quiet:true,wide:true,disabled:true})
          :own?go(driving?'下车后可换':'换上',use,{wide:true,disabled:driving})
          :go(money(m.price)+' 买下',()=>buy(m.name,m.price,()=>{gear.ownBody(m.id);if(!kit.carBody(m.id))ui.notice('买好了，下车后在这里换上。')}),{wide:true}))
    }
    ctx.page('商城',[el('div',{class:'ph-hero',style:'--a:#8f5fd0;--b:#57329a'},el('h3',{text:'可用 '+money(account.total())}),el('p',{text:'道具在这台手机里管理，消耗品在合适的时候会出现在屏幕右侧。'})),
      el('div',{class:'ph-h',text:'车型'}),carModels.map(body),
      groups.flatMap(([id,title])=>[el('div',{class:'ph-h',text:title}),...props.filter(p=>(p.group??(p.use&&!['nitro'].includes(p.id)?'fun':'road'))===id)]).map(p=>{
        if(!p.id)return p
        const own=has(p),locked=p.level>delivery.job.level,cost=money(p.price)
        return el('div',{class:'ph-card'},el('div',{class:'ph-line'},badgeIcon(p.icon,'#8f7be0','#5743a8'),el('div',{},el('h3',{},p.name,p.use&&own?el('span',{class:'ph-tag gold',style:'margin-left:7px',text:'有 '+own}):null),el('p',{text:p.text})),
          p.use||!own?go(locked?ranks[p.level][1]+'解锁':cost,()=>buy(p.name,p.price,()=>gear.add(p.id)),{disabled:locked}):go(gear.data.off[p.id]?'启用':'使用中',()=>{gear.toggle(p.id);ctx.again()},{quiet:true})),
          p.now&&own?go(p.now,()=>{ctx.close();kit.toys.use(p.id)},{quiet:true,wide:true}):null,
          p.id==='firework'&&own?go('现在燃放',()=>kit.firework(),{quiet:true,wide:true}):null)
      }),el('div',{class:'ph-h',text:'车身改色'}),paint('scooter'),paint('car')])
  }
  function purse(ctx){
    const {data}=account
    ctx.page('钱包',[el('div',{class:'ph-balance'},[['银行',data.bank],['现金',data.cash],['校园卡',data.card]].map(([k,v])=>el('div',{},k,el('b',{text:money(v)})))),
      el('div',{class:'ph-h',text:'最近收支'}),
      data.history.length?data.history.slice(0,24).map(r=>el('div',{class:'ph-card'},el('div',{class:'ph-row'},el('span',{text:r.label}),el('b',{text:(r.in?'+':'')+money(r.amount),style:r.in?'color:#137562':null})),el('p',{text:ago(r.time)}))):el('div',{class:'ph-card'},el('p',{text:'还没有记录。送一单外卖试试。'})),
      el('p',{text:'游戏虚拟货币，存取款去银行 ATM。',style:'color:#5d746e;padding:0 4px'})])
  }
  function book(ctx){
    const touch=kit.touch(),list=el('div')
    const draw=term=>{
      const hit=manual.filter(s=>!term||[s.title,s.body,s.touch,...(s.keys||[]).flat()].join(' ').toLowerCase().includes(term.toLowerCase()))
      list.replaceChildren(...hit.map((s,i)=>el('details',{class:'ph-card',open:!!term||!i},el('summary',{text:s.title}),
        s.keys&&!touch?el('div',{class:'ph-keys'},s.keys.flatMap(([k,v])=>[el('kbd',{text:k}),el('span',{text:v})])):null,
        touch&&s.touch?el('p',{text:s.touch}):null,s.body?el('p',{text:s.body}):null)))
      if(!hit.length)list.append(el('div',{class:'ph-card'},el('p',{text:'没有找到。换个词试试，比如“刹车”。'})))
    }
    draw('')
    ctx.page('操作手册',[el('input',{class:'ph-search',type:'search',placeholder:touch?'搜索：刹车、追捕、水枪…':'搜索按键或玩法','aria-label':'搜索手册',oninput:e=>draw(e.target.value.trim())}),list])
  }
  // Course registration: tap the wanted classes before others take them.
  const courses=[['系统解剖学','毕老师'],['心电图入门','林老师'],['急救技能','周老师'],['羽毛球','陈老师'],['医学史','王老师'],['摄影基础','许老师'],['瑜伽','谭老师'],['统计学','骆老师'],['中医养生','黄老师'],['大学英语','Noor']]
  function rush(ctx){
    const status=events.status('rush'),wanted=[...courses].sort(()=>Math.random()-.5).slice(0,4).map(c=>c[0]),grid=[...courses].sort(()=>Math.random()-.5)
    if(!status.on)return ctx.page('抢课',[el('div',{class:'ph-card'},el('p',{text:status.note||'选课每天早上八点到九点开放。'}))])
    const line=el('p',{text:'按下开始后，课程会在几秒内开放。先抢标黄的四门。有时系统繁忙，要多点一次。'}),field=el('div',{class:'ph-courses'}),got=new Set()
    let started=0,timers=[],misses=0
    const over=()=>{timers.forEach(clearTimeout);timers=[]}
    function finish(){
      over();const spent=performance.now()-started,all=got.size===4,m=state.memory,pay=got.size*12+(all?Math.max(0,Math.round(40-spent/250)):0)
      m.set('rush:day',Math.floor(m.get('days')||0));if(all)m.set('rush:best',Math.min(spent,m.get('rush:best')||Infinity))
      if(pay)account.earn('抢课大作战',pay)
      ui.chime(all?1319:520,.3,.1);if(all)delivery.job&&state.memory.set('rush:done')
      ctx.page('抢课',[el('div',{class:'ph-hero',style:'--a:#2f7fd0;--b:#1c4c8c'},el('h3',{text:all?`四门全中，${(spent/1000).toFixed(1)} 秒！`:`抢到 ${got.size} 门`}),el('p',{text:all?'室友让你帮他也抢一下。':'剩下的只能等别人退课了。'})),el('div',{class:'ph-card'},el('p',{text:`奖学分换来 ${money(pay)}，已存进钱包。`}))])
    }
    const cells=grid.map(([name,who])=>{
      const b=el('button',{class:wanted.includes(name)?'want':null,disabled:true},el('b',{text:name}),el('small',{text:who}));let busy=wanted.includes(name)&&Math.random()<.35
      b.onclick=()=>{
        if(!started||b.disabled)return
        if(!wanted.includes(name)){misses++;b.disabled=true;b.className='lost';b.lastChild.textContent='这门没想上';ui.chime(240,.12,.07);return}
        if(busy){busy=false;b.lastChild.textContent='系统繁忙，再点一次';ui.chime(330,.1,.07);return}
        got.add(name);b.disabled=true;b.className='got';b.lastChild.textContent='选课成功';ui.chime(880+got.size*110,.12,.1)
        if(got.size===4)finish()
      }
      return {b,name}
    })
    field.append(...cells.map(c=>c.b))
    const start=go('开始',()=>{
      start.disabled=true;line.textContent='正在排队进入系统…'
      timers.push(setTimeout(()=>{
        started=performance.now();line.textContent='开放了！快！';ui.chime(1047,.2,.12);cells.forEach(c=>c.b.disabled=false)
        // Seats run out one by one, wanted ones a little later.
        cells.map((c,i)=>({c,at:(wanted.includes(c.name)?2600:900)+i*430+Math.random()*2100})).forEach(({c,at})=>timers.push(setTimeout(()=>{
          if(got.has(c.name)||c.b.disabled)return
          c.b.disabled=true;c.b.className='lost';c.b.lastChild.textContent='已满'
          if(wanted.every(n=>got.has(n)||cells.find(k=>k.name===n).b.disabled))finish()
        },at)))
      },1200+Math.random()*2200))
    },{wide:true})
    ctx.page('抢课',[el('div',{class:'ph-card'},line,start),field],{back:()=>{over();ctx.open('events')}})
  }
  const launch=(id,name,icon,colors,run)=>({id,name,icon,colors,launch:run})
  return [
    {id:'messages',name:'消息',icon:MessageCircle,colors:['#46b98f','#1f7a63'],dock:true,badge:()=>box.unread||0,render:messages},
    {id:'orders',name:'马岗外卖',icon:Soup,colors:['#f08a3c','#d1492c'],dock:true,render:orders},
    {id:'races',name:'赛事',icon:Trophy,colors:['#f2b53a','#c4771c'],dock:true,render:racesApp},
    {...launch('map','地图',MapIcon,['#59a7c9','#2b6c93'],()=>ui.shortcut('map')),dock:true},
    ...(kit.today?[{id:'today',name:'今天',icon:CalendarDays,colors:['#197b67','#135248'],badge:kit.today.badge,render:kit.today.render}]:[]),
    {id:'chat',name:'聊天',icon:MessagesSquare,colors:['#3fa7d6','#2065a8'],badge:()=>kit.chat?.unread||0,render:ctx=>kit.chat.render(ctx)},
    {id:'medical',name:'医学题库',icon:BookOpenCheck,colors:['#25a99a','#09615d'],render:medicalApp(state.memory)},
    {id:'events',name:'活动',icon:CalendarDays,colors:['#ee6a63','#b83a47'],badge:()=>eventList.filter(e=>e.id!=='surge'&&e.id!=='calm'&&e.id!=='balloons'&&events.status(e.id).on).length,render:eventsApp},
    {id:'shop',name:'商城',icon:ShoppingBag,colors:['#a07be0','#6340b0'],render:shop},
    {id:'wallet',name:'钱包',icon:Wallet,colors:['#3f9d8f','#1e5f5a'],render:purse},
    {id:'manual',name:'手册',icon:BookMarked,colors:['#6f8f5a','#3f5f3a'],render:book},
    launch('journal','日记',NotebookPen,['#d99a5b','#a5642c'],()=>ui.shortcut('journal')),
    launch('camera','相机',Camera,['#5b6b78','#2f3b46'],()=>ui.shortcut('snap')),
    launch('bag','背包',Backpack,['#4f8f6b','#2a5f45'],()=>ui.shortcut('bag')),
    launch('weather','天气设置',CloudSun,['#6fb4e0','#3a7cb5'],()=>ui.shortcut('weather')),
    launch('look','换装',Shirt,['#e07f9f','#ad4a72'],()=>ui.shortcut('college')),
    launch('party','派对游戏',Gamepad2,['#8e6ad8','#4b2f94'],()=>ui.shortcut('party')),
    launch('play','自由活动',Play,['#58a05f','#2f6d3d'],()=>ui.activities()),
    {id:'rush',name:'抢课',icon:MousePointerClick,colors:['#2f7fd0','#1c4c8c'],render:rush,hidden:true}
  ]
}
