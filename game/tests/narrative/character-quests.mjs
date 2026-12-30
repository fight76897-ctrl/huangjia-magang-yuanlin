import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readdirSync} from 'node:fs'
import {chains,validateChains,inHours} from '../../src/gameplay/quests/catalog.js'
import {profiles,stops} from '../../src/narrative/characters/named-profiles.js'
import {cards} from '../../src/gameplay/study/medical-cards.js'
import {dishes,kitchens} from '../../src/gameplay/missions/orders.js'
import {races} from '../../src/gameplay/missions/race.js'
import {colors} from '../../src/actors/wardrobe/character-look.js'
import {wraps} from '../../src/gameplay/missions/props.js'
import {ground,entrance} from '../../src/world/map/layout.js'
import {accessible,routeBetween} from '../../src/world/map/routes.js'

const refs={profiles,stops,cards,dishes,kitchens,races,colors,wraps}
test('six registered characters, three stages, six existing activities and exclusive rewards',()=>{
  const dir=new URL('../../src/narrative/quests/',import.meta.url)
  assert.deepEqual(readdirSync(dir).filter(f=>f.endsWith('.json')).sort(),chains.map(q=>q.id+'.json').sort())
  assert(validateChains(chains,refs))
  assert.equal(chains.flatMap(q=>q.episodes).length,18)
  for(const q of chains)assert.deepEqual(q.episodes.map(e=>e.requires.affinity),[0,40,80])
})
test('reject bad prerequisites, impossible references, duplicate ids, shop colours and premature rewards',()=>{
  for(const change of [q=>q.id='wang',q=>q.id='chen-yuhang',q=>q.id='lin-zhixia',q=>q.episodes.pop(),
    q=>q.episodes[0].steps[0].at='nowhere',q=>q.episodes[0].steps[1].question='unknown',
    q=>q.episodes[1].requires.affinity=39,q=>q.episodes[2].requires.level=21,q=>q.episodes[2].requires.hours=[3,3],
    q=>q.episodes[2].requires.hours=[2,3],q=>q.episodes[0].reward.gift=true,q=>q.episodes[2].reward.coins=NaN,
    q=>q.gift.color='#2F7DF0',q=>q.gift.color=chains[1].gift.color,q=>q.episodes[1].steps[0].kind='invented']){
    const data=structuredClone(chains);change(data[0]);assert.throws(()=>validateChains(data,refs))
  }
  assert.throws(()=>validateChains(chains.map((q,i)=>i===2?chains[0]:q),refs))
})
test('local game time windows include their first hour but not the closing hour',()=>{
  for(const [hour,want] of [[18.99,false],[19,true],[23.99,true],[0,true],[.99,true],[1,false],[9,false]])assert.equal(inHours(hour,[19,1]),want)
  for(const [hour,want] of [[5.99,false],[6,true],[20.99,true],[21,false]])assert.equal(inHours(hour,[6,21]),want)
})
test('mapped outdoor stops are on ground and connected; all delivery destinations have a route',()=>{
  for(const q of chains)for(const e of q.episodes)for(const s of e.steps){
    if(s.kind==='delivery'){
      assert(routeBetween(entrance(s.kitchen).point,entrance(s.site).point).length>1,s.recipient);continue
    }
    if(s.kind==='ball')continue
    const {x,z}=s.at==='bridgeHead'?{x:238.6,z:-344.1}:stops[s.at]
    assert(Number.isFinite(ground(x,z))&&accessible(x,z)&&routeBetween([6,25],[x,z]).length>1,s.at)
  }
})
