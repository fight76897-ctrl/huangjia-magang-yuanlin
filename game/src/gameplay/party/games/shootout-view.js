import * as T from 'three'
import {createElement,Crosshair,Repeat2} from 'lucide'
import {part} from '../../../actors/avatar/avatar-mesh.js'
import {gunPose} from '../../../actors/animation/upper-body.js'
import {mouseLook} from '../../interaction/mouse-look.js'
import {weapons,eyeHeight,orient} from './rifle-rules.js'
import './shootout.css'

const {clamp,damp}=T.MathUtils
const text=(el,value)=>{if(el.textContent!==value)el.textContent=value}
const tipZ=[-.695,-.965]
const rifle=(color,long)=>({block,line})=>{
  const grip=0x17191b,metal=long?0x303235:0x393e43,edge=long?0x393a3b:0x50565b
  block(grip,0,0,.127,.092,.108,.285,.012)
  block(metal,0,.006,-.092,.105,.121,.35,.014)
  block(grip,0,.005,-.36,.084,.081,.24,.009)
  for(const s of [-1,1]){
    block(color,s*.052,.018,-.082,.018,.076,.255,.006,[-.07,0,0])
    block(color,s*.047,.016,.103,.014,.064,.084,.004,[.14,0,0])
    block(long?color:edge,s*.048,.01,-.372,.012,.059,.18,.004)
    for(let i=0;i<5;i++)block(grip,s*.055,.014,-.303-i*.034,.006,.035,.015,0,[.32,0,0])
    for(const z of [-.174,.006])line(grip,[s*.061,.026,z],[s*.064,.026,z],.007,.007,6)
    for(let j=0;j<3;j++)block(metal,s*.062,.011,-.04-j*.022,.003,.041,.009,0,[-.42,0,0])
  }
  block(grip,0,-.095,.016,.064,.145,.062,.007,[.25,0,0])
  block(metal,0,-.13,-.128,.065,.19,.087,.008,[-.16,0,0])
  block(grip,0,-.205,-.116,.068,.023,.09,.005,[-.16,0,0])
  block(grip,0,.068,-.145,.078,.019,.49,.004)
  for(let i=0;i<11;i++)block(metal,0,.081,.069-i*.041,.068,.011,.024)
  if(long){
    line(metal,[0,.148,.042],[0,.148,-.326],.046,.052,16)
    for(const z of [.054,-.018,-.22,-.331]){
      line(grip,[0,.148,z+.019],[0,.148,z-.019],.064,.064,16)
      line(edge,[0,.148,z+.007],[0,.148,z-.004],.066,.066,16)
    }
    line(0x161c20,[0,.148,.074],[0,.148,.069],.05,.05,20)
    line(0x354149,[0,.148,.075],[0,.148,.074],.043,.043,20)
    line(grip,[0,.183,-.103],[0,.228,-.103],.031,.03,12)
    line(edge,[0,.216,-.103],[0,.22,-.103],.032,.032,12)
    for(const z of [-.022,-.218])block(grip,0,.1,z,.068,.035,.044)
  }else{
    block(grip,0,.098,-.065,.092,.026,.103,.005)
    for(const s of [-1,1])block(metal,s*.039,.128,-.066,.015,.066,.059,.004,[0,0,s*.16])
    block(grip,0,.159,-.066,.079,.012,.058,.003)
    block(color,0,.16,-.035,.065,.009,.006)
  }
  const end=tipZ[long]
  line(metal,[0,.012,-.46],[0,.012,end],.021,.024,12)
  line(grip,[0,.012,end+.097],[0,.012,end],.032,.036,12)
  for(const d of [.015,.07])line(metal,[0,.012,end+d],[0,.012,end+d+.012],.035,.037,12)
}

export function shootoutView(S,choose,trigger){
  const {self,actors,kit,state,group}=S,me=self.data,guns=new Map(),beams=[]
  const canvas=document.querySelector('#scene'),hud=document.querySelector('#partyHud')
  hud.classList.add('pt-fps')
  const overlay=document.createElement('div');overlay.className='rf-screen'
  overlay.innerHTML='<div class="rf-cross"><i></i><i></i><i></i><i></i></div><div class="rf-bar"><b></b><span></span><em></em></div><div class="rf-return" hidden></div><div class="rf-tools"><button type="button" aria-label="切换枪械" title="切换枪械 (1 / 2)"></button><button type="button" aria-label="瞄准" title="瞄准 (右键)"></button></div>'
  hud.append(overlay)
  const hp=overlay.querySelector('b'),ammo=overlay.querySelector('em'),status=overlay.querySelector('span'),back=overlay.querySelector('.rf-return')
  const [swap,scope]=overlay.querySelectorAll('button')
  swap.append(createElement(Repeat2));scope.append(createElement(Crosshair))
  const held=new T.Group();held.name='First person rifle';group.add(held)
  const metal=new T.MeshPhongMaterial({vertexColors:true,specular:0x25282a,shininess:17})
  const light=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
  for(const a of actors){
    const pair=weapons.map((_,i)=>{
      const color=i?0x88735a:0x2b3034
      const gun=part(a===self?held:a.person.root,`party-rifle:${color}:${i}`,rifle(color,i),a===self?metal:undefined)
      if(a!==self)gun.position.set(.09,1.21,-.39)
      else{
        const rail=part(gun,'rifle-light:'+i,({block,line})=>{
          const tint=i?0x534939:0x393e42
          for(const s of [-1,1]){
            block(tint,s*.051,.056,-.066,.008,.007,.232,0,[-.07,0,0])
            block(tint,s*.04,.057,.112,.009,.006,.085)
          }
          if(i)line(0x77858c,[-.023,.172,.076],[-.009,.182,.076],.004)
          else block(0x948877,0,.119,-.057,.006,.006,.005)
        },metal)
        rail.castShadow=rail.receiveShadow=false
      }
      gun.castShadow=false;gun.visible=false;return gun
    })
    guns.set(a,pair)
  }
  const arm=part(held,'party-rifle-sleeve',({line,egg})=>{
    line(0x223940,[-.31,-.26,.11],[-.08,-.095,-.27],.078,.061,12)
    egg(0x38474c,-.05,-.057,-.32,.059,.064,.084)
    line(0x223940,[.12,-.18,.25],[.04,-.103,.02],.08,.055,12)
  });arm.castShadow=false
  const tip=part(held,'rifle-flash',({line})=>{
    line(0xfff3ac,[0,.012,0],[0,.012,-.19],.002,.046,7)
    for(let i=0;i<5;i++)line(0xffb94e,[0,.012,0],[Math.sin(i*1.257)*.072,.012+Math.cos(i*1.257)*.072,-.09],.001,.024,5)
  },light)
  tip.visible=tip.castShadow=tip.receiveShadow=false
  let focus=false,kick=0,flash=0,hit=0,hurt=0,running=false,firing=false,thumb=null,right=false
  const cleanup=[]
  function listen(node,type,fn){node.addEventListener(type,fn);cleanup.push(()=>node.removeEventListener(type,fn))}
  const enabled=()=>!state.paused&&S.phase!=='over'&&me.out<=0
  const zoomed=()=>focus&&enabled()&&me.reload<=0
  function align(){
    self.yaw=-state.yaw;self.person.root.rotation.y=self.yaw
    orient(kit.camera.rotation,self.yaw,kit.pitch())
  }
  function aimBy(dx,dy,touch=false){
    if(!enabled())return
    const scale=(touch ? .0048 : .00235)*(zoomed()?(me.weapon ? .3 : .65):1)
    state.yaw+=dx*scale;kit.setPitch(clamp(kit.pitch()+dy*scale,-1.2,1.2))
    align()
  }
  function release(){firing=right=focus=running=false;thumb=null}
  const mouse=mouseLook(canvas,aimBy,{enabled,release})
  function reset(){mouse.unlock()}
  function respawn(){release();kick=flash=hit=hurt=0}
  swap.onclick=()=>{choose(1-me.weapon);swap.blur()}
  scope.onclick=()=>{if(enabled())focus=!focus;scope.blur()}
  listen(window,'keydown',e=>{
    if(e.repeat||e.isComposing||e.ctrlKey||e.altKey||e.metaKey||e.target.closest?.('input,textarea,select'))return
    if(e.code==='Digit1'||e.code==='Digit2')choose(e.code==='Digit2'?1:0)
    if(e.code.startsWith('Shift'))running=true
  })
  listen(window,'keyup',e=>{if(e.code.startsWith('Shift'))running=false})
  // Browsers only dispatch pointerdown for the first button of a chord.
  function down(e){
    if(!enabled()||e.pointerType&&e.pointerType!=='mouse'||e.sourceCapabilities?.firesTouchEvents)return
    if(e.button===2&&!right){right=focus=true;mouse.lock()}
    if(e.button===0&&!firing){firing=true;mouse.lock();trigger()}
  }
  function up(e){
    if(e.pointerType&&e.pointerType!=='mouse'||e.sourceCapabilities?.firesTouchEvents)return
    if(e.button===0)firing=false
    if(e.button===2&&right)right=focus=false
  }
  listen(canvas,'pointerdown',down);listen(canvas,'mousedown',down)
  listen(window,'pointerup',up);listen(window,'mouseup',up)
  listen(canvas,'pointercancel',e=>{if(e.pointerType==='mouse')release()})
  listen(canvas,'contextmenu',e=>e.preventDefault())
  const fire=document.querySelector('#courtPad .cp-actions button')
  listen(fire,'pointerdown',e=>{if(e.pointerType==='touch'&&enabled())thumb={id:e.pointerId,x:e.clientX,y:e.clientY}})
  listen(fire,'pointermove',e=>{
    if(thumb?.id!==e.pointerId)return
    aimBy(e.clientX-thumb.x,e.clientY-thumb.y,true);thumb.x=e.clientX;thumb.y=e.clientY
  })
  for(const event of ['pointerup','pointercancel','lostpointercapture'])listen(fire,event,e=>{if(thumb?.id===e.pointerId)thumb=null})
  const start=new T.Vector3(),end=new T.Vector3(),forward=new T.Vector3(0,0,1),line=new T.Vector3()
  function beam(ev){
    let b=beams.find(b=>b.life<=0)
    if(!b){b={mesh:S.art.box(.025,.025,1,0xffda73,0,0,0),life:0};beams.push(b)}
    start.fromArray(ev.from);end.fromArray(ev.to)
    if(ev.by===self.id){
      kick=1;flash=.055
      pose(kit.camera)
      start.set(0,.012,tipZ[ev.weapon]);held.localToWorld(start)
      if(ev.id){hit=.19;S.spark(ev.to[0],ev.to[1]+.5,ev.to[2],ev.hp?'命中':'击倒')}
    }else{
      const by=S.byId(ev.by)
      line.subVectors(end,start).normalize()
      by.data.lift=Math.asin(clamp(line.y,-1,1))
      by.aimYaw=by.yaw=Math.atan2(-line.x,-line.z);by.aimUntil=S.now+.095
      start.y+=1.21-eyeHeight
      start.addScaledVector(line,.39-tipZ[ev.weapon])
    }
    if(ev.id===self.id)hurt=.3
    const m=b.mesh;m.visible=true;b.life=.06
    m.position.lerpVectors(start,end,.5);m.scale.z=start.distanceTo(end)
    m.quaternion.setFromUnitVectors(forward,end.sub(start).normalize())
  }
  function pose(camera){
    const zoom=zoomed(),portrait=camera.aspect<.83
    const fov=zoom?weapons[me.weapon].zoom:portrait?84:76
    if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
    camera.position.copy(self.pos);camera.position.y+=me.out>0?1.05:eyeHeight
    orient(camera.rotation,-state.yaw,kit.pitch())
    const scoped=!!(zoom&&me.weapon)
    overlay.classList.toggle('scope',scoped)
    scope.setAttribute('aria-pressed',String(zoom))
    held.visible=!scoped&&me.out<=0&&S.phase!=='over'
    held.quaternion.copy(camera.quaternion)
    const sway=Math.sin(S.now*9)*.006*Math.min(1,self.speed/4)
    const lateral=(zoom ? .054 : .174)*(portrait ? .65 : 1),drop=zoom ? .192 : me.weapon ? .261 : .216
    held.position.set(lateral,-drop+sway-(me.reload>0 ? .28 : 0),-(portrait ? .534 : .42)+kick*.032).applyQuaternion(held.quaternion).add(camera.position)
    held.rotateX(.031+kick*.035);held.rotateY(zoom ? .039 : portrait ? .082 : .118)
    held.rotateZ(me.reload>0?-.44:-.018*kick)
  }
  function camera(camera){
    pose(camera)
    for(const a of actors)if(a.tag.visible){
      const size=clamp(camera.position.distanceTo(a.pos)*.095,1,5.5)
      a.tag.scale.copy(a.labelSize).multiplyScalar(size);a.tag.center.y=.12
    }
  }
  function render(dt){
    kick=damp(kick,0,18,dt);flash-=dt;hit-=dt;hurt-=dt
    for(const b of beams)if(b.life>0&&(b.life-=dt)<=0)b.mesh.visible=false
    tip.visible=flash>0;tip.position.z=tipZ[me.weapon];tip.scale.setScalar(.74+kick*.54)
    light.color.setScalar(1+kick*.85)
    overlay.hidden=S.phase!=='play'
    overlay.classList.toggle('hit',hit>0);overlay.classList.toggle('hurt',hurt>0)
    back.hidden=me.out<=0;text(back,`随机复活 ${Math.ceil(me.out)} 秒`)
    const gun=weapons[me.weapon]
    text(hp,`生命 ${me.hp}`);text(ammo,me.reload>0?`换弹 ${me.reload.toFixed(1)}s`:`${gun.name} ${me.ammo[me.weapon]} / ${gun.capacity}`)
    text(status,me.safe>0?'保护中':`击倒 ${self.score}`)
    for(const [a,pair] of guns)pair.forEach((mesh,i)=>{mesh.visible=a.data.out<=0&&i===a.data.weapon})
  }
  function decorate(a,dt){
    if(a.isSelf||a.data.out>0||a===self)return
    const lift=a.data.lift=damp(a.data.lift??0,0,3,dt)
    guns.get(a)[a.data.weapon].rotation.x=lift
    gunPose(a.person.avatar?.model||a.person.root.getObjectByName('CampusAvatar'),a.person.root,lift)
  }
  function dispose(){
    mouse.dispose();for(const off of cleanup)off()
    for(const pair of guns.values())for(const gun of pair)gun.removeFromParent()
    metal.dispose();light.dispose()
  }
  return {aimBy,align,camera,beam,decorate,render,reset,release,respawn,dispose,
    get firing(){return firing},get running(){return running},get focus(){return zoomed()}}
}
