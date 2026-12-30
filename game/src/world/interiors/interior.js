import * as T from 'three'
import {kit} from '../../shared/utils/draw.js'
import {roomShadows} from '../../presentation/lighting/character-shadows.js'
import {shell} from './room-shell.js'
import {decorate} from './room-decor.js'
import {themeOf,tinted} from './room-themes.js'
import {resolveRoom} from './rooms/profile.js'
import {furniture} from './rooms/furniture.js'
import {buildRoom} from './rooms/registry.js'
import {storyProps} from './rooms/story-props.js'

export {roomNames} from './rooms/profile.js'

// Keep the outdoor world resident. Only the active interior owns GPU resources.
export function interior(site,room='',floor=1){
  const profile=resolveRoom(site,room,floor)
  const {width,depth,ceiling,guidePos,shop,spawnZ}=profile
  const scene=new T.Scene(),k=kit(scene)
  const doors=[],windows=[],seats=[],controls=[],updates=[],interactions=[],locations=[]
  const theme=themeOf(site,profile.room,profile.floor,profile),footprints=[],panes=[]
  // Keep furniture footprints for the decorators without changing the collision mesh.
  const block=k.wall
  k.wall=(x,z,w,d,h=7,y=0,yaw=0)=>{
    block(x,z,w,d,h,y,yaw)
    if(y<1.2&&w<12&&d<12)footprints.push({x,z,w:Math.abs(w*Math.cos(yaw))+Math.abs(d*Math.sin(yaw)),d:Math.abs(d*Math.cos(yaw))+Math.abs(w*Math.sin(yaw)),h})
  }
  tinted(k,theme)
  const ctx={...profile,theme,footprints,panes,scene,doors,seats,windows,locations,controls,interactions,updates}
  const {key,solid,portal,windowPane,trim,surface,finish}=shell(k,ctx)
  Object.assign(ctx,{solid,portal,windowPane,trim},furniture(k,ctx))
  buildRoom(k,ctx)
  const card=storyProps(k,ctx)
  decorate(k,ctx)
  const world=k.finish(),animate=finish(),shadows=roomShadows(ctx,key)
  function tick(t,dt,state={}){animate(t,dt,state);shadows(state)}
  function dispose(){
    ctx.detachShoppers?.()
    const materials=new Set(),geometries=new Set()
    scene.traverse(o=>{
      if(o.isInstancedMesh||o.isReflector)o.dispose()
      if(o.geometry)geometries.add(o.geometry)
      if(o.material)materials.add(o.material)
    })
    const maps=new Set()
    for(const material of materials)for(const m of [material].flat()){
      for(const texture of Object.values(m))if(texture?.isTexture)maps.add(texture)
      m.dispose()
    }
    maps.forEach(map=>map.dispose());geometries.forEach(g=>g.dispose());key.shadow.dispose()
  }
  return {site,room:profile.room,floor:profile.floor,scene,world,doors,seats,guidePos,depth,width,ceiling,dispose,windows,shop,card,
    controls,locations,interactions,tick,surface,commercePeople:ctx.commercePeople,spawnZ}
}
