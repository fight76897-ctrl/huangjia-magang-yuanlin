import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'

// Keep the shop preview and GLB entirely in memory, independent of the campus build.
export async function check(capture){
  const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
  try{
    const page=await browser.newPage(),errors=[]
    page.on('pageerror',error=>errors.push(error.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    await page.route('**/*',route=>{
      const {origin,pathname}=new URL(route.request().url())
      if(origin!=='https://keeper.test')return route.abort()
      if(pathname==='/')return route.fulfill({contentType:'text/html',body:`<style>body{margin:0}</style><script type="importmap">{"imports":{
        "three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script>`})
      if(pathname==='/favicon.ico')return route.fulfill({status:204})
      if(!pathname.startsWith('/node_modules/three/')&&!/^\/src\/(?:[a-z-]+\/)*([\w-]+\.js(on)?|hero-toon\.glb|textiles\/[\w-]+\.(webp|png))$/.test(pathname))return route.abort()
      const contentType={js:'text/javascript',json:'application/json',webp:'image/webp',png:'image/png',
        glb:'model/gltf-binary'}[pathname.split('.').pop()]
      return route.fulfill({path:fileURLToPath(new URL('../..'+pathname,import.meta.url)),contentType})
    })
    await page.goto('https://keeper.test/')
    const result=await page.evaluate(async()=>{
      const T=await import('three'),{kit}=await import('/src/shared/utils/draw.js'),{bake}=await import('/src/shared/utils/static-mesh.js')
      const {shopInterior,shopKeeper}=await import('/src/gameplay/shopping/convenience.js')
      await (await import('/src/actors/avatar/avatar-runtime.js')).prepareAvatar()
      const {GLTFExporter}=await import('three/addons/exporters/GLTFExporter.js')
      const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js')
      const room=new T.Scene(),k=kit(room)
      const solid=(c,x,z,w,d,h)=>{k.box(c,x,h/2,z,w,h,d);k.wall(x,z,w,d,h)}
      const [x,z]=shopInterior(k,{...k,solid,plant(){}})
      const world=k.finish()
      if(x!==0||z!==-2.14)throw Error('Checkout position changed')
      const down=new T.Vector3(0,-1,0)
      for(const at of [z,-.53,-1.35]){
        const hit=world.rayIntersect(new T.Ray(new T.Vector3(x,2,at),down))
        if(!!hit!==(at===-1.35))throw Error('Counter collision at '+at)
      }
      const scene=new T.Scene(),{root,animate}=shopKeeper(scene)
      root.position.set(x,0,z);root.rotation.y=Math.PI
      const at=name=>root.getObjectByName(name),face=at('FaceF'),arms=at('ArmsF')
      if(!arms?.visible||!face?.visible||!face.isSkinnedMesh||!face.material.map)throw Error('Missing skinned keeper')
      const fingers=at('RDigit2'),tip=new T.Vector3(),last=new T.Vector3(),v=new T.Vector3()
      const wave=new T.Box3(),boxes=[new T.Box3(),new T.Box3()],indices=[]
      const {skinIndex,skinWeight}=arms.geometry.attributes
      for(let i=0;i<skinIndex.count;i++)for(let j=0;j<4;j++){
        const bone=arms.skeleton.bones[skinIndex.getComponent(i,j)]
        if(skinWeight.getComponent(i,j)>.01&&/Palm|Digit/.test(bone.name)){indices.push([i,boxes[+(bone.name[0]==='R')]]);break}
      }
      if(indices.length<100)throw Error('Missing hand weights')
      function hands(){
        for(const box of boxes)box.makeEmpty()
        for(const [i,box] of indices)box.expandByPoint(arms.getVertexPosition(i,v).applyMatrix4(arms.matrixWorld))
        return boxes
      }
      function boundsOf(model){
        model.updateMatrixWorld(true)
        const box=new T.Box3()
        model.traverseVisible(o=>{if(o.isMesh)box.expandByObject(o,true)})
        return box
      }
      // Include the wrap into the next greeting. The game owns the root transform.
      for(let frame=0;frame<=480;frame++){
        const t=frame/60
        animate(t,0,0,false,0);root.updateMatrixWorld(true)
        if(root.position.z!==z||root.position.x!==x||root.rotation.y!==Math.PI)throw Error('Keeper moved')
        for(const box of hands())if(box.max.z>=-1.78&&box.min.y<.9975)throw Error('Hand intersects countertop at '+t+' '+JSON.stringify(box))
        fingers.localToWorld(tip.set(0,.084,0))
        if(frame&&tip.distanceTo(last)>.035)throw Error('Discontinuous gesture at '+t)
        if(t>=.2&&t<=1.1)wave.expandByPoint(tip)
        last.copy(tip)
      }
      const travel=wave.max.x-wave.min.x
      if(!(travel>.1&&wave.min.y>1.5&&wave.max.x<-.18))throw Error('Wave too small or obscuring face '+JSON.stringify(wave))
      const lid=at('LidsF'),gaze=at('GazeF')
      if(!lid?.visible||!gaze?.visible||!at('CutF03')?.visible)throw Error('Missing eyes or bun')
      const morph=lid.morphTargetDictionary.Blink
      const lids=lid.geometry.morphAttributes.position[morph]
      const sides=new Set()
      for(let i=0;i<lids.count;i++)if(v.fromBufferAttribute(lids,i).length()>.0001)sides.add(Math.sign(lid.geometry.attributes.position.getX(i)))
      if(!sides.has(-1)||!sides.has(1))throw Error('Missing bilateral eyelid deformation')
      for(const t of [.3,1.92,2.1,5.27,5.5]){
        animate(t);root.updateMatrixWorld(true)
        const closed=Number([1.92,5.27].includes(t))
        if(lid.morphTargetInfluences[morph]!==closed||face.morphTargetInfluences[face.morphTargetDictionary.Blink]!==closed)throw Error('Blink at '+t)
      }
      animate(.3)
      const bounds=boundsOf(root)
      const matte=new T.MeshStandardMaterial({vertexColors:true,roughness:.74})
      for(const item of room.children)scene.add(item.isInstancedMesh?bake(item,matte):item.clone())
      const glb=await new GLTFExporter().parseAsync(scene,{binary:true})
      const restored=(await new GLTFLoader().parseAsync(glb,'')).scene.getObjectByName('Shopkeeper')
      restored.updateWorldMatrix(true,true)
      const after=boundsOf(restored)
      if(!(bounds.min.distanceTo(after.min)<.0001&&bounds.max.distanceTo(after.max)<.0001))throw Error('GLB pose changed')
      if(!restored.getObjectByName('NameBadge').material.map)throw Error('Lost badge')
      restored.traverse(o=>{
        if(o.userData.zone!=='Shopkeeper'||(o.isMesh&&o.name!=='NameBadge'&&(!o.isSkinnedMesh||!o.geometry.attributes.skinWeight||!(o.geometry.attributes.color||o.material.map))))throw Error('Lost part data '+o.name)
      })
      const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
      document.body.append(renderer.domElement)
      const key=new T.DirectionalLight(0xfff2d4,1.8);key.position.set(5,10,5)
      scene.background=new T.Color(0xece7db);scene.add(key,new T.HemisphereLight(0xf0f9ff,0xffe8c8,2.34))
      window.renderKeeper=(t,distance,angle=0,height=1.39)=>{
        animate(t,0,0,false,0)
        const portrait=innerWidth<innerHeight,range=distance??(portrait?2.4:1.92)
        const camera=new T.PerspectiveCamera(portrait?56:36,innerWidth/innerHeight,.02,35)
        camera.position.set(range*Math.sin(angle),height+.12,z+range*Math.cos(angle))
        camera.lookAt(x,height,z);renderer.setSize(innerWidth,innerHeight);renderer.render(scene,camera)
        if(distance===undefined){
          const projection=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
          const clip=new T.Box3(new T.Vector3(-1,-1,-1),new T.Vector3(1,1,1))
          for(const box of hands())if(!clip.containsBox(box.applyMatrix4(projection)))throw Error('Cropped hand '+JSON.stringify(box))
        }
        const ctx=document.createElement('canvas').getContext('2d')
        ctx.drawImage(renderer.domElement,0,0,160,100)
        const pixels=new Uint32Array(ctx.getImageData(0,0,160,100).data.buffer)
        if(new Set(pixels).size<120)throw Error('Blank shop')
        return pixels.reduce((hash,v)=>Math.imul(hash^v,16777619),0)
      }
      return {bytes:glb.byteLength,height:bounds.max.y,travel,handVertices:indices.length}
    })
    for(const [width,height] of [[960,640],[390,844]]){
      await page.setViewportSize({width,height})
      const wave=await page.evaluate(()=>window.renderKeeper(.3))
      assert.notEqual(wave,await page.evaluate(()=>window.renderKeeper(3)))
      assert.equal(wave,await page.evaluate(()=>window.renderKeeper(.3)))
      if(capture)await capture(page,width)
    }
    assert.deepEqual(errors,[])
    console.log('Shop GLB round trip, checkout and desktop/mobile render OK',result)
  }finally{await browser.close()}
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const out=process.env.NPC_OUTPUT
  if(out)mkdirSync(out,{recursive:true})
  await check(out&&((page,w)=>page.screenshot({path:`${out}/keeper-${w}.png`})))
}
