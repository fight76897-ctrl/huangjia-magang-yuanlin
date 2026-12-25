import * as T from 'three'
import {part} from '../../actors/avatar/avatar-mesh.js'
import {gunPose} from '../../actors/animation/upper-body.js'

const black=0x202327,steel=0x575b60,ivory=0xa7a79f,brass=0x937248,white=new T.Color(0xf8efe3)
const finish={rocket:0x646348,dart:0x444e57,bounce:0x87684a,pulse:0x414957,split:0x655c51}
const metalFinish=new T.MeshPhongMaterial({vertexColors:true,specular:0x55534e,shininess:32})

// Armour, rotating parts and emissive inserts are each one draw, even for
// the multiple barrels. The cached geometry is shared between rounds.
function fittings(parent,kind,indicator,length){
  const color=finish[kind]
  const rotor=part(parent,'demolition-rotor-'+kind,({line,block,add})=>{
    const ring=(z,r,t,c)=>add(c,new T.TorusGeometry(r,t,5,18),new T.Vector3(0,0,-z))
    if(kind==='rocket'){
      ring(.74,.147,.018,black)
      for(let j=0;j<4;j++){
        const a=j*Math.PI/2+.785
        block(steel,.139*Math.cos(a),.139*Math.sin(a),-.715,.042,.145,.237,.012,[0,0,a])
        block(color,.161*Math.cos(a),.161*Math.sin(a),-.74,.016,.112,.122,.004,[0,0,a])
      }
    }else if(kind==='dart'||kind==='split'){
      const split=kind==='split',n=split?3:5,r=split?.098:.066,bore=split?.076:.029
      for(let i=0;i<n;i++){
        const a=i*2*Math.PI/n,x=Math.sin(a)*r,y=Math.cos(a)*r
        line(steel,[x,y,-.18],[x,y,-length],bore,bore,10)
        line(black,[x,y,-length+.08],[x,y,-length-.02],bore*1.1,bore*1.1,10)
        line(color,[x,y,-length+.102],[x,y,-length+.069],bore*1.13,bore*1.13,10)
        line(black,[x,y,-length-.024],[x,y,-length-.018],bore*.68,bore*.68,10)
      }
      ring(.39,bore+r,.016,ivory);ring(.28,bore+r,.027,black)
    }else if(kind==='bounce'){
      for(let j=0;j<3;j++)add(j===1?ivory:black,new T.TorusGeometry(.191,.015,6,22),new T.Vector3(0,.054,-.151),[0,j*Math.PI/3,0])
      ring(length-.066,.179,.019,black)
    }else{
      for(let i=0;i<3;i++){
        const a=i*Math.PI*2/3,x=Math.sin(a),y=Math.cos(a)
        line(steel,[x*.119,y*.119,-.43],[x*.171,y*.171,-.74],.019,.045)
        line(color,[x*.171,y*.171,-.74],[x*.171,y*.171,-.79],.028,.014)
      }
      ring(.43,.142,.018,brass)
    }
  },metalFinish)
  const lit=new T.MeshBasicMaterial({color:indicator,toneMapped:false})
  const inset=part(parent,'demolition-light-'+kind,({block,add,line})=>{
    const ring=(z,r,t)=>add(0xffffff,new T.TorusGeometry(r,t,6,22),new T.Vector3(0,0,-z))
    for(const s of [-1,1]){
      block(0xffffff,s*.086,.018,.161,.009,.012,.071,.003)
      block(0xffffff,s*.05,.081,.265,.013,.014,.024,.003)
    }
    if(kind==='rocket')ring(.56,.126,.006)
    if(kind==='dart')ring(.53,.108,.006)
    if(kind==='bounce')ring(.49,.17,.006)
    if(kind==='pulse'){line(0xffffff,[0,0,-.1],[0,0,-.721],.049,.033,16);ring(.673,.127,.008)}
    if(kind==='split')ring(.265,.186,.006)
  },lit)
  inset.castShadow=false
  return {rotor,lit}
}

export function tankTrim(tank){
  const axis=tank.root.getObjectByName('TankCannon'),rack=tank.root.getObjectByName('Turret')
  const sand=0xc9a46d,ochre=0x937044,dust=0xb48e58,iron=0x484944
  part(rack,'demolition-turret-trim',({block,line})=>{
    for(const side of [-1,1]){
      for(const z of [.395,.846]){
        line(iron,[side*1.059,.375,z-.116],[side*1.059,.375,z+.116],.012)
        for(const d of [-.116,.116])block(ochre,side*1.053,.375,z+d,.037,.063,.034)
      }
      block(ochre,side*.618,.59,.752,.192,.058,.174,.008)
      block(iron,side*.618,.628,.752,.148,.049,.118)
      block(sand,side*.618,.661,.752,.184,.024,.162)
      for(let i=0;i<3;i++)line(i===1?iron:dust,[side*.51,.564,.889+i*.061],[side*.51,.58,.889+i*.061],.026,.026,8)
    }
  })
  const sleeve=part(axis,'demolition-cannon-sleeve',({line,block})=>{
    for(let i=0;i<4;i++){
      const z=-.194-i*.038,r=.161-i*.003
      line(i%2?ochre:dust,[0,0,z],[0,0,z-.023],r,r,20)
    }
    for(const side of [-1,1])for(const z of [-1.58,-1.77]){
      block(ochre,side*.132,.014,z,.016,.045,.074)
      line(iron,[side*.134,.014,z],[side*.145,.014,z],.011,.011,6)
    }
  })
  return recoil=>{sleeve.position.z=recoil}
}

// The grip follows the animated palm while the muzzle follows the sight.
export function handheld(group,hero,rounds){
  const root=new T.Group(),muzzle=new T.Object3D(),mount=new T.Vector3()
  root.name='Handheld';group.add(root);root.add(muzzle)
  let selected=null
  const models=rounds.map(({kind,color:indicator,name},i)=>{
    if(!i)return null
    const color=finish[kind]
    const length=[0,.87,.81,.53,.8,.73][i]
    const mesh=part(root,'demolition-body-'+kind,({block,line,egg})=>{
      const barrel=(tint,z,to,r,x=0,y=0)=>line(tint,[x,y,-z],[x,y,-to],r,r,12)
      block(black,0,-.08,0,.076,.2,.087,.009,[.2,0,0])
      block(steel,0,.006,.156,.095,.115,.31,.014)
      block(black,0,.012,.3,.113,.174,.051,.012)
      block(black,0,-.042,-.215,.1,.12,.32,.02)
      block(black,0,.024,.181,.166,.149,.243,.021)
      block(color,0,.084,.175,.152,.056,.239,.013)
      block(steel,0,.047,.321,.168,.179,.049,.016)
      for(const s of [-1,1]){
        block(ivory,.077*s,.054,.121,.02,.042,.128,.003)
        for(let j=0;j<4;j++)block(steel,.08*s,-.017,.099+j*.038,.017,.039,.017,.003,[.3,0,0])
      }
      if(kind==='rocket'){
        barrel(black,-.37,length,.112);barrel(color,-.16,.45,.118)
        for(const z of [-.32,.25,.62,.76])barrel(steel,z,z+.045,.131)
        line(black,[0,0,.27],[0,0,.435],.186,.127,16)
        barrel(brass,-.437,-.409,.197);barrel(black,-.443,-.431,.147)
        block(black,0,.15,-.08,.102,.084,.23,.01)
        barrel(0x607f8a,-.042,-.034,.036,0,.156)
        for(const side of [-1,1])for(let j=0;j<4;j++)block(black,side*.119,.001,-.041-j*.044,.019,.117,.022,.004,[.29,0,0])
      }else if(kind==='dart'){
        block(color,0,.01,-.12,.153,.169,.46,.019)
        block(steel,0,-.132,-.14,.07,.18,.092,.008,[-.13,0,0])
        barrel(black,.175,.344,.115);barrel(black,.484,.549,.111)
        block(black,0,.112,-.084,.12,.06,.36,.009)
        for(const side of [-1,1]){
          block(ivory,.082*side,.055,-.066,.025,.083,.212,.009,[-.09,0,0])
          block(black,.051*side,.155,.024,.019,.077,.05,.004)
        }
        block(0x344a50,0,.161,.03,.083,.067,.009)
        for(let j=0;j<4;j++)block(steel,0,.115,-.16-j*.044,.134,.075,.024,.005)
      }else if(kind==='bounce'){
        barrel(steel,-.05,length,.14);egg(color,0,.054,-.151,.176,.179,.176)
        barrel(black,.32,.46,.16);barrel(color,.46,length,.165)
        for(const side of [-1,1]){
          egg(ivory,side*.137,-.012,-.151,.071,.09,.119)
          egg(black,side*.19,-.012,-.151,.033,.054,.074)
          egg(color,side*.211,-.012,-.151,.024,.039,.045)
        }
      }else if(kind==='pulse'){
        barrel(black,-.066,.13,.152)
        for(let j=0;j<6;j++)barrel(j%2?steel:black,.105+.085*j,.135+.085*j,.132-j*.004)
        for(const s of [-1,1])block(black,s*.131,0,-.289,.041,.086,.43,.008)
      }else{
        barrel(black,-.035,.29,.177);barrel(color,.025,.16,.18)
        for(let j=0;j<8;j++)block(steel,.182*Math.sin(j*.7854),.182*Math.cos(j*.7854),-.083,.065,.029,.097,.006,[0,0,-j*.7854])
      }
      block(ivory,.057,.024,.14,.012,.056,.082,.002)
    },metalFinish)
    mesh.name=name;mesh.visible=false
    return {mesh,length,kind,color:indicator,...fittings(mesh,kind,indicator,length)}
  })
  const coils=new T.InstancedMesh(new T.TorusGeometry(.139,.009,6,20),new T.MeshBasicMaterial({color:0x9bb6ca,toneMapped:false}),6)
  for(let i=0;i<6;i++)coils.setMatrixAt(i,new T.Matrix4().makeTranslation(0,0,-.151-i*.085))
  coils.name='Charge rings';coils.frustumCulled=false;models[4].mesh.add(coils)
  const flare=new T.Mesh(new T.OctahedronGeometry(.13),new T.MeshBasicMaterial({toneMapped:false}))
  muzzle.add(flare);flare.visible=false
  function equip(i){
    selected=models[i]
    root.visible=!!models[i]
    models.forEach((m,j)=>{if(m)m.mesh.visible=i===j})
    if(!root.visible)return
    muzzle.position.set(0,0,-models[i].length-.04);flare.material.color.setHex(rounds[i].color)
  }
  function pose(yaw,pitch,kick,time=0,charge=0){
    const body=hero.root,model=hero.avatar?.model??body.getObjectByName('CampusAvatar')
    body.rotation.set(0,-yaw,0)
    gunPose(model,body,pitch)
    const palm=model?.getObjectByName('RPalm')
    if(palm)palm.getWorldPosition(root.position)
    else root.position.copy(body.position).add(mount.set(.18,1.2,-.36).applyQuaternion(body.quaternion))
    root.rotation.set(pitch+kick*.23,-yaw,0,'YXZ')
    root.position.add(mount.set(0,.083,kick*.19).applyQuaternion(root.quaternion))
    const {rotor,lit,kind,color}=selected
    rotor.rotation.z=kind==='rocket'?kick*.7:kind==='dart'?time*1.3-kick*15:kind==='pulse'?time*(1+charge):kind==='split'?kick*3:time
    rotor.position.z=kick*.27
    coils.count=kind==='pulse'?Math.round(charge*6):0
    lit.color.setHex(color).lerp(white,Math.min(1,kick*1.45+charge*.27))
    flare.visible=kick>.025;flare.scale.set(.64,.64,.7+kick*5)
  }
  function dispose(){
    root.removeFromParent();flare.geometry.dispose();flare.material.dispose()
    for(const model of models)model?.lit.dispose()
    coils.geometry.dispose();coils.material.dispose();coils.dispose()
  }
  return {root,muzzle,equip,pose,dispose}
}
