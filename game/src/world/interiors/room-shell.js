import * as T from 'three'
import {paint} from '../../shared/utils/draw.js'
import {photo} from '../map/places.js'
import {floorMap} from './room-themes.js'

export function switchable(controls,id,label,active,change){
  const item={id,label,active,get value(){return item.active},set(value){
    item.active=!!value
    change?.(item.active)
    return label+(item.active?'已开启':'已关闭')
  },toggle(){return item.set(!item.active)}}
  controls.push(item)
  return item
}

const sides=[-1,1],metal=0x46555a,ivory=0xf3f2e9
const tones={office:0x5c7167,library:0x883f33,clinic:0x38818a,gym:0x235473,staff:0x886352,
  food:0xa34b32,shop:0x397267,class:0x865446,lab:0x376875,rotunda:0x983d2e,tower:0x803c33,hall:0x733635}

// Tile size, joinery and window sightlines are scenic estimates.
function floorFinish(k,width,depth,wood,wet,theme){
  if(theme&&!wet){
    const {map,size,rough}=floorMap(theme);map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(width*2/size,depth*2/size)
    const material=new T.MeshStandardMaterial({map,roughness:rough})
    k.mesh(new T.PlaneGeometry(width*2,depth*2).rotateX(-Math.PI/2),material,0,0,0,false).name='Room flooring'
    return material
  }
  const map=paint(512,512,(c,w,h)=>{
    c.fillStyle=wood?'#a98056':'#afa99d';c.fillRect(0,0,w,h)
    const palette=wood?['#deb885','#d4ae7d','#e3bc8b','#d4a875']:wet?['#c6d7d4','#c0d3d1']:['#e2dcd1','#e4e0d8','#dedad2']
    const n=wood?12:4
    for(let j=0;j<n;j++)for(let i=wood?-1:0;i<(wood?2:4);i++){
      const u=wood?256:128,x=i*u+(wood?(j%3)*u/3:0),y=j*h/n
      c.fillStyle=palette[(i+5+j*7)%palette.length];c.fillRect(x,y,u-1,h/n-1)
      if(wood)for(let l=0;l<7;l++){
        c.fillStyle='#764c2612';c.fillRect(x+10+l*11,y+3+l*5,u*.53,.9)
      }
    }
    for(let i=0;i<4300;i++){
      c.fillStyle=i%2?'#3725130a':'#ffffff18';c.fillRect((i*773)%512,(i*i*31+i*7)%509,1.6,1.6)
    }
  })
  map.wrapS=map.wrapT=T.RepeatWrapping
  const size=wet?1.6:wood?3:3.2
  map.repeat.set(width*2/size,depth*2/size)
  const material=new T.MeshStandardMaterial({map,roughness:wet?.47:.69})
  k.mesh(new T.PlaneGeometry(width*2,depth*2).rotateX(-Math.PI/2),material,0,0,0,false).name='Room flooring'
  return material
}

// Bake soft contact shading into a second UV map from the fixed furniture
// footprints. Shop and arena fixtures use their own transformed local frames.
function floorContacts(k,material,width,depth){
  const canvas=document.createElement('canvas')
  canvas.width=512;canvas.height=512
  const c=canvas.getContext('2d')
  c.fillStyle='white';c.fillRect(0,0,512,512)
  c.translate(256,256);c.scale(256/width,256/depth)
  const wall=k.wall
  k.wall=(x,z,w,d,h,base=0,yaw=0)=>{
    wall(x,z,w,d,h,base,yaw)
    if(base>.1)return
    c.save();c.translate(x,z);c.rotate(-yaw)
    for(const spread of [.34,.22,.12,.06,.025]){
      c.fillStyle='rgba(0,0,0,.058)'
      c.fillRect(-w/2-spread,-d/2-spread,w+2*spread,d+2*spread)
    }
    c.restore()
  }
  material.aoMap=new T.CanvasTexture(canvas)
  material.aoMap.anisotropy=4
}

export function shell(k,ctx){
  const {scene,site,room,width,depth,ceiling,bath,dorm,library,court,teaching,windows,controls,updates,theme,panes=[]}=ctx
  const small=ceiling<3.4,trim=theme?.trim??tones[site.type]??[0x527c70,0x57728a,0x92624e,0x778253][site.id%4]
  const wet=bath||site.id===38||room==='学生厨房'
  const wood=!!(room&&(/报告厅|形体|舞房|活动室|会议|交流|休息|展厅|圆厅/.test(room)||site.type==='staff'))
  const solid=(color,x,z,w,d,h)=>{box(color,x,h/2,z,w,h,d);wall(x,z,w,d,h)}
  const flooring=floorFinish(k,width,depth,wood,wet,theme)
  if(!court&&!ctx.shop)floorContacts(k,flooring,width,depth)
  const {box,cyl,wall,mesh,sign}=k
  const key=new T.DirectionalLight(0xfff2da,1.4),sky=new T.HemisphereLight(0xf5faff,0xffe8d1,2.44)
  const span=Math.max(width,depth)*1.42
  key.position.set(span*.52,span*1.7,span*.41);key.castShadow=true
  Object.assign(key.shadow.camera,{left:-span,right:span,top:span,bottom:-span,near:.1,far:span*4})
  key.shadow.camera.updateProjectionMatrix();key.shadow.mapSize.set(1024,1024);key.shadow.normalBias=.018
  scene.background=new T.Color(0xc2d9e9);scene.add(key,sky)
  for(const s of sides){
    const plaster=theme&&!wet?theme.plaster:wet?0xe6efef:library?0xf3ebdb:0xeeeae2
    if(theme&&!wet){box(theme.dado,0,.52,s*(depth-.088),width*2-.17,.86,.014,null,false);box(theme.dado,s*(width-.088),.52,0,.014,.86,depth*2-.17,null,false)}
    // Perimeter and ceiling would block all light in the shadow pass.
    box(plaster,0,ceiling/2,s*depth,width*2+.16,ceiling,.16,null,false)
    box(plaster,s*width,ceiling/2,0,.16,ceiling,depth*2,null,false)
    wall(0,s*depth,width*2+.16,.16,ceiling);wall(s*width,0,.16,depth*2,ceiling)
    for(const [h,y,color] of [[.135,.068,metal],[.04,.95,trim],[.096,ceiling-.14,0xd1cbc0]]){
      box(color,0,y,s*(depth-.1),width*2-.16,h,.039)
      box(color,s*(width-.1),y,0,.039,h,depth*2-.16)
    }
  }
  box(ivory,0,ceiling+.02,0,width*2,.17,depth*2,null,false)
  wall(0,0,width*2,depth*2,.16,ceiling-.07)
  const lights=switchable(controls,'lights','照明',true)
  if(!court&&!library){
    const lamp=new T.MeshStandardMaterial({color:0xe3e3da,emissive:0xfff5dc,emissiveIntensity:1.2})
    const glow=new T.BoxGeometry(bath?.74:dorm?.32:1.66,.045,dorm?1.16:.47)
    for(const x of bath||dorm?[0]:sides.map(s=>s*width*.5))for(const z of depth<3?[0]:dorm?[-1.65,2.78]:[-depth*.59,0,depth*.59]){
      box(0xbcbeb9,x,ceiling-.123,z,glow.parameters.width+.09,.118,glow.parameters.depth+.08)
      mesh(glow,lamp,x,ceiling-.203,z,false)
    }
  }
  if(!small&&!court&&!dorm)for(let j=-3;j<=3;j++)box(0xdeddd5,0,ceiling-.074,j*depth/4,width*2-.21,.02,.034,null,false)
  if(!bath&&!court){
    const x=dorm?0:width*.67,z=dorm?-2.73:depth-.32,y=ceiling-(dorm?.45:.51)
    box(ivory,x,y,z,1.48,.42,.33);box(metal,x,y-.126,z+(dorm?.17:-.17),1.32,.081,.029)
    const blade=mesh(new T.BoxGeometry(1.32,.087,.032),new T.MeshLambertMaterial({color:0xc4ceca}),x,y-.124,z+(dorm?.19:-.19),false)
    const ac=switchable(controls,'ac','空调',true)
    updates.push((t,dt)=>{blade.rotation.x=T.MathUtils.damp(blade.rotation.x,ac.active?1.18:0,7,dt)})
  }
  if((dorm&&!bath)||(!teaching&&!library&&!court&&/餐厅|档口|活动室|厨房|休息厅/.test(room))){
    const fan=switchable(controls,'fan','风扇',false),y=ceiling-.38
    cyl(metal,0,ceiling-.2,0,.022,.3);cyl(ivory,0,y,0,.128,.146)
    const rotor=mesh(new T.BoxGeometry(1.47,.025,.13),new T.MeshLambertMaterial({color:0xb0bdbb}),0,y,0)
    const cross=rotor.clone();cross.rotation.y=Math.PI/2;rotor.add(cross)
    let speed=0
    updates.push((t,dt)=>{speed=T.MathUtils.damp(speed,fan.active?9:0,2,dt);rotor.rotation.y+=dt*speed})
  }
  const panels=[],shades=[],leaves=[],views=new Map()
  function windowPane(x,y,z,w,h,angle=0){
    panes.push({x,y,z,w,h})
    const viewsByUse={library:['lake','plaza'],food:['spring','bridge'],shop:['spring','gate'],office:['gate','plaza'],
      gym:['aerial','spring'],clinic:['lake','bridge'],staff:['bridge','lake'],tower:['aerial','lake']}
    const view=bath?'':dorm?(site.id%2?'spring':'library'):(viewsByUse[site.type]??['bridge','lake'])[x>0?1:0]
    if(view&&!views.has(view)){
      const texture=new T.TextureLoader().load(photo(view).src);texture.colorSpace=T.SRGBColorSpace
      views.set(view,texture)
    }
    const mat=new T.MeshBasicMaterial({color:0xc2e9fa,map:views.get(view)??null})
    const pane=new T.PlaneGeometry(w,h),uv=pane.attributes.uv
    const fraction=teaching?w/(depth*2):1,center=teaching?.5+Math.sign(x)*z/(depth*2):.5
    const rx=Math.min(fraction,w/(h*1.5)),ry=Math.min(1,h*1.5*fraction/w)
    for(let i=0;i<uv.count;i++)uv.setXY(i,center+(uv.getX(i)-.5)*rx,.5+(uv.getY(i)-.5)*ry)
    const glass=mesh(pane,mat,x,y,z,false);glass.rotation.y=angle;windows.push(mat)
    const frame=library?trim:metal
    const bar=(u,v,t,b,f,d)=>box(frame,x+u*Math.cos(angle)+t*Math.sin(angle),y+v,z-u*Math.sin(angle)+t*Math.cos(angle),b,f,d,[0,angle,0])
    const n=Math.max(2,Math.ceil(w/1.42))
    for(let i=0;i<=n;i++)bar(w*(i/n-.5),0,.026,.055,h+.066,.064)
    for(const v of [-h/2,h/2,h*.23])bar(0,v,.029,w+.052,.059,.082)
    bar(0,-h/2,.053,w+.083,.075,.145)
    const sash=new T.Mesh(new T.PlaneGeometry(w,h*.26),new T.MeshStandardMaterial({color:0xcce2e4,transparent:true,opacity:.25,side:T.DoubleSide,depthWrite:false}))
    sash.geometry.translate(0,-h*.13,0);sash.position.set(0,h*.5,.048);glass.add(sash);panels.push(sash)
    const edge=new T.Mesh(new T.BoxGeometry(w,.032,.032),new T.MeshLambertMaterial({color:frame}))
    edge.position.y=-h*.26;sash.add(edge)
    if(!bath&&!court){
      const fabric=paint(128,64,c=>{
        c.fillStyle=library?'#b0a28a':dorm?'#73938e':'#73939b';c.fillRect(0,0,128,64)
        for(let i=0;i<128;i++){c.fillStyle=`rgba(26,38,39,${.14+.14*Math.cos(i*.39)})`;c.fillRect(i,0,1,64)}
      })
      fabric.wrapS=T.RepeatWrapping;fabric.repeat.x=Math.max(1,Math.round(w/2))
      const cloth=new T.MeshLambertMaterial({map:fabric})
      for(const s of sides){
        const shade=new T.Mesh(new T.PlaneGeometry(w*.5,h+.1).translate(-s*w*.25,0,0),cloth)
        shade.position.set(s*w*.5,0,.124);shade.scale.x=.08;glass.add(shade);shades.push(shade)
      }
    }
  }
  function portal(x,z,title,angle=0){
    const h=small?2.12:2.45,w=small?1.12:1.56,n=Math.cos(angle)
    box(0x302e29,x,h/2,z,w,h,.078)
    wall(x,z+n*.038,w+.12,.173,h)
    for(const s of sides)box(trim,x+s*(w+.06)/2,h/2,z,.08,h,.154)
    box(trim,x,h+.049,z,w+.143,.098,.155)
    const material=new T.MeshLambertMaterial({color:dorm?0xd8d5c4:0x996546})
    for(const s of sides){
      const leaf=mesh(new T.BoxGeometry(w*.496,h,.062),material,x+s*w*.25,h/2,z+n*.078,false)
      const lite=new T.Mesh(new T.BoxGeometry(w*.36,h*.31,.068),new T.MeshStandardMaterial({color:0xacc6c7,roughness:.24}))
      lite.position.y=h*.164;leaf.add(lite)
      const grip=new T.Mesh(new T.BoxGeometry(.026,.31,.062),new T.MeshStandardMaterial({color:0xdfc38d}))
      grip.position.set(-s*w*.174,1.04-h/2,n*.057);leaf.add(grip)
      leaves.push({x,z,leaf,s,w})
    }
    sign(title,x,h+.383,z+n*.152,small?1.83:2.53,small?.36:.5,angle)
  }
  portal(0,depth-.18,!room?'出口':bath?'返回宿舍':room.startsWith('研讨室 ')?'返回研讨室':'返回大堂',Math.PI)
  const switchX=small?.81:1.05
  box(ivory,switchX,1.26,depth-.153,.13,.16,.072)
  box(0xb6b9b3,switchX,1.26,depth-.196,.092,.11,.022)
  if(!bath&&!dorm){
    const x=-1.26,z=depth-.246
    box(0xab3831,x,.69,z,.39,1.12,.31);wall(x,z,.39,.31,1.25)
    box(0xe4ddcd,x,.75,z-.161,.36,.57,.03);sign('消火栓',x,.74,z-.184,.33,.12,Math.PI,true)
    if(!small)sign('安全出口',0,3.37,depth-.2,1.25,.31,Math.PI)
  }
  function finish(){
    const shade=shades.length&&switchable(controls,'curtains','窗帘',true)
    const vent=panels.length&&switchable(controls,'windows','窗户',false)
    const door=switchable(controls,'door','房门',false)
    const fixtures=new Map()
    scene.traverse(o=>{if(o.isMesh&&o.material?.emissiveIntensity>=.85&&o.material.emissive?.getHex()&&!o.material.map)fixtures.set(o.material,o.material.emissiveIntensity)})
    return (t,dt,state={})=>{
      const daylight=(1-(state.night??0)*.96)*(state.weather?.69:1)
      const sun=daylight*(shade&&!shade.active?.32:1)
      sky.intensity=.24+sun*.83+(lights.active?1.31:0);key.intensity=.11+sun*1.26+(lights.active?.26:0)
      for(const [mat,intensity] of fixtures)mat.emissiveIntensity=lights.active?intensity:0
      for(const mat of windows)mat.color.set(0xf2fcff).multiplyScalar(.09+daylight*.94)
      for(const m of shades)m.scale.x=T.MathUtils.damp(m.scale.x,shade.active?.08:1,6,dt)
      for(const m of panels)m.rotation.x=T.MathUtils.damp(m.rotation.x,vent.active?-.51:0,6,dt)
      for(const {x,z,s,w,leaf} of leaves){
        const open=door.active||state.pos&&Math.hypot(state.pos.x-x,state.pos.z-z)<1.46
        leaf.scale.x=T.MathUtils.damp(leaf.scale.x,open?.11:1,8,dt)
        leaf.position.x=x+s*w*(.5-.25*leaf.scale.x)
      }
      for(const update of updates)update(t,dt,state)
    }
  }
  return {key,solid,windowPane,portal,finish,trim,surface:wood||court?'wood':'tile'}
}
