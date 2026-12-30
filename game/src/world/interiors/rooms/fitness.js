import {steel,teal,colors} from './palette.js'

export function fitness(k,ctx){
  const {box,cyl,wall}=k
  const {guidePos,windowPane,solid}=ctx
  guidePos[0]=-2.32
  windowPane(0,2.32,-7.83,13,2.29)
  for(let j=-2;j<=2;j++){
    const x=j*2.4
    solid(steel,x,-3.7,1.37,3,.24);box(0x18252a,x,.25,-3.7,1.07,.056,2.74)
    for(const s of [-1,1]){
      cyl(steel,x+s*.63,.78,-4.75,.048,1.43);box(steel,x+s*.63,1.34,-4.34,.12,.14,1.2)
    }
    box(teal,x,1.54,-4.82,1.42,.48,.19);box(0x92ced1,x,1.56,-4.71,.78,.27,.04)
  }
  for(const s of [-1,1])for(let j=1;j<3;j++)box(colors[j],s*(2+j*1.78),.045,2.92,1.06,.067,2.38)
  box(0x236860,0,.009,3.5,1.84,.018,2.14)
  for(const s of [-1,1]){
    box(0x98ded0,s*.84,.02,3.5,.025,.004,1.96)
    box(0x98ded0,0,.02,3.5+s*.97,1.69,.004,.025)
  }
  const rackX=1.68,rackZ=2.08,axis=[0,0,Math.PI/2]
  wall(rackX,rackZ,2,.62,1.05)
  for(const s of [-1,1]){
    box(steel,rackX+s*.93,.49,rackZ,.075,.98,.12)
    box(steel,rackX+s*.93,.045,rackZ,.13,.09,.62)
  }
  for(let row=0;row<2;row++){
    const z=rackZ+.12-row*.24,y=.37+row*.46,r=.112-.022*row
    box(steel,rackX,y,z,2,.07,.33)
    for(let i=0;i<4;i++){
      const x=rackX+(i-1.5)*.44,h=y+.035+r
      cyl(0xbac9ce,x,h,z,.024,.34,axis)
      for(const s of [-1,1]){
        cyl(0x1c3036,x+s*.13,h,z,r,.096,axis)
        cyl(row?0xffae48:0x49b7a0,x+s*.13,h,z,r+.002,.02,axis)
      }
    }
  }
}
