import * as T from 'three'
import {ground} from '../../world/map/layout.js'
import {wheelRadius,soleOffset} from '../../vehicles/bicycle/cycling.js'

const {smoothstep,lerp}=T.MathUtils
const sizes=[0,1024,2048,4096],contactRanges=[8,11,15,19]
const shadowLayer=30
const right=new T.Vector3(),up=new T.Vector3(),normal=new T.Vector3()

// Changing mapSize alone does not resize an existing WebGLShadowMap target.
export function shadowResolution(light,level,limit=4096){
  const s=light.shadow,size=Math.min(sizes[level],limit)
  light.castShadow=size>0
  if(!size||s.mapSize.x===size)return
  s.dispose();s.map=s.mapPass=null
  s.mapSize.setScalar(size);s.needsUpdate=true
}

// Snap in the light's two image axes. Quantizing world X/Z moves oblique shadows.
export function shadowFrame(light,p,direction,span,distance){
  const s=light.shadow,c=s.camera,step=2*span/s.mapSize.x
  if(c.right!==span||c.far!==distance*2){
    Object.assign(c,{left:-span,right:span,bottom:-span,top:span,near:.1,far:distance*2})
    c.updateProjectionMatrix();s.needsUpdate=true
  }
  normal.copy(direction).normalize()
  right.crossVectors(c.up,normal).normalize();up.crossVectors(normal,right)
  const x=p.dot(right),y=p.dot(up),target=light.target.position
  target.copy(p).addScaledVector(right,Math.round(x/step)*step-x).addScaledVector(up,Math.round(y/step)*step-y)
  light.position.copy(target).addScaledVector(normal,distance)
  s.camera.layers.enable(shadowLayer)
}

// Preserve existing pavement, foliage and fabric shaders. Taper the outer 14%.
const receivers=new WeakSet()
const lighting=T.ShaderChunk.lights_fragment_begin.replace('directionalLightShadow.shadowIntensity,',
  'directionalLightShadow.shadowIntensity * (1. - smoothstep(.86, 1., max(abs(vDirectionalShadowCoord[ i ].x * 2. - 1.), abs(vDirectionalShadowCoord[ i ].y * 2. - 1.)))),')
export function softenEdge(m){
  if(!m||receivers.has(m)||!(m.isMeshLambertMaterial||m.isMeshPhongMaterial||m.isMeshStandardMaterial))return
  receivers.add(m)
  const previous=m.onBeforeCompile,key=m.customProgramCacheKey()
  m.customProgramCacheKey=()=>key+'-shadow-edge'
  m.onBeforeCompile=function(shader,renderer){
    previous.call(this,shader,renderer)
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_begin>',lighting)
  }
  m.needsUpdate=true
}

// Use the room's own key, window positions and switches.
export function roomShadows({scene,width,depth,windows,controls},key){
  const dir=new T.Vector3(),centre=new T.Vector3(),pane=new T.Vector3()
  const curtains=controls.find(c=>c.id==='curtains'),lights=controls.find(c=>c.id==='lights')
  let area=0
  for(const m of scene.children){
    if(!windows.includes(m.material))continue
    const {width:w,height:h}=m.geometry.parameters
    if(w*h>area){area=w*h;pane.copy(m.position);pane.y=0;pane.normalize()}
  }
  if(!area)pane.set(.78,0,.62)
  key.name='RoomKey';scene.add(key.target)
  const span=Math.hypot(width,depth)+.5
  return state=>{
    const level=state.quality??2,day=(1-(state.night??0))*(curtains?.active===false?.2:1)
    const lit=lights?.active!==false,sun=day*(state.weather===0||state.weather===8?1:.48)
    const angle=((state.hour??12)-12)*Math.PI/12
    const slant=sun*(.55+.46*Math.abs(Math.sin(angle)))
    dir.set(.18+pane.x*slant+.28*sun*Math.sin(angle),1,.14+pane.z*slant)
    shadowResolution(key,level)
    shadowFrame(key,centre,dir,span,span+10)
    key.shadow.bias=-.00012;key.shadow.normalBias=.009
    key.shadow.radius=(2.2-1.12*sun)*key.shadow.mapSize.x/1024
    key.shadow.intensity=.66+.28*sun
    if(lit)key.intensity+=.36*(1-sun)
  }
}

// Collision uses a common datum of 0 on flat land. The rendered asphalt,
// pathways and lawns are deliberately staggered by several centimetres.
function flatGround(scene){
  const grid=new Map(),cell=x=>Math.floor(x/8),key=(x,z)=>x*4096+z
  for(const mesh of scene.children){
    if(!/^(Roads|Footways|SouthAvenueGreen|CentralGreen)$/.test(mesh.name))continue
    const {index,attributes:{position:v}}=mesh.geometry
    for(let i=0;i<(index?.count??v.count);i+=3){
      const a=index?index.getX(i):i,b=index?index.getX(i+1):i+1,c=index?index.getX(i+2):i+2
      const x=v.getX(a),z=v.getZ(a),u=v.getX(b)-x,w=v.getZ(b)-z,r=v.getX(c)-x,s=v.getZ(c)-z
      const det=u*s-w*r
      if(Math.abs(det)<1e-8)continue
      const tri={x,z,ux:s/det,uz:-r/det,vx:-w/det,vz:u/det,y:mesh.position.y}
      const right=cell(x+Math.max(0,u,r)),back=cell(z+Math.max(0,w,s))
      for(let j=cell(x+Math.min(0,u,r));j<=right;j++)for(let k=cell(z+Math.min(0,w,s));k<=back;k++){
        const id=key(j,k)
        if(!grid.has(id))grid.set(id,[])
        grid.get(id).push(tri)
      }
    }
  }
  return (x,z)=>{
    const list=grid.get(key(cell(x),cell(z)))
    let y=-.068
    if(list)for(const t of list){
      if(t.y<=y)continue
      const dx=x-t.x,dz=z-t.z,a=t.ux*dx+t.uz*dz,b=t.vx*dx+t.vz*dz
      if(a>=0&&b>=0&&a+b<=1)y=t.y
    }
    return y
  }
}

// One instanced, depth-tested strip per sole. Heel and forefoot opacities
// depend on their own clearances, including the rolling phase of a step.
function contactBatch(){
  const g=new T.PlaneGeometry(2,2).rotateX(-Math.PI/2)
  const falloff=new T.InstancedBufferAttribute(new Float32Array(256*4),4).setUsage(T.DynamicDrawUsage)
  g.setAttribute('falloff',falloff)
  const material=new T.ShaderMaterial({transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,
    vertexShader:`attribute vec4 falloff;
      varying vec2 local;
      varying vec4 weight;
      void main(){
        local=position.xz;
        weight=falloff;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec2 local;
      varying vec4 weight;
      void main(){
        float clipEdge=smoothstep(weight.z-.06,weight.z,local.y)*(1.-smoothstep(weight.w,weight.w+.06,local.y));
        vec2 p=local*vec2(1.+.12*local.y,1.);
        float coverage=1.-smoothstep(.0,1.,dot(p*p,p*p));
        float opacity=mix(weight.x,weight.y,smoothstep(-.5,.5,local.y));
        gl_FragColor=vec4(.048,.041,.067,opacity*clipEdge*coverage*coverage);
        #include <colorspace_fragment>
      }`})
  const batch=new T.InstancedMesh(g,material,falloff.count)
  batch.name='SoleContacts';batch.frustumCulled=false;batch.count=0
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const matrix=new T.Matrix4()
  function put(x,z,y,dx,dz,width,length,fore,heel,height){
    if(batch.count>=falloff.count||Math.max(fore,heel)<.003)return
    let slope=0,tilt=0,start=-1,end=1
    if(height){
      const a=height(x-dx*length,z-dz*length)-y,b=height(x+dx*length,z+dz*length)-y
      const c=height(x+dz*width,z-dx*width)-y,d=height(x-dz*width,z+dx*width)-y
      // Clip to the supporting tread, never bridge a vertical riser.
      if(Math.abs(a)>.085||Math.abs(b)>.085){
        if(Math.abs(a)>.085)start=Math.abs(height(x-dx*length*.5,z-dz*length*.5)-y)>.085?-.18:-.64
        if(Math.abs(b)>.085)end=Math.abs(height(x+dx*length*.5,z+dz*length*.5)-y)>.085?.18:.64
      }else slope=(b-a)*.5
      if(Math.max(Math.abs(c),Math.abs(d))<.08)tilt=(c-d)*.5
    }
    matrix.set(dz*width,0,dx*length,x, tilt,1,slope,y+.005, -dx*width,0,dz*length,z, 0,0,0,1)
    falloff.setXYZW(batch.count,fore,heel,start,end)
    batch.setMatrixAt(batch.count++,matrix)
  }
  function finish(){
    batch.visible=!!batch.count
    for(const attr of [batch.instanceMatrix,falloff]){
      attr.clearUpdateRanges();attr.addUpdateRange(0,batch.count*attr.itemSize);attr.needsUpdate=true
    }
  }
  return {batch,put,finish,dispose(){batch.removeFromParent();batch.dispose();g.dispose();material.dispose()}}
}

// The stair room batches ceiling, side walls, steps and rails in one draw.
// Only skip the shell in the depth pass. Keep tread and handrail occlusion.
function stairLight(room){
  const {scene,ceiling}=room,key=scene.children.find(o=>o.isDirectionalLight)
  if(!key)return
  key.name='StairKey';scene.add(key.target)
  const depth=new T.MeshDepthMaterial(),centre=new T.Vector3(0,2,0),dir=new T.Vector3()
  depth.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
      if(instanceMatrix[3].y>${(ceiling-.22).toFixed(3)} || length(instanceMatrix[1].xyz)>${(ceiling-.1).toFixed(3)})gl_Position=vec4(2.,2.,2.,1.);`)
  }
  for(const m of scene.children)if(m.isInstancedMesh&&m.geometry.type==='BoxGeometry')m.customDepthMaterial=depth
  return {
    update(state){
      shadowResolution(key,state.quality??2)
      dir.set(-.54+.27*state.night,1,.22)
      shadowFrame(key,centre,dir,9,18)
      key.shadow.normalBias=.005;key.shadow.bias=-.00008
      key.shadow.radius=1.15*key.shadow.mapSize.x/1024;key.shadow.intensity=.86
    },
    dispose(){depth.dispose();key.shadow.dispose()}
  }
}

const wheels={FrontWheel:wheelRadius,RearWheel:wheelRadius,ScooterFrontWheel:.213,ScooterRearWheel:.213,CruiserWheel:.036}
const human=/^(L|R)Ankle$/,driver=/^(Left|Right)Foot$/,paw=/^(Paw(Front|Rear)[LR]|[FH][LR]Hoof)$/
const dynamic=/^(CampusCrowds|CampusAthletes|CampusAvatar|CampusVisitor|CampusStudent_|CampusWildlife|NightPatrol|Traffic_|Wetland_(Calf|Lamb)|Jinghu_BlackSwan|RowingBoat|Shopkeeper|Ruyi shopper|Bowl$|Teaser$|Pet$|FixedNPC|Fleet_)/
function isActor(o){
  const child=o.children[0]
  return dynamic.test(o.name)||o.name.startsWith('IndoorResident_')||child?.name==='RiderFrame'||child?.name==='Body'||child?.name==='ShundeStudent'
}
function visible(o,root){
  for(;o&&o!==root;o=o.parent)if(!o.visible)return false
  return o===root
}
function legacy(o,root){
  const m=o.material
  if(!m?.isMeshBasicMaterial||!m.transparent||m.depthWrite)return false
  if(o.parent?.name==='CarRoadEffects')return m.blending===T.SubtractiveBlending
  return o.parent===root&&!o.name&&(['RingGeometry','CircleGeometry'].includes(o.geometry.type)||
    o.geometry.type==='PlaneGeometry'&&o.geometry.parameters.width===1.1)
}

// Only actor subtrees are revisited. Keep skinning, morph targets, alphaTest
// and visible/layer masks in Three's own depth pass, never a second proxy rig.
function actorParts(root){
  const meshes=[],feet=[],tyres=[],standins=[]
  // A new prop may be attached several bones below an unchanged scene root.
  const nodes=[]
  let stale=false
  const invalidate=()=>{stale=true}
  root.traverse(o=>{
    const name=o.name
    if(!o.isMesh||o.children.length){
      o.addEventListener('childadded',invalidate);o.addEventListener('childremoved',invalidate);nodes.push(o)
    }
    if(o.isMesh){
      if(legacy(o,root)){o.layers.disableAll();o.castShadow=false;return}
      const m=o.material
      if(m.blending===T.AdditiveBlending||m.blending===T.SubtractiveBlending||m.transparent&&!m.alphaTest&&!m.alphaMap&&!m.isMeshStandardMaterial)return
      if(m.transparent&&!m.alphaTest&&m.opacity<.95)return
      if(m.transparent&&/hair|fringe|lash/i.test(name+' '+m.name)&&(m.map||m.alphaMap)&&!m.alphaTest){
        m.alphaTest=.36;m.needsUpdate=true
      }
      o.receiveShadow=true
      if(o.isSkinnedMesh||m.alphaTest>0||/Umbrella/i.test(name))m.shadowSide=T.DoubleSide
      meshes.push(o)
    }
    const radius=wheels[name]??(name.endsWith('Axle')?o.parent.userData.radius??.296:0)
    if(radius)tyres.push({node:o,radius})
    if(o.parent?.name==='Lean'&&o.isMesh&&Math.abs(Math.abs(o.position.z)-.55)<.001)tyres.push({node:o,radius:o.position.y})
    if(o.isBone&&human.test(name))feet.push({node:o,toe:o.children.find(c=>c.name===name[0]+'Toe')})
    else if(o.isBone&&paw.test(name))feet.push({node:o,hoof:name.endsWith('Hoof'),animal:true})
    else if(driver.test(name))standins.push({node:o})
    else if(name==='Foot'&&root.name.startsWith('Jinghu_BlackSwan'))feet.push({node:o,animal:true})
  })
  return {meshes,feet,standins,tyres,get stale(){return stale},detach(){
    for(const node of nodes){node.removeEventListener('childadded',invalidate);node.removeEventListener('childremoved',invalidate)}
  }}
}

export function characterShadows({renderer,scene,state,hero,floorAt=ground}){
  const player=hero.root,flat=flatGround(scene),cache=new WeakMap(),registered=new Set()
  const point=new T.Vector3(),toe=new T.Vector3(),instance=new T.Matrix4(),wheel=new T.Vector3()
  const stats={contacts:0,shoes:0,wheels:0,paws:0,players:0,casters:0,skins:0,registered:0}
  const tempMasks=new Map()
  let active,contacts,stair,oldBefore,oldAfter,focus,range,level,roots,dirty=true,firstOnly=false
  function register(object){
    const root=object.root||object
    registered.add(root);dirty=true;cache.get(root)?.detach();cache.delete(root)
    return ()=>{registered.delete(root);cache.get(root)?.detach();cache.delete(root);dirty=true}
  }
  function changed(){dirty=true}
  function detach(){
    if(!active)return
    active.removeEventListener('childadded',changed);active.removeEventListener('childremoved',changed)
    active.onBeforeRender=oldBefore;active.onAfterRender=oldAfter
    contacts.dispose();stair?.dispose();stair=null;active=null
  }
  function connect(target){
    detach();active=target;dirty=true
    if(state.inside?.heightAt&&active===state.inside.scene)stair=stairLight(state.inside)
    contacts=contactBatch();active.add(contacts.batch)
    oldBefore=active.onBeforeRender;oldAfter=active.onAfterRender
    active.addEventListener('childadded',changed);active.addEventListener('childremoved',changed)
    active.onBeforeRender=before;active.onAfterRender=after
  }
  function update(t,camera,target=state.inside?.scene||scene){
    if(target!==active)connect(target)
    level=state.quality??2;range=contactRanges[level]
    renderer.shadowMap.enabled=level>0
    renderer.shadowMap.type=T.PCFShadowMap
    focus=state.crowdFocus||state.pos||camera.position
    stair?.update(state)
  }
  function stamp(x,z,dx,dz,width,length,front,back,weight,root){
    const sample=active!==scene||root===player?floorAt:ground
    const h=sample(x,z),isFlat=!h&&active===scene&&!state.deck
    const y=isFlat?flat(x,z):h
    const strength=weight*(level?.37:.51)
    const clearance=root===player&&state.mode!=='walk'||root.name.startsWith('Traffic_')?.085:.17
    const fore=strength*(1-smoothstep(front-h,.01,clearance)),heel=strength*(1-smoothstep(back-h,.01,clearance))
    contacts.put(x,z,y,dx,dz,width,length,fore,heel,(!isFlat||root===player)&&!state.deck?sample:null)
  }
  function foot(f,root,gain){
    const {node,animal,hoof}=f,e=node.matrixWorld.elements
    point.setFromMatrixPosition(node.matrixWorld)
    const scale=Math.hypot(e[4],e[5],e[6]),count=contacts.batch.count
    if(animal){
      const r=(hoof?.105:.068)*scale
      stamp(point.x,point.z,0,1,r,r*1.25,point.y-.04*scale,point.y-.04*scale,gain*.88,root)
      stats.paws+=contacts.batch.count-count;return
    }
    if(f.toe)toe.setFromMatrixPosition(f.toe.matrixWorld)
    else toe.set(0,-.065,-.108).applyMatrix4(node.matrixWorld)
    let dx=point.x-toe.x,dz=point.z-toe.z
    const norm=Math.hypot(dx,dz)
    if(norm<.001)return
    dx/=norm;dz/=norm
    const front=toe.y-.04*scale,heel=point.y-soleOffset*scale
    const x=lerp(point.x,toe.x,.52),z=lerp(point.z,toe.z,.52)
    // A toe or heel can rest on the next tread while the sole centre hangs
    // above the lower one. Match the outer contact samples used by the IK.
    let supportX=x,supportZ=z
    if(state.inside?.heightAt&&active===state.inside.scene){
      let highest=floorAt(x,z)
      for(const end of [-.198,.088])for(const side of [-.062,0,.062]){
        const sx=point.x+scale*(dx*end+dz*side),sz=point.z+scale*(dz*end-dx*side)
        const h=floorAt(sx,sz)
        if(h>highest+.085){highest=h;supportX=sx;supportZ=sz}
      }
    }
    const edge=supportX!==x||supportZ!==z
    stamp(supportX,supportZ,dx,dz,(edge?.076:.113)*scale,(edge?.108:.213)*scale,front,heel,gain,root)
    stats.shoes+=contacts.batch.count-count
    if(root===player)stats.players+=contacts.batch.count-count
  }
  function tyre(x,y,z,xx,zx,r,gain,root){
    const length=Math.hypot(xx,zx)||1,count=contacts.batch.count
    const width=r<.08?.06:r===wheelRadius?.089:r<.25?.13:.19
    stamp(x,z,-zx/length,xx/length,width,width*1.47,y-r,y-r,gain,root)
    stats.wheels+=contacts.batch.count-count
  }
  function parked(root){
    if(!root.visible||!root.name.endsWith('_0')||root.name.includes(':far'))return
    const car=root.name.startsWith('Fleet_car'),board=root.name.startsWith('Fleet_board'),bike=root.name.startsWith('Fleet_bike')
    for(let i=0;i<root.count;i++){
      root.getMatrixAt(i,instance)
      const e=instance.elements,dist=(focus.x-e[12])**2+(focus.z-e[14])**2
      if(dist>range*range)continue
      const gain=1-smoothstep(dist,.64*range*range,range*range)
      for(let j=0;j<(car||board?4:2);j++){
        const sign=j%2?1:-1
        const z=car?1.045:board?.253:bike?root.name.includes(':compact')?.502:.56:sign>0?.535:.502
        wheel.set((j<2?-1:1)*(car?.704:board?.098:0),0,sign*z).applyMatrix4(instance)
        const r=car?.296:board?.036:bike?wheelRadius:.213
        tyre(wheel.x,wheel.y+r,wheel.z,e[0],e[2],r,gain,root)
      }
    }
  }
  function draw(root){
    if(!root.visible)return
    if(root.name.startsWith('Fleet_')){parked(root);return}
    if(root.name==='CampusCrowds'||root.name==='CampusAthletes'){
      for(const child of root.children)if(!child.isInstancedMesh)draw(child)
      return
    }
    let parts=cache.get(root)
    if(!parts||parts.stale){
      parts?.detach()
      parts=actorParts(root);cache.set(root,parts)
    }
    const dist=point.setFromMatrixPosition(root.matrixWorld).distanceToSquared(focus)
    // Match the sun shadow frustum half-width ([16,16,23,32] m) with margin for oblique shadows.
    const castLimit=level<=1?19:level===2?27:36
    const cast=root===player||root.name==='CampusWildlife'||dist<castLimit*castLimit
    for(const m of parts.meshes){
      const nextCast=!!(cast&&m.visible&&m.layers.mask&&visible(m,root))
      if(m.castShadow!==nextCast)m.castShadow=nextCast
      if(nextCast&&m.isSkinnedMesh){
        if(!m.receiveShadow)m.receiveShadow=true
        if(m.material.shadowSide!==T.DoubleSide)m.material.shadowSide=T.DoubleSide
      }
      if(!nextCast||!level)continue
      stats.casters++;if(m.isSkinnedMesh)stats.skins++
    }
    if(dist>range*range||state.aerial||root===player&&(state.boat||state.swim||state.lookout))return
    const gain=(root.userData.coverage??1)*(1-smoothstep(dist,.64*range*range,range*range))
    let skinned=false
    for(const f of parts.feet)if(visible(f.node,root)){skinned=true;foot(f,root,gain)}
    if(!skinned)for(const f of parts.standins)if(visible(f.node,root))foot(f,root,gain)
    for(const {node,radius} of parts.tyres)if(visible(node,root)){
      const e=node.matrixWorld.elements
      tyre(e[12],e[13],e[14],e[0],e[2],node.name.endsWith('Axle')?node.position.y*node.parent.scale.y:radius,gain,root)
    }
  }
  function hideFromMainCamera(o){
    if(!o.isMesh||!o.layers.mask)return
    tempMasks.set(o,o.layers.mask);o.layers.set(shadowLayer)
  }
  // Renderer updates the matrices before this hook. Photography can change
  // visibility after update(), so derive contacts here, before the depth pass.
  function before(r,target,camera,buffer){
    oldBefore.call(target,r,target,camera,buffer)
    if(r!==renderer||r.shadowMap.autoUpdate===false)return
    if(dirty){
      roots=active.children.filter(o=>!registered.has(o)&&(o===player||isActor(o)))
      for(const o of active.children)if(o.name==='Vehicle contact shadows')o.layers.disableAll()
      dirty=false
    }
    stats.contacts=stats.shoes=stats.wheels=stats.paws=stats.players=stats.casters=stats.skins=0
    contacts.batch.count=0
    firstOnly=!player.visible&&player.parent===active&&!state.crowdFocus&&!state.aerial&&!state.activity&&
      !!(state.first||state.seat?.first)&&!state.lookout
    if(firstOnly){player.visible=true;player.traverseVisible(hideFromMainCamera)}
    for(const o of roots)if(visible(o,active)){
      if(!state.crowdFocus)o.captureView?.(camera)
      draw(o)
    }
    // Named residents can migrate in and out of a persistent indoor group
    // without adding or removing any top-level scene nodes.
    stats.registered=0
    for(const o of registered)if(o.visible&&visible(o,active)){draw(o);stats.registered++}
    contacts.finish();stats.contacts=contacts.batch.count
  }
  function after(r,target,camera,buffer){
    if(r===renderer&&r.shadowMap.autoUpdate!==false&&firstOnly){
      for(const [o,mask] of tempMasks)o.layers.mask=mask
      tempMasks.clear();player.visible=false;firstOnly=false
    }
    oldAfter.call(target,r,target,camera,buffer)
  }
  function dispose(){detach();registered.clear()}
  return {update,register,dispose,stats}
}
