import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { rand,vec } from '../../shared/utils/draw.js'
import {water,waterLevel,gateway,contains,wet,onLakeSteps} from '../../world/map/layout.js'
import {galleries} from '../../world/interiors/teaching-access.js'
import {polygonShape} from '../../world/buildings/blocks.js'
import {shadowFrame,shadowResolution,softenEdge} from './character-shadows.js'

// Keep indices 0..5 compatible with the original shortcuts and encounters.
export const weatherPresets=[
  {label:'晴天',cover:0,wind:.23,rain:0,fog:0},
  {label:'阴天',cover:.74,wind:.38,rain:0,fog:.07},
  {label:'小雨',cover:.86,wind:.35,rain:.32,fog:.18},
  {label:'薄雾',cover:.68,wind:.09,rain:0,fog:.68},
  {label:'暴雨',cover:.96,wind:.88,rain:1,fog:.42},
  {label:'雷雨',cover:1,wind:.76,rain:.84,fog:.35},
  {label:'多云',cover:.26,wind:.42,rain:0,fog:.025},
  {label:'中雨',cover:.89,wind:.51,rain:.56,fog:.24},
  {label:'雨后放晴',cover:.12,wind:.18,rain:0,fog:.065}
]
export function rainAmount(state){
  const preset=weatherPresets[state.weather]
  return preset?.rain?T.MathUtils.clamp(state.rain??preset.rain,0,1):0
}
// The sound arrives after the flash. Use simulation time so both pause together.
export const stormPhase=t=>(t+10)%14
// Share live scene positions without storing Three objects in saved game state.
export const campusEmitters=new WeakMap()

// Sample the mapped banks once. A 1 m texel stores the shallow-water blend;
// the same segments provide the closest point for the listener at audio rate.
const banks=water.flatMap(({ring})=>ring.map(([x,z],i)=>{
  const [u,v]=ring[(i+1)%ring.length],dx=u-x,dz=v-z
  return {x,z,dx,dz,len2:dx*dx+dz*dz}
}))
export function nearestShore(p,out){
  let best=Infinity
  for(const {x,z,dx,dz,len2} of banks){
    const a=p.x-x,b=p.z-z,t=Math.max(0,Math.min(1,(a*dx+b*dz)/(len2||1)))
    const d=(a-t*dx)**2+(b-t*dz)**2
    if(d<best){best=d;out.x=x+t*dx;out.z=z+t*dz}
  }
  return Math.sqrt(best)
}
let shoreMap
function shoreline(){
  if(shoreMap)return shoreMap
  const data=new Uint8Array(1024*1024)
  for(const {x,z,dx,dz,len2} of banks){
    const n=Math.max(1,Math.ceil(Math.sqrt(len2)))
    for(let i=0;i<n;i++){
      const a=Math.floor(x+dx*i/n)+360,b=Math.floor(z+dz*i/n)+900
      for(let j=-8;j<=8;j++)for(let k=-8;k<=8;k++){
        const offset=(b+j)*1024+a+k,weight=255-4*(j*j+k*k)
        if(weight>data[offset])data[offset]=weight
      }
    }
  }
  shoreMap=new T.DataTexture(data,1024,1024,T.RedFormat)
  shoreMap.magFilter=shoreMap.minFilter=T.LinearFilter;shoreMap.needsUpdate=true
  return shoreMap
}

function margins(scene){
  const rocks=new T.InstancedMesh(new T.IcosahedronGeometry(1),new T.MeshLambertMaterial(),480)
  const grass=new T.InstancedMesh(new T.ConeGeometry(.038,1,4),new T.MeshLambertMaterial(),960)
  rocks.name='LakeMarginStones';grass.name='LakeMarginSedges'
  const temp=new T.Object3D(),color=new T.Color()
  let count=0
  for(const {x,z,dx,dz,len2} of banks){
    const len=Math.sqrt(len2)
    for(let d=3;d<len-1&&count<240;d+=9.4){
      const a=x+dx*d/len,b=z+dz*d/len
      if(a< -156||a>280||b< -605||b> -351||onLakeSteps(a,b,5))continue
      const side=wet(a+dz/len,b-dx/len)?1:-1
      const u=a+side*.59*dz/len,v=b-side*.59*dx/len
      if(!wet(u,v))continue
      for(let i=0;i<6;i++){
        const phase=count*3.75+i*2.39,h=.85+.31*Math.sin(phase)
        temp.position.set(u+.42*Math.cos(phase),waterLevel+(i<2?-.056:h*.27),v+.42*Math.sin(phase))
        temp.rotation.set(.34*Math.cos(phase),phase,.26*Math.sin(phase))
        if(i<2){
          temp.scale.set(.38*h,.225*h,.43*h);temp.updateMatrix()
          rocks.setMatrixAt(count*2+i,temp.matrix);rocks.setColorAt(count*2+i,color.set(i?0x827f74:0x767369))
        }else{
          temp.scale.set(1,h*.74,1);temp.updateMatrix()
          grass.setMatrixAt(count*4+i-2,temp.matrix);grass.setColorAt(count*4+i-2,color.set(i%2?0x90a34d:0x51733e))
        }
      }
      count++
    }
  }
  rocks.count=count*2;grass.count=count*4;scene.add(rocks,grass)
  return {rocks,grass}
}

const noise=`
float hash(vec2 p) {
  vec3 p3=fract(p.xyx*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
}
float fbm(vec2 p){
  float v=0.,a=.52;
  for(int i=0;i<5;i++){v+=a*noise(p);p=mat2(1.7,-1.1,1.1,1.7)*p;a*=.5;}
  return v;
}`
const vertexShader=`
varying vec3 vPos;
void main(){
  vPos=(modelMatrix*vec4(position,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);
  // The low and medium camera far planes are inside the sky dome.
  gl_Position.z=gl_Position.w;
}`
const skyFragment=`
uniform float drift, dusk, night, cover, flash, haze, rainbow, rainLevel;
uniform vec3 sunDir;
varying vec3 vPos;
${noise}
void main(){
  vec3 dir=normalize(vPos-cameraPosition);
  float h=clamp(dir.y,0.,1.);
  vec3 zenith=mix(vec3(.12,.54,.91),vec3(.28,.23,.52),dusk);
  vec3 horizon=mix(vec3(.86,.949,.99),vec3(1.,.68,.43),dusk);
  vec3 sky=mix(horizon,zenith,1.-exp(-h*3.3));
  vec2 uv=dir.xz/(.15+h)*1.95+vec2(drift*.07,4.16);
  float f=fbm(uv);
  float clouds=smoothstep(.524-.27*cover,.644-.21*cover,f)*smoothstep(.003,.16,h);
  vec3 cotton=mix(vec3(.99,1.,1.),vec3(1.,.82,.67),dusk);
  sky=mix(sky,cotton*(.815+.185*smoothstep(.48,.68,f+h*.21)),clouds);
  float sun=max(dot(dir,sunDir),0.);
  sky+=vec3(1.,.86,.62)*(.2*pow(sun,7.)+.35*pow(sun,65.)+.88*pow(sun,1400.));
  vec2 starPos=dir.xz/(.6+h)*162.;
  float sparkle=step(.993,hash(floor(starPos)))*(1.-smoothstep(.03,.18,length(fract(starPos)-.5)));
  float moon=dot(dir,normalize(vec3(.48,.39,-1.)));
  vec3 deep=mix(vec3(.15,.24,.4),vec3(.024,.057,.152),min(1.,h*1.88));
  deep+=vec3(.98,.98,.84)*(smoothstep(.9988,.999,moon)+.24*pow(max(moon,0.),56.)+sparkle);
  sky=mix(sky,deep,night);
  vec3 overcast=vec3(.63,.71,.77)*(.66+f*.76)*(1.-.72*night)*(1.-.45*rainLevel);
  sky=mix(sky,overcast,cover);
  sky=mix(sky,vec3(.78,.84,.86)*(1.-.76*night),haze*exp(-h*2.));
  float arc=(dot(dir,-sunDir)-.74)*90.;
  sky+=rainbow*max(vec3(0.),1.-abs(arc-vec3(-.8,0.,.8)))*smoothstep(.0,.1,h);
  sky+=vec3(.68,.76,1.)*flash*(.18+.56*f);
  gl_FragColor=vec4(sky,1.);
}`
const waterFragment=`
#include <common>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
uniform float clock, drift, dusk, night, wind, rainLevel, cover, flash, wakePower;
uniform vec3 sunDir;
uniform vec2 hull, bow;
uniform sampler2D tDiffuse, shore;
varying vec4 mirror;
varying vec3 vPos;
${noise}
void main(){
  // Advect a slow current along the bank, with smaller ripples across it.
  float channel=smoothstep(88.,195.,abs(vPos.x));
  float bend=smoothstep(280.,360.,vPos.x)*smoothstep(-390.,-335.,vPos.z);
  vec2 flow=normalize(mix(vec2(.92,-.36),vec2(.32,-1.),channel));
  flow=mix(flow,vec2(-.95,.22),bend);
  vec2 p=vPos.xz-flow*clock*mix(.31,.64,channel);
  vec2 uv=p*vec2(.63,2.84)-vec2(drift*1.24,drift*.35);
  float stream=fbm(vec2(dot(p,flow)*.23,dot(p,vec2(-flow.y,flow.x))*1.65));
  float f=.68*fbm(uv+noise(p.yx*.47+clock*.11))+.32*stream;
  vec2 rel=vPos.xz-hull;
  float aft=-dot(rel,bow),lateral=abs(dot(rel,vec2(-bow.y,bow.x)));
  float wake=(1.-smoothstep(0.,.22,abs(lateral-.66-max(0.,aft)*.35+.12*sin(5.*aft-clock*3.))))
      *smoothstep(-1.,1.,aft)*(1.-smoothstep(1.,6.,aft))*wakePower;
  f+=wake*.13;
  float gleam=smoothstep(.69,.81,f);
  float shallow=texture2D(shore,(vPos.xz+vec2(360.,900.))/1024.).r;
  vec3 col=mix(vec3(.046,.135,.168),vec3(.18,.36,.327),f);
  col=mix(col,vec3(.29,.485,.377)*(.81+.28*f),shallow*.84);
  col=mix(col,vec3(.58,.39,.245),dusk*.43*(1.-night));
  vec2 slope=vec2(f-.5,stream-.5)+vec2(sin(uv.x*3.+uv.y*1.5),cos(uv.y*2.6))*.057;
  vec2 ripples=vec2(.012,.019)*slope*(.49+wind*2.1);
  if(rainLevel>0.){
    vec2 cell=vPos.xz*2.4;
    float age=fract(clock*2.+hash(floor(cell)));
    vec2 d=fract(cell)-.5;
    float ring=(1.-smoothstep(.0,.052,abs(length(d)-age*.48)))*(1.-age)*rainLevel;
    ripples+=d*.16*ring;
    col+=vec3(.24,.31,.38)*ring;
  }
  vec3 reflection=texture2D(tDiffuse,clamp(mirror.xy/mirror.w+ripples,.001,.999)).rgb;
  vec3 viewDir=normalize(cameraPosition-vPos);
  float fresnel=pow(1.-abs(viewDir.y),2.);
  col=mix(col*(1.-.68*night),sqrt(max(reflection,vec3(0.))),.29+fresnel*.43-.11*shallow);
  vec3 n=normalize(vec3(slope.x*(.27+wind),1.,slope.y*(.34+wind)));
  vec3 reflected=reflect(-viewDir,n);
  float glitter=pow(max(0.,dot(sunDir,reflected)),72.);
  float moon=pow(max(0.,dot(normalize(vec3(.48,.39,-1.)),reflected)),60.);
  col+=(1.-cover)*((1.-night)*mix(vec3(1.,.96,.78),vec3(1.,.61,.23),dusk)*(.22*gleam+.65*glitter)
    +night*vec3(.56,.72,1.)*moon*.42);
  col+=vec3(1.,.72,.36)*night*smoothstep(.42,.95,reflection.r)*(.22+.29*f);
  float clarity=(1.-smoothstep(5.,23.,length(cameraPosition-vPos)))*smoothstep(.06,.6,viewDir.y);
  float transmission=clarity*(.33+.24*shallow)*(1.-night*.78)*(1.-rainLevel*.65);
  col*=mix(.71+.19*night,1.,getShadowMask());
  gl_FragColor=vec4(mix(col,vec3(.86,.99,1.),wake*.43)+flash*.12,1.-transmission);
}`

// Reuse the campus batches. Weather adds no duplicate road or foliage geometry.
function weatherMaterials(scene,u){
  const windows=new Set(),leaves=new Set(),roads=new Set()
  scene.traverse(({name,material})=>{
    if(material?.name==='CampusWindows')windows.add(material)
    if(/^Canopy_(Sprays_|-?\d)/.test(name)&&material?.isMeshLambertMaterial)leaves.add(material)
    if(name==='Roads'||name==='Footways')roads.add(material)
  })
  const seasons=[]
  for(const m of leaves){
    if(m.userData.leafSeason)seasons.push(m.userData.leafSeason)
    const prepare=m.onBeforeCompile
    const cacheKey=m.customProgramCacheKey()
    m.customProgramCacheKey=()=>cacheKey+'-wind'
    m.onBeforeCompile=(shader,renderer)=>{
      prepare.call(m,shader,renderer)
      Object.assign(shader.uniforms,{breeze:u.wind,seconds:u.clock})
      shader.vertexShader='uniform float breeze,seconds;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        float phase=seconds*1.65+position.z*.51+position.x*.26;
        float sway=breeze*smoothstep(.2,7.,position.y)*(.145*sin(phase)+.045*sin(phase*3.7));
        transformed.xz+=vec2(sway,sway*.36);`)
    }
  }
  for(const m of roads)m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{wetness:u.wetness,skyTint:u.skyTint})
    shader.vertexShader='varying vec3 pavement;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      pavement=(modelMatrix*vec4(position,1.)).xyz;`)
    shader.fragmentShader=`varying vec3 pavement;
      uniform float wetness;
      uniform vec3 skyTint;
      ${noise}\n`+shader.fragmentShader.replace('#include <opaque_fragment>',`
      if(wetness>0.){
        vec2 p=pavement.xz*vec2(.64,1.3);
        float puddle=smoothstep(.74-.18*wetness,.9-.18*wetness,noise(p)*.68+noise(p*3.)*.22+noise(p*9.)*.1);
        float grazing=1.-abs(normalize(cameraPosition-pavement).y);
        outgoingLight=mix(outgoingLight*(1.-wetness*.27),skyTint,wetness*puddle*(.045+.21*grazing*grazing));
      }
      #include <opaque_fragment>`)
  }
  for(const m of windows)m.onBeforeCompile=shader=>{
    shader.uniforms.occupancy=u.occupancy
    shader.fragmentShader='uniform float occupancy;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      #ifdef USE_EMISSIVEMAP
        vec2 bay=floor(vEmissiveMapUv*8.);
        float threshold=fract(dot(bay,vec2(.317,.571)));
        totalEmissiveRadiance*=smoothstep(threshold-.1,threshold+.1,occupancy);
      #endif`)
  }
  for(const m of scene.children)if(m.receiveShadow)softenEdge(m.material)
  return {windows,seasons}
}

export function atmosphere(scene,small){
  const uniforms={clock:{value:0},dusk:{value:0},night:{value:0},cover:{value:0},sunDir:{value:new T.Vector3()},
    drift:{value:0},wind:{value:0},rainLevel:{value:0},haze:{value:0},flash:{value:0},rainbow:{value:0},
    wetness:{value:0},skyTint:{value:new T.Color()},occupancy:{value:1},wakePower:{value:0}}
  const sky=new T.Mesh(new T.SphereGeometry(286,36,22),new T.ShaderMaterial({vertexShader,fragmentShader:skyFragment,uniforms,side:T.BackSide,depthWrite:false}))
  sky.renderOrder=8
  const lakeGeo=new T.ShapeGeometry(water.map(polygonShape))
  const lake=new Reflector(lakeGeo,{
    textureWidth:small?256:640,textureHeight:small?192:384,multisample:0,clipBias:.001,
    shader:{uniforms:{...T.UniformsLib.lights,...Reflector.ReflectorShader.uniforms,...uniforms,hull:{value:new T.Vector2()},bow:{value:new T.Vector2()}},fragmentShader:waterFragment,
      vertexShader:`
        #include <common>
        #include <shadowmap_pars_vertex>
        uniform mat4 textureMatrix;
        varying vec4 mirror;
        varying vec3 vPos;
        void main(){
          mirror=textureMatrix*vec4(position,1.);
          vec4 worldPosition=modelMatrix*vec4(position,1.);
          vec3 transformedNormal=normalMatrix*normal;
          #include <shadowmap_vertex>
          vPos=worldPosition.xyz;
          gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);
        }`}
  })
  // Reflector clones shader uniforms, so bind its weather inputs to the live sky.
  Object.assign(lake.material.uniforms,uniforms)
  lake.material.uniforms.shore={value:shoreline()}
  lake.material.transparent=lake.material.lights=lake.receiveShadow=true
  const {rocks,grass}=margins(scene)
  lake.rotation.x=-Math.PI/2
  lake.position.set(0,waterLevel,0)
  const distantWater=new T.Mesh(lakeGeo,new T.MeshLambertMaterial({color:0x39786c}))
  distantWater.rotation.x=-Math.PI/2;distantWater.position.y=waterLevel;scene.add(distantWater)
  const ambient=new T.HemisphereLight(0xfffcfa,0xc6bfc4,2.02), sun=new T.DirectionalLight(0xffedcf,2.45)
  sun.name='CampusSun';sun.castShadow=true
  scene.fog=new T.FogExp2(0xcfe7f4,.0096)
  scene.add(ambient,sun,sun.target,sky,lake)
  const petals=new T.InstancedMesh(new T.IcosahedronGeometry(1),new T.MeshLambertMaterial({color:0xffa8b4}),86)
  const pieces=Array.from({length:petals.count},()=>[rand()*25-12.5,rand()*9,rand()*34-8,rand()*10])
  scene.add(petals);petals.frustumCulled=false
  const fireflies=new T.InstancedMesh(petals.geometry,new T.MeshBasicMaterial({color:0xe4ff87,transparent:true,depthWrite:false}),72)
  fireflies.name='LawnFireflies';fireflies.frustumCulled=false;scene.add(fireflies)
  const temp=new T.Object3D(),offset=vec(-42,57,34)
  const dayFog=scene.fog.color.clone(),lateFog=new T.Color(0xf8bb96)
  const daySun=sun.color.clone(),lateSun=new T.Color(0xff9762)
  const dayLight=ambient.color.clone(),lateLight=new T.Color(0xe5d8ff)
  const budgets=small?[300,600,980,1440]:[480,860,1340,2180]
  const reflectionSizes=small?[[160,96],[256,192],[448,256],[640,384]]:[[224,128],[384,224],[640,384],[1024,608]]
  const rainPositions=new Float32Array(budgets[3]*6),rainGeo=new T.BufferGeometry()
  rainGeo.setAttribute('position',new T.BufferAttribute(rainPositions,3).setUsage(T.DynamicDrawUsage))
  const rain=new T.LineSegments(rainGeo,new T.LineBasicMaterial({color:0xd5eaf9,transparent:true,opacity:.53,depthWrite:false}))
  rain.frustumCulled=false;scene.add(rain)
  const cold=new T.Color(0x6684c8),midnight=new T.Color(0x253758),mist=new T.Color(0xc4d3d9)
  const lampBulbs=new T.InstancedMesh(new T.SphereGeometry(.32,8,6),new T.MeshBasicMaterial({color:0xffdc91}),60)
  const lamps=[],bulbMatrix=new T.Matrix4()
  function bulb(x,z,y=5.23,strip=false){
    bulbMatrix.makeScale(strip?3.54:1,strip?.106:1,strip?.107:1).setPosition(x,y,z)
    lampBulbs.setMatrixAt(lamps.length,bulbMatrix)
    const point=vec(x,y,z)
    if(strip){point.x-=1.12;point.z+=.2;point.strip=true}
    lamps.push(point)
  }
  // Locate the front light strip of each built guard booth in world space.
  // Reading the placed instances also handles the second post's ground level.
  function postLights(){
    const pose=new T.Matrix4(),front=new Map()
    for(const m of scene.children)if(m.isInstancedMesh&&m.userData.zone==='GuardPost'){
      for(let i=0;i<m.count;i++){
        m.getMatrixAt(i,pose)
        const e=pose.elements
        if(Math.abs(e[0]-2.34)<.001&&Math.abs(e[5]-.07)<.001){
          if(!front.has(e[12])||e[14]>front.get(e[12]).z)front.set(e[12],{x:e[12],y:e[13],z:e[14],id:m.userData.structure})
        }
      }
    }
    for(const p of front.values()){bulb(p.x,p.z+.045,p.y,true);lamps.at(-1).fixture=p.id}
    for(const mesh of scene.children)mesh.userData.propIds?.forEach((id,index)=>{
      if(!id?.startsWith('prop:lamp:'))return
      mesh.getMatrixAt(index,pose)
      const e=pose.elements,point=lamps.find(v=>!v.strip&&!v.fixture&&Math.abs(v.x-e[12])<.01&&Math.abs(v.z-e[14])<.01)
      if(point)point.fixture=id
    })
    lampBulbs.count=lamps.length;lampBulbs.instanceMatrix.needsUpdate=true;lampBulbs.boundingSphere=null
  }
  for(const s of [-1,1]){
    for(const z of [21,35])bulb(gateway.x+s*26,z)
    for(let j=-54;j>-232;j-=30)bulb(s*16,j)
  }
  for(const x of [316.5,345.8])bulb(x,-531)
  lampBulbs.count=lamps.length;scene.add(lampBulbs)
  // One downward cone at the actual nearest fixture. The near plane excludes
  // the diffuser and ferrule so the lamp never shadows itself.
  const lamp=new T.SpotLight(0xffd59b,0,16,1.18,.42,1.7)
  lamp.name='LocalStreetLamp';lamp.shadow.camera.near=.55;lamp.shadow.camera.up.set(0,0,-1)
  lamp.shadow.camera.layers.enable(30);lamp.shadow.bias=-.00036;lamp.shadow.normalBias=.013
  scene.add(lamp,lamp.target)
  const moon=vec(.48,.39,-1).normalize(),aerialOrigin=vec(170,0,-440),aerialSun=vec(-1080,1230,830)
  let activeLamp=null,brightness=0
  const reducedMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const emitters={cats:[],bikes:[],motors:[]},shoreTmp=vec(0,0,0),shoreAt=vec(Infinity,0,0)
  const reflectRanges=small?[0,75,110,150]:[0,100,140,200]
  let wide=false,materials,previous,quality,fall=0,lastWeather,children=-1,shoreDist=Infinity
  function update(t,p,dusk,state,heading=0){
    const {night=0,weather=0,aerial=false,boat,hour=10.5}=state
    const preset=weatherPresets[weather]||weatherPresets[0]
    const wind=state.wind??preset.wind,fog=state.fog??preset.fog,amount=rainAmount(state)
    const dt=Math.max(0,t-(previous??t));previous=t
    if(!materials){materials=weatherMaterials(scene,uniforms);postLights()}
    for(const season of materials.seasons)season.value=state.season??1
    if(children!==scene.children.length){
      children=scene.children.length
      emitters.cats.length=emitters.bikes.length=emitters.motors.length=0
      for(const obj of scene.children){
        if(obj.name.startsWith('Traffic_bike_'))emitters.bikes.push(obj)
        else if(obj.name.startsWith('Traffic_scooter_')||obj.name.startsWith('Traffic_car_'))emitters.motors.push(obj)
        else if(obj.children[0]?.name==='Body'&&obj.scale.x<1.3)emitters.cats.push(obj)
      }
    }
    if(campusEmitters.get(state)!==emitters)campusEmitters.set(state,emitters)
    const level=budgets[state.quality]?state.quality:small?1:2
    if(quality!==level){
      quality=level;lake.getRenderTarget().setSize(...reflectionSizes[level])
      shadowResolution(sun,level,small?2048:4096)
      shadowResolution(lamp,level,small?512:1024)
      petals.count=[22,48,72,86][level]
    }
    const phase=stormPhase(t)
    const flash=weather===5&&!reducedMotion?amount*Math.exp(-phase*5)*Math.min(1,phase*22):0
    const dawn=Math.max(0,1-Math.abs(hour-6.45)/1.3)
    const haze=Math.min(1,fog+.1*dawn),cover=preset.cover
    const gust=wind*(.88+.15*Math.sin(t*.84)+.07*Math.sin(t*1.91))
    uniforms.drift.value+=dt*gust;uniforms.wind.value=gust;uniforms.haze.value=haze
    uniforms.flash.value=flash;uniforms.rainLevel.value=amount
    uniforms.wetness.value=weather===8&&lastWeather!==8?.88:Math.max(amount,uniforms.wetness.value-dt/52)
    uniforms.rainbow.value=weather===8||weather===0?uniforms.wetness.value*(1-night)*.32:0
    lastWeather=weather
    uniforms.occupancy.value=.23+.75*T.MathUtils.smoothstep(hour,17,19)*(1-T.MathUtils.smoothstep(hour,22,24))
    for(const mat of materials.windows)mat.emissiveIntensity=(night*.78+dusk*.13)
    uniforms.night.value=night;uniforms.cover.value=cover
    lampBulbs.visible=night>.05;lampBulbs.material.color.set(0xffdc91).multiplyScalar(.23+.77*night)
    if(state.brokenFixtures||lampBulbs.count!==lamps.length){
      let index=0
      for(const point of lamps){
        if(state.brokenFixtures?.has(point.fixture))continue
        const strip=point.strip
        bulbMatrix.makeScale(strip?3.54:1,strip?.106:1,strip?.107:1).setPosition(point.x+(strip?1.12:0),point.y,point.z-(strip?.2:0))
        lampBulbs.setMatrixAt(index++,bulbMatrix)
      }
      if(index!==lampBulbs.count){lampBulbs.count=index;lampBulbs.instanceMatrix.needsUpdate=true;lampBulbs.boundingSphere=null}
      if(state.brokenFixtures?.has(activeLamp?.fixture)){activeLamp=null;brightness=0}
    }
    let nearest=null,best=Infinity
    if(!aerial&&night>.01&&p.y<5)for(const point of lamps){
      if(state.brokenFixtures?.has(point.fixture))continue
      if(point.strip&&p.z<point.z-1)continue
      const d=(p.x-point.x)**2+(p.z-point.z)**2
      if(d<best){best=d;nearest=point}
    }
    if(activeLamp&&best<196&&nearest!==activeLamp){
      const old=(p.x-activeLamp.x)**2+(p.z-activeLamp.z)**2
      if(old<best+8){nearest=activeLamp;best=old}
    }
    if(best>=196)nearest=null
    if(!nearest||!activeLamp||activeLamp.distanceToSquared(p)>400){activeLamp=nearest;brightness=0}
    const gain=nearest===activeLamp?night*(1-T.MathUtils.smoothstep(Math.sqrt(best),7.5,14)):0
    brightness=T.MathUtils.damp(brightness,gain,nearest===activeLamp?12:25,dt)
    if(brightness<.025)activeLamp=nearest
    lamp.visible=!!activeLamp&&brightness>.002
    if(lamp.visible){
      const {x,z,strip}=activeLamp
      lamp.position.copy(activeLamp);lamp.target.position.set(x-(strip?3.4:0),0,z+(strip?1.72:0))
      lamp.intensity=brightness*((strip?19:37)-6*amount);lamp.shadow.radius=(strip?1.14:1.52)+cover*.87
      lamp.shadow.intensity=.89-.24*amount
    }
    const noon=1-T.MathUtils.smoothstep(Math.abs(hour-12.6),0,4)
    sun.intensity=(2.45+noon*(state.season===1?.44:.23))*(1-cover*.84)*(1-night*.8)+flash*1.7
    rain.visible=amount>0&&!aerial&&!state.inside
    if(rain.visible){
      const count=Math.ceil(budgets[level]*amount),length=.2+.44*amount,slant=gust*.27
      fall=(fall+dt*(10+amount*8))%19
      rainGeo.setDrawRange(0,count*2);rain.material.opacity=.34+.26*amount
      rain.position.copy(p)
      const nearby=galleries.filter(({block:{box:b}})=>p.x>b.left-22&&p.x<b.right+22&&p.z>b.top-20&&p.z<b.bottom+20)
      for(let i=0;i<count*6;i+=6){
        let y=(i*3.257+19-fall)%19-1
        const x=(i*11.545%32)-16-y*slant,z=(i*8.631%33)-16.5
        if(y+p.y<7.9&&nearby.length&&nearby.some(g=>contains(g.block.ring,p.x+x,p.z+z)))y=-p.y-2
        rainPositions[i]=x;rainPositions[i+1]=y;rainPositions[i+2]=z
        rainPositions[i+3]=x-length*slant;rainPositions[i+4]=y+length;rainPositions[i+5]=z
      }
      rainGeo.attributes.position.clearUpdateRanges();rainGeo.attributes.position.addUpdateRange(0,count*6)
      rainGeo.attributes.position.needsUpdate=true
    }
    uniforms.clock.value=t;uniforms.dusk.value=dusk
    const hull=boat?(state.pos??p):p
    lake.material.uniforms.hull.value.set(boat?hull.x:-3000,hull.z)
    uniforms.wakePower.value=boat?T.MathUtils.smoothstep(Math.abs(state.speed??2),.06,2.1):0
    lake.material.uniforms.bow.value.set(Math.sin(heading),-Math.cos(heading))
    const skipReflect=aerial||level===0||boat||p.y>10
    if(!skipReflect&&(p.x-shoreAt.x)**2+(p.z-shoreAt.z)**2>1){
      shoreAt.set(p.x,0,p.z);shoreDist=nearestShore(p,shoreTmp)
    }
    // Live Reflector spans all three water rings merged into one 971x909 m box.
    // Skip its extra full-scene render when far from every bank behind fog/buildings.
    lake.visible=!aerial&&level>0&&(boat||p.y>10||shoreDist<=reflectRanges[level])
    rocks.visible=grass.visible=lake.visible&&p.z< -210&&p.z> -725&&p.x> -265&&p.x<385
    distantWater.visible=!aerial&&!lake.visible
    sky.visible=!aerial
    if(wide!==aerial){wide=aerial;sun.shadow.needsUpdate=true}
    sky.position.copy(p)
    const solar=(hour-12)*Math.PI/12
    offset.set(Math.sin(solar),.078+Math.max(0,Math.cos(solar)), -.26).normalize()
    uniforms.sunDir.value.copy(offset)
    offset.lerp(moon,night).normalize()
    if(aerial)shadowFrame(sun,aerialOrigin,aerialSun,860,1810)
    else shadowFrame(sun,p,offset,[16,16,23,32][level],99)
    const texel=2*sun.shadow.camera.right/sun.shadow.mapSize.x
    sun.shadow.normalBias=aerial?.18:texel*.46;sun.shadow.bias=aerial?-.00012:-.000049
    sun.shadow.radius=aerial?1:(1.12+.64*dusk+1.25*cover)*Math.max(1,.022/texel)
    sun.shadow.intensity=aerial?.92:(1-.48*cover-.23*amount)*(1-night*.54)*(1-brightness)
    sun.shadow.autoUpdate=!aerial&&sun.shadow.intensity>.002
    sun.color.lerpColors(daySun,lateSun,dusk).lerp(cold,night);ambient.color.lerpColors(dayLight,lateLight,dusk).lerp(cold,night)
    ambient.intensity=(2.02-.78*dusk-.53*night)*(1-.2*amount)+flash
    scene.fog.color.lerpColors(dayFog,lateFog,dusk).lerp(mist,cover).lerp(midnight,night).multiplyScalar(1-.34*amount+flash)
    uniforms.skyTint.value.copy(scene.fog.color)
    scene.fog.density=aerial?0:.0036+.044*haze
    fireflies.visible=level>0&&!aerial&&!state.inside&&night>.38&&!amount&&Math.abs(p.x)<48&&p.z< -24&&p.z> -332&&p.y<12
    if(fireflies.visible){
      fireflies.count=level*24;fireflies.material.opacity=night*.88
      for(let i=0;i<fireflies.count;i++){
        const a=i*2.39996,phase=t*(1.15+.4*Math.sin(a))+a
        const x=4+(i%2?1:-1)*(7+4*Math.cos(a)),z=-54-(i*73.2%238)
        const pulse=Math.max(0,Math.sin(phase))**3
        temp.position.set(x+Math.sin(phase*.45),.62+.32*Math.sin(phase*.7),z+Math.cos(phase*.36))
        temp.scale.setScalar(.006+.036*pulse);temp.updateMatrix();fireflies.setMatrixAt(i,temp.matrix)
      }
      fireflies.instanceMatrix.needsUpdate=true
    }
    if(aerial){rain.visible=false;petals.visible=false;lamp.intensity=0;return}
    petals.visible=p.z>-55&&Math.abs(p.x)<54&&!rain.visible&&state.season!==3
    petals.material.color.set(state.season===2?0xe0a447:0xffa8b4)
    if(petals.visible){
      for(let i=0;i<petals.count;i++){
        const [x,y,z,a]=pieces[i]
        temp.position.set(x+Math.sin(t*.57+a)*wind*5,(y+9-t*.63%9)%9,z+wind*2.5*Math.sin(t+a))
        temp.rotation.set(a+t*1.7,a-t,0);temp.scale.set(.045,.014,.076);temp.updateMatrix();petals.setMatrixAt(i,temp.matrix)
      }
      petals.instanceMatrix.needsUpdate=true
    }
  }
  return update
}
