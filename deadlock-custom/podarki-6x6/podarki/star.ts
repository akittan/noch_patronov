// star runs the hunt for the Star. It waits in the middle of the map until a
// hero walks up to it. Its carrier earns souls, and their team earns seconds,
// but only in the middle of the map. Killing the carrier takes the Star, and
// carrying it home sends it back to the middle.
import {
  createText,
  modifierState,
  onKill,
  players,
  type Connection,
  type Vector,
  type WorldObject,
} from 'modlock'

import { depth, starSpot, survey } from './field'
import { want } from './holds'

/** middleDepth is the part of each half that counts as the middle. */
const middleDepth = 0.4

/** baseDepth is where a base begins. */
const baseDepth = 0.7

/** outsideSeconds is how long the Star may stay out of the middle. */
const outsideSeconds = 30

/** baseSeconds is how long it may stay at a base. */
const baseSeconds = 10

/** soulsPerStep is what the carrier earns for each stepSeconds of holding. */
const soulsPerStep = 25
const stepSeconds = 5

/** reach is how near a hero must come to pick the Star up. */
const reach = 200
const reachHeight = 400

/** gold is the color of the Star's sign, as 0xRRGGBBAA. */
const gold = 0xffc23dff

/**
 * carrierStates make the carrier visible to enemies and keep them from
 * simply running away: no sprint and no ziplines.
 */
const carrierStates = [
  'MODIFIER_STATE_VISIBLE_TO_ENEMY',
  'MODIFIER_STATE_GLOW_THROUGH_WALLS_TO_ENEMY',
  'MODIFIER_STATE_SPRINT_DISABLED',
  'MODIFIER_STATE_ZIPLINE_DISABLED',
]

/** roundSeconds is how long the hunt lasts. */
let roundSeconds = 20 * 60

/** left is the seconds until the hunt ends, or undefined with no hunt. */
let left: number | undefined
let paused = false

/** score holds each team's seconds. */
const score = new Map<number, number>()

/** carrier is the slot that holds the Star, or undefined while it waits. */
let carrier: number | undefined

/** deadFor is how long the carrier has been dead with no killer reported. */
let deadFor = 0
let outside = 0
let inBase = 0
let earned = 0
let nextNews = 60

let sign: WorldObject | undefined
let words = ''

function everyone(text: string): void {
  for (const { player, bot } of players()) {
    if (!bot) player.chat(text)
  }
}

function announce(text: (who: Connection) => readonly [string, string]): void {
  for (const who of players()) {
    if (!who.bot) who.player.announce(...text(who))
  }
}

function bySlot(slot: number | undefined): Connection | undefined {
  return players().find((each) => each.player.slot === slot)
}

export function carrierSlot(): number | undefined {
  return carrier
}

/** clock writes seconds as minutes and seconds. */
function clock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds))
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

/** scoreLine writes the score from one player's side. */
function scoreLine(who: Connection): string {
  const team = who.player.pawn()?.team
  const [a, b] = [score.get(2) ?? 0, score.get(3) ?? 0]
  return team === 3
    ? `Вы ${clock(b)}, враги ${clock(a)}`
    : `Вы ${clock(a)}, враги ${clock(b)}`
}

export function starStatus(who: Connection): string {
  if (left === undefined) return 'Охота за Звездой ещё не началась.'
  const holder = bySlot(carrier)
  const place = holder === undefined ? 'в центре' : `у ${holder.name}`
  return `Звезда ${place}. ${scoreLine(who)}. Осталось ${clock(left)}.`
}

/** show puts the Star's sign at a point with the given words. */
function show(at: Vector, text: string): void {
  if (sign === undefined) {
    sign = createText({
      text,
      position: at,
      fontSize: 90,
      color: gold,
      faceCamera: true,
      align: 'center',
    })
    words = text
    return
  }
  sign.move(at)
  if (text !== words && sign.setText(text)) words = text
}

function hide(): void {
  sign?.remove()
  sign = undefined
}

/** settle clears the counters that belong to one carrier. */
function settle(slot: number | undefined): void {
  carrier = slot
  deadFor = 0
  outside = 0
  inBase = 0
  earned = 0
  if (slot === undefined) want('star', new Map())
}

function toMiddle(why: string): void {
  bySlot(carrier)?.player.centerText('')
  settle(undefined)
  announce(() => ['Звезда снова в центре', why])
}

function take(who: Connection): void {
  bySlot(carrier)?.player.centerText('')
  settle(who.player.slot)
  const team = who.player.pawn()?.team
  announce((each) =>
    each.player.slot === who.player.slot
      ? ['Звезда у тебя!', 'Держись в центре карты, домой её нести нельзя']
      : each.player.pawn()?.team === team
        ? [`Звезда у ${who.name}`, 'Это свои, защищайте']
        : [`Звезда у ${who.name}`, 'Убей и забери'],
  )
}

/** startStar starts a hunt, or goes on with one that was paused. */
export function startStar(): boolean {
  if (!survey() && starSpot() === undefined) return false
  paused = false
  if (left !== undefined) return true
  left = roundSeconds
  nextNews = 60
  score.clear()
  settle(undefined)
  announce(() => [
    'Охота за Звездой',
    'Она ждёт в центре. Чья команда продержит её дольше, та и победит',
  ])
  return true
}

/** pauseStar takes the Star away and keeps the score. */
export function pauseStar(): void {
  bySlot(carrier)?.player.centerText('')
  settle(undefined)
  paused = true
  hide()
}

/** setRound changes the hunt's length, also of a running one. */
export function setRound(minutes: number): void {
  const seconds = minutes * 60
  if (left !== undefined) left = Math.max(1, left + seconds - roundSeconds)
  roundSeconds = seconds
}

/** resetStar forgets the hunt when a new map loads. */
export function resetStar(): void {
  // The game removed the sign with the old map.
  sign = undefined
  left = undefined
  paused = false
  score.clear()
  settle(undefined)
}

function finish(): void {
  const [a, b] = [Math.floor(score.get(2) ?? 0), Math.floor(score.get(3) ?? 0)]
  announce((who) => {
    const team = who.player.pawn()?.team
    const title =
      a === b
        ? 'Ничья!'
        : (a > b ? 2 : 3) === team
          ? 'Ваша команда победила!'
          : 'Победили враги'
    return [title, scoreLine(who)]
  })
  if (a !== b) {
    const winners = players().filter(
      (who) => who.player.pawn()?.team === (a > b ? 2 : 3),
    )
    everyone(
      `Охоту выиграли: ${winners.map((who) => who.name).join(', ')}. Счёт ${clock(Math.max(a, b))} : ${clock(Math.min(a, b))}.`,
    )
  }
  bySlot(carrier)?.player.centerText('')
  settle(undefined)
  hide()
  left = undefined
}

/** tickStar moves the hunt on by dt seconds. */
export function tickStar(dt: number): void {
  if (left === undefined || paused) return
  left -= dt
  if (left <= 0) {
    finish()
    return
  }

  // Remind everyone once a minute who to hunt.
  nextNews -= dt
  if (nextNews <= 0) {
    nextNews = 60
    for (const who of players()) {
      if (!who.bot) who.player.chat(starStatus(who))
    }
  }

  if (carrier === undefined) waitForHero()
  else follow(dt)
}

/** waitForHero gives the Star to the nearest living hero in reach. */
function waitForHero(): void {
  const spot = starSpot()
  if (spot === undefined) return
  show({ ...spot, z: spot.z + 100 }, '★ ЗВЕЗДА ★')
  let best: Connection | undefined
  let nearest = reach
  for (const who of players()) {
    const pawn = who.player.pawn()
    if (pawn === undefined || pawn.health <= 0) continue
    if (Math.abs(pawn.position.z - spot.z) > reachHeight) continue
    const far = Math.hypot(
      pawn.position.x - spot.x,
      pawn.position.y - spot.y,
    )
    if (far <= nearest) {
      nearest = far
      best = who
    }
  }
  if (best !== undefined) take(best)
}

function follow(dt: number): void {
  const who = bySlot(carrier)
  const pawn = who?.player.pawn()
  if (who === undefined || who.away || pawn === undefined) {
    toMiddle('Носитель вышел из игры')
    return
  }

  // The kill event names the killer; without one the Star goes back.
  if (pawn.health <= 0) {
    deadFor += dt
    if (deadFor > 1) toMiddle(`${who.name} погибает без убийцы`)
    return
  }
  deadFor = 0
  show(
    { ...pawn.position, z: pawn.position.z + 130 },
    `★ ЗВЕЗДА ★\n${who.name}`,
  )
  want('star', new Map([[pawn.entity, carrierStates]]))

  // Pay for the middle only.
  const deep = depth(pawn.position)
  if (deep <= middleDepth) {
    if (outside > 0) who.player.centerText('')
    outside = 0
    inBase = 0
    score.set(pawn.team, (score.get(pawn.team) ?? 0) + dt)
    earned += dt
    if (earned >= stepSeconds) {
      earned -= stepSeconds
      who.player.adjustSouls(soulsPerStep)
    }
    return
  }

  // Outside it, count down to losing the Star, faster at a base.
  outside += dt
  const home =
    deep >= baseDepth ||
    modifierState(pawn.entity, 'MODIFIER_STATE_IN_FRIENDLY_BASE')
  inBase = home ? inBase + dt : 0
  const remaining = Math.min(
    outsideSeconds - outside,
    home ? baseSeconds - inBase : Infinity,
  )
  if (remaining <= 0) toMiddle(`${who.name} не удержал её в центре карты`)
  else who.player.centerText(`Вернись в центр: ${Math.ceil(remaining)}`)
}

onKill((kill) => {
  if (carrier === undefined || kill.victimPlayer.slot !== carrier) return
  const victim = bySlot(carrier)
  const killer = players().find(
    (each) => each.player.slot === kill.attackerPlayer.slot,
  )
  const pawn = killer?.player.pawn()
  if (
    killer !== undefined &&
    pawn !== undefined &&
    pawn.health > 0 &&
    pawn.team !== victim?.player.pawn()?.team
  ) {
    take(killer)
  } else {
    toMiddle(`${victim?.name ?? 'Носитель'} погибает`)
  }
})
