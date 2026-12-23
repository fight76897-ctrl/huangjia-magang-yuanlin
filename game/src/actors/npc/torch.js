// A guard's torch: a lamp in the hand, a soft cone in the air and the patch of
// light where the cone meets the ground. All three follow one direction.
import * as T from 'three'
import {armReach} from '../rig/arm-reach.js'

const half=.17,reach=7.5
let shared
function kit(){
  if(shared)return shared
  // Bright near the lamp, gone at the far end and at the edges.
  const cone=new T.CylinderGeometry(.03,Math.tan(half)*reach,reach,40,12,true).translate(0,-reach/2,0).rotateX(-Math.PI/2).rotateY(Math.PI)
  const air=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
    uniforms:{power:{value:.85}},
    vertexShader:'varying vec3 vN;varying vec3 vV;varying float vD;void main(){vD=-position.z/'+reach.toFixed(1)+';vec4 p=modelViewMatrix*vec4(position,1.);vN=normalMatrix*normal;vV=-p.xyz;gl_Position=projectionMatrix*p;}',
    fragmentShader:'uniform float power;varying vec3 vN;varying vec3 vV;varying float vD;void main(){float face=abs(dot(normalize(vN),normalize(vV)));float a=power*pow(face,1.6)*pow(1.-clamp(vD,0.,1.),1.9);gl_FragColor=vec4(vec3(1.,.93,.74)*a,a);}'})
  const n=96,data=new Uint8Array(n*n*4)
  for(let i=0;i<n*n;i++){
    const x=(i%n+.5)/n*2-1,y=Math.floor(i/n)/n*2-1,r=Math.min(1,Math.hypot(x,y)),core=Math.exp(-r*r*7),v=(.62*core+.38*Math.pow(1-r,1.4)+.10*Math.exp(-((r-.74)**2)*90)*(1-r))*(1-T.MathUtils.smoothstep(r,.86,1))
    data.set([255,240,205,Math.round(255*Math.min(1,v))],i*4)
  }
  const map=new T.DataTexture(data,n,n);map.magFilter=map.minFilter=T.LinearFilter;map.colorSpace=T.SRGBColorSpace;map.needsUpdate=true
  const pool=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity:.95,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,fog:false})
  const body=new T.MeshStandardMaterial({color:0x20262a,roughness:.45,metalness:.5}),glass=new T.MeshBasicMaterial({color:0xfff6da})
  return shared={cone,air,pool,body,glass,plane:new T.PlaneGeometry(2,2).rotateX(-Math.PI/2),
    grip:new T.CylinderGeometry(.017,.017,.15,14).rotateX(Math.PI/2),head:new T.CylinderGeometry(.031,.021,.055,18).rotateX(-Math.PI/2).translate(0,0,-.10),lens:new T.CircleGeometry(.028,18).rotateY(Math.PI).translate(0,0,-.128)}
}
export function torch(scene,name='PatrolTorch'){
  const s=kit(),lamp=new T.Group(),mesh=(g,m,parent)=>{const o=new T.Mesh(g,m);parent.add(o);return o}
  lamp.name=name;mesh(s.grip,s.body,lamp);mesh(s.head,s.body,lamp);mesh(s.lens,s.glass,lamp)
  const beam=mesh(s.cone,s.air,lamp);beam.position.z=-.125;beam.renderOrder=6;beam.frustumCulled=false
  const pool=mesh(s.plane,s.pool,scene);pool.name=name+'Pool';pool.renderOrder=4
  scene.add(lamp)
  const hand=new T.Vector3(),pole=new T.Vector3(),dir=new T.Vector3(),thumb=new T.Vector3(),at=new T.Vector3()
  let arms,model,yaw=0,pitch=.38,until=0
  return {lamp,pool,
    hide(){lamp.visible=pool.visible=false},
    // Call after the guard is posed. `watch` is somebody worth a closer look.
    update(t,dt,guard,floor,watch){
      const {root}=guard,p=root.position,skin=guard.model?.skin
      const heading=root.rotation.y
      let wantYaw=.30*Math.sin(t*.9+guard.seed)+.12*Math.sin(t*2.3),wantPitch=.36+.05*Math.sin(t*1.3+guard.seed)
      if(watch){
        const dx=watch.x-p.x,dz=watch.z-p.z,d=Math.hypot(dx,dz),a=Math.atan2(-dx,-dz)-heading,turn=Math.atan2(Math.sin(a),Math.cos(a))
        if(d<11&&d>1&&Math.abs(turn)<1.0){wantYaw=turn;wantPitch=Math.atan2(.38,d)+.05;until=t}
      }
      const k=1-Math.exp(-6*Math.min(dt,.1));yaw+=(wantYaw-yaw)*k;pitch+=(wantPitch-pitch)*k
      const a=heading+yaw,c=Math.cos(pitch);dir.set(-Math.sin(a)*c,-Math.sin(pitch),-Math.cos(a)*c)
      hand.set(.25,1.08,-.33).applyQuaternion(root.quaternion).multiplyScalar(root.scale.y).add(p)
      if(skin&&guard.range<24){
        if(model!==skin){model=skin;arms=armReach(root,skin)}
        root.updateMatrixWorld(true)
        const wrist=arms.reach('R',hand,pole.set(.55,-1,.35).applyQuaternion(root.quaternion))
        thumb.set(0,1,0);at.copy(dir);arms.palm('R',thumb,at)
        hand.copy(wrist).addScaledVector(dir,.085)
      }
      lamp.visible=true;lamp.position.copy(hand);lamp.lookAt(at.copy(hand).sub(dir))
      // The cone cuts the ground in an ellipse.
      const y=floor?floor(p.x+dir.x*3,p.z+dir.z*3):p.y,h=Math.max(.2,hand.y-y),near=h/Math.tan(Math.min(1.45,pitch+half)),far=Math.min(reach+1.5,h/Math.tan(Math.max(.10,pitch-half)))
      const mid=(near+far)/2,len=(far-near)/2
      pool.visible=true;pool.position.set(hand.x-Math.sin(a)*mid,y+.035,hand.z-Math.cos(a)*mid);pool.rotation.y=a;pool.scale.set(Math.hypot(h,mid)*Math.tan(half)*1.12,1,len)
      return t-until<.2
    }}
}
