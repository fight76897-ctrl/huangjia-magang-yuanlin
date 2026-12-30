import '../shared/utils/chinese-canvas.js'
import '../presentation/ui/style.css'
import {namedCampus} from '../actors/npc/named-campus.js'
import {createNpcReactions} from '../gameplay/social/npc-reactions.js'
import {stops} from '../narrative/characters/named-profiles.js'
import {bridgeVault,lakeJump,lakeWade,lakeExit,lakeReturn,canSwim} from '../physics/movement/lake-entry.js'
import {railVaultPose} from '../actors/animation/rail-vault.js'
import {campusSocial} from '../actors/npc/campus-social.js'
import {campusRhythm} from '../actors/npc/campus-rhythm.js'
import {clubActivities,createClubGames,isClubGame} from '../gameplay/sports/club-games.js'
import {tennisCourt} from '../gameplay/sports/court/racket-match.js'
import {settleEvent} from '../gameplay/social/student-union.js'
import {characterShadows} from '../presentation/lighting/character-shadows.js'
import {prepareCharacterLighting} from '../actors/avatar/avatar-runtime.js'
import {sanitize} from '../actors/wardrobe/character-editor.js'
import {fields,lowerFor} from '../actors/wardrobe/character-look.js'
import {cuts,migrateHair} from '../actors/wardrobe/hair-styles.js'
import * as T from 'three'
import { Capsule } from 'three/addons/math/Capsule.js'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { kit,vec } from '../shared/utils/draw.js'
import { architecture } from '../world/buildings/architecture.js'
import {gateController,checkpointClear} from '../world/buildings/gate-checkpoint.js'
import { atmosphere } from '../presentation/lighting/sky.js'
import { garden } from '../world/vegetation/garden.js'
import { ground,places,dock,sites,viewpoint,fieldViews,fieldView,danceRoom,teachingFloor } from '../world/map/places.js'
import {canStep,canRow,mooring,gateway,hong,tower,towerBase,nearPath,flagBase,chunfengSites,shopDoor,wishPoint,springWings,autumnWings,stairApproach,onEntranceLanding,onLakeSteps,waterLevel} from '../world/map/layout.js'
import {shopKeeper} from '../gameplay/shopping/convenience.js'
import {setWishText,hillHeight} from '../world/vegetation/wish-tree.js'
import {campusLife,impact,contactImpact,pathBikes} from '../physics/collision/life.js'
import {vehicleHull,speedKept} from '../physics/collision/vehicle-hull.js'
import {createDurability,createDriveEffects,createChase,motionAllowed,walkScale} from '../vehicles/driving/index.js'
import {crowds} from '../actors/npc/crowds.js'
import {athletes} from '../actors/npc/athletes.js'
import {overview} from '../presentation/camera/overview.js'
import {commerceDoors} from '../gameplay/shopping/commerce.js'
import {crankAngle} from '../vehicles/bicycle/cycling.js'
import {applyOcclusion} from '../shared/utils/static-mesh.js'
import {setWind} from '../world/props/courts.js'
import courtyardShadows from '../world/buildings/chunfeng-ao.json'
import { interior } from '../world/interiors/interior.js'
import { rowingBoat } from '../vehicles/boat/boat.js'
import { student,gaitPhase,prepareAvatar,swimRootDepth } from '../actors/player/people.js'
import {knockdown} from '../physics/impact/knockdown.js'
import {wildlife} from '../actors/animals/wildlife.js'
import {streets} from '../world/roads/streets.js'
import {groundcover} from '../world/vegetation/groundcover.js'
import {controller,stepSurface} from '../physics/movement/motion.js'
import {parking,surfaceAt,prepareFleet} from '../vehicles/traffic/rides.js'
import {buildWrapBay} from '../world/roads/wrap-bay.js'
import {poses,poseWheel} from '../gameplay/photography/poses.js'
import '../gameplay/photography/poses.css'
import {photography} from '../gameplay/photography/photography.js'
import {initEnvironment,advanceTime,isRaining} from '../presentation/weather/environment.js'
import {loadSettings,lookDelta} from '../gameplay/settings/settings.js'
import {classroomActions} from '../gameplay/study/classroom.js'
import {indoorLife,indoorContacts} from '../actors/npc/indoor-life.js'
import {traffic,roadVehicles} from '../vehicles/traffic/traffic.js'
import {stairwell} from '../world/interiors/stairwell.js'
import {buildRooftops,rooftops} from '../world/interiors/rooftop.js'
import {buildExercise,exerciseSession} from '../gameplay/sports/exercise.js'
import {wardrobe,deskDecor,outfits} from '../gameplay/dormitory/dorm.js'
import {dining} from '../gameplay/dormitory/eating.js'
import { interfaceFor } from '../presentation/ui/ui.js'
import { studyDesk } from '../gameplay/study/study.js'
import {labSideDoors,deckHeight,onDeck,linksFrom} from '../world/interiors/teaching-access.js'
import {guideByKey} from '../world/map/guide.js'
import {blackSwans} from '../actors/animals/black-swans.js'
import {campusCats,prepareCats} from '../actors/animals/campus-cats.js'
import {wetlandHerd,prepareHerd} from '../actors/animals/wetland-herd.js'
import {memories} from '../narrative/memories/encounters.js'
import {fitnessSession} from '../gameplay/sports/fitness.js'
import {basketballSession} from '../gameplay/sports/basketball.js'
import {danceSession} from '../gameplay/sports/dance-session.js'
import {sportSession} from '../gameplay/sports/outdoor-sports.js'
import {benchNear,benchSession} from '../gameplay/interaction/benches.js'
import {petSession} from '../gameplay/interaction/pet-session.js'
import {playerCar} from '../vehicles/car/player-car.js'
import {boardScooter} from '../vehicles/scooter/board-scooter.js'
import {nightEntries,windowSession,closedLibrary} from '../gameplay/interaction/night-entry.js'
import {patrol,posts,postView} from '../actors/npc/patrol.js'
import {createPursuit} from '../actors/npc/pursuit.js'
import {createInteractions} from '../gameplay/social/interactions.js'
import {createChat} from '../gameplay/social/chat.js'
import {createWeapons} from '../gameplay/weapons/weapons.js'
import {detentionScene} from '../presentation/camera/detention-scene.js'
import {campusRules,secretSequence,specialSequence} from '../gameplay/interaction/campus-rules.js'
import {createProgress} from '../gameplay/progression/index.js'
import {kitchenGarden} from '../gameplay/interaction/kitchen-garden.js'
import {missions} from '../gameplay/missions/missions.js'
import {races} from '../gameplay/missions/race.js'
import {createMultiplayer} from '../gameplay/multiplayer/multiplayer.js'
import {createVoice} from '../gameplay/multiplayer/voice.js'
import {DEFAULT_ICE} from '../gameplay/multiplayer/webrtc-room.js'
import {createParty} from '../gameplay/party/party.js'
import {demolition} from '../gameplay/demolition/session.js'
import {mountArsenal,soundForRound} from '../gameplay/demolition/arsenal.js'
import {bystanders} from '../gameplay/demolition/bystanders.js'
import {rideKind,isCar} from '../gameplay/multiplayer/seats.js'

const canvas=document.querySelector('#scene'),load=document.querySelector('#load')
const small=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>1
const bootStatus=document.querySelector('#bootStatus')
const clamp=T.MathUtils.clamp, pi=Math.PI
function capture(event){
  try{event.currentTarget.setPointerCapture(event.pointerId)}catch{
    // Some web views cancel a touch before its pointerdown handler finishes.
  }
}
function loadingStep(text){
  bootStatus.textContent=text
  return new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)))
}
function showLoadError(message){
  if(load.classList.contains('failed'))return
  load.classList.add('failed')
  document.querySelector('#overlay')?.close()
  document.body.classList.remove('playing')
  load.hidden=false
  const box=document.createElement('div'),text=document.createElement('p'),retry=document.createElement('button')
  box.className='welcome';text.textContent=message;retry.className='cmd';retry.textContent='重新载入'
  retry.onclick=()=>location.reload()
  box.append(text,retry);load.replaceChildren(box)
}
function showWelcome(){
  const enter=document.querySelector('#enterCampus')
  bootStatus.hidden=true
  enter.disabled=false
  const timer=setTimeout(finishWelcome,Math.max(4000,20000-performance.now()))
  function finishWelcome(){
    clearTimeout(timer)
    if(enter.isConnected)load.hidden=true
    load.removeEventListener('click',finishWelcome)
    removeEventListener('keydown',skipWelcome,true)
    removeEventListener('hashchange',finishWelcome)
  }
  function skipWelcome(event){
    if(event.ctrlKey||event.metaKey||event.altKey||event.key==='Tab')return
    finishWelcome()
    if(['Enter','Space','Escape'].includes(event.code)){
      event.preventDefault();event.stopImmediatePropagation()
    }
  }
  load.addEventListener('click',finishWelcome)
  addEventListener('keydown',skipWelcome,true)
  addEventListener('hashchange',finishWelcome)
}
async function boot(){
  const context=canvas.getContext('webgl2',{antialias:!small,powerPreference:small?'default':'high-performance',alpha:true})
  if(!context)return showLoadError('当前浏览器无法启动 WebGL 2，请在 Safari 或 Chrome 中打开游戏网址。')
  const renderer=new T.WebGLRenderer({canvas,context,antialias:!small})
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();renderer.setAnimationLoop(null)
    showLoadError('图形资源已中断，请关闭其他大型页面后重新载入。')
  })
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(54,1,.075,330)
  const sky=atmosphere(scene,small),k=kit(scene)
  prepareFleet(k)
  if(small){
    await loadingStep('正在准备人物…')
    await prepareAvatar()
    await loadingStep('正在准备校园动物…')
    await prepareHerd();await prepareCats()
    await loadingStep('正在搭建校园…')
    await architecture(k)
    await loadingStep('正在布置道路与园林…')
  }else await Promise.all([architecture(k),prepareAvatar(),prepareHerd(),prepareCats()])
  buildRooftops(k)
  const exercisePoint=buildExercise(k)
  const trees=garden(k),boatUpdate=rowingBoat(scene,k)
  const vegetableGarden=kitchenGarden(scene,k,fieldView('garden'))
  k.placements.push(...streets(k))
  buildWrapBay(k)
  if(small)await loadingStep('正在准备漫游路线…')
  const world=k.finish(),plants=groundcover(scene,trees)
  const updateGate=gateController(scene)
  const nightEntriesBySite=await nightEntries(scene,sites,world)
  const swans=blackSwans(scene),cats=campusCats(scene),herd=wetlandHerd(scene),nature=wildlife(scene)
  applyOcclusion(scene,courtyardShadows)
  const nationalFlag=scene.getObjectByName('Administration_FiveStars')
  const hero=student(scene,0xfffbef,0x22475b,true)
  const car=playerCar(hero),ride=boardScooter(hero),head=hero.root.getObjectByName('Head')
  const memory=memories()
  migrateHair(memory)
  const clothes=wardrobe(hero.root,memory),meal=dining(hero)
  const lookData=hero.root.getObjectByName('Portrait').userData
  function gender(female){
    memory.set('female',female);lookData.setGender(female)
    const lower=lowerFor(lookData.lower,female)
    if(lookData.lower!=null&&lower!==lookData.lower){lookData.lower=lower;memory.set('lower',lower)}
  }
  gender(!!memory.get('female'))
  function look(){
    const data=sanitize(lookData,!!memory.get('female')),shirt=memory.get('shirt')
    if(!data.tint&&shirt&&outfits[shirt])data.tint=outfits[shirt][1]
    return data
  }
  const stored=Object.fromEntries(Object.keys(fields).map(k=>[k,memory.get(k)]))
  Object.assign(lookData,sanitize(stored,!!memory.get('female')))
  function applyLook(next){
    const before=look(),outfit=sanitize(next,!!memory.get('female'))
    for(const [key,value] of Object.entries(outfit)){lookData[key]=value;memory.set(key,value)}
    clothes.wear(0)
    rules.changeOutfit(state.inside,before,look())
  }
  function wear(index){
    const before=look()
    lookData.tint=0;memory.set('tint',0);clothes.wear(index)
    rules.changeOutfit(state.inside,before,look())
  }
  function hair(style){
    if(!Number.isInteger(style)||style<0||style>=cuts[+!!memory.get('female')].length)return
    hero.root.getObjectByName('Portrait').userData.hair=style;memory.set('hair',style)
  }
  function dress(key,value){
    if(!['layer','lower'].includes(key)||!Number.isInteger(value)||value<0||value>(key==='layer'?7:4))return
    if(key==='lower')value=lowerFor(value,!!memory.get('female'))
    const before=look()
    hero.root.getObjectByName('Portrait').userData[key]=value;memory.set(key,value)
    rules.changeOutfit(state.inside,before,look())
  }
  const guide=student(scene,0x74aaa6,0x335964),auntie=shopKeeper(scene)
  let host=guide
  guide.root.removeFromParent();auntie.root.removeFromParent()
  const pos=hero.root.position,vel=vec(0,0,0),ray=new T.Ray()
  const motion=controller(vel),garage=parking(scene,hero.root,world,[...roadVehicles,...pathBikes])
  const crowd=campusLife(scene,world,garage.owns),security=patrol(scene,world),residents=indoorLife(),riders=traffic(scene,world,garage.owns)
  const students=crowds(scene,world,k.benches),athletic=athletes(scene,world),actors=[...students.people,...athletic.people,...riders.people]
  const socialLife=campusSocial(scene,world,k.benches,{crowd,riders})
  world.impactObstacles=[...riders.people,...crowd.people.filter(p=>p.riding)]
  // One footprint for contacts, thrown bodies and pedestrians getting out of
  // the way. Thrown bodies read it through the world they collide with.
  const hull=world.vehicle=vehicleHull()
  const track=fieldView('track')
  const volunteers=[['dragon',41.8,-469,'龙舟队在喊你'],['race',track.x+1,track.z,'短跑检录'],['student',-2,32,'学生队招新']].map(([id,x,z,label],i)=>{
    const npc=student(scene,[0xed7446,0x52a1c7,0xf2bc49][i],0x345976,false,i+2)
    npc.root.position.set(x,ground(x,z),z);npc.root.visible=false
    return {...npc,id,label,previous:npc.root.position.clone(),down:false,protectedUntil:0,
      knockDown(now,side,strike){
        if(this.down||now<this.protectedUntil)return false
        this.down=true
        this.reaction=knockdown(this,world,strike.normal,strike.impactSpeed,side,strike)
        this.protectedUntil=now+this.reaction.duration+.35
        return true
      }}
  })
  const state={pos,memory,mode:'walk',bike:false,sideView:false,run:false,paused:false,yaw:0,lookout:false,
    hour:10.5,weather:0,night:0,boat:false,swim:false,inside:null,near:null,first:false,aerial:false,fall:null,pet:null,hull}
  initEnvironment(state,small)
  state.controls=loadSettings()
  const condition=createDurability({state,garage}),chase=createChase()
  state.condition=condition
  const driveEffects=createDriveEffects({state,scene,condition})
  socialLife.remark=text=>ui.notice(text)
  state.onTorch=guard=>{
    const lines=['同学，几点了？又是刚从图书馆出来的吧，早点回宿舍。','别躲了，手电照到你了。明早还有早八呢。','你们学医的怎么一个个半夜在外面晃，肝不要啦？','身份证后四位……算了，回去睡觉。','这么晚还背书？背到我这儿来了。']
    ui.notice('保安：“'+lines[Math.floor(Math.random()*lines.length)]+'”');guard.talking=true
  }
  const pursuit=createPursuit(scene,world),rules=campusRules(memory,pursuit,text=>{
    ui.notice(text)
    if(rules.count>=9)ui.audio.event(rules.wanted?'radio':'whistle')
  })
  state.onStudentHit=actor=>rules.report(actor.student?.id!=null?actor.student:actor,t)
  state.fieldCats=cats.cats
  for(const cat of cats.cats)cat.trust=memory.get('trust:'+cat.id)||0
  try{state.wish=localStorage.getItem('smu:wish')?.slice(0,40)||''}catch{state.wish=''}
  if(state.wish)setWishText(scene,state.wish)
  function hangWish(text){
    state.wish=text;setWishText(scene,text)
    try{if(text)localStorage.setItem('smu:wish',text);else localStorage.removeItem('smu:wish');return true}catch{return false}
  }
  const capsule=new Capsule(vec(0,0,0),vec(0,0,0),.335),keys=new Set(),stick=document.querySelector('#stick')
  let pitch=0,camDist=5.5,t=0,phase=0,vertical=0,lift=0,heading=0,joyX=0,joyZ=0,dusk=0
  let prev=performance.now(),drag,controlId,lastHud=-1,cycleDistance=0,pedalDistance=0,eyeFloor=0
  const previousPos=vec(0,0,0)
  const physicsStep=1/120,fromStep=vec(),simulation=vec()
  let residue=0,stepSpeed=0,interpolate=false,lastHeading=0
  const walkPose={onStep:()=>state.footContact=true}
  let drawFloor=null,drawWalk=false
  const bumper=new Capsule(vec(),vec(),.91)
  let lastMoving=0,runDistance=0,session,restore,detention
  let dive=null,shore=null
  function fitsCar(x,z,yaw){
    if(garage.active?.mode==='car')return checkpointClear(x,z,yaw,garage.active)&&garage.fits(x,z,yaw)
    const dx=Math.sin(yaw),dz=-Math.cos(yaw),y=ground(x,z)
    for(const d of [-1.63,0,1.63])for(const w of [-.83,.83]){
      const a=x+d*dx-w*dz,b=z+d*dz+w*dx
      if(!canStep(x,z,a,b)||Math.abs(ground(a,b)-y)>.45)return false
    }
    bumper.start.set(x-.88*dx,y+.91,z-.88*dz);bumper.end.set(x+.88*dx,y+.91,z+.88*dz)
    return !world.capsuleIntersect(bumper)
  }
  let quests
  function changeMode(mode,id,forced=false,summon=false,rider=null){
    if(mode!=='walk'&&rules.banned){ui.notice(`禁驾还剩 ${rules.banned} 秒`);return false}
    if(mode!=='walk'&&(state.inside||state.boat||state.swim||dive||state.lookout||state.deck||state.fall||session||lift>0))return false
    if(mode===state.mode)return true
    if(state.ride&&!forced){ui.notice('先下车。');return false}
    if(mode!=='walk'){
      if(state.grabbed||cradled())return false
      social?.cancel()
    }
    if(!id&&!summon&&mode==='car'&&state.mode==='walk'&&!fitsCar(pos.x,pos.z,state.yaw))return false
    if(forced&&mode==='walk')garage.drop(pos,heading)
    else if(!garage.change(state.mode,mode,pos,summon?state.yaw:heading,t,id,summon,rider))return false
    // Once mounted, the walking rig no longer ticks the phone's stow animation.
    if(mode!=='walk'&&quests?.hand.active){quests.phone.close();quests.hand.drop()}
    if(id)heading=state.yaw=garage.active.yaw
    state.driverDoor=false;state.headlights=null
    ride.hide();car.hide();head.visible=true;lastMoving=0;motion.reset();state.pose=null
    state.run=false;document.querySelector('#run').classList.remove('active')
    state.mode=mode;state.bike=mode==='bike';state.sideView=false;lastHud=-1
    state.tank=garage.active?.id==='panzer'
    hero.root.visible=!state.tank
    if(mode==='scooter'||mode==='car'){heading=state.yaw;pitch=.13}
    if(state.tank)pitch=.21
    return true
  }
  function takeRide(person){
    if(state.mode!=='walk'||state.paused||state.activity||state.rest||state.seat||state.air||rules.banned)return
    if(!changeMode(person.mode,person.rideId,false,false,person))return ui.notice('同学已经骑远了。')
    clear();state.near=null;state.first=false;state.sideView=false;pitch=.18
    invulnerableUntil=t+1.2
    memory.set('rides:taken',(memory.get('rides:taken')||0)+1)
    ui.audio.event('bikeBell',pos);ui.notice('同学：“喂，那是我的车！”')
  }
  function summonTank(){
    if(rules.banned)return ui.notice(`禁驾还剩 ${rules.banned} 秒`)
    if(state.tank)return ui.notice('坦克已经就位。')
    if(state.mode!=='walk'||state.inside||state.seat||state.rest||state.air||state.deck||state.swim||state.boat||state.fall||state.lookout||session||dive)
      return ui.notice('请先到室外空地站稳，步行时才能召唤坦克。')
    if(!changeMode('car',null,false,true))return ui.notice('坦克需要更宽的空地，试试北门广场。')
    clear();state.first=false;state.near=null;state.arrival=null
    ui.chime(480);ui.notice('PANZER · 礼炮坦克已就位')
  }
  function fire(){
    if(!state.tank||state.paused||state.aerial||state.wheelOpen||lens.active||session)return
    if(garage.tank?.salute(t)){
      quests.salute(t)
      ui.chime(160,.14,.12,65)
      ui.chime(690,.31,.045,1240)
    }
  }
  function finish(){
    if(!session)return
    contestAsk.remove()
    const simulation=session.simulation
    session.dispose();session=null;state.pet=null;state.activity=null
    if(simulation)resize()
    if('quiet' in restore)state.quiet=restore.quiet
    // A friend whose shift ended during the match has gone home meanwhile.
    if(restore.inviter&&restore.inviter.stop!==null)restore.inviter.root.visible=true
    ui.clearNotice()
    document.body.classList.remove('playing');clear()
    pos.copy(restore.pos);state.yaw=restore.yaw;heading=restore.heading;pitch=restore.pitch;camDist=restore.camDist
    // A restored quaternion can encode a pure yaw as two extra half-turns.
    // Walking steers only the Y axis, so resume with an upright root.
    hero.root.visible=true;hero.root.rotation.set(0,-heading,0);hero.animate(t,0,0,false,0)
    camera.fov=restore.fov;camera.updateProjectionMatrix();lastHud=-1;invulnerableUntil=t+.7
    state.near=null
  }
  // A game with friends takes over the player until it is left.
  function partyReady(){return !(session||detention||dive||state.fall||rules.wanted)}
  function partyLaunch(make){
    if(!partyReady())return null
    social.cancel()
    const overlay=document.querySelector('#overlay')
    if(overlay.open)overlay.close()
    ui.hudControls.close();lens.close();wheel.close()
    if(aerial.active)aerial.close()
    // Leave wherever this is for open ground, to come back to it afterwards.
    if(state.inside)travel(state.inside.site)
    else if(state.boat||state.swim)travel(places[4])
    else if(state.lookout||state.deck)travel(places[0])
    else{mp?.carpool.getOff(true);getUp();standUp();clearMeal();changeMode('walk',null,true);garage.cancel();state.pose=null}
    ui.clearNotice();clear();vertical=lift=0
    restore={pos:pos.clone(),yaw:state.yaw,heading,pitch,camDist,fov:camera.fov,quiet:state.quiet}
    // Nobody strolls through the middle of a game.
    state.quiet=true;state.activity='party';state.near=state.arrival=null;state.first=state.sideView=false
    document.body.classList.add('playing')
    session=make({state,hero,camera,scene,world,chime:ui.chime,finish,pitch:()=>pitch,setPitch:v=>{pitch=v},
      account:ui.commerce.account,notice:ui.notice})
    return session
  }
  function atVenue(activity,p){
    if(activity.open)return !state.inside&&!state.deck&&state.mode==='walk'
    if(!p||state.air||state.seat||state.rest||state.swim||state.boat||state.fall||state.mode!=='walk')return false
    if(activity.npcId==='a-ze')return p===volunteers[0]&&!state.inside&&!state.deck&&!state.lookout&&!p.down&&p.root.visible&&
      !state.quiet&&state.crowdDensity>0&&ui.story.eligible('dragon')&&p.root.position.distanceToSquared(pos)<3.5**2
    if(p.id!==activity.npcId||!named.atPost(p))return false
    if(activity.kind==='clubTrail')return p.stop===stops.field||p.stop===stops.track
    return activity.site===state.inside?.site.id&&activity.room===state.inside.room
  }
  function invitations(p){
    const options=clubActivities.filter(a=>atVenue(a,p)).map(a=>[a.kind,a.title,()=>ui.invite(a,()=>start(a.kind,p))])
    if(p.id==='xu-xinyi'&&p.stop===stops.club&&named.atPost(p))options.push(['union','学生会策划',()=>{
      if(p.stop===stops.club&&named.atPost(p))ui.life.union()
    }])
    const invitation=quests?.chains?.invitation(p)
    if(invitation)options.push(invitation)
    return options.filter(([kind])=>kind!=='clubTennis')
  }
  function start(kind,object,versus,onQuestBasket){
    if(session||state.fall||state.seat||dive)return
    if(kind==='clubTrail'){
      quests.orient.begin(quests.orient.courses[0],{onEnd:({won})=>{const message=settleEvent(memory,kind,won);if(message)ui.notice(message)}});return
    }
    // A contest between friends needs no host of the club standing by.
    if(!versus&&isClubGame(kind)&&!atVenue(clubActivities.find(a=>a.kind===kind),object))return
    social.cancel()
    ui.clearNotice()
    getUp();state.pose=null;changeMode('walk');clear();vertical=lift=0
    restore={pos:pos.clone(),yaw:state.yaw,heading,pitch,camDist,fov:camera.fov}
    const context={state,hero,host,camera,finish,kind,scene,chime:ui.chime,...(versus?{versus}:{})}
    state.activity=kind;state.near=null
    if(!versus&&mp?.active&&mp.friends().length&&party?.has(kind))document.body.append(contestAsk)
    document.body.classList.add('playing')
    if(isClubGame(kind)){
      if(kind==='clubTennis'&&Math.hypot(pos.x-tennisCourt.x,pos.z-tennisCourt.z)>22){travel(tennisCourt);restore.pos.copy(pos);restore.yaw=state.yaw;restore.heading=heading}
      restore.inviter=object?.root?object:null;if(object?.root)object.root.visible=false
      session=createClubGames({...context,rival:object?.profile?object:null,onDinner:()=>{finish();ui.dinner.overview()},onResult:({kind,won})=>{
        const message=settleEvent(memory,kind,won)
        if(message)ui.notice(message)
        if(kind==='clubBasket')return ui.dinner.book.basket(won)
      }})
    }else if(kind==='pet'){
      state.pet=object
      if(!memory.get('care'+object.id))memory.set('care'+object.id,1)
      session=petSession({...context,audio:ui.audio,world,trees,saplings:k.wetlandTrees,garage},cats,object,t)
    }else if(kind==='window')session=windowSession(context,nightEntriesBySite.model,object.site,object.arrive)
    else if(kind==='bench'){
      const previous=socialLife.seated.phase,seat=socialLife.onSit(object,t)
      if(previous==='seated'&&socialLife.seated.phase==='glance'){
        memory.set('pavilion:awkward');ui.notice(socialLife.seated.remark())
      }
      session=benchSession(context,seat)
    }
    else if(kind==='dance')session=danceSession(context)
    else if(kind==='gym')session=fitnessSession(context)
    else if(kind==='badminton')session=createClubGames({...context,kind:'badmintonRally',court:object})
    else if(kind==='exercise')session=exerciseSession(context,object)
    else if(kind==='basket'||kind==='cup')session=basketballSession({...context,onQuestBasket})
    else session=sportSession(context)
  }
  // Among friends, an event under way can be turned into a contest on the spot.
  const contestAsk=Object.assign(document.createElement('button'),{id:'contestAsk',type:'button',textContent:'邀请好友 PK',
    onclick(){const kind=state.activity;finish();party.challenge(kind)}})
  // Where each event of a contest is held. Returns what the event is started on.
  function venue(sport){
    if(sport==='exercise'){travel(exercisePoint);return exercisePoint}
    if(sport==='race')return travel({x:track.x+1,z:track.z}),null
    if(sport==='dragon'||sport==='clubSwim')return travel({x:41.8,z:-469}),null
    if(sport==='dance')return enter(sites[3],danceRoom,1),null
    enter(sites[7],{gym:'健身房',basket:'主球场'}[sport])
    return state.inside?.locations.find(p=>p.kind===sport)??null
  }
  function contestLaunch(sport,versus){
    if(!partyReady())return null
    social.cancel()
    const overlay=document.querySelector('#overlay')
    if(overlay.open)overlay.close()
    ui.hudControls.close();lens.close();wheel.close()
    if(aerial.active)aerial.close()
    getUp();standUp();clearMeal();changeMode('walk',null,true);garage.cancel();state.pose=null
    start(sport,venue(sport),versus)
    return session
  }
  // A road race starts on foot in the open, wherever the player was.
  function raceLaunch(game,config,net,done,options){
    if(!partyReady())return null
    if(quests.current){ui.notice(`先完成或放弃“${quests.current.title}”，再开始赛车。`);return null}
    social.cancel()
    const overlay=document.querySelector('#overlay')
    if(overlay.open)overlay.close()
    ui.hudControls.close();lens.close();wheel.close()
    if(aerial.active)aerial.close()
    mp?.carpool.getOff(true)
    if(state.inside)travel(state.inside.site)
    else if(state.boat||state.swim)travel(places[4])
    else if(state.lookout||state.deck)travel(places[0])
    getUp();standUp();clearMeal();changeMode('walk',null,true);garage.cancel();state.pose=null;clear();vertical=lift=0
    if(!config){quests.race.begin(races.find(r=>r.id===game.race),null,options);return null}
    return quests.friendRace(game.race,config,net,done)
  }
  function freePlay(kind){
    if(kind==='exercise')travel(exercisePoint)
    else if(['basket','gym','badminton'].includes(kind))enter(sites[7],{basket:'主球场',gym:'健身房',badminton:'羽毛球室'}[kind])
    else return
    const point=kind==='exercise'?exercisePoint:state.inside?.locations.find(p=>p.kind===kind)
    start(kind,point)
  }
  let invulnerableUntil=0,wallImpact=0,jolt=0,scraped=-Infinity,thudAt=-Infinity
  const footprint=()=>state.mode==='walk'||state.fall?'walk':state.tank?'tank':state.mode
  function trackHull(ahead=0){hull.set(footprint(),pos,heading,vel,garage.active,ahead)}
  function shake(amount,sound){
    jolt=Math.max(jolt,Math.min(1,amount))
    if(t-thudAt<.09)return
    thudAt=t;ui.audio.event(sound,pos)
  }
  // Every person costs the vehicle the momentum it gives them and no more. A
  // car gives up a few percent, a tank none that a driver would notice.
  function struck(hit){
    if(!hull.active)return
    motion.scale(speedKept(hull.mass,Math.max(0,hit.drive??hit.impactSpeed),hull.speed))
    quests.damage('person',hit.impactSpeed)
    if(hit.impactSpeed>.8)shake(hit.impactSpeed/(hull.kind==='tank'?42:hull.kind==='car'?15:8),'thud')
  }
  state.npcReactions=createNpcReactions({state,now:()=>t,wanted:()=>rules.wanted,
    notice:text=>{if(!document.querySelector('#campusNotice')&&!quests?.current)ui.notice(text)}})
  state.onContact=(hit,p)=>{struck(hit);state.npcReactions.hit(p,hit)}
  function fallOver(hit){
    const {side,dx,dz,force}=hit,mode=hit.playerMode||state.mode
    const riding=state.mode!=='walk'
    quests.damage('fall',force)
    if(riding)changeMode('walk',null,true)
    const direction=hit.normal?{x:-dx,z:-dz}:{x:dx,z:dz}
    const reaction=knockdown(hero,world,direction,force,side,{...hit,mode})
    state.fall={start:t,side,riding,reaction}
    state.sideView=false;state.near=null;lastHud=-1
    invulnerableUntil=t+reaction.duration+1.25;vertical=lift=0
    motion.reset();state.pose=null;pos.y=ground(pos.x,pos.z)
  }
  const desk=studyDesk(standUp,()=>ui.audio.event('page'))
  function eat(){
    if(!state.meal||state.eating)return
    state.pose=state.rest?'sit':null;state.eating=true;state.finishMeal=t+3;lastHud=-1
  }
  function clearMeal(){
    state.eating=false;state.meal=null;meal.clear();lastHud=-1
  }
  function rest(point){
    getUp();clear();lift=vertical=0
    state.rest={point,back:pos.clone(),yaw:state.yaw,pitch,heading}
    const bed=point.kind==='bed'
    state.pose=bed?'lie':'sit';state.support={height:bed?0:point.y}
    pos.set(point.x,bed?point.y:point.baseY??0,point.z);heading=state.yaw=point.yaw||0;pitch=.22
    hero.root.rotation.y=-heading;lastHud=-1
  }
  function getUp(){
    if(!state.rest)return
    const previous=state.rest
    if(state.eating)clearMeal()
    state.rest=state.pose=state.support=null
    pos.copy(previous.back);state.yaw=previous.yaw;pitch=previous.pitch;heading=previous.heading
    hero.root.rotation.y=-heading;clear();lastHud=-1
  }
  function sit(seat){
    if(!state.inside||state.seat||!state.inside.seats.includes(seat)&&!state.inside.locations.includes(seat))return
    memory.set('study')
    clear();state.seat={...seat,returnPoint:pos.clone(),yaw:state.yaw,pitch,first:false}
    state.seat.first=state.inside.room==='单人学习舱'||seat.kind==='desk'
    state.near=null;state.pose=null;pos.set(seat.x,seat.y||0,seat.z);hero.root.rotation.y=0
    lift=vertical=0;heading=state.yaw=seat.yaw||0;hero.root.rotation.y=-heading;pitch=.32;lastHud=-1;desk.open(seat)
  }
  function standUp(){
    if(!state.seat)return
    clear();pos.copy(state.seat.returnPoint);pos.y=0
    heading=state.yaw=state.seat.yaw;pitch=state.seat.pitch;hero.root.rotation.y=-heading
    state.seat=null;lastHud=-1;desk.close()
  }
  document.querySelector('#deskView').onclick=()=>{if(state.seat)state.seat.first=!state.seat.first}
  function resize(){
    camera.aspect=innerWidth/innerHeight
    camera.fov=camera.aspect<.83?68:54;camera.updateProjectionMatrix()
    renderer.shadowMap.enabled=state.quality!==0
    camera.far=[200,265,330,510][state.quality];camera.updateProjectionMatrix()
    const pixelLimit=small?[.9,1.1,1.35,1.6]:[1,1.36,1.65,2.25]
    const pixels=[820000,1500000,2400000,4600000][state.quality]
    const budget=session?.simulation&&state.autoQuality?Math.min(pixels,small?720000:1700000):pixels
    renderer.setPixelRatio(Math.min(devicePixelRatio,pixelLimit[state.quality],Math.sqrt(budget/(innerWidth*innerHeight))))
    renderer.setSize(innerWidth,innerHeight,false)
  }
  function clear(){
    residue=stepSpeed=0;interpolate=drawWalk=false
    lastMoving=0;motion.reset();state.brake=false;state.speed=0
    keys.clear();joyX=joyZ=0;drag=controlId=null;stick.firstElementChild.style.transform='';vel.setScalar(0)
  }
  function outdoors(){
    ui.clearNotice();ui.hideWind();dive=shore=null;state.air=false
    if(aerial.active)aerial.close()
    lens.close();wheel.close();finish();getUp();clearMeal();changeMode('walk',null,true);garage.cancel();state.pose=null
    standUp()
    state.fall=null;invulnerableUntil=t+.35
    if(state.inside){
      mp?.detachRoom(state.inside.scene)
      residents.leave();scene.add(hero.root);host.root.removeFromParent();state.inside.dispose();state.inside=null
    }
    state.near=null;state.boat=state.swim=state.canSail=false;state.lookout=false;state.deck=null;state.arrival=null;eyeFloor=0
  }
  function stairOptions(site,floor){
    const low=site.id===1?2:1
    const high=site.type==='dorm'?site.block.levels:site.id===1?4:site.id===34?4:site.id===14?3:[24,41].includes(site.id)?2:
      springWings.includes(site.id)||autumnWings.includes(site.id)?Math.max(2,...site.rooms.map(teachingFloor)):1
    return [floor+1,floor-1].filter(n=>n>=low&&n<=high)
  }
  function climb(to){
    const h=state.inside
    if(h?.stairs?.includes(to))enter(h.site,'楼梯间',h.floor,h.exit,false,to)
  }
  let doorFade
  function doorway(){
    if(!load.hidden)return
    ui.audio.event('door')
    doorFade?.cancel()
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      doorFade=canvas.animate([{opacity:1},{opacity:.04,offset:.38},{opacity:1}],{duration:300,easing:'ease-in-out'})
    }
  }
  function enter(site,room='',floor=1,exit=state.inside?.site===site?state.inside.exit:null,byWindow=false,stairTo=null){
    mp?.carpool.getOff(true)
    if(room===danceRoom&&(site.id!==3||floor!==1))room=''
    if(state.curfew&&closedLibrary(site,state.hour)){ui.closed();return false}
    if(site.type==='dorm'&&state.inside?.site!==site&&state.hour<6&&!byWindow){
      const window=nightEntriesBySite.windows.get(site.id)
      travel(window)
      start('window',{site,arrive:()=>{memory.set('late'+site.id);enter(site,room,floor,exit,true)}})
      return
    }
    if(!(site.type==='tower'&&room==='观景台'))rules.enterBuilding(state)
    doorway()
    const parent=state.inside?.room
    if(site.id===1&&!stairTo)floor=room==='四楼赠书专区'?4:room==='三楼中文社科书库'?3:room?2:Math.max(2,floor)
    if([14,24,41].includes(site.id)&&room&&!stairTo)floor=room.startsWith('三楼')?3:room.startsWith('二楼')?2:1
    if(room&&(springWings.includes(site.id)||autumnWings.includes(site.id)||site.id===34))floor=teachingFloor(room)??floor
    outdoors();clear();state.bike=false;heading=state.yaw=0;camDist=4;pitch=.065;lift=vertical=0
    if(site.type==='tower'&&room==='观景台'){
      state.lookout=true;state.yaw=-2.09;pitch=.38;pos.set(tower[0],towerBase.podium+29.5,tower[1]);lastHud=-1
      return
    }
    const inside=stairTo?stairwell(site,floor,stairTo):interior(site,room,floor)
    state.inside=inside;inside.stairTo=stairTo;inside.stairs=stairTo?[]:stairOptions(site,floor)
    deskDecor(inside)
    for(const c of inside.controls)if(c.colors)try{
      const saved=localStorage.getItem(`smu:decor:${site.id}:${room}:${c.id}`)
      if(saved)c.set(saved)
    }catch{}
    if(inside.card)inside.card.visible=!memory.get('card')
    if(room===danceRoom||room==='四楼赠书专区'||room==='社团活动室')inside.guidePos=[-1.24,inside.spawnZ-1.94]
    if(room===danceRoom&&renderer.extensions.has('EXT_color_buffer_float')){
      const panel=inside.scene.getObjectByName('Studio mirror')
      const mirror=new Reflector(panel.geometry,{textureWidth:small?384:896,textureHeight:512,color:0x858986,multisample:0,clipBias:.001})
      mirror.position.copy(panel.position);mirror.name='Dance studio live mirror'
      panel.removeFromParent();panel.material.map.dispose();panel.material.dispose();inside.scene.add(mirror)
    }
    host=inside.shop?auntie:guide
    residents.enter(inside,host,mp?.remotes.group)
    inside.parent=parent;inside.exit=exit;inside.scene.add(hero.root,host.root)
    const [x,z]=inside.guidePos
    host.root.position.set(x,0,z);host.root.rotation.y=Math.PI
    inside.hasGuide=!stairTo&&room!=='卫浴'&&room!==danceRoom&&(!inside.seats.length||site.id===17&&room==='4102 教室'||room==='四楼赠书专区')
    host.root.visible=inside.hasGuide
    pos.set(0,inside.heightAt?.(0,inside.spawnZ)||0,inside.spawnZ);hero.root.rotation.y=0;lastHud=-1
    if(stairTo){pitch=stairTo>floor?-.21:.37;camDist=3.1}
  }
  function leave(){
    if(state.lookout)return enter(sites[22])
    if(state.deck?.roof)return enter(sites[state.deck.id],'',state.deck.floor)
    if(state.deck)return enter(sites[state.deck.start.site],'',2)
    if(!state.inside)return
    const {site,room,floor,parent,exit}=state.inside
    if(!room||state.inside.shop)doorway()
    if(state.inside.shop)return travel(shopDoor)
    if(room)return enter(site,room==='卫浴'?parent:room.startsWith('研讨室 ')?'研讨室':'',site.id===1?2:floor)
    travel(exit||site)
  }
  function crossGallery(gallery,site){
    const start=gallery.exits.find(e=>e.site===site.id)
    travel({x:start.x,z:start.z,yaw:start.facing})
    state.deck={gallery,start};state.bike=false;state.sideView=false
    pos.y=deckHeight;pitch=.053;camDist=2.85
  }
  function rooftop(site,floor){
    const roof=rooftops.get(site.id)
    travel(roof);state.deck={id:site.id,roof,floor};pitch=.21;camDist=3.85
    pos.y=eyeFloor=roof.y
  }
  function floorAt(x,z){
    if(state.deck)return state.deck.roof?.y??deckHeight
    return state.inside?state.inside.heightAt?.(x,z)??0:ground(x,z)
  }
  function sail(){
    if(state.boat){travel(places[4]);return}
    if(state.swim||dive)return
    travel({x:mooring[0],z:mooring[1],yaw:1.58});state.boat=true;state.bike=false;pitch=.24
    pos.y=eyeFloor=waterLevel+.074
  }
  function leaveWater(){
    if(!state.swim)return
    const landing=lakeExit(pos,world)??lakeReturn(shore,world)
    motion.reset();clear();shore=null;state.swim=false;state.near=null;lastHud=-1
    if(!landing)return travel(places[4])
    pos.copy(landing);heading=state.yaw=landing.yaw;eyeFloor=pos.y;pitch=.12
    invulnerableUntil=t+.7;interpolate=false;fromStep.copy(pos)
  }
  function travel(p){
    social?.cancel()
    mp?.carpool.getOff(true)
    outdoors()
    clear()
    // Travel starts at the foot of the stairs. An indoor exit returns to its landing.
    if(p?.guide||p===places[3]||p===places[2]){
      const approach=stairApproach(p.guide?p.site:p===places[3]?1:35)
      if(approach)p={...p,...approach,field:true}
    }
    // Back up the photographic viewpoints to frame the entrance on a narrow screen.
    if((p?.field&&!p.guide||p?.landmark===places[10])&&camera.aspect<1.36){
      const frame={chunlinGate:[12.8,17.1],taoran:[15.2,21.7],chuncao:[10,13],chunhui:[10,15],chunfengGate:[11,19.6],screen:[16.5,17],ruyi:[15.8,23.6]}[p.landmark===places[10]?'chunfengGate':p.key]
      if(frame){
        const [span,range]=frame,halfWidth=camera.aspect*Math.tan(camera.fov*pi/360)
        const extra=clamp(span/(2*halfWidth)-range,0,6)
        p={...p,x:p.x-extra*Math.sin(p.yaw),z:p.z+extra*Math.cos(p.yaw),pitch:Math.atan(Math.tan(p.pitch)*range/(range+extra))}
      }
    }
    const gateView=!p||p.key==='north'||p.key==='01'||p.landmark===places[0]||p===places[0]
    pos.set(p?.x??gateway.x,0,gateView?46:p.z);pos.y=ground(pos.x,pos.z)
    state.arrival={x:pos.x,z:pos.z,name:p?.name||p?.landmark?.name||'北大门'}
    state.yaw=heading=p?.yaw||0;pitch=p===places[6]?-.23:p===places[4]?-.034:.023;camDist=5.5;lift=vertical=0
    if(p?.landmark||p?.field)pitch=p.pitch??0
    if(p?.field)state.first=false
    if(p?.key==='swans')swans.restart(t)
    if(/^(swans|herd|cat\d)$/.test(p?.key))state.first=true
    if(gateView)pitch=camera.aspect<.83?-.19:-.205
    eyeFloor=pos.y
    hero.root.rotation.y=-heading;lastHud=-1
  }
  const firstStop=location.hash.slice(1)
  const readingRooms={study:'自习室',libraryLobby:'',digital:'二楼电子阅览区',pods:'单人学习舱',seminar:'研讨室',discussion:'研讨室 1',donations:'四楼赠书专区',social:'三楼中文社科书库'}
  const interiors={gym:[7,'健身房',1],club:[7,'社团活动室',1],auntie:[24,sites[24].rooms[0],1],court:[7,'主球场',1],room303:[9,'303 宿舍',3],chunlin303:[11,'303 宿舍',3],
    corridor:[9,'',3],kitchen:[9,'学生厨房',1],reading:[9,'书院阅览室',1],
    lecture:[17,'4102 教室',1],computer:[3,'2F 计算机实验室',2],anatomy:[20,'2F 局解实验室',2],lab:[4,'1F 物理实验室',1],dance:[3,danceRoom,1]}
  resize()
  function jump(fromRail=false){
    if(state.emote||state.grabbed||state.hold||state.paused||state.fall||state.rest||state.seat||session||lift>0||dive||state.mode!=='walk'||state.boat||state.swim||state.lookout||state.deck)return
    state.pose=null;vertical=state.spring?7.2:4.85
    if(state.spring)ui.sound('confirm')
    if(state.inside)return
    const x=+keys.has('KeyD')-keys.has('KeyA')+joyX,z=+keys.has('KeyS')-keys.has('KeyW')+joyZ
    const yaw=state.yaw+(Math.hypot(x,z)>.1?Math.atan2(x,-z):0)
    const path=fromRail===true?bridgeVault(pos,null,world):lakeJump(pos,yaw,world)
    if(!path)return
    dive={path,elapsed:0};heading=path.vault?path.from.yaw:yaw;motion.reset();state.air=true
    if(path.vault){state.yaw=heading;pitch=.28;vertical=0}
    state.near=null;state.canSail=false;state.arrival=null;lastHud=-1
  }
  function advanceDive(dt,draw){
    const {path}=dive,u=Math.min(1,(dive.elapsed+=dt)/path.duration)
    const p=path.at(u),speed=Math.hypot(p.x-pos.x,p.z-pos.z)/dt
    if(path.wading)p.y=T.MathUtils.lerp(path.from.y,waterLevel-swimRootDepth,T.MathUtils.smoothstep(u,0,.85))
    if(path.vault)p.y-=swimRootDepth*T.MathUtils.smoothstep(u,.93,1)
    vertical=(p.y-pos.y)/dt;pos.copy(p);hero.root.rotation.y=-heading
    lift=path.wading?0:Math.max(.001,p.y-T.MathUtils.lerp(path.from.y,waterLevel,u))
    if(u===1){
      shore=path.from;dive=null;lift=vertical=0;motion.reset()
      state.air=false;state.swim=true;state.surface='water';lastHud=-1
      pos.y=eyeFloor=waterLevel-swimRootDepth;pitch=.22
      if(draw)hero.animate(t,phase,0,false,0,false,false,false,null,{swim:true})
      return 0
    }
    if(path.wading)phase+=gaitPhase(dt*speed,speed)
    if(draw){
      hero.animate(t,phase,speed,false,lift,false,false,false,null,{vertical,swim:path.wading&&u>.76})
      if(path.vault)railVaultPose(hero,u,path.side)
    }
    return speed
  }
  const wheel=poseWheel(state,{onChange:id=>{
    state.support=null
    if(id!=='rail'&&id!=='wall')return
    const side=id==='wall'?-1:1
    let best=null
    for(let i=0;i<16;i++){
      const a=state.yaw+i*pi/8
      ray.origin.set(pos.x,pos.y+(side>0?.85:1.21),pos.z)
      ray.direction.set(Math.sin(a)*side,0,-Math.cos(a)*side)
      const hit=(state.inside?.world||world).rayIntersect(ray)
      if(hit&&hit.distance<.78&&(!best||hit.distance<best.distance))best={distance:hit.distance,a}
    }
    if(best){heading=best.a;state.support=best}
  }})
  function pose(){
    if(state.mode!=='walk'||state.boat||state.swim||state.lookout||state.fall||state.rest||lift)return
    clear();wheel.open()
  }
  const lens=photography({renderer,camera,scene,state,hero,world,clear,poses,getPose:()=>state.pose,setPose:id=>state.pose=id,
    onCapture:view=>{ui.sound('photo');quests?.current?.photo?.(view)},
    npcs:()=>[...named.people,students.group,...crowd.people,...volunteers,...security.guards,host,...residents.people,...riders.people,...(state.inside?.commercePeople||[])]})
  const named=namedCampus({scene,world,state,hero,camera,lens,clear,invitations,onLesson:()=>ui.lesson(),earn:(what,sum)=>ui.commerce.account.earn(what,sum),spend:(what,sum)=>ui.commerce.account.spend(what,sum)})
  actors.push(...named.people,...security.guards,...volunteers,...pursuit.guards)
  pursuit.onRecruit=guard=>actors.push(guard)
  const shadows=characterShadows({renderer,scene,state,hero,floorAt})
  for(const person of named.people)shadows.register(person)
  const aerial=overview({state,renderer,scene,camera,hero,world,clear,travel,sites,launch:lens.launch})
  const mapForward=vec()
  let mp,party,social,weapons,chat
  const ui=interfaceFor(trees,state,{clear,jump,travel,pose,photo:lens.open,overview:()=>aerial.open(),resize,enter,leave,sail,hangWish,crossGallery,changeMode,gender,hair,dress,look,applyLook,start,rest,climb,eat,sit,wear,rooftop,rooftops,freePlay,openStop,cats:cats.cats,multiplayer:()=>mp?.open(),party:()=>party?.open(),
    mapYaw(){camera.getWorldDirection(mapForward);return Math.atan2(mapForward.x,-mapForward.z)},
    reloadSave(){
      // The old garage must not overwrite the freshly imported parking record on pagehide.
      removeEventListener('pagehide',garage.save);location.reload()
    },
    task:()=>quests?.current,
    mainStory:()=>quests.story.journal(),
    mapGuards:()=>rules.wanted?pursuit.guards:null,mapFriends:()=>mp.remotes.count?mp.remotes.values():null,
    dinnerBlocked:()=>!!(named.companion||lens.active||rules.wanted||session||detention||dive||quests?.current?.streetId),
    goDinner({site,room,floor,x,z}){
      enter(sites[site],room,floor);pos.set(x,0,z);state.yaw=heading=Math.PI/2;lastHud=-1
    },
    capture,summonTank,fire,startDemolition(){
      if(mp?.active)return '请先退出联机房间。'
      if(!partyReady()||quests?.current||state.inside||state.mode!=='walk'||state.swim||state.boat||state.air||state.lookout||state.deck||state.seat||state.rest||state.ride)return '请先结束当前活动，回到室外空地步行。'
      const running=partyLaunch(kit=>{
        const sound=soundForRound(ui.audio,state)
        const cast=bystanders({scene,world,state,small,pursuit})
        return mountArsenal(demolition({...kit,sound,bystanders:cast},{trees,pursuit,small,actors,garage,phone:quests.phone}),sound)
      })
      if(running){running.simulation=true;resize()}
    },takeSeat(site,room,id){
      if(state.curfew&&closedLibrary(site,state.hour)){ui.closed();return false}
      if((state.inside?.site!==site||state.inside.room!==room)&&enter(site,room)===false)return false
      if(!state.inside)return
      const seat=state.inside.seats.find(s=>s.id===id)
      if(!seat)return
      pos.set(seat.exitX??seat.x,0,seat.exitZ??seat.z+(room==='单人学习舱'?1.62:.83));sit(seat)
    }})
  // What multiplayer needs to know about the local player's ride.
  const drive={steer:0,braking:false,reverse:false},exitSpot=new T.Vector3()
  const bridge={
    snapshot(){
      const out={},v=garage.active
      if(state.mode!=='walk'){
        out.s=+drive.steer.toFixed(2)
        if(drive.braking)out.br=true
        if(drive.reverse)out.rv=true
        if(state.headlights!=null)out.lt=state.headlights
        if(state.drift?.on&&state.speed>3)out.dr=true
        if(state.racing&&state.nitro)out.ni=true
        if(v)out.ve=[v.color,v.style||'',v.model??null,v.glass?1:0,v.width,v.height,v.length,v.radius??0]
        if(v?.id==='car'&&v.wrapPacket)out.cw=v.wrapPacket
      }else{
        if(state.pose)out.po=state.pose
        if(state.support?.height!=null)out.sp=state.support.height
      }
      if(state.tank&&garage.tank){
        const tank=garage.tank.root
        out.tk=[+(-tank.getObjectByName('Turret').rotation.y).toFixed(3),+tank.getObjectByName('TankCannon').rotation.x.toFixed(3)]
      }
      return out
    },
    // The vehicle this player is driving, as passengers see it.
    ownVehicle(){
      if(state.tank&&garage.tank){
        const root=garage.tank.root
        return {root,kind:'tank',aim:-root.getObjectByName('Turret').rotation.y}
      }
      const v=garage.active
      if(state.mode==='car')return {root:hero.root,kind:rideKind('car',false,v?.model),
        sx:(v?.width??1.66)/1.66,sy:Math.max(.973,(v?.height??1.63)/1.63),sz:(v?.length??3.36)/3.36}
      if(state.mode==='scooter')return {root:hero.root,kind:'scooter'}
      return null
    },
    canBoard(){
      if(state.mode==='walk'&&!state.inside&&!state.seat&&!state.rest&&!state.fall&&!state.boat&&!state.swim&&!state.lookout&&!state.deck&&!session&&!dive&&!detention&&!lift)return true
      ui.notice('步行、站在室外时才能上车。')
      return false
    },
    board(){clear();getUp();state.pose=state.near=state.arrival=null;state.first=false;state.run=false;pitch=.18},
    // Step off onto the first clear ground beside the ride.
    unboard(vehicle,seat=0){
      clear();lift=vertical=0
      if(vehicle){
        // Each seat steps out on its own side, so that nobody lands on anybody.
        const {root,kind}=vehicle,away=kind==='tank'?2.3:isCar(kind)?1.55:1.05,side=seat===1?-1:1,back=[.2,1.2,1.2][seat]??.2
        for(const [x,z] of [[side*away,back],[-side*away,back],[side*away,back+1.1],[-side*away,back+1.1],[0,away+1.6+seat],[0,-away-1.6-seat]]){
          exitSpot.set(x,0,z).applyAxisAngle(T.Object3D.DEFAULT_UP,root.rotation.y).add(root.position)
          const floor=ground(exitSpot.x,exitSpot.z)
          capsule.start.set(exitSpot.x,floor+.346,exitSpot.z);capsule.end.set(exitSpot.x,floor+1.42,exitSpot.z)
          if(canStep(root.position.x,root.position.z,exitSpot.x,exitSpot.z)&&!world.capsuleIntersect(capsule)){pos.set(exitSpot.x,floor,exitSpot.z);break}
        }
      }
      pos.y=floorAt(pos.x,pos.z);eyeFloor=pos.y;hero.root.rotation.y=-heading;invulnerableUntil=t+1;lastHud=-1
    }
  }
  state.progress=createProgress({state,memory,notice:ui.notice,sound:ui.sound})
  mp=createMultiplayer({scene,world,hero,state,look,ui,bridge,getLift:()=>lift})
  party=createParty({mp,memory,progress:state.progress,account:ui.commerce.account,onInvite:box=>quests?.phone.invite(box),notice:ui.notice,chime:ui.chime,
    launch:partyLaunch,compete:contestLaunch,drive:raceLaunch,finish,ready:game=>partyReady()&&!quests?.current?.fps&&!(game?.race&&quests?.current),
    look:()=>({...look(),female:!!memory.get('female')}),name:()=>mp.room.name})
  mp.session.party=()=>{ui.close();party.open()}
  chat=createChat({mp,ui})
  // Voice between friends, louder the closer they stand. Y opens and closes the microphone.
  const voice=createVoice({mp,hero,camera,notice:ui.notice,iceServers:DEFAULT_ICE,together:()=>party.together})
  mp.session.voice=voice
  // Left click and R use what is in the hand; so far that is always the fists.
  weapons=createWeapons({fists:()=>social.click()})
  // Carried in a friend's arms: the legs are not this player's for the moment.
  const cradled=()=>state.emote?.act==='carry'&&state.emote.role==='b'
  // What keeps two people together. A photo or a menu may be opened meanwhile.
  const together=()=>state.mode==='walk'&&!state.activity&&!state.fall&&!state.seat&&!state.rest&&!state.swim&&!state.boat&&
    !state.lookout&&!state.ride&&!session&&!dive&&!detention
  social=createInteractions({state,hero,scene,world,mp,rules,people:()=>[actors,crowd.people,residents.people,socialLife.coupleTargets??[]],api:{
    notice:ui.notice,sound:(kind,at)=>ui.audio.event(kind,at),
    shake:amount=>{jolt=Math.max(jolt,amount)},knockOver:fallOver,
    isGuard:p=>security.guards.includes(p)||pursuit.guards.includes(p),
    holds:together,
    // Free to start something: also standing, empty-handed and not looking at anything else.
    free:()=>together()&&!state.paused&&!state.eating&&!state.hold&&!state.air&&!state.aerial&&!state.wheelOpen&&!lens.active&&!lift&&!quests.current?.fps,
    moving:()=>['KeyW','KeyA','KeyS','KeyD'].some(k=>keys.has(k))||Math.hypot(joyX,joyZ)>.2,
    moveInput:()=>({x:+keys.has('KeyD')-keys.has('KeyA')+joyX,z:+keys.has('KeyS')-keys.has('KeyW')+joyZ}),
    // Turn to "yaw" and step to (x,z) if nothing is in the way.
    stand(x,z,yaw){
      if(Math.hypot(x-pos.x,z-pos.z)<2.4&&(state.inside||state.deck||canStep(pos.x,pos.z,x,z))){
        pos.x=x;pos.z=z
        if(!state.inside&&!state.deck)pos.y=ground(x,z)
      }
      heading=-yaw;hero.root.rotation.y=yaw;motion.reset();lastHud=-1
    },
    // Back on one's feet at (x,z), or where the carrier stands if that is blocked.
    land(x,z,from,yaw){
      const clear=state.inside||state.deck||canStep(from.x,from.z,x,z)
      pos.x=clear?x:from.x;pos.z=clear?z:from.z
      pos.y=!state.inside&&!state.deck?ground(pos.x,pos.z):from.y
      heading=-yaw;hero.root.rotation.set(0,yaw,0);lift=vertical=0;motion.reset();previousPos.copy(pos);lastHud=-1
    },
    push(dx,dz){
      const x=pos.x+dx,z=pos.z+dz
      if(state.inside||state.deck||canStep(pos.x,pos.z,x,z)){pos.x=x;pos.z=z}
    }
  }})
  // Moves the player and whatever he rides, without the reset of a map journey.
  function place(x,z,yaw){
    clear();pos.set(x,ground(x,z),z);state.yaw=heading=yaw;pitch=Math.min(pitch,.2)
    eyeFloor=pos.y;hero.root.rotation.y=-heading;lastHud=-1
  }
  quests=missions({scene,world,state,hero,camera,named,actors,ui,garage,rules,place,chat,raceFriends:game=>{ui.close();party.open(game)},api:{clear,changeMode,travel,enter,openStop,
    look,applyLook,questCourt:()=>enter(sites[7],'主球场',1),questBall:done=>start('basket',null,null,done),
    streetSeatFree:()=>!mp.carpool.passengers.length,
    photo:()=>lens.open('photo'),
    turn(x,y,type){
      if(state.paused)return
      const delta=type?lookDelta(state.controls,type,x,y,1,1):{x,y}
      state.yaw+=delta.x;pitch=clamp(pitch+delta.y,-.8,.94)
    },
    bump(kept){motion.scale(kept);shake(.35,'thud')},
    free:(x,z)=>state.mode==='car'?fitsCar(x,z,heading):canStep(pos.x,pos.z,x,z)}})
  // Friends' slides and nitro are drawn by the same effects as this player's.
  Object.assign(mp.effects,quests.drift.effects)
  function openStop(key){
    if(detention)return
    finish()
    if(document.querySelector('#overlay').open)document.querySelector('#overlay').close()
    state.bike=false;state.first=false;state.sideView=false
    if(key==='bench')return travel({x:13.3,z:-97,yaw:pi/2})
    if(key==='summit')return enter(sites[22],'观景台')
    if(key==='guard'||key==='guard-life')return travel(postView(key==='guard'?0:1))
    if(Object.hasOwn(readingRooms,key))return enter(sites[1],readingRooms[key])
    if(Object.hasOwn(interiors,key)){
      const [id,room,floor]=interiors[key];return enter(sites[id],room,floor)
    }
    if(key==='walkway')return crossGallery(linksFrom(34).find(g=>g.exits.some(e=>e.site===21)),sites[34])
    const p=key==='chunfeng'?viewpoint(places[10]):key==='bridge'?viewpoint(places[5]):Object.hasOwn(fieldViews,key)?fieldView(key):guideByKey.get(key)
    travel(p)
    if(key==='map'){
      follow(.016);renderer.render(scene,camera);load.hidden=true;ui.campus()
    }
  }
  // A direct #map visit frames the world synchronously, before the first loop.
  let shoulderOffset=0,cameraBoost=0,orbitRange=5.5,vehicleOffset=0
  const stoneBanks=scene.getObjectByName('Lake_StoneBanks'),bankProbe=new T.Raycaster(),bankHits=[]
  const lag=vec()
  const sequence=secretSequence(()=>{if(!state.paused&&!state.activity&&!state.aerial&&!lens.active&&!state.wheelOpen)ui.shortcut('snap')},summonTank)
  addEventListener('blur',sequence.reset)
  const special=specialSequence(()=>{quests.phone.close();ui.specialWarning()})
  addEventListener('blur',special.reset)
  addEventListener('pointerdown',special.reset,true)
  addEventListener('keydown',e=>{
    if(e.repeat)return
    if(session?.simulation||!state.phoneOpen||e.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.target.closest?.('input,textarea,select,[contenteditable]'))return special.reset()
    if(special.press(e.code,e.timeStamp)){e.preventDefault();e.stopImmediatePropagation()}
  },true)
  const rhythm=campusRhythm({scene,world,state,ui})
  openStop(firstStop)
  addEventListener('hashchange',()=>openStop(location.hash.slice(1)))
  addEventListener('resize',resize);addEventListener('blur',clear)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clear()})
  const shortcuts={KeyH:'overview',KeyM:'map',KeyJ:'journal',KeyP:'snap',Escape:'pause',Space:'jump',KeyT:'time',KeyE:'interact',KeyG:'directory',KeyO:'weather',KeyV:'view',KeyI:'bag'}
  addEventListener('keydown',e=>{
    if(e.code==='KeyY'&&mp.active&&!social.asking&&!e.repeat&&!e.isComposing&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.target.closest?.('input,textarea,select')){
      voice.toggle();return
    }
    if(detention){
      if(e.code==='Escape'&&!e.repeat)detention.skip()
      return
    }
    if(state.wheelOpen||state.aerial)return
    // In a room, Enter opens a line to everyone in it, party games included.
    if(e.code==='Enter'&&mp.active&&(!session||session.own)&&!state.paused&&!lens.active&&!e.repeat&&!e.isComposing&&!e.target.closest?.('input,textarea,select,button,dialog')){
      e.preventDefault();chat.quick();return
    }
    if(session){
      // Party games read their own keys.
      if(session.own){
        if(e.code==='Escape'){
          e.preventDefault()
          if(!e.repeat){if(session.simulation)session.pause();else finish()}
        }
        return
      }
      if(e.code==='Escape'||e.code==='KeyE'||e.code==='Space'){
        e.preventDefault();if(!e.repeat){if(e.code==='Escape')finish();else session.press()}
      }
      return
    }
    if(state.seat){
      if(e.isComposing||e.altKey||e.ctrlKey||e.metaKey)return
      if(e.target instanceof HTMLTextAreaElement||e.target instanceof HTMLSelectElement){
        if(e.code==='Escape')e.target.blur()
        return
      }
      if(e.repeat)return
      if(e.code==='Escape'||e.code==='KeyE')standUp()
      else if(e.code==='KeyV')state.seat.first=!state.seat.first
      else if(e.code==='ArrowLeft'||e.code==='ArrowRight')document.querySelector(e.code==='ArrowLeft'?'#previousPage':'#nextPage').click()
      return
    }
    if(e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement||e.target instanceof HTMLTextAreaElement)return
    if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return
    if(!state.paused&&!e.repeat&&quests.current?.fps&&quests.key(e.code)){e.preventDefault();return}
    if(!state.paused&&!e.repeat&&!lens.active&&sequence.press(e.code)){e.preventDefault();return}
    if(!state.paused&&!lens.active&&social.key(e.code,e.repeat)){e.preventDefault();return}
    if(!state.paused&&!e.repeat&&!lens.active&&quests.key(e.code)){
      if(e.code==='KeyU'&&state.phoneOpen)special.start(e.timeStamp)
      e.preventDefault();return
    }
    if(!state.paused&&!lens.active&&e.code==='KeyR'){if(!e.repeat)weapons.attack();return}
    // Arrows still turn the view where the player cannot walk.
    if(!state.paused&&!lens.active&&e.code==='ArrowUp'&&!state.ride&&!cradled()){e.preventDefault();if(!e.repeat)quests.key('KeyU');return}
    if(!e.repeat&&state.tank&&e.code==='KeyX'){fire();return}
    if(!state.paused&&!e.repeat&&['car','scooter'].includes(state.mode)){
      if(e.code==='KeyL'||e.code==='KeyH'){state.headlights=!(state.headlights??state.night>.3);return}
      if(e.code==='KeyO'&&state.mode==='car'&&!state.tank&&state.speed<.12){state.driverDoor=!state.driverDoor;return}
    }
    if(state.rest&&!state.paused&&['Escape','Space','KeyA','KeyW','KeyD','KeyS'].includes(e.code)){e.preventDefault();getUp();return}
    // F gets in or out of whatever has wheels.
    if(!state.paused&&e.code==='KeyF'){
      e.preventDefault()
      if(e.repeat)return
      if(state.near?.ride)state.near.act()
      else if(state.mode!=='walk')changeMode('walk')
      return
    }
    if(state.ride&&['KeyQ','Space'].includes(e.code)){e.preventDefault();return}
    if(!state.paused&&!e.repeat&&e.code==='KeyZ'){lens.open('flight');return}
    if(!state.paused&&!e.repeat&&e.code==='KeyQ'){pose();return}
    if(!state.paused&&e.code==='Space'&&(state.boat||state.mode!=='walk')){e.preventDefault();keys.add(e.code);return}
    // Number keys choose a weapon, as in GTA. Rides are on F and the wheel.
    if(!state.paused&&!state.aerial&&!e.repeat&&/^Digit[1-9]$/.test(e.code)){weapons.select(Number(e.code.slice(5))-1);return}
    if(e.code==='Escape'&&state.paused)return
    if(shortcuts[e.code]){
      if(e.code==='Space'&&e.target instanceof HTMLButtonElement)return
      e.preventDefault();if(!e.repeat)ui.shortcut(shortcuts[e.code]);return
    }
    // A key held through an activity exit must be released before steering again.
    if(state.paused||e.repeat)return
    if(e.code.startsWith('Arrow'))e.preventDefault()
    keys.add(e.code)
  })
  addEventListener('keyup',e=>keys.delete(e.code))
  canvas.onpointerdown=e=>{
    if(drag||state.paused||state.aerial||state.wheelOpen||session?.stage)return
    if(e.pointerType==='mouse'&&quests.current?.mouseAim){
      if(e.button===0){quests.current.mouseAim.lock();fire()}
      return
    }
    if(quests.current?.fps&&e.pointerType==='mouse')return
    // Party games aim and hit with the left button; the right one turns the view.
    if(session?.aims&&e.pointerType==='mouse'&&e.button===0)return
    document.activeElement?.blur();capture(e);drag={x:e.clientX,y:e.clientY,id:e.pointerId}
  }
  canvas.onpointermove=e=>{
    if(quests.current?.fps&&e.pointerType==='mouse')return
    if(drag?.id!==e.pointerId)return
    const delta=lookDelta(state.controls,e.pointerType,e.clientX-drag.x,e.clientY-drag.y)
    if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>1)drag.moved=true
    state.yaw+=delta.x;pitch=clamp(pitch+delta.y,quests.current?.fps?-.8:-.36,.94)
    drag.x=e.clientX;drag.y=e.clientY
  }
  canvas.onpointerup=e=>{
    if(drag?.id===e.pointerId&&e.pointerType==='mouse'&&e.button===0&&!drag.moved&&!weapons.attack())fire()
    if(drag?.id===e.pointerId)drag=null
  }
  canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=null}
  canvas.onwheel=e=>{if(!session?.stage&&!state.aerial&&!state.seat)camDist=clamp(camDist+e.deltaY*.006,2.55,9.4)}
  canvas.oncontextmenu=e=>e.preventDefault()
  function moveStick(e){
    if(controlId!==e.pointerId)return
    const r=stick.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,z=e.clientY-r.top-r.height/2
    const radius=r.width*.31,d=Math.max(Math.hypot(x,z),radius)
    joyX=x/d;joyZ=z/d;stick.firstElementChild.style.transform=`translate(${joyX*radius}px,${joyZ*radius}px)`
  }
  stick.onpointerdown=e=>{if(controlId!=null)return;controlId=e.pointerId;capture(e);moveStick(e)}
  stick.onpointermove=moveStick
  stick.onpointerup=stick.onpointercancel=stick.onlostpointercapture=e=>{
    if(controlId!==e.pointerId)return
    controlId=null;joyX=joyZ=0;stick.firstElementChild.style.transform=''
  }
  function struckFleet(mass,speed){
    condition.hit('vehicle',speed,t)
    motion.scale(1-.9*mass/(hull.mass+mass))
    shake(speed/(hull.kind==='tank'?30:14),'crash');quests.damage('wall',speed*.5)
  }
  // Slide along whatever the bodywork touched. Only a square hit against
  // something solid stops the vehicle, with a short recoil off the bumper.
  function glance(dt){
    const speed=vel.length(),travel=Math.atan2(vel.x,-vel.z)
    if(speed<.02){motion.reset();return false}
    for(let k=1;k<=6;k++)for(const side of [1,-1]){
      const off=side*k*.2,v=speed*Math.cos(off)
      const x=pos.x+Math.sin(travel+off)*v*dt,z=pos.z-Math.cos(travel+off)*v*dt
      if(!fitsCar(x,z,heading))continue
      pos.x=x;pos.z=z
      if(t-scraped>.3){
        motion.scale(1-.7*Math.sin(off)**2)
        const normalSpeed=speed*Math.abs(Math.sin(off))
        if(normalSpeed>1.4){
          condition.hit('scrape',normalSpeed,t);quests.damage('scrape',speed);shake(normalSpeed/9,'scrape')
        }
      }else motion.scale(Math.exp(-dt*(.5+2.1*Math.abs(Math.sin(off)))))
      scraped=t
      // Let the wall bring the nose round so holding the throttle frees it.
      const align=clamp(off,-1.5*dt,1.5*dt)
      if(fitsCar(x,z,heading+align)){heading+=align;if(!state.tank)state.yaw+=align}
      return true
    }
    if(speed>2.2){condition.hit('wall',speed,t);shake(speed/9,'crash');quests.damage('wall',speed)}
    motion.rebound(speed>2.2?.15:0)
    scraped=t
    return false
  }
  function walk(dt,draw=true){
    state.drift=null
    if(dive)return advanceDive(dt,draw)
    if(state.rest){
      if(joyX||joyZ)getUp()
      else{hero.animate(t,phase,0,false,0,false,false,false,null,{pose:state.pose,support:state.support});return 0}
    }
    if(state.fall){
      if(!state.fall.reaction.update(t,dt))return 0
      state.fall=null;lastHud=-1
    }
    if(state.seat){desk.tick();hero.animate(t,0,0,false,0,false,false,true);return 0}
    if(cradled()){
      const key=k=>+keys.has(k)
      state.yaw+=(key('ArrowRight')-key('ArrowLeft'))*dt*2.19
      pitch=clamp(pitch+(key('ArrowDown')-key('ArrowUp'))*dt*1.24,-.36,.94)
      return 0
    }
    if(state.ride){
      const key=k=>+keys.has(k)
      state.yaw+=(key('ArrowRight')-key('ArrowLeft'))*dt*2.19
      pitch=clamp(pitch+(key('ArrowDown')-key('ArrowUp'))*dt*1.24,-.36,.94)
      heading=-hero.root.rotation.y
      return 0
    }
    const key=k=>+keys.has(k),lowest=quests.current?.fps?-.8:-.36
    state.yaw+=(key('ArrowRight')-key('ArrowLeft'))*dt*2.19
    pitch=clamp(pitch+(key('ArrowDown')-key('ArrowUp'))*dt*1.24,lowest,.94)
    if(state.lookout){
      state.yaw+=(key('KeyD')-key('KeyA'))*dt*1.2
      pitch=clamp(pitch+(key('KeyS')-key('KeyW'))*dt,-.16,1.1)
      return 0
    }
    const boarding=garage.busy(t)
    const boost=!boarding&&(state.run||key('ShiftLeft')||key('ShiftRight'))
    const driving=state.mode==='car',motor=driving||state.mode==='scooter',board=state.mode==='board'
    const held=boarding||state.hold||state.grabbed||state.emote?.lock,xInput=held?0:key('KeyD')-key('KeyA')+joyX,zInput=held?0:key('KeyS')-key('KeyW')+joyZ
    const throttle=Math.min(1,motor?Math.abs(zInput):Math.hypot(xInput,zInput))
    if(xInput||zInput)state.pose=null
    state.surface=state.swim?'water':surfaceAt(state,sites)
    const strafe=state.first||state.shoulder||(!boost&&zInput>=0&&!!(xInput||zInput))
    const {speed:signed,rotation,steering,braking,drifting,slip,running}=motion.advance({mode:state.swim?'swim':state.boat?'boat':state.tank?'tank':state.mode,
      x:xInput,z:zInput,yaw:state.yaw,heading,boost,brisk:key('KeyC'),strafe,brake:state.brake||key('Space'),
      topScale:motor?condition.topScale:walkScale(state,key('KeyC'),boost),
      wet:isRaining(state),surface:state.surface,air:lift>0,tune:state.tune},dt)
    state.runningContact=running&&signed>=3.5
    let canTurn=!driving||!rotation||fitsCar(pos.x,pos.z,heading+rotation)
    // Beside a wall the tail needs a few centimetres before the car can turn.
    if(!canTurn)for(const side of [1,-1,2,-2]){
      const x=pos.x+side*.035*Math.cos(heading),z=pos.z+side*.035*Math.sin(heading)
      if(!fitsCar(x,z,heading+rotation))continue
      pos.x=x;pos.z=z;canTurn=true;break
    }
    if(canTurn)heading+=rotation
    drive.steer=steering;drive.braking=!!braking;drive.reverse=signed<-.05
    if(motor&&!state.tank)state.drift={on:drifting,slip}
    if(motor){
      if(canTurn)state.yaw+=rotation
      else vel.set(Math.sin(heading)*signed,0,-Math.cos(heading)*signed)
      // While sliding the camera looks where the car is going, not where it points.
      if(!drag&&signed>1&&!state.tank)state.yaw+=Math.sin(heading-slip*.7-state.yaw)*dt*4
    }
    hero.root.rotation.y=-heading
    const speed=vel.length()
    vertical-=dt*13.55;lift=Math.max(0,lift+vertical*dt);if(!lift)vertical=0
    state.air=lift>0
    if(state.boat||state.swim){
      const navigable=state.swim?canSwim:canRow
      const steps=Math.ceil(speed*dt/.14)||1,a=pos.x,b=pos.z
      for(let i=0;i<steps;i++){
        const x=pos.x+vel.x*dt/steps,z=pos.z+vel.z*dt/steps
        if(navigable(x,pos.z))pos.x=x
        if(navigable(pos.x,z))pos.z=z
      }
      const moving=Math.hypot(pos.x-a,pos.z-b)/dt
      if(moving<speed*.2)motion.reset()
      pos.y=waterLevel+(state.swim?-swimRootDepth:.074)+.018*Math.sin(t*2.5);phase+=dt*(.56+moving*1.06)
      if(!draw)return moving
      if(state.swim)hero.animate(t,phase,moving,false,0,false,false,false,null,{swim:true})
      else hero.animate(t,phase,moving,false,0,true)
      return moving
    }
    // Keep the capsule at leg height even mid-jump to prevent hopping through the lake edge.
    const n=Math.max(1,Math.ceil(dt*speed/.2))
    const oldX=pos.x,oldZ=pos.z
    for(let i=0;i<n;i++){
      const x=pos.x+vel.x*dt/n,z=pos.z+vel.z*dt/n
      if(driving){
        garage.shove?.(x,z,heading,vel,footprint(),struckFleet)
        if(fitsCar(x,z,heading)){pos.x=x;pos.z=z}
        else if(!glance(dt/n))break
        continue
      }else if(state.deck?.roof){
        const r=state.deck.roof
        pos.x=clamp(x,r.x-r.half,r.x+r.half);pos.z=clamp(z,r.z-r.half,r.z+r.half)
      }else if(state.deck){
        if(onDeck(state.deck.gallery,x,pos.z))pos.x=x
        if(onDeck(state.deck.gallery,pos.x,z))pos.z=z
      }else{
        if(!state.inside&&state.mode==='walk'&&!lift&&throttle>.1&&Math.abs(z+461)<20){
          const path=lakeWade(pos,x,z,world)
          if(path){
            dive={path,elapsed:0};heading=path.from.yaw;motion.reset()
            state.pose=state.near=state.arrival=null;state.canSail=false;lastHud=-1
            return advanceDive(dt,draw)
          }
        }
        if(state.inside||canStep(pos.x,pos.z,x,pos.z))pos.x=x
        if(state.inside||canStep(pos.x,pos.z,pos.x,z))pos.z=z
      }
      const floor=floorAt(pos.x,pos.z)
      capsule.start.set(pos.x,floor+.346,pos.z);capsule.end.set(pos.x,floor+1.42,pos.z)
      const hit=(state.inside?.world||world).capsuleIntersect(capsule)
      if(hit){
        pos.x+=hit.normal.x*hit.depth;pos.z+=hit.normal.z*hit.depth
        if(state.mode!=='walk'&&lastMoving>4&&-vel.dot(hit.normal)>4.8)wallImpact={side:vel.x*hit.normal.z-vel.z*hit.normal.x<0?-1:1,dx:vel.x,dz:vel.z,force:-vel.dot(hit.normal)}
        if(vel.dot(hit.normal)<0)vel.addScaledVector(hit.normal,-vel.dot(hit.normal)).setY(0)
      }
    }
    pos.y=floorAt(pos.x,pos.z)+lift
    const distance=Math.hypot(pos.x-oldX,pos.z-oldZ)
    const floorSample=state.inside?.heightAt??(!state.inside&&!state.deck?ground:null)
    const stair=state.mode==='walk'&&floorSample&&stepSurface(floorSample,pos.x,pos.z,heading)
    const moving=Math.min(speed,distance/dt)
    if(state.mode!=='walk'){
      cycleDistance+=signed<0?-distance:distance
      if(state.bike&&throttle&&!braking)pedalDistance+=distance
      if(moving<speed*.35)motion.reset()
    }else if(!lift)phase+=gaitPhase(distance,moving,stair)
    lastMoving=moving
    if(state.mode==='walk'&&!state.inside&&moving>4.6&&!memory.get('ran')){
      runDistance+=distance;if(runDistance>6)memory.set('ran')
    }
    const forward=(vel.x*Math.sin(heading)-vel.z*Math.cos(heading))/(speed||1)
    const lateral=(vel.x*Math.cos(heading)+vel.z*Math.sin(heading))/(speed||1)
    if(!draw)return moving
    if(state.mode==='walk'){
      drawWalk=true;drawFloor=floorSample
      walkPose.pose=state.pose;walkPose.vertical=vertical;walkPose.forward=forward;walkPose.lateral=lateral
      walkPose.forceRig=state.handsBusy||state.eating;walkPose.support=state.support
    }else hero.animate(t,state.bike?crankAngle(pedalDistance):phase,driving?0:moving,state.bike,lift,false,false,driving,floorSample,null)
    if(moving>.12)state.driverDoor=false
    if(motor||board){
      const settings={throttle,signedSpeed:Math.sign(signed)*moving,door:state.driverDoor,lights:state.headlights,roughness:state.surface==='grass'?.94:state.surface==='stone'?.35:.11}
      if(state.tank)car.hide()
      else if(driving)car.update(t,moving,cycleDistance,steering,state.night,braking,settings)
      else ride.update(state.mode,t,moving,cycleDistance,steering,state.night,braking,settings)
    }
    garage.animate(t,heading,{throttle,distance:cycleDistance,speed:moving,braking,aim:state.yaw-heading,
      elevation:quests.current?.id==='balloons'?clamp(.21-pitch,-.32,1.02):clamp(.32-pitch*.7,.08,.48),lights:state.headlights??state.night>.3})
    return moving
  }
  // Resolve collisions on the authoritative position. Render only the last pair of samples.
  function advance(dt){
    wallImpact=0;state.runningContact=false
    if(state.fall||state.rest||state.seat||state.lookout||state.ride||cradled()){residue=0;interpolate=drawWalk=false;return walk(dt)}
    residue=Math.min(residue+dt,physicsStep*10)
    const count=Math.floor(residue/physicsStep)
    for(let i=0;i<count;i++){
      drawWalk=false
      fromStep.copy(pos);residue-=physicsStep
      stepSpeed=walk(physicsStep,i===count-1)
      interpolate=true
    }
    return stepSpeed
  }
  function follow(dt){
    const driving=state.mode==='car'
    const motor=driving||state.mode==='scooter',back=motor&&(keys.has('KeyC')||state.rearView)
    const reduced=driveEffects.reduced,canMove=motionAllowed(state,reduced)
    const followCar=chase.sample(state,dt,{rear:back,heading,drag:!!drag,reduced})
    const effectsEnabled=canMove&&(!motor||followCar.enabled)
    if(state.tank&&quests.current?.id==='balloons'){quests.current.view(pitch);return}
    head.visible=!(driving&&state.first)
    if(state.rest){
      const bed=state.rest.point.kind==='bed',side=bed?-Math.sign(pos.x):0
      hero.root.visible=!state.first
      const a=state.yaw+(bed?side*1.46:.44)
      camera.position.copy(pos);camera.position.y+=bed?.64:state.first?1.23:1.83
      if(!state.first){
        const distance=bed?clamp(1.07/(Math.tan(camera.fov*pi/360)*camera.aspect),1.8,3.15):1.72
        camera.position.x+=Math.sin(a)*distance;camera.position.z+=Math.cos(a)*distance
        camera.lookAt(pos.x,pos.y+(bed?.17:.91),pos.z)
      }else camera.rotation.set(-pitch,-state.yaw,0,'YXZ')
      return
    }
    if(driving&&state.first){
      hero.root.visible=!state.tank;camera.fov=68+followCar.fov;camera.updateProjectionMatrix()
      if(state.tank)camera.position.set(0,2.22,-.71).applyAxisAngle(T.Object3D.DEFAULT_UP,-state.yaw).add(pos)
      else camera.position.set(-.344,1.27,.077).applyQuaternion(hero.root.quaternion).add(pos)
      camera.rotation.set(state.tank?.21-pitch:-pitch,back?-heading-pi:-state.yaw,0,'YXZ');return
    }
    if(state.ride&&state.first){
      hero.root.visible=false
      if(camera.fov!==68){camera.fov=68;camera.updateProjectionMatrix()}
      camera.position.copy(pos);camera.position.y+=state.ride.stand?1.52:1.2
      camera.rotation.set(-pitch,-state.yaw,0,'YXZ');return
    }
    if(dive?.path.vault&&!state.first){
      const {path,elapsed}=dive,u=elapsed/path.duration
      const x=Math.sin(heading),z=-Math.cos(heading),side=path.side
      const outward=1.6+1.4*T.MathUtils.smoothstep(u,.28,.92)
      const back=4.15*side
      hero.root.visible=true
      camera.position.set(pos.x+x*outward+z*back,pos.y+2.15,pos.z+z*outward-x*back)
      camera.lookAt(pos.x,pos.y+.79,pos.z)
      return
    }
    const floor=pos.y-lift
    eyeFloor=Math.abs(floor-eyeFloor)>.55?floor:T.MathUtils.damp(eyeFloor,floor,13,dt)
    if(state.seat){
      const first=state.seat.first,booth=state.inside.room==='单人学习舱',angle=state.yaw+(first||booth?0:.63)
      hero.root.visible=!first
      camera.position.copy(pos);camera.position.y+=first?1.26:1.79
      if(!first){camera.position.x-=1.43*Math.sin(angle);camera.position.z+=1.43*Math.cos(angle)}
      const targetY=pos.y+(first?(camera.aspect<.83?state.seat.kind==='desk'?.45:.55:.87):1.04)
      camera.lookAt(pos.x+Math.sin(state.yaw)*.71,targetY-(pitch-.32)*(first?1:2),pos.z-Math.cos(state.yaw)*.71)
      return
    }
    // Orbit the camera independently of the steering direction when watching the crank.
    const side=state.bike&&state.sideView
    const fall=state.fall?Math.sin(pi*clamp((t-state.fall.start)/state.fall.reaction.duration,0,1)):0
    const yaw=side?heading-pi/2:followCar.yaw,tilt=side?.038:pitch+fall*.16
    cameraBoost=motor||!canMove?0:T.MathUtils.damp(cameraBoost,T.MathUtils.smoothstep(state.speed||0,2.4,8),4,dt)
    const shoulder=state.shoulder&&!side&&!state.first&&state.mode==='walk'&&!state.swim&&!state.boat
    // Reveal the checkpoint beside the backpack on the north approach, without turning the player.
    const gateView=!state.inside&&!state.first&&state.mode==='walk'&&!state.ride&&pos.z>gateway.z+8&&Math.abs(pos.x-gateway.x)<5
    const framing=gateView?T.MathUtils.smoothstep(pos.z-gateway.z,8,18)*T.MathUtils.smoothstep(Math.cos(yaw),.81,.99)*
      (1-T.MathUtils.smoothstep(Math.abs(pos.x-gateway.x),1,5)):0
    const offset=framing*Math.min(.78,camDist*.142)*(camera.aspect<.83?-1:1)
    shoulderOffset=T.MathUtils.damp(shoulderOffset,shoulder?.46:offset,8,dt)
    vehicleOffset=T.MathUtils.damp(vehicleOffset,driving||state.ride?2:state.bike?.8:0,7,dt)
    let distance=side?clamp(camDist*.65,2.7,6)*Math.max(1,1.06/camera.aspect):camDist*(shoulder?.69:1)+vehicleOffset+cameraBoost*.33+followCar.extra
    const fov=state.lookout?clamp(camDist*13,30,78):side?38:(camera.aspect<.83?68:state.first||state.inside?64:54)+cameraBoost*4+followCar.fov
    // Fit the outer beds on narrow screens without moving the player out of reach.
    if(camera.aspect<1.2&&!state.inside&&!state.first&&!shoulder&&state.mode==='walk'){
      const bed=vegetableGarden.plots[1],range=Math.hypot(pos.x-bed.x,pos.z-bed.z)
      const extra=clamp(3.9/(camera.aspect*Math.tan(fov*pi/360))-6.5,0,8)
      distance+=extra*(1-T.MathUtils.smoothstep(range,2,9))
    }
    if(fov!==camera.fov){camera.fov=fov;camera.updateProjectionMatrix()}
    camera.rotation.set(-tilt,-yaw,0,'YXZ')
    if(state.lookout){
      camera.position.set(tower[0]+Math.sin(yaw)*6.18,towerBase.podium+29.91,tower[1]-Math.cos(yaw)*6.18)
      hero.root.visible=false;return
    }
    if(state.first||(state.boat&&nearPath(hong,pos.x,pos.z,6.5))){
      hero.root.visible=false;camera.position.copy(pos);camera.position.y=eyeFloor+lift+(state.boat?1.26:1.59-fall*1.06)
      if(state.fall)camera.rotateZ(fall*state.fall.side*.32)
      return
    }
    ray.origin.set(pos.x,eyeFloor+lift*.34+(side?.92:1.49),pos.z)
    lag.lerp(vel,1-Math.exp(-dt*9))
    if(!side&&effectsEnabled)ray.origin.addScaledVector(lag,driving?-.013:-.025)
    const reach=Math.abs(shoulderOffset)
    if(reach>.01){
      ray.direction.set(Math.cos(yaw),0,Math.sin(yaw)).multiplyScalar(Math.sign(shoulderOffset))
      const wall=(state.inside?.world||world).rayIntersect(ray)
      ray.origin.addScaledVector(ray.direction,wall?clamp(wall.distance-.17,0,reach):reach)
    }
    ray.direction.set(-Math.sin(yaw)*Math.cos(tilt),Math.sin(tilt)+(side?0:.51/5.5),Math.cos(yaw)*Math.cos(tilt)).normalize()
    if(state.inside&&ray.direction.y>0){ray.direction.y=Math.min(ray.direction.y,.54);ray.direction.normalize()}
    const hit=(state.inside?.world||world).rayIntersect(ray)
    let d=hit?Math.min(distance,Math.max(.15,hit.distance-.2)):distance
    if(state.inside||hit||orbitRange<distance-.05){
      // Check the edges of the near plane around door jambs and outside corners.
      const dx=.12*Math.cos(yaw),dz=.12*Math.sin(yaw),x=ray.origin.x,z=ray.origin.z
      for(const s of [-1,1]){
        ray.origin.x=x+s*dx;ray.origin.z=z+s*dz
        const edge=(state.inside?.world||world).rayIntersect(ray)
        if(edge)d=Math.min(d,Math.max(.15,edge.distance-.18))
      }
      ray.origin.x=x;ray.origin.z=z
    }
    if(state.inside&&ray.direction.y>0)d=Math.min(d,((state.inside.ceiling||3)-.27-ray.origin.y)/ray.direction.y)
    if(state.deck?.gallery&&ray.direction.y>0)d=Math.min(d,(7.18-ray.origin.y)/ray.direction.y)
    hero.root.visible=!state.tank&&d>1.28
    if(state.swim&&stoneBanks){
      // The visible retaining wall sits below the railing colliders. Trace at
      // water level so a pitched camera cannot climb through the bank lip.
      const horizontal=Math.hypot(ray.direction.x,ray.direction.z)
      bankProbe.ray.direction.set(ray.direction.x/horizontal,0,ray.direction.z/horizontal)
      for(let i=-1;i<=1;i++){
        const offset=i*.12
        bankProbe.ray.origin.set(ray.origin.x+offset*Math.cos(yaw),waterLevel+.12,ray.origin.z+offset*Math.sin(yaw))
        bankProbe.far=d*horizontal+.22
        bankHits.length=0
        bankProbe.intersectObject(stoneBanks,false,bankHits)
        if(bankHits.length)d=Math.min(d,Math.max(.15,(bankHits[0].distance-.22)/horizontal))
      }
    }
    orbitRange=Math.min(d,T.MathUtils.damp(orbitRange,d,9,dt))
    camera.position.copy(ray.origin).addScaledVector(ray.direction,orbitRange)
    camera.position.y=Math.max((state.boat||state.swim?waterLevel:floorAt(camera.position.x,camera.position.z))+.32,camera.position.y)
    if(!state.inside&&!state.boat&&hillHeight(pos.x,pos.z)>0){
      camera.position.y=Math.max(camera.position.y,hillHeight(camera.position.x,camera.position.z)+1.06)
    }
    if(jolt&&effectsEnabled){
      camera.position.y+=.055*jolt*Math.sin(t*61);camera.rotateZ(.011*jolt*Math.sin(t*47))
    }
    if(state.swim&&hero.root.visible&&orbitRange<1.75){
      // When backing into the bank, keep the swimmer in frame from above.
      const close=1-T.MathUtils.smoothstep(orbitRange,.65,1.75)
      camera.position.y=Math.max(camera.position.y,waterLevel+.32+close)
      const range=Math.hypot(camera.position.x-pos.x,camera.position.z-pos.z)
      camera.rotation.x=-T.MathUtils.lerp(tilt,Math.atan2(camera.position.y-waterLevel-.16,range),close)
    }
  }
  function proximity(){
    let nearest=Infinity;state.near=null
    state.canSail=!state.inside&&!state.boat&&!state.swim&&!state.deck&&!state.lookout&&(Math.hypot(pos.x-dock.x,pos.z-dock.z)<4.6||onLakeSteps(pos.x,pos.z)?.sign===1)
    if(dive){state.canSail=false;return}
    if(state.seat||state.fall)return
    const holding=social.prompt()
    if(holding){state.near={...holding,icon:'Heart'};return}
    if(state.ride){state.near={label:'下车',act:()=>mp.carpool.getOff(),ride:true};return}
    if(state.eating){state.near={label:'结束用餐',act:clearMeal};return}
    if(state.rest){
      const meal=state.meal&&state.rest.point.kind==='seat'
      state.near={label:meal?'享用'+state.meal:state.pose==='lie'?'起床':'起身',act:()=>{
        if(meal)eat()
        else getUp()
      }};return
    }
    if(state.lookout){state.near={label:'返回塔下',act:leave};return}
    if(state.deck?.roof)return
    function offer(point,radius,label,act){
      const d=Math.hypot(pos.x-point.x,pos.z-point.z)
      if(d<radius&&d<nearest){nearest=d;state.near={label,act}}
    }
    const h=state.inside,story=ui.story
    ui.dinner.offer(offer)
    ui.roomsLife.offer(offer)
    named.offer(offer)
    if(state.deck){
      for(const exit of state.deck.gallery.exits){
        const site=sites[exit.site]
        offer(exit,2.35,`进入${site.name}二楼`,()=>enter(site,'',2))
      }
    }else if(h?.stairTo){
      const dest=pos.z<h.endZ+1.8?h.stairTo:pos.z>h.spawnZ-1.4?h.floor:null
      if(dest)state.near={label:`进入${dest}楼`,act:()=>enter(h.site,'',dest)}
    }else if(h){
      offer({x:0,z:h.depth},2.1,h.shop?'回到如意坊':h.room==='卫浴'?'返回宿舍':h.room?'返回大堂':'离开建筑',leave)
      for(const d of h.doors){
        if(d.selectSeat)offer(d,2.1,'自助选座',()=>ui.selectSeat(h.site,'自习室'))
        else if(d.gallery)offer(d,2,`前往${d.name}`,()=>crossGallery(d.gallery,h.site))
        else if(d.exit)offer(d,2,'返回大堂',leave)
        else if(d.levels&&h.stairs.length)offer(d,2,'楼梯间',h.stairs.length===1?()=>climb(h.stairs[0]):ui.roomTools)
        else offer(d,2,d.levels?'选择楼层':`进入${d.name}`,d.levels?ui.directory:()=>enter(h.site,d.name,h.floor))
      }
      for(const p of h.locations)if(p.kind==='commerce')offer(p,p.radius,p.label,()=>ui.interactAt(p))
      for(const point of classroomActions(h))offer(point,point.radius,point.label,()=>ui.classroom(point.tab,point.side))
      for(const seat of h.seats){
        const d=Math.hypot(pos.x-seat.x,pos.z-seat.z)
        if(d<(seat.exitX!=null?1.36:2.47)&&d<nearest&&pos.z>seat.z-.45&&(h.room!=='单人学习舱'||Math.abs(pos.x-seat.x)<1.23)){
          nearest=d;state.near={seat,label:`坐下学习 · ${seat.id}`,act:()=>sit(seat)}
        }
      }
      const {room,site}=h
      if(h.card?.visible)offer(h.card.position,1.85,'捡起饭卡',()=>story.open('card'))
      if(room==='健身房')offer({x:0,z:3.5},1.9,'哑铃弯举',()=>start('gym'))
      if(room==='主球场'&&site.id===7){
        offer({x:0,z:20},2.8,'罚球练习',()=>start('basket'))
        offer({x:7.9,z:0},3.5,'罚球练习',()=>start('basket'))
        if(host.root.visible&&!host.down)offer(host.root.position,3.1,'和阿岑聊聊',()=>story.open('captain'))
      }
      if(room==='4102 教室'&&site.id===17){
        const exam=story.eligible('exam')
        offer({x:1.92,z:8.5},2.45,exam?'参加期末考':'看看复习纸条',()=>story.open(exam?'exam':'lecture'))
        offer(host.root.position,2.6,'和小满复习',()=>story.open('lecture'))
      }
      if(room==='2F 局解实验室'&&site.id===20)offer({x:2.45,z:3.98},2.86,'观察心脏模型',()=>story.open('model'))
      if(host.root.visible&&room==='四楼赠书专区'&&story.eligible('service'))offer(host.root.position,3,'支教队在备课',()=>story.open('service'))
      if(host.root.visible&&room===danceRoom&&story.eligible('dance'))offer(host.root.position,3,'街舞队合练',()=>story.open('dance'))
      if(host.root.visible&&room==='社团活动室'&&site.id===7&&story.eligible('comic'))offer(host.root.position,3,'动漫社在赶稿',story.comic)
      if(host.root.visible&&h.shop)offer(host.root.position,3.56,'和红阿姨聊聊',ui.auntie)
      else if(host.root.visible)offer(host.root.position,2.45,'交谈',()=>ui.talk(-1,host))
      for(const point of h.locations){
        if(point.kind==='commerce'||(state.near&&point.kind!=='seat'))continue
        if(point.kind==='seat'&&h.seats.some(s=>Math.hypot(s.x-point.x,s.z-point.z)<.12))continue
        const label=({bed:'躺下休息',desk:'坐到书桌前',seat:'坐下休息',piano:'弹钢琴',food:'点餐 · '+point.label,book:'阅读 · '+point.label,service:'查看房间'})[point.kind]||point.label
        offer(point,point.kind==='seat'?1.35:2.2,label,()=>ui.interactAt(point))
      }
      state.near??={label:'楼层与房间',act:ui.directory}
    }else if(state.boat){state.near={label:'返回景湖西阶',act:sail}}
    else if(state.swim){state.near={label:lakeExit(pos,world)?'就近上岸':'返回入水处',act:leaveWater}}
    else{
      for(const p of commerceDoors)offer(p,p.radius??3.2,'进入'+p.room.replace(/^一楼/,''),()=>enter(sites[24],p.room,1,p))
      offer(dock,4.6,'景湖划船',sail)
      if(state.mode==='walk'&&!state.air&&!state.racing&&nearPath(hong,pos.x,pos.z)&&bridgeVault(pos,null,world)){
        state.near={label:'翻越栏杆跳水',act:()=>jump(true)};return
      }
      if(state.mode==='walk')offer(exercisePoint,2.65,exercisePoint.label,()=>start('exercise',exercisePoint))
      if(state.mode==='walk'){
        vegetableGarden.offer(offer,ui,state)
        const animal=herd.nearest(pos)
        if(animal){
          const label=animal.species==='lamb'?'小羊':'小黄牛'
          offer(animal.root.position,2.65,`给${label}喂草`,()=>{
            if(!herd.feed(animal,t,pos))return
            const id='feed:'+animal.species;memory.set(id,(memory.get(id)||0)+1)
            ui.notice(`${label}凑过来，低头嚼起了牧草。`)
          })
        }
        if(swans.pair.some(b=>b.visible&&Math.hypot(b.position.x-pos.x,b.position.z-pos.z)<7)){
          offer(swans.focus(),6,'观察黑天鹅',()=>{memory.set('swans:pair');ui.swans()})
        }
        const farmer=socialLife.farmer
        if(socialLife.group.visible&&farmer.group.visible&&farmer.person)offer(farmer.person.root.position,3.3,'和牵牛的农伯聊聊',()=>{
          memory.set('met-farmer');ui.notice('“一大一小，两头黄牛。它们可比我还记得回去的路。”')
        })
      }
      if(onLakeSteps(pos.x,pos.z)?.sign===1)offer(pos,1,'景湖划船',sail)
      offer(shopDoor,4.21,'进入 7-Eleven',()=>enter(sites[24],sites[24].rooms[0]))
      offer(wishPoint,3.86,state.wish?'查看许愿牌':'挂许愿牌',ui.wish)
      for(const door of labSideDoors){
        const site=sites[door.site]
        offer(door,3.35,`进入${site.name}`,()=>enter(site,'',1,door))
      }
      sites.forEach(s=>{
        if(!onEntranceLanding(s.id,pos.x,pos.z))return
        const enterSite=()=>enter(s)
        const label=state.hour<6&&s.type==='dorm'?'门禁 · 去夜归窗':state.curfew&&closedLibrary(s,state.hour)?'图书馆已闭馆':`进入${s.name}`
        offer(s,s.id===35?2.25:4.2,label,enterSite)
        if(s.link){
          const [x,z]=s.link.at(0,-s.link.depth/2-1.4)
          offer({x,z},3.7,`进入${s.name}`,()=>enter(s,'',1,{x,z,yaw:s.yaw+Math.PI}))
        }
        if(chunfengSites.includes(s.id)||s.block?.court){
          offer(s.block.box,3.65,`进入${s.name}`,enterSite)
          offer({x:s.block.box.x,z:s.block.box.top-.5},3.5,`进入${s.name}`,enterSite)
          if(s.id===11)offer({x:s.block.box.x,z:s.block.box.bottom+.5},3.5,`进入${s.name}`,enterSite)
        }
        if(s.id===1)for(const side of [-1,1])offer({x:s.x+side*8.16,z:s.z-1.6},4.34,'进入图书馆',enterSite)
      })
      if(state.hour<6)for(const w of nightEntriesBySite.windows.values())offer(w,2.6,`翻窗进入${w.site.name}`,()=>start('window',{site:w.site,arrive:()=>enter(w.site,'',1,null,true)}))
      if(!state.quiet&&state.crowdDensity)for(const post of posts)offer(post,3.9,post.name,ui.guard)
      for(const guard of security.guards)if(guard.root.visible&&!guard.down)offer(guard.root.position,3.1,'和保安交谈',ui.guard)
      for(const npc of volunteers)if(npc.root.visible&&!npc.down){
        const patrol=npc.id==='student'&&story.eligible('patrol')
        offer(npc.root.position,3.5,patrol?'值勤同学叫住了你':npc.label,()=>{
          changeMode('walk');story.open(patrol?'patrol':npc.id,npc.id==='dragon'?invitations(npc):[])
        })
      }
      const seat=benchNear(k.benches,pos)
      if(seat&&state.mode==='walk')offer(seat,1.66,'坐下休息',()=>start('bench',seat))
      if(state.mode==='walk'&&tennisCourt)offer(tennisCourt,13.5,'网球 · 和程亦凡打一盘',()=>ui.invite(clubActivities.find(a=>a.kind==='clubTennis'),()=>start('clubTennis',tennisCourt)))
      if(state.mode==='walk')for(const cat of cats.cats){
        const stage=memory.get('care'+cat.id)
        const pet=()=>start('pet',cat)
        offer(cat.root.position,2.65,stage===2?'查看送医记录':stage?`看看${cat.name}`:`摸摸${cat.name}`,()=>{
          if(stage)story.cat(cat,()=>{document.querySelector('#overlay').close();pet()})
          else pet()
        })
      }
      rhythm.offer(offer)
      if(!state.near)crowd.people.forEach(s=>{if(s.root.visible&&!s.down&&!s.riding)offer(s.root.position,2.7,s.visitor!=null?'和国际访客交谈':'交谈',()=>s.visitor!=null?ui.visitor(s.visitor):ui.talk(s.role,s))})
      if(state.mode==='walk'){
        const v=garage.nearest(pos)
        if(v)state.near={label:v.label,act:()=>changeMode(v.mode,v.id),ride:true}
        // A friend's ride wins over taking a classmate's.
        const friend=mp.carpool.nearby(pos),ride=friend&&(!v||friend.distance<Math.hypot(pos.x-v.x,pos.z-v.z))
        if(ride)state.near={label:friend.label,act:()=>mp.carpool.ask(friend.id),ride:true}
        if(!ride&&!rules.banned&&!state.air&&!garage.busy(t)){
          let distance=v?Math.hypot(pos.x-v.x,pos.z-v.z):nearest
          for(const p of world.impactObstacles){
            if(!p.riding||!p.root.visible||!p.canTake)continue
            const d=pos.distanceTo(p.root.position)
            if(d>=distance||d>2.65||!garage.handoffSide(p,pos,t))continue
            distance=d
            state.near={label:p.mode==='bike'?'抢自行车':'抢电动车',rider:p,act:()=>takeRide(p),ride:true}
          }
        }
      }else state.near={label:'下车',act:()=>changeMode('walk'),ride:true}
    }
  }
  let sampleTime=0,frames=0,headroom=0,ceiling=3,ceilingAt=0,lookoutTime=0,windAt=0
  function adaptQuality(elapsed){
    // Party games in the open world are worth adapting to as well. The first
    // seconds are busy with loading and shader compiles, so they do not count.
    if(t<8||!state.autoQuality||state.activity&&!(session?.own&&!session.scene)||lens.active||aerial.active||state.wheelOpen){sampleTime=frames=headroom=0;return}
    sampleTime+=elapsed;frames++
    if(sampleTime<2.2)return
    const rate=frames/sampleTime,level=state.quality,target=small?30:60
    if(rate<target*.72&&level>0){
      // The level that struggled stays off limits for a few minutes, so quality
      // does not bounce up and down.
      ceiling=level-1;ceilingAt=t
      state.quality--;headroom=0;sampleTime=frames=0;resize();return
    }
    if(sampleTime<4)return
    headroom=rate>target*.97?headroom+1:0
    if(t-ceilingAt>240)ceiling=3
    if(headroom>=5&&level<Math.min(ceiling,state.chosenQuality??3)){state.quality++;resize();headroom=0}
    sampleTime=frames=0
  }
  // A vehicle case costs the right to drive; a fight costs a fine.
  let fine=0
  function beginDetention(officer,fought){
    social.cancel()
    const account=ui.commerce.account
    fine=fought?Math.min(50,account.total()):0
    if(fine)account.spend('打架罚款',fine)
    quests.caught()
    ui.hudControls.close();ui.clearNotice();ui.hideWind();wheel.close();lens.close();sequence.reset()
    clear();clearMeal();getUp();standUp()
    state.activity='detention';state.near=state.pose=null;state.first=state.sideView=false
    head.visible=true;hero.root.visible=!state.tank
    document.body.classList.add('playing')
    detention=detentionScene({state,hero,officer,guards:pursuit.guards,garage,camera,world,post:postView(0),ui,
      dismount:()=>changeMode('walk'),
      verdict:fought&&{title:`打架登记 · 罚款 ¥${fine}`,line:'罚款从账户里扣了。以后有话好好说，别动手。'}})
  }
  function endDetention(){
    detention.dispose();detention=null;state.activity=null;pursuit.reset()
    document.body.classList.remove('playing')
    travel(postView(0));state.first=false;hero.root.visible=true
    hero.animate(t,0,0,false,0,false,false,false,ground,{forward:0,lateral:0})
    state.securityLabel=rules.banned?`暂时禁驾 · ${rules.banned} 秒`:''
    ui.notice(rules.banned?`已在北门值勤岗登记，暂停使用车辆 ${rules.banned} 秒。`:`打架登记在案，罚款 ¥${fine}。`)
  }
  function frame(now){
    if(!load.hidden&&load.classList.contains('ready')){prev=now;return}
    const elapsed=clamp((now-prev)*.001,.001,.12),dt=elapsed*(state.wheelOpen?.18:1);prev=now
    if(quests.story.film.render(now,renderer))return
    if(state.paused||document.hidden||quests.current?.roadPaused?.(dt))return
    ui.soundtrack(session?.mode)
    adaptQuality(elapsed)
    t+=dt
    driveEffects.update(dt,heading,lens.active)
    if(state.lookout&&!lens.active){
      if(!lookoutTime)windAt=12+Math.random()*6
      lookoutTime+=dt
      if(lookoutTime>=windAt){
        windAt=lookoutTime+18
        if(Math.random()<.65){ui.towerWind();windAt=Infinity}
      }
    }else if(!state.lookout){lookoutTime=0;ui.hideWind()}
    state.raining=isRaining(state)
    vegetableGarden.update(t,state.raining)
    updateGate(dt,state,mp.remotes)
    plants(t,dt,state)
    if(!state.inside)nature(t,dt,state)
    rhythm.update(t,dt)
    state.crowdFocus=lens.active||aerial.active?camera.position:null
    shadows.update(t,camera)
    if(aerial.active){
      const solar=12-Math.abs(state.hour-12)
      dusk=clamp((8-solar)/1.55,0,1);state.night=clamp((6.1-solar)/1.3,0,1)
      students.update(t,dt,state);athletic.update(t,dt,state);socialLife.update(t,dt,state);sky(t,camera.position,dusk,state,heading);aerial.render(dt);return
    }
    // People react to where the vehicle will be drawn this frame, one step on.
    trackHull(state.inside||detention||session?0:dt)
    students.update(t,dt,state);athletic.update(t,dt,state)
    if(!state.inside)riders.update(t,dt,state)
    if(detention){
      if(detention.update(t,dt))endDetention()
      else{
        crowd.update(t,state,null,dt);security.update(t,state);sky(t,pos,dusk,state,heading)
        renderer.render(scene,camera);return
      }
    }
    if(session){
      session.update(t,dt)
      if(!session)return
      // Friends keep seeing this player, whatever is being played.
      mp.update(t,dt,state);mp.after(t,dt,state)
      if(session.scene){renderer.render(session.scene,camera);return}
      if(!state.inside){
        sky(t,session.skyPosition??pos,dusk,state,heading);crowd.update(t,state,null,dt);cats.update(t,state);session.afterCats?.(dt);swans.update(t,state);herd.update(t,state)
        socialLife.update(t,dt,state)
      }
      renderer.render(state.inside?.scene||scene,camera);return
    }
    // The officer whose grip held: off to the post.
    const officer=social.update(t,dt)
    if(officer){beginDetention(officer,rules.arrest(officer).fist);return}
    previousPos.copy(pos)
    state.footContact??=false
    const speed=state.speed=advance(dt)
    trackHull();hull.lastYaw=lastHeading;lastHeading=heading
    garage.settle?.(dt)
    jolt=jolt<.004?0:jolt*Math.exp(-7.5*dt)
    clothes.update()
    if(drawWalk&&state.mode==='walk'&&!state.fall&&!state.boat&&!state.swim){
      simulation.copy(pos)
      if(interpolate)pos.lerpVectors(fromStep,simulation,residue/physicsStep)
      hero.animate(t,phase,speed,false,lift,false,!state.inside&&!state.deck?.gallery&&state.raining,false,drawFloor,walkPose)
      quests.hand.pose(dt)
      pos.copy(simulation)
    }
    ui.commerce.tick(t,dt,hero)
    if(state.eating&&(t>=state.finishMeal||speed>.1))clearMeal()
    meal.update(t,state)
    if(!state.inside&&Math.abs(pos.z-flagBase.z)<220&&Math.abs(pos.x)<220)setWind(nationalFlag,t,state.weather)
    if(!state.inside){
      if(state.arrival&&Math.hypot(pos.x-state.arrival.x,pos.z-state.arrival.z)>10)state.arrival=null
      const contact=!dive&&!state.wheelOpen&&!lens.active&&!state.deck&&!state.boat&&!state.swim&&!state.lookout&&!state.fall&&!state.ride&&t>=invulnerableUntil&&lift<.48
      if(contact&&socialLife.group.visible&&!state.quiet&&state.crowdDensity!==0){
        const remark=socialLife.bump(t,previousPos,pos,dt,state.mode,state.runningContact,hull)
        if(remark)ui.notice(remark)
      }
      let hit=crowd.update(t,state,contact?previousPos:null,dt)
      // A vehicle keeps rolling, so it can reach several people in one frame.
      if(contact&&(!hit||hull.active))for(const actor of actors){
        // On foot, an officer who reaches you makes the arrest instead.
        if(actor.pursuer&&!hull.active)continue
        const strike=contactImpact(actor,previousPos,pos,dt,state.mode,state.onStudentHit,hull,state.runningContact)
        if(!strike)continue
        struck(strike)
        if(strike.other&&actor.knockDown(t,-strike.side,strike)){
          state.npcReactions.hit(actor,strike)
          if(strike.impactSpeed>=3.5)state.memory.set('incident')
        }
        if(strike.player){hit??=strike;if(!hull.active)break}
      }
      if(contact&&state.mode==='scooter'&&wallImpact)condition.hit('wall',wallImpact.force,t)
      if(contact&&state.mode!=='car'&&(wallImpact||hit?.player))fallOver(wallImpact||hit)
      for(const npc of volunteers){
        const p=npc.root.position
        npc.previous.copy(p)
        if(npc.reaction){
          if(npc.reaction.update(t,dt)){npc.reaction=null;npc.down=false}
          continue
        }
        npc.root.visible=!state.quiet&&state.crowdDensity>0&&!state.boat&&p.distanceToSquared(pos)<1600&&(ui.story.eligible(npc.id)||npc.id==='student'&&ui.story.eligible('patrol'))
        if(npc.root.visible){npc.root.rotation.y=Math.atan2(p.x-pos.x,p.z-pos.z);npc.animate(t,0,0,false,0);npc.detail(t,p.distanceTo(pos))}
      }
    }
    quests.update(t,dt,speed)
    const enforcement=rules.update(t,dt,state)
    state.securityLabel=enforcement.label
    state.securityStars=rules.wanted?rules.officers:0
    state.securityWarning=enforcement.warning
    if(enforcement.grab)social.grab(enforcement.officer)
    if(enforcement.caught){
      beginDetention(enforcement.officer,enforcement.fist)
      return
    }
    if(!state.inside){swans.update(t,state);cats.update(t,state);herd.update(t,state);security.update(t,state)}
    advanceTime(state,dt)
    nightEntriesBySite.floor.visible=state.hour<6
    if(state.curfew&&closedLibrary(state.inside?.site,state.hour)){
      travel(state.inside.site);ui.closed();return
    }
    for(const cat of cats.cats){
      const key='care'+cat.id
      if(memory.get(key)!==2)continue
      if((state.hour-memory.get(key+'At')+24)%24>=3)memory.set(key,3)
      else cat.root.visible=false
    }
    const solar=12-Math.abs(state.hour-12)
    dusk=T.MathUtils.damp(dusk,clamp((8-solar)/1.55,0,1),4.2,dt)
    state.night=T.MathUtils.damp(state.night,clamp((6.1-solar)/1.3,0,1),4.2,dt)
    if(state.inside){
      indoorContacts(t,dt,state,previousPos,host,residents,named)
      host.root.visible=!state.quiet&&state.crowdDensity>0&&(state.inside.room===danceRoom?ui.story.eligible('dance'):state.inside.hasGuide)
      host.root.rotation.y=Math.atan2(host.root.position.x-pos.x,host.root.position.z-pos.z)
      host.animate(t,0,0,false,0)
      state.inside.tick(t,dt,state)
      residents.update(t,state)
    }else{sky(t,lens.active?camera.position:pos,dusk,state,heading);boatUpdate(state,heading,t,phase)}
    named.update(t,dt,host)
    socialLife.update(t,dt,state)
    mp.update(t,dt,state)
    if(lens.active){ui.audio.step(t,0);lens.render(dt);return}
    const blend=interpolate&&!state.fall&&fromStep.distanceToSquared(pos)<.09
    if(blend){simulation.copy(pos);pos.lerpVectors(fromStep,simulation,residue/physicsStep)}
    mp.after(t,dt,state)
    social.after(t)
    follow(dt);quests.hand.frame()
    state.saluteReady=garage.tank?.ready(t)
    if(t-lastHud>.047){
      proximity()
      const task=!dive&&!state.fall&&quests.prompt()
      if(task)state.near=task
      else if(!quests.current)state.npcReactions.rideBy(crowd.people)
      ui.update(t,speed);lastHud=t
      driveEffects.paint(keys.has('KeyC')||state.rearView)
    }
    if(t>4&&load.hidden)quests.welcome()
    renderer.render(state.inside?.scene||scene,camera)
    if(blend)pos.copy(simulation)
    if(!load.hidden){
      if(location.hash)load.hidden=true
      else{load.classList.add('ready');showWelcome()}
    }
  }
  if(!state.inside){
    sky(t,pos,dusk,state,heading)
    if(small)await loadingStep('正在绘制第一帧…')
    else await prepareCharacterLighting(renderer,camera,scene,hero)
    prev=performance.now()
  }
  if(!load.classList.contains('failed'))renderer.setAnimationLoop(frame)
  if(!small&&!load.classList.contains('failed'))setTimeout(warmShaders,400)

  // A shader otherwise compiles when its object first comes into view, which shows
  // as a hitch. Compile the campus once, for the screen and for the lake's mirror.
  function warmShaders(){
    const previous=renderer.getRenderTarget(),mirror=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType})
    const jobs=[renderer.compileAsync(scene,camera)]
    renderer.setRenderTarget(mirror);jobs.push(renderer.compileAsync(scene,camera));renderer.setRenderTarget(previous)
    Promise.all(jobs).catch(()=>{}).finally(()=>mirror.dispose())
  }
}

boot().catch(error=>{
  showLoadError(`${bootStatus.textContent.replace('…','')}时遇到问题，请用浏览器打开完整的游戏页面。`)
  console.error(error)
})
