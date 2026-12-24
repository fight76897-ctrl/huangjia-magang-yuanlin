// Rules without a renderer: ball flight, scoring, street ball, slang, taunts,
// couples, orienteering plans and the palettes of the rooms.
import assert from 'node:assert/strict'
import {sports,aim,advance,foresee,inside,scoreboard} from '../../src/gameplay/sports/court/ball-flight.js'
import {contest,guardSpot,separate,shotError,worth,zone,ideal} from '../../src/gameplay/sports/court/street-rules.js'
import {challenge,jargon,titleOf} from '../../src/narrative/events/jargon.js'
import {jab,raceTaunt,taunt} from '../../src/narrative/events/taunts.js'

// A shot aimed at a spot lands there and clears the net, for every sport.
for(const [kind,from,goals,time] of [['badminton',{x:.4,y:2.3,z:4},[[1.6,-5.2],[-1.8,-4.4],[.2,-1.6]],1.4],['table',{x:.2,y:1.02,z:1.7},[[.5,-1.0],[-.5,-.8]],.5],['tennis',{x:1,y:1.1,z:11.5},[[3,-9],[-3,-10.5],[0,-7]],1.15]]){
  const s=sports[kind]
  for(const [x,z] of goals){
    const v=aim(s,from,{x,z},time,{spin:kind==='badminton'?0:3,margin:.1}),b={...from,vx:v.x,vy:v.y,vz:v.z,spin:v.spin}
    const {landing}=foresee(s,b)
    assert(landing,kind+' never lands');assert(Math.hypot(landing.x-x,landing.z-z)<.22,`${kind} lands ${landing.x.toFixed(2)},${landing.z.toFixed(2)} for ${x},${z}`)
    assert(v.clear>s.net,kind+' hits the net');assert(inside(s,landing),kind+' out of court')
  }
}
// Too low a ball stops at the net.
{const s=sports.tennis,b={x:0,y:.6,z:.3,vx:0,vy:0,vz:-14,spin:0};let event;for(let i=0;i<60&&!event;i++)event=advance(s,b);assert.equal(event,'net')}
{const t=scoreboard('tennis');for(let i=0;i<3;i++){t.add(0);t.add(1)}assert.deepEqual(t.text(),['40','40']);t.add(0);assert.deepEqual(t.text(),['AD','40']);t.add(1);t.add(1);t.add(1);assert.deepEqual(t.games,[0,1]);let winner=null;for(let i=0;i<4;i++)winner=t.add(1);assert.equal(winner,1)}
{const b=scoreboard('badminton');for(let i=0;i<6;i++){b.add(0);b.add(1)}assert.equal(b.add(0),null);assert.equal(b.add(0),0)}

const rim=12.425,me={x:7,z:0}
assert.equal(worth({x:5,z:0},rim),3);assert.equal(worth({x:8,z:0},rim),2)
assert.equal(contest(me,{x:3,z:0},rim,0),0);assert(contest(me,{x:7.8,z:0},rim,.4)>.8);assert(contest(me,{x:7.8,z:0},rim,.4)>contest(me,{x:6.2,z:0},rim,.4))
assert.equal(shotError(ideal,5,0,0),0);assert(shotError(ideal+.2,5,0,0)>.12);assert(shotError(ideal-.2,5,0,0)<-.12)
{const [a,b]=zone(5,0),[c,d]=zone(5,.9);assert(b-a>d-c)}
{const p=guardSpot({x:7,z:2},rim,1.2);assert(p.x>7&&p.z<2)}
{const a={x:0,z:0},b={x:.2,z:0};separate(a,b);assert(Math.hypot(a.x-b.x,a.z-b.z)>.659)}

assert.equal(jargon.length,20)
for(let i=0;i<20;i++){const q=challenge(i);assert.equal(q.answers.filter(a=>a.right).length,1);assert.equal(q.answers.length,3);assert(q.after)}
assert.equal(titleOf(20),'马岗老油条')
for(const kind of ['clubDance','clubBattle','clubBasket','clubBadminton','badmintonRally','clubTable','clubTennis','clubTrail','clubDragon','clubSwim','water']){
  assert.equal(new Set([1,2,3,4].map(n=>taunt(kind,n))).size,4,kind+' repeats itself')
}
for(const kind of ['clubBasket','clubBadminton','clubTable','clubTennis','grudge'])assert(jab(kind,7))
for(const name of ['阿杰','方晓彤','周予安','黄子轩','陈宇航','苏晴','车队阿凯','小林','罗师兄','夜跑阿飞'])assert(raceTaunt(name,1),name)
console.log('Court, slang and taunt rules hold')
