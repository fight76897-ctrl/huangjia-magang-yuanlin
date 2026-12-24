// Flight, bounce and aiming for shuttle, table tennis and tennis balls. Pure
// numbers in court coordinates: x across, y up, z along, the net at z = 0.
export const sports={
  badminton:{half:[2.59,6.7],net:1.55,post:3.05,radius:.03,drag:.212,floor:.02,spin:0},
  table:{half:[.7625,1.37],net:.9125,post:.83,radius:.02,drag:.12,floor:0,top:.76,bounce:.88,grip:.94},
  tennis:{half:[4.115,11.885],net:.96,post:6.4,radius:.034,drag:.02,floor:0,bounce:.75,grip:.72}
}
export const gravity=9.81
const step=1/240

// Moves b={x,y,z,vx,vy,vz,spin} by one short step. Returns 'net', 'table', 'ground' or null.
export function advance(s,b,h=step){
  const speed=Math.hypot(b.vx,b.vy,b.vz),k=s.drag*speed
  b.vx-=k*b.vx*h;b.vz-=k*b.vz*h;b.vy-=(gravity+k*b.vy+(b.spin||0)*Math.min(1,speed/9))*h
  const z=b.z,y=b.y
  b.x+=b.vx*h;b.y+=b.vy*h;b.z+=b.vz*h
  if(z*b.z<=0&&z!==b.z&&!(b.held)){
    const u=z/(z-b.z),at=y+(b.y-y)*u
    if(at<s.net-s.radius*.4&&at>(s.top??0)-.02&&Math.abs(b.x)<s.post){
      // The tape stops it. What is left drops on the side it came from.
      b.z=Math.sign(z||-b.vz)*(s.radius+.02);b.vz*=-.10;b.vx*=.25;b.vy*=.3
      return 'net'
    }
  }
  if(s.top&&b.vy<0&&y-s.radius>=s.top-.001&&b.y-s.radius<=s.top&&Math.abs(b.x)<=s.half[0]+.012&&Math.abs(b.z)<=s.half[1]+.012){
    b.y=s.top+s.radius;b.vy*=-s.bounce;b.vx*=s.grip;b.vz*=s.grip*(1+.012*(b.spin||0));b.spin=(b.spin||0)*.5
    return 'table'
  }
  if(b.y-s.radius<=s.floor&&b.vy<0){
    b.y=s.floor+s.radius
    if(!s.bounce){b.vx=b.vy=b.vz=0;return 'ground'}
    b.vy*=-(s.top?.6:s.bounce);b.vx*=s.grip;b.vz*=s.grip*(1+.014*(b.spin||0));b.spin=(b.spin||0)*.35
    return 'ground'
  }
  return null
}

// First landing of a ball that leaves with v, and its height over the net.
function land(s,from,v,spin,level,first){
  const b={...from,vx:v.x,vy:v.y,vz:v.z,spin,held:true}
  let t=0,clear=Infinity,own=first
  for(;t<4;t+=step){
    const z=b.z,y=b.y
    const event=advance(s,b)
    if(z*b.z<0){const u=z/(z-b.z);clear=y+(b.y-y)*u}
    if(event==='table'||event==='ground'){
      if(own){own=false;continue}
      return {x:b.x,z:b.z,t,clear,event}
    }
    if(b.vy<0&&b.y<=level&&!own)return {x:b.x,z:b.z,t,clear,event}
  }
  return {x:b.x,z:b.z,t,clear}
}
// Velocity that carries the ball from one point to another in about `time`
// seconds and over the net. `drop` serves onto the own half of a table first.
export function aim(s,from,to,time,{spin=0,margin=.12,drop=false}={}){
  const level=(s.top??s.floor)+s.radius,g=gravity+spin
  const v={x:(to.x-from.x)/time,z:(to.z-from.z)/time,y:drop?-1.35:(level-from.y+.5*g*time*time)/time}
  let hit
  for(let tries=0;tries<14;tries++){
    for(let i=0;i<9;i++){
      hit=land(s,from,v,spin,level,drop)
      const ex=to.x-hit.x,ez=to.z-hit.z
      if(Math.hypot(ex,ez)<.015)break
      const span=Math.max(.12,hit.t)
      // Fast flights lose much of any extra speed, so correct by ratio first.
      const reach=hit.z-from.z,want=to.z-from.z
      if(Math.abs(reach)>.3&&reach*want>0)v.z*=Math.max(.6,Math.min(1.7,want/reach));else v.z+=ez/span
      v.x+=ex/span*.9
    }
    if(hit.clear>=s.net+margin-.001)break
    v.y+=drop?.25:Math.max(.12,(s.net+margin-hit.clear)*1.6)
  }
  return {x:v.x,y:v.y,z:v.z,spin,time:hit.t,clear:hit.clear}
}
// Path of a ball already in the air, sampled for players who want to meet it.
export function foresee(s,ball,seconds=3.2){
  const b={...ball},path=[{t:0,x:b.x,y:b.y,z:b.z,bounces:0}]
  let bounces=0,landing=null
  for(let t=step,i=1;t<seconds;t+=step,i++){
    const event=advance(s,b)
    if(event==='table'&&b.drop){b.drop=false;continue}
    if(event==='table'||event==='ground'){bounces++;landing??={x:b.x,z:b.z,t,event};if(event==='ground'&&(s.top||!s.bounce)||bounces>1){path.push({t,x:b.x,y:b.y,z:b.z,bounces});break}}
    if(event==='net')break
    if(i%4===0)path.push({t,x:b.x,y:b.y,z:b.z,bounces})
  }
  return {path,landing}
}
export const inside=(s,p,slack=.03)=>Math.abs(p.x)<=s.half[0]+slack&&Math.abs(p.z)<=s.half[1]+slack

// Points of a match. Tennis counts games, the others count to seven.
export function scoreboard(kind){
  const points=[0,0],games=[0,0],names=['0','15','30','40']
  const tennis=kind==='tennis'
  return {points,games,server:0,
    // Winner of the match, or null
    add(side){
      points[side]++
      const other=1-side
      if(!tennis){
        const total=points[0]+points[1]
        if(points[side]>=7&&points[side]-points[other]>=2||points[side]>=10)return side
        this.server=kind==='table'?(total>=12?total:Math.floor(total/2))%2:side
        return null
      }
      if(points[side]>=4&&points[side]-points[other]>=2){
        games[side]++;points[0]=points[1]=0;this.server=(games[0]+games[1])%2
        if(games[side]>=2)return side
      }
      return null
    },
    text(){
      if(!tennis)return points.map(String)
      if(points[0]>=3&&points[1]>=3){
        const d=points[0]-points[1]
        return d===0?['40','40']:d>0?['AD','40']:['40','AD']
      }
      return points.map(p=>names[Math.min(3,p)])
    }}
}
