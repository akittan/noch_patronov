// star runs the hunt for the Star, which appears some minutes into the
// match, in rounds: when the time is up the team that held it less dies, and
// the next round begins. The Star waits in the middle of the map until a
// hero punches it. Its carrier earns souls, and their team earns seconds, but
// only in a circle round the middle. Killing the carrier takes the Star, and
// an enemy's punch knocks it to the ground, where the next punch picks it up.
// The parry button, leaving the circle for long or riding a zipline sends it
// back to the middle.
import {
  Buttons,
  log,
  modifierState,
  onInput,
  onKill,
  onMelee,
  players,
  watchInput,
  type Connection,
  type Pawn,
  type Player,
  type Vector,
} from 'modlock'

import { forgetBeacon, hideBeacon, showBeacon } from './beacon'
import { dropBorder, forgetBorder, raiseBorder, tickBorder } from './border'
import { setBurden } from './effects'
import { depth, floorUnder, starSpot, survey } from './field'
import { want } from './holds'
import { forgetPanels, hidePanel, showPanel } from './panel'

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

/**
 * reach is how near a hero must stand to punch the Star. The star is no target
 * for the game's own melee, so any swing toward it from here counts.
 */
const reach = 250
const reachHeight = 250

/** closeBy is how near the Star any swing counts, wherever it is aimed. */
const closeBy = 100

/** aimedAt is the cosine of how far off the Star a swing may be aimed. */
const aimedAt = 0.5

/** groundSeconds is how long a Star knocked to the ground lies there. */
const groundSeconds = 10

/** knockRest is the seconds after a knock in which no swing picks it up. */
const knockRest = 0.4

/**
 * carrierStates show the carrier to enemies, through walls too, and keep them
 * from simply running away: no sprint. The glow is the game's own, as clients
 * do not draw one written to a hero's glow fields. Teammates see each other
 * through walls anyway.
 */
const carrierStates = [
  'MODIFIER_STATE_VISIBLE_TO_ENEMY',
  'MODIFIER_STATE_GLOW_THROUGH_WALLS_TO_ENEMY',
  'MODIFIER_STATE_SPRINT_DISABLED',
]

/** delaySeconds is how long after /go the Star appears. */
let delaySeconds = 5 * 60

/**
 * restSeconds is the pause between two rounds, and reviveSeconds when the
 * losers come back in it, so that they reach the middle in time.
 */
const restSeconds = 20
const reviveSeconds = 5

/** panelSize makes the score larger than the panel's plain text. */
const panelSize = 1.4

/** showSeconds is how often the panels are brought up to date. */
const showSeconds = 0.25
let sinceShown = 0

/** roundSeconds is how long a round lasts once the Star is there. */
let roundSeconds = 10 * 60

/** finalSeconds is how long the last stretch is, where holding pays double. */
const finalSeconds = 60

/** baseDepth is the depth from which a place counts as a base. */
export const baseDepth = 0.7

/** runawaySeconds is the time to reach the circle with a runaway Star. */
const runawaySeconds = 30

/** left is the seconds until the hunt ends, or undefined with no hunt. */
let left: number | undefined
let paused = false

/** coming is the seconds until the Star appears, or 0 once it is there. */
let coming = 0

/** score holds each team's seconds in this round, and wins their rounds. */
const score = new Map<number, number>()
const wins = new Map<number, number>()

/** number counts the rounds of a hunt from 1. */
let number = 1

/** losers are the last round's, who still have to be revived. */
let losers: Player[] = []

/** carrier is the slot that holds the Star, or undefined while it waits. */
let carrier: number | undefined

/** fallen is where a knocked out Star lies, and for how many seconds more. */
let fallen: { spot: Vector; seconds: number } | undefined

/** deadFor is how long the carrier has been dead with no killer reported. */
let deadFor = 0
let outside = 0
let earned = 0

/** counting is the countdown second the carrier sees now. */
let counting: number | undefined
let nextNews = 60

/** finalTold is set once everyone knows that the last stretch began. */
let finalTold = false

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

/** sides gives a number of a player's team and that of the other one. */
function sides(
  who: Connection,
  from: ReadonlyMap<number, number> = score,
): readonly [number, number] {
  const [a, b] = [from.get(2) ?? 0, from.get(3) ?? 0]
  return who.player.pawn()?.team === 3 ? [b, a] : [a, b]
}

/** scoreLine writes the score from one player's side. */
function scoreLine(who: Connection): string {
  const [ours, theirs] = sides(who)
  return `Вы ${clock(ours)}, враги ${clock(theirs)}`
}

/** starHere says whether the Star is in play now. */
export function starHere(): boolean {
  return left !== undefined && !paused && coming <= 0
}

export function starStatus(who: Connection): string {
  if (left === undefined) return 'Охота за Звездой ещё не началась.'
  if (coming > 0) return `Звезда появится в центре через ${clock(coming)}.`
  const holder = bySlot(carrier)
  const place =
    holder !== undefined
      ? `у ${holder.name}`
      : fallen === undefined
        ? 'в центре'
        : 'на земле'
  return `Раунд ${number}, победы ${sides(who, wins).join(':')}. Звезда ${place}. ${scoreLine(who)}. Осталось ${clock(left)}.`
}

/** starState is the hunt as the host's control page shows it. */
export function starState(): unknown {
  if (left === undefined) return undefined
  return {
    left,
    paused,
    coming,
    delay: delaySeconds / 60,
    round: number,
    wins: [wins.get(2) ?? 0, wins.get(3) ?? 0],
    score: [score.get(2) ?? 0, score.get(3) ?? 0],
    carrier: bySlot(carrier)?.name,
    fallen: fallen !== undefined,
    minutes: roundSeconds / 60,
    radius: zoneRadius,
  }
}

/** settle clears the counters that belong to one carrier. */
function settle(slot: number | undefined): void {
  carrier = slot
  fallen = undefined
  deadFor = 0
  outside = 0
  earned = 0
  counting = undefined
  setBurden(undefined)
  if (slot === undefined) {
    want('star', new Map())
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
      ? ['Звезда у тебя!', 'Держись в золотом круге и береги её от кулаков. Парирование сбросит её в центр']
      : each.player.pawn()?.team === team
        ? [`Звезда у ${who.name}`, 'Это свои, защищайте']
        : [`Звезда у ${who.name}`, 'Убей или выбей её кулаком'],
  )
}

/** knockOut drops the Star where its carrier stands. */
function knockOut(victim: Connection, at: Vector, by: Connection): void {
  log(`${by.name} knocks the star out of ${victim.name}`)
  settle(undefined)
  fallen = { spot: floorUnder(at) ?? at, seconds: groundSeconds }
  announce(() => [
    'Звезда на земле!',
    `${by.name} выбивает её у ${victim.name}. Ударь её кулаком и забери`,
  ])
}

/**
 * runaway gives the Star to a random other hero away from the bases. One far
 * from the circle gets more time than usual to bring it there.
 */
export function runaway(): boolean {
  if (!starHere()) return false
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
  watchInput(Buttons.parry)
  if (left !== undefined) return true
  coming = delaySeconds
  number = 1
  wins.clear()
  beginRound()
  if (coming > 0) {
    announce(() => [
      'Охота за Звездой',
      `Звезда появится в центре через ${clock(coming)}, а пока обычный матч`,
    ])
  } else appear()
  return true
}

/** beginRound sets the clock and the score back. */
function beginRound(): void {
  left = roundSeconds
  nextNews = 60
  finalTold = false
  score.clear()
  settle(undefined)
}

/** appear tells everyone that the Star is there. */
function appear(): void {
  coming = 0
  announce(() => [
    number === 1 ? 'Звезда появилась!' : `Раунд ${number}: Звезда в центре!`,
    'Она ждёт в центре, забери её ударом кулака. Чья команда продержит её дольше, та победит, а проигравшие погибнут',
  ])
}

/** pauseStar takes the Star away and keeps the score. */
export function pauseStar(): void {
  revive()
  settle(undefined)
  watchInput(0n)
  hidePanel()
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

/** setDelay changes when the Star appears, also of a hunt still waiting. */
export function setDelay(minutes: number): void {
  const seconds = minutes * 60
  if (coming > 0 && number === 1) coming = Math.max(0.01, coming + seconds - delaySeconds)
  delaySeconds = seconds
}

/** setZone changes the circle's radius. The next frame draws it again. */
export function setZone(radius: number): void {
  zoneRadius = radius
}

/** resetStar forgets the hunt when a new map loads. */
export function resetStar(): void {
  forgetBeacon()
  forgetBorder()
  forgetPanels()
  left = undefined
  coming = 0
  paused = false
  losers = []
  number = 1
  wins.clear()
  score.clear()
  settle(undefined)
}

/** revive brings back the losers of a round who are still dead. */
function revive(): void {
  for (const player of losers.splice(0)) {
    if ((player.pawn()?.health ?? 1) <= 0) player.respawn()
  }
}

/** finish ends a round: the losers die, and the next one begins soon. */
function finish(): void {
  const [a, b] = [Math.floor(score.get(2) ?? 0), Math.floor(score.get(3) ?? 0)]
  const winner = a === b ? undefined : a > b ? 2 : 3
  if (winner !== undefined) wins.set(winner, (wins.get(winner) ?? 0) + 1)
  log(`round ${number} ends ${a}:${b}, wins ${wins.get(2) ?? 0}:${wins.get(3) ?? 0}`)
  announce((who) => {
    const team = who.player.pawn()?.team
    const title =
      winner === undefined
        ? 'Ничья!'
        : winner === team
          ? 'Ваша команда выиграла раунд!'
          : 'Раунд выиграли враги'
    return [title, `${scoreLine(who)}. Победы ${sides(who, wins).join(':')}`]
  })
  if (winner !== undefined) {
    const names = players()
      .filter((who) => who.player.pawn()?.team === winner)
      .map((who) => who.name)
    everyone(
      `Раунд ${number} выиграли: ${names.join(', ')}. Счёт ${clock(Math.max(a, b))} : ${clock(Math.min(a, b))}.`,
    )
  }
  hideBeacon()
  number++
  beginRound()
  coming = restSeconds

  // The losers die after the Star left its carrier, so nobody gains it.
  if (winner === undefined) return
  for (const { player } of players()) {
    const pawn = player.pawn()
    if (pawn === undefined || pawn.team === winner) continue
    if (pawn.health > 0) player.kill()
    losers.push(player)
  }
}

/** tickStar moves the hunt on by dt seconds. */
export function tickStar(dt: number): void {
  if (left === undefined || paused) return
  if (coming > 0) {
    const before = coming
    coming -= dt
    if (coming > 0) {
      if (before > 60 && coming <= 60) {
        announce(() => ['Звезда через минуту', 'Она появится в центре карты'])
      }
      if (coming <= restSeconds - reviveSeconds) revive()
      for (const who of players()) {
        if (who.bot) continue
        const time = clock(Math.ceil(coming))
        showPanel(
          who,
          number === 1
            ? `Звезда через ${time}`
            : `РАУНД ${number} через ${time}\n${winsLine(who)}`,
          panelSize,
        )
      }
      return
    }
    appear()
  }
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

  if (carrier === undefined) lie(dt)
  else follow(dt)
  showScore(dt)
}

function winsLine(who: Connection): string {
  const [ours, theirs] = sides(who, wins)
  return `Победы: вы ${ours}, враги ${theirs}`
}

/** showScore keeps the score and the clock beside every hero. */
function showScore(dt: number): void {
  sinceShown += dt
  if (left === undefined || sinceShown < showSeconds) return
  sinceShown = 0
  const final = left <= finalSeconds ? 'ФИНАЛ, ВРЕМЯ x2\n' : ''
  for (const who of players()) {
    if (who.bot) continue
    const { slot } = who.player
    const warning =
      slot === carrier && counting !== undefined
        ? `ВЕРНИСЬ В КРУГ: ${counting}\n`
        : ''
    const [ours, theirs] = sides(who)
    showPanel(
      who,
      `${warning}${final}РАУНД ${number}: ${clock(left)}\nВы ${clock(ours)}\nВраги ${clock(theirs)}\n${winsLine(who)}`,
      panelSize,
    )
  }
}

/** lie shows the Star that nobody carries, and returns a fallen one in time. */
function lie(dt: number): void {
  if (fallen !== undefined) {
    fallen.seconds -= dt
    if (fallen.seconds <= 0) toMiddle('Её никто не поднял')
  }
  const foot = fallen?.spot ?? starSpot()
  if (foot === undefined) return
  const note =
    fallen === undefined
      ? 'Ударь кулаком'
      : `Ударь кулаком: ${Math.ceil(fallen.seconds)}`
  showBeacon({
    foot,
    text: `★ ЗВЕЗДА ★\n${note}`,
    rise: 200,
    starRise: 70,
    scale: 4,
    beam: true,
  })
}

/** strikes reports whether a hero's swing goes at the Star on the ground. */
function strikes(pawn: Pawn): boolean {
  const spot = fallen?.spot ?? starSpot()
  if (spot === undefined || pawn.health <= 0 || onZipline(pawn.entity)) {
    return false
  }
  if (Math.abs(pawn.position.z - spot.z) > reachHeight) return false
  const x = spot.x - pawn.position.x
  const y = spot.y - pawn.position.y
  const far = Math.hypot(x, y)
  if (far <= closeBy) return true
  const yaw = (pawn.eyeAngles.yaw * Math.PI) / 180
  return (
    far <= reach && (x * Math.cos(yaw) + y * Math.sin(yaw)) / far >= aimedAt
  )
}

onMelee(({ attackerPlayer, hits }) => {
  if (!starHere()) return
  const who = bySlot(attackerPlayer.slot)
  const pawn = who?.player.pawn()
  if (who === undefined || pawn === undefined) return
  if (carrier === undefined) {
    const justFell =
      fallen !== undefined && fallen.seconds > groundSeconds - knockRest
    if (!justFell && strikes(pawn)) take(who)
    return
  }
  const victim = bySlot(carrier)
  const target = victim?.player.pawn()
  if (
    victim !== undefined &&
    target !== undefined &&
    target.team !== pawn.team &&
    hits.includes(target.entity)
  ) {
    knockOut(victim, target.position, who)
  }
})

onInput((player, pressed) => {
  if (left === undefined || paused || player.slot !== carrier) return
  if ((pressed & Buttons.parry) === 0n) return
  toMiddle(`${bySlot(carrier)?.name ?? 'Носитель'} сбрасывает её`)
})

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
    starRise: 100,
    scale: 2.5,
    beam: false,
  })
  want('star', new Map([[pawn.entity, carrierStates]]))
  setBurden(pawn.entity, carrierTakes)
}

/** countDown keeps the seconds left, which showScore shows. */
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
