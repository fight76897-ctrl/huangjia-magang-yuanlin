import {bedDesk,balcony} from '../residence-room.js'
import {switchable} from '../room-shell.js'
import {oak,steel,light,teal,colors} from './palette.js'

export function dormRoom(k,ctx){
  const {box,cyl,orb,wall}=k
  const {site,depth,ceiling,doors,controls,seed,residence,windowPane,solid,trim}=ctx
  ctx.bedCurtains=switchable(controls,'bedCurtains','床帘拉开',true)
  const mirror=residence||site.id===11?-1:1
  windowPane(-.88*mirror,1.84,-depth+.16,3.35,1.94)
  for(const s of [-1,1]){
    solid(0xf4ead0,s*1.93,-2.86,1.65,.14,ceiling-.19)
    box(teal,s*1.09,1.12,-2.85,.13,2.24,.15)
  }
  box(teal,0,2.24,-2.85,2.26,.12,.15)
  for(let i=-6;i<=6;i++)for(let j=0;j<5;j++)box((i+j)%2?0xc48a66:0xb67754,i*.408,.006,-4.69+j*.404,.403,.018,.398)
  balcony(k,doors,depth,mirror)
  const clothesHeight=2.56
  for(const z of [-3.47,-4.16]){
    for(const x of [-2.24,.45])cyl(steel,x*mirror,(clothesHeight+ceiling)/2,z,.014,ceiling-clothesHeight)
    box(0xb6bec0,-.89*mirror,clothesHeight,z,2.81,.035,.035)
    for(let i=0;i<6;i++){
      const x=(-2.04+i*.38)*mirror
      k.beam(0x9aa9ad,[x,clothesHeight,z],[x-.145,clothesHeight-.155,z],.009)
      k.beam(0x9aa9ad,[x,clothesHeight,z],[x+.145,clothesHeight-.155,z],.009)
      box(0x9aa9ad,x,clothesHeight-.155,z,.291,.016,.016)
      if(z> -4&&(seed+i)%3===0)box(colors[(seed+i)%6],x,clothesHeight-.43,z,.305,.559,.045)
    }
  }
  const waterX=2.26*mirror
  solid(light,waterX,3.93,.63,.63,1.07);cyl(0x76adc9,waterX,1.35,3.93,.26,.56)
  box(steel,waterX,.8,4.25,.39,.27,.05)
  const shoeX=-waterX
  solid(trim,shoeX,3.94,.76,.64,.43)
  for(const s of [-1,1])orb(colors[(seed+1)%6],shoeX+s*.138,.493,3.95,.095,.063,.205)
  if(site.id===13||site.id===15||site.id===12){
    box(oak,shoeX,1.62,4.762,.91,.79,.078)
    for(let i=0;i<3;i++)box(colors[(seed+i)%6],shoeX-.247+i*.25,1.65+(i%2)*.106,4.713,.183,.239,.013,[0,0,.12-i*.13])
  }
  for(const s of [-1,1])for(let i=0;i<2;i++){
    const number=i+1+(s>0?2:0),x=s*2.11,z=1.69-i*3.01+(site.id%3-1)*.115*s,c=colors[(seed+number)%colors.length]
    box(0xdad9cd,x,1.73,z,1,.105,2.02);wall(x,z,1,2.02,2.86)
    box(light,x,1.85,z,.90,.14,1.90)
    box(0xf0dfba,x,1.99,z+.7,.74,.14,.38)
    for(const a of [-1,1])for(const b of [-1,1])box(0xe3e1d5,x+a*.48,1.19,z+b*.98,.068,2.38,.068)
    const chairZ=bedDesk(k,x,z,s,c,colors,ctx,number)
    wall(x-s*.91,chairZ,.48,.49,.91)
    wall(x-s*.55,z+s*.75,.14,.43,1.79)
  }
}
