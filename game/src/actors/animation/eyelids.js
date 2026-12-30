import {Vector3} from 'three'

// Blink and Down are additive deltas on the same narrow eyelid folds. Preserve
// their signed areas in bind space before the player and NPCs share the geometry.
export function prepareEyelids(scene){
  for(const sex of ['M','F'])fit(scene.getObjectByName('Face'+sex))
}

function fit(mesh){
  const {index,attributes:{position},morphAttributes}=mesh.geometry
  const delta=name=>morphAttributes.position[mesh.morphTargetDictionary[name]]
  const blink=delta('Blink'),down=delta('Down'),brow=delta('Brow')
  const moving=i=>blink.getY(i)||blink.getZ(i)||down.getY(i)||down.getZ(i)
  const vertices=new Map(),patch=[]
  function vertex(i){
    if(!vertices.has(i)){
      const read=a=>new Vector3().fromBufferAttribute(a,i)
      vertices.set(i,{i,base:read(position),blink:read(blink),down:read(down),brow:read(brow),
        mobile:!!moving(i),point:new Vector3(),gradient:new Vector3()})
    }
    return vertices.get(i)
  }
  const ab=new Vector3(),ac=new Vector3(),cross=new Vector3()
  for(let k=0;k<index.count;k+=3){
    const i=index.getX(k),j=index.getX(k+1),l=index.getX(k+2)
    if(!moving(i)&&!moving(j)&&!moving(l))continue
    const a=vertex(i),b=vertex(j),c=vertex(l)
    const n=new Vector3().crossVectors(ab.subVectors(b.base,a.base),ac.subVectors(c.base,a.base))
    patch.push({a,b,c,n,area2:n.lengthSq()})
  }

  // Project the area constraint onto just the two lid targets. Their weights
  // are the chain-rule factors; Brow, neutral vertices and all bones stay fixed.
  function project({a,b,c,n,area2},close,read,raise){
    for(const v of [a,b,c])v.point.copy(v.base).addScaledVector(v.blink,close).addScaledVector(v.down,read).addScaledVector(v.brow,raise)
    ab.subVectors(b.point,a.point);ac.subVectors(c.point,a.point)
    const signed=cross.crossVectors(ab,ac).dot(n)
    if(signed>=.08*area2)return false
    b.gradient.crossVectors(ac,n);c.gradient.crossVectors(n,ab)
    a.gradient.addVectors(b.gradient,c.gradient).negate()
    let norm=0
    for(const v of [a,b,c])if(v.mobile)norm+=v.gradient.lengthSq()
    if(!norm)throw Error('Degenerate eyelid on '+mesh.name)
    // Leave a small margin for neighbouring constraints sharing these vertices.
    const step=(.12*area2-signed)/(norm*(close*close+read*read))
    for(const v of [a,b,c])if(v.mobile){
      v.blink.addScaledVector(v.gradient,close*step)
      v.down.addScaledVector(v.gradient,read*step)
    }
    return true
  }

  // Idle brow peaks at .06; the NPC reading weight .72 also covers the player's .6.
  const poses=[[1,0,0],[1,.72,0],[0,.72,0],[1,0,.06],[1,.72,.06],[0,.72,.06],[.5,0,0],[.5,.72,0]]
  for(let pass=0;pass<32;pass++){
    let changed=false
    for(const tri of patch)for(const [b,d,r] of poses)if(project(tri,b,d,r))changed=true
    if(!changed)break
  }
  for(const v of vertices.values())if(v.mobile){
    blink.setXYZ(v.i,v.blink.x,v.blink.y,v.blink.z)
    down.setXYZ(v.i,v.down.x,v.down.y,v.down.z)
  }
}
