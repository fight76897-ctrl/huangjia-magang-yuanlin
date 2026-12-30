import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {build} from 'vite'
import {PNG} from 'pngjs'
import production from '../../tools/build/vite.config.js'

const out=process.env.FRIEND_SCENES_OUT||'local/test-output/semester/friends'
mkdirSync(out,{recursive:true})
const probe={name:'friend-scenes',enforce:'pre',transform(code,id){
  if(!id.endsWith('/src/core/main.js'))return
  const marker='renderer.setAnimationLoop(frame)'
  assert(code.includes(marker))
  return `import {seeded as sceneSeed} from '../shared/utils/random.js'\n`+code.replace(marker,`window.friends={T,state,scene,camera,renderer,hero,sites,enter,residents,life:socialLife,sceneSeed,
    light(){sky(t,camera.position,dusk,state,heading)},run(n){frame(prev+n*1000)}};Object.assign(state,{hour:10,timeScale:0,syncClock:false,quiet:false,crowdDensity:1,weather:0,quality:2,autoQuality:false});frame(prev+16)`)
}}
const {output}=await build({...production,configFile:false,logLevel:'error',cacheDir:out+'/vite',plugins:[probe,...production.plugins],
  build:{...production.build,write:false,emptyOutDir:false,outDir:out}})
const html=output.find(f=>f.fileName==='index.html').source
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
const errors=[],report=[]
try{
  for(const [width,height] of [[1152,720],[390,844]]){
    const page=await browser.newPage({viewport:{width,height},hasTouch:width<500})
    page.on('pageerror',e=>errors.push(e.message))
    await page.route('**/*',r=>r.request().isNavigationRequest()?r.fulfill({contentType:'text/html',body:html}):r.abort())
    await page.goto('https://classmates.test/#north',{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>window.friends&&document.querySelector('#load[hidden]'),null,{timeout:90000})
    await page.evaluate(()=>{
      const {T,state,life,scene,hero,camera,renderer}=friends
      const v=(...args)=>new T.Vector3(...args)
      hero.root.visible=false
      window.shoot=(group,target,eye)=>{
        const stage=state.inside?.scene??scene
        hero.root.visible=false;camera.position.copy(eye);camera.lookAt(target);camera.updateMatrixWorld()
        if(!state.inside)friends.light()
        const canvas=document.createElement('canvas');canvas.width=320;canvas.height=240
        const ctx=canvas.getContext('2d',{willReadFrequently:true})
        function pixels(){renderer.render(stage,camera);ctx.drawImage(renderer.domElement,0,0,320,240);return ctx.getImageData(0,0,320,240).data}
        const before=pixels(),roots=group.map(o=>o.root??o),vis=roots.map(o=>o.visible)
        roots.forEach(o=>o.visible=false);const after=pixels()
        roots.forEach((o,i)=>o.visible=vis[i]);renderer.render(stage,camera)
        let changed=0
        for(let i=0;i<before.length;i+=4)if(Math.abs(before[i]-after[i])+Math.abs(before[i+1]-after[i+1])+Math.abs(before[i+2]-after[i+2])>27)changed++
        return {changed,error:renderer.getContext().getError(),png:renderer.domElement.toDataURL()}
      }
      window.focusOn=(actors,h=1.1,yaw=0,d=3)=>{
        const mid=actors.reduce((p,o)=>p.add(o.root.position),v()).divideScalar(actors.length);mid.y+=h
        d*=camera.aspect<1?1.57:1
        return [mid,mid.clone().add(v(-Math.sin(yaw)*d,.43,-Math.cos(yaw)*d))]
      }
      window.atTime=(point,t,hour=10,wet=false)=>{
        Object.assign(state,{hour,raining:wet,weather:wet?2:0,paused:false})
        state.pos.set(point.x+3,0,point.z+3)
        for(let i=20;i>=0;i--)life.update(t-i*.05,.05,state)
      }
    })
    async function capture(name,fn,arg){
      const {png,...data}=await page.evaluate(fn,arg)
      const buf=Buffer.from(png.split(',')[1],'base64'),image=PNG.sync.read(buf)
      writeFileSync(`${out}/${width}-${name}.png`,buf)
      report.push({name,width,...data});console.log(width,name,data)
      assert(data.changed>100&&new Set(image.data).size>100&&data.error===0,name)
      assert.deepEqual(errors,[])
      return data
    }
    // Casting happens on arrival, not by time of day. Only seed that update;
    // the production walk cycle stops between seconds 9 and 14 even at noon.
    for(const [name,hour,time,seed] of [['walk',12,6,1],['kiss',17,12,1],['umbrella',17,12,1],['kiss-mm',18,12,36],['kiss-ff',20,12,4]]){
      const r=await capture(name,([name,hour,time,seed])=>{
        const {life,state,T}=friends,cast=life.walking
        atTime({x:20,z:0},2,hour)
        const random=Math.random,wet=name==='umbrella'
        state.pos.set(94,0,-343);state.raining=wet;state.weather=wet?2:0
        try{
          Math.random=friends.sceneSeed(seed)
          cast.update(time-1.05,.05,state.pos,state.pos,state)
        }finally{Math.random=random}
        atTime({x:91,z:-346},time,hour,wet)
        const [a,b]=cast.people,v=new T.Vector3(),axis=v.subVectors(b.root.position,a.root.position)
        const lip=p=>p.head.localToWorld(new T.Vector3(0,.015,p.female?-.095:-.09))
        for(const p of cast.people){
          const hip=p.root.getObjectByName('Pelvis').getWorldPosition(new T.Vector3()),chest=p.chest.getWorldPosition(new T.Vector3())
          const head=p.head.getWorldPosition(new T.Vector3()),rise=head.y-hip.y
          // People differ in height, and the shorter one stands on tiptoe for a kiss.
          const k=p.root.scale.y
          if(rise<.56*k||chest.y-hip.y<.249*k||p.root.position.y<-.03||p.root.position.y>.055)throw Error('Unsafe posture at '+name+' '+rise)
        }
        return {...shoot([cast.group],...focusOn(cast.people,1.14,Math.atan2(-axis.z,axis.x)+.21,2.55)),
          phase:cast.phase,cast:cast.people.map(p=>p.female?'F':'M').join(''),gap:lip(a).distanceTo(lip(b)),umbrella:cast.umbrella.visible}
      },[name,hour,time,seed])
      assert.equal(r.phase,name.split('-')[0]);assert.equal(r.umbrella,name==='umbrella')
      if(name.startsWith('kiss')){assert(r.gap<.012);assert.equal(r.cast,name.split('-')[1]?.toUpperCase()??'MF')}
    }
    for(const [name,time] of [['class',3],['greeting',7],['phone',12],['chat',15.5],['return',28]]){
      const data=await capture(name,t=>{
        const g=friends.life.friends.classes[0];atTime(g.spot,t)
        const yaw=g.people[0].root.rotation.y
        return {...shoot([g.group],...focusOn(g.people.slice(0,2),1.18,yaw+.14,2.55)),phase:g.phase,phone:!!g.people[1].phone?.visible}
      },time)
      assert.equal(data.phase,name);assert.equal(data.phone,name==='phone')
    }
    for(const [id,phase,t] of [[0,'discussion',10],[1,'reading',4],[2,'discussion',11],[3,'reading',4],[4,'photo',9],[4,'drink',15],[5,'chat',3]]){
      const data=await capture('bench-'+id+'-'+phase,([id,t])=>{
        const g=friends.life.friends.groups[id],b=g.bench;atTime(b,t+21-id*4.3,[9,10.5,14,16.5,12,12][id])
        const seat=friends.life.onSit(b,t),gap=Math.min(...g.people.map(p=>Math.hypot(p.root.position.x-seat.x,p.root.position.z-seat.z)))
        return {...shoot([g.group],...focusOn(g.people,.96,-b.yaw+.15,1.95)),phase:g.phase,gap}
      },[id,t])
      assert.equal(data.phase,phase);assert(data.gap>.54)
    }
    for(const [site,room,time,name] of [[1,'自习室',3.7,'pages'],[1,'研讨室 1',11,'discussion'],[17,'4102 教室',11,'lecture'],
      [14,'一楼餐厅',1,'queue'],[14,'一楼餐厅',7,'tray'],[14,'一楼餐厅',16,'eating']]){
      const data=await capture(name,([site,room,t])=>{
        const {sites,enter,state,residents,run}=friends
        state.hour=site===14?12:10
        if(state.inside?.room!==room){enter(sites[site],room);run(.04)}
        for(let j=8;j>=0;j--)residents.update(t-j*.05,state)
        const people=residents.people.filter(p=>p.root.visible),first=people[0]
        const group=site===14?[first]:people.slice(0,2)
        const aim=focusOn(group,site===14&&t<10?1.12:.98,t===1?1.94:first.root.rotation.y+.33,site===14&&t<10?3:2.35)
        if(site===1||site===17)aim[1].y+=1.25
        const picture=shoot(people,...aim)
        const actions=people.map(p=>p.activity)
        if(first.point){state.seat=first.point;residents.update(t+.4,state);state.seat=null;if(first.root.visible)throw Error('Occupied seat')}
        return {...picture,actions}
      },[site,room,time])
      assert(data.actions.includes(name==='pages'?'reading':site!==14?'discussion':name))
    }
    await page.close()
  }
}finally{
  await browser.close();writeFileSync(out+'/report.json',JSON.stringify({errors,report},null,2))
}
