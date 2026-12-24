// Every sign in the game is drawn on a canvas. Where the computer runs in
// Japanese, the browser picked a Japanese face for characters missing from the
// first font, and 门 came out in the wrong form. Ask for simplified Chinese
// wherever text is drawn, and name the Chinese system fonts before the generic.
const faces='"Microsoft YaHei","PingFang SC","Hiragino Sans GB","Noto Sans SC","Noto Sans CJK SC","Source Han Sans SC"'
const songs='"Songti SC","Noto Serif SC","Noto Serif CJK SC","Source Han Serif SC",SimSun'
// The name plates and arena signs also run in older mobile WebViews.
export function labelPath(ctx,x,y,w,h,radius){
  ctx.beginPath()
  if(ctx.roundRect){ctx.roundRect(x,y,w,h,radius);return}
  const r=Math.min(radius,w/2,h/2)
  ctx.moveTo(x+r,y)
  ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r)
  ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r)
  ctx.closePath()
}
export const chineseFont=font=>font.replace(/(?:^|,|\s)(sans-serif|serif|system-ui)\s*$/,(all,generic)=>all.replace(generic,`${generic==='serif'?songs+',':''}${faces},${generic}`))
const proto=globalThis.CanvasRenderingContext2D?.prototype,font=proto&&Object.getOwnPropertyDescriptor(proto,'font')
if(font?.set&&!proto.chinese){
  Object.defineProperty(proto,'chinese',{value:true})
  Object.defineProperty(proto,'font',{...font,set(value){
    if('lang' in this)this.lang='zh-CN'
    else if(this.canvas&&!this.canvas.lang)this.canvas.lang='zh-CN'
    font.set.call(this,chineseFont(String(value)))
  }})
}
