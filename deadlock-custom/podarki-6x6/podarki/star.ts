// star runs the hunt for the Star. It waits in the middle of the map until a
// hero walks up to it. Its carrier earns souls, and their team earns seconds,
// but only in the middle of the map. Killing the carrier takes the Star, and
// carrying it home sends it back to the middle.
import {
  Buttons,
  log,
  modifierState,
  onKill,
  players,
  type Connection,
} from 'modlock'

import { forgetBeacon, hideBeacon, showBeacon } from './beacon'
import { dropBorder, forgetBorder, raiseBorder, tickBorder } from './border'
import { setBurden } from './effects'
import { depth, starSpot, survey } from './field'
import { want } from './holds'
import { forgetOutline, outline } from './outline'

/** middleDepth is the part of each half that counts as the middle. */
const middleDepth = 0.4

/** baseDepth is where a base begins. */
const baseDepth = 0.7

/** outsideSeconds is how long the Star may stay out of the middle. */
const outsideSeconds = 30

/** baseSeconds is how long it may stay at a base. */
const baseSeconds = 10

/**
 * carrierTakes multiplies the damage the carrier takes; 1.2 is 20% more.
 */
const carrierTakes = 1.2

/**
 * zipSeconds is how long one carrier may ride ziplines in all. It lets a hero
 * who won the Star on a zipline jump off.
 */
const zipSeconds = 3

/** jumpEvery is the seconds between the jumps that take them off it. */
const jumpEvery = 0.25

/** soulsPerStep is what the carrier earns for each stepSeconds of holding. */
const soulsPerStep = 25
const stepSeconds = 5

/** reach is how near a hero must come to pick the Star up. */
const reach = 200
const reachHeight = 400

/**
 * carrierStates make the carrier visible to enemies and keep them from
 * simply running away: no sprint and no ziplines.
 */
const carrierStates = [
  'MODIFIER_STATE_VISIBLE_TO_ENEMY',
  'MODIFIER_STATE_SPRINT_DISABLED',
  'MODIFIER_STATE_ZIPLINE_DISABLED',
]

/** enemyGlow is the game's own outline, for when the golden one is refused. */
const enemyGlow = 'MODIFIER_STATE_GLOW_THROUGH_WALLS_TO_ENEMY'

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
let zipped = 0

/** warned is true while the carrier's screen shows a countdown. */
let warned = false
let nextNews = 60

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

/** settle clears the counters that belong to one carrier. */
function settle(slot: number | undefined): void {
  carrier = slot
  deadFor = 0
  outside = 0
  inBase = 0
  earned = 0
  zipped = 0
  warned = false
  setBurden(undefined)
  if (slot === undefined) {
    want('star', new Map())
    outline(undefined)
  }
}

function toMiddle(why: string): void {
  log('star back to the middle:', why)
  bySlot(carrier)?.player.centerText('')
  settle(undefined)
  announce(() => ['Звезда снова в центре', why])
}

function take(who: Connection): void {
  bySlot(carrier)?.player.centerText('')
  settle(who.player.slot)
  const pawn = who.player.pawn()
  const team = pawn?.team
  if (pawn !== undefined) {
    const { x, y, z } = pawn.position
    log('star taken at', [x, y, z].map(Math.round).join(' '))
  }
  announce((each) =>
    each.player.slot === who.player.slot
      ? ['Звезда у тебя!', 'Держись в золотых границах. С канатки сбросит, урона получаешь больше на 20%']
      : each.player.pawn()?.team === team
        ? [`Звезда у ${who.name}`, 'Это свои, защищайте']
        : [`Звезда у ${who.name}`, 'Убей и забери'],
  )
}

/** startStar starts a hunt, or goes on with one that was paused. */
export function startStar(): boolean {
  if (!survey() && starSpot() === undefined) return false
  paused = false
  raiseBorder(middleDepth)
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
  hideBeacon()
  dropBorder()
}

/** setRound changes the hunt's length, also of a running one. */
export function setRound(minutes: number): void {
  const seconds = minutes * 60
  if (left !== undefined) left = Math.max(1, left + seconds - roundSeconds)
  roundSeconds = seconds
}

/** resetStar forgets the hunt when a new map loads. */
export function resetStar(): void {
  forgetBeacon()
  forgetBorder()
  forgetOutline()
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
  hideBeacon()
  dropBorder()
  left = undefined
}

/** tickStar moves the hunt on by dt seconds. */
export function tickStar(dt: number): void {
  if (left === undefined || paused) return
  tickBorder()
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
  showBeacon({ foot: spot, text: '★ ЗВЕЗДА ★', rise: 200, scale: 4, beam: true })
  let best: Connection | undefined
  let nearest = reach
  for (const who of players()) {
    const pawn = who.player.pawn()
    if (pawn === undefined || pawn.health <= 0 || onZipline(pawn.entity)) {
      continue
    }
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

function warn(who: Connection, text: string): void {
  warned = true
  who.player.centerText(text)
}

function onZipline(entity: number): boolean {
  return modifierState(entity, 'MODIFIER_STATE_USING_ZIPLINE')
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
  showBeacon({
    foot: pawn.position,
    text: `★ ЗВЕЗДА ★\n${who.name}`,
    rise: 150,
    scale: 2.5,
    beam: false,
  })
  const golden = outline(pawn.entity)
  want(
    'star',
    new Map([
      [pawn.entity, golden ? carrierStates : [...carrierStates, enemyGlow]],
    ]),
  )

  setBurden(pawn.entity, carrierTakes)

  // The game lets the carrier board a zipline, so jump off for them, and send
  // the Star back if that fails.
  if (onZipline(pawn.entity)) {
    if (zipped === 0) log(`${who.name} rides a zipline with the star`)
    const steps = Math.floor(zipped / jumpEvery)
    zipped += dt
    if (Math.floor(zipped / jumpEvery) !== steps) {
      who.player.press(Buttons.jump)
    }
    const ride = zipSeconds - zipped
    if (ride <= 0) toMiddle('С ней нельзя ездить по канатке')
    else warn(who, `Спрыгни с канатки: ${Math.ceil(ride)}`)
    return
  }

  // Pay for the middle only.
  const deep = depth(pawn.position)
  if (deep <= middleDepth) {
    if (warned) {
      who.player.centerText('')
      log(`${who.name} is back, ${zipped.toFixed(1)} s on ziplines`)
    }
    warned = false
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
  else warn(who, `Вернись в центр: ${Math.ceil(remaining)}`)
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
