import {wood} from './palette.js'

export function generalLobby(k,ctx){
  const {box,sign}=k
  const {site,width,depth,letters,doors,portal,plant,windowPane,chair,solid,pc}=ctx
  const perRow=Math.min(4,letters.length)
  letters.forEach((name,i)=>{
    const x=i<4?(i-(perRow-1)/2)*3.35:[-5.65,-2.93,2.93,5.65][i-4],z=(i>=4?1:-1)*(depth-.2)
    portal(x,z,name,i>=4?Math.PI:0);doors.push({x,z,name})
  })
  for(const s of [-1,1]){
    plant(s*6.7,-6.5);plant(s*6.7,6.5)
    windowPane(s*(width-.16),2.21,0,9,2.1,-s*Math.PI/2)
    for(let j=-1;j<=1;j++)chair(s*5+j,3)
  }
  solid(wood,-3.65,-.3,3.26,1,1.04);pc(-3.7,-.45)
  sign(site.name,-3.65,.65,.23,2.62,.61,0,true)
  box(0x3e8279,0,.012,2.23,2.47,.016,11.29,null,false)
}
