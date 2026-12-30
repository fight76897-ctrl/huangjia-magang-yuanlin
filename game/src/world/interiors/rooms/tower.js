import * as T from 'three'
import {photo} from '../../map/places.js'

export function towerRoom(k,ctx){
  const {windowPane,plant}=ctx
  windowPane(0,2.2,-7.82,13,3.2)
  for(const s of [-1,1]){
    const texture=new T.TextureLoader().load(photo(s<0?'lake':'aerial').src);texture.colorSpace=T.SRGBColorSpace
    k.mesh(new T.PlaneGeometry(6.2,3.3),new T.MeshBasicMaterial({map:texture}),s*3.25,2.16,-7.69,false)
    plant(s*5.7,-4.8);plant(s*5.7,4.8)
  }
}
