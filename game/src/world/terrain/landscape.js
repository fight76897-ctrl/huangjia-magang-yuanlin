import {rand,pick} from '../../shared/utils/draw.js'
import {gateway,tower,nearPath,wet,lanes,clearVista} from '../map/layout.js'
import {lakeRailings} from '../water/lake-railings.js'
import {guardPosts} from '../../actors/npc/patrol.js'
export {foliage} from '../vegetation/foliage-trees.js'

const pi=Math.PI

function bench(k,x,z,yaw){
  k.scenery?.('bench')
  const c=Math.cos(yaw),s=Math.sin(yaw),rot=[0,yaw,0]
  function bar(color,u,y,v,w,h,d){k.box(color,x+c*u+s*v,y,z-s*u+c*v,w,h,d,rot)}
  for(let i=0;i<5;i++)bar(0xa45e36,0,.51,i*.113-.24,2.19,.069,.097)
  k.bench(x,.5445,z,2.19,pi-yaw)
  for(let i=0;i<3;i++)bar(0xad6638,0,.72+i*.146,-.27,2.19,.119,.066)
  for(const u of [-.84,.84]){
    bar(0x354a48,u,.5,-.27,.082,1.06,.087);bar(0x354a48,u,.25,.18,.082,.5,.093)
    bar(0x354a48,u,.43,0,.09,.07,.57)
  }
  k.wall(x,z,2.19*Math.abs(c)+.52*Math.abs(s),2.19*Math.abs(s)+.52*Math.abs(c),1.02)
  k.scenery?.(null)
}

function fingerpost(k,x,z,names,yaw=0){
  k.scenery?.('sign')
  k.register?.('sign',x,z,.29,.29)
  k.cyl(0x30423e,x,1.88,z,.079,3.76);k.cyl(0x9b8a69,x,.33,z,.162,.66)
  k.orb(0xc49b57,x,3.85,z,.144,.17,.144);k.wall(x,z,.28,.28,3.85)
  for(let i=0;i<names.length;i++){
    const h=3.41-i*.52,c=Math.cos(yaw),s=Math.sin(yaw)
    k.box(0x433631,x,h,z,2.67,.48,.12,[0,yaw,0])
    k.wall(x,z,2.67,.12,.48,h-.24,yaw)
    for(const side of [-1,1]){
      const name=side===1?names[i]:names[i].replace(/[←→↑↓]/g,a=>({'←':'→','→':'←','↑':'↓','↓':'↑'})[a])
      k.sign(name,x+side*s*.091,h,z+side*c*.091,2.61,.448,yaw+(side<0?pi:0))
    }
  }
  k.scenery?.(null)
}

const hedgeGreens=[0x486e3b,0x567e38,0x447644,0x37643c]
const azaleas=[0xf26f8a,0xcf3860,0xffb3b0,0xe4426c]
const bedding=[0xffc533,0xfc7656,0xfff2d3,0xed4562,0xffbab5]
export function shrub(k,beds,x,y,z,flowers,raised=false){
  const tone=pick(hedgeGreens),a=rand()*pi,petals=[]
  k.blob(tone,x,y,z,raised?.62:.55,raised?.37:.31,.58,[0,a,.13])
  if(flowers)for(let j=0;j<(raised?4:6);j++){
    const dx=rand()-.5,color=pick(raised?bedding:azaleas),dz=rand()-.5
    const height=(raised?.34:.27)+rand()*.11,yaw=rand()*pi*2
    petals.push({dx,dz,color,height,yaw,size:(raised?.155:.12)+rand()*.07})
  }
  beds.push({x,y,z,a,petals})
}

function hedge(k,beds,x,z,w,d,h,flowers){
  const prop=k.scenery?.('hedge')
  k.box(0x335635,x,h*.34,z,w*.76,h*.71,d*.96)
  k.wall(x,z,w,d,h)
  const n=Math.ceil(Math.max(w,d)*1.7)
  for(let i=0;i<n;i++){
    const t=(i+.5)/n-.5,dx=w>d?t*w:0,dz=w>d?0:t*d
    shrub(k,beds,x+dx,h*.86,z+dz,flowers)
    beds.at(-1).prop=prop
    beds.at(-1).hedge={height:h,width:Math.min(w,d),axis:w>d?Math.PI/2:0}
  }
  k.scenery?.(null)
}

export function gardens(k,tree,beds=[]){
  const stone=0xc4c0ad
  for(const s of [-1,1]){
    for(let j=0;j<8;j++){
      const z=-57-j*22
      hedge(k,beds,16.7*s+gateway.x*(238+z)/200,j===0?-68:z,.93,j===0?4:16,.61,j%3===1)
      if(j>0&&j%2===0)bench(k,14.5*s,z+4,-s*pi/2)
    }
    for(let j=0;j<4;j++){
      const z=-320-j*14
      if(j!==2)hedge(k,beds,s<0?-40:47,z,1.23,10,.66,true)
      // Keep the crossing clear of trunks and the flared root collars.
      tree(s<0?-43:50,j===2?-356:z,7.4+rand(),false)
    }
    for(let j=0;j<5;j++){
      const z=-426-j*16
      if(j!==2)hedge(k,beds,s*(j<2?30:26),[-424,-446,0,-489,-499][j],1.22,j===4?11:8,.79,true)
      const offset=j<2?32:j%2?21:s===1&&j<4?28:30
      tree(s*offset,z+2,6.1+rand()*2,j%2===0)
      if(j%2)bench(k,s*40,j===1?-439:-482,-s*pi/2)
    }
  }
  for(let i=0;i<9;i++){
    const a=i*.42+.4,x=tower[0]+21*Math.cos(a),z=tower[1]+23*Math.sin(a)
    if(wet(x,z)||clearVista(x,z)||lanes.some(l=>nearPath(l,x,z,2)))continue
    tree(x,z,7.9+rand()*.96,'gold')
  }
  lakeRailings(k,stone)
  guardPosts(k)
  wayfinding(k)
}

function wayfinding(k){
  for(const [x,z,names,yaw] of [[10,-30,['南方大道 ↑','珠江大道 ↔']],[-9,-230,['秋实堂 ←','春华堂 →','行政楼 ↑']],
    [8,-303,['行政楼 ↑','虹桥 →']], [30,-458,['图书馆 ↑','紫荆坛 ↓']], [65.9,-358,['虹桥 →','行政楼 ←']],
    [119.2,-370.1,['牡丹亭 →','虹桥 ↑']], [205,-530,['图书馆 ←','生活区 →'],pi], [393,-321,['综合馆 ↓','陶然轩 ↑']]])fingerpost(k,x,z,names,yaw)
  for(const z of [-37,-238,-308])for(let j=-5;j<=5;j++)k.box(0xe9e1cf,j*1.01,.006,z,.58,.012,8.5,null,false)
}
