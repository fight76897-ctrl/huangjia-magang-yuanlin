import * as T from 'three'
import {steel} from './palette.js'

// One-off objects are placed after furniture and signs, before room decorations.
export function storyProps(k,{site,room}){
  const {box,cyl,orb}=k
  let card
  if(site.id===1&&room==='自习室'){
    card=k.mesh(new T.BoxGeometry(.23,.018,.154),new T.MeshLambertMaterial({color:0xf7b42c}),1.49,.802,4.34)
    card.rotation.y=-.21;card.name='Lost card'
    const stripe=new T.Mesh(new T.BoxGeometry(.205,.004,.039),new T.MeshLambertMaterial({color:0x125756}))
    stripe.position.set(0,.01,-.04);card.add(stripe)
  }
  if(site.id===17&&room==='4102 教室'){
    box(0xfff4cb,1.92,1.608,8.5,.44,.012,.31)
    for(let j=0;j<5;j++)box(0x40545b,1.92,1.617,8.4+j*.043,j?.32:.18,.004,.01)
  }
  if(site.id===20&&room==='2F 局解实验室'){
    box(0xf6e9cb,2.45,.975,3.98,.55,.075,.44);cyl(steel,2.45,1.14,3.98,.026,.26)
    orb(0xb24947,2.45,1.37,3.98,.19,.25,.16,[0,0,.44]);orb(0x6b819b,2.35,1.45,4.04,.115,.13,.1)
    for(const s of [-1,1])cyl(s<0?0x608499:0xb03135,2.45+s*.089,1.61,3.96,.046,.22,[0,0,-s*.28])
  }
  return card
}
