// Woven, printed and sewn designs for the clothes. They are drawn in the bind
// pose, so a stripe runs around the body and the sleeves of every garment and
// never slides over the folds. Near and distant bodies share the same code.
import * as T from 'three'

export const designNames=['纯色','细条纹','宽条纹','上下拼色','插肩袖','心电图印花','听诊猫印花','咖啡因分子','学院字样','格纹','小碎花','提花花纹','渐变染色','肩线撞色']
// Designs for skirts and trousers. They follow the ones that the player picks.
export const bottomDesign={wash:20,tartan:21,border:22}
const cream=0xfff3dc,navy=0x22304a

// A second colour that goes with the first: deep on pale cloth, pale on deep.
const partners=new Map([[0x97d5ea,0xfffaf0],[0xea7866,0xfff3dc],[0x66ae94,0xfff6df],[0xffd575,0x3f6a8a],[0xaab39b,0xfbf5e4],[0x254942,0xe9d8a6],[0x635477,0xe8d6ea],
  [0x343d4b,0xe8e2d2],[0xc6b7a7,0x5b4636],[0xe7ebf1,0x3f5f8a],[0x26242b,0xd9483b],[0xfffbef,0x2f4d7a],
  [0x8fa9c4,0xfdf6e6],[0xd9a6a0,0x6b3a45],[0xf3e2b3,0x5a6f4e],[0xa9d3c2,0x2f5d62],[0x7c2f3b,0xf3e0c4],[0xb9a07a,0x2f3b46],[0x5b7fa6,0xfff3dc]])
export function partner(hex){
  if(partners.has(hex))return partners.get(hex)
  const c=new T.Color(hex),l=.2126*c.r+.7152*c.g+.0722*c.b
  return l>.42?navy:cream
}

const prints=[]
function drawPrints(){
  const w=256,canvas=document.createElement('canvas');canvas.width=w*4;canvas.height=w
  const c=canvas.getContext('2d');c.lineCap=c.lineJoin='round'
  const cell=(i,draw)=>{c.save();c.translate(i*w+w/2,w/2);draw();c.restore()}
  const line=(points,width,color)=>{c.strokeStyle=color;c.lineWidth=width;c.beginPath();points.forEach(([x,y],k)=>k?c.lineTo(x,y):c.moveTo(x,y));c.stroke()}
  const disc=(x,y,rx,ry,color,a=0)=>{c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,a,0,7);c.fill()}
  // A pulse that beats once and draws a heart on the way.
  cell(0,()=>{c.strokeStyle='#e0463c';c.lineWidth=9;c.beginPath();c.moveTo(-114,8)
    for(const [x,y] of [[-72,8],[-60,-12],[-48,8],[-38,8],[-26,-62],[-8,62],[6,8],[36,8]])c.lineTo(x,y)
    c.bezierCurveTo(14,-22,40,-58,68,-26);c.bezierCurveTo(96,-58,122,-22,100,8);c.bezierCurveTo(92,20,78,34,68,46);c.lineTo(48,24);c.stroke()})
  // A cat on call.
  cell(1,()=>{const ink='#3a3340';c.fillStyle='#f6c78b';c.strokeStyle=ink;c.lineWidth=7
    for(const s of [-1,1]){c.beginPath();c.moveTo(s*70,-24);c.lineTo(s*66,-92);c.lineTo(s*22,-62);c.closePath();c.fill();c.stroke()}
    c.beginPath();c.ellipse(0,-10,78,64,0,0,7);c.fill();c.stroke();for(const s of [-1,1]){disc(s*30,-14,7,11,ink);disc(s*50,10,12,7,'#f0978c')}
    line([[-9,8],[0,15],[9,8]],6,ink);for(const s of [-1,1])for(const y of [2,14])line([[s*62,y],[s*98,y-4+(y-2)*.8]],4,ink)
    c.strokeStyle='#2f7f86';c.lineWidth=8;c.beginPath();c.moveTo(-52,44);c.bezierCurveTo(-46,104,46,104,52,44);c.stroke();line([[0,90],[0,100]],8,'#2f7f86');disc(0,108,13,13,'#c9d4d8');disc(0,108,6,6,'#2f7f86')})
  // Caffeine, and what it is good for.
  cell(2,()=>{const ink='#7a4a2c',hex=Array.from({length:6},(_,k)=>[-28+44*Math.sin(k*Math.PI/3),-22-44*Math.cos(k*Math.PI/3)]);line([...hex,hex[0]],8,ink)
    const pent=[hex[1],[62,-58],[86,-22],[62,14],hex[2]];line(pent,8,ink);line([hex[0],[-28,-96]],8,ink);line([hex[4],[-98,0]],8,ink);line([hex[5],[-98,-44]],8,ink);line([hex[3],[-28,50]],8,ink);line([[62,-58],[78,-92]],8,ink)
    c.fillStyle=ink;c.font='900 40px "PingFang SC","Noto Sans SC","Microsoft YaHei",sans-serif';c.textAlign='center';c.fillText('早八续命',0,104)})
  cell(3,()=>{c.fillStyle='#ffffff';c.textAlign='center';c.font='900 66px "Arial Black","Helvetica Neue",Arial,sans-serif';c.fillText('MAGANG',0,-8,226)
    c.font='800 34px "Helvetica Neue",Arial,sans-serif';c.fillText('MEDICINE · 2026',0,40,214);c.fillRect(-104,-78,208,7);c.fillRect(-104,60,208,7)})
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map
}
export function printSheet(){
  if(!prints.length)prints.push(typeof document==='undefined'||!document.createElement('canvas').getContext?.('2d')?new T.Texture():drawPrints())
  return prints[0]
}

const code=`
  uniform vec3 designRatio,designPale;uniform int design;uniform sampler2D designPrints;
  varying vec3 vBind,vBindN;varying float vSleeve,vCloth;
  float band(float x,float duty){float w=fwidth(x),f=abs(fract(x)-.5)*2.;return mix(smoothstep(duty+w*1.6,duty-w*1.6,f),duty,smoothstep(.35,.9,w));}
  float dither2(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5);}
  vec3 clothDesign(vec3 col){
    vec3 p=vBind;float arm=smoothstep(.35,.65,vSleeve),c=sign(p.x)*.1875;
    // Around the trunk or around the sleeve, in metres.
    float around=mix(atan(p.x,-p.z)*.155,atan(p.x-c,-p.z)*.052,arm);
    // Small motifs are laid on flat from the side that the cloth faces, or they
    // smear over the shoulders and along the forearms.
    vec3 face=abs(vBindN);vec2 flat2=face.y>max(face.x,face.z)*1.15?p.xz:face.x>face.z?p.zy:p.xy;
    vec3 second=col*designRatio,pale=col*designPale;
    if(design==1)return mix(col,second,band(p.y/.030,.40)*smoothstep(1.352,1.346,p.y));
    if(design==2)return mix(col,second,band(p.y/.112+.12,.48)*smoothstep(1.39,1.384,p.y));
    if(design==3){float low=smoothstep(1.176,1.172,p.y)*(1.-arm),rim=smoothstep(.0085,.0065,abs(p.y-1.180))*(1.-arm);return mix(mix(col,second,low),pale,rim);}
    if(design==4)return mix(col,second,arm);
    if(design>=5&&design<=8){
      vec2 uv=vec2(.5-p.x/.205,(p.y-1.105)/.205);
      if(arm<.5&&p.z<0.&&uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.){
        vec4 ink=texture2D(designPrints,vec2((uv.x+float(design-5))*.25,uv.y));
        float shade=clamp(dot(col,vec3(.33))/max(.001,dot(diffuse,vec3(.33))),.55,1.15);
        // Brown ink would drown on a dark shirt.
        bool deep=dot(diffuse,vec3(.33))<.10;vec3 tone=design==8?second:design==7&&deep?pale:ink.rgb*shade;
        return mix(col,tone,ink.a*.96);
      }
      return col;
    }
    if(design==9){
      vec2 q=(face.y>max(face.x,face.z)*1.15?p.xz:vec2(around,p.y))/.074;vec2 wide=vec2(band(q.x,.46),band(q.y,.46)),thin=vec2(band(q.x+.5,.07),band(q.y+.5,.07));
      vec3 k=mix(col,second,.46*wide.x);k=mix(k,second,.46*wide.y);return mix(k,pale,.62*max(thin.x,thin.y));
    }
    if(design==10){
      vec2 q=flat2/.052;q.x+=.5*mod(floor(q.y),2.);vec2 id=floor(q),r=fract(q)-.5-.22*(vec2(dither2(id),dither2(id+7.))-.5);
      float a=atan(r.y,r.x)+6.28*dither2(id+3.),d=length(r),petal=.155+.125*pow(abs(cos(2.5*a)),.55),w=fwidth(d)*1.2;
      float flower=smoothstep(petal+w,petal-w,d),heart=smoothstep(.082+w,.082-w,d),leaf=smoothstep(.055+w,.055-w,length((r-vec2(.27,-.22))*vec2(1.,2.1)));
      vec3 k=mix(col,second*vec3(.86,1.02,.86),leaf*.7);k=mix(k,dither2(id+11.)>.45?second:pale,flower);return mix(k,col*.55+vec3(.40,.26,.05),heart*.9);
    }
    if(design==11){
      // Rows of knitted diamonds and small teeth over the chest and the sleeves.
      float x=abs(fract(around/.058)-.5)*2.,y=(p.y-1.262)/.040,dia=smoothstep(.07,-.07,abs(x)+abs(y)-.86)-smoothstep(.07,-.07,abs(x)+abs(y)-.42);
      float teeth=smoothstep(.06,-.06,abs(y-1.55)-.36+.5*abs(fract(around/.029)-.5))+smoothstep(.06,-.06,abs(y+1.55)-.36+.5*abs(fract(around/.029)-.5));
      float rows=smoothstep(.10,.06,abs(abs(y)-2.15)-.02);
      return mix(mix(col,second,clamp(dia+rows,0.,1.)),pale,clamp(teeth,0.,1.));
    }
    if(design==12)return mix(col,second,smoothstep(1.36,.97,p.y)*.92);
    if(design==13){float top=smoothstep(1.318,1.322,p.y),rim=smoothstep(.006,.004,abs(p.y-1.316));return mix(mix(col,second,top),pale,rim);}
    if(design==20){
      // Worn denim: pale thighs and knees, a turned-up hem.
      float side=abs(abs(p.x)-.088),front=smoothstep(.02,-.05,p.z)*smoothstep(.062,.015,side);
      float worn=front*(smoothstep(.44,.60,p.y)*smoothstep(.86,.72,p.y)*.8+smoothstep(.09,.0,abs(p.y-.485))*.55)+.035*dither2(floor(p.xy*700.));
      vec3 k=mix(col,pale,clamp(worn,0.,.62));float cuff=smoothstep(.158,.154,p.y);
      return mix(k,pale*.96,cuff*.82)*(1.-.35*smoothstep(.0035,.0015,abs(p.y-.156)));
    }
    if(design==21){
      vec2 q=vec2(atan(p.x,-p.z)*.21,p.y)/.092;vec2 wide=vec2(band(q.x,.42),band(q.y,.42)),thin=vec2(band(q.x+.5,.055),band(q.y+.5,.055));
      vec3 k=mix(col,second,.42*wide.x);k=mix(k,second,.42*wide.y);return mix(k,pale,.75*max(thin.x,thin.y));
    }
    if(design==22){float y=p.y,l=smoothstep(.0055,.0035,abs(y-.548))+smoothstep(.0045,.0028,abs(y-.572));return mix(col,pale,clamp(l,0.,1.));}
    return col;
  }`
const uniformsFor=(spec,hex)=>{
  const own=new T.Color(hex),ratio=c=>{const k=new T.Color(c);return new T.Vector3(k.r/Math.max(.012,own.r),k.g/Math.max(.012,own.g),k.b/Math.max(.012,own.b))}
  return {design:{value:spec.id},designOwn:{value:own},designRatio:{value:ratio(spec.accent)},designPale:{value:ratio(spec.pale??cream)},designPrints:{value:printSheet()}}
}
// Which share of a vertex hangs on the arm bones, and whether it is cloth at all.
const vertex=(arms,cloth,distant)=>`
        vBind=position;vBindN=normal;vCloth=${cloth};vSleeve=0.;
        // The dark breast pocket is cut from the same cloth as a designed shirt.
        if(design<20&&position.y>1.19&&position.y<1.33&&color.r<.09&&color.g>1.25*color.r){vColor.rgb=${distant?'designOwn':'vec3(.98,.94,.84)'};vCloth=1.;}
        #ifdef USE_SKINNING
          for(int i=0;i<4;i++){float b=skinIndex[i];if(${arms.map(a=>`b==${a}.`).join('||')})vSleeve+=skinWeight[i];}
        #endif`
export const creamCloth='(color.r>.4&&color.g>.92*color.r&&color.b>.84*color.r)?1.:0.'
// The distant body has bare arms, unless its owner wears long sleeves (vLong).
export const distantCloth=`(vLong>.5||position.y>.885&&${creamCloth.slice(1,-7)})?1.:0.`
export const darkCloth='(color.r<.12)?1.:0.'
export function sew(shader,spec,hex,arms,cloth){
  Object.assign(shader.uniforms,uniformsFor(spec,hex))
  shader.vertexShader='uniform int design;uniform vec3 designOwn;varying vec3 vBind,vBindN;varying float vSleeve,vCloth;\n'+shader.vertexShader.replace('#include <color_vertex>','#include <color_vertex>'+vertex(arms,cloth,cloth===distantCloth))
  shader.fragmentShader=shader.fragmentShader.replace('void main() {',code+'\nvoid main() {').replace('#include <color_fragment>','#include <color_fragment>\n        if(vCloth>.5)diffuseColor.rgb=clothDesign(diffuseColor.rgb);')
}

// ------------------------------------------------------------ who wears what
const roll=(id,n)=>{const x=Math.sin((id+1)*n)*43758.5453;return x-Math.floor(x)}
const from=(list,r)=>list[Math.floor(r*list.length)%list.length]
const jeans=[0x2c3f5e,0x47668c,0x6f8fb3,0x1f2532,0x8d97a3],chinos=[0xb9a47f,0x7d7f66,0x4a4b52,0x8f7a62,0xd8cbb2,0x2b3140]
const skirts=[[0x2b3757,bottomDesign.tartan,0x7b8fb8],[0x5a2733,bottomDesign.tartan,0xb98a86],[0x8a7258,bottomDesign.tartan,0xd8c09a],[0x4a4d55,bottomDesign.border,0xffffff],
  [0x22304a,bottomDesign.border,0xffffff],[0xc7a98a,0,0xffffff],[0xb7a7c4,bottomDesign.border,0xffffff],[0x35524b,bottomDesign.tartan,0x9dbaa4]]
const pairs=[0xfff3dc,0x22304a,0x2f5d62,0xc7533f,0xe2ab4f,0x7a3b46,0x6f86a8,0x3b3b40]
// Tops by garment: tees and hoodies carry stripes and prints, shirts are checked
// or flowered, knits have a pattern. One in four stays plain.
const choices={
  0:[1,4,5,6,7,8,3,0,2,12],1:[1,4,6,7,8,2,0,12,5,3],2:[9,0,9,1,0],3:[8,6,3,5,0,7,12,4],4:[13,3,4,0,12],6:[2,13,0,1,3],7:[11,1,0,11,3]
}
// Staff and teachers dress more quietly.
const sober={0:[0,1],1:[0,1],2:[9,0,0],3:[0],4:[0,13],6:[0,13,1],7:[11,0]}
const softer={0:[1,6,10,12,0,4,7],1:[10,1,6,12,0,4,7],2:[10,0,9,1,10],3:[6,12,0,7,3,8],4:[13,12,4,0,3],6:[0,1,13,10],7:[11,0,1,11,12]}
export function outfitFor(id,female,layer,lower,tint,age=20){
  const list=(age>=30?sober:female?softer:choices)[layer],design=list?from(list,roll(id,17.17)):0
  const away=pairs.filter(c=>Math.abs(new T.Color(c).getHSL({}).l-new T.Color(tint).getHSL({}).l)>.24)
  const look={design,accent:away.length?from(away,roll(id,29.31)):partner(tint)}
  if(lower===3){const [color,pattern,accent]=from(skirts,roll(id,53.7));Object.assign(look,{pants:color,pantsDesign:pattern,pantsAccent:accent})}
  else if(lower===0)Object.assign(look,{pants:from(jeans,roll(id,53.7)),pantsDesign:roll(id,61.9)<.7?bottomDesign.wash:0})
  else if(lower===4||lower===2)look.pants=from([0x23272f,0x2c3b55,0x3a3d42,0x55606b,0x1b1f27],roll(id,53.7))
  else look.pants=from(chinos,roll(id,53.7))
  return look
}
