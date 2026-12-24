// Renders connected remote players using the existing npcStudent() template
// (zero extra GLB assets) with smooth interpolation, nameplates, and chat bubbles.
import * as T from 'three'
import {npcStudent} from '../../actors/animation/npc-motion.js'
import {gaitPhase} from '../../actors/animation/avatar-gait.js'
import {bodyScale,extras} from '../../actors/wardrobe/character-look.js'
import {ground} from '../../world/map/layout.js'

const {damp}=T.MathUtils

function makeTextSprite(text,bg,fg,fontSize=30,padX=22,padY=12){
  const canvas=document.createElement('canvas')
  const ctx=canvas.getContext('2d')
  const font=`600 ${fontSize}px 'Microsoft YaHei','Noto Sans SC','PingFang SC',sans-serif`
  ctx.font=font
  const width=Math.min(512,Math.max(88,Math.ceil(ctx.measureText(text).width)+padX*2))
  const height=fontSize+padY*2
  canvas.width=width;canvas.height=height
  ctx.fillStyle=bg
  const r=Math.min(height/2,18)
  ctx.beginPath();ctx.roundRect(1,1,width-2,height-2,r);ctx.fill()
  ctx.strokeStyle='rgba(255,255,255,0.45)';ctx.lineWidth=2;ctx.stroke()
  ctx.font=font;ctx.fillStyle=fg;ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.fillText(text,width/2,height/2+1,width-padX*2+6)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const mat=new T.SpriteMaterial({map,transparent:true,depthWrite:false})
  const sprite=new T.Sprite(mat)
  sprite.scale.set(width/170,height/170,1)
  return sprite
}

export function lookToAppearance(look={},female=false){
  const outer=[0,7,8,9,5,10][look.outer||0]||0
  const layer=outer||look.layer||0
  const access=Number.isInteger(look.access)?look.access:2
  const accessories=[]
  for(let i=0;i<extras.length;i++){
    if(access&(1<<i)){
      const n=extras[i].toLowerCase()
      accessories.push(n==='buds'?'headphones':n)
    }
  }
  const bag=look.bag??0
  return {
    female:!!female,
    hair:look.hair??0,
    hairTint:look.hairTint??0,
    layer,
    lower:look.lower??0,
    shoe:look.shoe??0,
    bag:bag<3?(female?0xd6c3a7:0x29334a):0,
    tint:look.tint||((female&&(layer===0||layer===6))?0xb1b69e:0xfffbef),
    pants:look.pantsTint||(female?0x42444b:0x252c3d),
    design:look.design||0,
    accessories,
    face:0,
    age:20
  }
}

export function createRemotePlayers(scene){
  const group=new T.Group();group.name='MultiplayerPlayers';scene.add(group)
  const actors=new Map()

  function remove(id){
    const a=actors.get(id)
    if(!a)return
    actors.delete(id)
    a.root.removeFromParent()
    a.label?.material.map.dispose();a.label?.material.dispose()
    a.bubble?.material.map.dispose();a.bubble?.material.dispose()
  }

  function clear(){
    for(const id of [...actors.keys()])remove(id)
  }

  function ensure(id,name){
    let a=actors.get(id)
    if(a)return a
    const skin=npcStudent()
    if(!skin)return null
    const root=skin.root
    root.name='RemotePlayer_'+id
    const numericId=1200+[...id].reduce((s,ch)=>s+ch.charCodeAt(0),0)%900
    a={
      id,skin,root,name:name||'同学',
      label:makeTextSprite(name||'同学','rgba(12,32,39,0.78)','#fff8e6',26,18,8),
      bubble:null,bubbleUntil:0,
      target:new T.Vector3(),yaw:0,targetYaw:0,speed:0,lift:0,
      inside:'',mode:'walk',seat:false,swim:false,boat:false,
      posePhase:0,ready:false,appearance:lookToAppearance({},false),tint:0xfffbef,
      p:{id:numericId,style:numericId,carry:-1,posePhase:0,look:0,speed:0,range:5,seat:false,riding:false,appearance:null}
    }
    a.label.position.set(0,1.98,0)
    root.add(a.label)
    group.add(root)
    actors.set(id,a)
    return a
  }

  function setName(id,name){
    const a=actors.get(id)
    if(!a||a.name===name)return
    a.name=name
    a.label.removeFromParent()
    a.label.material.map.dispose();a.label.material.dispose()
    a.label=makeTextSprite(name,'rgba(12,32,39,0.78)','#fff8e6',26,18,8)
    a.label.position.set(0,1.98,0)
    a.root.add(a.label)
  }

  function showChat(id,name,text,now){
    const a=ensure(id,name)
    if(!a)return
    setName(id,name)
    if(a.bubble){
      a.bubble.removeFromParent()
      a.bubble.material.map.dispose();a.bubble.material.dispose()
    }
    a.bubble=makeTextSprite(text,'rgba(255,252,242,0.96)','#173934',24,18,10)
    a.bubble.position.set(0,2.28,0)
    a.root.add(a.bubble)
    a.bubbleUntil=now+5.5
  }

  function applySnapshot(msg,rosterName){
    if(msg.t==='bye'){remove(msg.id);return}
    const a=ensure(msg.id,msg.name||rosterName||'同学')
    if(!a)return
    if(msg.name)setName(msg.id,msg.name)
    if(msg.a){
      a.appearance=lookToAppearance(msg.a,!!msg.a.female)
      a.tint=a.appearance.tint
      a.root.scale.setScalar(bodyScale(a.appearance.female)/bodyScale(false))
    }
    a.target.set(msg.x||0,msg.y||0,msg.z||0)
    a.targetYaw=Number.isFinite(msg.ry)?msg.ry:0
    a.speed=Math.max(0,Number(msg.v)||0)
    a.lift=Math.max(0,Number(msg.l)||0)
    a.inside=String(msg.in||'')
    a.mode=String(msg.m||'walk')
    a.seat=!!msg.st
    a.swim=!!msg.sw
    a.boat=!!msg.bt
    if(!a.ready){
      a.root.position.copy(a.target)
      a.yaw=a.targetYaw
      a.ready=true
    }
  }

  function update(t,dt,localInside,eyePos,activeScene=scene){
    if(group.parent!==activeScene)activeScene.add(group)
    for(const a of actors.values()){
      const sameRoom=a.inside===localInside
      a.root.visible=sameRoom&&a.ready
      if(!a.root.visible)continue
      const prevX=a.root.position.x,prevZ=a.root.position.z
      if(a.root.position.distanceToSquared(a.target)>64){
        a.root.position.copy(a.target)
      }else{
        a.root.position.x=damp(a.root.position.x,a.target.x,12,dt)
        a.root.position.y=damp(a.root.position.y,a.target.y,12,dt)
        a.root.position.z=damp(a.root.position.z,a.target.z,12,dt)
      }
      const delta=Math.atan2(Math.sin(a.targetYaw-a.yaw),Math.cos(a.targetYaw-a.yaw))
      a.yaw+=delta*(1-Math.exp(-12*dt))
      a.root.rotation.y=a.yaw
      const step=Math.hypot(a.root.position.x-prevX,a.root.position.z-prevZ)
      const moved=dt>0?Math.min(a.speed||6,step/dt):0
      a.posePhase+=gaitPhase(step,moved)
      a.p.appearance=a.appearance
      a.p.posePhase=a.posePhase
      a.p.speed=a.mode==='walk'?Math.max(moved,a.speed*.5):0
      a.p.seat=a.seat||a.mode==='car'||a.boat
      a.p.riding=a.mode==='bike'||a.mode==='scooter'
      a.p.motor=a.mode==='scooter'
      a.p.air=a.lift
      a.p.range=eyePos?eyePos.distanceTo(a.root.position):10
      a.skin.update(a.p,t,a.tint,a.p.range>28?1:0,a.root,a.inside?null:ground)
      if(a.bubble&&t>=a.bubbleUntil){
        a.bubble.removeFromParent()
        a.bubble.material.map.dispose();a.bubble.material.dispose()
        a.bubble=null
      }
    }
  }

  return {group,applySnapshot,showChat,setName,remove,clear,update,get count(){return actors.size}}
}
