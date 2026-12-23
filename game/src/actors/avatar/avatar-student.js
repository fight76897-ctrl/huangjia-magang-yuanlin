import {joint,part,geometry,tint} from './avatar-mesh.js'
import {portrait} from './avatar-portrait.js'
import {backpack} from '../wardrobe/avatar-gear.js'
import {thigh,shin,pedalX,soleOffset,shoeCenter} from '../../vehicles/bicycle/cycling.js'

export const upper=.307,fore=.276
const ink=0x1a2b39,ivory=0xfff7e5,amber=0xe6a14e,teal=0x207570
const sides=[-1,1]

function outfit(m,look){
  const {loft,block,surface}=m,{shirt,pants,skin,hero,style,trim}=look
  const polo=hero||style===3,layered=style===1||style===4
  const seam=tint(shirt,ink,.18),shade=tint(skin,0x843923,.39)
  loft(pants,[[-.076,.131,.077,.009],[-.042,.169,.106,.01],[.025,.174,.108,.003],
    [.102,.151,.097]],12,.82)
  const cloth=[[.018,.188,.127,0,0,seam],[.026,.192,.132],[.044,.19,.129],
    [.05,.187,.126,0,0,seam],[.056,.188,.128],[.082,.19,.13,.002],
    [.119,.181,.123],[.219,.16,.11],[.288,.166,.117,-.004],[.372,.189,.13,-.008],
    [.426,.194,.122,-.004],[.471,.197,.108],[.495,.173,.092],
    polo?[.518,.11,.08,-.004]:[.509,.115,.072,-.004],[.529,.066,.057,-.006]]
  loft(shirt,cloth,16,.87)
  // Follow the same superellipse as the fabric, even over the waist folds.
  function front(x,y){
    const k=cloth.findIndex(row=>row[0]>=y),a=cloth[k-1],b=cloth[k]
    const at=([,w,d,z=0])=>z-d*Math.max(0,1-Math.abs(x/w)**(2/.87))**(.87/2)
    return at(a)+(at(b)-at(a))*(y-a[0])/(b[0]-a[0])-.002
  }
  loft(skin,[[.49,.079,.069,-.009,0,shade],[.538,.057,.055,-.01],
    [.579,.052,.051,-.012,0,shade],[.645,.057,.056,-.017,0,shade]],12)
  if(polo){
    loft(trim,[[.5,.096,.088,-.007],[.521,.086,.081,-.008],
      [.535,.074,.071,-.009],[.538,.062,.059,-.01,0,shirt]],20)
    const edge=tint(trim,ink,.35)
    const lapel=[[.448,.057,.059],[.473,.027,.076],[.494,.006,.093],
      [.514,.026,.099],[.531,.049,.072]]
    for(const s of sides){
      surface(trim,5,lapel.length-1,(u,v,i,j)=>{
        const [y,l,r]=lapel[j],x=s*(l+(r-l)*u)
        const z=front(x,Math.min(y,.524))-.006-.009*Math.sin(u*Math.PI)
        return [x,y,z,u===1||v===0?edge:trim]
      },false,s<0)
    }
    surface(shirt,4,3,(u,v,i,j)=>{
      const x=(u-.5)*.024,y=[.395,.426,.471,.502][j]
      return [x,y,front(x,y),u===0||u===1?seam:shirt]
    })
    for(const y of [.42,.459])block(trim,0,y,front(0,y)-.002,.008,.008,.004,0,[.31,0,.785])
  }else if(layered){
    const inset=[.066,.066,.061,.059,.059,.054,.049,.045,.041,.036,.034,.052,.061]
    surface(ivory,6,inset.length-1,(u,v,i,j)=>{
      const y=Math.max(.019,cloth[j][0]),t=u*2-1,x=t*inset[j]
      return [x,y,front(x,y)-.002,Math.abs(t)===1?seam:ivory]
    })
  }else if(style===2||style===0){
    for(const start of [.333,.351])surface(trim,12,1,(u,v)=>{
      const x=(u-.5)*.26,y=start+.008*v
      return [x,y,front(x,y)]
    })
  }
  if(!polo){
    const neck=[[.509,.107,.095,.026],[.524,.093,.087,.016],[.535,.074,.071,0],[.538,.056,.054,0]]
    surface(trim,24,neck.length-1,(u,v,i,j)=>{
      const a=u*2*Math.PI,c=Math.cos(a),[base,w,d,drop]=neck[j]
      const x=w*Math.sin(a),y=base-drop*Math.max(0,c)**2,z=-.009-c*d*(c<0?.85:1)
      return [x,y,j<2&&c>.01?Math.min(z,front(x,y)-.008):z,j===3?shirt:trim]
    },true)
  }
  if(hero||style===5){
    block(trim,-.069,.386,-.132,.042,.048,.006,0,[0,.21,0])
    block(ivory,-.07,.39,-.137,.024,.007,.003,0,[0,.21,0])
    block(ivory,-.07,.39,-.137,.007,.024,.003,0,[0,.21,0])
    block(amber,-.07,.37,-.137,.026,.004,.003,0,[0,.21,0])
  }
  if(!look.noPack)backpack(m,look)
}

function arms({arm,elbow,hand,side:s},{shirt,skin,hero,trim,style}){
  const rolled=style===1||style===4,raglan=style===2||style===5
  const shade=tint(skin,0x96382a,.21),cuff=rolled?ivory:trim
  part(arm,`sleeve:${shirt}:${skin}:${hero}:${style}:${s}`,({loft,egg})=>{
    const hem=rolled?-.238:-.2,cloth=raglan?trim:shirt
    loft(cloth,[[hem,.063,.069,0,-s*.027,cuff],[hem+.012,.065,.071,0,-s*.028,cuff],
      [hem+.016,.066,.072,0,-s*.029,ivory],[hem+.021,.066,.072,0,-s*.029,ivory],
      [hem+.025,.065,.071,0,-s*.03,cuff],[hem+.03,.064,.07,0,-s*.03],
      [-.102,.068,.081,0,-s*.04],[-.058,.067,.081,0,-s*.049],
      [-.022,.058,.069,0,-s*.061],[-.003,.042,.051,0,-s*.07],[.003,.022,.031,0,-s*.079]],10)
    loft(skin,[[-upper,.043,.043,0,-s*.021],[-.272,.043,.047,0,-s*.023],
      [-.222,.051,.054,0,-s*.026,shade],[-.182,.053,.055,0,-s*.029,shade]],10)
    egg(skin,-s*.021,-upper,0,.043,.045,.045)
  })
  function forearm({loft,block},gripping){
    const x=gripping?0:-s*.025
    loft(skin,[[-.263,.029,.032,0,x],[-.223,.028,.032,0,x],
      [-.168,.031,.035,0,x],[-.083,.042,.045,.003,-s*.017],
      [-.041,.045,.046,.002,-s*.021],[0,.042,.042,0,-s*.021]],10)
    if(s<0){
      loft(ink,[[-.221,.033,.036,0,x],[-.198,.034,.037,0,x]],10)
      block(ink,x-.032,-.209,0,.012,.035,.033)
      block(0x7fc0b5,x-.039,-.209,0,.003,.024,.022)
    }
  }
  const sleeve=part(elbow,`cuff:${skin}:${s}`,m=>forearm(m,true)),bare=sleeve.geometry
  // A relaxed palm follows the forearm. Only the grip needs a separate pivot.
  const relaxed=geometry(`relaxed:${skin}:${s}`,m=>{
    forearm(m,false)
    m.loft(skin,[[-.307,.018,.036,.001,-s*.026,shade],[-.289,.023,.04,0,-s*.024],
      [-.264,.025,.036,0,-s*.024],[-.244,.026,.03,0,-s*.025]],10)
    for(let i=0;i<4;i++){
      const z=(i-1.5)*.018,length=[.05,.056,.052,.039][i]
      m.strand(skin,[[-s*.024,-.292,z,.012,.012],[-s*.025,-.311,z,.011,.01],
        [-s*.034,-.299-length*.82,z+.002,.009,.009],[-s*.043,-.299-length,z+.003,.006,.007,shade],
        [-s*.046,-.3-length,z+.003,.001,.001,shade]],6,[0,0,1])
    }
    m.strand(skin,[[-s*.031,-.266,-.022,.015],[-s*.043,-.282,-.036,.014],
      [-s*.051,-.301,-.043,.011],[-s*.052,-.313,-.04,.008],[-s*.052,-.316,-.04,.001]],7)
  })
  // Finger pads close around the bar in local YZ, leaving the X axis free.
  const palm=part(hand,`hand:${skin}:${s}`,({egg,strand})=>{
    egg(skin,0,.024,-.016,.045,.033,.033,[.42,0,0])
    for(let i=0;i<4;i++){
      const x=s*(i-1.5)*.019
      strand(skin,[[x,.018,-.026,.014,.012],[x,-.006,-.033,.013,.011],
        [x,-.027,-.019,.012,.011],[x,-.031,.006,.01,.009],
        [x,-.021,.022-i*.002,.008,.008,shade],[x,-.017,.023-i*.002,.001,.001,shade]],6,[1,0,0])
    }
    strand(skin,[[-s*.029,.037,-.008,.016],[-s*.04,.028,.014,.015],
      [-s*.036,.011,.031,.013],[-s*.021,-.006,.031,.009],[-s*.018,-.01,.029,.002]],7,[1,0,0])
  })
  const closed=palm.geometry
  return gripping=>{
    sleeve.geometry=gripping?bare:relaxed
    palm.visible=!!gripping
    if(hero)palm.geometry=gripping==='peace'?geometry(`peace:${skin}`,({egg,line})=>{
      egg(skin,0,.025,0,.043,.047,.023)
      for(const side of sides){
        line(skin,[side*.011,.05,0],[side*.035,.123,0],.009,.012)
        egg(skin,side*.035,.123,0,.009,.01,.009)
        egg(skin,side*.02,.043,-.02,.014,.024,.012)
      }
      egg(skin,-.011,.027,-.029,.032,.012,.011,[0,0,.31])
    }):closed
  }
}

function legs({leg,knee,foot,side:s},{pants,hero}){
  const edge=tint(pants,ink,.37),accent=hero?0xc65735:edge,x=-s*.023
  part(leg,`thigh:${pants}:${s}`,({loft,egg})=>{
    loft(pants,[[-thigh,.068,.069,0,x],[-.36,.071,.076,-.003,x],[-.23,.083,.089,-.004,x],
      [-.11,.092,.102,-.007,x],[-.04,.09,.103,.002,x],[.02,.081,.087,0,x],
      [.071,.056,.066,0,x],[.088,.037,.046,0,x]],12,.91)
    egg(pants,x,-thigh,0,.069,.066,.07)
  })
  part(knee,`calf:${pants}:${s}`,({loft})=>{
    loft(pants,[[-shin-.017,.043,.044,0,0,ivory],[-.347,.043,.046,0,0,ivory],
      [-.34,.055,.055,0,0,edge],[-.316,.057,.06,0,0,edge],[-.312,.055,.058],
      [-.296,.06,.063,.001,-s*.004],[-.25,.058,.062,.003,-s*.009],
      [-.129,.067,.077,.008,-s*.017],[-.048,.066,.069,.001,x],[0,.068,.069,0,x]],10,.9)
  })
  part(foot,`sneaker:${accent}`,({loft,line,block})=>{
    loft(ivory,[[-soleOffset,.057,.143,-shoeCenter,0,ink],[-.1,.061,.149,-shoeCenter,0,ink],
      [-.097,.063,.15,-shoeCenter],[-.076,.064,.151,-shoeCenter],
      [-.072,.062,.149,-shoeCenter,0,0xcdd2ce],[-.063,.061,.146,-shoeCenter,0,0xe7ebe7],
      [-.041,.058,.132,-.044,0,0xe7ebe7],[-.022,.056,.096,-.017],
      [.005,.055,.073,.002],[.02,.052,.057,.003]],12,.63)
    block(accent,0,-.022,.079,.073,.029,.012,0,[.26,0,0])
    for(const s of sides){
      line(accent,[s*.057,-.023,-.02],[s*.06,-.059,-.078],.006,.007,5)
      line(accent,[s*.057,-.023,.009],[s*.062,-.059,-.047],.006,.007,5)
    }
    for(let i=0;i<3;i++)line(0xfffdf4,[-.028,.001-i*.011,-.077-i*.021],[.028,.001-i*.011,-.077-i*.021],.004,.004,5)
  })
}

export function makeStudent(frame,shirt,bag,hero,variant){
  const style=hero?0:variant%6
  const skin=[0xf4d2bd,0xf8d9c8,0xe9bd9f,0xfaddcf][variant%4]
  const hair=[0x2b2123,0x412a26,0x221f23][variant%3]
  const pants=[0x28384e,0x476478,0x303143,0x75685c][variant%4]
  const trim=hero?teal:tint(shirt,ink,style===2||style===5?.77:.46)
  const look={shirt,bag,hero,style,skin,hair,pants,trim}
  const body=joint(frame,'Torso',0,.9),head=joint(body,'Head',0,.657,-.019)
  const torsoKey=`torso:${shirt}:${bag}:${skin}:${pants}:${hero}:${style}`
  const torso=part(body,torsoKey,m=>outfit(m,look))
  const face=part(head,`face:${style}:${skin}:${hair}:${style===2?bag:0}:${hero}`,m=>portrait(m,look))
  face.name='Portrait';face.scale.setScalar(.001);face.position.set(0,.045,-.01)
  let appearance,female=false
  if(hero){
    const original=face.geometry,packed=torso.geometry
    const tied={...look,hero:false,style:1,hair:0x42292b}
    let smile=false,noPack=false
    function refresh(){
      face.geometry=!female&&!smile?original:geometry(`hero:${skin}:${female}:${smile}`,
        m=>portrait(m,{...(female?tied:look),smile}))
      face.updateMorphTargets()
    }
    face.userData.setGender=value=>{female=value;refresh()}
    appearance=(happy,lying)=>{
      if(smile!==happy){smile=happy;refresh()}
      if(noPack!==lying){
        noPack=lying
        torso.geometry=lying?geometry(torsoKey+':rest',m=>outfit(m,{...look,noPack})):packed
      }
    }
  }
  const limbs=sides.map(side=>{
    const prefix=side>0?'Right':'Left'
    const arm=joint(body,prefix+'Shoulder',.253*side,.505),elbow=joint(arm,prefix+'Elbow',0,-upper)
    const hand=joint(elbow,prefix+'Hand',0,-fore)
    const leg=joint(frame,prefix+'Hip',pedalX*side,.91),knee=joint(leg,prefix+'Knee',0,-thigh)
    const foot=joint(knee,prefix+'Foot',0,-shin)
    const limb={arm,elbow,hand,leg,knee,foot,side,angles:{}}
    limb.grip=arms(limb,look);legs(limb,look)
    return limb
  })
  return {body,head,limbs,face,appearance,get female(){return female}}
}
