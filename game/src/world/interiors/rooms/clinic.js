import {teal} from './palette.js'

export function clinic(k,ctx){
  const {box,sign}=k
  const {room,windowPane,solid,pc,chair,plant}=ctx
  windowPane(0,2.44,-7.84,13,2.39)
  solid(0xe7e0cd,0,-5.77,9,1.1,1.03);box(teal,0,.63,-5.18,9,.52,.08)
  for(const x of [-3,0,3]){pc(x,-5.9);chair(x,-6.79,teal,Math.PI)}
  for(const s of [-1,1]){
    for(let j=0;j<3;j++)for(let n=0;n<5;n++)chair(s*(2.1+n*.85),j*1.98-2,0x4d8d99)
    plant(6.88*s,5.06);plant(6.88*s,-6.73)
  }
  sign(room==='候诊区'?'门诊候诊区':'门诊服务台',0,2.89,-5.26,3.47,.568,0,true)
}
