import { createElement,Layers,MapPin,Map as MapIcon,VolumeX,Volume2,Sun,Sunset,Camera,Pause,Bike,BookOpen,MapPinned,Tags,Plus,Minus,Search,
  Sprout,KeyRound,ShieldAlert,PartyPopper,Waves,
  Moon,Building2,DoorOpen,LogOut,CloudSun,Cloud,CloudRain,CloudFog,MessageCircle,Heart,Ship,ScanEye,EyeOff,
  ArrowUpFromLine,Footprints,X,Check,ChevronLeft,ChevronRight,Flag,Download,Navigation,
  LocateFixed,Play,RotateCcw,Images,Expand,Shrink,Image as ImageIcon,Ruler,Undo2,Trash2,NotebookPen,FolderOpen,ExternalLink,Gamepad2} from 'lucide'
import { places,fieldViews,fieldView,danceRoom,teachingFloor,photo } from '../../world/map/places.js'
import {Scooter,CarFront,Route,GraduationCap,Zap,PersonStanding,CircleStop,SlidersHorizontal,Timer,Orbit} from 'lucide'
import {openClassroom} from '../../gameplay/study/classroom.js'
import {medicalNotebook} from '../../gameplay/study/medical-cards.js'
import {banquets} from '../../narrative/events/banquets.js'
import {Utensils,Lightbulb,LockKeyhole,Soup,HandHelping,PackageOpen,Gift,Trophy,Droplets,Radar,Users} from 'lucide'
import {journalLine} from '../../narrative/events/unsigned-orders.js'
import {studentLife} from '../../gameplay/social/student-union.js'
import {arcadeMenu,playArcade} from '../../gameplay/social/campus-arcade.js'
import {clubActivities} from '../../gameplay/sports/club-games.js'
import {crops} from '../../gameplay/interaction/kitchen-garden.js'
import './campus-life.css'
import {outfits} from '../../gameplay/dormitory/dorm.js'
import {roomLife} from '../../gameplay/dormitory/room-life.js'
import {specialCode} from '../../gameplay/interaction/campus-rules.js'
import {editAppearance} from '../../actors/wardrobe/character-editor.js'
import {cuts as styles,layerNames,lowerNames,lowerChoices} from '../../actors/wardrobe/character-look.js'
import {openAlbum} from '../../gameplay/photography/album.js'
import {createCommerce} from '../../gameplay/shopping/commerce.js'
import {hud} from './hud.js'
import {savePanel} from './save-panel.js'
import {environmentPanel,soundscape,isRaining} from '../weather/environment.js'
import {score,trackFor} from '../audio/score.js'
import {audioCredits} from '../audio/credits.js'
import {colleges} from '../../narrative/memories/encounters.js'
import {encounters,examRecord} from '../../narrative/events/medical-story.js'
import {comicClub} from '../../gameplay/social/comic-club.js'
import { maps } from './map.js'
import {buildingLabels,buildingMatch,searchable} from './building-labels.js'
import {guide as mapGuide,guideMatch} from '../../world/map/guide.js'
import { sites } from '../../world/map/places.js'
import { roomNames } from '../../world/interiors/interior.js'
import {studySeats} from '../../world/buildings/library.js'
import {linksFrom} from '../../world/interiors/teaching-access.js'
import {autumnWings,springWings,chunfengSites,wishPoint,stairApproach} from '../../world/map/layout.js'

const icons={Utensils,Lightbulb,LockKeyhole,Layers,MapPin,Map:MapIcon,VolumeX,Volume2,Sun,Sunset,Camera,Pause,Bike,BookOpen,ArrowUpFromLine,Footprints,MapPinned,Tags,Plus,Minus,Search,
  Moon,Building2,DoorOpen,LogOut,CloudSun,Cloud,CloudRain,CloudFog,MessageCircle,Heart,Ship,ScanEye,EyeOff,
  X,Check,ChevronLeft,ChevronRight,Flag,Download,Navigation,LocateFixed,Play,RotateCcw,Images,Expand,Shrink,ImageIcon,Ruler,Undo2,Trash2,NotebookPen,FolderOpen,ExternalLink,Gamepad2}
const $=s=>document.querySelector(s)
const gardenName=fieldViews.garden[0]
Object.assign(icons,{Soup,HandHelping,PackageOpen,Gift,Trophy,Droplets,Radar,Users,Scooter,CarFront,Route,GraduationCap,Zap,PersonStanding,CircleStop,SlidersHorizontal,Timer,Orbit,Sprout,KeyRound,ShieldAlert,PartyPopper,Waves})
function icon(name){return createElement(icons[name],{'aria-hidden':'true'})}
function decorate(){
  document.querySelectorAll('[data-i]').forEach(e=>e.replaceWith(icon(e.dataset.i)))
  document.querySelectorAll('button[title]').forEach(e=>e.setAttribute('aria-label',e.title))
}
export function interfaceFor(trees,state,api){
  decorate()
  const dialog=$('#overlay'),modal=$('#modal'),audio=soundscape(state,score)
  const soundPreference='smu:sound-enabled:1'
  function unlock(e){
    if(!e.isTrusted||e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return
    document.removeEventListener('pointerdown',unlock,true);document.removeEventListener('keydown',unlock,true)
    if(e.target.closest?.('#sound,#env-sound'))return
    try{if(localStorage.getItem(soundPreference)==='off')return}catch{}
    audio.toggle(true);soundLabel()
  }
  document.addEventListener('pointerdown',unlock,true);document.addEventListener('keydown',unlock,true)
  function soundtrack(phase){audio.select(trackFor(state,focused,phase))}
  const close=()=>dialog.close()
  const cmd=(id,i,label,primary=false)=>`<button id="${id}" class="cmd ${primary?'primary':''}">${i?`<i data-i="${i}"></i>`:''}${label}</button>`
  let focused='',clearPanel
  function panel(id,i,title,body,back){
    clearPanel?.();clearPanel=null
    api.clear();state.paused=true;focused=id;soundtrack()
    dialog.className=id==='pause'?'compact':''
    modal.innerHTML=`<header class="head">${back?'<button id="back" class="xbtn" title="返回"><i data-i="ChevronLeft"></i></button>':`<i data-i="${i}"></i>`}<h2>${title}</h2><button class="xbtn" id="close" title="关闭"><i data-i="X"></i></button></header>${body}`
    if(back)$('#back').onclick=back
    $('#close').onclick=close;decorate()
    if(!dialog.open)dialog.showModal()
    dialog.scrollTop=0
  }
  dialog.addEventListener('close',()=>{if(dialog.open)return;clearPanel?.();clearPanel=null;state.paused=false;focused='';soundtrack();modal.replaceChildren();api.clear()})
  const notebook=medicalNotebook({panel,cmd,memory:state.memory,close,visit:()=>api.enter(sites[20],'2F 局解实验室',2)})
  const life=studentLife({state,panel,cmd,close,back:activities,go:api.openStop})
  const roomsLife=roomLife({state,api,panel,cmd,close,notice,back:roomTools,decorate,audio,order:interactAt,
    wardrobe:()=>editAppearance({state,api,panel,close,back:roomTools}),dinner:()=>dinner.overview(),
    study:()=>selectSeat(state.inside.site,state.inside.room),notes:()=>notebook.open(roomTools),bones:()=>classroom('model')})
  function invite(activity,accept){
    const {kind,title,npcName,invite}=activity,plays=state.memory.get(kind+'Plays')
    panel('invitation','MessageCircle',npcName,`<p class="speech">${plays?'上次的成绩我还记着呢。':''}${invite}</p><div class="foot">${cmd('decline','X','下次再约')}${cmd('accept','Check',title,true)}</div>`)
    $('#decline').onclick=close
    $('#accept').onclick=()=>{close();accept()}
  }
  function lesson(){
    if(state.memory.get('med:anatomy-pass'))notebook.open(journal)
    else notebook.quiz('anatomy',()=>notebook.open(journal))
  }
  let wind,windTimer
  function hideWind(){if(wind){clearTimeout(windTimer);wind.remove();wind=null}}
  function towerWind(){
    hideWind();wind=document.createElement('div');wind.id='towerWind';wind.setAttribute('role','status')
    wind.textContent='老师，凌云塔的风好大！';document.querySelector('#game').append(wind)
    state.memory.set('tower-wind');windTimer=setTimeout(hideWind,5300)
  }
  let noteTimer
  function clearNotice(){clearTimeout(noteTimer);$('#campusNotice')?.remove()}
  function notice(text){
    clearNotice()
    const el=document.createElement('div');el.id='campusNotice';el.setAttribute('role','status');el.textContent=text
    document.body.append(el);noteTimer=setTimeout(()=>el.remove(),3600)
  }
  function swans(){
    panel('swans','Camera','景湖 · 黑天鹅',`<p class="speech">一只把头埋进翅膀里，另一只绕了个小圈，又游回它身边。水面上，两条涟漪慢慢合在一起。</p><div class="foot">${cmd('swan-end','Check','静静看看')}${cmd('swan-shot','Camera','给它们拍照',true)}</div>`)
    $('#swan-end').onclick=close;$('#swan-shot').onclick=()=>{close();api.photo()}
  }
  function closed(){
    panel('closed','Moon','图书馆已闭馆',`<p class="speech">今晚的自习结束了，明早八点见。</p><div class="foot">${cmd('ok','Check','知道了',true)}</div>`)
    $('#ok').onclick=close
  }
  function guard(){
    const h=state.hour,late=h<6,night=late||h>=19
    const words=late?'宿舍大门已经锁了，早上六点开门。夜归窗那边还亮着灯。':state.curfew&&h>=22?'图书馆刚闭馆，十二点前记得回宿舍。':night?'晚上走湖边小心台阶。别忘了，宿舍十二点锁门。':'同学，宿舍午夜门禁，早上六点开门。'
    const collision=state.memory.get('incident')
    panel('guard','MessageCircle',night?'夜间值勤':'校园保安',`<p class="speech">${collision?'刚才有同学在路口摔倒了，过来登记一下。':words}</p><div class="foot">${cmd('bye','Check','知道了')}${collision?cmd('incident','NotebookPen','处理碰撞',true):cmd('ask','MapPin','问路')}</div>`)
    $('#bye').onclick=close
    if(collision)$('#incident').onclick=()=>story.open('patrol')
    else $('#ask').onclick=campus
  }
  dialog.onclick=e=>{if(e.target===dialog)close()}
  const dinner=banquets({state,panel,cmd,close,journal,api,audio,cleanup:fn=>{clearPanel=fn}})
  const story=encounters({state,panel,cmd,close,start:api.start,dinner})
  const commerce=createCommerce({state,panel,cmd,close,api,audio})
  story.comic=()=>comicClub({state,panel,cmd,close})
  function studentCard(){
    $('#college span').textContent=state.memory.school||'选择性别与学院'
  }
  studentCard()
  function college(){
    panel('college','GraduationCap','我的学生证',`<div class="grid schools" id="gender">${['男生','女生'].map((name,i)=>cmd('gender'+i,null,name)).join('')}</div><div class="grid schools">${colleges.map((name,i)=>cmd('school'+i,null,name)).join('')}</div><div class="foot">${cmd('later','Check','完成',true)}</div>`)
    $('#gender').insertAdjacentHTML('afterend','<label class="actorStyle">发型<select id="hairStyle"></select></label>')
    const hair=$('#hairStyle')
    for(const [id,label,items] of [['layer','上衣',layerNames],['lower','下装',lowerNames]]){
      hair.parentElement.insertAdjacentHTML('afterend',`<label class="actorStyle">${label}<select id="style-${id}"></select></label>`)
      const select=$('#style-'+id)
      select.replaceChildren(...items.map((name,i)=>new Option(name,String(i))))
      select.value=String(state.memory.get(id)??0)
      select.onchange=()=>api.dress(id,Number(select.value))
    }
    hair.onchange=()=>api.hair(Number(hair.value))
    function refresh(){
      studentCard()
      const cuts=styles[Number(!!state.memory.get('female'))]
      hair.replaceChildren(...cuts.map((name,i)=>new Option(name,String(i))))
      hair.value=String(state.memory.get('hair')??0)
      const lower=$('#style-lower')
      lower.replaceChildren(...lowerChoices(!!state.memory.get('female')).map(i=>new Option(lowerNames[i],String(i))))
      lower.value=String(state.memory.get('lower')??0)
      for(const [prefix,count,value] of [['school',colleges.length,state.memory.get('school')],['gender',2,Number(!!state.memory.get('female'))]]){
        for(let i=0;i<count;i++){
          const b=$('#'+prefix+i);b.classList.toggle('primary',value===i);b.setAttribute('aria-pressed',value===i)
        }
      }
    }
    $('#gender').insertAdjacentHTML('afterend',`<div id="shirts">${outfits.map(([name,c],i)=>`<button title="${name}" style="background:#${c.toString(16)}" data-shirt="${i}"></button>`).join('')}</div>`)
    const swatches=document.querySelectorAll('#shirts button')
    const mark=i=>swatches.forEach((b,n)=>b.setAttribute('aria-pressed',i===n))
    mark(state.memory.get('shirt')||0)
    swatches.forEach((b,i)=>b.onclick=()=>{api.wear(i);mark(i)})
    refresh();decorate()
    for(let i=0;i<2;i++)$('#gender'+i).onclick=()=>{api.gender(!!i);refresh()}
    colleges.forEach((_,i)=>$('#school'+i).onclick=()=>{state.memory.set('school',i);refresh()})
    $('#later').onclick=close
    appearanceButton($('#later'),'beforebegin',college)
  }
  function appearanceButton(el,where,back){
    el.insertAdjacentHTML(where,cmd('characterLook','PersonStanding','角色外观'))
    $('#characterLook').onclick=()=>editAppearance({state,api,panel,close,back});decorate()
  }
  const modes=[['walk','Footprints','步行'],['board','Zap','滑板'],['bike','Bike','自行车'],['scooter','Scooter','小电驴'],['car','CarFront','小汽车']]
  function transport(){
    hudControls.openTransport()
  }
  function journal(){
    const m=state.memory,entries=[]
    function entry(key,title,text){if(m.has(key))entries.push([title,text])}
    entry('garden:count',gardenName,`已经给食堂送了 ${m.get('garden:count')} 批蔬菜。`)
    entry('rides:taken','路上的插曲',`抢过 ${m.get('rides:taken')} 次同学的车。车主还在身后喊我。`)
    entry('security:caught','北门值勤岗',`被保安带回值勤岗 ${m.get('security:caught')} 次。经过人群时记得先刹车。`)
    entry('security:fought','打架登记',`因为打架被带去登记过 ${m.get('security:fought')} 次，罚款单还夹在本子里。`)
    entry('delivery:done','马岗外卖',`送出 ${m.get('delivery:done')} 单，赚了 ¥${m.get('delivery:earned')||0}。鞋底又薄了一点。`)
    const letters=journalLine(m.get('unsigned:chapter'))
    if(letters)entries.push(['没有署名的订单',letters])
    entry('race:runs','环校赛',`跑了 ${m.get('race:runs')} 场，拿过 ${m.get('race:wins')||0} 次第一。`)
    entry('shootout:plays','射击大作战',`完成 ${m.get('shootout:plays')} 场，单场最高 ${m.get('shootout:best')||0} 次击倒。`)
    entry('water:plays','经典水战',`打了 ${m.get('water:plays')} 场，赢 ${m.get('water:wins')||0} 场，最多一场淋透 ${m.get('water:best')||0} 人。`)
    entry('capsules','时光胶囊',`挖到 ${m.get('capsules')} / 8 封旧信。写信的人都已经毕业了。`)
    entry('calm:done','安全驾驶','九百米，一个人都没碰着。王叔说，这才像个大学生。')
    entry('card','一张画着篮球的饭卡',m.get('returned')?'阿岑拿回了饭卡，说要请我去如意坊吃饭。':'图书馆的书里夹着阿岑的饭卡。背面有综合馆主球场的预约单。')
    entry('model','秋实堂的模型','面对心脏模型，图的左边是身体的右边。')
    entry('med:anatomy-pass','毕老师的粉笔','我第一次不用看书就讲清了血液在心脏里怎么走。毕老师说，下次我来当小老师。')
    entry('tower-wind','凌云塔上的一句话','“老师，凌云塔的风好大！”风把后半句一路吹到景湖。')
    entry('feed:lamb','湿地的新朋友','小羊低头嚼着牧草，吃完又凑过来闻了闻我的手。')
    entry('feed:calf','草地上的小黄牛','那头小黄牛抬起头来，嘴边还挂着一根草。')
    entry('pavilion:awkward','牡丹亭的沉默','我在长椅边坐下，两个人互看了一眼，一句话也没说就走了。')
    entry('swans:pair','景湖来信','两只黑天鹅一起游过东阶，留下一对交叠的水纹。')
    entry('union:events','学生会的第一张策划表',`已经主办 ${m.get('union:events')} 场活动，最高到场 ${m.get('union:best')} 人。`)
    for(const a of clubActivities)entry(a.kind+'Plays',a.title,`参加 ${m.get(a.kind+'Plays')} 场，胜出 ${m.get(a.kind+'Wins')||0} 场，最高 ${m.get(a.kind+'Best')} 分。`)
    const grade=examRecord(m)
    if(grade)entries.unshift(['4102 · 循环系统',`${grade.points} 分 · ${grade.result} · 累计挂科 ${grade.failures} 次`])
    entry('teaching','山里的回信','小朋友画了一辆校巴，把肺静脉当作回程的路。')
    entry('dragon','景湖的鼓点',`被临时拉去补位，和大家划齐了 ${m.get('dragon')} 拍。`)
    entry('dance','舞房的镜子',`今天和阿乔跳了双人舞，合拍 ${m.get('dance')} 次。`)
    entry('comic','社团活动室',`我和阿禾画完了 ${m.get('comic')?.toString(2).split('1').length-1} 版四格漫画。`)
    entry('race','田径场的风',`六十米，${m.get('race')} 秒。`)
    entry('basket','球落在木地板上',`练习罚球，五投 ${m.get('basket')} 中。`)
    entry('cup','院际五球赛',`这次上场，我投进了 ${m.get('cup')} 球。`)
    entry('trained','健身房','练完一组弯举，拧水瓶盖都觉得费劲。')
    entry('duty','路口的臂章','我在学生队值过一班岗。')
    const recorded=api.cats.filter(c=>m.get('fieldCat'+c.id)),nextCat=api.cats.find(c=>!m.get('fieldCat'+c.id))
    if(recorded.length)entries.push([`校猫观察册 · ${recorded.length}/8`,recorded.map(c=>c.name).join('、')+(nextCat?`。下一站去${nextCat.place}找${nextCat.name}。`:'。八份档案已集齐。')])
    for(const [i,cat] of api.cats.entries()){
      const stage=m.get('care'+i)
      if(stage)entries.push([cat.name,['','它愿意让我靠近了。','志愿者送它去了动物医院。','它已经回到原来晒太阳的地方了。'][stage]])
    }
    if(!entries.length)entries.push(['开学第一天','走到北门的时候，风里有一点桂花香。今天想去哪里，就去哪里。'])
    panel('journal','BookOpen','校园日记',`<div class="foot lifeLinks">${cmd('mySchool','GraduationCap',m.school||'我的学生证')}${cmd('bulletin','Flag','校园布告栏')}${cmd('playNow','Play','自由活动')}${cmd('album','Images','照片相册')}${cmd('writeDiary','NotebookPen','写日记',true)}</div><div id="personal"></div>`+entries.map(([title,text])=>`<section class="news"><b>${title}</b><p>${text}</p></section>`).join(''))
    $('#mySchool').onclick=college;$('#bulletin').onclick=bulletin
    $('#mySchool').insertAdjacentHTML('beforebegin',cmd('journal-main','Flag','主线',true))
    $('#journal-main').onclick=api.mainStory
    $('#journal-main').insertAdjacentHTML('afterend',cmd('journal-reputation','Trophy','声望'))
    $('#journal-reputation').onclick=()=>state.progress.journal({panel,cmd,back:journal})
    $('#album').onclick=()=>openAlbum({panel,cmd,close,back:journal})
    $('#playNow').onclick=activities
    roomsLife.resume()
    $('#playNow').insertAdjacentHTML('afterend',cmd('journal-med','BookOpen','医学题库')+cmd('journal-dinner','Utensils','饭局'));decorate()
    $('#journal-dinner').onclick=dinner.overview
    $('#journal-med').onclick=()=>notebook.open(journal)
    if(grade?.failed){
      $('#journal-med').insertAdjacentHTML('afterend',cmd('makeupExam','RotateCcw','参加补考'));decorate()
      $('#makeupExam').onclick=()=>story.exam()
    }
    const key='smu:diary:1'
    let pages=[]
    try{pages=JSON.parse(localStorage.getItem(key)||'[]').filter(p=>typeof p?.text==='string'&&typeof p.title==='string')}catch{}
    function edit(entry){
      const current=entry||{title:`${new Date().toLocaleDateString('zh-CN')} · ${$('#place').textContent}`,text:''}
      panel('journal','NotebookPen','我的日记',`<form id="diaryForm"><h3></h3><textarea maxlength="4000" aria-label="日记正文" rows="8"></textarea><p role="status"></p><div class="foot">${entry?cmd('deleteDiary','Trash2','删除'):''}${cmd('saveDiary','Check','保存',true)}</div></form>`,journal)
      const text=$('#diaryForm textarea')
      $('#diaryForm h3').textContent=current.title;text.value=current.text;text.focus()
      const persist=items=>{
        try{localStorage.setItem(key,JSON.stringify(items));journal()}
        catch{$('#diaryForm p').textContent='浏览器存储空间不足，日记未保存。'}
      }
      $('#diaryForm').onsubmit=e=>{
        e.preventDefault()
        if(!text.value.trim())return text.focus()
        persist([{...current,text:text.value},...pages.filter(p=>p!==entry)])
      }
      if(entry){
        const button=$('#deleteDiary');button.type='button'
        button.onclick=()=>{button.textContent='确认删除';button.onclick=()=>persist(pages.filter(p=>p!==entry))}
      }
    }
    $('#writeDiary').onclick=()=>edit()
    for(const page of pages){
      const item=document.createElement('button'),title=document.createElement('b'),text=document.createElement('span')
      title.textContent=page.title;text.textContent=page.text;item.className='news';item.append(title,text)
      item.onclick=()=>edit(page);$('#personal').append(item)
    }
  }
  function activities(){
    const choices=[['basket','自由投篮','Flag'],['badminton','羽毛球练习','Flag'],['gym','健身房','PersonStanding'],['exercise','户外健身','PersonStanding'],['exam','心脏知识问答','Heart'],['piano','自由弹琴','Volume2']]
    panel('activities','Play','自由活动',`<div id="arcadeMenu"></div><div class="grid">${choices.map(([id,label,icon])=>cmd('free-'+id,icon,label)).join('')}</div>`,journal)
    arcadeMenu($('#arcadeMenu'),photo,state.memory,id=>{
      clearPanel=playArcade(id,{panel,cmd,close,back:activities,photo,memory:state.memory,audio})
      if(id==='rhythm'){focused='rhythm';soundtrack()}
    })
    $('#modal .grid').insertAdjacentHTML('beforeend',cmd('free-med','GraduationCap','医学题库')+cmd('stroll','MapPin','校园奇遇'));decorate()
    $('#free-med').onclick=()=>notebook.open(activities)
    $('#free-med').insertAdjacentHTML('afterend',cmd('free-garden','Sprout',gardenName));decorate()
    $('#free-garden').onclick=()=>api.openStop('garden')
    $('#stroll').onclick=life.stroll
    for(const [id] of choices)$('#free-'+id).onclick=()=>{
      if(id==='exam')return story.exam()
      if(id==='piano')return interactAt({kind:'piano'})
      close();api.freePlay(id)
    }
  }
  function bulletin(){
    const m=state.memory
    const news=[['春华堂四栋 · 4102','日间期末考。自习过或看过局解模型的同学可以来试卷。'],['图书馆 · 四楼赠书专区','支教队白天备课，欢迎有学习经历的同学试讲。'],['景湖西阶','天晴或多云时龙舟队在水上训练，偶尔会临时抓人补位。'],['综合馆','傍晚有院际五球赛，先去健身房热身或完整练投一轮。动漫社在社团活动室赶稿。'],['秋实堂一栋 · 一楼舞房','街舞队每天傍晚五点排练到夜里十一点。'],['田径场','白天来跑道热身，场边有短跑报名。下雨停赛。'],['校猫志愿者','熟悉的猫愿意靠近后，可以协助志愿者接送和回访。'],['北门','傍晚学生队在路口值勤。']]
    news.unshift(['综合馆 · 本周值班','许欣怡中午十二点到三点在社团活动室收策划表，之后回秋实堂一栋舞房。周予安四点到六点在活动室。'],['一张手写便签','陈宇航下午两点在主球场练罚球。梁嘉文傍晚六点半到羽毛球室。黄子轩晴天下午三点在田径场西门等人。'])
    if(m.get('card')&&!m.get('returned'))news.unshift(['随身物品 · 饭卡','阿岑的球场预约单上写着综合馆主球场。'])
    panel('bulletin','NotebookPen','校园布告栏',news.map(([title,body])=>`<section class="news"><b>${title}</b><p>${body}</p></section>`).join(''),journal)
  }
  function campus(){
    panel('map','Map','校园地图',`<div class="mapWork"><div id="bigmap"></div><div class="guideRail">
      <label class="search"><i data-i="Search"></i><input id="guideSearch" type="search" placeholder="编号、楼栋或园林" aria-label="搜索校图地标和楼栋"></label>
      <div class="mapTabs" role="group" aria-label="地图标注"><button id="guideTab"></button><button id="buildingTab"></button></div>
      <div id="guideList"></div><p id="guideEmpty" role="status" hidden>没有相符的地点</p></div></div>
      <div class="foot">${cmd('sites','Building2','建筑与房间')}${cmd('book','BookOpen','校园日记',true)}</div>`)
    $('#sites').onclick=buildings
    $('#sites').insertAdjacentHTML('beforebegin',cmd('open3D','Orbit','上帝视角'));decorate()
    $('#open3D').onclick=()=>{close();api.overview()}
    clearPanel=atlas.full($('#bigmap'),goToGuide,close);decorate()
    $('#book').onclick=journal
  }
  function goToGuide(p){api.travel(p);cameraLabel();close()}
  function seeds(index,plant){
    panel('seeds','Sprout',`${gardenName} · ${index+1} 号菜畦`,
      '<p class="note">食堂收菜 · 浇水或下雨可缩短四成生长时间</p>'+crops.map((crop,i)=>
        cmd('seed'+i,'Sprout',`${crop.name}　${crop.seconds} 秒　¥${crop.value}`)).join(''))
    dialog.className='compact'
    crops.forEach((_,i)=>$('#seed'+i).onclick=()=>{close();plant(i)})
  }
  function secret(){
    panel('secret','KeyRound','神秘代码',`<form id="secretForm"><label class="search"><i data-i="KeyRound"></i><input id="secretCode" maxlength="24" placeholder="输入代码" aria-label="神秘代码" autocomplete="off" spellcheck="false" autocapitalize="off"></label><p role="status" id="codeMessage"></p>${cmd('applyCode','Check','确认',true)}</form>`,pause)
    dialog.className='compact';$('#secretCode').focus()
    $('#secretForm').onsubmit=e=>{
      e.preventDefault()
      const code=$('#secretCode').value.trim().toLowerCase()
      if(code===specialCode)return specialWarning()
      if(code!=='panzer'){
        $('#codeMessage').textContent='代码无效';$('#secretCode').select();return
      }
      close();api.summonTank()
    }
  }
  function specialWarning(){
    panel('demolition','ShieldAlert','特殊模式 · 进入警告',`
      <section id="demolitionWarning" aria-labelledby="demolitionTitle">
        <strong>虚构模拟 · 请勿模仿</strong>
        <h3 id="demolitionTitle">安全提示与免责声明</h3>
        <p>本游戏为个人创作，与学校无隶属关系。场景取材于现实，人物、爆炸、倒塌与追逐均属虚构，不代表真实事件或校方立场。</p>
        <p>请勿模仿危险行为、伤害他人或破坏公共设施。分享时请标明游戏画面，不得冒充校园实况或用于威胁、骚扰。</p>
        <p>仅限单人体验。被保安拦下后本局结束，重开或退出会恢复场景和人物。</p>
        <p>本局进度不会保存。暂停时可再次查看本声明。</p>
        <p id="demolitionStatus" role="status"></p>
      </section>${cmd('cancelDemolition','ChevronLeft','取消')}${cmd('startDemolition','Check','已阅读，进入特殊模式',true)}`,secret)
    dialog.className='compact'
    $('#cancelDemolition').onclick=close
    $('#cancelDemolition').focus({preventScroll:true})
    $('#startDemolition').onclick=()=>{
      const error=api.startDemolition()
      if(error)$('#demolitionStatus').textContent=error
    }
  }
  function pause(){
    panel('pause','Pause','漫游暂停',cmd('resume','Play','继续漫游',true)+cmd('atlasBtn','Map','校园地图')+cmd('home','RotateCcw','返回北门')+(document.fullscreenEnabled?cmd('full',document.fullscreenElement?'Shrink':'Expand',document.fullscreenElement?'退出全屏':'全屏'):''))
    appearanceButton($('#resume'),'afterend',pause)
    $('#resume').insertAdjacentHTML('afterend',cmd('saveSettings','SlidersHorizontal','存档与控制'))
    $('#saveSettings').onclick=()=>savePanel({state,panel,cmd,back:pause,reload:api.reloadSave})
    $('#resume').insertAdjacentHTML('afterend',cmd('med-deck','GraduationCap','医学题库')+cmd('creditsSound','Volume2','声音鸣谢'));decorate()
    $('#creditsSound').onclick=()=>audioCredits(panel,pause)
    $('#med-deck').onclick=()=>notebook.open(pause)
    $('#resume').insertAdjacentHTML('afterend',cmd('secret','KeyRound','神秘代码')+cmd('goGarden','Sprout',gardenName)+cmd('goSwans','Waves','景湖黑天鹅'));decorate()
    $('#secret').onclick=secret
    $('#goGarden').onclick=()=>api.openStop('garden')
    $('#goSwans').onclick=()=>api.openStop('swans')
    $('#resume').onclick=close;$('#home').onclick=()=>{api.travel();close()};$('#atlasBtn').onclick=campus
    if($('#full'))$('#full').onclick=async()=>{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();close()}
  }
  function buildings(){
    const categories=[['校园地标',[0,1,35,22,36,6,44]],['教学区',[2,5,16,17,18,33,3,4,19,20,21,34,23,40,39]],['生活与运动',[14,41,24,25,7,37,38,10,42]],['学生宿舍',[8,9,11,12,13,15,26,27,28,29,30,31,32,43]]]
    const groups=categories.map(([title,ids],n)=>`<section class="district"><h3>${title}</h3><div class="grid">${ids.map(i=>cmd('site'+i,'Building2',sites[i].name)).join('')}${n===0?cmd('dock','Ship','景湖西阶',true):''}</div></section>`)
    const views=Object.entries(fieldViews).map(([id,[name]])=>cmd('field-'+id,'MapPin',name)).join('')
    panel('directory','Building2','校园去处',`<label class="search"><i data-i="Search"></i><input id="findSite" aria-label="搜索建筑或房间" placeholder="建筑、社团或房间" type="search"></label>${groups.join('')}<section class="district"><h3>校园漫步</h3><div class="stops">${views}</div></section><p id="noSites" hidden>找不到相符的建筑</p>`,campus)
    for(const id of Object.keys(fieldViews))$('#field-'+id).onclick=()=>{api.travel(fieldView(id));cameraLabel();close()}
    $('#noSites').insertAdjacentHTML('beforebegin',`<section class="district" id="officialStops"><h3>校图编号</h3><div class="stops">${mapGuide.map(p=>cmd('poi'+p.key,'MapPin',p.code+' '+p.name)).join('')}</div></section>`)
    for(const p of mapGuide)$('#poi'+p.key).onclick=()=>goToGuide(p)
    const teachingGroup=$('#site3').closest('.district')
    teachingGroup.insertAdjacentHTML('beforeend',`<div class="stops">${cmd('danceHall','DoorOpen','秋实堂一楼舞房')}</div>`);decorate()
    $('#danceHall').onclick=()=>{if(api.enter(sites[3],danceRoom,1)!==false)close()}
    $('#findSite').oninput=event=>{
      const term=searchable(event.target.value)
      for(const p of mapGuide)$('#poi'+p.key).hidden=!guideMatch(p,event.target.value)&&!searchable(p.name+' '+p.aliases).includes(term)
      $('#danceHall').hidden=!searchable('秋实堂一楼舞房 舞蹈室 形体室 排练室').includes(term)
      for(const [id,[name,,,,aliases]] of Object.entries(fieldViews))$('#field-'+id).hidden=!searchable(name+' '+aliases).includes(term)
      for(const site of sites){
        const options=site.rooms||roomNames(site,1)
        const extras={1:['支教队','支教','图书馆'],3:['机房','电脑房','电脑室','街舞队'],7:['动漫社','篮球','比赛','健身'],17:['期末考','考试'],20:['解剖实验室','解剖教室','局部解剖','系统解剖','心脏']}[site.id]||[]
        $('#site'+site.id).hidden=!buildingMatch(buildingLabels[site.id],term)&&![...options,...extras].some(text=>searchable(text).includes(term))
      }
      $('#dock').hidden=!searchable('景湖西阶划船龙舟').includes(term)
      for(const group of modal.querySelectorAll('.district'))group.hidden=!group.querySelector('button:not([hidden])')
      $('#noSites').hidden=!!modal.querySelector('.district:not([hidden])')
    }
    for(const site of sites)$('#site'+site.id).onclick=()=>rooms(site,1)
    $('#dock').onclick=()=>{api.travel(places[4]);close()}
  }
  function rooms(site,floor,selected=0){
    const dorm=site.type==='dorm',names=roomNames(site,floor)
    const levels=dorm?`<div class="row floors">${Array.from({length:site.block.levels},(_,n)=>cmd('floor'+(n+1),'',`${n+1} 楼`,n+1===floor)).join('')}</div>`:''
    panel('directory','Building2',site.name,`<p class="note">${dorm?'宿舍门禁　00:00 至 06:00':''}</p>${levels}<div class="grid">${names.map((name,i)=>cmd('room'+i,'DoorOpen',name)).join('')}</div><div class="foot">${cmd('front','MapPin','楼前')}${cmd('lobby','Building2','进入大堂',true)}</div>`,buildings)
    names.forEach((room,i)=>$('#room'+i).onclick=()=>{if(api.enter(site,room,floor)!==false)close()})
    if(api.rooftops.has(site.id)){
      $('#front').insertAdjacentHTML('beforebegin',cmd('rooftop','Sun','天台观景'));decorate()
      $('#rooftop').onclick=()=>{api.rooftop(site,floor);close()}
    }
    const wings=autumnWings.includes(site.id)||site.id===34?autumnWings:springWings.includes(site.id)?springWings:null
    if(wings){
      const floors=[...new Set([1,...names.map(teachingFloor).filter(Boolean),...(linksFrom(site.id).length?[2]:[])])].sort((a,b)=>a-b)
      const blocks=wings===autumnWings?[...wings,34]:wings
      const blockButtons=blocks.map((id,i)=>cmd('teachingWing'+id,'',id===34?'塔楼':`${i+1} 栋`,id===site.id)).join('')
      const floorButtons=[0,...floors].map(n=>cmd('teachingFloor'+n,'',n?`${n} 楼`:'全部',selected===n)).join('')
      $('.note').textContent=wings===springWings?'春华堂':'秋实堂'
      $('.note').insertAdjacentHTML('afterend',`<div class="row floors">${blockButtons}</div><div class="row floors">${floorButtons}</div>`)
      for(const id of blocks)$('#teachingWing'+id).onclick=()=>rooms(sites[id],1)
      for(const n of [0,...floors])$('#teachingFloor'+n).onclick=()=>rooms(site,n||floor,n)
      for(const [i,name] of names.entries()){
        const level=teachingFloor(name)
        $('#room'+i).hidden=!!selected&&level!==selected
      }
      if(site.id===3&&selected<=1){
        $('.grid').insertAdjacentHTML('beforeend',cmd('danceHall','DoorOpen','秋实堂一楼舞房'))
        $('#danceHall').onclick=()=>{api.enter(site,danceRoom,1);close()}
      }
    }
    if(!selected||selected===2)for(const gallery of linksFrom(site.id)){
      const to=gallery.exits.filter(e=>e.site!==site.id).map(e=>sites[e.site].name.slice(3)).join('、')
      const id='link'+gallery.id
      $('#front').insertAdjacentHTML('beforebegin',cmd(id,'Footprints','二层连廊 · '+to));decorate()
      $('#'+id).onclick=()=>{api.crossGallery(gallery,site);close()}
    }
    if(chunfengSites.includes(site.id)){
      $('.note').insertAdjacentHTML('afterend',`<div class="row floors">${chunfengSites.map((id,j)=>cmd('wing'+id,'',['北座','中座','南座'][j],site.id===id)).join('')}</div>`)
      for(const id of chunfengSites)$('#wing'+id).onclick=()=>rooms(sites[id],Math.min(floor,sites[id].block.levels))
      decorate()
    }
    if(site.type==='library'){
      $('.note').textContent=state.curfew?'开放时间　08:00 至 22:00':'全天开放'
      if(site.id===1){
        $('#front').insertAdjacentHTML('beforebegin',cmd('selectSeat','BookOpen','自助选座',true));decorate()
        $('#selectSeat').onclick=()=>selectSeat(site,state.inside?.site===site&&state.inside?.seats.length?state.inside.room:'自习室')
      }
    }
    $('#front').onclick=()=>{
      const approach=stairApproach(site.id)
      api.travel(approach?{...approach,name:site.name,field:true}:site);close()
    }
    $('#lobby').onclick=()=>{if(api.enter(site,'',floor)!==false)close()}
    if(dorm){
      for(let i=1;i<=site.block.levels;i++)$('#floor'+i).onclick=()=>rooms(site,i)
    }
  }
  function selectSeat(site,room){
    const areas=site.rooms.flatMap(name=>name==='研讨室'?Array.from({length:7},(_,i)=>`研讨室 ${i+1}`):studySeats(name).length?[name]:[])
    if(!areas.includes(room))room=areas[0]
    const seats=studySeats(room)
    panel('directory','BookOpen','自助选座',`<div class="seat-area"><select id="readingArea" aria-label="学习区域">${areas.map(a=>`<option ${a===room?'selected':''}>${a}</option>`).join('')}</select><span>游戏座位 · ${seats.length} 席</span></div><section id="seats" class="${seats.length===4?'small':''}">${seats.map(s=>cmd('seat-'+s.id,'',s.id)).join('')}</section>`,()=>rooms(site,1))
    $('#readingArea').onchange=e=>selectSeat(site,e.target.value)
    for(const s of seats)$('#seat-'+s.id).onclick=()=>{if(api.takeSeat(site,room,s.id)!==false)close()}
  }
  function directory(){if(state.inside)rooms(state.inside.site,state.inside.floor);else if(state.lookout)rooms(sites[22],1);else buildings()}
  function auntie(){
    const greeting=isRaining(state)?'外面下雨了，先在店里歇会儿吧。':state.hour<10?'早呀！第一节课前，记得吃点热乎的。':state.hour>=18?'这么晚还去自习啊？记得早点回去休息。':'从春霖园过来的吧？饭团刚热好，豆浆也还有。'
    panel('talk','MessageCircle','红阿姨',`<p class="speech" id="reply"></p><div class="grid">${cmd('breakfast','Sun','来份饭团和豆浆')}${cmd('askTree','MapPin','许愿树在哪儿？')}${cmd('askStudy','BookOpen','去图书馆自习')}${cmd('bye','Check','谢谢阿姨')}</div>`)
    dialog.className='compact';$('#reply').textContent=greeting+' 关东煮刚好入味，十二块的汤面和炸鸡块套餐也有。'
    $('#breakfast').insertAdjacentHTML('beforebegin',cmd('seven-hot','Heart','热食 · 点单',true));decorate()
    $('#seven-hot').onclick=()=>commerce.use(state.inside.locations.find(p=>p.kind==='commerce'&&p.section==='quick'))
    $('#breakfast').onclick=()=>{
      $('#reply').textContent='拿好啦，小心烫。别光顾着赶路，慢慢吃。'
        $('#breakfast').textContent='已拿到早餐';$('#breakfast').disabled=true;audio.sound('confirm')
    }
    $('#askTree').onclick=()=>{
      $('#reply').textContent='去校图上 16 号湿地公园，沿倚云居那边的小路上坡。看见树枝上挂着小红牌的那棵，就是许愿树啦。'
      $('#askTree').textContent='带我到上山的路口';$('#askTree').onclick=()=>{api.travel(fieldView('wish'));close()}
      $('#bye').textContent='去许愿树';$('#bye').onclick=()=>goToGuide(wishPoint)
    }
    $('#askStudy').onclick=()=>{if(api.enter(sites[1],'自习室')!==false)close()};$('#bye').onclick=close
  }
  function wish(){
    panel('wish','Tags','树下的许愿牌',`<form id="wishForm"><textarea id="wishText" maxlength="40" rows="3" aria-label="心愿" placeholder="写下心愿"></textarea><div class="row"><p id="wishInfo">仅保存在本机</p><output id="wishCount"></output></div><div class="foot">${state.wish?'<button id="unhang" type="button" class="cmd" title="取下许愿牌"><i data-i="Trash2"></i>取下</button>':''}<button id="hang" type="submit" class="cmd primary"><i data-i="Check"></i>挂上许愿牌</button></div></form>`)
    dialog.className='compact'
    const text=$('#wishText');text.value=state.wish
    text.oninput=()=>{$('#wishCount').value=`${text.value.length} / 40`;$('#hang').disabled=!text.value.trim()}
    text.oninput()
    const finish=value=>{
      const saved=api.hangWish(value);audio.sound('notify')
      if(saved)close();else $('#wishInfo').textContent='浏览器未开放存储，仅在本次漫游有效。'
    }
    $('#wishForm').onsubmit=e=>{e.preventDefault();if(text.value.trim())finish(text.value.trim())}
    if($('#unhang'))$('#unhang').onclick=()=>finish('')
  }
  const outdoors=[['迎新志愿者','我刚从行政楼回来。要一起去学生办吗？',1],['摄影社同学','我想去桥顶拍一张塔影。',5],['图书馆助理','今天的还书车已经回到图书馆了。',3],['校园向导','我最常在紫荆坛和朋友碰头。',2],['课代表','春华堂的同学已经下课了。',7],['划艇社同学','图书馆西边的石阶旁停着龙舟。',4],['校史志愿者','沿着虹桥向西就是凌云塔。',6],['篮球队员','我们待会在综合馆练球。',9],['实验课助教','我要回秋实堂整理今天的课堂笔记。',8]]
  outdoors.push(['书院同学','我刚从宿舍骑过来，待会到图书馆借本书。',3],['美术社同学','我们在湖边画塔影。黄昏的水面会变成金色。',4])
  function talk(i,person){
    const h=state.inside
    const lines={office:['值班老师','今天想去哪个部门办事？'],library:['图书管理员','想找一个安静的位置吗？可以去自习室看看。'],dorm:h?.room?['室友','我挑了靠阳台的床。书桌旁边还有位置放你的书。']:['书院助理','你要找哪个房间？我这里有楼层名录。'],food:['食堂师傅','烧味刚出炉，还有新煲的糖水。'],gym:['校队队长','下课后我们在球场集合。'],tower:['讲解员','楼上的展览有景湖和校园航拍。'],lab:['实验课老师','今天的研讨在楼里举行。']}
    if(h?.site.type==='dorm'&&h.room&&!h.room.includes('宿舍'))lines.dorm=['书院同学','一楼有几间共用的活动室，楼上是寝室。']
    lines.clinic=['前台工作人员','候诊区在大厅旁边。']
    lines.shop=['店员','文具和课本在两边的架子上。']
    lines.rotunda=['展廊志愿者','圆厅里有一圈校园照片，从门口沿着柱子走一圈就能看到。']
    lines.staff=['值班老师','这里是教工公寓，前面是公共休息区。']
    const [name,original,dest]=i<0?lines[h.site.type]||['同班同学','我来找自习的位置，一起看看教室吧。']:outdoors[i]
    const words=state.npcReactions?.line(name,original,person)??original
    panel('talk','MessageCircle',name,`<p class="speech">${words}</p><div class="foot">${cmd('bye','Check','再见')}${cmd('showDir',i<0?'Building2':'Footprints',i<0?'楼层与房间':'一起去'+places[dest].name,true)}</div>`)
    dialog.className='compact';$('#bye').onclick=close;$('#showDir').onclick=()=>i<0?directory():goToGuide(places[dest])
  }
  function visitor(i){
    const [name,line,meaning,dest]=[
      ['Maya','Is the library open to visitors today?','我想看看图书馆，今天还开着吗？',3],
      ['Leo','Where can I see a dragon boat?','听说景湖有龙舟，在哪边能看到？',4],
      ['Noor','Do the black swans come ashore?','我在湖面看见两只黑天鹅，它们也会上岸吗？',4],
      ['Sam','I am here for a student exchange. Where is Chunhua Hall?','我是来交流的，春华堂怎么走？',7],
      ['Lina','I’m sketching the campus. Is there a good view of the tower?','我在画校园速写，哪里能看见凌云塔？',6]
    ][i]
    const known=state.memory.get('visitor'+i)
    const answer=[state.curfew?'开放时间是早八点到晚十点。':'全天开放。','去图书馆西阶吧。','去景湖东阶看看吧。','我帮你标出春华堂。','我带你找凌云塔。'][i]
    panel('visitor','MessageCircle',name+' · 国际访客',`<p class="speech" lang="en">${known?'Good to see you again! ':''}${line}</p><p class="note">${meaning}</p><div class="foot">${cmd('bye','Check','再见')}${cmd('showDir','MapPin',answer,true)}</div>`)
    $('#bye').onclick=close;$('#showDir').onclick=()=>{state.memory.set('visitor'+i);$('#showDir').remove();$('.speech').textContent='Thank you! See you around campus.';$('.note').textContent='谢谢你，我们校园里再见。'}
  }
  function soundLabel(){
    try{localStorage.setItem(soundPreference,audio.enabled?'on':'off')}catch{}
    $('#sound').replaceChildren(icon(audio.enabled?'Volume2':'VolumeX'))
    $('#sound').title=audio.enabled?'关闭音效':'打开音效';decorate()
  }
  function classroom(tab,side){return openClassroom({inside:state.inside,panel,close,takeSeat:api.takeSeat},tab,side)}
  function roomTools(){
    const h=state.inside
    if(!h)return
    if(classroom()){
      roomsLife.menu()
      if(/形体|舞房/.test(h.room)){
        $('#classroom').insertAdjacentHTML('afterbegin',cmd('solo','PersonStanding','自由跳舞',true));decorate()
        $('#solo').onclick=()=>{state.pose='dance';close()}
      }
      return
    }
    const menu=h.locations.filter(l=>!['service','book','seat'].includes(l.kind))
    const switches=h.controls.map(c=>`<label class="envSwitch">${c.label}<input id="room-${c.id}" ${c.colors?'type="color"':'type="checkbox" role="switch"'}></label>`).join('')
    const seats=h.locations.filter(l=>l.kind==='seat')
    panel('roomTools','SlidersHorizontal',h.room||h.site.name,`<div id="environment"><section>${switches}</section></div><div class="grid">${menu.map((p,i)=>cmd('indoor'+i,'',p.label)).join('')}${seats.length?cmd('pickChair','',state.meal?'选座享用'+state.meal:'选择座位'):''}${h.seats.length?cmd('readBook','BookOpen','自习选座'):''}${/形体|舞房/.test(h.room)?cmd('solo','PersonStanding','自由跳舞'):''}</div>`)
    roomsLife.menu()
    if(h.stairs.length){
      $('#environment').insertAdjacentHTML('beforebegin',`<div class="grid stairLinks">${h.stairs.map(n=>cmd('stairs'+n,'Footprints',`走楼梯去 ${n} 楼`)).join('')}</div>`)
      decorate()
      for(const n of h.stairs)$('#stairs'+n).onclick=()=>{close();api.climb(n)}
    }
    if(h.decor){
      const {slots,styles}=h.decor
      $('#environment').insertAdjacentHTML('beforebegin',`<details class="arrange"><summary>整理书桌与换装</summary>
        <div id="shirts">${outfits.map(([name,c],i)=>`<button title="${name}" style="background:#${c.toString(16)}" data-shirt="${i}"></button>`).join('')}</div>
        <div class="grid">${slots.map((s,i)=>`<label>${s.label}<select id="decor${i}">${styles.map((name,n)=>`<option value="${n}">${name}</option>`).join('')}</select></label>`).join('')}</div>
        <div class="grid">${menu.filter(p=>p.kind==='desk').map((p,i)=>cmd('pc'+i,'BookOpen',`${i+1} 号电脑自习`)).join('')}</div></details>`)
      const swatches=document.querySelectorAll('[data-shirt]')
      appearanceButton($('.arrange summary'),'afterend',roomTools)
      const select=i=>swatches.forEach((b,n)=>b.setAttribute('aria-pressed',i===n))
      select(state.memory.get('shirt')||0)
      swatches.forEach((b,i)=>b.onclick=()=>{api.wear(i);select(i)})
      slots.forEach((s,i)=>{const el=$('#decor'+i);el.value=s.value;el.onchange=()=>s.choose(+el.value)})
      menu.filter(p=>p.kind==='desk').forEach((p,i)=>$('#pc'+i).onclick=()=>{close();api.sit(p)})
      decorate()
    }
    for(const c of h.controls){
      const el=$('#room-'+c.id)
      if(c.colors)el.value=c.value
      else el.checked=c.active
      el.oninput=()=>{
        c.set(c.colors?el.value:el.checked)
        if(c.colors)try{localStorage.setItem(`smu:decor:${h.site.id}:${h.room}:${c.id}`,c.value)}catch{}
        audio.sound('confirm')
      }
    }
    menu.forEach((p,i)=>$('#indoor'+i).onclick=()=>interactAt(p))
    if(seats.length)$('#pickChair').onclick=()=>{
      panel('roomTools','PersonStanding','选择座位',`<div class="grid">${seats.map((p,i)=>cmd('seat'+i,'',`${i+1} 号 · ${p.label}`)).join('')}</div>`,roomTools)
      seats.forEach((p,i)=>$('#seat'+i).onclick=()=>interactAt(p))
    }
    if(h.seats.length)$('#readBook').onclick=()=>{
      if(h.site.id===1)return selectSeat(h.site,h.room)
      panel('roomTools','BookOpen','自习选座',`<div class="grid">${h.seats.map((s,i)=>cmd('read'+i,'',s.id)).join('')}</div>`,roomTools)
      h.seats.forEach((s,i)=>$('#read'+i).onclick=()=>{api.takeSeat(h.site,h.room,s.id);close()})
    }
    if($('#solo'))$('#solo').onclick=()=>{state.pose='dance';close()}
  }
  function interactAt(p){
    const h=state.inside
    if(p.kind==='commerce')return commerce.use(p)
    if(p.kind==='food'||p.kind==='shop'){
      const choices=p.kind==='food'?[p.label]:p.label==='休闲零食'?['海苔饭团','牛奶','苏打饼干']:['车仔面','鱼蛋','关东煮']
      panel('order','Heart',p.label,`<div class="grid">${choices.map((name,i)=>cmd('order'+i,'',name)).join('')}</div><p class="speech" id="bill"></p><div class="foot">${cmd('pay','Check','刷校园卡',true)}</div>`,roomTools)
      let order
      choices.forEach((name,i)=>$('#order'+i).onclick=()=>{order=name;$('#bill').textContent='已选 · '+name})
      $('#order0').click()
      $('#pay').onclick=()=>{
          state.meal=order;audio.sound('cash');state.memory.set('dining')
        panel('order','Check','已取餐',`<p class="speech">${order}</p><div class="foot">${h.locations.some(a=>a.kind==='seat')?cmd('eatHere','PersonStanding','选座就餐'):''}${cmd('eatNow','Heart','现在享用',true)}</div>`)
        if($('#eatHere'))$('#eatHere').onclick=()=>{roomTools();$('#pickChair').click()}
        $('#eatNow').onclick=()=>{close();api.eat()}
      };return
    }
    if(p.kind==='piano'){
      const notes=[0,2,4,5,7,9,11,12,14,16,17,19,21,23,24]
      panel('piano','Volume2','钢琴',`<div class="piano">${notes.map((n,i)=>`<button aria-label="琴键 ${i+1}">${'CDEFGAB'[i%7]}</button>`).join('')}</div>`,p.label?roomTools:activities)
      document.querySelectorAll('.piano button').forEach((b,i)=>{
        const play=()=>audio.sound('piano',{semitones:notes[i]})
        b.onpointerdown=play;b.onclick=e=>{if(!e.detail)play()}
      });return
    }
    if(p.kind==='service')return directory()
    close()
    if(p.kind==='basketball')api.start('basket')
    else if(p.kind==='fitness')api.start('gym')
    else if(p.kind==='badminton')api.start('badminton',p)
    else if(p.kind==='book'||!p.kind){
      const seat=h.seats[0]
      if(seat)api.takeSeat(h.site,h.room,seat.id)
      else state.pose='read'
    }else api.rest(p)
  }
  const brake=$('#brake')
  brake.onpointerdown=e=>{state.brake=true;api.capture(e)}
  brake.onpointerup=brake.onpointercancel=brake.onlostpointercapture=()=>{state.brake=false}
  $('#brake').oncontextmenu=e=>e.preventDefault()
  function cameraLabel(){
    const button=$('#view')
    button.title=state.first?'第三人称':state.bike&&!state.sideView?'单车侧视':'第一人称'
    button.setAttribute('aria-label',button.title)
    button.classList.toggle('active',state.first||state.sideView)
  }
  const actions={
    tankFire:api.fire,
    view(){
      if(state.bike&&!state.first&&!state.sideView)state.sideView=true
      else{state.first=!state.first;state.sideView=false}
      cameraLabel()
    },
    directory,transport,college,roomTools,bag:commerce.bag,overview:api.overview,leave:api.leave,interact(){state.near?.act()},
    weather(){
      environmentPanel({state,panel,cmd,close,audio,onChange(s,key){
        if(key==='quality'){
          const auto=$('#autoQuality')
          if(auto.checked){auto.checked=false;auto.oninput?.()}
          api.resize()
        }
        if(key==='sound')soundLabel()
      }})
      $('#env-quiet').parentElement.insertAdjacentHTML('afterend','<label class="envSwitch">图书馆夜间闭馆<input type="checkbox" id="curfew" role="switch"></label>')
      $('#curfew').checked=!!state.curfew;$('#curfew').onchange=e=>state.curfew=e.target.checked
    },
    map:campus,journal,pause,snap:api.photo,jump:api.jump,pose:api.pose,multiplayer:api.multiplayer,party:api.party,
    sound(){audio.toggle(!audio.enabled);soundLabel()},
    time(){
      if(state.blockGuestClock?.())return
      state.syncClock=false
      const h=state.hour;state.hour=h<6?10.5:h>=22?.25:h>=19?22.25:h>=17?21:17.75
    },
    bike(){
      if(state.boat||state.inside||state.lookout||state.deck||state.fall)return
      api.changeMode(state.mode==='walk'?'bike':'walk');cameraLabel()
      $('#bike').classList.toggle('active',state.bike);$('#bike').title=state.bike?'下车':'骑单车'
      $('#run').title=state.bike?'切换加速':'切换奔跑';decorate();audio.sound('confirm')
    },
    run(){state.run=!state.run;$('#run').classList.toggle('active',state.run)}
  }
  for(const [id,fn] of Object.entries(actions))$('#'+id).onclick=()=>{fn();document.activeElement?.blur()}
  const hudControls=hud({state,api,actions})
  const atlas=maps(trees,state,api,campus)
  const fireButton=$('#tankFire')
  const alert=document.createElement('div'),alertText=document.createElement('span'),stars=document.createElement('span')
  stars.id='securityStars';stars.setAttribute('aria-hidden','true');stars.hidden=true
  alert.id='securityStatus';alert.hidden=true;alert.append(icon('ShieldAlert'),stars,alertText);$('#game').append(alert)
  function shortcut(key){
    if(dialog.open){if(key===focused)close();return}
    actions[key]?.()
  }
  function update(t,speed){
    const {inside,near,boat,hour}=state
    atlas.update()
    fireButton.hidden=!state.tank
    fireButton.disabled=!state.saluteReady
    alert.hidden=!state.securityLabel
    const count=state.securityStars||0
    if(stars.textContent.length!==count){stars.hidden=!count;stars.textContent='★'.repeat(count)}
    alert.classList.toggle('warning',!!state.securityWarning)
    if(!alert.hidden&&alertText.textContent!==state.securityLabel)alertText.textContent=state.securityLabel
    const riding=boat||state.mode!=='walk'
    $('#roomTools').hidden=!inside||!!inside.stairTo||!!state.rest
    $('#pose').hidden=riding||!!state.swim||!!state.fall||!!state.rest
    $('#run').hidden=!!state.rest
    $('#speed').hidden=!riding||!state.showSpeed;$('#brake').hidden=!riding
    if(riding)$('#speed b').textContent=(speed*3.6).toFixed(1)
    const location=inside?(inside.room===danceRoom?'秋实堂 · 一楼舞房':inside.site.name+' · '+(inside.room||inside.floor+' 楼大堂')):
      state.deck?.roof?.name||state.deck?.gallery?.name||(state.swim?'景湖 · 游泳':boat?'景湖 · 划船':state.lookout?'凌云塔 · 观景台':state.arrival?.name||'校园步道')
    const place=state.tank?'履带坦克 · '+location:location
    if($('#place').textContent!==place)$('#place').textContent=place
    const vehicleMode=state.tank?'tank':state.mode
    if($('#transport').dataset.mode!==vehicleMode){
      const [,glyph,text]=modes.find(([id])=>state.mode===id)
      $('#transport').dataset.mode=vehicleMode;$('#transport').replaceChildren(icon(state.mode==='walk'?'Route':glyph))
      $('#transport').title='出行方式 · '+(state.tank?'礼炮坦克':text);$('#bike').title=state.mode==='walk'?'骑单车':'下车'
      $('#run').title=state.mode==='walk'?'切换奔跑':'切换加速';decorate()
    }
    cameraLabel()
    const timeText=[Math.floor(hour),Math.floor(hour*60)%60].map(n=>String(n).padStart(2,'0')).join(':')
    if($('#time b').textContent!==timeText){$('#time b').textContent=timeText;$('#time svg').replaceWith(icon(hour<6||hour>=19?'Moon':hour>=17?'Sunset':'Sun'))}
    $('#leave').hidden=!inside&&!state.deck;$('#transport').hidden=$('#bike').hidden=!!inside||boat||!!state.swim||!!state.deck;$('#jump').hidden=boat||!!state.swim||!!state.deck||!!state.rest||state.mode!=='walk';$('#bike').classList.toggle('active',state.mode!=='walk')
    document.body.classList.toggle('lookout',state.lookout)
    const action=$('#interact');action.hidden=!near
    if(near&&action.dataset.label!==near.label){
      const glyph=near.icon||(near.rider?(near.rider.mode==='bike'?'Bike':'Scooter'):
        /播种|浇水|收获|小白菜|胡萝卜|番茄/.test(near.label)?'Sprout':near.seat||near.label==='自助选座'?'BookOpen':/交谈|阿姨/.test(near.label)?'MessageCircle':near.label.includes('许愿')?'Tags':near.label.includes('船')||boat?'Ship':'DoorOpen')
      action.dataset.label=near.label;action.replaceChildren(icon(glyph),near.label)
      // Anything with wheels answers to F, the rest to E.
      action.toggleAttribute('data-ride',!!near.ride)
    }
    document.body.classList.toggle('indoor',!!inside)
    document.body.classList.toggle('onDeck',!!state.deck)
    audio.step(t,speed,state.mode!=='walk')
  }
  return {panel,cmd,close,journal,specialWarning,activities,notice,clearNotice,seeds,swans,life,invite,lesson,towerWind,hideWind,shortcut,update,talk,visitor,guard,directory,selectSeat,wish,auntie,campus,story,dinner,closed,chime:audio.chime,sound:audio.sound,audio,soundtrack,interactAt,classroom,roomTools,roomsLife,commerce,hudControls,
    onPanelClose(fn){clearPanel=fn}}
}
