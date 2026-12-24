import * as T from 'three'
import {createElement,Crosshair,Repeat2} from 'lucide'
import {part} from '../../../actors/avatar/avatar-mesh.js'
import {gunPose} from '../../../actors/animation/upper-body.js'
import {weapons} from './rifle-rules.js'
import './shootout.css'

const {clamp,damp}=T.MathUtils
const text=(el,value)=>{if(el.textContent!==value)el.textContent=value}
const rifle=(color,long)=>({block,line})=>{
  const grip=0x233238,metal=0x45585b,white=0xf1f3e8
  block(grip,0,0,.14,.09,.105,.31,.013)
  block(color,0,.006,-.1,.098,.114,.32,.013)
  block(metal,0,.005,-.36,.084,.081,.24,.009)
  for(let i=0;i<6;i++)block(grip,0,.01,-.27-i*.035,.092,.074,.016,.003)
  block(grip,0,-.095,.016,.064,.145,.062,.007,[.25,0,0])
  block(metal,0,-.13,-.128,.065,.19,.087,.008,[-.16,0,0])
  block(white,0,.072,-.143,.064,.018,.49,.002)
  if(long){
    line(grip,[0,.14,.06],[0,.14,-.3],.056,.054,14)
    line(0x4fb7b9,[0,.14,.063],[0,.14,.05],.039,.039,14)
  }else{
    block(grip,0,.107,-.065,.074,.062,.09,.005)
    block(0x9ef0d5,0,.11,-.018,.04,.026,.007,.002)
  }
  const end=long?-.92:-.65
  line(grip,[0,.012,-.48],[0,.012,end],.023,.023,12)
  line(color,[0,.012,end],[0,.012,end-.045],.033,.034,12)
}

export function shootoutView(S,choose){
  const {self,actors,kit,state,group}=S,me=self.data,guns=new Map(),beams=[]
  const canvas=document.querySelector('#scene'),hud=document.querySelector('#partyHud')
  hud.classList.add('pt-fps')
  const overlay=document.createElement('div');overlay.className='rf-screen'
  overlay.innerHTML='<div class="rf-cross"><i></i><i></i><i></i><i></i></div><div class="rf-bar"><b></b><span></span><em></em></div><div class="rf-return" hidden></div><div class="rf-tools"><button type="button" aria-label="切换枪械" title="切换枪械 (1 / 2)"></button><button type="button" aria-label="瞄准" title="瞄准 (右键)"></button></div>'
  hud.append(overlay)
  const hp=overlay.querySelector('b'),ammo=overlay.querySelector('em'),status=overlay.querySelector('span'),back=overlay.querySelector('.rf-return')
  const [swap,scope]=overlay.querySelectorAll('button')
  swap.append(createElement(Repeat2));scope.append(createElement(Crosshair))
  const held=new T.Group();group.add(held)
  for(const a of actors){
    const pair=weapons.map((w,i)=>{
      const color=a===self?w.color:a.color
      const gun=part(a===self?held:a.person.root,`party-rifle:${color}:${i}`,rifle(color,i))
      if(a!==self)gun.position.set(.09,1.21,-.39)
      gun.castShadow=false;gun.visible=false;return gun
    })
    guns.set(a,pair)
  }
  const arm=part(held,'party-rifle-sleeve',({line,egg})=>{
    line(0x223940,[-.31,-.26,.11],[-.08,-.095,-.27],.078,.061,12)
    egg(0x38474c,-.05,-.057,-.32,.059,.064,.084)
    line(0x223940,[.12,-.18,.25],[.04,-.103,.02],.08,.055,12)
  });arm.castShadow=false
  const tip=S.art.ball(.052,0xffdd72,0,.012,-.71,held);tip.visible=false
  let focus=false,kick=0,flash=0,hit=0,hurt=0,disposed=false,running=false
  const cleanup=[]
  function listen(node,type,fn){node.addEventListener(type,fn);cleanup.push(()=>node.removeEventListener(type,fn))}
  function aimBy(dx,dy,touch=false){
    if(me.out>0||S.phase==='over')return
    const scale=(touch?.0048:.00235)*(focus?me.weapon?.3:.65:1)
    state.yaw+=dx*scale;kit.setPitch(clamp(kit.pitch()+dy*scale,-1.2,1.2))
  }
  function reset(){if(document.pointerLockElement===canvas)document.exitPointerLock?.();focus=running=false}
  function respawn(){focus=false;kick=flash=hit=hurt=0}
  swap.onclick=()=>{choose(1-me.weapon);swap.blur()}
  scope.onclick=()=>{focus=!focus;scope.blur()}
  listen(window,'keydown',e=>{
    if(e.repeat||e.isComposing||e.ctrlKey||e.altKey||e.metaKey||e.target.closest?.('input,textarea,select'))return
    if(e.code==='Digit1'||e.code==='Digit2')choose(e.code==='Digit2'?1:0)
    if(e.code.startsWith('Shift'))running=true
  })
  listen(window,'keyup',e=>{if(e.code.startsWith('Shift'))running=false})
  listen(canvas,'mousedown',e=>{
    if(S.phase==='over')return
    if(e.button===2)focus=true
    if(e.button===0&&document.pointerLockElement!==canvas){
      try{canvas.requestPointerLock?.()?.then?.(()=>{if(disposed)reset()}).catch(()=>{})}catch{}
    }
  })
  listen(window,'mouseup',e=>{if(e.button===2)focus=false})
  listen(window,'blur',reset)
  listen(document,'pointerlockchange',()=>{if(!document.pointerLockElement)focus=false})
  listen(document,'mousemove',e=>{
    if(document.pointerLockElement===canvas||e.target===canvas&&!document.pointerLockElement)aimBy(e.movementX,e.movementY)
  })
  const fire=document.querySelector('#courtPad .cp-actions button')
  let thumb=null
  listen(fire,'pointerdown',e=>{if(e.pointerType==='touch')thumb={id:e.pointerId,x:e.clientX,y:e.clientY}})
  listen(fire,'pointermove',e=>{
    if(thumb?.id!==e.pointerId)return
    aimBy(e.clientX-thumb.x,e.clientY-thumb.y,true);thumb.x=e.clientX;thumb.y=e.clientY
  })
  listen(fire,'lostpointercapture',()=>{thumb=null})
  const start=new T.Vector3(),end=new T.Vector3(),forward=new T.Vector3(0,0,1)
  function beam(ev){
    let b=beams.find(b=>b.life<=0)
    if(!b){b={mesh:S.art.box(.025,.025,1,0xffda73,0,0,0),life:0};beams.push(b)}
    start.fromArray(ev.from);end.fromArray(ev.to)
    if(ev.by===self.id){
      kick=1;flash=.055
      start.set(0,.012,me.weapon?-.96:-.71).applyMatrix4(held.matrixWorld)
      if(ev.id){hit=.19;S.spark(ev.to[0],ev.to[1]+.5,ev.to[2],ev.hp?'命中':'击倒')}
    }else start.y-=.25
    if(ev.id===self.id)hurt=.3
    const m=b.mesh;m.visible=true;b.life=.06
    m.position.lerpVectors(start,end,.5);m.scale.z=start.distanceTo(end)
    m.quaternion.setFromUnitVectors(forward,end.sub(start).normalize())
  }
  function camera(camera,dt){
    const zoomed=focus&&me.out<=0&&me.reload<=0
    const fov=zoomed?weapons[me.weapon].zoom:camera.aspect<.83?84:76
    if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
    camera.position.copy(self.pos);camera.position.y+=me.out>0?1.05:1.55
    camera.rotation.set(-kit.pitch(),-state.yaw,0,'YXZ')
    const scoped=!!(zoomed&&me.weapon)
    overlay.classList.toggle('scope',scoped)
    held.visible=!scoped&&me.out<=0&&S.phase!=='over'
    held.quaternion.copy(camera.quaternion)
    const zoom=camera.aspect<.83?.68:1
    const sway=Math.sin(S.now*9)*.006*Math.min(1,self.speed/4)
    held.position.set((zoomed?.055:.18)*zoom,-(zoomed?.15:.205)+sway-(me.reload>0?.28:0),-.38+kick*.045).applyQuaternion(held.quaternion).add(camera.position)
    held.rotateX(.025+kick*.042);held.rotateY(zoomed?.06:.14)
    for(const a of actors)if(a.tag.visible){
      const size=clamp(camera.position.distanceTo(a.pos)*.095,1,5.5)
      a.tag.scale.copy(a.labelSize).multiplyScalar(size);a.tag.center.y=.12
    }
  }
  function render(dt){
    kick=damp(kick,0,18,dt);flash-=dt;hit-=dt;hurt-=dt
    for(const b of beams)if(b.life>0&&(b.life-=dt)<=0)b.mesh.visible=false
    tip.visible=flash>0;tip.position.z=me.weapon?-.96:-.71
    overlay.hidden=S.phase!=='play'
    overlay.classList.toggle('hit',hit>0);overlay.classList.toggle('hurt',hurt>0)
    back.hidden=me.out<=0;text(back,`随机复活 ${Math.ceil(me.out)} 秒`)
    const gun=weapons[me.weapon]
    text(hp,`生命 ${me.hp}`);text(ammo,me.reload>0?`换弹 ${me.reload.toFixed(1)}s`:`${gun.name} ${me.ammo[me.weapon]} / ${gun.capacity}`)
    text(status,me.safe>0?'保护中':`击倒 ${self.score}`)
    for(const [a,pair] of guns)pair.forEach((mesh,i)=>{mesh.visible=a.data.out<=0&&i===a.data.weapon})
  }
  function decorate(a){if(!a.isSelf&&a.data.out<=0)gunPose(a.person.avatar?.model||a.person.root.getObjectByName('CampusAvatar'),a.person.root,0)}
  function dispose(){disposed=true;reset();for(const off of cleanup)off();for(const pair of guns.values())for(const gun of pair)gun.removeFromParent()}
  return {aimBy,camera,beam,decorate,render,reset,respawn,dispose,get running(){return running},get focus(){return focus}}
}
