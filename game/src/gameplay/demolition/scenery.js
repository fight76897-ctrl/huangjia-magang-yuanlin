import * as T from 'three'

// Keep instanced, static scenery batched. A round edits just the hit slots
// and saves the corresponding matrices or wire-panel indices for reset.
export function scenery(scene,map,effects,garage,group){
  const items=new Map(),hidden=new Set(),undo=[],cars=[],broken=new Set(),targets=[],cells=new Map()
  map.collision.hiddenVehicles=hidden
  const zero=new T.Matrix4().makeScale(0,0,0),point=new T.Vector3(),box=new T.Box3(),matrix=new T.Matrix4()
  function add(id,item){
    if(!items.has(id))items.set(id,[])
    items.get(id).push(item)
  }
  scene.traverse(mesh=>{
    if(!mesh.isMesh)return
    const {prop,propIds,panels,propRanges}=mesh.userData
    if(prop)add(prop,{mesh})
    propIds?.forEach((id,index)=>add(id,{mesh,index}))
    panels?.forEach((id,panel)=>add(id,{mesh,panel}))
    propRanges?.forEach(({id,start,end})=>add(id,{mesh,start,end}))
  })
  // One spatial entry per object, not per screw or fence wire. Keep the
  // original collision faces for slender rails and individually rotated nets.
  for(const [id,parts] of items){
    const bounds=new T.Box3(),kind=id.split(':')[1]
    for(const {mesh,index,panel,start} of parts){
      if(panel!=null||start!=null)continue
      const g=mesh.geometry
      if(!g.boundingBox)g.computeBoundingBox()
      mesh.updateWorldMatrix(true,false)
      if(index!=null){mesh.getMatrixAt(index,matrix);matrix.premultiply(mesh.matrixWorld)}
      else matrix.copy(mesh.matrixWorld)
      bounds.union(box.copy(g.boundingBox).applyMatrix4(matrix))
    }
    if(bounds.isEmpty()||kind==='mast')continue
    const record={id,bounds},key=(Math.floor((bounds.min.x+bounds.max.x)/24)*4096+Math.floor((bounds.min.z+bounds.max.z)/24))
    if(!cells.has(key))cells.set(key,[])
    cells.get(key).push(record)
    if(['floodlight','parkingLamp','parkingSign','willow','wish','sapling','arch'].includes(kind)){
      const head=bounds.clone(),top={floodlight:1.62,parkingLamp:.54,parkingSign:1.5,arch:1.3}[kind]
      head.min.y=top?head.max.y-top:head.min.y+(head.max.y-head.min.y)*.51
      targets.push({id,bounds:head})
    }
    if(['boat','bollard','lifering','lamp','parkSign','bed','hedge'].includes(kind))targets.push(record)
  }
  for(const v of garage?.fleet.values()??[]){
    if(v.mode!=='car'||v.id==='panzer')continue
    const sin=Math.abs(Math.sin(v.yaw)),cos=Math.abs(Math.cos(v.yaw))
    const center=new T.Vector3(v.x,v.y+v.height*.43,v.z)
    const size=new T.Vector3(v.width*cos+v.length*sin,v.height*.9,v.width*sin+v.length*cos)
    cars.push({v,id:'car:'+v.id,center,bounds:new T.Box3().setFromCenterAndSize(center,size)})
  }
  const scrap=new T.BoxGeometry(),material=new T.MeshLambertMaterial({color:0x463d39})
  const remains=new T.InstancedMesh(scrap,material,Math.max(1,cars.length)*4)
  remains.count=0;remains.frustumCulled=false;group.add(remains)
  const dummy=new T.Object3D()
  function wreck(car){
    const {v}=car
    if(hidden.has(v.id))return
    hidden.add(v.id)
    for(let i=0;i<4;i++){
      const angle=v.yaw+i*.48,offset=i===0?0:i===1?.24:1.35
      dummy.position.set(v.x+Math.cos(angle)*offset,v.y+(i===0?.25:i===1?.66:.18),v.z+Math.sin(angle)*offset)
      dummy.rotation.set(i*.12,-v.yaw+i*.13,i*.1)
      if(!i)dummy.scale.set(v.width,.48,v.length*.91)
      else dummy.scale.set(i===1?1.3:.59,.25,i===1?1.7:1.1)
      dummy.updateMatrix();remains.setMatrixAt(remains.count++,dummy.matrix)
    }
    remains.instanceMatrix.needsUpdate=true
  }
  function contact(ray,hit){
    for(const {id,bounds,v} of targets){
      if((v?hidden.has(v.id):map.fallen.has(id))||!ray.intersectBox(bounds,point))continue
      const length=point.distanceTo(ray.origin)
      if(length>hit.length)continue
      hit.id=id;hit.hit=true;hit.land=false;hit.length=length;hit.point.copy(point)
    }
  }
  targets.push(...cars)
  function breakAt(id,p,pos){
    if(typeof id!=='string')return false
    if(id.startsWith('car:')){
      const car=cars.find(v=>v.id===id)
      if(!car||hidden.has(car.v.id))return false
      wreck(car);garage.maskCars(hidden,pos);return true
    }
    if(!items.has(id)||map.fallen.has(id))return false
    map.fallen.add(id);broken.add(id)
    for(const {mesh,index,panel,start,end} of items.get(id)){
      if(index!=null){
        const original=new T.Matrix4();mesh.getMatrixAt(index,original)
        const replace=m=>{mesh.setMatrixAt(index,m);mesh.instanceMatrix.needsUpdate=true}
        replace(zero);undo.push(()=>replace(original))
      }else if(panel!=null||start!=null){
        const a=mesh.geometry.index,offset=start??panel*6,limit=end??offset+6,original=a.array.slice(offset,limit)
        a.array.fill(0,offset,limit);a.needsUpdate=true
        undo.push(()=>{a.array.set(original,offset);a.needsUpdate=true})
      }else{
        const visible=mesh.visible;mesh.visible=false;undo.push(()=>{mesh.visible=visible})
      }
    }
    effects.fracture(p,.74)
    return true
  }
  function blast(p,power){
    const x=Math.floor(p.x/12),z=Math.floor(p.z/12),r=.85+.55*power
    let count=0
    for(let i=x-1;i<=x+1;i++)for(let j=z-1;j<=z+1;j++){
      const list=cells.get(i*4096+j)
      if(!list)continue
      for(const {id,bounds} of list){
        if(broken.has(id)||bounds.distanceToPoint(p)>r)continue
        if(breakAt(id,bounds.clampPoint(p,point))&&++count===6)return count
      }
    }
    return count
  }
  function burst(pos){
    const nearby=cars.filter(c=>!hidden.has(c.v.id)&&(pos.x-c.v.x)**2+(pos.z-c.v.z)**2<=65**2)
    for(const c of nearby)wreck(c)
    if(nearby.length)garage.maskCars(hidden,pos)
    return nearby.map(c=>c.center)
  }
  function reset(pos){
    for(const restore of undo)restore()
    for(const id of broken)map.fallen.delete(id)
    broken.clear();undo.length=0;remains.count=0
    if(hidden.size){hidden.clear();garage.maskCars(null,pos)}
  }
  function dispose(pos){reset(pos);delete map.collision.hiddenVehicles;remains.removeFromParent();remains.dispose();scrap.dispose();material.dispose()}
  return {items,contact,breakAt,blast,burst,reset,dispose,hidden,cars,broken}
}
