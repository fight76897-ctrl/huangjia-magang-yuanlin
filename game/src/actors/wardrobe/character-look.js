import * as T from 'three'

import {hairId,cuts} from './hair-styles.js'
import {skinBase} from './skin-tone.js'
import {bottomDesign,creamCloth,darkCloth,designNames,distantCloth,outfitFor,partner,sew} from './cloth-design.js'
export {cuts,designNames}
export const extras=['Glasses','Watch','Buds','Cap','Mask','Card','Badge','Scope','Book']
export const fields={hair:0,hairTint:0,layer:0,outer:0,lower:0,shoe:0,bag:0,access:2,tint:0,pantsTint:0,helmet:1,design:0}
export const colors=[0xfffbef,0x97d5ea,0xea7866,0x66ae94,0xffd575,0xaab39b,0x254942,0x635477,0x343d4b,0xc6b7a7,0xe7ebf1,0x26242b,
  0x8fa9c4,0xd9a6a0,0xf3e2b3,0xa9d3c2,0x7c2f3b,0xb9a07a,0x5b7fa6]
export const backNames=['模板原配','深蓝双肩包','米色帆布包','斜挎包','无背包']
export const layerNames=['模板原配','宽松 T 恤','白衬衫','连帽卫衣','速干运动衫','白大褂','Polo 衫','针织衫']
export const lowerNames=['直筒牛仔裤','休闲长裤','短裤','长裙','运动长裤']
// Skirts belong to the women's wardrobe. Saved looks, crowds and the random
// outfit all pass through here, so a man is never dressed in one.
export const skirtIndex=3
export const lowerFor=(lower,female)=>!female&&lower===skirtIndex?1:lower??0
export const lowerChoices=female=>lowerNames.map((_,i)=>i).filter(i=>female||i!==skirtIndex)
export const jackets=['无外套','运动外套','牛仔外套','防晒衣','白大褂','学士服']
export const shoes=['低帮运动鞋','帆布鞋','休闲鞋','跑鞋']
export const hairColors=[0x211f22,0x382a23,0x523d33]
const bottoms=['Jeans','Casual','Shorts','Pleats','Sport'],kicks=['Sneakers','CanvasShoe','Court','Runner']
const outerLayers=[0,7,8,9,5,10],clothCache=new WeakMap()
export const bodyScale=female=>female?.938:.999

// Quantize only direct irradiance. Three still handles light colour, PCF, AO, fog and exposure.
function sculpt(chunk,weight){
  return chunk.replace('vec3 irradiance = dotNL * directLight.color;',`
    float lightRamp = .11 + .25*smoothstep(.01,.24,dotNL) + .33*smoothstep(.29,.53,dotNL) + .29*smoothstep(.61,.92,dotNL);
    vec3 irradiance = mix(dotNL, lightRamp, .73*${weight})*directLight.color;`)
}
const physical=sculpt(T.ShaderChunk.lights_physical_pars_fragment,'1.')
const lambert=sculpt(T.ShaderChunk.lights_lambert_pars_fragment,'vBare')
const skinRim='outgoingLight += diffuseColor.rgb * rim * .14 * lum;'
// Pure white vertices on the cornea are catchlights. They follow the brightness
// of the scene but not the shadow of the brow, so the gaze stays alive.
const eyeShine=`
          float spark = step(.985,min(vColor.r,min(vColor.g,vColor.b)));
          vec3 sky = ambientLightColor + vec3(.18);
          #if NUM_HEMI_LIGHTS > 0
            sky += .34*hemisphereLights[0].skyColor;
          #endif
          outgoingLight = mix(outgoingLight + diffuseColor.rgb*.10*lum, clamp(sky,0.,1.), spark);`
const clothRim='outgoingLight += diffuseColor.rgb * rim * .11 * (.35+lum);'

export function toonMaterial(mat){
  if(mat.userData.styled)return mat
  mat.userData.styled=true
  const hair=mat.name==='HairFiber',eye=mat.name==='Cornea',skin=mat.name==='Skin'||mat.name==='LidSkin'||mat.name.startsWith('Portrait')
  mat.roughness=mat.name==='Cornea'?.26:hair?.69:skin?.79:.87
  if(hair||skin){mat.normalMap=null;mat.roughnessMap=null;mat.aoMapIntensity=hair?.22:0}
  const {design}=mat.userData
  mat.customProgramCacheKey=()=>`sd-toon-${hair}-${skin}-${eye}-${design?design.cloth:''}`
  mat.onBeforeCompile=shader=>{
    if(design)sew(shader,design.spec,design.hex,design.arms,design.cloth)
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_pars_fragment>',physical)
      // Locks and lashes are one shell seen from both sides. Never let a shared
      // edge normal point away from the camera, where the specular term explodes.
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        vec3 toEye = normalize(vViewPosition);
        normal = normalize(normal + toEye*max(0.,.06-dot(normal,toEye)));`)
      .replace('#include <opaque_fragment>',`
        float rim = pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
        float lum = clamp(dot(outgoingLight, vec3(.2126,.7152,.0722)),0.,1.);
        ${skin?skinRim:hair?'outgoingLight += (diffuseColor.rgb*.5 + vec3(.05,.034,.024)) * rim * (.25+lum);':eye?eyeShine:clothRim}
        ${hair?`
          // Each lock runs from edge to edge in u and from root to tip in v. Strands
          // are drawn only while they are wider than a pixel, so they never shimmer.
          float lane = vMapUv.x + .035*sin(4.*vMapUv.y+5.*vMapUv.x);
          float strands = .56*sin(27.*lane+.6) + .44*sin(58.*lane+2.);
          strands *= 1.-smoothstep(.35,1.25,58.*fwidth(lane));
          float body = smoothstep(0.,.15,vMapUv.x)*smoothstep(1.,.85,vMapUv.x);
          outgoingLight *= (.66+.34*body)*(1.+.11*strands);
          // One broad sheen where a lock bends over the head, warm like the sun.
          float sheen = exp(-pow((normal.y-.50+.05*strands)*3.6,2.))*smoothstep(.04,.30,vMapUv.y)*(1.-smoothstep(.62,.95,vMapUv.y));
          float bend = exp(-pow((vMapUv.y-.42)*3.4,2.))*body;
          outgoingLight += vec3(.150,.106,.084)*(.72*sheen+.42*bend)*(.84+.34*strands)*clamp(lum*13.,.08,1.);
        `:''}
        #include <opaque_fragment>`)
  }
  return mat
}

// Apply a per-person multiplier to the original skin vertices. Evaluate before
// interpolation and use the raw colour, so even a skin-coloured shirt stays cloth.
const skinCache=new WeakMap(),white=new T.Color(1,1,1)
function mixedSkin(mesh,sex,hex,{source,lidRange,wear}={}){
  source??=mesh.stockMaterial??=mesh.material
  let variants=skinCache.get(source)
  if(!variants){variants=new Map();skinCache.set(source,variants)}
  const key=[sex,hex,lidRange,wear&&[wear.lower,wear.design,wear.accent,wear.pants,wear.long]].join(':')
  if(!variants.has(key)){
    const mat=source.clone(),gain=new T.Color(hex),base=new T.Color(skinBase(sex,!!lidRange))
    // Dyed shorts and skirts share a mesh with the legs. Take the dye off those.
    const dye=source.color??white
    gain.setRGB(gain.r/base.r/dye.r,gain.g/base.g/dye.g,gain.b/base.b/dye.b)
    const bare=wear&&[2,3].includes(wear.lower)
    const lod=source.isMeshLambertMaterial
    const mask=lidRange?`gl_VertexID>=${lidRange[0]} && gl_VertexID<${lidRange[1]} && color.r>.75 && color.g>.35`:
      'color.r>1.24*color.g && color.g>1.1*color.b'
    mat.customProgramCacheKey=()=>source.customProgramCacheKey()+'-skin-'+mask+(wear?'-wear'+(bare?wear.lower:'')+(wear.design?'-sewn':'')+(wear.long?'-long':''):'')
    mat.onBeforeCompile=(shader,renderer)=>{
      source.onBeforeCompile(shader,renderer)
      if(!shader.vertexShader)return
      if(wear?.design)sew(shader,{id:wear.design,accent:wear.accent},source.userData.tint,armBones(mesh),distantCloth)
      shader.uniforms.skinGain={value:gain};shader.uniforms.legSkin={value:new T.Color(hex)};shader.uniforms.legCloth={value:new T.Color(wear?.pants??0x252c3d)};shader.uniforms.legTop={value:new T.Color(source.userData.tint??0xffffff)}
      // The distant body wears dark trousers. Dye them. Shorts and skirts bring
      // their own legs, so these slip inside.
      shader.vertexShader='uniform vec3 skinGain,legSkin,legCloth,legTop;\nvarying float vBare,vArm,vCuff;\nfloat vLong=0.;\n'+shader.vertexShader.replace('#include <color_vertex>',`#include <color_vertex>
        vBare=(${mask})?1.:0.;
        vColor.rgb*=mix(vec3(1.),skinGain,vBare);
        ${wear?'if(color.r<.12&&position.y>.115&&position.y<.985)vColor.rgb=legCloth*clamp(.55+color.g*14.,.6,1.05);':''}
        ${wear?'if(position.y>1.19&&position.y<1.33&&color.r<.09&&color.g>1.25*color.r)vColor.rgb=legTop;':''}
        ${wear?.long?`vArm=position.y;vCuff=0.;if(vBare>.5&&abs(position.x)>.13&&position.y>.78&&position.y<1.42){vColor.rgb=legTop;vBare=0.;vLong=vCuff=1.;}`:''}
        ${bare?'if(position.y>.10&&position.y<.62&&color.r<.2){vColor.rgb=legSkin;vBare=1.;}':''}`)
      if(lidRange)return
      shader.fragmentShader='varying float vBare,vArm,vCuff;\nuniform vec3 legSkin,legTop;\n'+shader.fragmentShader
      // A long sleeve ends in a clean edge at the wrist, between two vertices.
      if(wear?.long)shader.fragmentShader=shader.fragmentShader.replace('if(vCloth>.5)',`if(vCloth>.5&&(vCuff<.01||vArm>${wrist}))`)
        .replace('#include <color_fragment>',`#include <color_fragment>
        if(vCuff>.01&&vArm<${wrist})diffuseColor.rgb+=vCuff*(legSkin-legTop);`)
      if(lod){
        shader.fragmentShader=shader.fragmentShader.replace('#include <lights_lambert_pars_fragment>',lambert)
      }else{
        // Bare legs share Pique with the skirt/shorts. Keep the calibrated base
        // texture but remove woven normals, roughness and occlusion on skin.
        shader.fragmentShader=shader.fragmentShader
          .replace('#include <normal_fragment_maps>',`vec3 bareNormal=normal;
            #include <normal_fragment_maps>
            normal=normalize(mix(normal,bareNormal,vBare));
            roughnessFactor=mix(roughnessFactor,.79,vBare);`)
          .replace('#include <aomap_fragment>',`if(vBare<.5){
            #include <aomap_fragment>
          }`)
          .replace(clothRim,`if(vBare>.5){${skinRim}}else{${clothRim}}`)
      }
    }
    variants.set(key,mat)
  }
  mesh.material=variants.get(key)
}

// Where the long sleeves of the distant body end, in the bind pose.
const wrist='.838'
const armBones=o=>['LArm','LForearm','RArm','RForearm'].map(n=>o.skeleton.bones.findIndex(b=>b.name===n))
// Cache material variants by the original material. Geometry and textures are never cloned for dye changes.
function paint(o,hex,base=0xffffff,spec=null){
  o.userData.stock??=o.material.uuid
  const src=o.stockMaterial??=o.material
  let choices=clothCache.get(src)
  if(!choices){choices=new Map();clothCache.set(src,choices)}
  const key=spec?.id?[hex,base,spec.id,spec.accent,spec.pale].join(':'):hex+base*16777216
  if(!choices.has(key)){
    const mat=src.clone(),b=new T.Color(base)
    if(spec?.id)mat.userData.design={spec,hex,arms:armBones(o),cloth:spec.id>=20?darkCloth:creamCloth}
    if(src.userData.styled){mat.userData.styled=false;toonMaterial(mat)}
    mat.color.setHex(hex);mat.color.r/=b.r;mat.color.g/=b.g;mat.color.b/=b.b
    choices.set(key,mat)
  }
  o.material=choices.get(key)
}

// Skirts and shorts bring their own legs. The trousers of the distant body are
// drawn in, so that they stay inside, also in the shadow map.
const slimmed=new WeakMap()
function slimLegs(mesh,slim){
  const stock=mesh.userData.stockGeometry??=mesh.geometry
  if(!slim){mesh.geometry=stock;return}
  if(!slimmed.has(stock)){
    const geo=new T.BufferGeometry(),p=stock.attributes.position.clone(),c=stock.attributes.color,s=T.MathUtils.smoothstep
    geo.setIndex(stock.index)
    for(const key in stock.attributes)geo.setAttribute(key,stock.attributes[key])
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      if(c.getX(i)>.2||y>.97)continue
      const k=.38*s(y,.11,.18)*(1-s(y,.90,.97))
      p.setXYZ(i,x+(Math.sign(x)*.099-x)*k,y,z*(1-k))
    }
    geo.setAttribute('position',p);Object.assign(geo.morphAttributes,stock.morphAttributes);geo.morphTargetsRelative=stock.morphTargetsRelative
    geo.computeBoundingSphere();slimmed.set(stock,geo)
  }
  mesh.geometry=slimmed.get(stock)
}
function dressLegs(bottom,a,female,skin){
  const own=female?0x42444b:0x252c3d,dye=a.pantsTint||own
  // Without a wish of their own, jeans are worn in at the knees.
  paint(bottom,dye,own,{id:a.pantsDesign??((a.lower||0)===0?bottomDesign.wash:0),accent:a.pantsAccent??partner(dye),pale:a.pantsAccent??(a.lower?0xffffff:new T.Color(dye).lerp(new T.Color(0x9db9dc),.42).getHex())})
  if([2,3].includes(a.lower))mixedSkin(bottom,female?'F':'M',skin,{source:bottom.material})
}

// Keep the imported geometry and bind positions intact. Every copy of a
// garment shares its fitted buffers, but owns its own morph influences.
const waistFits=new WeakMap()
function fitWaist(mesh){
  const src=mesh.geometry
  if(src.morphAttributes.position)return
  let fit=waistFits.get(src)
  if(!fit){
    const {position:p,skinIndex,skinWeight}=src.attributes
    const jeans=mesh.name.startsWith('Jeans'),bare=/^(Shorts|Pleats)/.test(mesh.name),pleats=mesh.name.startsWith('Pleats')
    const bones=mesh.skeleton.bones,pelvis=bones.findIndex(b=>b.name==='Pelvis')
    const index=jeans?skinIndex:skinIndex.clone(),weights=jeans?skinWeight:skinWeight.clone()
    const s=T.MathUtils.smoothstep
    const delta=new T.Float32BufferAttribute(new Float32Array(p.count*3),3)
    delta.name='WaistFit'
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      if(y<.56)continue
      // Dimensions in the student bind pose (metres).
      const band=bare?s(y,.68,.84):s(y,.73,.88)
      // Trousers are cut to the figure (tools/blender/characters/figure.py).
      if(pleats)delta.setXYZ(i,-x*band*.105,0,-z*band*.235)
      // Stop the thigh swing at the waistband rather than pulling a whole
      // panel through the hem. The pleated skirt contains a second inner short.
      if(jeans||y<=.74)continue
      for(let k=0;k<4;k++){
        if(!/^[LR]Thigh$/.test(bones[index.getComponent(i,k)].name))continue
        const take=weights.getComponent(i,k)*s(y,.74,.89)*.86
        if(!take)continue
        for(let j=0;j<4;j++)if(index.getComponent(i,j)===pelvis||weights.getComponent(i,j)===0){
          index.setComponent(i,j,pelvis)
          weights.setComponent(i,j,weights.getComponent(i,j)+take)
          weights.setComponent(i,k,weights.getComponent(i,k)-take)
          break
        }
      }
    }
    fit=new T.BufferGeometry()
    fit.name=src.name;fit.setIndex(src.index)
    for(const [key,attr] of Object.entries(src.attributes))fit.setAttribute(key,attr)
    if(!jeans){fit.setAttribute('skinIndex',index);fit.setAttribute('skinWeight',weights)}
    fit.morphTargetsRelative=true;fit.morphAttributes.position=[delta]
    waistFits.set(src,fit)
  }
  mesh.geometry=fit;mesh.updateMorphTargets();mesh.morphTargetInfluences[0]=1
}

export function outfit(model,npc=false){
  const meshes=new Map(),active=[]
  model.traverse(o=>{if(o.isSkinnedMesh){meshes.set(o.name,o);o.visible=false}})
  for(const name of bottoms)for(const sex of ['M','F']){
    const part=meshes.get(name+sex)
    if(part)fitWaist(part)
  }
  let previous='',top,activeFace,details,hair,pack
  const pivots=['JawControl','EyeL','EyeR'].map(n=>model.getObjectByName(n))
  const rest=pivots.map(b=>b.quaternion.clone())
  const [jaw,left,right]=pivots
  function apply(look,female,hidden,lying,helmet,shirt,stow){
    const sex=female?'F':'M',cut=hairId(look.hair,female),lower=lowerFor(look.lower,female)
    const a=lower===look.lower?look:{...look,lower}
    const layer=outerLayers[a.outer]||a.layer||0,bag=lying||stow?4:a.bag??0,access=a.access??2
    const key=[sex,cut,layer,bag,access,hidden,helmet,shirt,a.hairTint,a.lower,a.shoe,a.tint,a.pantsTint,a.outer,a.skin,a.design,a.accent,a.pantsDesign,a.pantsAccent].join(':')
    const baseSkin=skinBase(sex),skin=a.skin??baseSkin
    if(!npc&&key===previous)return
    previous=key
    for(const o of active)o.visible=false
    active.length=0
    function show(name){
      const o=meshes.get(name.startsWith('Hair')?(npc?'Cut'+name.slice(4):name):name+sex)
      if(!o)throw Error('Missing wardrobe mesh '+name+sex)
      o.visible=true;o.castShadow=true;o.receiveShadow=true;active.push(o);return o
    }
    if(!hidden){
      activeFace=show('Face')
      paint(activeFace,skin,baseSkin)
      paint(show('Neckline'),skin,baseSkin)
      details=[show('Lids'),show('Brow'),show('Lips'),show('Gaze')]
      mixedSkin(details[0],sex,skin,{lidRange:[0,details[0].geometry.attributes.color.count]})
      const covered=!!(access&8)||!!helmet
      hair=show('Hair'+cut)
      hair.morphTargetInfluences[hair.morphTargetDictionary.UnderCap]=Number(covered)
      paint(hair,hairColors[a.hairTint]||hairColors[0],hairColors[0])
    }else activeFace=hair=null
    pack=bag<3
    const isBase=layer===0||layer===(female?6:1)
    top=show(isBase?'Student':'Layer'+layer)
    const long=![0,1,4,6].includes(layer)
    paint(show(long?'Hands':'Arms'),skin,baseSkin)
    show('Cuff');show('Soles');show(kicks[a.shoe]||kicks[0])
    const tone=layer===5?0xfafafa:layer===10?0x222736:a.tint||((female&&isBase&&shirt===0xfffbef)?0xb1b69e:shirt)
    // White coats and gowns stay as they are.
    paint(top,tone,0xfffbef,layer===5||layer===10?null:{id:a.design||0,accent:a.accent??partner(tone)})
    const bottom=show(bottoms[a.lower]||bottoms[0])
    dressLegs(bottom,a,female,skin)
    if(bag<3){
      const base=female?0xd6c3a7:0x29334a
      for(const n of ['Satchel','Zip'])paint(show(n),[base,0x29334a,0xd6c3a7][bag],base)
      show('Bottle')
    }else if(bag===3)show('Sling')
    for(let j=0;j<extras.length;j++)if(access&(1<<j)){
      if(hidden&&[0,2,3,4].includes(j)||j===3&&helmet||j===8&&lying)continue
      show(extras[j])
    }
    top.morphTargetInfluences[top.morphTargetDictionary.Harness]=bag<3?1:0
    const strap=top.morphTargetDictionary.Sling
    if(strap!==undefined)top.morphTargetInfluences[strap]=bag===3?1:0
  }
  const arms=['L','R'].map(k=>model.getObjectByName(k+'Arm'))
  const neutral=arms.map(b=>b.quaternion.clone())
  const thighs=['L','R'].map(k=>model.getObjectByName(k+'Thigh')),hips=thighs.map(b=>b.quaternion.clone())
  const tail=model.getObjectByName('Hair'),tailRest=tail.quaternion.clone()
  let time=0,focus=0,effort=0,avoidance=0,last=-1,action='',swing=0
  function animate(t,gaze,speed,pose){time=t;focus=gaze;effort=speed;action=pose}
  function correct(){
    if(!top)return
    const w=top.morphTargetInfluences,keys=top.morphTargetDictionary,s=T.MathUtils.smoothstep
    const leftFlex=thighs[0].quaternion.angleTo(hips[0]),rightFlex=thighs[1].quaternion.angleTo(hips[1])
    // Lift the front hem over both thighs as the student settles into a seat.
    const seat=npc?s(Math.min(leftFlex,rightFlex),.42,1.02):0
    w[keys.HipFlex]=s(Math.max(leftFlex,rightFlex),.45,1.42)+(top.name==='Layer1F'?1.01:.59)*seat
    w[keys.ReachL]=s(arms[0].quaternion.angleTo(neutral[0]),.42,1.8)
    w[keys.ReachR]=s(arms[1].quaternion.angleTo(neutral[1]),.42,1.8)
    if(!activeFace)return
    const weights=activeFace.morphTargetInfluences,dict=activeFace.morphTargetDictionary
    const blink=weights[dict.Blink],down=weights[dict.Down]
    for(const part of details)for(const name in part.morphTargetDictionary){
      const i=part.morphTargetDictionary[name]
      const v=weights[dict[name]]??0
      part.morphTargetInfluences[i]=part===details[0]&&name!=='Blink'?v*(1-blink):part===details[3]?s(blink,.34,.98):v
    }
    const opening=Math.max(.082*weights[dict.Open],.066*weights[dict.Talk],.147*weights[dict.Yawn],.035*weights[dict.Pant],.058*weights[dict.Startle])
    jaw.quaternion.copy(rest[0]);jaw.rotateX(-opening)
    const yaw=T.MathUtils.clamp(focus,-.095,.095),pitch=-.127*down+.01*Math.sin(time*.94)
    left.quaternion.copy(rest[1]);left.rotateY(yaw);left.rotateX(pitch)
    right.quaternion.copy(rest[2]);right.rotateY(yaw);right.rotateX(pitch)
    const clear=hair.morphTargetDictionary.ClearPack
    if(clear!==undefined){
      const target=pack?.9+.1*s(effort,1,5):.17*s(effort,1,5)
      const dt=last<0||last>time||time-last>.24?1:time-last
      avoidance=T.MathUtils.damp(avoidance,target,16,dt)
      const lift=pack&&hair.name.endsWith('F01')?(action==='ride'?.46:action==='crouch'?.27:0):0
      if(time===0)swing=0
      swing=T.MathUtils.damp(swing,Math.sin(time*6)*(.018+.05*s(effort,0,5)),10,dt)
      tail.quaternion.copy(tailRest);tail.rotateX(swing-lift);tail.rotateZ(.052*Math.sin(time*4.2)*s(effort,0,5))
      last=time;hair.morphTargetInfluences[clear]=avoidance
    }
  }
  return {apply,correct,animate}
}

// No two classmates share quite the same eyes, nose, lips and face length.
export function faceShape({morphTargetDictionary:d,morphTargetInfluences:v},id){
  const vary=n=>{const x=Math.sin((id+1)*n)*43758.5453;return x-Math.floor(x)}
  const eyes=vary(12.9898),ease=T.MathUtils.smoothstep
  v[d.EyeSlim]=.62*ease(eyes,.55,1);v[d.EyeRound]=.60*(1-ease(eyes,0,.42))
  v[d.NoseSoft]=.75*vary(27.153);v[d.LipFull]=.60*vary(41.727);v[d.FaceLong]=.62*vary(63.7264)
}
export const accessBits=names=>names.reduce((bits,n)=>{
  const i=extras.indexOf(n==='headphones'?'Buds':n[0].toUpperCase()+n.slice(1))
  return i<0?bits:bits|(1<<i)
},0)

// Mostly black, some dark brown, now and then a chestnut dye.
export const natural=id=>[0,1,0,0,2,0,1,0,0,1,0][id%11]
// What a person has on besides the garments: their own choice, or one that suits them.
export function wornBy(a,style,female,layer,lower,tint){
  if(a?.design!==undefined&&a?.pants!==undefined)return a
  return {...outfitFor(a?(a.face??0)*7+(a.hair??0)*3+(a.age??0):style,female,layer,lower,tint,a?.age),...a}
}
export function npcLook(p,style,detail,pieces,material,wardrobe){
  const a=p.appearance,female=a?.female??!!(style%2),sex=female?'F':'M'
  const hair=(a?.hair??Math.floor(style/2))%cuts[+female].length
  for(const o of pieces.values())o.visible=false
  function show(name){
    const o=pieces.get(name.startsWith('Cut')?name:name+sex)
    if(o){o.visible=true;o.castShadow=true;o.receiveShadow=true}
    return o
  }
  const face=pieces.get('Face'+sex)
  const id=a?.face??style
  const aged=(a?.age||20)>37
  const skin=a?.skin??[0xf4d2bd,0xeec5aa,0xe4b697,0xfaddcf][style%4]
  const pack=a?!!a.bag:style%4!==0&&!p.riding
  const layer=a?.layer??(p.kind==='lab'?5:p.kind==='sport'?4:[1,2,3,6,0,0][style%6])
  const lower=lowerFor(a?.lower??(p.kind==='sport'?2:female&&style%9<2?skirtIndex:style%2),female)
  // Those without clothes of their own get a design and trousers that suit them.
  const tint=material.userData.tint,chosen=wornBy(a,style,female,layer,lower,tint),helmeted=!!a?.accessories?.includes('helmet')
  // Pleats are checked, jeans are washed. Somebody who changes for a ride leaves the pattern at home.
  const pantsDesign=lower===3?chosen.pantsDesign??0:lower===0?chosen.pantsDesign>bottomDesign.wash?undefined:chosen.pantsDesign:0
  if(!detail){
    const access=a?.accessories?accessBits(a.accessories):style%7===2?3:2
    wardrobe.apply({hair,hairTint:a?.hairTint??natural(id),layer,lower,skin,bag:pack?0:4,access,shoe:a?.shoe??style%4,tint,pantsTint:chosen.pants,design:chosen.design,accent:chosen.accent,pantsDesign,pantsAccent:pantsDesign>bottomDesign.wash?chosen.pantsAccent:undefined},female,false,false,helmeted,material.userData.tint)
    const d=face.morphTargetDictionary,v=face.morphTargetInfluences
    v.fill(0);v[d.Cheeks]=aged?.68:(id%5)*.12
    v[d.Jaw]=aged?.9:((id*7)%9)*.085
    v[d.Smile]=((id*3)%11)*.055
    faceShape(face,id)
  }else{
    const body=show('CampusLOD1'),bare=[2,3].includes(lower)
    slimLegs(body,bare)
    mixedSkin(body,sex,skin,{source:material,wear:{lower,long:![0,1,4,6].includes(layer),design:layer===5||layer===10?0:chosen.design,accent:chosen.accent,pants:chosen.pants}})
    if(bare)dressLegs(show(bottoms[lower]),{lower,pantsTint:chosen.pants,pantsDesign,pantsAccent:pantsDesign?chosen.pantsAccent:undefined},female,skin)
    const cut=show('Cut'+hairId(hair,female))
    paint(cut,hairColors[a?.hairTint??natural(id)],hairColors[0])
    const cap=a?.accessories?.includes('cap')
    cut.morphTargetInfluences[cut.morphTargetDictionary.UnderCap]=cap||helmeted?1:0
    if(cap)show('Cap')
    if(cut.morphTargetDictionary.ClearPack!==undefined)cut.morphTargetInfluences[cut.morphTargetDictionary.ClearPack]=pack?1:0
    // Features is merged in Gaze, Lids, Brow, Lips order by the NPC template.
    const first=pieces.get('Gaze'+sex).geometry.attributes.color.count
    mixedSkin(show('Features'),sex,skin,{lidRange:[first,first+pieces.get('Lids'+sex).geometry.attributes.color.count]})
    paint(show('Profile'),skin,skinBase(sex))
  }
  if(pack){
    const bag=show('Satchel'),base=female?0xd6c3a7:0x29334a
    paint(bag,a?.bag||base,base)
  }
  return face
}
