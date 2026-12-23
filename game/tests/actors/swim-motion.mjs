import assert from 'node:assert/strict'
import {Scene,Vector3} from 'three'
import {prepareAvatar,student,swimRootDepth} from '../../src/actors/player/people.js'
import {speeds} from '../../src/physics/movement/motion.js'

await prepareAvatar()
const rows=[],v=new Vector3(),q=new Vector3()
const {min,max,abs}=Math
for(const sex of ['M','F'])for(const fps of [30,60,120]){
  const hero=student(new Scene(),0xfffbef,0x244357,true),{root,avatar}=hero,at=n=>avatar.model.getObjectByName(n)
  root.getObjectByName('Portrait').userData.setGender(sex==='F')
  const lips=at('Lips'+sex),palms=[at('LPalm'),at('RPalm')],feet=[at('LAnkle'),at('RAnkle')],skull=at('Skull')
  const row={sex,fps,treadLow:1,treadHigh:-1,treadWrist:-1,headLow:1,headHigh:-1,mouthLow:1,breath:-1,
    turn:0,handPeak:-1,footPeak:-1,kick:0,pull:0,backward:0,headStep:0,handStep:0,cycles:0,
    frogLow:1,frogHigh:-1,frogBreath:-1,frogHand:-1,frogFoot:-1,frogTwist:0}
  const pos=o=>{
    const p=o.getWorldPosition(new Vector3())
    p.z-=root.position.z
    return p
  }
  let last,looking=false
  for(let i=0;i<=fps*14;i++){
    const t=i/fps,pace=t<3.2||t>=11?0:t<6.4?speeds.swim.cruise:speeds.swim.max
    // Include the live scene's surface bob, without changing the motion controller.
    root.position.y=-swimRootDepth+.018*Math.sin(t*2.5);root.position.z-=pace/fps
    hero.animate(t,0,pace,false,0,false,false,false,null,{swim:true});root.updateMatrixWorld(true)
    if(!pace)assert.equal(avatar.player.clip,'Tread',`${sex}/${fps} stale stroke at ${t}`)
    const head=pos(skull),hands=palms.map(pos),ankles=feet.map(pos)
    if(last){
      row.headStep=max(row.headStep,head.distanceTo(last.head)*fps)
      for(let j=0;j<2;j++)row.handStep=max(row.handStep,hands[j].distanceTo(last.hands[j])*fps)
    }
    if(t<3.1||t>12.5){
      assert.equal(avatar.player.clip,'Tread')
      row.treadLow=min(row.treadLow,head.y);row.treadHigh=max(row.treadHigh,head.y)
      row.treadWrist=max(row.treadWrist,hands[0].y,hands[1].y)
    }else if(t>=4.2&&t<6.4){
      // At cruising pace: a symmetrical breaststroke with the face above the water.
      assert.equal(avatar.player.clip,'Breaststroke')
      row.frogLow=min(row.frogLow,head.y);row.frogHigh=max(row.frogHigh,head.y)
      row.frogHand=max(row.frogHand,hands[0].y,hands[1].y);row.frogFoot=max(row.frogFoot,ankles[0].y,ankles[1].y)
      row.frogTwist=max(row.frogTwist,abs(hands[0].y-hands[1].y),abs(hands[0].z-hands[1].z))
      if(i%(fps/30)===0){
        let y=0
        const n=lips.geometry.attributes.position.count
        for(let j=0;j<n;j++)y+=lips.getVertexPosition(j,q).applyMatrix4(lips.matrixWorld).y
        row.frogBreath=max(row.frogBreath,y/n)
      }
    }else if(t>=7.6&&t<11){
      assert.equal(avatar.player.clip,'Swim')
      row.headLow=min(row.headLow,head.y);row.headHigh=max(row.headHigh,head.y)
      row.footPeak=max(row.footPeak,...ankles.map(a=>a.y));row.kick=max(row.kick,abs(ankles[0].y-ankles[1].y))
      for(const [j,p] of hands.entries()){
        row.handPeak=max(row.handPeak,p.y)
        if(p.y<-.09){
          const d=p.z-last.hands[j].z
          row.pull+=max(0,d);row.backward+=max(0,-d)
        }
      }
      const gaze=v.set(0,0,-1).transformDirection(skull.matrixWorld)
      row.turn=max(row.turn,abs(gaze.x))
      const side=abs(gaze.x)>.58
      if(!looking&&side)row.cycles++
      looking=side
      if(i%(fps/30)===0){
        let y=0
        const n=lips.geometry.attributes.position.count
        for(let j=0;j<n;j++)y+=lips.getVertexPosition(j,q).applyMatrix4(lips.matrixWorld).y
        row.mouthLow=min(row.mouthLow,y/n)
        if(side)row.breath=max(row.breath,y/n)
      }
    }
    last={head,hands}
  }
  // Sustained partial blends sweep across the +/-180 degree shoulder boundary.
  row.slowStep=0
  for(let i=0;i<fps*20;i++){
    const t=14+i/fps,pace=.42+.42*Math.sin(t*1.18)
    root.position.z-=pace/fps
    hero.animate(t,0,pace,false,0,false,false,false,null,{swim:true});root.updateMatrixWorld(true)
    const hands=palms.map(pos)
    for(let j=0;j<2;j++)row.slowStep=max(row.slowStep,hands[j].distanceTo(last.hands[j])*fps)
    last={hands}
  }
  rows.push(row)
}
console.table(rows.map(row=>Object.fromEntries(Object.entries(row).map(([k,x])=>[k,typeof x==='number'?+x.toFixed(4):x]))))
for(const r of rows){
  const label=JSON.stringify(r)
  assert(r.treadLow>.075&&r.treadHigh<.2&&r.treadWrist<.1,label)
  assert(r.frogLow>.02&&r.frogHigh<.32&&r.frogBreath>.03,label)
  assert(r.frogHand<.12&&r.frogFoot<.05&&r.frogTwist<.09,label)
  // In the front crawl the forehead parts the water between breaths.
  assert(r.headLow>-.06&&r.headHigh<.21&&r.mouthLow<.015&&r.breath>.035&&r.cycles>=2,label)
  assert(r.handPeak>.065&&r.handPeak<.42&&r.pull>2*r.backward,label)
  assert(r.kick>.1&&r.kick<.39&&r.footPeak<.08,label)
  assert(r.headStep<4&&r.handStep<11,label)
  assert(r.slowStep<10,label)
}
