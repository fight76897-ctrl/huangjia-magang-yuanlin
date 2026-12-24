// Every party game and table game, in the order the launcher shows them.
import redLight from './red-light.js'
import bombTag from './bomb-tag.js'
import propHunt from './prop-hunt.js'
import carBall from './car-ball.js'
import hex from './hex.js'
import spinner from './spinner.js'
import chairs from './chairs.js'
import brawl from './brawl.js'
import waterGun from './water-gun.js'
import uno from '../tables/uno.js'
import landlord from '../tables/landlord.js'
import rps from '../tables/rps.js'
import gomoku from '../tables/gomoku.js'
import {contests} from './contests.js'
import {raceGames} from './races.js'

export const partyGames=[redLight,bombTag,propHunt,carBall,hex,spinner,chairs,brawl,waterGun]
export const tableGames=[uno,landlord,rps,gomoku]
export {contests,raceGames}
export const games=[...partyGames,...tableGames,...contests,...raceGames]
