import {MathUtils,Quaternion,Vector3} from 'three'
import {part} from '../../actors/avatar/avatar-mesh.js'

const {smoothstep,lerp}=MathUtils
const dark=0x243740,green=0x167566,cream=0xfff5ce
const drawings={
  basket({block,line}){
    block(green,0,-.295,0,.268,.023,.382,.008)
    for(const s of [-1,1]){
      block(green,s*.133,-.191,0,.018,.039,.392)
      block(green,0,-.191,s*.184,.27,.039,.018)
      for(let i=-5;i<=5;i++)block(green,s*.133,-.239,i*.036,.013,.087,.019)
      for(let i=-3;i<=3;i++)block(green,i*.04,-.239,s*.184,.019,.087,.013)
      line(0xf3b64d,[0,-.19,s*.189],[0,0,s*.075],.012)
    }
    line(0xf3b64d,[0,0,-.078],[0,0,.078],.015)
  },
  groceries({block,loft}){
    block(0xf6ac3a,0,-.193,.056,.21,.199,.125,.011)
    loft(0x4a97b6,[[-.28,.047,.047,-.093],[-.11,.048,.048,-.093],[-.084,.026,.026,-.093],[-.06,.022,.022,-.093,0,cream]])
  },
  cash({block}){
    block(0xdb958a,0,0,0,.167,.019,.083,.005)
    block(cream,0,.001,0,.042,.022,.085)
    for(const s of [-1,1])block(0x975b52,s*.058,.01,0,.024,.002,.045)
  },
  phones({egg,line}){
    for(let j=0;j<12;j++){
      const a=Math.PI*j/12,b=a+Math.PI/12
      line(dark,[.116*Math.cos(a),.056+.136*Math.sin(a),0],[.116*Math.cos(b),.056+.136*Math.sin(b),0],.014)
    }
    for(const s of [-1,1]){
      egg(dark,s*.106,.033,0,.031,.061,.054)
      egg(0xaac9c9,s*.131,.033,0,.011,.043,.039)
    }
  },
  ball({egg,line}){
    egg(0xd16524,0,0,0,.121,.121,.121)
    for(let j=0;j<3;j++){
      function arc(i){const a=i*Math.PI/16,b=j*Math.PI/3;return [.12*Math.cos(a)*Math.cos(b),.12*Math.sin(a),.12*Math.cos(a)*Math.sin(b)]}
      for(let i=0;i<32;i++)line(dark,arc(i),arc(i+1),.003)
    }
  },
  racket({line}){
    line(dark,[0,-.083,0],[0,.094,0],.017);line(green,[0,.09,0],[0,.325,0],.007)
    const rim=a=>[.102*Math.cos(a),.452+.133*Math.sin(a),0]
    for(let j=0;j<32;j++)line(green,rim(j*Math.PI/16),rim((j+1)*Math.PI/16),.006)
    for(let j=-6;j<=6;j++){
      const v=j/7,f=Math.sqrt(1-v*v)
      line(cream,[.102*v,.452+.133*f,0],[.102*v,.452-.133*f,0],.001)
      line(cream,[.102*f,.452+.133*v,0],[-.102*f,.452+.133*v,0],.001)
    }
  },
  pens({line}){
    line(0x20527b,[0,-.041,0],[0,.105,0],.007)
    line(0xb78343,[0,-.041,0],[0,-.062,0],.001,.007)
  }
}

export function commerceProps(state,audio,carts){
  let rig,held,wearing=false,drinkTime=0,transaction
  const props={},v=new Vector3(),rotation=new Quaternion()
  // Sync immediately on UI changes, before main's next walking.forceRig read.
  // Carts saved for other shops do not occupy the player's hands outdoors.
  function syncHands(){
    state.handsBusy=!!(held||wearing||transaction||carts[state.inside?.room])
  }
  syncHands()
  function attach(hero){
    const {root}=hero,at=name=>root.getObjectByName(name)
    rig={root,avatar:hero.avatar,umbrella:at('Umbrella'),body:at('Torso'),skirts:['PleatsM','PleatsF'].map(at),
      armsF:at('ArmsF'),
      right:at('RightShoulder'),left:at('LeftShoulder'),elbow:at('RightElbow'),
      hand:at('RightHand'),other:at('LeftHand'),head:at('Head'),palm:at('RPalm'),otherPalm:at('LPalm')}
  }
  // Driver wrists predate the scaled GLB. Orient the grip in root space, then
  // sample the visible palm after both arms have their final rotations.
  function orient(hand){
    const fore=hand.parent
    rotation.copy(rig.body.quaternion).multiply(fore.parent.quaternion).multiply(fore.quaternion).invert()
    hand.quaternion.premultiply(rotation)
  }
  function anchor(point,palm,driver,x,y){
    if(palm)palm.localToWorld(point.set(x,y,0).divideScalar(rig.avatar.model.scale.x))
    else driver.getWorldPosition(point)
    rig.root.worldToLocal(point)
  }
  function prop(name,parent=rig.root){
    if(!props[name]){
      const mesh=props[name]=part(parent,'commerce:'+name,drawings[name])
      mesh.name='Commerce '+name
    }
    props[name].visible=true
    return props[name]
  }
  function putAway(){
    if(held?.pose&&state.pose===held.pose)state.pose=null
    held=null
    syncHands()
  }
  function equipped(item){return item.id==='phones'?wearing:held?.item===item}
  function equip(item){
    if(item.id==='phones'){wearing=!wearing;syncHands();return}
    const off=equipped(item)&&item.action!=='drink'
    putAway()
    if(off)return
    const pose=({read:'read',write:'read',umbrella:'umbrella',drink:'drink'})[item.action]??null
    held={item,pose};state.pose=pose;drinkTime=2.7
    syncHands()
  }
  function transfer(point,action,amount){
    putAway()
    if(transaction)transaction.point.active=false
    transaction={point,action,age:0,room:state.inside}
    syncHands()
    state.commerceReceipt={label:`${action==='withdraw'?'已取款':'已存款'} ¥${amount}`,remaining:2.7}
    audio.sound?.('cash')
  }
  function animateCash(dt){
    const tx=transaction,{point:p,room,action}=tx
    if(room!==state.inside||!p.slot){transaction=null;syncHands();return}
    tx.age+=dt
    const age=tx.age
    p.active=age<.32
    if(p.active)p.press()
    if(age>=2.23){transaction=null;syncHands();return}
    const u=action==='withdraw'?age:2.23-age
    const reach=smoothstep(u,.42,1.04)*(1-smoothstep(u,1.2,2.16))
    rig.right.rotation.x=lerp(rig.right.rotation.x,.98,reach)
    rig.right.rotation.z=lerp(rig.right.rotation.z,-.29,reach)
    rig.elbow.rotation.x=lerp(rig.elbow.rotation.x,.49,reach)
    const cash=prop('cash'),out=smoothstep(u,.28,.85)
    const {x,y,z}=p.slot
    cash.position.set(x,y,z+.19*out)
    rig.root.worldToLocal(cash.position)
    rig.hand.rotation.set(Math.PI/2,-Math.PI/2,0);orient(rig.hand)
    rig.avatar?.sync(true)
    anchor(v,rig.palm,rig.hand,(rig.armsF?.visible?-.066:-.073)*(rig.avatar?.model.scale.x??1),.105)
    cash.position.lerp(v,smoothstep(u,.89,1.22))
    cash.scale.setScalar(out*(1-smoothstep(u,1.94,2.22)))
    if(!tx.rustled&&age>.78){audio.event('page');tx.rustled=true}
  }
  function tick(t,dt,hero){
    const cart=carts[state.inside?.room]
    if(transaction&&transaction.room!==state.inside)transaction=null
    syncHands()
    if(!rig)attach(hero)
    for(const name in props)props[name].visible=false
    if(wearing)prop('phones',rig.head)
    if(state.commerceReceipt&&(state.commerceReceipt.remaining-=dt)<=0)state.commerceReceipt=null
    if(held?.pose&&(state.pose!==held.pose||held.pose==='drink'&&(drinkTime-=dt)<=0))putAway()
    if(state.swim||state.boat||state.air||state.eating||state.rest||state.seat||state.fall||state.activity||state.mode&&state.mode!=='walk')return
    if(transaction){animateCash(dt);return}
    if(held?.pose==='read'){
      if(held.item.id==='pens'){
        const book=rig.book??=rig.body.getObjectByName('PoseBook')
        if(!book?.visible)return
        const pen=prop('pens',book)
        // Pivot at the nib so the barrel clears the cuff while writing.
        pen.rotation.set(2.23,0,-.24+.035*Math.sin(9*t))
        pen.position.set(0,.062,0).applyQuaternion(pen.quaternion).add(v.set(.16,.018,.04))
      }
      return
    }
    const basket=cart&&(!state.pose||['call','drink','wave','peace','smile','umbrella'].includes(state.pose))
    const gear=held?.item.action==='hold'&&!state.pose&&!rig.umbrella?.visible
    if(!basket&&!gear)return
    if(basket){
      // Keep the rim clear of the flared skirt even when leaning into a turn.
      const spread=rig.skirts.some(mesh=>mesh?.visible)?.72:.5
      rig.left.rotation.set(.04+.035*Math.sin(t*2.7),0,-spread-rig.body.rotation.z)
      rig.other.parent.rotation.x=.23
      rig.other.rotation.set(0,0,-.37);orient(rig.other)
    }
    const ball=held?.item.id==='ball'
    if(gear){
      rig.right.rotation.set(.28,0,.26)
      rig.elbow.rotation.x=1.06+.055*Math.sin(t*2.7)
      if(ball)rig.hand.rotation.set(Math.PI/2,-Math.PI/2,0)
      else{
        const racket=prop('racket')
        racket.rotation.set(-.65+.09*Math.sin(t*2.1),0,-.3)
        rig.hand.quaternion.copy(racket.quaternion);rig.hand.rotateX(Math.PI/2)
      }
      orient(rig.hand)
    }
    hero.avatar?.sync(true)
    // Short sleeves use a different palm mesh with a shallower grip.
    const slim=rig.armsF?.visible
    if(basket){
      const handle=prop('basket')
      anchor(handle.position,rig.otherPalm,rig.other,slim?.062:.069,.069)
      if(Object.keys(cart).length)prop('groceries').position.copy(handle.position)
    }
    if(gear){
      const grip=ball?(slim?-.157:-.162):(slim?-.063:-.071)
      anchor(prop(held.item.id).position,rig.palm,rig.hand,grip,ball?.033:.069)
    }
  }
  return {tick,transfer,equip,equipped,putAway,syncHands}
}
