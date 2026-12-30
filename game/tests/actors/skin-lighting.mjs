import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'
import {skinBase} from '../../src/actors/wardrobe/skin-tone.js'

// Keep the exact same GLB for every view, even during a concurrent animation export.
const glb=readFileSync('src/actors/assets/hero-toon.glb')
const sha256=createHash('sha256').update(glb).digest('hex')
const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage(),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,1400))})
  await page.route('**/*',route=>{
    const {origin,pathname}=new URL(route.request().url())
    if(origin!=='https://skin.test')return route.abort()
    if(pathname==='/')return route.fulfill({contentType:'text/html',body:`<link rel="icon" href="data:,">
      <script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js",
      "three/addons/":"/node_modules/three/examples/jsm/"}}</script>`})
    if(pathname==='/src/actors/assets/hero-toon.glb')return route.fulfill({contentType:'model/gltf-binary',body:glb})
    if(!/^\/(src|node_modules\/three)\/.+\.(js|json|webp)$/.test(pathname))return route.abort()
    return route.fulfill({path:fileURLToPath(new URL('../..'+pathname,import.meta.url)),
      contentType:pathname.endsWith('.json')?'application/json':pathname.endsWith('.webp')?'image/webp':'text/javascript'})
  })
  await page.goto('https://skin.test/')
  const result=await page.evaluate(async images=>{
    const T=await import('three'),{student,prepareAvatar}=await import('/src/actors/player/people.js')
    const {crowdStudent}=await import('/src/actors/avatar/avatar-runtime.js')
    const clips=await prepareAvatar()
    const renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true})
    const width=360,height=720,gl=renderer.getContext()
    renderer.setSize(width,height)
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(38,width/height,.05,30)
    const ambient=new T.AmbientLight(0xffffff,Math.PI),sun=new T.DirectionalLight(0xffedcf,2.45)
    const sky=new T.HemisphereLight(0xfffcfa,0xc6bfc4,2.02)
    sun.position.set(3,5,-4);scene.add(ambient,sun,sky)
    const hero=student(scene,0xfffbef,0x22475b,true),look=hero.root.getObjectByName('Portrait').userData
    for(const o of hero.root.children)if(o.isMesh&&o.material.transparent)o.visible=false
    const actor=crowdStudent(),shots=[],rows=[]
    scene.add(actor.root)
    const pixels=()=>{
      renderer.render(scene,camera)
      const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,buffer=new Uint8Array(w*h*4)
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,buffer)
      if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL readback failed')
      return buffer
    }
    // Render a second, unlit ID pass at the identical pose. Classify mixed meshes
    // using the original vertex colours before any material or shirt tint.
    const tags=['other','face','neck','arm','leftHand','leg','bottom','shirt','lips','eyes','hair','rightHand']
    const markers=new Map()
    const bones=hero.avatar.model.getObjectByName('FaceM').skeleton.bones
    const hand=side=>bones.flatMap((bone,i)=>bone.name[0]===side&&/(Palm|Digit)/.test(bone.name)?[`skinIndex.x==${i}.`]:[]).join('||')
    // The hands are lit from different sides. A pooled median can switch hands at an LOD change.
    const arms=`((${hand('L')})?4.:(${hand('R')})?11.:3.)`
    function marker(name){
      const part=name.slice(0,-1)
      // The portrait includes the upper throat, also on Profile. The neck column ends
      // 125 mm below the 1.622 m eye line (visage.py); Neckline is just the collar end.
      const code=part==='Face'||part==='Profile'?'(position.y<1.497?2.:1.)':part==='Neckline'?'2.':
        part==='Arms'||part==='Hands'?arms:part==='Shorts'||part==='Pleats'?'(color.r>.4?5.:6.)':
        part.startsWith('CampusLOD')?`(color.r-color.g>.09&&color.g-color.b>.04?(position.y>1.39?2.:${arms}):(color.r>.98&&color.g>.93&&color.b>.83&&color.b<.9?7.:0.))`:
        part==='Student'||part.startsWith('Layer')?'7.':part==='Lips'?'8.':part==='Gaze'?'9.':/^(Hair|Cut)/.test(part)?'10.':'0.'
      if(!markers.has(code)){
        const mat=new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true})
        mat.customProgramCacheKey=()=>code
        mat.onBeforeCompile=s=>{
          s.vertexShader=s.vertexShader.replace('#include <color_vertex>',`float region=${code};
            vColor=vec4(16.*region,region*region,0.,255.)/255.;`)
          s.fragmentShader=s.fragmentShader.replace('#include <colorspace_fragment>','')
        }
        markers.set(code,mat)
      }
      return markers.get(code)
    }
    function capture(label,model,distance,lights){
      // Match angular sampling density without moving the camera or changing its FOV.
      renderer.setPixelRatio(Math.round(distance/3))
      camera.position.set(.04,.93,-distance);camera.lookAt(0,.93,0)
      const saved=new Map()
      model.traverseVisible(o=>{if(o.isMesh){saved.set(o,o.material);o.material=marker(o.name)}})
      scene.background=new T.Color(0)
      const id=pixels()
      for(const [o,m] of saved)o.material=m
      scene.background=new T.Color(0x708293)
      for(const light of lights){
        sun.visible=sky.visible=light==='day';ambient.visible=light==='neutral'
        const buf=pixels(),groups={}
        for(let i=0;i<id.length;i+=4){
          const code=id[i]/16,tag=tags[code]
          // A mixed triangle may interpolate two labels into a third. The
          // squared second component rejects these boundary pixels.
          if(!tag||tag==='other'||id[i+1]!==code*code)continue
          const channels=groups[tag]??=[[],[],[]]
          for(let k=0;k<3;k++)channels[k].push(buf[i+k])
        }
        // Lips is the mouth interior (visage.mouth), hidden at rest. Render the actual
        // material on its own layer to measure it without sampling stray edge pixels.
        if(light==='neutral'&&model===actor.root&&distance===3){
          const mouth=[...saved.keys()].find(o=>/^Lips[MF]$/.test(o.name))
          if(!mouth)throw Error(label+' missing mouth')
          mouth.layers.enable(1);ambient.layers.enable(1);camera.layers.set(1)
          scene.background.set(0)
          const oral=pixels(),channels=groups.lips=[[],[],[]]
          for(let i=0;i<oral.length;i+=4)if(oral[i]||oral[i+1]||oral[i+2]){
            for(let k=0;k<3;k++)channels[k].push(oral[i+k])
          }
          camera.layers.set(0);ambient.layers.disable(1);mouth.layers.disable(1);scene.background.set(0x708293)
        }
        const rgb={},count={}
        for(const [key,channels] of Object.entries(groups)){
          count[key]=channels[0].length
          rgb[key]=channels.map(v=>v.sort((a,b)=>a-b)[v.length>>1])
        }
        rows.push({label,light,distance,rgb,count})
        if(images&&light==='day'&&(!label.includes('-light-'))){
          const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
          canvas.width=210;canvas.height=420
          ctx.drawImage(renderer.domElement,0,0,210,420)
          shots.push(canvas)
        }
      }
    }
    const lights=['neutral','day','dark']
    for(const female of [false,true]){
      const sex=female?'F':'M'
      hero.root.visible=true;actor.root.visible=false
      look.setGender(female)
      const lowerLong=female?3:2 // Pleats are not a men's option. Keep bare-leg coverage.
      for(const [label,layer,lower] of [['short',1,2],['long',2,lowerLong],['again',1,2]]){
        Object.assign(look,{layer,lower,bag:4,access:0,outer:0,tint:0x529ed4})
        hero.avatar.reset();hero.animate(1.2,0,0,false,0,false,false,false,null,{})
        capture(`${sex}-${label}`,hero.avatar.model,3,label==='again'?['neutral']:lights)
      }
      hero.root.visible=false;actor.root.visible=true
      for(const [key,skin] of [['dark',0xb97950],['light',0xffd2ad],['repeat',0xb97950]]){
        const p={id:1,style:+female,carry:-1,speed:0,posePhase:0,look:0,range:3,
          appearance:{female,skin,face:2,layer:1,lower:2,accessories:[]}}
        for(const [detail,distance,view] of [[0,3,'near'],[1,10,'far'],[0,3,'back'],[0,3,'coat']]){
          p.range=distance
          if(view==='coat'){p.appearance.layer=2;p.appearance.lower=lowerLong;p.id+=100}
          actor.update(p,1.2,0x529ed4,detail)
          const testLighting=key!=='repeat'&&(view==='near'||view==='far')
          capture(`${sex}-${key}-${view}`,actor.root,distance,testLighting?lights:['neutral'])
        }
      }
    }
    const sheet=document.createElement('canvas');sheet.width=4*210;sheet.height=840
    shots.forEach((canvas,i)=>sheet.getContext('2d').drawImage(canvas,i%4*210,Math.floor(i/4)*420))
    renderer.dispose()
    return {version:gl.getParameter(gl.VERSION),clips:clips.length,rows,sheet:images?sheet.toDataURL('image/png'):null}
  },process.argv.includes('--image'))
  assert.deepEqual(errors,[])
  const {rows,sheet,version,clips}=result
  if(process.argv.includes('--image'))console.log(sheet)
  const gap=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]))
  const pick=(label,light='neutral')=>rows.find(r=>r.label===label&&r.light===light)
  const maxima={target:0,neutralLOD:0,dayLOD:0,dark:0,protected:0}
  const check=(type,delta,limit,label)=>{
    maxima[type]=Math.max(maxima[type],+delta.toFixed(2))
    assert(delta<=limit,`${label} ${type} gap ${delta.toFixed(2)} > ${limit}`)
  }
  for(const {label,light,rgb,count} of rows){
    assert(count.face>40&&count.neck>4&&count.leftHand>200&&count.rightHand>200,`${label} missing visible skin ${JSON.stringify(count)}`)
    if(light==='dark')check('dark',Math.max(...rgb.face,...rgb.neck,...rgb.leftHand,...rgb.rightHand),1,label)
    if(light==='day')assert(rgb.face[0]>120&&rgb.face[0]>rgb.face[1],`${label} missing lit face`)
    if(light==='neutral'){
      const hex=label.includes('-light-')?0xffd2ad:label.includes('-dark-')||label.includes('-repeat-')?0xb97950:skinBase(label[0])
      const expected=[hex>>16,(hex>>8)&255,hex&255]
      const parts=['face','neck','leftHand','rightHand']
      if(!/-(coat|long)$/.test(label))parts.push('arm')
      if(!label.endsWith('-far'))parts.push('leg')
      for(const part of parts){
        assert(count[part]>4,`${label} missing ${part}`)
        check('target',gap(rgb[part],expected),10,`${label} ${part}`)
      }
    }
  }
  for(const sex of ['M','F']){
    for(const key of ['dark','light','repeat']){
      const near=pick(`${sex}-${key}-near`),back=pick(`${sex}-${key}-back`),far=pick(`${sex}-${key}-far`)
      assert.deepEqual(back.rgb,near.rgb)
      for(const part of ['face','neck','leftHand','rightHand','arm']){
        check('neutralLOD',gap(near.rgb[part],far.rgb[part]),10,`${sex} ${key} ${part}`)
        if(key!=='repeat')check('dayLOD',gap(pick(near.label,'day').rgb[part],pick(far.label,'day').rgb[part]),18,`${sex} ${key} ${part}`)
      }
      if(key==='repeat')for(const view of ['near','far','coat'])assert.deepEqual(pick(`${sex}-repeat-${view}`).rgb,pick(`${sex}-dark-${view}`).rgb)
    }
    for(const view of ['near','far','coat']){
      const dark=pick(`${sex}-dark-${view}`),light=pick(`${sex}-light-${view}`)
      for(const part of view==='far'?['shirt']:['shirt','bottom','eyes','lips']){
        assert(dark.count[part]>4,`${sex} ${view} missing ${part}`)
        check('protected',gap(dark.rgb[part],light.rgb[part]),2,`${sex} ${view} ${part}`)
      }
    }
    assert.deepEqual(pick(`${sex}-short`).rgb,pick(`${sex}-again`).rgb)
  }
  console.log(JSON.stringify({sha256,version,clips,frames:rows.length,maxima,rows:process.argv.includes('--json')?rows:undefined},null,2))
}finally{await browser.close()}
