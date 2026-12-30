import {wood,oak,light,teal} from './palette.js'

export function staffRoom(k,ctx){
  const {box}=k
  const {room,windowPane,solid,table,chair,plant}=ctx
  windowPane(0,2.35,-7.81,11.2,2.44)
  if(room==='教工公寓标间'){
    for(const x of [-2,2]){
      solid(wood,x,-4.88,1.52,2.34,.34)
      box(light,x,.51,-4.88,1.52,.31,2.32);box(0xcab99b,x,.76,-5.7,1.14,.19,.39)
      box(teal,x,.71,-4.11,1.49,.12,.5)
    }
  }else{
    for(const s of [-1,1]){
      solid(0x527f79,s*3.58,-2.21,3.39,1.17,.51)
      box(0x71978e,s*3.58,.91,-2.74,3.39,.84,.24)
      for(const j of [-1,1])box(0x497d76,s*3.58+j*1.56,.62,-2.2,.32,.57,1.22)
      table(3.58*s,-.45,2.24,.74)
    }
  }
  table(-5,3.5);chair(-5,4.43);solid(oak,6.5,2,1.45,3.97,2.45);plant(-6,-6)
}
