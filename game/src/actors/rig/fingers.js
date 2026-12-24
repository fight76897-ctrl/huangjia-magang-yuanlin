import {Float32BufferAttribute,MathUtils} from 'three'

const {smoothstep,clamp}=MathUtils
const {cos,sin,abs}=Math

// Weld only for the flood fill. The rendered mesh keeps its UV and normal seams.
function fingerIslands(geometry,side){
  const p=geometry.attributes.position,ix=geometry.index.array,vertices=new Map(),links=new Map()
  function link(i,j){links.get(i).push(j);links.get(j).push(i)}
  for(let i=0;i<p.count;i++){
    if(p.getX(i)*side<0||p.getY(i)>.75)continue
    links.set(i,[])
    const key=[p.getX(i),p.getY(i),p.getZ(i)].map(x=>Math.round(x*10000)).join('/')
    if(vertices.has(key))link(i,vertices.get(key))
    vertices.set(key,i)
  }
  for(let i=0;i<ix.length;i+=3)for(let j=0;j<3;j++){
    const a=ix[i+j],b=ix[i+(j+1)%3]
    if(links.has(a)&&links.has(b))link(a,b)
  }
  function sections(height){
    const remaining=new Set([...links.keys()].filter(i=>p.getY(i)<height)),groups=[]
    while(remaining.size){
      const ids=[remaining.values().next().value];remaining.delete(ids[0])
      for(const i of ids)for(const j of links.get(i))if(remaining.delete(j))ids.push(j)
      if(ids.length>10)groups.push({ids,z:ids.reduce((sum,j)=>sum+p.getZ(j),0)/ids.length})
    }
    return groups.sort((a,b)=>a.z-b.z)
  }
  const fingers=sections(.709),thumb=sections(.74)
  if(fingers.length!==4||thumb.length!==2)return null
  return [...fingers,thumb[0]]
}

// Interlaced fingers: over the knuckle and straight through the gaps of the
// other hand, then folded up along its back. One thumb lies over the other.
// Each hinge: where along the finger, how far it bends, over what length.
const laced=[[.13,1.50,.15],[.45,.16,.12],[.76,1.36,.12]]
function lace(x,y,z,digit,tip,over,reach){
  if(digit===4){
    const u=smoothstep((.744-y)/(.744-tip),0,.9)
    return over?[.012*u,.003*u,.015*u+.012*u*u]:[.021*u,-.002*u,.012*u]
  }
  const base=.714,length=base-tip,u=clamp((base-y)/length,0,1)
  let px=x,py=y
  for(let j=2;j>=0;j--){
    const [f,angle,soft]=laced[j],a=angle*smoothstep(u,f-soft,f+soft)
    const cx=.184-.011*f,cy=base-length*f,dx=px-cx,dy=py-cy
    px=cx+cos(a)*dx+sin(a)*dy
    py=cy-sin(a)*dx+cos(a)*dy
  }
  // Shorter fingers still have to clear the other palm.
  px-=reach*smoothstep(u,.12,.6)
  return [px-x,py-y,0]
}

// Compute a corrective shape in the unskinned palm frame. The MCP rotation is
// already supplied by the shared skeleton, so invert that part of the bend.
function shape(x,y,z,angle,weight,joint,digit,tip){
  const thumb=digit===4,base=thumb?.744:.714
  const length=base-tip
  const u=clamp((base-y)/length,0,1)
  let px=x,py=y,pz=z
  if(thumb){
    // Oppose the thumb across the side of the index instead of folding it under the palm.
    const t=smoothstep(u,0,.96)*angle
    px+=.009*t;py+=.013*t;pz+=.035*t
  }else{
    const hinges=[.03,.45,.74],flex=[.79,1.28,.74]
    py+=length*u*.085*smoothstep(angle,0,.45)
    for(let j=2;j>=0;j--){
      const f=hinges[j],a=angle*flex[j]*smoothstep(u,f-.12,f+.1)
      const cx=.184-.011*f,cy=base-length*f
      const dx=px-cx,dy=py-cy
      px=cx+cos(a)*dx+sin(a)*dy
      py=cy-sin(a)*dx+cos(a)*dy
    }
    pz-=(digit-1.5)*.004*angle*u
  }
  const a=1-weight+weight*cos(angle),b=weight*sin(angle),den=a*a+b*b
  const dx=px-joint.x,dy=py-joint.y
  return [(a*dx-b*dy)/den+joint.x-x,(b*dx+a*dy)/den+joint.y-y,pz-z]
}

// The hand and the forearm are separate shells with their own normals, which
// drew a line around the wrist. Light them as one skin.
function smoothSkin({attributes:{position:p,normal:n}}){
  const groups=new Map()
  for(let i=0;i<p.count;i++){
    const key=[p.getX(i),p.getY(i),p.getZ(i)].map(v=>Math.round(v*5000)).join('/')
    if(groups.has(key))groups.get(key).push(i);else groups.set(key,[i])
  }
  for(const ids of groups.values()){
    if(ids.length<2)continue
    let x=0,y=0,z=0
    for(const i of ids){x+=n.getX(i);y+=n.getY(i);z+=n.getZ(i)}
    const l=Math.hypot(x,y,z)
    if(l<ids.length*.5)continue
    for(const i of ids)n.setXYZ(i,x/l,y/l,z/l)
  }
  n.needsUpdate=true
}

export function prepareFingers(scene){
  for(const name of ['ArmsM','ArmsF','HandsM','HandsF']){
    const mesh=scene.getObjectByName(name)
    if(!mesh||mesh.morphTargetDictionary?.LDigit0Curl!==undefined)continue
    const {geometry:g,skeleton:sk}=mesh,{position:p,skinWeight:w,skinIndex:joints}=g.attributes
    smoothSkin(g)
    const boneId=name=>sk.bones.findIndex(b=>b.name===name)
    const groups=[fingerIslands(g,-1),fingerIslands(g,1)]
    if(groups.some(group=>!group))throw Error('Check hand topology: '+name)
    for(const [hand,group] of groups.entries()){
      const side=hand?1:-1,prefix=hand?'R':'L',palm=boneId(prefix+'Palm')
      const clasp=new Float32BufferAttribute(new Float32Array(p.count*3),3)
      clasp.name=prefix+'Clasp'
      for(const [digit,{ids}] of group.entries()){
        const key=prefix+'Digit'+digit,id=boneId(key),rest=sk.boneInverses[id].clone().invert().elements
        const joint={x:abs(rest[12]),y:rest[13]},tip=Math.min(...ids.map(i=>p.getY(i)))
        const deltas=[new Float32Array(p.count*3),new Float32Array(p.count*3)]
        for(const i of ids){
          const x=abs(p.getX(i)),y=p.getY(i),z=p.getZ(i)
          const weight=smoothstep((digit===4?.74:.709)-y,0,digit===4?.018:.016)
          joints.setXYZW(i,weight>.5?id:palm,weight>.5?palm:id,0,0)
          w.setXYZW(i,Math.max(weight,1-weight),Math.min(weight,1-weight),0,0)
          for(let k=0;k<2;k++){
            const [dx,dy,dz]=shape(x,y,z,(k+1)*.5,weight,joint,digit,tip)
            deltas[k].set([side*dx,dy,dz],3*i)
          }
          const [dx,dy,dz]=lace(x,y,z,digit,tip,!!hand,name.endsWith('F')?.011:.001)
          clasp.setXYZ(i,side*dx,dy,dz)
        }
        for(const [k,delta] of deltas.entries()){
          const attr=new Float32BufferAttribute(delta,3)
          attr.name=key+(k?'Curl':'Relax')
          mesh.morphTargetDictionary[attr.name]=g.morphAttributes.position.push(attr)-1
          mesh.morphTargetInfluences.push(0)
        }
      }
      mesh.morphTargetDictionary[clasp.name]=g.morphAttributes.position.push(clasp)-1
      mesh.morphTargetInfluences.push(0)
    }
    // One fist at a time: the other hand of a player stays open.
    const both=g.morphAttributes.position[mesh.morphTargetDictionary.Handle]
    if(both)for(const [prefix,side] of [['L',-1],['R',1]]){
      const one=new Float32BufferAttribute(new Float32Array(p.count*3),3)
      for(let i=0;i<p.count;i++)if(p.getX(i)*side>0)one.setXYZ(i,both.getX(i),both.getY(i),both.getZ(i))
      one.name=prefix+'Handle'
      mesh.morphTargetDictionary[one.name]=g.morphAttributes.position.push(one)-1
      mesh.morphTargetInfluences.push(0)
    }
    // Keep the palm and interdigital web on the hand through the entire grip.
    for(let i=0;i<p.count;i++){
      const y=p.getY(i)
      if(y<.709||y>.752)continue
      const first=sk.bones[joints.getX(i)].name,second=sk.bones[joints.getY(i)].name
      if(!/Digit/.test(first+second)||y<.74&&(first.endsWith('Digit4')||second.endsWith('Digit4')))continue
      joints.setXYZW(i,boneId((p.getX(i)>0?'R':'L')+'Palm'),0,0,0);w.setXYZW(i,1,0,0,0)
    }
    joints.needsUpdate=w.needsUpdate=true
  }
}

export function fingerPose(model){
  const parts=['ArmsM','ArmsF','HandsM','HandsF'].map(n=>model.getObjectByName(n)).filter(Boolean)
  const digits=Array.from({length:10},(_,i)=>model.getObjectByName((i<5?'L':'R')+'Digit'+i%5))
  const palms=['L','R'].map(k=>model.getObjectByName(k+'Palm'))
  return function updateFingers(){
    for(const mesh of parts){
      if(!mesh.visible)continue
      const weights=mesh.morphTargetInfluences,dict=mesh.morphTargetDictionary
      if(dict.LDigit0Relax===undefined)continue
      for(let i=0;i<digits.length;i++){
        const q=digits[i].quaternion,angle=abs(2*Math.atan2(q.z,q.w))
        const grip=Math.max(weights[dict.Handle],palms[i<5?0:1].userData.handle||0)
        const u=(1-grip)*(1-smoothstep(angle,1.02,1.35))*Math.min(angle,1)
        const start=dict[(i<5?'L':'R')+'Digit'+i%5+'Relax']
        weights[start]=2*Math.min(u,1-u)
        weights[start+1]=Math.max(0,2*u-1)
      }
      // A palm that holds another hand or a shaft says so itself.
      for(let i=0;i<2;i++){
        weights[dict[i?'RClasp':'LClasp']]=palms[i].userData.clasp||0
        if(dict.LHandle!==undefined)weights[dict[i?'RHandle':'LHandle']]=palms[i].userData.handle||0
      }
    }
  }
}
