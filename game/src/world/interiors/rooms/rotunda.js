import * as T from 'three'
import {photo} from '../../map/places.js'
import {wood,teal} from './palette.js'

export function rotunda(k,ctx){
  const {box,cyl,wall}=k
  const {room,table,chair}=ctx
  k.mesh(new T.CylinderGeometry(7.78,7.78,4.6,48,1,true),new T.MeshLambertMaterial({color:0xe7cda3,side:T.BackSide}),0,2.23,0)
  if(room==='二楼会议室'){
    table(0,-2.66,5.6,1.85)
    for(let j=-3;j<=3;j++)for(const s of [-1,1])chair(j*.79,-2.66+1.35*s,teal,s>0?0:Math.PI)
  }
  for(let j=0;j<24;j++){
    const a=Math.PI*j/12,x=Math.sin(a),z=Math.cos(a)
    if(j!==0){
      wall(x*7.46,z*7.46,2.03,.38,4.6,0,a);wall(x*6.29,z*6.29,.435,.435,4.52)
      cyl(0x952e21,x*6.29,2.26,z*6.29,.22,4.52)
    }
    if(j%3===0&&j){
      const key=['lake','plaza','library','gate','bridge','spring','aerial'][j/3-1]
      wall(x*5.805,z*5.805,3.65,.079,3.29,0,a)
      for(const s of [-1,1])box(wood,x*5.838+s*z*1.64,1.67,z*5.838-s*x*1.64,.09,3.34,.09)
      const map=new T.TextureLoader().load(photo(key).src);map.colorSpace=T.SRGBColorSpace
      k.mesh(new T.PlaneGeometry(3.65,2.13),new T.MeshBasicMaterial({map}),x*5.77,2.23,z*5.77,false).rotation.y=a+Math.PI
    }
  }
  for(const r of [1.2,3.82,5.1])k.mesh(new T.RingGeometry(r,r+.08,64).rotateX(-Math.PI/2),new T.MeshLambertMaterial({color:wood}),0,.012,0,false)
}
