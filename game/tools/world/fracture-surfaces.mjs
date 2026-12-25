// Bake seamless aggregate, broken masonry and combustion masks for the offline renderer.
import {writeFileSync} from 'node:fs'
import {PNG} from 'pngjs'

const unit=x=>Math.max(0,Math.min(1,x)),smooth=x=>x*x*(3-2*x)
const mix=(a,b,f)=>a+(b-a)*f
function hash(x,y,seed=0){
  let n=Math.imul(x,374761393)^Math.imul(y,668265263)^Math.imul(seed,2246822519)
  n=Math.imul(n^(n>>>13),1274126177)
  return ((n^(n>>>16))>>>0)/4294967296
}
function noise(u,v,f,seed=0){
  const x=u*f,y=v*f,i=Math.floor(x),j=Math.floor(y),a=smooth(x-i),b=smooth(y-j)
  const pick=(x,y)=>hash((x+f*2)%f,(y+f*2)%f,seed)
  return mix(mix(pick(i,j),pick(i+1,j),a),mix(pick(i,j+1),pick(i+1,j+1),a),b)
}
function rock(u,v,f){
  let near=9,second=9,tone=0,nx=0,ny=0
  const x=u*f,y=v*f,ix=Math.floor(x),iy=Math.floor(y)
  for(let i=ix-1;i<=ix+1;i++)for(let j=iy-1;j<=iy+1;j++){
    const a=(i+f)%f,b=(j+f)%f
    const dx=x-i-.15-.7*hash(a,b,9),dy=y-j-.15-.7*hash(a,b,5),d=dx*dx+dy*dy
    if(d<near){second=near;near=d;tone=hash(a,b,3);nx=dx;ny=dy}
    else if(d<second)second=d
  }
  const rim=Math.sqrt(second)-Math.sqrt(near)
  return {rim,tone,light:unit(.34+rim*1.1-(nx+ny)*.32)}
}
function bake(name,size,shade,alpha=false){
  const png=new PNG({width:size,height:size})
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const [r,g,b,a=1]=shade(x/size,y/size,x,y),i=(x+y*size)*4
    png.data[i]=Math.round(unit(r)*255);png.data[i+1]=Math.round(unit(g)*255)
    png.data[i+2]=Math.round(unit(b)*255);png.data[i+3]=Math.round(unit(a)*255)
  }
  const bytes=PNG.sync.write(png,{colorType:alpha?6:2})
  writeFileSync(new URL(`../../src/gameplay/demolition/${name}.png`,import.meta.url),bytes)
  console.log(name,size,bytes.length)
}
bake('aggregate',1024,(u,v,x,y)=>{
  const grit=hash(x,y,31),spot=noise(u,v,128),fine=noise(u,v,256,3),weather=noise(u,v,8)
  const a=u+.0015*spot+.007*noise(u,v,32),b=v+.002*fine+.006*noise(v,u,32)
  const chip=rock(a,b,43),crack=rock(a,b,6)
  const grain=chip.tone>.67?(.47+.48*chip.light):(.66+.27*chip.tone+.08*chip.light)
  const split=unit((.012+.014*weather-crack.rim)*110)*unit((noise(u,v,7,6)-.28)*3)
  const l=(grain+.14*(spot-.5)+.16*(grit-.5)+.11*(fine-.5)+.13*(weather-.5))*(1-.76*split)
  return [l+.026*weather,l,l-.031*chip.tone]
})
bake('broken-brick',1024,(u,v,x,y)=>{
  const dirt=noise(u,v,12,6),rough=noise(u,v,128,3),sand=hash(x,y,44),chips=noise(u,v,47)
  const ry=v*18+(rough-.5)*.075+(chips-.5)*.1,j=Math.floor(ry),rx=u*7+j*.5+(rough-.5)*.038,i=Math.floor(rx)
  const edge=Math.min((.5-Math.abs(rx-i-.5))*2.57,.5-Math.abs(ry-j-.5))
  const clay=hash((i+70)%7,(j+18)%18,4),raw=unit((.06-edge+.04*(rough-.5))*73)
  const fissure=rock(u+.018*chips+.003*rough,v+.016*noise(v,u,28,7),4)
  const t=(.88+.18*clay+.13*(rough-.5)+.21*(sand-.5))*(.75+.3*dirt)
  const breakage=unit((.017-fissure.rim)*100)*unit((dirt-.24)*3)
  const q=t*(1-.87*breakage),m=raw*.87
  return [q*mix(.83,.72,m),q*mix(.35+clay*.09,.65,m),q*mix(.247+clay*.08,.55,m)]
})
bake('blast-cloud',768,(u,v)=>{
  const x=u*2-1,y=v*2-1,r=Math.hypot(x,y),a=Math.atan2(y,x)
  if(r>.99)return [0,0,0,0]
  const bend=noise(u,v,7)*.14,detail=noise(u,v,55)+.45*noise(u,v,127)+.21*noise(u,v,255)
  const fold=noise(u+bend,v-bend,12,51)*.5+noise(u,v,25)*.26+detail*.16
  const t=unit((.5-r)*1.31+1.66*fold-.12),rim=.58+.19*fold+.047*Math.sin(9*a+3*fold)
  const alpha=unit((rim-r)*8+fold-.39)*unit((1-r)*7)
  return [unit(.12+1.4*t),unit(.077+1.1*t*t),.06+.88*t**5,alpha]
},true)
