// troubles are the disasters the viewers vote for on stream. The host starts
// one by name and it hits both teams alike.
import { players, type Connection } from 'modlock'

import { depth } from './field'
import { want } from './holds'
import { carrierSlot } from './star'

interface Trouble {
  /** names are the words the host may type. */
  readonly names: readonly string[]
  readonly title: string
  readonly text: string
  /** seconds is how long it lasts, or 0 for a single moment. */
  readonly seconds: number
  /** state is a modifier state every hero has while it lasts. */
  readonly state?: string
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
      depth(who.player.pawn()?.position ?? { x: 0, y: 0, z: 0 }) < 0.7,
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
    state: 'MODIFIER_STATE_INFINITE_STAMINA',
  },
  {
    names: ['кулаки', 'fists'],
    title: 'Кулачный бой',
    text: 'Стволы молчат 40 секунд',
    seconds: 40,
    state: 'MODIFIER_STATE_SHOOTING_DISABLED',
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
  if (trouble.hit?.() === false) {
    return 'Не получилось: некому, все мертвы или на базе.'
  }
  stopTrouble()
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

export function stopTrouble(): void {
  running = undefined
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
  const { hit, repeat, state } = running.trouble
  running.next -= dt
  if (running.next <= 0) {
    running.next += repeat ?? Infinity
    hit?.()
  }
  if (state === undefined) return
  const heroes = new Map<number, readonly string[]>()
  for (const who of living()) {
    const pawn = who.player.pawn()
    if (pawn !== undefined) heroes.set(pawn.entity, [state])
  }
  want('trouble', heroes)
}
