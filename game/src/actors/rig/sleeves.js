import {MathUtils} from 'three'

// Vertices on an open edge of a mesh. Seams split vertices, so compare places.
function openRim(mesh){
  const p=mesh.geometry.attributes.position,ix=mesh.geometry.index.array,edges=new Map()
  const keys=Array.from({length:p.count},(_,i)=>[p.getX(i),p.getY(i),p.getZ(i)].map(v=>Math.round(v*1e4)).join('/'))
  for(let i=0;i<ix.length;i+=3)for(let j=0;j<3;j++){
    const a=keys[ix[i+j]],b=keys[ix[i+(j+1)%3]],id=a<b?a+'|'+b:b+'|'+a
    edges.set(id,(edges.get(id)??0)+1)
  }
  const rim=new Set()
  for(const [id,count] of edges)if(count===1)for(const k of id.split('|'))rim.add(k)
  return Array.from({length:p.count},(_,i)=>i).filter(i=>rim.has(keys[i]))
}

// Bare arms end in an open, uneven rim. On one side it lay below the hem of a
// short sleeve, which left a jagged gap. Draw the rim up inside the sleeve.
// The cloth itself ends unevenly as well: bring its edge down behind the hem.
export function tuckArms(scene){
  for(const name of ['ArmsM','ArmsF']){
    const mesh=scene.getObjectByName(name)
    if(!mesh)continue
    const p=mesh.geometry.attributes.position
    for(const i of openRim(mesh)){
      const y=p.getY(i)
      if(y<1.1||y>1.285)continue
      const axis=Math.sign(p.getX(i))*.1875
      p.setXYZ(i,axis+(p.getX(i)-axis)*.9,1.285,p.getZ(i)*.9)
    }
    p.needsUpdate=true
  }
  for(const name of ['Student','Layer1','Layer4','Layer6'])for(const sex of ['M','F']){
    const mesh=scene.getObjectByName(name+sex)
    if(!mesh)continue
    const p=mesh.geometry.attributes.position,edge=openRim(mesh).filter(i=>Math.abs(p.getX(i))>.131&&p.getY(i)>1.1&&p.getY(i)<1.26)
    if(!edge.length)continue
    const hem=Math.min(...edge.map(i=>p.getY(i)))
    for(const i of edge)if(p.getY(i)<hem+.045)p.setY(i,hem)
    p.needsUpdate=true
  }
  for(const name of ['Layer2','Layer3','Layer5','Layer7','Layer8','Layer9'])for(const sex of ['M','F']){
    const mesh=scene.getObjectByName(name+sex)
    if(mesh)fitCuffs(mesh,name==='Layer5'?.16:.27)
  }
}

// Long sleeves were cut like pipes. Bend the wrist and one could look inside.
// Narrow them towards the wrist, and keep the cuffs out of the hem's way.
function fitCuffs(mesh,amount){
  const {position:p,skinIndex:si,skinWeight:sw}=mesh.geometry.attributes,find=n=>mesh.skeleton.bones.findIndex(b=>b.name===n)
  const {smoothstep}=MathUtils,lift=mesh.geometry.morphAttributes.position?.[mesh.morphTargetDictionary?.HipFlex]
  for(const side of [-1,1]){
    const k=side<0?'L':'R',fore=find(k+'Forearm'),axis=side*.1875
    for(let i=0;i<p.count;i++){
      const y=p.getY(i)
      if(p.getX(i)*side<.1||y>1.12)continue
      let slot=-1
      for(let j=0;j<4;j++){const w=sw.getComponent(i,j);if(w>.5&&si.getComponent(i,j)===fore)slot=j}
      if(slot<0)continue
      // In the bind pose the cuffs hang beside the hem. Sitting down lifts the hem
      // over the thighs and used to carry the cuffs off the wrists.
      if(lift)lift.setXYZ(i,0,0,0)
      const f=1-amount*(1-smoothstep(y,.87,1.0))
      p.setXYZ(i,axis+(p.getX(i)-axis)*f,y,p.getZ(i)*f)
    }
  }
  p.needsUpdate=true
  if(lift)lift.needsUpdate=true
}
