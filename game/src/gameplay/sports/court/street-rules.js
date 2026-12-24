// Numbers and decisions of the one-on-one that need no scene: shot quality,
// contests, where a defender should stand. Metres and seconds, the rim at (rim, 0).
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
export const target=11,shotClock=14,threeLine=6.75,ideal=.44,window=.045
export const court={left:.7,right:13.55,side:7.15}

export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
export const worth=(p,rim)=>Math.hypot(p.x-rim,p.z)>threeLine?3:2

// 0 when nobody is near, 1 with a hand in the face. Only a defender in front counts.
export function contest(shooter,defender,rim,jump){
  const d=distance(shooter,defender),x=(rim-shooter.x),z=-shooter.z,l=Math.hypot(x,z)||1
  const front=((defender.x-shooter.x)*x+(defender.z-shooter.z)*z)/(l*(d||1))
  return clamp((2.1-d)/1.35,0,1)*clamp(.35+.65*front,0,1)*(.42+.58*clamp(jump/.34,0,1))
}
// The good zone of the meter, as hold times.
export function zone(range,guard){
  const half=window*(1-.055*clamp(range-4,0,6))*(1-.45*guard)
  return [ideal-half,ideal+half]
}
// How far off the shot is. Below .05 it is clean, above .12 it hits iron.
export function shotError(held,range,guard,moving,luck=0){
  const [from,to]=zone(range,guard)
  const late=held>to?held-to:held<from?held-from:0
  // A hand in the face spoils some of the well-timed ones too.
  if(!late)return guard>.5?(.045+.10*guard)*luck:0
  return Math.sign(late)*(.055+Math.abs(late)*(.95+.09*clamp(range-3,0,6)))*(1+.5*guard)*(1+.35*moving)
}
// Between the ball and the basket, closer when the ball is near.
export function guardSpot(ball,rim,gap){
  const x=rim-ball.x,z=-ball.z,l=Math.hypot(x,z)||1,d=Math.min(gap,l*.6)
  return {x:ball.x+x/l*d,z:ball.z+z/l*d}
}
// Two bodies cannot share a place. The one with less right to it gives way.
export function separate(a,b,share=.5,gap=.66){
  let x=b.x-a.x,z=b.z-a.z,d=Math.hypot(x,z)
  if(d>=gap)return 0
  if(d<1e-4){x=1;z=0;d=1}
  const push=gap-Math.min(d,gap);x/=d;z/=d
  a.x-=x*push*share;a.z-=z*push*share;b.x+=x*push*(1-share);b.z+=z*push*(1-share)
  return push
}
export const keepIn=p=>{p.x=clamp(p.x,court.left,court.right);p.z=clamp(p.z,-court.side,court.side)}
