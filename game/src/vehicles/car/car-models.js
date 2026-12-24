// Bodies the player can put on their own car. "model" is the fleet body number
// that travels with the car, whether it is parked, driven or seen by a friend.
// Sizes are [length, width, height] in metres; prices are virtual yuan.
export const roadster=5
export const carModels=[
  {id:'mini',name:'原厂小车',price:0,model:null,size:[3.36,1.66,1.63],radius:.296,seats:4,speed:1,
    text:'出厂自带的薄荷小车。'},
  {id:'saloon',name:'三厢轿车',price:600,model:0,size:[4.5,1.78,1.63],radius:.305,seats:4,speed:1,
    text:'车身更长，后窗更靠前。'},
  {id:'suv',name:'行李架 SUV',price:1200,model:2,size:[3.7,1.82,1.74],radius:.325,seats:4,speed:1,
    text:'更宽更高，车顶带行李架。'},
  {id:'coupe',name:'尾翼轿跑',price:1600,model:3,size:[4.5,1.8,1.63],radius:.31,seats:4,speed:1.06,
    text:'溜背加小尾翼，极速快 6%。'},
  {id:'sports',name:'敞篷双座跑车',price:2600,model:roadster,size:[3.66,1.78,1.63],radius:.32,seats:2,speed:1.15,
    text:'只坐两个人，极速快 15%。敞着篷，谁坐在你旁边一眼就看见。'}
]
export const carModel=id=>carModels.find(m=>m.id===id)??carModels[0]

// The parts of the car that differ between a roofed body and the roadster.
export function bodyStyle(car,model){
  const open=model===roadster
  for(const [name,shown] of [['CoupeTop',!open],['CoupeDoor',!open],['RearSeats',!open],['HighBrake',!open],
    ['Roadster',open],['DeckBrake',open]]){
    const node=car.getObjectByName(name)
    if(node)node.visible=shown
  }
}
