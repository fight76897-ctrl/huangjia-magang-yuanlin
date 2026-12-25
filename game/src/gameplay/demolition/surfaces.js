import * as T from 'three'

// Load only on entering a round. Share the three maps across all its meshes.
export function fractureMaps(small){
  if(typeof Image==='undefined')return {}
  const loader=new T.TextureLoader()
  function read(url,repeat){
    const texture=loader.load(url.href,map=>{
      if(small&&map.image.width>512){
        const half=document.createElement('canvas');half.width=half.height=512
        half.getContext('2d').drawImage(map.image,0,0,512,512);map.image=half
      }
    })
    texture.colorSpace=T.SRGBColorSpace
    if(repeat)texture.wrapS=texture.wrapT=T.RepeatWrapping
    return texture
  }
  const stone=read(new URL('./aggregate.png',import.meta.url),true)
  const brick=read(new URL('./broken-brick.png',import.meta.url),true)
  const blast=read(new URL('./blast-cloud.png',import.meta.url),false)
  return {stone,brick,blast,dispose(){stone.dispose();brick.dispose();blast.dispose()}}
}
