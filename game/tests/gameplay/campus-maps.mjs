import assert from 'node:assert/strict'
import {campusMaps,shootingMap,waterMap} from '../../src/gameplay/party/games/campus-maps.js'
import {spawnPool,teamSpawn} from '../../src/gameplay/party/games/rifle-rules.js'
import {walkable,wet,stadium,hong} from '../../src/world/map/layout.js'

assert.equal(waterMap().ends,hong.points)
assert.equal(shootingMap().id,'library')
assert.deepEqual(campusMaps.map(m=>m.id),['hong','library','tower','lake'])
const distance=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z)
for(const m of campusMaps){
  const pool=spawnPool(null,m.id)
  for(const p of pool){
    assert(walkable(p.x,p.z)&&!wet(p.x,p.z))
    assert(distance(p,stadium)>130)
    assert(m.ends.some(([x,z])=>Math.hypot(p.x-x,p.z-z)<32))
  }
  const locations=new Set()
  for(let seed=1;seed<=60;seed++){
    let v=seed
    const rng=()=>((v=Math.imul(v,1664525)+1013904223)>>>0)/4294967296
    const actors=[]
    for(let i=0;i<8;i++){
      const team=i%2,pos=teamSpawn(pool,m,team,actors,rng)
      assert(actors.every(a=>distance(pos,a.pos)>(a.data.team===team?5:12)),m.name+' stacked start')
      actors.push({pos,data:{team}})
    }
    for(const a of actors){
      const previous=a.pos,others=actors.filter(b=>b!==a)
      a.pos=teamSpawn(pool,m,a.data.team,others,rng,previous)
      const [x,z]=m.ends[a.data.team],[u,w]=m.ends[1-a.data.team]
      assert(Math.hypot(a.pos.x-x,a.pos.z-z)<Math.hypot(a.pos.x-u,a.pos.z-w),m.name+' wrong bank')
      assert(distance(a.pos,previous)>12&&others.every(b=>distance(a.pos,b.pos)>5),m.name+' unsafe return')
      locations.add(`${a.pos.x}:${a.pos.z}`)
    }
  }
  assert(locations.size>12);console.log(m.name,pool.length,'candidates, 480 starts and returns,',locations.size,'distinct respawns')
}
