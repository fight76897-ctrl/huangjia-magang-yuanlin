// A palette for every room, so that two doors on one corridor do not open into
// the same place. The choice depends on building, floor and room name only and
// therefore never changes between visits.
import {paint} from '../../shared/utils/draw.js'

// plaster, lower wall, joinery, chairs and boards, floor pattern and its colours
const themes=[
  {name:'mint',plaster:0xeef4ef,dado:0xc6dfd3,trim:0x2f7d6b,accent:0x2f7d6b,floor:'terrazzo',tones:['#e6e6de','#8fb3a4','#c99b7a','#6c7f7a']},
  {name:'peach',plaster:0xf8ece2,dado:0xf0c9ae,trim:0xb5563a,accent:0xc4623f,floor:'herring',tones:['#d9a873','#cf9a63','#e2b682']},
  {name:'sky',plaster:0xeaf2f7,dado:0xb7d3e6,trim:0x2f6690,accent:0x3a78a8,floor:'vinyl',tones:['#c9d6de','#bccbd5']},
  {name:'butter',plaster:0xf9f3dd,dado:0xeed58c,trim:0x9a6f1c,accent:0xc08a24,floor:'checker',tones:['#efe7d2','#d8b98a']},
  {name:'lilac',plaster:0xf1ecf6,dado:0xd2c2e6,trim:0x6b4f9a,accent:0x7d5fb0,floor:'plank',tones:['#d9c3a2','#cdb591','#e2cfb0']},
  {name:'brick',plaster:0xf3ece6,dado:0xb8694d,trim:0x7d3a26,accent:0x33454f,floor:'concrete',tones:['#bdb8b0','#aaa59d']},
  {name:'forest',plaster:0xedf0e7,dado:0x61836a,trim:0x2f4f38,accent:0x9a6a3a,floor:'plank',tones:['#8d6243','#7f573b','#996d4c']},
  {name:'rose',plaster:0xf9eeee,dado:0xe7b9bf,trim:0xa34a5e,accent:0xb9566c,floor:'hex',tones:['#ece3e0','#dcc9c8','#c9b2b3']},
  {name:'navy',plaster:0xeff1f3,dado:0x43597a,trim:0x22364f,accent:0xb98a3a,floor:'herring',tones:['#8a5f42','#7c543a','#96694a']},
  {name:'sand',plaster:0xf5f0e5,dado:0xd8c6a2,trim:0x7b6239,accent:0x4b7f7a,floor:'terrazzo',tones:['#ebe4d6','#b98d5e','#7d8d86','#d8b48b']},
  {name:'sea',plaster:0xebf4f4,dado:0x8fc3c4,trim:0x1f6a6e,accent:0xe07a4a,floor:'checker',tones:['#e9efec','#9fc3c1']},
  {name:'graphite',plaster:0xf0efed,dado:0x5a5f66,trim:0x2f343a,accent:0xd9a93a,floor:'vinyl',tones:['#a8abad','#9a9ea1']}
]
const clean=[0,2,7,10],warm=[1,3,5,9],calm=[4,6,8,0]
export function themeOf(site,room,floor,{library,court,bath,shop,commercial,roomType}={}){
  if(library||court||bath||shop||commercial||roomType==='tower')return null
  let h=2166136261
  for(const c of `${site.id}/${floor}/${room}`)h=Math.imul(h^c.charCodeAt(0),16777619)
  h=(h^h>>>13)>>>0
  const pick=site.type==='lab'||site.type==='clinic'?clean:site.type==='food'||site.type==='shop'?warm:/自习|阅览|讨论|研讨|咨询/.test(room)?calm:themes.map((t,i)=>i)
  return themes[pick[h%pick.length]]
}
// Furniture is drawn with one green. Swap it, and leave everything else alone.
const greens=[0x276561,0x266862,0x914e38,0x994f3c]
export function tinted(k,theme){
  if(!theme)return k
  for(const name of ['box','cyl','orb']){const draw=k[name];k[name]=(color,...rest)=>draw(greens.includes(color)?theme.accent:color===0x803d2d?theme.trim:color,...rest)}
  return k
}
export function floorMap({floor,tones}){
  const S=512
  const map=paint(S,S,c=>{
    const fill=(color,...r)=>{c.fillStyle=color;c.fillRect(...r)},rand=i=>{const x=Math.sin(i*91.7)*43758.5;return x-Math.floor(x)}
    fill(tones[0],0,0,S,S)
    if(floor==='checker'){for(let j=0;j<4;j++)for(let i=0;i<4;i++){fill(tones[(i+j)%2],i*128,j*128,127,127)}}
    else if(floor==='plank'){
      fill('#00000055',0,0,S,S)
      for(let j=0;j<8;j++)for(let i=-1;i<2;i++){const x=i*340+(j%3)*113,t=tones[Math.floor(rand(i*7+j*13)*tones.length)];fill(t,x,j*64,338,62);for(let l=0;l<5;l++)fill('#4a2d1420',x+20+l*30,j*64+9+l*10,190,1.2)}
    }else if(floor==='herring'){
      fill('#00000044',0,0,S,S);c.save();c.translate(0,0)
      // Pairs of blocks laid at right angles; the pattern closes at the edges.
      const u=32,l=4
      for(let y=-l;y<S/u+l;y++)for(let x=-l;x<S/u+l;x++){const k=((x-y)%(2*l)+2*l)%(2*l);if(k===0)fill(tones[Math.floor(rand((x+64)%16*17+(y+64)%16*5)*tones.length)],x*u+1,y*u+1,l*u-2,u-2);if(k===l+l-1)fill(tones[Math.floor(rand((x+64)%16*11+(y+64)%16*23+3)*tones.length)],x*u+1,y*u+1,u-2,l*u-2)}
      c.restore()
    }else if(floor==='hex'){
      const r=42.67,h=r*Math.sqrt(3)/2*1.1547
      fill('#b7a7a4',0,0,S,S)
      for(let j=-1;j<8;j++)for(let i=-1;i<9;i++){const x=i*S/8+(j%2?S/16:0),y=j*S/7+20;c.fillStyle=tones[Math.floor(rand(((i+8)%8)*5+((j+7)%7)*13)*tones.length)];c.beginPath();for(let k=0;k<6;k++){const a=Math.PI/6+k*Math.PI/3;c[k?'lineTo':'moveTo'](x+Math.cos(a)*35,y+Math.sin(a)*40)}c.closePath();c.fill()}
    }else if(floor==='terrazzo'){
      for(let i=0;i<900;i++){const x=rand(i)*S,y=rand(i+.5)*S,r=1.5+rand(i+.25)*6;c.fillStyle=tones[1+i%(tones.length-1)]+(i%3?'99':'d0');c.beginPath();for(let k=0;k<5;k++){const a=k*1.2566+rand(i+k);c[k?'lineTo':'moveTo'](x+Math.cos(a)*r*(.6+rand(i*k+1)*.6),y+Math.sin(a)*r)}c.fill()}
      for(const v of [0,256]){fill('#8a7a5a88',v,0,3,S);fill('#8a7a5a88',0,v,S,3)}
    }else if(floor==='concrete'){for(let i=0;i<260;i++){c.fillStyle=i%2?tones[1]+'26':'#ffffff14';c.beginPath();c.ellipse(rand(i)*S,rand(i+.3)*S,30+rand(i+.6)*90,14+rand(i+.9)*40,rand(i+.1)*3,0,7);c.fill()}fill('#77726a66',0,0,S,2);fill('#77726a66',0,0,2,S)}
    else{for(let j=0;j<2;j++)for(let i=0;i<2;i++)fill(tones[(i+j)%2],i*256,j*256,255,255);for(let i=0;i<1500;i++)fill(i%2?'#ffffff2a':'#00000014',rand(i)*S,rand(i+.5)*S,3+rand(i+.2)*9,1.3)}
    for(let i=0;i<2600;i++){c.fillStyle=i%2?'#2a1a0a0a':'#ffffff14';c.fillRect((i*773)%S,(i*i*31+i*7)%509,1.6,1.6)}
  })
  return {map,size:floor==='checker'?2.4:floor==='herring'?2.6:floor==='hex'?1.9:floor==='concrete'?4.2:3,rough:floor==='concrete'?.86:floor==='vinyl'||floor==='terrazzo'?.5:.66,wood:floor==='plank'||floor==='herring'}
}
