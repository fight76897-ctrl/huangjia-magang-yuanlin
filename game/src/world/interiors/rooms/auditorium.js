export function auditorium(k,ctx){
  const {box,cyl,sign,wall}=k
  const {site,width,depth,guidePos,solid}=ctx
  const panel=0x87462f,velvet=0x8d2e30,birch=0xe4c392
  for(const s of [-1,1]){
    for(let j=0;j<17;j++)box(j%3?panel:0xa76541,s*(width-.16),2.23,-7.35+j*.91,.19,4.42,.85)
    for(let j=0;j<9;j++)cyl(j%2?velvet:0x692327,s*(4.67+.26*j),2.29,-depth+.61,.186,4.48)
    box(0xf8dfaf,s*5.88,4.36,0,.32,.08,14.1)
    for(let row=0;row<7;row++)for(let seat=0;seat<6;seat++){
      const x=s*(1.45+seat*.91),z=-3.25+row*1.22,y=.072*row
      box(0xb79974,x,y/2,z,.92,y+.01,1.22)
      box(0x453535,x,y+.25,z,.12,.5,.55)
      box(velvet,x,y+.48,z,.745,.13,.57)
      box(velvet,x,y+.875,z+.28,.744,.88,.14,[.097,0,0])
      box(birch,x+s*.411,y+.68,z,.08,.082,.64)
      wall(x,z,.88,1.15,1.39+y)
    }
    for(let i=0;i<4;i++)box(panel,s*6.54,.056*(4-i),-5.42+.35*i,1.91,.112*(4-i),.37)
  }
  solid(panel,0,-6.7,15.26,2.57,.44)
  box(0x442c28,0,2.41,-7.76,9.24,3.96,.19)
  box(0xe9ece5,0,2.47,-7.61,8.97,3.64,.13)
  sign(site.id===40?'医工楼南塔 S1-12':'南方医科大学',0,2.69,-7.51,site.id===40?6.2:4.92,1.01,0,true)
  box(panel,-3.65,1.03,-6.08,1.29,1.18,.72);box(birch,-3.65,1.66,-6.08,1.46,.087,.86)
  for(const x of [-3.96,-3.34])k.beam(0x262b2a,[x,1.72,-6.17],[x,2.1,-6.24],.023)
  guidePos[0]=-.69;guidePos[1]=-4.32
}
