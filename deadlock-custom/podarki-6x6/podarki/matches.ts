// matches starts the next match on the same server. Loading the map again keeps
// the players connected, but only while the match still runs: once the game has
// gone to PostGame, any map load crashes the server. So the match never really
// ends. The hit that would kill a Patron for good is blocked, its team loses,
// and the next match loads from there.
import { findEntities, log, onDamage, players, readField } from 'modlock'
import { run, set } from 'modlock/console'

/** postGame is EGameState_PostGame; later states are the match's end too. */
const postGame = 8

/** lastPhase is ETier3Phase_Phase2, the Patron's second and last life. */
const lastPhase = 1

/** restSeconds is how long everyone looks at the result. */
const restSeconds = 10

/** postGameSeconds keeps the server up if a match does end by itself. */
const postGameSeconds = 3600

/**
 * safety is how many times the hit's damage the Patron must have left to take
 * the hit. The damage is known before resistances only, and a hero who strips
 * them deals more than it says.
 */
const safety = 2

let map: string | undefined

/** rest is the seconds until the next match, or undefined during one. */
let rest: number | undefined

/** loading says that the next map is on its way. */
let loading = false

/** ended says that the game went to PostGame and no map can be loaded. */
let ended = false

/** patrons maps each Patron to its phase, as of the last look. */
const patrons = new Map<number, number>()

/** untilLook is the seconds until the next look at the match. */
let untilLook = 0

/** rememberMap keeps the name of the map that has just loaded. */
export function rememberMap(name: string): void {
  map = name
  rest = undefined
  loading = false
  ended = false
  untilLook = 0
  patrons.clear()
  set('citadel_postgame_duration', postGameSeconds)
}

/** nextMatch loads the map again, and reports whether the server took it. */
export function nextMatch(): boolean {
  if (loading) return true
  if (ended || gameState() >= postGame) return false
  rest = undefined
  const taken = map !== undefined && run('changelevel', map)
  loading = taken
  log(`next match on ${map}:`, taken ? 'ok' : 'refused')
  return taken
}

/** tickMatches counts down to the next match; dt is in seconds. */
export function tickMatches(dt: number): void {
  if (loading || ended) return
  untilLook -= dt
  if (untilLook <= 0) {
    untilLook = 0.5
    look()
  }
  if (rest === undefined) return
  rest -= dt
  if (rest <= 0 && !nextMatch()) rest = restSeconds
}

/** look finds the Patrons and notices a match that ended by itself. */
function look(): void {
  const state = gameState()
  if (state >= postGame) {
    ended = true
    rest = undefined
    log('match ended by itself, game state', state)
    everyone('Матч окончен. Новый начнётся после перезапуска сервера.')
    return
  }
  for (const patron of findEntities('npc_boss_tier3')) {
    const phase = phaseOf(patron)
    if (patrons.get(patron) !== phase) {
      log(`patron of team ${teamOf(patron)}, phase ${phase}, health ${healthOf(patron)}`)
    }
    patrons.set(patron, phase)
  }
}

onDamage((hit) => {
  if (!patrons.has(hit.victim) || hit.amount <= 0) return
  if (loading || rest !== undefined) return { block: true }
  if (phaseOf(hit.victim) !== lastPhase) return
  const health = healthOf(hit.victim)
  if (health > hit.amount * safety) return
  log(`last hit on a patron: ${Math.round(hit.amount)} of ${health}`)
  finish(teamOf(hit.victim))
  return { block: true }
})

/** finish ends the match with a loss for one team. */
function finish(loser: number): void {
  rest = restSeconds
  log('match over, lost by team', loser)
  for (const { player } of players()) {
    player.announce(
      player.pawn()?.team === loser ? 'Враги победили' : 'Победа!',
      'Патрон повержен',
    )
  }
  everyone(`Матч окончен. Через ${restSeconds} секунд загрузится новый, не выходите.`)
}

function everyone(text: string): void {
  for (const { player, bot } of players()) {
    if (!bot) player.chat(text)
  }
}

function gameState(): number {
  const [rules] = findEntities('citadel_gamerules')
  if (rules === undefined) return 0
  return Number(readField(rules, 'CCitadelGameRules', 'm_eGameState', 'uint32') ?? 0)
}

function phaseOf(patron: number): number {
  return Number(readField(patron, 'CNPC_Boss_Tier3', 'm_ePhase', 'uint32') ?? 0)
}

function healthOf(entity: number): number {
  return Number(readField(entity, 'CBaseEntity', 'm_iHealth', 'int32') ?? 0)
}

function teamOf(entity: number): number {
  return Number(readField(entity, 'CBaseEntity', 'm_iTeamNum', 'uint8') ?? 0)
}
