// How tall people are. The shared student model stands 1.76 m. Heights follow
// students of eighteen to twenty-five: men average 1.74 m and women 1.62 m,
// spread around that, so a tall woman and a short man can still pass each other.
export const modelHeight=1.76
const range={
  men:{mean:1.74,spread:.052,low:1.63,high:1.88},
  women:{mean:1.62,spread:.046,low:1.52,high:1.74}
}
// `roll` runs from 0 to 1, evenly. The result is bell shaped.
export function stature(female,roll){
  const {mean,spread,low,high}=range[female?'women':'men'],u=Math.min(.995,Math.max(.005,roll))
  return Math.min(high,Math.max(low,mean+spread*.5513*Math.log(u/(1-u))))
}
const scatter=(id,n)=>{const x=Math.sin((id+1)*n)*43758.5453;return x-Math.floor(x)}
// The same person keeps the same height. Build varies apart from it.
export function standTall(root,id,female,height=stature(female,scatter(id,78.233))){
  const k=height/modelHeight,build=k*((female?.955:.975)+.05*scatter(id,37.719))
  root.scale.set(build,k,build)
  return k
}
