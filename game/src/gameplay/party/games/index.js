// Every party game and table game, in the order the launcher shows them.
import redLight from './red-light.js'
import bombTag from './bomb-tag.js'
import propHunt from './prop-hunt.js'
import carBall from './car-ball.js'
import hex from './hex.js'
import spinner from './spinner.js'
import chairs from './chairs.js'
import brawl from './brawl.js'
import shootout from './shootout.js'
import crown from './crown.js'
import colors from './color-rush.js'
import flag from './capture-flag.js'
import zone from './control-zone.js'
import territory from './territory.js'
import uno from '../tables/uno.js'
import landlord from '../tables/landlord.js'
import rps from '../tables/rps.js'
import gomoku from '../tables/gomoku.js'
import {contests} from './contests.js'
import {raceGames} from './races.js'

export const partyGames=[shootout,territory,crown,colors,flag,zone,redLight,bombTag,propHunt,carBall,hex,spinner,chairs,brawl]
export const tableGames=[uno,landlord,rps,gomoku]
export {contests,raceGames}
export const games=[...partyGames,...tableGames,...contests,...raceGames]
