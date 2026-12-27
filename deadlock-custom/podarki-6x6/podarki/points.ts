// points turns the points a player won in the earlier games into starting
// bonuses. Every point is worth about 1600 souls, whichever bonus it becomes,
// so players with equal points start equally strong.
import { players, readFile, writeFile, type Connection } from 'modlock'

import { setPerks } from './effects'
import { giveOneOf } from './items'

/** maxPoints guards against a typing slip such as 44 for 4. */
export const maxPoints = 12

/** statShare is what one stat bonus adds to damage and takes off hits. */
const statShare = 0.05

const items = [
  ['upgrade_blitz_bullets', 'Swift Striker'],
  ['upgrade_kinetic_sash', 'Kinetic Dash'],
  ['upgrade_vampire', 'Bullet Lifesteal'],
  ['upgrade_regenerating_bullet_shield', 'Battle Vest'],
  ['upgrade_magic_shield', "Enchanter's Emblem"],
  ['upgrade_cardio_calibrator', 'Enduring Speed'],
  ['upgrade_soaring_spirit', 'Improved Spirit'],
  ['upgrade_vex_barrier', 'Reactive Barrier'],
] as const

type Kind = 'item' | 'souls' | 'points' | 'stats'
const kinds: readonly Kind[] = ['item', 'souls', 'points', 'stats']

interface Account {
  points: number
  granted: number
  /** stats counts the stat bonuses given. */
  stats: number
  /** bag holds the kinds not drawn yet, so four points give one of each. */
  bag: Kind[]
}

const accounts = new Map<string, Account>()

/** pointsFile keeps the points when the server starts again. */
const pointsFile = 'points.txt'

/** loadPoints reads the points an earlier server saved. */
export function loadPoints(): void {
  for (const line of (readFile(pointsFile) ?? '').split('\n')) {
    const match = /^(\S+) (\d+)$/.exec(line.trim())
    const [, key, points] = match ?? []
    if (key === undefined || points === undefined || accounts.has(key)) continue
    accounts.set(key, {
      points: Math.min(maxPoints, Number(points)),
      granted: 0,
      stats: 0,
      bag: [],
    })
  }
}

function savePoints(): void {
  const lines = [...accounts].map(([key, { points }]) => `${key} ${points}\n`)
  writeFile(pointsFile, lines.join(''))
}

/** clearPoints sets everyone back to zero, such as after a rehearsal. */
export function clearPoints(): void {
  for (const account of accounts.values()) account.points = 0
  savePoints()
}

/** keyOf names a person, so a reconnect keeps their points. */
export function keyOf(who: Connection): string {
  return who.steamId === 0n ? `slot${who.player.slot}` : `${who.steamId}`
}

export function pointsOf(who: Connection): number {
  return accounts.get(keyOf(who))?.points ?? 0
}

export function setPoints(who: Connection, points: number): void {
  const account = accounts.get(keyOf(who))
  if (account !== undefined) account.points = points
  else {
    accounts.set(keyOf(who), { points, granted: 0, stats: 0, bag: [] })
  }
  savePoints()
}

/** addPoint gives a player one more point. */
export function addPoint(who: Connection): void {
  setPoints(who, Math.min(maxPoints, pointsOf(who) + 1))
}

/** grant gives the bonuses a living player is still owed, and lists them. */
export function grant(who: Connection): string[] {
  const account = accounts.get(keyOf(who))
  const given: string[] = []
  if (account === undefined || (who.player.pawn()?.health ?? 0) <= 0) {
    return given
  }
  while (account.granted < account.points) {
    if (account.bag.length === 0) account.bag = [...kinds]
    const at = Math.floor(Math.random() * account.bag.length)
    const [kind] = account.bag.splice(at, 1)
    const text = kind && give(who, account, kind)
    if (text === undefined) break
    account.granted++
    given.push(text)
  }
  return given
}

function give(
  who: Connection,
  account: Account,
  kind: Kind,
): string | undefined {
  switch (kind) {
    case 'item': {
      const title = giveOneOf(who.player, items)
      if (title !== undefined) return title
      break
    }
    case 'points':
      if (who.player.adjustAbilityPoints(2, 0)) return '+2 очка способностей'
      break
    case 'stats':
      account.stats++
      return '+5% урона и защиты'
  }
  // A bonus the game refuses is paid in souls instead.
  return who.player.adjustSouls(1600) ? '+1600 душ' : undefined
}

/** applyStats puts everyone's stat bonuses on their present hero. */
export function applyStats(): void {
  const deal = new Map<number, number>()
  const take = new Map<number, number>()
  for (const who of players()) {
    const stats = accounts.get(keyOf(who))?.stats ?? 0
    const pawn = stats > 0 ? who.player.pawn() : undefined
    if (pawn === undefined) continue
    deal.set(pawn.entity, 1 + statShare * stats)
    take.set(pawn.entity, Math.max(0.4, 1 - statShare * stats))
  }
  setPerks(deal, take)
}

/** newMatch keeps the points and owes every bonus again. */
export function newMatch(): void {
  for (const account of accounts.values()) {
    account.granted = 0
    account.stats = 0
    account.bag = []
  }
}
