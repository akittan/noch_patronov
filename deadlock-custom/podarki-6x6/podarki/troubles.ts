// troubles are the disasters the viewers vote for on stream. The host starts
// one by name and it hits both teams alike.
import { fireInput, log, players, readField, type Connection } from 'modlock'
import { set } from 'modlock/console'

import { setBrittle } from './effects'
import { depth } from './field'
import { want } from './holds'
import { baseDepth, carrierSlot, runaway } from './star'

interface Trouble {
  /** names are the words the host may type. */
  readonly names: readonly string[]
  readonly title: string
  readonly text: string
  /** seconds is how long it lasts, or 0 for a single moment. */
  readonly seconds: number
  /** states are the modifier states every hero has while it lasts. */
  readonly states?: readonly string[]
  /** keep runs each frame while it lasts, for heroes who respawn. */
  readonly keep?: () => void
  /** end undoes what hit or keep changed. */
  readonly end?: () => void
  /** hit runs at the start, and again each repeat seconds. */
  readonly hit?: () => boolean
  readonly repeat?: number
}

function living(): Connection[] {
  return players().filter((who) => (who.player.pawn()?.health ?? 0) > 0)
}

/** shuffled returns the list in a random order. */
function shuffled<T>(list: readonly T[]): T[] {
  const rest = [...list]
  const out: T[] = []
  while (rest.length > 0) {
    out.push(...rest.splice(Math.floor(Math.random() * rest.length), 1))
  }
  return out
}

/**
 * swap trades places between pairs of enemies. The carrier stays, and so does
 * anyone at a base, where the other side's guards would kill their partner.
 */
function swap(): boolean {
  const list = shuffled(living()).filter(
    (who) =>
      who.player.slot !== carrierSlot() &&
      depth(who.player.pawn()?.position ?? { x: 0, y: 0, z: 0 }) < baseDepth,
  )
  const ours = list.filter((who) => who.player.pawn()?.team === 2)
  const theirs = list.filter((who) => who.player.pawn()?.team === 3)
  let swapped = false
  ours.forEach((who, at) => {
    const other = theirs[at]
    const a = who.player.pawn()
    const b = other?.player.pawn()
    if (other === undefined || a === undefined || b === undefined) return
    who.player.teleport(b.position, a.eyeAngles)
    other.player.teleport(a.position, b.eyeAngles)
    swapped = true
  })
  return swapped
}

/** toss throws every living hero into the air. */
function toss(): boolean {
  const list = living()
  for (const who of list) {
    const velocity = who.player.pawn()?.velocity ?? { x: 0, y: 0, z: 0 }
    who.player.setVelocity({ ...velocity, z: 1400 })
  }
  return list.length > 0
}

/** usualGravity is the game's own sv_gravity, and moonGravity a weaker one. */
const usualGravity = 800
const moonGravity = 250

/** giant is how many times bigger the heroes grow. */
const giant = 2

/** grown maps each grown hero's entity to the scale it had before. */
const grown = new Map<number, number>()

/** grow makes every living hero a giant, once each. */
function grow(): void {
  for (const who of living()) {
    const entity = who.player.pawn()?.entity
    if (entity === undefined || grown.has(entity)) continue
    const scale = readField(entity, 'CGameSceneNode', 'm_flAbsScale', 'float32')
    const before = typeof scale === 'number' && scale > 0 ? scale : 1
    grown.set(entity, before)
    const done = fireInput(entity, 'SetScale', { number: before * giant })
    log(`${who.name} grows from ${before}:`, done ? 'ok' : 'refused')
  }
}

/** shrink gives every grown hero the old scale back. */
function shrink(): void {
  for (const [entity, scale] of grown) {
    fireInput(entity, 'SetScale', { number: scale })
  }
  grown.clear()
}

/** crack makes every living hero take double damage. */
function crack(): void {
  const heroes = living().flatMap((who) => who.player.pawn()?.entity ?? [])
  setBrittle(new Set(heroes), 2)
}

const troubles: readonly Trouble[] = [
  {
    names: ['места', 'swap'],
    title: 'Поменялись местами',
    text: 'Ты теперь там, где стоял враг',
    seconds: 0,
    hit: swap,
  },
  {
    names: ['небо', 'sky'],
    title: 'Все в небо',
    text: 'Подбросит три раза',
    seconds: 25,
    hit: toss,
    repeat: 10,
  },
  {
    names: ['бег', 'run'],
    title: 'Ёлочная лихорадка',
    text: 'Минута бесконечной стамины',
    seconds: 60,
    states: ['MODIFIER_STATE_INFINITE_STAMINA'],
  },
  {
    names: ['кулаки', 'fists'],
    title: 'Кулачный бой',
    text: 'Стволы молчат целую минуту',
    seconds: 60,
    states: ['MODIFIER_STATE_SHOOTING_DISABLED'],
  },
  {
    names: ['звезда', 'star'],
    title: 'Звезда сбежала',
    text: 'Ищи, у кого она теперь',
    seconds: 0,
    hit: runaway,
  },
  {
    names: ['рентген', 'xray'],
    title: 'Рентген',
    text: 'Минуту враги видны сквозь стены',
    seconds: 60,
    states: [
      'MODIFIER_STATE_GLOW_THROUGH_WALLS_TO_ENEMY',
      'MODIFIER_STATE_VISIBLE_TO_ENEMY',
    ],
  },
  {
    names: ['стекло', 'glass'],
    title: 'Все стеклянные',
    text: 'Минуту любой урон по героям двойной',
    seconds: 60,
    keep: crack,
    end: () => setBrittle(new Set(), 1),
  },
  {
    names: ['гиганты', 'giants'],
    title: 'Гиганты',
    text: 'Минуту все герои огромные',
    seconds: 60,
    keep: grow,
    end: shrink,
  },
  {
    names: ['тишина', 'silence'],
    title: 'Тишина',
    text: 'Минуту никто не может жать способности',
    seconds: 60,
    states: ['MODIFIER_STATE_SILENCED'],
  },
  {
    names: ['луна', 'moon'],
    title: 'Луна',
    text: 'Минуту все прыгают как на Луне',
    seconds: 60,
    hit: () => set('sv_gravity', moonGravity),
    end: () => void set('sv_gravity', usualGravity),
  },
]

/** troubleNames lists the words for the host. */
export const troubleNames = troubles.map(({ names }) => names[0]).join(', ')

let running: { trouble: Trouble; left: number; next: number } | undefined

/** startTrouble starts one by name, or says why it could not. */
export function startTrouble(name: string): string | undefined {
  const wanted = name.trim().toLowerCase()
  const trouble = troubles.find(({ names }) => names.includes(wanted))
  if (trouble === undefined) return `Есть такие беды: ${troubleNames}.`
  if (trouble.seconds > 0) stopTrouble()
  if (trouble.hit?.() === false) {
    return 'Не получилось: некому, все мертвы или на базе.'
  }
  if (trouble.seconds > 0) {
    running = {
      trouble,
      left: trouble.seconds,
      next: trouble.repeat ?? Infinity,
    }
    tickTrouble(0)
  }
  for (const { player, bot } of players()) {
    if (!bot) player.announce(trouble.title, trouble.text)
  }
  return undefined
}

/** stopTrouble ends the running trouble and undoes it. */
export function stopTrouble(): void {
  const ended = running?.trouble
  running = undefined
  ended?.end?.()
  want('trouble', new Map())
}

/** tickTrouble moves the running trouble on by dt seconds. */
export function tickTrouble(dt: number): void {
  if (running === undefined) return
  running.left -= dt
  if (running.left <= 0) {
    stopTrouble()
    return
  }
  const { hit, keep, repeat, states } = running.trouble
  running.next -= dt
  if (running.next <= 0) {
    running.next += repeat ?? Infinity
    hit?.()
  }
  keep?.()
  if (states === undefined) return
  const heroes = new Map<number, readonly string[]>()
  for (const who of living()) {
    const pawn = who.player.pawn()
    if (pawn !== undefined) heroes.set(pawn.entity, states)
  }
  want('trouble', heroes)
}

/** resetTroubles forgets the running trouble when a new map loads. */
export function resetTroubles(): void {
  grown.clear()
  stopTrouble()
  // A mod reloaded in the middle of the moon left its gravity behind.
  set('sv_gravity', usualGravity)
}
