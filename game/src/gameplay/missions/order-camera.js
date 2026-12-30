import './order-camera.css'

// A temporary lens on the live scene. Neither the avatar nor the gameplay camera moves.
export function orderCamera({camera,scene,state,api}){
  let shot
  function play(title,caption,closing,done){
    if(shot)return
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return done()
    api.clear()
    const dialog=document.createElement('dialog'),lens=camera.clone()
    dialog.id='orderShot'
    dialog.innerHTML='<div><small></small><h2></h2></div><button type="button">跳过</button>'
    dialog.querySelector('small').textContent=title
    dialog.querySelector('h2').textContent=caption
    const room=state.inside
    shot={lens,room,closing,since:performance.now()}
    document.body.append(dialog);dialog.showModal()
    const timer=setTimeout(finish,2400)
    function finish(){
      if(!dialog.isConnected)return
      clearTimeout(timer);dialog.close();dialog.remove();shot=null;api.clear()
      if(room===state.inside)done()
    }
    dialog.querySelector('button').onclick=finish
    dialog.oncancel=e=>{e.preventDefault();finish()}
    dialog.onkeydown=e=>{
      e.stopPropagation()
      if(['Space','Escape','Enter'].includes(e.code)){e.preventDefault();finish()}
    }
  }
  function render(now,renderer){
    if(!shot)return false
    const {lens,since,room,closing}=shot
    const u=Math.min(1,Math.max(0,(now-since)/2400)),ease=.5-.5*Math.cos(Math.PI*u)
    lens.aspect=camera.aspect;lens.fov=camera.fov*(closing?.83+.17*ease:1-.17*ease)
    lens.updateProjectionMatrix();lens.quaternion.copy(camera.quaternion);lens.rotateY((ease-.5)*.09)
    renderer.render(room?.scene??scene,lens)
    return true
  }
  return {play,render,get playing(){return !!shot}}
}
