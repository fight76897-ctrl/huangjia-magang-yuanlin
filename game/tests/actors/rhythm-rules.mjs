// Run inside the full-game page after interactive checks. Do not touch the production save.
export function rhythmChecks(){
  const {state:s,world,scene,rhythm,ground,sites,roads,nearPath,garage,T,Capsule}=g
  const group=scene.getObjectByName('CampusRhythm'),cap=new Capsule(new T.Vector3(),new T.Vector3(),.335)
  const failures=[],controls=[],gates=[],assert=(ok,text)=>{if(!ok)failures.push(text)}
  const visible=()=>group.walkers.filter(p=>p.root.visible)
  const count=()=>visible().length
  const passable=(x,z)=>{
    const h=ground(x,z);cap.start.set(x,h+.346,z);cap.end.set(x,h+1.42,z)
    return !world.capsuleIntersect(cap)
  }
  const offers=()=>{const list=[];rhythm.offer((p,r,label)=>list.push(label));return list}
  let time=90
  const update=(props={},dt=.12)=>{Object.assign(s,props);time+=dt;rhythm.update(time,dt);return count()}
  const reset=(x,z,hour)=>{
    g.travel({x,z,yaw:0});update({hour,quality:2,weather:0,raining:false,quiet:false,crowdDensity:1,mode:'walk',paused:false,activity:null,crowdFocus:null})
  }
  const stands=[['sweets',449.5,-423.8,-1,17,21.5],['club',52.5,-267,1,9.5,19.5],['books',13,-492,1,9,18.5]]
  for(const [id,x,z,side,from,to] of stands){
    reset(x,z+side*1.62,from+.1)
    const rack=group.getObjectByName('Rhythm_'+id)
    assert(rack?.visible&&offers().length===1,id+' did not open')
    const clearance=[]
    for(let a=-1.5;a<=1.5;a+=.5)for(let b=-1;b<=1;b+=.5){
      if(!passable(x+a,z+b))clearance.push([a,b])
      if(roads.some(l=>!l.foot&&nearPath(l,x+a,z+b,.5)))failures.push(id+' road footprint')
    }
    assert(!clearance.length,id+' occupied '+JSON.stringify(clearance))
    const minDoor=Math.min(...sites.map(p=>Math.hypot(p.x-x,p.z-z)))
    const minVehicle=Math.min(...[...garage.fleet.values()].map(p=>Math.hypot(p.x-x,p.z-z)))
    assert(minDoor>5&&minVehicle>3,id+' door or vehicle')
    const normal=count(),low=update({quality:0}),busy=update({quality:3,crowdDensity:1.5}),rain=update({quality:2,crowdDensity:1,weather:2,raining:true})
    assert(normal>=low&&rain<=normal&&busy>=normal,id+' population scaling')
    controls.push({id,minDoor,minVehicle,normal,low,busy,rain,clearance})
    for(const [field,value] of [['mode','car'],['mode','scooter'],['ride',{}],['air',true],['meal','晚饭'],['eating',true],['phoneOpen',true],['fall',{}],['activity','gym'],['quiet',true],['crowdDensity',0],['weather',5],['hour',from-.01],['hour',to]]){
      const was=s[field];update({[field]:value});assert(!offers().length,id+' still interactive '+field)
      if(['weather','hour','quiet','crowdDensity','activity'].includes(field))assert(!rack.visible,id+' stale display '+field)
      update({[field]:was})
    }
    s.memory.set('security:wanted',true);update();assert(!group.visible&&!offers().length,'pursuit not isolated')
    s.memory.set('security:wanted',false);update();assert(offers().length===1,'offer not restored')
    s.pos.z=z-side*1.2;update();assert(!offers().length,'back of stall')
    s.pos.z=z+side*75;update();assert(!rack.visible&&!count()&&!offers().length,'distance culling')
    s.pos.z=z+side*1.65;update({weather:0,raining:false});assert(rack===group.getObjectByName(rack.name),'rack duplicated')
    const actor=visible()[0],at=actor.root.position.clone(),savedHull=s.hull
    try{
      update({hull:{active:true,speed:5,vx:0,vz:-5,x:at.x,y:at.y,z:at.z+3,l:1.68,w:.83}})
      assert(!actor.root.visible,id+' vehicle hazard ignored')
    }finally{update({hull:savedHull})}
    const obstacle={root:new T.Group()};obstacle.root.position.copy(at)
    const saved=world.impactObstacles
    try{world.impactObstacles=[...saved,obstacle];update();assert(!actor.root.visible,id+' moving rider ignored')}
    finally{world.impactObstacles=saved;update()}
  }
  const walkTests=[]
  for(const [label,x,z,axis] of [['spring',60,-262,'x'],['autumn',-111,-286,'z']]){
    reset(x,z,11.75)
    const budgets=[0,1,2,3].map(quality=>{update({quality});return visible().filter(p=>p.speed).length})
    const rain=update({weather:2,raining:true}),wet=visible().filter(p=>p.speed).length
    assert(budgets[0]<budgets[3]&&wet<budgets[3],label+' weather or quality')
    update({weather:0,raining:false})
    let maxJump=0,minCenter=Infinity,minDoor=Infinity,overlap=0,blocked=0
    const history=new Map()
    for(let step=0;step<144;step++){
      update({},1/6)
      const actors=visible().filter(p=>p.speed)
      for(const [i,p] of actors.entries()){
        const at=p.root.position,prev=history.get(p)
        if(prev)maxJump=Math.max(maxJump,prev.distanceTo(at))
        history.set(p,at.clone())
        minCenter=Math.min(minCenter,Math.abs(at[axis]-(axis==='x'?x:z)))
        minDoor=Math.min(minDoor,...sites.map(d=>Math.hypot(at.x-d.x,at.z-d.z)))
        if(!passable(at.x,at.z)||roads.some(l=>!l.foot&&nearPath(l,at.x,at.z,.5)))blocked++
        for(const q of actors.slice(0,i))if(at.distanceTo(q.root.position)<.62)overlap++
      }
    }
    assert(!blocked&&minCenter>1.2&&minDoor>4&&!overlap,label+' path clearance')
    assert(maxJump<.4,label+' discontinuity '+maxJump)
    walkTests.push({label,budgets,rain,wet,maxJump,minCenter,minDoor,overlap,blocked})
    for(const h of [9+50/60,11+40/60,16.5,18.5]){
      update({hour:h+.01});const during=visible().filter(p=>p.speed).length
      update({hour:h+.26});const after=visible().filter(p=>p.speed).length
      gates.push({label,h,during,after});assert(during>0&&after===0,label+' schedule '+h)
    }
  }
  const poolSize=group.walkers.length
  reset(0,36,11.75)
  const start=performance.now()
  for(let i=0;i<2000;i++)update({},1/60)
  const distantMs=(performance.now()-start)/2000
  assert(!group.visible&&!count()&&group.walkers.length===poolSize&&poolSize<=9,'pool or distance leak')
  return {failures,controls,gates,walkTests,poolSize,distantMs}
}
