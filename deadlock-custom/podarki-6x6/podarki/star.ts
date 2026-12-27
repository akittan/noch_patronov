// star runs the hunt for the Star. It waits in the middle of the map until a
// hero walks up to it. Its carrier earns souls, and their team earns seconds,
// but only in a circle round the middle. Killing the carrier takes the Star,
// and leaving the circle for long or riding a zipline sends it back.
import {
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

/**
 * zoneRadius is how far from the Star's spot it still pays. The golden circle
 * on the ground shows it, and /zone changes it for the match.
 */
let zoneRadius = 2500

/** outsideSeconds is how long the Star may stay out of the circle. */
const outsideSeconds = 10

/**
 * carrierTakes multiplies the damage the carrier takes; 1.2 is 20% more.
 */
const carrierTakes = 1.2

/** soulsPerStep is what the carrier earns for each stepSeconds of holding. */
const soulsPerStep = 25
const stepSeconds = 5

/** reach is how near a hero must come to pick the Star up. */
const reach = 200
const reachHeight = 400

/**
 * carrierStates make the carrier visible to enemies and keep them from
 * simply running away: no sprint.
 */
const carrierStates = [
  'MODIFIER_STATE_VISIBLE_TO_ENEMY',
  'MODIFIER_STATE_SPRINT_DISABLED',
]

/** enemyGlow is the game's own outline, for when the golden one is refused. */
const enemyGlow = 'MODIFIER_STATE_GLOW_THROUGH_WALLS_TO_ENEMY'

/** roundSeconds is how long the hunt lasts. */
let roundSeconds = 20 * 60

/** finalSeconds is how long the last stretch is, where holding pays double. */
const finalSeconds = 60

/** baseDepth is the depth from which a place counts as a base. */
export const baseDepth = 0.7

/** runawaySeconds is the time to reach the circle with a runaway Star. */
const runawaySeconds = 30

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
let earned = 0

/** counting is the countdown second the carrier's screen shows now. */
let counting: number | undefined
let nextNews = 60

/** finalTold is set once everyone knows that the last stretch began. */
let finalTold = false

/** screens is the line each slot's screen shows now. */
const screens = new Map<number, string>()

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
  earned = 0
  counting = undefined
  setBurden(undefined)
  if (slot === undefined) {
    want('star', new Map())
    outline(undefined)
  }
}

function toMiddle(why: string): void {
  log('star back to the middle:', why)
  settle(undefined)
  announce(() => ['Звезда снова в центре', why])
}

function take(who: Connection): void {
  settle(who.player.slot)
  const pawn = who.player.pawn()
  const team = pawn?.team
  if (pawn !== undefined) {
    const { x, y, z } = pawn.position
    log('star taken at', [x, y, z].map(Math.round).join(' '))
  }
  announce((each) =>
    each.player.slot === who.player.slot
      ? ['Звезда у тебя!', 'Держись в золотом круге. На канатке потеряешь её, урона получаешь больше на 20%']
      : each.player.pawn()?.team === team
        ? [`Звезда у ${who.name}`, 'Это свои, защищайте']
        : [`Звезда у ${who.name}`, 'Убей и забери'],
  )
}

/**
 * runaway gives the Star to a random other hero away from the bases. One far
 * from the circle gets more time than usual to bring it there.
 */
export function runaway(): boolean {
  if (left === undefined || paused) return false
  const heroes = players().filter((who) => {
    const pawn = who.player.pawn()
    return (
      pawn !== undefined &&
      pawn.health > 0 &&
      who.player.slot !== carrier &&
      depth(pawn.position) < baseDepth &&
      !onZipline(pawn.entity)
    )
  })
  const next = heroes[Math.floor(Math.random() * heroes.length)]
  if (next === undefined) return false
  take(next)
  outside = outsideSeconds - runawaySeconds
  return true
}

/** startStar starts a hunt, or goes on with one that was paused. */
export function startStar(): boolean {
  if (!survey() && starSpot() === undefined) return false
  paused = false
  if (left !== undefined) return true
  left = roundSeconds
  nextNews = 60
  finalTold = false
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
  settle(undefined)
  clearScreens()
  paused = true
  hideBeacon()
  dropBorder()
}

/** setRound changes the hunt's length, also of a running one. */
export function setRound(minutes: number): void {
  const seconds = minutes * 60
  if (left !== undefined) left = Math.max(1, left + seconds - roundSeconds)
  roundSeconds = seconds
  if ((left ?? 0) > finalSeconds) finalTold = false
}

/** setZone changes the circle's radius. The next frame draws it again. */
export function setZone(radius: number): void {
  zoneRadius = radius
}

/** resetStar forgets the hunt when a new map loads. */
export function resetStar(): void {
  forgetBeacon()
  forgetBorder()
  forgetOutline()
  screens.clear()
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
  settle(undefined)
  clearScreens()
  hideBeacon()
  dropBorder()
  left = undefined
}

/** tickStar moves the hunt on by dt seconds. */
export function tickStar(dt: number): void {
  if (left === undefined || paused) return
  const spot = starSpot()
  if (spot !== undefined) raiseBorder(spot, zoneRadius)
  tickBorder()
  left -= dt
  if (left <= 0) {
    finish()
    return
  }

  if (left <= finalSeconds && !finalTold) {
    finalTold = true
    announce(() => [
      'ФИНАЛЬНАЯ МИНУТА',
      'Время со Звездой идёт вдвойне, ещё можно отыграться',
    ])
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
  showScore()
}

/** showScore keeps the score and the clock on every screen. */
function showScore(): void {
  if (left === undefined) return
  const final = left <= finalSeconds ? 'ФИНАЛ, ВРЕМЯ x2\n' : ''
  for (const who of players()) {
    if (who.bot) continue
    const { slot } = who.player
    const warning =
      slot === carrier && counting !== undefined
        ? `Вернись в круг: ${counting}\n`
        : ''
    show(who, `${warning}${final}${scoreLine(who)}, осталось ${clock(left)}`)
  }
}

/** show sends a line to one screen, only when it differs from the last. */
function show(who: Connection, text: string): void {
  const { slot } = who.player
  if (screens.get(slot) === text) return
  screens.set(slot, text)
  who.player.centerText(text)
}

/** clearScreens takes the score off every screen. */
function clearScreens(): void {
  for (const who of players()) {
    if (!who.bot && screens.has(who.player.slot)) who.player.centerText('')
  }
  screens.clear()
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
  // The game lets the carrier board a zipline, so there the Star leaves.
  if (onZipline(pawn.entity)) {
    toMiddle('С ней нельзя ездить по канатке')
    return
  }

  // Pay inside the circle, and count down to losing the Star outside it.
  const spot = starSpot() ?? pawn.position
  const inside =
    Math.hypot(pawn.position.x - spot.x, pawn.position.y - spot.y) <=
    zoneRadius
  if (inside) {
    outside = 0
    const pay = (left ?? 0) <= finalSeconds ? 2 * dt : dt
    score.set(pawn.team, (score.get(pawn.team) ?? 0) + pay)
    earned += dt
    if (earned >= stepSeconds) {
      earned -= stepSeconds
      who.player.adjustSouls(soulsPerStep)
    }
  } else {
    outside += dt
    if (outside >= outsideSeconds) {
      toMiddle('Её слишком долго держали вне круга')
      return
    }
  }
  const remaining = inside ? undefined : Math.ceil(outsideSeconds - outside)
  countDown(who, remaining)

  // The words over the hero show the countdown too, to everyone.
  showBeacon({
    foot: pawn.position,
    text:
      remaining === undefined
        ? `★ ЗВЕЗДА ★\n${who.name}`
        : `ВЕРНИСЬ В КРУГ: ${remaining}\n${who.name}`,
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
}

/** countDown keeps the seconds left, which showScore puts on the screen. */
function countDown(who: Connection, remaining: number | undefined): void {
  if (counting === undefined && remaining !== undefined) {
    who.player.announce('Вернись в круг!', `Иначе через ${remaining} секунд потеряешь Звезду`)
    log(`${who.name} left the circle`)
  }
  if (counting !== undefined && remaining === undefined) {
    log(`${who.name} is back in the circle`)
  }
  counting = remaining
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
