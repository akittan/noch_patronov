// sides puts the streamers on one team and the viewers on the other. While
// the match waits for /go everyone is sorted again and again; after it, only
// someone new is, once, so that nobody changes team in the middle of a match.
// Hide and seek has its own sides, and with no streamer marked nothing moves.
import {
  entityPosition,
  findEntities,
  log,
  players,
  readField,
  readFile,
  writeFile,
  type Connection,
  type Vector,
} from 'modlock'

import { nearStar } from './field'
import { keyOf } from './points'
import { guarded, isFriend, isStreamer } from './seats'

/** sidesFile holds a 0 while the sorting is off. */
const sidesFile = 'sides.txt'

/** teamSize is how many play on a team. */
const teamSize = 6

/** mostTries is how often the game may refuse to move someone. */
const mostTries = 5

/** everySeconds is the time between two looks at the teams. */
const everySeconds = 1

let sorting = true

/** ours is the streamers' team on this map, once there is one. */
let ours: number | undefined

/** sorted holds those who have their team in this match. */
const sorted = new Set<string>()

/** tries counts how often each person was moved in vain. */
const tries = new Map<string, number>()

let wait = 0

export function loadSides(): void {
  sorting = readFile(sidesFile)?.trim() !== '0'
}

export function sidesOn(): boolean {
  return sorting
}

export function setSides(on: boolean): string {
  sorting = on
  tries.clear()
  writeFile(sidesFile, on ? '1' : '0')
  if (!on) return 'Команды больше не трогаю.'
  return guarded()
    ? 'Стримеры будут в одной команде, зрители в другой.'
    : 'Сначала отметь стримеров, тогда разведу по командам.'
}

/** resetSides forgets the teams of the last match. */
export function resetSides(): void {
  ours = undefined
  sorted.clear()
  tries.clear()
  wait = 0
}

const teamOf = (who: Connection) => who.player.pawn()?.team

const placed = (who: Connection) => {
  const team = teamOf(who)
  return team === 2 || team === 3
}

/** plan gives everyone here their team, or no plan with nobody marked. */
function plan(isHost: (who: Connection) => boolean): Map<Connection, number> {
  const goals = new Map<Connection, number>()
  if (!sorting || !guarded()) return goals
  const here = players().filter((who) => !who.bot && !who.away && placed(who))
  const streamers = here.filter((who) => isHost(who) || isStreamer(who))
  if (streamers.length === 0) return goals
  if (ours === undefined) {
    // The team most streamers are on already, so that fewer have to move.
    const second = streamers.filter((who) => teamOf(who) === 2).length
    ours = second * 2 >= streamers.length ? 2 : 3
  }
  const theirs = ours === 2 ? 3 : 2
  const count = new Map([[2, 0], [3, 0]])
  const seat = (who: Connection, first: number, other: number) => {
    const full = (team: number) => (count.get(team) ?? 0) >= teamSize
    const team = full(first) && !full(other) ? other : first
    count.set(team, (count.get(team) ?? 0) + 1)
    goals.set(who, team)
  }
  // Those who have their team stay ahead of someone new, and then favourites.
  const known = (who: Connection) =>
    sorted.has(keyOf(who)) ? 0 : isFriend(who) ? 1 : 2
  const byAge = (one: Connection, two: Connection) => known(one) - known(two)
  for (const who of streamers.toSorted(byAge)) seat(who, ours, theirs)
  for (const who of here.toSorted(byAge)) {
    if (!streamers.includes(who)) seat(who, theirs, ours)
  }
  return goals
}

/** baseOf is where a team's heroes appear, another place for each turn. */
function baseOf(team: number, turn: number): Vector | undefined {
  const spawns = findEntities('info_team_spawn').filter(
    (entity) => readField(entity, 'CBaseEntity', 'm_iTeamNum', 'uint8') === team,
  )
  const spawn = spawns[turn % spawns.length]
  return spawn === undefined ? undefined : entityPosition(spawn)?.position
}

/**
 * move changes a hero's team and takes them to its base. A base kills whoever
 * is not its own, so the hero changes team in the middle of the map.
 */
function move(who: Connection, team: number): void {
  const { player } = who
  const key = keyOf(who)
  const pawn = player.pawn()
  const middle = nearStar(player.slot)
  const base = baseOf(team, player.slot)
  if (pawn === undefined || middle === undefined || base === undefined) return
  tries.set(key, (tries.get(key) ?? 0) + 1)
  const from = pawn.position
  player.teleport(middle, pawn.eyeAngles)
  if (!player.changeTeam(team)) {
    log(`slot ${player.slot} stays on team ${pawn.team}`)
    player.teleport(from, pawn.eyeAngles)
    return
  }
  player.teleport({ ...base, z: base.z + 10 }, pawn.eyeAngles)
  player.chat(
    team === ours ? 'Ты в команде стримеров.' : 'Ты в команде зрителей.',
  )
  log(`slot ${player.slot} goes to team ${team}`)
}

/** sortSides moves whoever is on the wrong team; waiting is before /go. */
export function sortSides(
  isHost: (who: Connection) => boolean,
  waiting: boolean,
): void {
  for (const [who, team] of plan(isHost)) {
    const key = keyOf(who)
    if (!waiting && sorted.has(key)) continue
    // A dead hero has no place to move from.
    if ((who.player.pawn()?.health ?? 0) <= 0) continue
    if (teamOf(who) === team || (tries.get(key) ?? 0) >= mostTries) {
      sorted.add(key)
      tries.delete(key)
    } else move(who, team)
  }
}

/** tickSides sorts from time to time. */
export function tickSides(
  dt: number,
  isHost: (who: Connection) => boolean,
  waiting: boolean,
): void {
  wait -= dt
  if (wait > 0) return
  wait = everySeconds
  sortSides(isHost, waiting)
}
