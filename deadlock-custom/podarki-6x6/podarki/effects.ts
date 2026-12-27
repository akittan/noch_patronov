// effects keeps the timed damage buffs and debuffs and applies them to hits.
import { onDamage, type Player } from 'modlock'

import { gateClosed } from './gate'

/** Side says whether an effect changes the damage a hero deals or takes. */
type Side = 'deal' | 'take'

interface Effect {
  readonly player: Player
  readonly side: Side
  readonly multiplier: number
  readonly until: number
}

/** active holds one effect per player and side; a new one replaces the old. */
const active = new Map<string, Effect>()

/** deals and takes map a hero's entity to its multiplier, for fast hits. */
const deals = new Map<number, number>()
const takes = new Map<number, number>()

/** perks are the lasting multipliers bought with points, by hero entity. */
let perkDeals = new Map<number, number>()
let perkTakes = new Map<number, number>()

export function setPerks(
  deal: Map<number, number>,
  take: Map<number, number>,
): void {
  perkDeals = deal
  perkTakes = take
}

/** burden is the hero who takes more damage for carrying the Star. */
let burden: { entity: number; takes: number } | undefined

/** setBurden puts the burden on one hero, or takes it off with undefined. */
export function setBurden(entity: number | undefined, takes = 1): void {
  burden = entity === undefined ? undefined : { entity, takes }
}

/** brittle are the heroes who take brittleTakes times the damage. */
let brittle: ReadonlySet<number> = new Set()
let brittleTakes = 1

/** setBrittle replaces the brittle heroes; an empty set ends it. */
export function setBrittle(heroes: ReadonlySet<number>, times: number): void {
  brittle = heroes
  brittleTakes = times
}

let now = 0

export function setEffect(
  player: Player,
  side: Side,
  multiplier: number,
  seconds: number,
): void {
  active.set(`${player.slot}:${side}`, {
    player,
    side,
    multiplier,
    until: now + seconds,
  })
  refresh()
}

/** tick drops expired effects and follows heroes that respawned. */
export function tick(time: number): void {
  now = time
  for (const [key, effect] of active) {
    if (effect.until <= now) active.delete(key)
  }
  refresh()
}

/** forget removes a player's effects, or everyone's. */
export function forget(player?: Player): void {
  for (const [key, effect] of active) {
    if (player === undefined || effect.player.slot === player.slot) {
      active.delete(key)
    }
  }
  refresh()
}

function refresh(): void {
  deals.clear()
  takes.clear()
  for (const { player, side, multiplier } of active.values()) {
    const pawn = player.pawn()
    if (pawn !== undefined) {
      ;(side === 'deal' ? deals : takes).set(pawn.entity, multiplier)
    }
  }
}

onDamage((hit) => {
  if (gateClosed()) return { amount: 0 }
  const multiplier =
    (deals.get(hit.attacker) ?? 1) *
    (perkDeals.get(hit.attacker) ?? 1) *
    (takes.get(hit.victim) ?? 1) *
    (perkTakes.get(hit.victim) ?? 1) *
    (hit.victim === burden?.entity ? burden.takes : 1) *
    (brittle.has(hit.victim) ? brittleTakes : 1)
  return multiplier === 1 ? undefined : { amount: hit.amount * multiplier }
})
