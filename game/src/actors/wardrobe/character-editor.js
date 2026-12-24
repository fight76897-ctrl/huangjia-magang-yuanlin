import * as T from 'three'
import {createElement,RotateCcw,Shuffle,Save,Check,RotateCw,ZoomIn,ZoomOut,Bookmark} from 'lucide'
import {student,gaitPhase} from '../player/people.js'
import {crankAngle} from '../../vehicles/bicycle/cycling.js'
import {closetKey as slots} from './hair-styles.js'
import {gaitSpeeds,speeds} from '../../physics/movement/motion.js'
import {cuts,fields,layerNames,lowerNames,lowerFor,lowerChoices,shoes,jackets,backNames,colors,designNames,hairColors} from './character-look.js'
import './character-editor.css'

const labels=['眼镜','手表','耳机','帽子','口罩','校园卡','胸牌','听诊器','医学教材']
const options={layer:['上衣',layerNames],design:['花色',designNames],outer:['外套',jackets],lower:['下装',lowerNames],shoe:['鞋子',shoes],bag:['背包',backNames]}
const palettes={hairTint:['发色',hairColors],tint:['上衣颜色',colors],pantsTint:['裤装颜色',colors.slice(5)]}
export const looks=[
  ['清爽日常上课',{}],['运动场跑步',{layer:4,outer:1,lower:4,bag:4,access:6,shoe:3,tint:0x254942}],
  ['医学生白大褂',{layer:2,outer:4,lower:1,bag:4,access:194,shoe:2}],['图书馆自习',{layer:6,bag:2,access:259,tint:0xaab39b}],
  ['夏季校园',{layer:1,lower:2,shoe:1,bag:3,access:10}],['秋冬休闲',{layer:3,lower:1,access:6,tint:0x635477}],
  ['学院活动服',{layer:4,tint:0x66ae94,bag:1,access:34}],['宿舍休闲服',{layer:1,lower:4,shoe:1,bag:4,access:0,tint:0x97d5ea}],
  ['正式答辩服',{layer:2,lower:1,shoe:2,bag:4,access:3,tint:0xe7ebf1}],['毕业学士服',{outer:5,layer:2,lower:1,bag:4,access:2,shoe:2}],
  ['海边条纹',{layer:1,design:1,tint:0x8fa9c4,lower:2,pantsTint:0xb9a07a,shoe:1,bag:3}],['插肩棒球',{layer:1,design:4,tint:0xe7ebf1,lower:0,shoe:0,bag:4,access:10}],
  ['格纹衬衫',{layer:2,design:9,tint:0xf3e2b3,lower:0,shoe:2,bag:2}],['提花毛衣',{layer:7,design:11,tint:0x7c2f3b,lower:1,pantsTint:0xb9a07a,shoe:2,bag:4}],
  ['早八续命卫衣',{layer:3,design:7,tint:0x343d4b,lower:4,shoe:3,bag:0}],['碎花夏日',{layer:2,design:10,tint:0xa9d3c2,lower:1,pantsTint:0xe7ebf1,shoe:1,bag:2}]
]
export function sanitize(input,female){
  const next={...fields}
  for(const key in fields){
    const value=input?.[key]
    if(!Number.isInteger(value)||value<0)continue
    if(key==='tint'||key==='pantsTint'){if(colors.includes(value))next[key]=value;continue}
    const count=key==='hair'?cuts[+female].length:key==='access'?512:key==='helmet'?2:key==='hairTint'?3:options[key][1].length
    if(value<count)next[key]=value
  }
  next.lower=lowerFor(next.lower,female)
  return next
}
let studio
function fittingRoom(){
  if(studio)return studio
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true}),camera=new T.PerspectiveCamera(32,1,.04,30)
  const scene=new T.Scene(),hero=student(scene,0xfffbef,0x22475b,true)
  scene.background=new T.Color(0xe5e9e8)
  const key=new T.DirectionalLight(0xfff5eb,2.17),rim=new T.DirectionalLight(0xeaf6ff,1.38)
  key.position.set(3,5,-4);rim.position.set(-3,3,2)
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
  key.castShadow=true;key.shadow.mapSize.setScalar(512)
  Object.assign(key.shadow.camera,{left:-2,right:2,bottom:-2,top:2,near:.1,far:12})
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.radius=2.6;key.shadow.normalBias=.006;key.shadow.bias=-.00016;key.shadow.intensity=.64
  scene.add(key,key.target,rim,new T.HemisphereLight(0xffffff,0xded8d4,1.82))
  // The standalone studio has its own key. Exclude the legacy ground decal.
  const decal=hero.root.children.find(o=>o.isMesh&&o.geometry.type==='PlaneGeometry'&&o.material.transparent&&o.material.map?.isDataTexture)
  decal?.layers.disableAll()
  const floor=new T.Mesh(new T.PlaneGeometry(18,18),new T.MeshStandardMaterial({color:0xd6dfdf}))
  floor.rotation.x=-Math.PI/2;floor.position.y=-.003;floor.receiveShadow=true;scene.add(floor)
  const face=hero.root.getObjectByName('Portrait').userData
  renderer.setPixelRatio(Math.min(1.6,devicePixelRatio));renderer.domElement.id='fitPreview'
  studio={renderer,camera,scene,hero,face,floor,key};return studio
}
export function editAppearance({panel,close,api,state,back}){
  const female=!!state.memory.get('female'),hair=cuts[+female],{renderer,camera,scene,hero,face,floor,key}=fittingRoom()
  hero.root.position.setScalar(0);hero.avatar.reset()
  const canvas=renderer.domElement,lowers=lowerChoices(female)
  const select=(id,title,list)=>`<label>${title}<select id="fit-${id}">${list.map((s,i)=>id==='lower'&&!lowers.includes(i)?'':`<option value="${i}">${s}</option>`).join('')}</select></label>`
  let draft=sanitize(api.look(),female),saved=[]
  try{const items=JSON.parse(localStorage.getItem(slots));if(Array.isArray(items))saved=items.slice(0,3)}catch{}
  const toolbar=(id,label)=>`<button id="fit-${id}" title="${label}" aria-label="${label}"></button>`
  panel('appearance','PersonStanding','角色外观',`<section id="fitting">
    <div id="fitStage"><div class="fitViewport"></div><div class="fitTools">${toolbar('rotate','旋转 45°')}${toolbar('zoom','查看面部')}
      <select id="fit-motion" aria-label="预览动作"><option>站立</option><option>步行</option><option>慢跑</option><option>奔跑</option><option>自行车</option></select></div></div>
    <div class="fitControls"><div class="fitTop">${select('set','套装',[...looks.map(x=>x[0]),'自由搭配'])}${toolbar('shuffle','随机穿搭')}${toolbar('reset','恢复模板')}</div>
    <div class="fitRows">${select('hair','发型',hair)}${Object.entries(options).map(([key,[name,opts]])=>select(key,name,opts)).join('')}</div>
    ${Object.entries(palettes).map(([id,[label,tones]])=>`<div class="fitColors"><span>${label}</span><div>${tones.map((tone,i)=>`<button title="${id==='hairTint'?['黑色','深棕色','栗棕色'][i]:['米白','晴空蓝','珊瑚红','竹青','暖黄','浅绿','松绿','紫灰','深蓝','砂岩','银灰','炭黑','雾蓝','豆沙粉','奶油黄','薄荷','酒红','卡其','牛仔蓝'][colors.indexOf(tone)]}" data-color="${id}" value="${id==='hairTint'?i:tone}" style="background:#${tone.toString(16).padStart(6,'0')}"></button>`).join('')}</div></div>`).join('')}
    <div class="fitExtras">${labels.map((name,i)=>`<label><input type="checkbox" value="${i}">${name}</label>`).join('')}<label><input id="fit-helmet" type="checkbox">骑行头盔</label></div>
    <div class="fitSave">${select('slot','我的搭配',['方案一','方案二','方案三'])}${toolbar('store','保存方案')}${toolbar('load','使用方案')}<output id="fit-status"></output></div>
    </div><footer><button id="fit-cancel" class="cmd">取消</button><button id="fit-apply" class="cmd primary">应用穿搭</button></footer></section>`,back)
  const section=document.querySelector('#fitting'),node=id=>section.querySelector('#fit-'+id)
  const icon=(id,glyph)=>node(id).prepend(createElement(glyph,{'aria-hidden':'true'}))
  for(const [id,glyph] of Object.entries({rotate:RotateCw,zoom:ZoomIn,shuffle:Shuffle,reset:RotateCcw,store:Save,load:Bookmark,apply:Check}))icon(id,glyph)
  const stage=section.querySelector('.fitViewport');stage.append(canvas);face.setGender(female)
  const skull=hero.avatar.model.getObjectByName('Skull'),focus=new T.Vector3(),motion=node('motion')
  let angle=0,zoom=false,start=0,phase=0,last=0
  const checkboxes=section.querySelectorAll('.fitExtras input:not(#fit-helmet)'),buttons=section.querySelectorAll('[data-color]')
  const refresh=(set=looks.length)=>{
    Object.assign(face,draft);node('set').value=set
    for(const key of ['hair',...Object.keys(options)])node(key).value=draft[key]
    buttons.forEach(b=>b.setAttribute('aria-pressed',Number(b.value)===draft[b.dataset.color]));checkboxes.forEach(b=>b.checked=!!(draft.access&1<<Number(b.value)))
    node('helmet').checked=!!draft.helmet;node('load').disabled=!saved[+node('slot').value]
  }
  for(const key of ['hair',...Object.keys(options)])node(key).onchange=()=>{draft[key]=+node(key).value;refresh()}
  checkboxes.forEach(b=>b.onchange=()=>{draft.access^=1<<Number(b.value);refresh()})
  node('helmet').onchange=()=>{draft.helmet=+node('helmet').checked;refresh()}
  buttons.forEach(b=>b.onclick=()=>{draft[b.dataset.color]=+b.value;refresh()})
  node('set').onchange=()=>{const i=+node('set').value;if(i===looks.length)return;draft={...fields,...looks[i][1],hair:draft.hair,hairTint:draft.hairTint};refresh(i)}
  node('reset').onclick=()=>{draft={...fields};refresh(0)}
  node('shuffle').onclick=()=>{
    const rand=n=>Math.floor(Math.random()*n)
    draft={...fields,hair:rand(hair.length),hairTint:rand(3),layer:rand(8),design:rand(designNames.length),lower:lowers[rand(lowers.length)],bag:rand(5),shoe:rand(4),access:rand(8),tint:colors[rand(colors.length)],pantsTint:rand(3)?colors[5+rand(colors.length-5)]:0};refresh()
  }
  node('store').onclick=()=>{
    saved[+node('slot').value]={...draft}
    try{localStorage.setItem(slots,JSON.stringify(saved));node('status').value='已保存'}catch{node('status').value='存储不可用'}
    node('load').disabled=false
  }
  node('slot').onchange=()=>{node('load').disabled=!saved[+node('slot').value];node('status').value=''}
  node('load').onclick=()=>{draft=sanitize(saved[+node('slot').value],female);refresh()}
  node('apply').onclick=()=>{api.applyLook(draft);close()};node('cancel').onclick=back||close
  node('zoom').onclick=()=>{
    zoom=!zoom
    const button=node('zoom')
    button.replaceChildren();icon('zoom',zoom?ZoomOut:ZoomIn)
    button.title=zoom?'全身预览':'查看面部';button.setAttribute('aria-label',button.title)
  }
  node('rotate').onclick=()=>angle+=Math.PI/4
  canvas.onpointerdown=e=>{start=e.clientX;canvas.setPointerCapture(e.pointerId)}
  canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId)){angle+=(e.clientX-start)*.014;start=e.clientX}}
  const resize=new ResizeObserver(()=>{const w=stage.clientWidth,h=stage.clientHeight;if(w&&h){renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}})
  resize.observe(stage)
  refresh()
  function draw(now){
    if(!section.isConnected){resize.disconnect();if(canvas.parentElement===stage)canvas.onpointerdown=canvas.onpointermove=null;return}
    const t=now*.001,dt=Math.min(.05,t-last);last=t
    const i=motion.selectedIndex,speed=[0,gaitSpeeds.walk,gaitSpeeds.jog,gaitSpeeds.run,speeds.bike.cruise][i],bike=i===4
    phase+=bike?crankAngle(speed*dt):gaitPhase(speed*dt,speed)
    hero.root.position.z-=dt*speed
    hero.animate(t,phase,speed,bike,0,false,false,false,null,{forward:1})
    const z=hero.root.position.z,scale=hero.avatar.model.scale.y
    if(zoom){skull.getWorldPosition(focus);focus.y+=.06*scale}
    else focus.set(0,bike?.85:.88*scale,z)
    const distance=zoom?.83*scale:bike?4.31:(i?4.05:3.69)*scale
    const dist=distance*Math.max(1,(zoom?.77:bike?.89:i?.74:.54)/camera.aspect)
    camera.position.set(focus.x+dist*Math.sin(angle),focus.y+(zoom?.016:.26),focus.z-dist*Math.cos(angle))
    camera.lookAt(focus);floor.position.z=key.target.position.z=z;key.position.z=z-4
    renderer.render(scene,camera);requestAnimationFrame(draw)
  }
  requestAnimationFrame(draw)
}
