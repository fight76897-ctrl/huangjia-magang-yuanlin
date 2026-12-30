// A repeatable task in each group: a finished story or maxed bond never blocks a day.
export const pools=[
  [
    {id:'delivery-one',source:'delivery',title:'送达一单外卖',goal:1,xp:15,coins:20},
    {id:'delivery-four',source:'delivery',title:'收到一次四星以上好评',goal:1,stars:4,xp:20,coins:30},
    {id:'delivery-two',source:'delivery',title:'送达两单外卖',goal:2,xp:25,coins:35}
  ],
  [
    {id:'race-one',source:'race',title:'完成一场竞速',goal:1,xp:25,coins:40},
    {id:'trail-one',source:'trail',title:'完成一次定向越野',goal:1,xp:25,coins:40}
  ],
  [
    {id:'help-one',source:'street',title:'完成一次街头互助',goal:1,xp:20,coins:25},
    {id:'party-one',source:'party',title:'完成一局无彩头派对（非竞速）',goal:1,xp:15,coins:20}
  ]
]

// Day number from local calendar fields; actual day length can be 23 or 25 hours.
export function tasksFor(day){
  const number=Date.UTC(Math.floor(day/10000),Math.floor(day/100)%100-1,day%100)/86400000
  return pools.map((group,i)=>group[Math.floor(number/[1,3,6][i])%group.length])
}
