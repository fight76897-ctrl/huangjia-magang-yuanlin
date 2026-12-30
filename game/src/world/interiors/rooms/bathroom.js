import {steel,light} from './palette.js'

export function bathroom(k,ctx){
  const {box,cyl,orb,wall}=k
  const {windowPane,solid}=ctx
  windowPane(0,2.27,-1.743,2.56,.79)
  solid(0xabcac9,0,-1.02,.085,1.49,2.03)
  box(steel,0,2.05,-1.02,.095,.041,1.5)
  for(const s of [-1,1])box(0xa0bcb9,s*.72,.008,-.95,1.34,.017,1.57)
  cyl(steel,-.77,1.65,-1.66,.019,1.34)
  box(steel,-.77,2.30,-1.48,.036,.04,.39);cyl(steel,-.77,2.27,-1.29,.134,.047)
  box(steel,-.77,1.05,-1.61,.33,.059,.09);box(steel,-.77,.024,-1.4,.16,.014,.16)
  solid(light,.78,-1.46,.55,.33,.84);orb(light,.78,.34,-1.01,.325,.23,.47)
  wall(.78,-1,.64,.93,.56);orb(0xc1d2ce,.78,.548,-.94,.23,.043,.318)
}
