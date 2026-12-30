// node tests/actors/toon-expression.mjs [expected SHA-256 prefix]
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'

const project=new URL('../../',import.meta.url),dir=new URL('local/test-output/gate-fixes/model/expressions/',project)
const sha=buffer=>createHash('sha256').update(buffer).digest('hex')
const asset='src/actors/assets/hero-toon.glb',bytes=await readFile(new URL(asset,project)),hash=sha(bytes)
const expected=process.argv[2]?.toLowerCase()
if(expected!==undefined){
  assert(/^[0-9a-f]{1,64}$/.test(expected),'Expected a hexadecimal SHA-256 prefix')
  assert(hash.startsWith(expected),`Expected ${expected}, found ${hash}`)
}
console.log('Testing',asset,hash)
const gltf=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)))
const out=name=>new URL(name,dir),decode=url=>Buffer.from(url.split(',')[1],'base64')
await mkdir(dir,{recursive:true})
const report={asset,sha256:hash,bytes:bytes.length,generator:gltf.asset.generator,sampleHz:200,
  units:'seconds, degrees; positive yaw turns left, positive pitch looks up. Angles relative to bind pose, YXZ.',
  stage:'Three.js student(), default wardrobe, real-time inputs sampled at fixed times. No direct bone or morph edits.',
  files:{},actors:{},errors:[]}
const shots=[
  [2.50,'open','開眼'],[2.56,'closing','閉合中'],[2.61,'closed','最閉'],[2.685,'opening','睜開中'],[2.78,'reopened','睜開'],
  [3.195,'before-smile','微笑前'],[3.20,'smile-on','微笑首幀'],[3.245,'smile-rise','微笑漸入'],[3.72,'smile','微笑'],
  [4.195,'smile-hold','微笑末幀'],[4.20,'smile-off','放鬆首幀'],[4.245,'smile-fade','微笑漸退'],[4.70,'relaxed','放鬆'],
  [4.995,'before-read','閱讀前'],[5,'read-on','閱讀首幀'],[5.16,'read-half','低頭中'],[5.65,'read','閱讀低頭'],
  [6.26,'read-blink','閱讀眨眼'],[6.52,'read-open','閱讀睜眼'],[6.9,'read-off','抬頭首幀'],[7.30,'upright','回正'],
  [7.65,'left-start','左轉起始'],[7.80,'left-early','左轉前段'],[8,'left-mid','左轉中段'],[8.20,'left-late','左轉後段'],[8.7,'left-end','左轉停穩'],
  [10.5,'right-start','右轉起始'],[10.65,'right-early','右轉前段'],[10.85,'right-mid','右轉中段'],[11.05,'right-late','右轉後段'],[11.55,'right-end','右轉停穩'],[12.80,'neutral','再次回正']
]

function verifyExpression(sex,rows,data){
  const closed=rows.filter(r=>r.values.Blink>=.9999)
  const eyes=data.closedEyes={frames:closed.length,triangles:0,reversed:0,collapsed:0,samples:[]}
  assert(closed.length&&closed.some(r=>r.pose==='read')&&closed.some(r=>!r.pose),`${sex}: need full closure in idle and reading`)
  const motion=data.blinkMotion={frames:0,triangles:0}
  for(const r of rows.filter(r=>r.values.Blink>0)){
    const shut=r.values.Blink>=.9999
    motion.frames++
    if(shut)eyes.samples.push({time:r.t,pose:r.pose,...r.eyeSurface})
    assert.deepEqual(Object.keys(r.eyeSurface),['negativeX','positiveX'])
    for(const [side,surface] of Object.entries(r.eyeSurface)){
      assert(surface.tested>0,`${sex} ${side} empty eye region at ${r.t}s`)
      motion.triangles+=surface.tested
      if(shut){
        eyes.triangles+=surface.tested;eyes.reversed+=surface.reversed;eyes.collapsed+=surface.collapsed
        assert(surface.dropMm>4,`${sex} ${side} eyelid did not descend at ${r.t}s`)
      }
      assert.equal(surface.reversed,0,`${sex} ${side} flipped at ${r.t}s`)
      assert.equal(surface.collapsed,0,`${sex} ${side} collapsed at ${r.t}s`)
    }
  }
  assert(motion.frames>eyes.frames,`${sex}: missing partial blinks`)
  // At 200 Hz a 16/s exponential ease toward 0.94 has a 0.07227 maximum step.
  // Allow a small margin and verify the whole ramp, including both input edges.
  const limit=.08
  data.smileContinuity={stepMs:5,limit}
  for(const [name,start,direction] of [['on',3.2,1],['off',4.2,-1]]){
    const index=Math.round(start*report.sampleHz),before=rows[index-1].values.Smile
    const window=rows.slice(index,index+101),first=window[0].values.Smile
    const last=window.at(-1).values.Smile
    let previous=before,peak=0
    assert.equal(window.length,101)
    for(const [i,r] of window.entries()){
      assert.equal(r.t,(index+i)/report.sampleHz)
      const value=r.values.Smile,delta=(value-previous)*direction
      assert(Number.isFinite(value)&&value>=0&&value<=1,`${sex} invalid Smile at ${r.t}s`)
      assert(delta>=-1e-5&&delta<=limit,`${sex} Smile ${name} discontinuity at ${r.t}s: ${previous} -> ${value}`)
      peak=Math.max(peak,delta);previous=value
    }
    assert((first-before)*direction>0&&first>0&&first<.94,`${sex} Smile ${name} first sample must be intermediate`)
    assert(direction===1?before<.001&&last>.93:before>.93&&last<.001,`${sex} Smile ${name} did not settle`)
    data.smileContinuity[name]={start,before,first,last,peak:Number(peak.toFixed(5)),steps:window.length}
  }
  assert(data.peakStep.Smile<=limit,`${sex} Smile step outside transition windows`)
}

const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:720,height:800}})
  const error=e=>{report.errors.push(String(e));console.error(e)}
  page.on('pageerror',error);page.on('console',m=>{if(m.type()==='error')error(m.text())})
  let served=0
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url()),file=url.pathname.slice(1)
    if(url.origin!=='https://expression.test')return route.abort()
    if(!file)return route.fulfill({contentType:'text/html',body:'<!doctype html><link rel="icon" href="data:,"><style>body{margin:0}</style>'})
    if(file===asset){served++;return route.fulfill({body:bytes,contentType:'model/gltf-binary'})}
    if(!/^(src|node_modules\/three)\/[\w./-]+\.(js|json|webp|png)$/.test(file))return route.abort()
    const body=await readFile(new URL(file,project))
    if(file.startsWith('src/'))report.files[file]=sha(body)
    return route.fulfill({body,contentType:file.endsWith('.js')?'text/javascript':file.endsWith('.json')?'application/json':'image/'+file.split('.').pop()})
  })
  await page.goto('https://expression.test/')
  await page.addScriptTag({type:'importmap',content:JSON.stringify({imports:{three:'/node_modules/three/build/three.module.js','three/addons/':'/node_modules/three/examples/jsm/'}})})
  report.renderer=await page.evaluate(async()=>{
    const T=await import('three'),{prepareAvatar,student}=await import('/src/actors/player/people.js'),{fields}=await import('/src/actors/wardrobe/character-look.js')
    await prepareAvatar()
    const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true}),scene=new T.Scene()
    document.body.append(renderer.domElement);renderer.setSize(720,800)
    const camera=new T.PerspectiveCamera(8.3,.9,.03,60),key=new T.DirectionalLight(0xfff1e8,2.25),fill=new T.DirectionalLight(0xffe3be,2.7)
    key.position.set(-4,4,-6);fill.position.set(3,4,3)
    scene.background=new T.Color(0xfff0e3);scene.fog=new T.Fog(0xfff0e3,4.5,8)
    scene.add(key,fill,new T.HemisphereLight(0xfafafa,0xf4ebdf,1.67))
    const deg=T.MathUtils.radToDeg,round=x=>Math.round(x*1e5)/1e5
    function angles(q){const e=new T.Euler().setFromQuaternion(q,'YXZ');return [e.y,e.x,e.z].map(v=>round(deg(v)))}
    let hero,model,face,skull,chest,frame,log,female
    window.startActor=isFemale=>{
      if(hero)scene.remove(hero.root)
      female=isFemale;hero=student(scene,0xfffbef,0x22475b,true)
      const portrait=hero.root.getObjectByName('Portrait').userData
      portrait.setGender(female);Object.assign(portrait,fields)
      model=hero.avatar.model;face=model.getObjectByName(female?'FaceF':'FaceM')
      const bind=name=>{
        const bone=model.getObjectByName(name),idx=face.skeleton.bones.indexOf(bone)
        const inverse=new T.Quaternion().setFromRotationMatrix(face.skeleton.boneInverses[idx].clone().extractRotation(face.skeleton.boneInverses[idx]))
        return ()=>new T.Quaternion().setFromRotationMatrix(new T.Matrix4().extractRotation(bone.matrixWorld)).multiply(inverse)
      }
      skull=bind('Skull');chest=bind('Chest');frame=0;log=[]
      if(!face.isSkinnedMesh||!face.material.map)throw Error('Face mesh or texture missing')
      return {mesh:face.name,vertices:face.geometry.attributes.position.count,dict:face.morphTargetDictionary,material:face.material.name,
        texture:[face.material.map.image.width,face.material.map.image.height]}
    }
    // Compare object-space surface normals before/after morphing. The head's
    // rigid transform is omitted so ordinary yaw does not affect the result.
    function eyeSurface(){
      const g=face.geometry,v=g.attributes.position,idx=g.index,delta=g.morphAttributes.position,weights=face.morphTargetInfluences
      const base=[],morphed=[],temp=new T.Vector3(),normal=new T.Vector3(),cross=new T.Vector3(),edge=new T.Vector3()
      for(let i=0;i<v.count;i++){
        const a=new T.Vector3().fromBufferAttribute(v,i),b=a.clone()
        for(let k=0;k<weights.length;k++)if(weights[k])b.addScaledVector(temp.fromBufferAttribute(delta[k],i),weights[k])
        base.push(a);morphed.push(b)
      }
      const eyes=Array.from({length:2},()=>({tested:0,reversed:0,collapsed:0,dropMm:0}))
      const blink=delta[face.morphTargetDictionary.Blink]
      // Include every triangle touching the authored lid, even across the old eye-box boundary.
      const lid=i=>{
        const p=base[i]
        return blink.getX(i)||blink.getY(i)||blink.getZ(i)||p.z<=-.06&&Math.abs(p.y-1.622)<=.023&&Math.abs(p.x)>=.009&&Math.abs(p.x)<=.062
      }
      for(let i=0;i<idx.count;i+=3){
        const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2),p=base[a]
        if(!lid(a)&&!lid(b)&&!lid(c))continue
        normal.subVectors(base[b],p).cross(edge.subVectors(base[c],p))
        cross.subVectors(morphed[b],morphed[a]).cross(edge.subVectors(morphed[c],morphed[a]))
        const side=eyes[Number(p.x>0)];side.tested++
        side.dropMm=Math.max(side.dropMm,(p.y-morphed[a].y)*1000)
        if(!Number.isFinite(cross.lengthSq())||cross.lengthSq()<=normal.lengthSq()*1e-10)side.collapsed++
        else if(normal.dot(cross)<0)side.reversed++
      }
      return {negativeX:eyes[0],positiveX:eyes[1]}
    }
    window.advance=until=>{
      for(;frame<=Math.round(until*200);frame++){
        const t=frame/200,s=T.MathUtils.smoothstep
        const pose=t>=3.2&&t<4.2?'smile':t>=5&&t<6.9?'read':null
        const yaw=(s(t,7.65,8.35)-s(t,8.85,9.55)-s(t,10.5,11.2)+s(t,11.7,12.4))*Math.PI/2
        hero.root.rotation.y=yaw
        hero.animate(t,0,0,false,0,false,false,false,null,{pose,forward:1,lateral:0})
        hero.root.updateMatrixWorld(true)
        const h=skull(),c=chest(),rel=c.clone().invert().multiply(h)
        const values=Object.fromEntries(Object.entries(face.morphTargetDictionary).map(([name,i])=>[name,round(face.morphTargetInfluences[i])]))
        const row={t,pose,rootYaw:round(deg(yaw)),head:angles(h),chest:angles(c),relative:angles(rel),values}
        if(values.Blink>0)row.eyeSurface=eyeSurface()
        log.push(row)
      }
      return log.at(-1)
    }
    window.capture=(azimuth=0,wide=false)=>{
      const y=(female?1.526:1.62)-(wide?.16:0),a=azimuth*Math.PI/180
      camera.fov=wide?18.5:8.3;camera.updateProjectionMatrix()
      camera.position.set(2.69*Math.sin(a),y,-2.69*Math.cos(a));camera.lookAt(0,y-.01,0)
      renderer.render(scene,camera)
      if(!model.visible||!face.visible||renderer.getContext().isContextLost())throw Error('Lost visible skinned head')
      const book=model.parent.getObjectByName('PoseBook')
      return {url:renderer.domElement.toDataURL('image/png'),bookVisible:!!book?.visible,eyeSurface:eyeSurface()}
    }
    window.samples=()=>log
    return {three:T.REVISION,webgl:renderer.getContext().getParameter(renderer.getContext().VERSION)}
  })
  assert.equal(served,1)
  for(const sex of ['male','female']){
    const data=report.actors[sex]=await page.evaluate(f=>window.startActor(f),sex==='female')
    const mesh=gltf.meshes[gltf.nodes.find(n=>n.name===data.mesh).mesh]
    assert.deepEqual(Object.keys(data.dict),mesh.extras.targetNames)
    assert.equal(data.vertices,gltf.accessors[mesh.primitives[0].attributes.POSITION].count)
    data.frames={}
    for(const [t,id,label] of shots){
      const row=await page.evaluate(t=>window.advance(t),t)
      const angles=['open','closed','smile','read'].includes(id)?[0,45,90]:[0]
      if(id==='read')angles.push(-45)
      for(const angle of angles){
        const wide=angle===-45,tag=id+(wide?'-book':angle?'-'+angle:'')
        const {url,...details}=await page.evaluate(([a,w])=>window.capture(a,w),[angle,wide])
        const file=`${sex}-${tag}.png`,buffer=decode(url),im=PNG.sync.read(buffer),colors=new Set()
        for(let i=0;i<im.data.length;i+=316)colors.add(im.data.readUInt32BE(i))
        assert(colors.size>200,`Blank WebGL image ${file}`)
        await writeFile(out(file),buffer)
        data.frames[tag]={file,label,angle,wide,...row,...details,sha256:sha(buffer)}
      }
    }
    const rows=await page.evaluate(()=>window.samples())
    const keys=Object.keys(data.dict),header=['t','pose','rootYaw','headYaw','headPitch','headRoll','chestYaw','chestPitch','chestRoll','relativeYaw','relativePitch','relativeRoll',...keys]
    const csv=rows.map(r=>[r.t,r.pose,r.rootYaw,...r.head,...r.chest,...r.relative,...keys.map(k=>r.values[k])].join(','))
    await writeFile(out(sex+'-samples.csv'),[header.join(','),...csv].join('\n')+'\n')
    data.samples=rows.length
    data.peakStep=Object.fromEntries(['Blink','Smile','Down'].map(k=>[k,Math.max(...rows.slice(1).map((r,i)=>Math.abs(r.values[k]-rows[i].values[k])))]))
    data.blinks=[]
    for(const r of rows){
      if(r.values.Blink<.9999)continue
      if(!data.blinks.length||r.t-data.blinks.at(-1).end>.006)data.blinks.push({start:r.t,end:r.t})
      data.blinks.at(-1).end=r.t
    }
    const f=data.frames
    assert(f.open.values.Blink===0&&f.closing.values.Blink>0&&f.closing.values.Blink<1&&f.closed.values.Blink>.98&&f.reopened.values.Blink===0)
    assert(f.smile.values.Smile>.5&&f.read.values.Down>0&&f['read-book'].bookVisible)
    verifyExpression(sex,rows,data)
    console.log(sex,data.blinks,data.peakStep,'Eye triangles',data.closedEyes.triangles,'Smile',data.smileContinuity)
  }
  async function sheet(name,title,ids,crop){
    const rows=[]
    for(const [sex,actor] of Object.entries(report.actors)){
      const row=[]
      for(const id of ids){
        const f=actor.frames[id],image=await readFile(out(f.file))
        const note=name==='turns'?`Y ${f.head[0].toFixed(1)}°`:name==='angles'?`${f.angle}°`:
          name==='blink'?`B ${f.values.Blink.toFixed(2)}`:name==='smile'?`S ${f.values.Smile.toFixed(2)}`:name==='reading'?`D ${f.values.Down.toFixed(2)}`:`${f.t.toFixed(3)}s`
        row.push({src:'data:image/png;base64,'+image.toString('base64'),sex,label:f.label,note})
      }
      rows.push(row)
    }
    const image=await page.evaluate(async({rows,title,hash,crop})=>{
      const canvas=document.createElement('canvas'),c=canvas.getContext('2d'),gap=10,pad=24
      const w=rows[0].length>6?232:314,h=crop?144:Math.round(w*800/720)
      canvas.width=pad*2+(w+gap)*rows[0].length-gap;canvas.height=82+2*(h+88)
      c.fillStyle='#f8faf9';c.fillRect(0,0,canvas.width,canvas.height)
      c.fillStyle='#153e39';c.fillRect(0,0,canvas.width,62)
      c.fillStyle='#ffffff';c.font='bold 24px Microsoft YaHei,sans-serif';c.fillText(title,pad,40)
      c.font='18px Consolas,monospace';c.textAlign='right';c.fillText('SHUNDE  /  '+hash.slice(0,8),canvas.width-pad,39)
      c.imageSmoothingQuality='high'
      for(const [j,row] of rows.entries()){
        const y=104+j*(h+88)
        c.fillStyle='#15433e';c.font='bold 18px Microsoft YaHei,sans-serif';c.textAlign='left';c.fillText(j?'B   女生':'A   男生',pad,y-12)
        for(const [i,item] of row.entries()){
          const im=new Image();im.src=item.src;await im.decode()
          const x=pad+(w+gap)*i
          if(crop)c.drawImage(im,163,crop==='eye'?(j?303:287):(j?439:421),394,181,x,y,w,h)
          else c.drawImage(im,x,y,w,h)
          c.fillStyle='#173d39';c.font='bold 18px Microsoft YaHei,sans-serif';c.textAlign='left';c.fillText(item.label,x,y+h+27)
          c.fillStyle='#46655e';c.font='17px Consolas,monospace';c.textAlign='right';c.fillText(item.note,x+w,y+h+27)
        }
      }
      return canvas.toDataURL('image/png')
    },{rows,title,hash,crop})
    await writeFile(out(name+'.png'),decode(image))
  }
  await sheet('expressions','臉部表情與閱讀',['open','closing','closed','smile','read','read-book'])
  await sheet('blink','眨眼過程   /   Blink',['open','closing','closed','opening','reopened'],'eye')
  await sheet('smile','微笑切換   /   Smile',['before-smile','smile-on','smile-rise','smile','smile-hold','smile-off','smile-fade','relaxed'],'mouth')
  await sheet('reading','閱讀低頭   /   Down',['before-read','read-on','read-half','read','read-blink','read-off','upright'])
  await sheet('turns','固定機位   /   左右轉向與頭部偏航角',['right-end','right-late','right-mid','right-early','neutral','left-early','left-mid','left-late','left-end'])
  await sheet('angles','同一時刻的正面、斜側面與側面',['open','open-45','open-90','smile','smile-45','smile-90'])
  assert.deepEqual(report.errors,[])
  report.captureComplete=true;report.passed=true
  console.log('Capture complete',hash,fileURLToPath(dir))
}catch(e){
  report.passed=false;report.errors.push(e.message);throw e
}finally{
  await browser.close()
  await writeFile(out('checks.json'),JSON.stringify(report,null,2))
}
