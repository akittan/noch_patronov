// matches starts the next match on the same server. Loading the map again
// keeps the players connected, while a match that runs out closes the server
// some time after its end, so the next one begins by itself before that.
import { findEntities, log, players, readField } from 'modlock'
import { run } from 'modlock/console'

/** postGame is EGameState_PostGame; later states are the match's end too. */
const postGame = 8

/** restSeconds is how long everyone looks at the result. */
const restSeconds = 10

let map: string | undefined

/** rest is the seconds until the next match, or undefined during one. */
let rest: number | undefined

/** rememberMap keeps the name of the map that has just loaded. */
export function rememberMap(name: string): void {
  map = name
  rest = undefined
}

/** nextMatch loads the map again, and reports whether the server took it. */
export function nextMatch(): boolean {
  rest = undefined
  const taken = map !== undefined && run('changelevel', map)
  log(`next match on ${map}:`, taken ? 'ok' : 'refused')
  return taken
}

/** tickMatches watches for the end of the match; dt is in seconds. */
export function tickMatches(dt: number): void {
  if (rest !== undefined) {
    rest -= dt
    if (rest <= 0) nextMatch()
    return
  }
  const [rules] = findEntities('citadel_gamerules')
  if (rules === undefined) return
  const state = readField(rules, 'CCitadelGameRules', 'm_eGameState', 'uint32')
  if (typeof state !== 'number' || state < postGame) return
  log('match over, game state', state)
  rest = restSeconds
  for (const { player, bot } of players()) {
    if (!bot) player.chat(`Матч окончен. Через ${restSeconds} секунд загрузится новый, не выходите.`)
  }
}
