import {steel,colors} from './palette.js'

export function dormCorridor(k,ctx){
  const {box,sign}=k
  const {site,floor,depth,ceiling,letters,doors,residence,compact,windowPane,plant,table,chair,portal}=ctx
  const theme=residence?0x477567:site.id===11?0x446c83:colors[site.id%colors.length]
  for(const s of [-1,1]){
    windowPane(s*10.84,compact?1.65:2.23,0,compact?3.9:6.2,compact?1.82:2.6,-s*Math.PI/2)
    plant(s*10,depth*.64);plant(s*10,-depth*.64)
    if(compact){
      table(s*10.35,0,.88,1.43);chair(s*9.53,0,theme,s*Math.PI/2)
      for(let i=0;i<3;i++)box(colors[i],s*10.44,.93+i*.049,.33,.38,.043,.51)
    }
    sign(`${site.name} ${floor}F`,s*10.72,compact?1.84:2.15,0,2.38,.56,-s*Math.PI/2,true)
    box(theme,0,ceiling-(compact?.18:.63),s*(depth-.19),22,compact?.13:.37,.14)
    box(theme,0,.005,s*depth*.615,22,.028,.08,null,false)
    for(let j=0;j<4;j++){
      const x=[-8.4,-3.02,3.02,8.4][j],z=s*(depth-.2),name=letters[j+(s>0?4:0)]
      portal(x,z,name,s>0?Math.PI:0);doors.push({x,z,name})
      if(compact){
        for(const a of [-1,1])box(theme,x+a*.60,1.09,z-s*.09,.07,2.18,.089)
        box(theme,x,2.20,z-s*.09,1.26,.074,.089)
        box(steel,x+.38,1.05,z-s*.12,.092,.28,.041)
        box(0xcbd5d4,x+.31,1.01,z-s*.16,.21,.032,.052)
        box(0xfff8d8,x,2.862,z-s*.47,.85,.048,.16)
      }
      box(0x988364,x+1.13,1.52,z-s*.11,.26,.41,.15)
      box(0xfff0cb,x+1.13,1.55,z-s*.21,.19,.15,.07)
    }
  }
  sign('楼层',0,compact?2.63:3.23,.29-depth,1.83,compact?.38:.62)
  for(const s of [-1,1])box(steel,s*.51,compact?1.1:1.36,.18-depth,.99,compact?2.2:2.72,.17)
  doors.push({x:0,z:.3-depth,levels:true})
}
