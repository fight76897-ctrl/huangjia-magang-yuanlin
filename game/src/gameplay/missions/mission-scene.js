// Everything that missions put into the world. Each helper owns its meshes and
// hides them when idle, so a player who never opens the phone pays nothing.
import * as T from 'three'
import {part} from '../../actors/avatar/avatar-mesh.js'
import {ground} from '../../world/map/layout.js'

const {lerp,clamp,smoothstep}=T.MathUtils
const glow=(color,opacity=1,extra={})=>new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,fog:false,...extra})

// A shaft of light, a turning gem and a ring on the ground.
export function beacon(scene){
  const root=new T.Group();root.name='MissionBeacon';root.visible=false
  const shaft=new T.CylinderGeometry(.5,.62,1,24,1,true).translate(0,.5,0)
  const fade=new Float32Array(shaft.attributes.position.count*3)
  for(let i=0;i<shaft.attributes.position.count;i++)fade.fill(shaft.attributes.position.getY(i)>.5?0:1,i*3,i*3+3)
  shaft.setAttribute('color',new T.BufferAttribute(fade,3))
  const beam=new T.Mesh(shaft,glow(0xffd27a,.42,{vertexColors:true,blending:T.AdditiveBlending,side:T.DoubleSide}))
  const gem=new T.Mesh(new T.OctahedronGeometry(.34).scale(.8,1.25,.8),glow(0xffd27a,.95))
  const ghost=new T.Mesh(gem.geometry,glow(0xffd27a,.28,{depthTest:false}));ghost.renderOrder=8
  const ring=new T.Mesh(new T.RingGeometry(.86,1,40).rotateX(-Math.PI/2),glow(0xffd27a,.8))
  root.add(beam,gem,ghost,ring);scene.add(root)
  const parts=[beam,gem,ghost,ring]
  return {root,
    show(x,z,color=0xffd27a,size=1){
      root.visible=true;root.position.set(x,ground(x,z)+.05,z)
      for(const m of parts)m.material.color.setHex(color)
      ring.scale.setScalar(2.1*size);root.userData.size=size
    },
    hide(){root.visible=false},
    update(t,eye){
      if(!root.visible)return
      const range=Math.hypot(eye.x-root.position.x,eye.z-root.position.z),far=clamp(range/70,1,5)
      beam.scale.set(root.userData.size*far*.7,16+range*.16,root.userData.size*far*.7)
      gem.position.y=ghost.position.y=2.75+.16*Math.sin(t*2.6)+range*.02
      gem.rotation.y=ghost.rotation.y=t*1.7
      gem.scale.setScalar(far);ghost.scale.setScalar(far)
      const pulse=(t*.8)%1
      ring.scale.setScalar(root.userData.size*(1.5+pulse));ring.material.opacity=.85*(1-pulse)
    }}
}

// Arrows painted on the way to the goal.
export function trailMarks(scene,max=14){
  const shape=new T.Shape([[-.62,.34],[0,-.42],[.62,.34],[.62,.78],[0,.05],[-.62,.78]].map(p=>new T.Vector2(...p)))
  const mesh=new T.InstancedMesh(new T.ShapeGeometry(shape).rotateX(-Math.PI/2),glow(0xffd27a,.72,{polygonOffset:true,polygonOffsetFactor:-4}),max)
  mesh.name='MissionArrows';mesh.count=0;mesh.frustumCulled=false;scene.add(mesh)
  const m=new T.Matrix4(),q=new T.Quaternion(),up=new T.Vector3(0,1,0),p=new T.Vector3(),s=new T.Vector3()
  return {hide(){mesh.count=0},
    lay(path,t,color){
      mesh.material.color.setHex(color);mesh.count=0
      if(!path||path.length<2)return
      // They flow from the player towards the goal.
      let along=(t*3.4)%5.2-1.2,k=1
      let a=path[0],b=path[1],length=Math.hypot(b[0]-a[0],b[1]-a[1]),done=0
      while(mesh.count<max){
        while(along>done+length&&k<path.length-1){done+=length;k++;a=b;b=path[k];length=Math.hypot(b[0]-a[0],b[1]-a[1])}
        if(along>done+length)break
        const u=(along-done)/(length||1),x=lerp(a[0],b[0],u),z=lerp(a[1],b[1],u)
        // Laid flat, the chevron's tip points towards +Z: turn it along a to b.
        q.setFromAxisAngle(up,Math.atan2(b[0]-a[0],b[1]-a[1]))
        s.setScalar(smoothstep(along,1,6)*(1-.45*mesh.count/max)+.001)
        mesh.setMatrixAt(mesh.count++,m.compose(p.set(x,ground(x,z)+.09,z),q,s));along+=5.2
      }
      mesh.instanceMatrix.needsUpdate=true
    }}
}

const bagArt=({block,line})=>{
  block(0xe8623f,0,.18,0,.40,.36,.34,.03)
  block(0xfff1d8,0,.365,0,.415,.03,.355,.012)
  block(0xfff1d8,0,.18,.172,.25,.2,.008,.01)
  // bowl and steam
  block(0xe8623f,0,.15,.178,.15,.05,.006,.012);block(0xe8623f,0,.118,.178,.07,.018,.006)
  for(const x of [-.035,0,.035])line(0xe8623f,[x,.195,.178],[x+.008,.24,.178],.006)
  for(const s of [-1,1])block(0x2c3640,s*.203,.2,0,.012,.05,.2,.006)
}
// Rides on the scooter, or on the courier's back in every other case.
export function deliveryBox(hero){
  const box=part(hero.root,'mission:bag',bagArt);box.name='DeliveryBox';box.visible=false
  const chest=hero.avatar?.model.getObjectByName('Chest')??hero.root.getObjectByName('Torso'),at=new T.Vector3()
  return {box,hide(){box.visible=false},
    update(state){
      box.visible=!state.tank&&state.mode!=='car'&&!state.swim&&!state.first&&!state.inside?.stairTo
      if(!box.visible)return
      if(state.mode==='scooter'){box.position.set(0,.80,.72);box.rotation.set(0,0,0);box.scale.setScalar(1.08);return}
      hero.root.worldToLocal(chest.getWorldPosition(at))
      box.position.set(at.x,at.y-.16,at.z+.41);box.rotation.set(state.mode==='bike'?-.34:0,0,0);box.scale.setScalar(.92)
    }}
}

export function gates(scene){
  const cloth=new T.MeshLambertMaterial({vertexColors:true}),list=[]
  const make=()=>{
    const root=new T.Group();root.name='RaceGate';root.visible=false
    const posts=part(root,'race:gate',({line,block})=>{
      for(const s of [-1,1]){
        block(0x2b3540,s*4.35,.11,0,.7,.22,.7,.05);line(0xf4f1e6,[s*4.35,.2,0],[s*4.35,4.2,0],.09)
        for(let i=0;i<4;i++)line(0xe4573d,[s*4.35,.55+i*.95,0],[s*4.35,.98+i*.95,0],.094)
      }
      block(0x1f6d63,0,4.32,0,8.9,.74,.12,.03)
    },cloth)
    const curtain=new T.Mesh(new T.PlaneGeometry(8.5,3.9).translate(0,2.05,0),glow(0xffd27a,.16,{side:T.DoubleSide}))
    root.add(posts,curtain);scene.add(root);list.push({root,curtain});return list.at(-1)
  }
  const face=(text,color)=>{
    const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=80
    const c=canvas.getContext('2d');c.fillStyle=color;c.fillRect(0,0,1024,80)
    c.fillStyle='#fff';c.font='bold 58px "Microsoft YaHei","Noto Sans SC",sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(text,512,43)
    if(/终点/.test(text))for(let i=0;i<8;i++)for(let j=0;j<2;j++)for(const x of [0,1024-160]){c.fillStyle=(i+j)%2?'#111':'#fff';c.fillRect(x+i*20,j*40,20,40)}
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
    return new T.Mesh(new T.PlaneGeometry(8.7,.68),new T.MeshBasicMaterial({map,side:T.DoubleSide}))
  }
  return {
    place(i,x,z,yaw,{text,color='#1f6d63',tint=0xffd27a,on=true}={}){
      const g=list[i]??make()
      g.root.visible=on;g.root.position.set(x,ground(x,z),z);g.root.rotation.y=-yaw;g.curtain.material.color.setHex(tint)
      if(g.text!==text){
        g.sign?.removeFromParent();g.back?.removeFromParent();g.text=text
        if(text){
          g.sign=face(text,color);g.sign.position.set(0,4.32,.075)
          g.back=g.sign.clone();g.back.rotation.y=Math.PI;g.back.position.z=-.075;g.root.add(g.sign,g.back)
        }
      }
    },
    hide(){for(const g of list)g.root.visible=false}}
}

// A ribbon behind the wheels. One strip per colour, written in a ring.
export function rainbow(scene){
  const colors=[0xff4d5e,0xff9f3d,0xffe14d,0x55d66b,0x46b4ff,0x9a6bff],length=46
  const position=new Float32Array(length*(colors.length+1)*3),color=new Float32Array(position.length),alpha=new Float32Array(length*(colors.length+1)*4)
  const geometry=new T.BufferGeometry(),index=[],n=colors.length+1
  const c=new T.Color()
  for(let i=0;i<length;i++)for(let j=0;j<n;j++){
    c.setHex(colors[Math.min(j,n-2)])
    alpha.set([c.r,c.g,c.b,0],(i*n+j)*4)
    if(i&&j){const a=(i-1)*n+j-1;index.push(a,a+1,a+n,a+1,a+n+1,a+n)}
  }
  geometry.setAttribute('position',new T.BufferAttribute(position,3));geometry.setAttribute('color',new T.BufferAttribute(alpha,4));geometry.setIndex(index)
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,fog:false}))
  mesh.name='RainbowTrail';mesh.frustumCulled=false;mesh.visible=false;scene.add(mesh)
  const rows=[]
  let last=0
  return {update(t,pos,yaw,speed,on){
    if(on&&speed>1.5&&t-last>.035){
      last=t;rows.unshift({x:pos.x-Math.sin(yaw)*.9,y:pos.y+.08,z:pos.z+Math.cos(yaw)*.9,yaw,t})
      rows.length=Math.min(rows.length,length)
    }
    while(rows.length&&t-rows.at(-1).t>1.7)rows.pop()
    mesh.visible=rows.length>2
    if(!mesh.visible)return
    for(let i=0;i<length;i++){
      const r=rows[Math.min(i,rows.length-1)],age=clamp((t-r.t)/1.7,0,1),fade=i<rows.length?.62*(1-age)**1.5*smoothstep(i,0,3):0
      for(let j=0;j<n;j++){
        const w=(j/(n-1)-.5)*.86,k=(i*n+j)*3
        position[k]=r.x+Math.cos(r.yaw)*w;position[k+1]=r.y+.05*Math.sin(j+t*5-i*.4)+age*.25;position[k+2]=r.z+Math.sin(r.yaw)*w
        alpha[(i*n+j)*4+3]=fade
      }
    }
    geometry.attributes.position.needsUpdate=geometry.attributes.color.needsUpdate=true
  }}
}

const sparkMap=(()=>{let map;return ()=>{
  if(map)return map
  const canvas=document.createElement('canvas');canvas.width=canvas.height=32
  const c=canvas.getContext('2d'),g=c.createRadialGradient(16,16,0,16,16,16)
  g.addColorStop(0,'#fff');g.addColorStop(.35,'#ffffffcc');g.addColorStop(1,'#fff0');c.fillStyle=g;c.fillRect(0,0,32,32)
  return map=new T.CanvasTexture(canvas)
}})()
// Points with their own velocity, gravity and life. Used by fireworks, splashes and pops.
export function sparks(scene,max=900,size=.34,additive=true){
  const position=new Float32Array(max*3),color=new Float32Array(max*4).fill(1),base=new Float32Array(max*3),v=new Float32Array(max*3),life=new Float32Array(max),span=new Float32Array(max),pull=new Float32Array(max)
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(position,3));geometry.setAttribute('color',new T.BufferAttribute(color,4))
  const mesh=new T.Points(geometry,new T.PointsMaterial({size,map:sparkMap(),vertexColors:true,transparent:true,depthWrite:false,fog:false,blending:additive?T.AdditiveBlending:T.NormalBlending}))
  mesh.frustumCulled=false;mesh.visible=false;scene.add(mesh)
  const c=new T.Color()
  let next=0,active=0
  position.fill(-999)
  return {mesh,
    emit(x,y,z,vx,vy,vz,hex,seconds,gravity=6){
      const i=next;next=(next+1)%max
      position.set([x,y,z],i*3);v.set([vx,vy,vz],i*3);c.setHex(hex);base.set([c.r,c.g,c.b],i*3);life[i]=span[i]=seconds;pull[i]=gravity;active=1
    },
    burst(x,y,z,count,speed,hexes,seconds=1.4,gravity=4){
      for(let i=0;i<count;i++){
        const u=Math.random()*2-1,a=Math.random()*Math.PI*2,r=Math.sqrt(1-u*u),s=speed*(.72+.28*Math.random())
        this.emit(x,y,z,Math.cos(a)*r*s,u*s,Math.sin(a)*r*s,hexes[i%hexes.length],seconds*(.7+.5*Math.random()),gravity)
      }
    },
    update(dt){
      if(!active)return
      active=0
      for(let i=0;i<max;i++){
        if(life[i]<=0)continue
        life[i]-=dt;active++
        if(life[i]<=0){position[i*3+1]=-999;continue}
        const k=i*3,drag=Math.exp(-1.1*dt)
        v[k]*=drag;v[k+2]*=drag;v[k+1]=v[k+1]*drag-pull[i]*dt
        position[k]+=v[k]*dt;position[k+1]+=v[k+1]*dt;position[k+2]+=v[k+2]*dt
        // Light fades to black, water has to fade away instead.
        const f=(life[i]/span[i])**.8,m=additive?f:1,n=i*4
        color[n]=base[k]*m;color[n+1]=base[k+1]*m;color[n+2]=base[k+2]*m;color[n+3]=additive?1:Math.min(1,f*1.6)
      }
      mesh.visible=active>0
      geometry.attributes.position.needsUpdate=geometry.attributes.color.needsUpdate=true
    }}
}
export function fireworks(scene,audio){
  const field=sparks(scene,1400,.62),rockets=[]
  const palettes=[[0xff5a6e,0xffc7a0],[0x53d6ff,0xe0fbff],[0xffd45a,0xfff3c4],[0x8cf07a,0xe6ffd6],[0xc48bff,0xffd6f2]]
  return {
    launch(t,pos){
      for(let i=0;i<5;i++)rockets.push({at:t+.15+i*.62,x:pos.x+(Math.random()-.5)*3,z:pos.z+(Math.random()-.5)*3,y:pos.y+1.2,
        vx:(Math.random()-.5)*4,vz:(Math.random()-.5)*4,vy:19+Math.random()*4,fuse:1.25+Math.random()*.35,colors:palettes[(i+Math.floor(Math.random()*5))%5]})
    },
    update(t,dt){
      for(let i=rockets.length-1;i>=0;i--){
        const r=rockets[i]
        if(t<r.at)continue
        if(!r.lit){r.lit=true;audio.sound?.('notify',{volume:.25})}
        r.x+=r.vx*dt;r.z+=r.vz*dt;r.y+=r.vy*dt;r.vy-=9*dt;r.fuse-=dt
        field.emit(r.x,r.y,r.z,(Math.random()-.5),-1.5,(Math.random()-.5),0xffd9a0,.45,2)
        if(r.fuse<=0){
          field.burst(r.x,r.y,r.z,190,10.5,r.colors,1.9,3.2);field.burst(r.x,r.y,r.z,40,4,[0xffffff],1,2)
          audio.event('thud');rockets.splice(i,1)
        }
      }
      field.update(dt)
    }}
}
