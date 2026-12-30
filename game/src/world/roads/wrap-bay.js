import * as T from 'three'
import {paint} from '../../shared/utils/draw.js'

// Fictional retrofit of three vacant bays east of the third West Square aisle.
// Route to the lane, not to the centre of an occupied service bay.
export const wrapBay=Object.freeze({id:'wrap-shop',name:'车衣改装铺',x:241.9,z:-74.83,yaw:Math.PI/2,
  approach:Object.freeze({x:236,z:-74.83,yaw:Math.PI/2})})
export const inWrapBay=p=>!!p&&Math.abs(p.z-wrapBay.z)<1.87&&p.x>=239.25&&p.x<=242.7&&Math.abs(p.y??0)<1

export function buildWrapBay(k){
  const {box,wall,cyl}=k,ink=0x1b3539,teal=0x057c6a,mint=0x48d4ac,metal=0x7c9391,white=0xeaf4e8,gold=0xffb542
  k.local(wrapBay.x,wrapBay.z,1,1,1,()=>{
    // The clear bay and apron never overlap the driving lane or neighbouring vehicles.
    box(ink,0,3.59,.08,7.64,.24,5.38)
    box(metal,0,3.735,.08,7.69,.07,5.45)
    box(teal,0,3.14,2.65,7.64,.79,.18)
    box(mint,0,2.742,2.67,7.62,.056,.22)
    box(ink,0,1.74,-2.52,7.55,3.48,.12);wall(0,-2.52,7.55,.12,3.48)
    box(white,0,1.66,-2.44,6.99,2.62,.052)
    box(teal,0,.65,-2.40,7.1,.56,.062)
    for(let i=-10;i<=10;i++)box(metal,i*.31,1.95,-2.405,.014,1.95,.025)
    for(const s of [-1,1]){
      for(const z of [-2.4,2.46]){
        const x=s*3.57
        box(ink,x,1.75,z,.29,3.5,.31);wall(x,z,.33,.35,3.5)
        box(teal,x,.64,z,.32,1.25,.33)
        for(let i=0;i<3;i++)box(gold,x,.27+i*.27,z+.177,.3,.122,.018,[0,0,s*.31])
        box(white,x,1.94,z+.16,.075,1.13,.015)
      }
      box(ink,s*3.59,1.78,0,.14,3.5,4.88);wall(s*3.59,0,.14,4.88,3.5)
      box(teal,s*3.5,1.91,0,.055,2.41,4.48)
      for(let i=-2;i<=2;i++)box(white,s*3.45,1.8,i*.78,.05,1.77,.055,[.26,0,0])
      box(white,s*1.83,3.46,.18,.21,.036,4.65)
      box(ink,s*2.89,.52,-.52,.91,1.04,3.28);wall(s*2.89,-.52,.91,3.28,1.04)
      for(let j=0;j<5;j++){
        box(teal,s*2.89,.16+.18*j,1.135,.8,.154,.04)
        box(metal,s*2.89,.18+.18*j,1.164,.47,.031,.036)
      }
      box(white,s*2.89,1.068,-.52,.97,.063,3.34)
      box(gold,s*1.27,.017,.08,.084,.013,4.6)
      for(let i=0;i<4;i++)box(white,s*1.53,.017,1.5-i*.87,.29,.014,.11,[0,s*.55,0])
    }
    for(const [i,color] of [0xf2a0b8,0xf07a35,0x2f7df0,0x2a2d35,0xd8b36a,0x25b8a0].entries()){
      const x=-1.78+i*.71
      box(ink,x,1.95,-2.34,.58,1.27,.064)
      box(color,x,1.95,-2.29,.49,1.18,.055)
      cyl(color,2.89,1.37,.69-i*.48,.16,.53)
      cyl(white,2.89,1.64,.69-i*.48,.09,.022)
    }
    for(let i=0;i<4;i++){
      cyl(0x20262b,-2.89,1.22+i*.256,-1.17,.395,.23)
      cyl(metal,-2.89,1.22+i*.256,-1.17,.402,.027)
    }
    const map=typeof document==='undefined'?null:paint(1024,112,(ctx,w,h)=>{
      ctx.fillStyle='#12423f';ctx.fillRect(0,0,w,h)
      ctx.fillStyle='#fffdf3';ctx.font='bold 78px Microsoft YaHei,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle'
      ctx.fillText(wrapBay.name,w/2,h/2+2)
      for(const side of [-1,1])for(let i=0;i<3;i++){
        ctx.fillStyle=['#ffd16b','#44d9aa','#effff9'][i];ctx.setTransform(1,0,-.46,1,w/2+side*(258+i*45),0);ctx.fillRect(12,21,29,70)
      }
    })
    const sign=k.mesh(new T.PlaneGeometry(7.28,.76),new T.MeshBasicMaterial({map,color:map?0xffffff:teal}),0,3.15,2.75,false)
    sign.name='WrapShopSign'
  },wrapBay.yaw,'WrapShop')
}
