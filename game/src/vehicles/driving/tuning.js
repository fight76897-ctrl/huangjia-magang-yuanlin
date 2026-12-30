// SI units except FOV (degrees), condition (points) and repair prices (campus coins).
export const driving=Object.freeze({
  camera:Object.freeze({maxFov:12,carSpeed:19.136,scooterSpeed:13.515,extraDistance:1.35,
    response:8,yawResponse:11,maxTurnLag:.16,maxFrame:.1}),
  condition:Object.freeze({full:100,smokeBelow:40,slowBelow:15,slowFactor:.7,cooldown:.42,price:2}),
  contacts:Object.freeze({
    wall:{threshold:2.2,rate:1.4,max:24},
    vehicle:{threshold:2,rate:1.1,max:18},
    scrape:{threshold:1.4,rate:.55,max:6}
  }),
  warning:Object.freeze({start:3,full:20,seconds:.48}),
  smoke:Object.freeze({count:18,mobile:7,life:1.65,spread:.25,rise:1.1,opacity:.32,carFront:1.13,scooterRear:.39}),
  // Keep the current gait by default. A walking multiplier never changes C, Shift or NPCs.
  walk:Object.freeze({scale:1,min:.75,max:1.15}),
  kmh:3.6
})
