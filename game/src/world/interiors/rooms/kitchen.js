import {oak,steel,light,teal} from './palette.js'

export function kitchen(k,ctx){
  const {box,cyl}=k
  const {windowPane,solid,table,chair}=ctx
  windowPane(0,2.22,-7.83,13,2.3)
  for(let j=-4;j<=4;j++){
    const x=j*1.52
    solid(oak,x,-6.9,1.49,.97,.89);box(light,x,.92,-6.9,1.54,.09,1.04)
    box(steel,x,.72,-6.4,.49,.052,.062)
    if(j%3===0){box(steel,x,.99,-6.87,.96,.039,.69);cyl(steel,x,1.15,-7.24,.037,.38)}
    else{cyl(teal,x,1.1,-6.87,.23,.26);cyl(light,x,1.24,-6.87,.24,.049)}
  }
  for(const x of [-3.46,3.46])for(const z of [-2.71,1.04]){
    table(x,z,3.11,1.42);chair(x-.87,z+1.04);chair(x+.87,z+1.04)
    for(const u of [-.74,.74])cyl(light,x+u,.94,z,.26,.055)
  }
}
