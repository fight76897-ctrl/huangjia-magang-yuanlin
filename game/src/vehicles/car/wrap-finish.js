import * as T from 'three'
import {part} from '../../actors/avatar/avatar-mesh.js'

const installed=new WeakMap(),finishes=new Map()
const ink=0x142132,pearl=0xf8f1da,signal=0xffb92d,water=0x2aead7,silver=0xd4e2ee
const {PI,sin,cos}=Math

// Paint and trim share the same indexed mesh. Partition indices on the car's
// private skin once; never recolour a tyre, a pane or the factory geometry.
function splitSkin(mesh,skin,material){
  const g=mesh.geometry,index=g.index
  if(!skin.order){
    const mask=new Uint8Array(g.attributes.position.count),front=[],back=[]
    for(const i of skin.indices)mask[i]=1
    const ix=skin.original.index.array
    for(let i=0;i<ix.length;i+=3){
      const target=mask[ix[i]]&&mask[ix[i+1]]&&mask[ix[i+2]]?front:back
      target.push(ix[i],ix[i+1],ix[i+2])
    }
    skin.cut=front.length;skin.order=new ix.constructor([...front,...back])
  }
  const base=mesh.material
  index.array.set(skin.order);index.needsUpdate=true
  g.addGroup(0,skin.cut,0)
  if(skin.cut<index.count)g.addGroup(skin.cut,index.count-skin.cut,1)
  mesh.material=[material,base]
  return ()=>{
    mesh.material=base;g.clearGroups()
    index.array.set(skin.original.index.array);index.needsUpdate=true
  }
}

// Campus lighting has no HDR environment. A small view-dependent sky/ground
// reflection adds polish without a per-car cube camera or extra scene lights.
function finish(kind,low){
  const key=kind+':'+low
  if(finishes.has(key))return finishes.get(key)
  const [specular,shininess]={matte:[0x242629,6],metal:[0xb0bdcf,66],chrome:[0xf5faff,112],chameleon:[0xb3badc,72]}[kind]
  const m=new T.MeshPhongMaterial({vertexColors:true,specular,shininess})
  m.name='WrapFinish:'+key
  if(kind!=='matte'){
    m.customProgramCacheKey=()=>m.name
    m.onBeforeCompile=shader=>{
      const tint=kind==='chameleon'?`
        float shift = 1.0 - clamp(dot(normal, normalize(vViewPosition)),0.0,1.0);
        vec3 edge = mix(diffuseColor.gbr,vec3(0.10,0.85,0.96),0.50);
        outgoingLight = mix(outgoingLight,edge,smoothstep(0.025,0.74,shift)*0.90);
        outgoingLight += vec3(0.23,0.015,0.33)*smoothstep(0.46,0.92,shift);`:''
      const strength=kind==='chrome'?0.68:kind==='metal'?0.20:0.13
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        ${tint}
        vec3 reflected = transformDirectionByInverseViewMatrix(reflect(-normalize(vViewPosition),normal),viewMatrix);
        float h = reflected.y;
        vec3 skyTone = mix(vec3(0.045,0.058,0.075),vec3(0.52,0.74,0.96),smoothstep(-0.12,0.10,h));
        float band = 1.0-smoothstep(0.0,0.13,abs(h-0.22));
        ${low?'':'band += 0.42*(1.0-smoothstep(0.0,0.055,abs(h+0.32)));'}
        vec3 sheen = (skyTone+band*vec3(0.87,0.92,0.98))*(vec3(0.55)+0.45*diffuseColor.rgb);
        outgoingLight = mix(outgoingLight,sheen,${strength.toFixed(2)});
        #include <opaque_fragment>`)
    }
  }
  finishes.set(key,m);return m
}

// Coordinates are in the unscaled factory body. The left side is parented to
// DoorPanel, so it swings out with the real hinge. Leave the enamel badge clear.
function livery(parent,kind,side){
  return part(parent,`wrap:${kind}:${side}`,({surface})=>{
    function stripe(color,points,width){
      for(let i=1;i<points.length;i++){
        const [z0,y0]=points[i-1],[z1,y1]=points[i]
        surface(color,1,3,(u,v)=>{
          const y=y0+(y1-y0)*u+(v-.5)*width
          return [side*(.824-.37*(y-.535)**2),y,z0+(z1-z0)*u]
        },false,side<0)
      }
    }
    if(kind==='pulse'){
      const path=[[-.655,.426],[-.111,.426],[.012,.565],[.083,.446],[.204,.658],[.279,.504],[.39,.572],[.646,.572]]
      stripe(ink,path,.052);stripe(water,path.map(([z,y])=>[z,y+.037]),.019)
    }else if(kind==='prism'){
      for(const [n,c] of [ink,pearl,signal].entries()){
        const z=-.111+n*.172
        stripe(c,[[z,.46],[z+.237,.637]],.074)
      }
      stripe(pearl,[[-.64,.434],[-.18,.434]],.025)
    }else{
      stripe(ink,[[-.664,.421],[-.1,.421],[.64,.505]],.042)
      stripe(pearl,[[-.664,.455],[-.338,.455],[-.132,.455],[.64,.539]],.016)
      stripe(signal,[[-.093,.48],[.64,.564]],.017)
    }
  })
}

function bonnet(parent,kind){
  const rows=[[.746,-1.62],[.79,-1.584],[.829,-1.474],[.881,-1.214],[.905,-.999]]
  return part(parent,'wrap:bonnet:'+kind,({surface})=>{
    for(const side of [-1,1]){
      const colors=kind==='pulse'?[ink,water]:kind==='prism'?[signal,ink]:[pearl,ink]
      for(const [index,color] of colors.entries())surface(color,2,4,(u,v,i,j)=>{
        const base=kind==='lanes'?.226:kind==='prism'?.19+.14*v:.22+.06*Math.abs(2*v-1)
        const x=base+(index?.096+.023*u:.082*u)
        return [side*x,rows[j][0]+.008,rows[j][1]-.005]
      },false,side<0)
    }
  })
}

function hub(wheel,kind,low){
  return part(wheel,`wrap:rim:${kind}:${low}`,({line,block,add,surface})=>{
    const segments=low?20:40
    line(ink,[.108,0,0],[.12,0,0],.19,.19,segments)
    add(silver,new T.TorusGeometry(.181,.008,low?4:7,segments),new T.Vector3(.121,0,0),[0,PI/2,0])
    const count={star:5,split:6,turbine:10,disc:8}[kind]
    const point=(a,r,x=.125)=>[x,r*cos(a),r*sin(a)]
    if(kind==='disc')line(silver,[.119,0,0],[.124,0,0],.165,.165,segments)
    for(let i=0;i<count;i++){
      const a=i*2*PI/count
      if(kind==='star')block(silver,.125,.104*cos(a),.104*sin(a),.014,.146,.048,.006,[a,0,0])
      if(kind==='split')for(const s of [-1,1])line(pearl,point(a,.038),point(a+s*.19,.18),.012,.009,6)
      if(kind==='disc')line(ink,point(a,.123,.123),point(a,.123,.128),.03,.03,low?8:14)
      if(kind==='turbine')surface(i%2?silver:water,1,3,(u,v)=>point(a+.38*v+.28*u,.033+.142*v,.126+.006*u))
    }
    line(kind==='star'?signal:ink,[.12,0,0],[.134,0,0],.047,.047,16)
    line(silver,[.134,0,0],[.137,0,0],.019,.019,12)
  })
}

function pool(car,color){
  const mat=new T.MeshBasicMaterial({color,vertexColors:true,transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,side:T.DoubleSide,fog:false})
  const plane=part(car,'wrap:underglow',({surface})=>{
    surface(0xffffff,40,8,(u,v)=>{
      const a=2*PI*u,r=.001+v,bend=x=>Math.sign(x)*Math.abs(x)**.62
      return [1.5*r*bend(cos(a)),.048,2.39*r*bend(sin(a)),new T.Color().setScalar((1-v*v)**2)]
    },true,true)
  },mat)
  plane.renderOrder=4;plane.castShadow=plane.receiveShadow=false
  return plane
}

export function setWrapNight(car,night){
  const light=installed.get(car)?.light
  if(!light)return
  light.visible=night>.2;light.material.opacity=.60*T.MathUtils.smoothstep(night,.2,.75)
}
export function clearFinish(car){
  const kit=installed.get(car)
  if(!kit)return
  for(const restore of kit.restore)restore()
  for(const mesh of kit.parts)mesh.removeFromParent()
  kit.light?.material.dispose();installed.delete(car)
}
export function fitFinish(car,style,quality,skins){
  const low=quality<=1,parts=[],restore=[]
  if(style.finish!=='gloss'){
    const paint=finish(style.finish,low)
    for(const [node,skin] of skins)if(skin.indices.length)restore.push(splitSkin(node,skin,paint))
  }
  if(style.decal!=='none'){
    parts.push(livery(car.getObjectByName('DoorPanel'),style.decal,-1),livery(car,style.decal,1),bonnet(car,style.decal))
    for(const m of parts){m.name='WrapDecal';m.castShadow=false}
  }
  if(style.rim!=='stock')for(const axle of car.children.filter(n=>n.name.endsWith('Axle'))){
    const m=hub(axle.children[0],style.rim,low);m.name='WrapRim';parts.push(m)
  }
  const light=style.glow?pool(car,style.glow):null
  if(light){light.name='WrapGlow';parts.push(light)}
  installed.set(car,{parts,restore,light});setWrapNight(car,1)
}
