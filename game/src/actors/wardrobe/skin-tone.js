import {Color,Float32BufferAttribute} from 'three'

// target: the complexion everything is matched to, light with a little warmth.
// The other sRGB references describe how each part was authored. Heads from
// portrait.py carry the median of their own atlas, so a repainted face needs
// no new number here.
const tones={
  M:{target:0xf4d2bd,face:0xf5b18c,lid:0xf6b58d,neck:0xeead87,ear:0xe09d7a,arm:0xe6ae8d,leg:0xe5af92},
  F:{target:0xfaddcf,face:0xfbba99,lid:0xffc299,neck:0xf7bd97,ear:0xe9ac89,arm:0xf1bfa4,leg:0xefbd9f}
}
export const skinBase=(sex,lids=false)=>lids?tones[sex].lid:tones[sex].target
const calibrated=new WeakSet()

// The runtime binds skin-base and fabric-base after loading. Account for
// their mean albedos in linear space without reading pixels back from the GPU.
function compensate(target,hex){
  const map=hex.isColor?hex:new Color(hex)
  return new Color(target.r/map.r,target.g/map.g,target.b/map.b)
}

// Preserve modelling around the jaw, helix and ear canal. Roll highlights
// into the remaining range of the normalized colour attribute without clipping.
function shade(value,base,target){
  const gain=value<base?.72:Math.min(1,(1-target)/(1-base))
  return target+(value-base)*gain
}

export function matchSkinTone(scene){
  const c=new Color()
  scene.traverse(mesh=>{
    if(!mesh.isSkinnedMesh)return
    const part=/^(Face|Profile|Neckline|Hands|Arms|Shorts|Pleats|CampusLOD[01])([MF])$/.exec(mesh.name)
    if(!part)return
    let {color}=mesh.geometry.attributes
    const {position,skinIndex}=mesh.geometry.attributes
    if(!color||calibrated.has(color))return
    const [,name,sex]=part,tone=tones[sex]
    // A throat that shares the portrait atlas is treated like the face.
    const portrait=name==='Face'||name==='Profile'||mesh.material.name==='Portrait'+sex,legs=name==='Shorts'||name==='Pleats'
    const crowd=name.startsWith('CampusLOD')
    const material=portrait?'Portrait'+sex:legs||crowd?'Pique':'Skin'
    if(mesh.material.name!==material)return
    const measured=mesh.userData.tone
    const target=new Color(tone.target),face=compensate(target,measured?new Color().setRGB(...measured.map(v=>v/255),'srgb'):tone.face)
    // The merged crowd mesh is drawn with an untextured vertex-colour material.
    const body=crowd?target:compensate(target,legs?0xeeedea:0xeeecea)
    // A fair complexion over a slightly grey textile needs factors above one,
    // which the packed colours of the file cannot hold.
    if(color.normalized&&(portrait?[face]:[body]).some(c=>Math.max(c.r,c.g,c.b)>1)){
      const wide=new Float32BufferAttribute(new Float32Array(color.count*color.itemSize),color.itemSize)
      for(let i=0;i<color.count;i++)for(let k=0;k<color.itemSize;k++)wide.setComponent(i,k,color.getComponent(i,k))
      mesh.geometry.setAttribute('color',color=wide)
    }
    const neck=new Color(tone.neck),ear=new Color(tone.ear)
    const skull=mesh.skeleton.bones.findIndex(b=>b.name==='Skull')
    for(let i=0;i<color.count;i++){
      c.fromBufferAttribute(color,i)
      if(portrait)c.multiply(face)
      else if(legs){
        // Cloth and bare legs share a draw call. Only the authored leg swatch is skin.
        if(c.getHex()!==tone.leg)continue
        c.copy(body)
      }else if(name==='Neckline'||(crowd&&c.getHex()!==tone.arm)){
        // Decimation interpolates neck colours in the merged LODs. Restrict
        // the mask to the neck and ears, excluding collars and accessories.
        if(crowd&&(position.getY(i)<1.39||Math.abs(position.getX(i))>.11||c.r<1.3*c.g||c.g<1.2*c.b))continue
        const base=skinIndex.getX(i)===skull?ear:neck
        c.setRGB(shade(c.r,base.r,body.r),shade(c.g,base.g,body.g),shade(c.b,base.b,body.b))
      }else c.copy(body)
      color.setXYZ(i,c.r,c.g,c.b)
    }
    color.needsUpdate=true
    calibrated.add(color)
  })
}
