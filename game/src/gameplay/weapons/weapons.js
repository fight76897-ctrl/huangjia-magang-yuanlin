// What the player has in hand, chosen with the number keys as in GTA. Only
// fists exist so far: a weapon added later brings an id, a name and attack(),
// and takes one of the free slots with give().
import './weapons.css'

export function createWeapons({fists,slots=4}){
  const held=Array(slots).fill(null)
  held[0]={id:'fists',name:'拳头',attack:fists}
  let current=0,timer
  const bar=document.createElement('div')
  bar.id='weaponBar';bar.hidden=true;bar.setAttribute('role','status')
  document.querySelector('#game').append(bar)
  function show(picked){
    bar.replaceChildren(...held.map((weapon,i)=>{
      const cell=document.createElement('span'),key=document.createElement('kbd'),name=document.createElement('b')
      key.textContent=i+1;name.textContent=weapon?weapon.name:'空'
      cell.className=[i===current?'on':'',weapon?'':'empty',i===picked?'picked':''].filter(Boolean).join(' ')
      cell.append(key,name);return cell
    }))
    bar.hidden=false
    clearTimeout(timer);timer=setTimeout(()=>{bar.hidden=true},1800)
  }
  return {
    // An empty slot is shown but not taken: the hand keeps what it had.
    select(i){
      if(i<0||i>=slots)return false
      if(held[i])current=i
      show(i);return true
    },
    give(i,weapon){if(i>0&&i<slots)held[i]=weapon},
    attack:()=>held[current].attack(),
    get current(){return held[current]}
  }
}
