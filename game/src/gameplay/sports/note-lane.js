import './note-lane.css'

// The calls to come slide in from the right. Strike as one crosses the ring,
// which sits this far along the lane.
const ring=14

export function noteLane(parent,{span=2.4,before=null}={}){
  const lane=document.createElement('div'),target=document.createElement('i')
  lane.className='note-lane';lane.setAttribute('aria-hidden','true')
  lane.append(target);parent.insertBefore(lane,before)
  const shown=new Map()
  let pulsed=null
  return {
    element:lane,
    // Each note is {id, at, text, tone, state}; `at` is on the same clock as now.
    draw(now,notes){
      for(const note of notes){
        const ahead=(note.at-now)/span
        let dot=shown.get(note.id)
        if(ahead<-.14||ahead>1){
          if(dot){dot.remove();shown.delete(note.id)}
          continue
        }
        if(!dot){
          dot=document.createElement('b');dot.textContent=note.text;dot.dataset.tone=note.tone??''
          lane.append(dot);shown.set(note.id,dot)
        }
        const state=note.state??''
        if(dot.dataset.state!==state)dot.dataset.state=state
        dot.style.left=ring+ahead*(100-ring)+'%'
      }
      const due=notes.findLast(note=>note.at<=now)?.id??null
      if(due!==pulsed){
        pulsed=due
        if(due!==null)target.animate?.([{scale:1.3},{scale:1}],{duration:190,easing:'ease-out'})
      }
    },
    clear(){for(const dot of shown.values())dot.remove();shown.clear();pulsed=null},
    dispose(){lane.remove()}
  }
}
