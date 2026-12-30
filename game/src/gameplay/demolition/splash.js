import * as T from 'three'
import {waterLevel} from '../../world/map/layout.js'

// The crest and droplets share one instanced batch; the expanding foam uses a
// second. A burst can replace the oldest wake without allocating a new mesh.
export function waterSpray({batch,add,commit,model},small){
  const limit=small?4:8,count=small?16:32,ringCount=small?2:3
  const slots=Array.from({length:limit},()=>({age:Infinity,x:0,z:0,size:0}))
  const drop=new T.SphereGeometry(1,small?6:9,6),vertices=drop.attributes.position
  for(let i=0;i<vertices.count;i++){
    const y=vertices.getY(i),width=.8-.36*y
    vertices.setXYZ(i,vertices.getX(i)*width,y,vertices.getZ(i)*width)
  }
  const spray=batch('Water spray',drop,
    new T.MeshBasicMaterial({transparent:true,opacity:.65,depthWrite:false}),limit*(count+7))
  const ring=new T.RingGeometry(.9,1,small?32:56).rotateX(-Math.PI/2)
  const fade=new T.InstancedBufferAttribute(new Float32Array(limit*ringCount),1).setUsage(T.DynamicDrawUsage)
  ring.setAttribute('strength',fade)
  const foam=batch('Water ripples',ring,new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`attribute float strength;
      varying float alpha;
      varying vec2 point;
      void main(){
        point=position.xz;alpha=strength;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying float alpha;
      varying vec2 point;
      void main(){
        float angle=atan(point.y,point.x);
        float edge=length(point)-.953+.007*sin(13.*angle)+.004*sin(31.*angle);
        float white=(1.-smoothstep(.003,.036,abs(edge)))*(.83+.17*sin(17.*angle));
        gl_FragColor=vec4(.76,.97,1.,alpha*white);
        #include <colorspace_fragment>
      }`}),limit*ringCount)
  foam.material.forceSinglePass=true;foam.renderOrder=4;spray.renderOrder=5
  let next=0,live=false
  function emit(p,power=1){
    const hit=slots[next];next=(next+1)%limit
    hit.x=p.x;hit.z=p.z;hit.age=0;hit.size=.75+Math.min(3,power)*.28;live=true
  }
  function update(dt,tier=0){
    if(!live)return
    live=false;foam.count=spray.count=0
    const n=count>>Math.min(tier,2),surface=waterLevel+.055
    for(const hit of slots){
      const t=hit.age+=dt
      if(t>=2.1)continue
      live=true
      const {x,z,size}=hit
      if(t<.62){
        const u=t/.62,crest=Math.sin(Math.PI*Math.sqrt(u))*size
        for(let i=0;i<7;i++){
          const a=i*2.4,r=i?(.17+u*1.1)*size:0,h=crest*(i?.84+.38*Math.sin(a*3):1.43)
          model.position.set(x+Math.sin(a)*r,surface+h*.68,z+Math.cos(a)*r)
          model.scale.set(.4*crest,h,.4*crest);model.rotation.set(i?.23+u*.48:.055,a,0,'YXZ')
          add(spray,spray.count,i%2?0xa0ecfa:0xeeffff)
        }
      }
      for(let i=0;i<n;i++){
        const a=2.4*i,v=4.6+6.1*(i%7)/6,h=t*(v-8*t)*size
        if(h<=0)continue
        const r=(.17+t*(1.7+i%5*.7))*size,w=(.044+.023*(i%3))*size
        model.position.set(x+Math.sin(a)*r,surface+h,z+Math.cos(a)*r)
        model.rotation.set(Math.atan2(2.7,v-16*t),a,0,'YXZ');model.scale.set(w,w*2.5,w)
        add(spray,spray.count,i%3?0xf6ffff:0x87dcf8)
      }
      for(let i=0;i<ringCount;i++){
        const u=(t-i*.18)/1.74
        if(u<=0||u>=1)continue
        const r=size*(.4+u*(6.6-1.8*u))
        fade.setX(foam.count,(1-u*u)*(.94-i*.1))
        model.position.set(x,surface+.012*i,z);model.rotation.set(0,i*.37,0);model.scale.set(r,1,r)
        add(foam,foam.count)
      }
    }
    if(spray.count)commit(spray)
    if(foam.count){fade.needsUpdate=true;commit(foam)}
  }
  function reset(){for(const hit of slots)hit.age=Infinity;next=foam.count=spray.count=0;live=false}
  return {emit,update,reset}
}
