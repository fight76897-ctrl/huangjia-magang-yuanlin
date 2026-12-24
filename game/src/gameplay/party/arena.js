// Shapes for the party arenas. Everything made here is freed with the arena.
import * as T from 'three'

export function shapes(group){
  const geometries=new Set(),materials=new Map(),textures=new Set()
  function mat(color,opts){
    const key=color+JSON.stringify(opts??0)
    let m=materials.get(key)
    if(!m)materials.set(key,m=new T.MeshLambertMaterial({color,...opts}))
    return m
  }
  function add(geometry,color,x=0,y=0,z=0,parent=group,opts){
    geometries.add(geometry)
    const mesh=new T.Mesh(geometry,color?.isMaterial?color:mat(color,opts))
    mesh.position.set(x,y,z);mesh.receiveShadow=true
    parent.add(mesh)
    return mesh
  }
  function canvasTexture(width,height,draw){
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height
    draw(canvas.getContext('2d'),width,height)
    const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;textures.add(texture)
    return texture
  }
  return {
    group,mat,add,canvasTexture,
    box:(w,h,d,color,x,y,z,parent,opts)=>add(new T.BoxGeometry(w,h,d),color,x,y,z,parent,opts),
    cyl:(top,bottom,h,color,x,y,z,parent,segments=24,opts)=>add(new T.CylinderGeometry(top,bottom,h,segments),color,x,y,z,parent,opts),
    ball:(r,color,x,y,z,parent,opts)=>add(new T.SphereGeometry(r,20,14),color,x,y,z,parent,opts),
    cone:(r,h,color,x,y,z,parent,segments=18)=>add(new T.ConeGeometry(r,h,segments),color,x,y,z,parent),
    // A flat ring or disc lying on the ground.
    disc(radius,color,x,y,z,parent,opts,inner=0){
      const mesh=add(inner?new T.RingGeometry(inner,radius,48):new T.CircleGeometry(radius,48),color,x,y,z,parent,opts)
      mesh.rotation.x=-Math.PI/2;return mesh
    },
    // A painted line between two points on the ground.
    line(x1,z1,x2,z2,width,color,y=.015,parent){
      const length=Math.hypot(x2-x1,z2-z1)
      const mesh=add(new T.PlaneGeometry(length,width),color,(x1+x2)/2,y,(z1+z2)/2,parent)
      mesh.rotation.set(-Math.PI/2,0,-Math.atan2(z2-z1,x2-x1));return mesh
    },
    // A sign that always faces the camera.
    sign(text,x,y,z,size=1,bg='rgba(16,40,46,.86)',fg='#fff6dc',parent=group){
      const texture=canvasTexture(512,128,(ctx,w,h)=>{
        ctx.fillStyle=bg;ctx.beginPath();ctx.roundRect(4,4,w-8,h-8,30);ctx.fill()
        ctx.fillStyle=fg;ctx.font="700 56px 'Microsoft YaHei','Noto Sans SC','PingFang SC',sans-serif"
        ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,w/2,h/2+3,w-40)
      })
      const material=new T.SpriteMaterial({map:texture,transparent:true,depthWrite:false});materials.set('sign'+materials.size,material)
      const sprite=new T.Sprite(material);sprite.position.set(x,y,z);sprite.scale.set(3.2*size,.8*size,1);parent.add(sprite)
      return sprite
    },
    dispose(){
      for(const g of geometries)g.dispose()
      for(const m of materials.values())m.dispose()
      for(const t of textures)t.dispose()
      group.removeFromParent()
    }
  }
}

// The same arena layout on every screen: a small seeded generator.
export function seeded(seed){
  let a=seed>>>0||1
  return ()=>{
    a=(a+0x6d2b79f5)|0
    let t=Math.imul(a^a>>>15,1|a)
    t^=t+Math.imul(t^t>>>7,61|t)
    return ((t^t>>>14)>>>0)/4294967296
  }
}

// The same order on every screen, whatever the browser's sort does.
export function shuffle(list,random){
  for(let i=list.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[list[i],list[j]]=[list[j],list[i]]}
  return list
}

// Keep a walker inside a circle or a rectangle, and out of round obstacles.
export function keepInCircle(pos,x,z,radius){
  const dx=pos.x-x,dz=pos.z-z,d=Math.hypot(dx,dz)
  if(d>radius){pos.x=x+dx*radius/d;pos.z=z+dz*radius/d;return true}
  return false
}
export function keepInRect(pos,x1,x2,z1,z2){
  pos.x=Math.min(x2,Math.max(x1,pos.x));pos.z=Math.min(z2,Math.max(z1,pos.z))
}
export function pushOut(pos,x,z,radius){
  const dx=pos.x-x,dz=pos.z-z,d=Math.hypot(dx,dz)
  if(d<radius&&d>1e-4){pos.x=x+dx*radius/d;pos.z=z+dz*radius/d;return true}
  return false
}
// An upright box obstacle: {x,z,hx,hz}. The walker slides along its sides.
export function pushOutBox(pos,b,radius=.36){
  const dx=pos.x-b.x,dz=pos.z-b.z,ox=b.hx+radius-Math.abs(dx),oz=b.hz+radius-Math.abs(dz)
  if(ox<=0||oz<=0)return false
  if(ox<oz)pos.x=b.x+Math.sign(dx||1)*(b.hx+radius);else pos.z=b.z+Math.sign(dz||1)*(b.hz+radius)
  return true
}
