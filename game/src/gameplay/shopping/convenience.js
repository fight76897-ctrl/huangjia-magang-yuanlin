import * as T from 'three'
import {npcStudent,expression} from '../../actors/animation/npc-motion.js'
import { paint } from '../../shared/utils/draw.js'
import { buildingPalette } from '../../world/buildings/building-palette.js'
import { reflectedTrees } from '../../shared/materials/photo-surfaces.js'

const green=0x007653,orange=0xf48222,red=0xd7382f,cream=0xfff9eb,metal=0x354446,oak=0xd7aa74
const packaging=[0xefb932,0xc83432,0x58ada2,0x35698c,0xf4ebcf,0xda7139,0x81a346,0x85494b]

function lit(map){
  return new T.MeshStandardMaterial({map,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.84,color:0x686868})
}

function fascia(k,w,h,y,z){
  const map=paint(1024,Math.round(1024*h/w),(c,W,H)=>{
    c.fillStyle='#fffef6';c.fillRect(0,0,W,H)
    for(const [color,start,end] of [['#ff761a',.1,.29],['#008457',.35,.65],['#e52c23',.71,.9]]){
      c.fillStyle=color;c.fillRect(0,H*start,W,H*(end-start))
    }
    c.fillStyle='#fffef6';c.fillRect(W/2-H*2.04,0,4.08*H,H)
    c.textBaseline='middle';c.textAlign='center'
    c.font=`900 ${H*.91}px Arial,sans-serif`;c.fillStyle='#df291f';c.fillText('7',W/2-1.54*H,H*.56)
    c.font=`900 ${H*.57}px Arial,sans-serif`;c.fillStyle='#006c48';c.fillText('-ELEVEN',W/2+.29*H,H*.56,H*3.04)
  })
  k.box(metal,0,y,z-.16,w+.08,h+.08,.29)
  k.mesh(new T.PlaneGeometry(w,h),lit(map),0,y,z,false).name='7-Eleven'
}

function glass(){
  return new T.MeshStandardMaterial({color:0xb2e5ef,transparent:true,opacity:.21,depthWrite:false,roughness:.18})
}

// Keep the display inside the existing glazed bay, clear of the pavement and shop approach.
function bakeryWindow(k,x,w){
  const caseMap=paint(512,384,(c,W,H)=>{
    const g=c.createLinearGradient(0,0,0,H)
    g.addColorStop(0,'#44362d');g.addColorStop(.44,'#b88d62');g.addColorStop(1,'#514339')
    c.fillStyle=g;c.fillRect(0,0,W,H)
    for(let j=0;j<3;j++){
      const y=162+j*82
      c.fillStyle='#483425';c.fillRect(0,y-9,W,18)
      c.fillStyle='#ffe4ab';c.fillRect(0,y+4,W,4)
      for(let i=0;i<8;i++){
        const u=i*64+33
        c.fillStyle=['#e4ac60','#f6cb8b','#c18442'][(i+2*j)%3]
        c.beginPath();c.ellipse(u,y-23,28,16+j*2,-.16,0,Math.PI*2);c.fill()
        c.strokeStyle='#936038';c.lineWidth=3
        for(let n=-1;n<=1;n++){
          c.beginPath();c.moveTo(u+n*12-4,y-36);c.lineTo(u+n*12+4,y-27);c.stroke()
        }
      }
    }
    reflectedTrees(c,0,0,W,H,1,.24)
  })
  const display=new T.MeshStandardMaterial({map:caseMap,emissiveMap:caseMap,emissive:0xffffff,emissiveIntensity:.29,roughness:.42})
  const panel=new T.PlaneGeometry(w/4-.13,1.31)
  for(const side of [-1,1]){
    const u=x+side*w*3/8
    k.mesh(panel,display,u,1.35,.902,false).name='Ruyi_BakeryDisplay'
    k.box(oak,u,2.028,.926,w/4-.095,.061,.089)
    k.box(metal,u,.65,.94,w/4-.082,.092,.12)
  }
}

// One display face. The cabinet behind it supplies the collision volume.
function stock(k,x,z,w,rows,seed,drinks=false){
  const count=Math.floor(w/(drinks?.24:.29)),pitch=w/count
  for(let j=0;j<rows;j++){
    const y=.23+j*.38
    k.box(cream,x,y,z,w,.055,.39)
    k.box(drinks?metal:green,x,y,z+.201,w,.04,.017)
    for(let i=0;i<count;i++){
      const u=x+(i-(count-1)/2)*pitch,n=Math.floor(i/3)+j*3+seed
      const color=packaging[n%packaging.length],height=.21+.034*(n%3)
      if(drinks){
        k.cyl(color,u,y+.03+height/2,z,.083,height)
        k.cyl(cream,u,y+.044+height,z,.047,.039)
      }else{
        k.box(color,u,y+.03+height/2,z,pitch-.026,height,.24)
        k.box(n%2?cream:orange,u,y+.076,z+.124,pitch*.77,.046,.013)
      }
      if(i%3===0)k.box(0xffe6a6,u,y,z+.218,.12,.052,.013)
    }
  }
}

export function shopFront(k,shopDoor){
  // Local +Z faces the road. Rotate the whole shop so text and meshes share the same basis.
  k.local(...shopDoor.point,1,1,1,()=>{
    const {box,wall,mesh,sign}=k,pane=glass()
    const {trim:stone,wall:brick}=buildingPalette(24)
    pane.map=paint(512,256,(c,w,h)=>{
      const g=c.createLinearGradient(0,0,0,h)
      g.addColorStop(0,'#bacfd8');g.addColorStop(.67,'#819e9b');g.addColorStop(1,'#4d6970')
      c.fillStyle=g;c.fillRect(0,0,w,h)
      reflectedTrees(c,0,0,w,h,3,.55)
    })
    const glow=new T.MeshStandardMaterial({color:cream,emissive:0xfff3d2,emissiveIntensity:.78})
    // Leave the tall central porch open between the two shop awnings.
    for(const [left,right] of [[-11.07,13.48],[40.95,64.87]]){
      const x=(left+right)/2,w=right-left
      box(stone,x,4.63,1.31,w,.28,2.62)
      box(brick,x,4.82,2.52,w,.22,.32)
      box(metal,x,4.506,2.628,w,.076,.102)
      box(stone,x,4.978,2.54,w,.109,.43)
    }
    box(0x69615b,26.9,.025,1.42,75.94,.05,2.82,null,false)
    const strip=new T.BoxGeometry(2.23,.06,.169)
    for(const x of [-5.29,0,5.29])mesh(strip,glow,x,4.46,2.17,false)
    // The western end is a single narrow bay. The longer arcade runs east to x=406.
    const bays=[[-9.5,3],[10.74,5.48],[44.94,7.98],[52.92,7.98],[60.9,7.98]]
    for(const [x,w] of bays){
      const count=w>3?4:2
      box(0x253735,x,2.24,.64,w,4.44,.38)
      box(metal,x,3.529,.98,w-.44,.1,.25)
      box(brick,x,4.355,1.09,w,.25,.51)
      mesh(strip,glow,x,4.455,1.974,false)
      for(let i=0;i<count;i++){
        const a=x+w*((i+.5)/count-.5)
        box(i%2?0x486265:0x3b5159,a,1.83,.86,w/count-.08,3.29,.06)
        box(metal,a,.158,.944,w/count,.207,.123)
        box(0x789091,a,3.2,.902,w/count-.09,.472,.02)
        box(metal,a,2.942,.924,w/count,.066,.092)
        box(0xb9c7bb,a,1.12,.91,w/count-.09,.052,.036)
        box(0x56747a,a,3.91,.86,w/count-.08,.68,.06)
        if(i===1||i===2)box(0xbda573,x+(i===1?-.13:.13),1.18,.97,.045,.56,.075)
      }
      for(const side of [-1,1]){
        const a=x+side*(w/2-.13)
        box(stone,a,2.24,1.03,.26,4.49,1.26)
        box(0x918476,a,.33,1.05,.28,.66,1.28)
        box(brick,a,2.484,1.652,.167,3.598,.075)
        box(stone,a,4.323,1.51,.32,.3,1.85)
      }
      wall(x,.89,w,.25,4.46)
    }
    bakeryWindow(k,...bays[1])
    sign('饼屋',bays[1][0],3.92,1.05,2.45,.72,0,true)
    sign('如意坊',-9.5,3.94,1.04,2.28,.63)

    box(0x314844,0,2.2,.33,15.98,4.4,.13)
    mesh(new T.PlaneGeometry(15.72,2.98),glow,0,1.67,.41,false)
    for(const side of [-1,1]){
      const x=4.72*side
      box(metal,x,.16,.96,6.37,.32,.97)
      box(0x547070,x,1.26,.52,6.24,2.13,.08)
      stock(k,x,.84,6.14,5,side+2,side===1)
      mesh(new T.PlaneGeometry(6.32,2.88),pane,x,1.71,1.38,false)
      mesh(new T.BoxGeometry(5.96,.048,.095),glow,x,3.06,1.12,false)
      for(let j=0;j<=4;j++)box(metal,side*(1.56+j*1.585),1.61,1.4,.072,3.22,.112)
      wall(x,.99,6.34,.91,3.21)
      const door=side*.763
      mesh(new T.PlaneGeometry(1.49,2.76),pane,door,1.46,1.23,false)
      for(const u of [side*.025,side*1.496])box(metal,u,1.48,1.25,.044,2.93,.075)
      for(const [i,c] of [red,green,orange].entries())box(c,door,1.11+i*.065,1.284,1.426,.055,.016)
      box(cream,side*.142,1.31,1.34,.038,.53,.062)
      box(metal,door,.076,1.24,1.51,.103,.085)
    }
    box(metal,0,2.96,1.25,3.08,.18,.31)
    box(metal,0,3.19,1.39,15.97,.13,.19)
    box(green,0,.062,2.06,2.98,.022,1.19,null,false)
    fascia(k,15.91,1.13,3.86,1.79)

    // Two outward faces on the projecting blade are legible from either end of the arcade.
    const blade=lit(paint(256,256,c=>{
      c.fillStyle='#007653';c.fillRect(0,0,256,256)
      c.fillStyle='#fffef4';c.fillRect(15,15,226,226)
      c.textAlign='center';c.fillStyle='#df3025';c.font='900 238px Arial';c.fillText('7',128,216)
      c.fillStyle='#ff761a';c.fillRect(61,51,99,32)
      c.fillStyle='#fffef4';c.fillRect(30,115,196,46)
      c.fillStyle='#007653';c.font='900 43px Arial';c.fillText('ELEVEN',128,154,188)
    }))
    box(metal,-7.36,4.43,2.99,.12,.18,1.53)
    box(metal,-7.36,3.81,3.22,.17,1.15,1.15)
    for(const side of [-1,1])mesh(new T.PlaneGeometry(1.09,1.09),blade,-7.36+side*.09,3.81,3.22,false).rotateY(side*Math.PI/2)
  },shopDoor.yaw,'Ruyi_Store')
}

export function shopInterior(k,{box,wall,sign,solid,plant}){
  const zone='Ruyi_Interior',pane=glass()
  const white=new T.MeshStandardMaterial({color:cream,emissive:0xfff9df,emissiveIntensity:.9})
  k.local(0,0,1,1,1,()=>{
    // Keep the payment surface low and its centre clear of screens and merchandise.
    solid(oak,0,-1.35,4.52,.8,.93)
    box(cream,0,.96,-1.35,4.62,.075,.86)
    box(metal,0,.07,-.942,4.5,.14,.025)
    for(const [i,c] of [red,green,orange].entries())box(c,0,.63+i*.097,-.941,4.51,.074,.025)
    for(const side of [-1,1]){
      const x=side*1.91
      box(metal,x,3.78,-1.35,.026,1.45,.026)
      box(green,x,2.87,-1.35,.14,.57,.19)
      plant(side*6.71,6.58);wall(side*6.71,6.58,.65,.65,.73)
    }
    box(cream,0,2.87,-1.35,3.7,.57,.18)
    sign('收银台',0,2.87,-1.248,2.28,.5,0,true)
    box(metal,.91,1.03,-1.37,.41,.065,.32)
    box(metal,.91,1.19,-1.42,.086,.3,.086)
    box(metal,.91,1.38,-1.42,.61,.4,.072)
    box(0x92dccf,.91,1.38,-1.378,.55,.33,.015)
    for(let i=0;i<3;i++)box(green,.87,1.47-i*.079,-1.368,.38-i*.05,.023,.006)
    box(metal,-.67,1.084,-1.19,.23,.15,.29,[-.27,0,0])
    box(0x72b3ae,-.67,1.155,-1.15,.18,.025,.19,[-.27,0,0])
    // Receipt printer and a breakfast pickup tray, clear of the centre aisle.
    box(metal,1.38,1.077,-1.39,.256,.159,.26)
    box(0x213135,1.38,1.16,-1.38,.19,.012,.033)
    box(cream,1.38,1.212,-1.365,.146,.119,.006,[.24,0,0])
    for(let i=0;i<3;i++)box(metal,1.38,1.244-i*.019,-1.353-i*.0046,.095-i*.016,.006,.003,[.24,0,0])
    box(0x77dc99,1.462,1.12,-1.257,.033,.014,.008)
    box(green,1.894,1.017,-1.34,.633,.039,.38)
    box(oak,1.894,1.04,-1.34,.596,.012,.342)
    for(const x of [1.73,1.96]){
      k.cyl(cream,x,1.145,-1.392,.074,.198)
      k.cyl(orange,x,1.141,-1.392,.075,.06)
      k.cyl(green,x,1.25,-1.392,.083,.023)
      k.orb(cream,x+.06,1.109,-1.238,.1,.066,.064)
      box(0x254337,x+.06,1.091,-1.185,.085,.087,.024)
    }
    // Glass warming case with two trays beside the till.
    for(const y of [1.027,1.279,1.53])box(0xd19b52,-1.62,y,-1.38,1.03,.047,.57)
    for(const x of [-2.1,-1.14]){
      for(const z of [-1.62,-1.098])box(metal,x,1.28,z,.036,.52,.036)
      k.mesh(new T.PlaneGeometry(.515,.47),pane,x,1.28,-1.36,false).rotateY(x<-1.62?-Math.PI/2:Math.PI/2)
    }
    k.mesh(new T.PlaneGeometry(1,.47),pane,-1.62,1.28,-1.084,false)
    for(const y of [1.12,1.37])for(let j=0;j<3;j++){
      const x=-1.92+j*.3
      k.orb(0xd28941,x,y,-1.35,.132,.072,.117)
      k.orb(0xf4c670,x,y+.025,-1.35,.111,.056,.096)
      for(const u of [-.043,0,.043])k.orb(0xffe5ad,x+u,y+.071,-1.308,.009,.006,.017,[0,.4,0])
    }
    // Service sideboard with two coffee dispensers and paper cups.
    solid(0x48605d,0,-3.71,4.45,.73,.95)
    box(cream,0,.99,-3.71,4.54,.09,.81)
    for(const x of [-1.45,1.45]){
      box(metal,x,1.405,-3.78,.72,.75,.46)
      box(0x202f32,x,1.29,-3.54,.52,.38,.09)
      box(0x88cdb7,x,1.65,-3.54,.43,.12,.04)
      k.cyl(cream,x,1.142,-3.46,.08,.2)
      for(let j=0;j<6;j++)k.cyl(cream,x-Math.sign(x)*.55,1.11+j*.048,-3.48,.077,.14)
    }
    // Back-wall cold cases. The room's own sign occupies the wall above this strip.
    fascia(k,14.46,.84,2.73,-6.82)
    for(let j=0;j<6;j++){
      const x=(j-2.5)*2.4
      solid(metal,x,-7.37,2.39,.76,2.31)
      wall(x,-6.84,2.4,.37,2.31)
      box(0x789897,x,1.19,-7.01,2.34,2.16,.12)
      stock(k,x,-6.82,2.32,5,j,true)
      k.mesh(new T.PlaneGeometry(2.32,2.08),pane,x,1.15,-6.55,false)
      k.mesh(new T.BoxGeometry(2.29,.059,.12),white,x,2.2,-6.69,false)
      for(const s of [-1,1]){
        box(metal,x+s*1.164,1.15,-6.55,.052,2.3,.08)
        box(cream,x+s*.087,1.14,-6.49,.033,.56,.06)
      }
      box(metal,x,1.15,-6.56,.045,2.23,.06)
    }
    for(const side of [-1,1]){
      for(const [i,c] of [red,green,orange].entries())box(c,side*7.795,2.66+i*.18,0,.034,.14,15.76)
      for(const z of [-2.6,2.76]){
        const x=side*3.89
        solid(metal,x,z,.96,3.54,.2)
        wall(x,z,.96,3.54,1.72)
        box(cream,x,.92,z,.112,1.52,3.53)
        box(green,x,1.72,z,.99,.09,3.6)
        for(const s of [-1,1])box(oak,x,.94,z+s*1.756,.97,1.48,.067)
      }
    }
  },0,zone)
  for(const side of [-1,1])for(const z of [-2.6,2.76]){
    for(const face of [-1,1]){
      k.local(side*3.89+face*.263,z,1,1,1,()=>{
        stock(k,0,0,3.42,4,(z>0?3:0)+side+1+face+1)
      },-face*Math.PI/2,zone)
    }
    k.local(side*7.34,z,1,1,1,()=>{
      solid(0xe7d6bc,0,-.195,3.58,.38,2.21)
      stock(k,0,.19,3.52,5,z>0?1:4,side>0&&z<0)
      wall(0,.2,3.58,.43,2.21)
      sign(side<0?(z>0?'日用百货':'方便食品'):(z>0?'牛奶面包':'冷藏饮料'),0,2.18,.415,2.33,.36,0,true)
    },side*Math.PI/2,zone)
  }
  return [0,-2.14]
}

export function shopKeeper(scene){
  const skin=npcStudent()
  if(!skin)throw Error('Call prepareAvatar() before creating a shopkeeper')
  const root=new T.Group(),model=skin.root,at=name=>model.getObjectByName(name)
  root.name='Shopkeeper';scene.add(root);root.add(model)
  model.scale.set(1.018,.973,1.018)
  const actor={id:'host-auntie',style:35,posePhase:0,look:0,carry:-1,range:0,speed:0,
    appearance:{female:true,age:50,face:17,hair:2,layer:6,lower:1,design:0,bag:null,skin:0xf3cdb6,accessories:['watch','glasses']}}
  const chest=at('Chest'),head=at('Skull'),face=at('FaceF')
  const arm=at('RArm'),elbow=at('RForearm'),wrist=at('RPalm'),left=at('LForearm')
  const badge=paint(256,96,(c,w,h)=>{
    c.fillStyle='#fff8ec';c.fillRect(0,0,w,h)
    c.fillStyle='#d73224';c.fillRect(0,0,18,h)
    c.fillStyle='#184838';c.font='bold 65px Microsoft YaHei, sans-serif';c.textAlign='center';c.textBaseline='middle'
    c.fillText('红阿姨',136,50,208)
  })
  const tag=new T.Mesh(new T.PlaneGeometry(.135,.051).rotateY(Math.PI),new T.MeshStandardMaterial({map:badge}))
  tag.name='NameBadge';tag.position.set(.058,.09,-.143);tag.rotation.y=-.23
  tag.castShadow=tag.receiveShadow=true;chest.add(tag)
  root.traverse(o=>{o.userData.zone='Shopkeeper'})
  const keeper={root,animate}
  const rotation=new T.Quaternion(),euler=new T.Euler()
  function animate(t=0){
    const phase=T.MathUtils.euclideanModulo(t+1,7.6)-1
    const ease=(a,b)=>T.MathUtils.smoothstep(phase,a,b)
    const lift=ease(-.64,-.04)-ease(1.36,2.05),wave=ease(-.07,.21)-ease(1.03,1.37)
    const beat=(phase-.12)*8.9,nod=ease(-.24,.1)-ease(.1,.52),glance=ease(3.53,3.74)-ease(4.4,4.67)
    const blink=at=>ease(at-.078,at)-ease(at+.018,at+.152)
    actor.down=!!keeper.down;actor.flight=keeper.flight;actor.fell=keeper.fell
    actor.look=actor.down?0:.13*glance
    skin.update(actor,t,green,0)
    actor.flight=null
    if(actor.down)return
    head.rotateX(-.09*nod-.072*glance);head.rotateZ(-.045*lift)
    expression(face,'Blink',blink(1.92)+blink(5.27));expression(face,'Smile',.27+.47*lift)
    expression(face,'Talk',.27*wave*(1+Math.sin(beat)))
    left.rotateX(1.73+.04*Math.sin(2.17*t))
    // Aim from the clavicle in chest coordinates so a turn toward the customer
    // carries the whole greeting. Sweep the palm outside the face silhouette.
    const sweep=wave*Math.sin(beat)
    rotation.setFromEuler(euler.set(Math.PI+.29+.62*lift,0,.15+.66*lift,'ZXY'))
    arm.quaternion.copy(arm.parent.quaternion).invert().multiply(rotation)
    rotation.invert().multiply(rotationTarget.setFromEuler(euler.set(-1.27+.99*lift,0,-.09-.03*lift+.19*sweep,'ZXY')))
    elbow.quaternion.copy(rotation)
    wrist.rotation.set(.04,.07+lift*1.4,.23*wave*Math.sin(beat-.53),'ZXY')
    model.userData.correctClothing?.()
  }
  const rotationTarget=new T.Quaternion()
  animate(0)
  return keeper
}
