// hide runs a round of hide and seek in a circle round the middle of the map.
// A few hunters wait at their base while the rest hide. Each side plays one
// hero: Rat King seeks Rem, who both fit the map's tunnels. Bebop and a small
// Haze are there for a round the host asks for. Any blow but Bebop's hook catches a hider, who is out until the round ends and
// watches a hunter meanwhile. The
// match gate stays closed all the while, so nothing in the round can hurt
// anyone and no creeps come.
import {
  addBot,
  Buttons,
  clearMap,
  entityClass,
  emitSound,
  entityPosition,
  findEntities,
  heroes,
  holdMatchClock,
  log,
  onAbilityCast,
  onInput,
  onMelee,
  players,
  readField,
  setFreeForAll,
  setRespawnDelay,
  watchInput,
  type Connection,
  type DamageEvent,
  type Player,
  type Vector,
} from 'modlock'
import { run as runCommand, set } from 'modlock/console'

import { clearDoomed, doom, undoom, watchHits } from './effects'
import { nearStar, starSpot, survey } from './field'
import { gateClosed, setGateNews } from './gate'
import { want } from './holds'
import { hidePanel, showPanel } from './panel'
import { addPoint, keyOf } from './points'
import { resize, restoreSizes } from './size'

/**
 * phrases are Rem's lines that carry the farthest, about 4000 units, and that
 * a fight nearby does not mute. toys are funny sounds that carry 2000 to 2500.
 * A hider makes one of each, as the game does not say when a sound is missing.
 */
const phrases = [
  'familiar_asleep_use_power4_02_ult_3d',
  'familiar_asleep_use_power4_04_ult_3d',
]
const toys = [
  'Hideout.Model.Train.Start.ChooChoo',
  'Mods.Jack.In.The.Box.Spring',
  'Mods.Windup.Toy.Ready',
]
const noiseVolume = 2

/** fast, eggnog and slow are the game's own modifiers of a hero's speed. */
const fast = 'modifier_hero_testing_fast_movespeed'
const eggnog =
  'modifier_hideout_spiked_eggnog_interact/modifier_hideout_spiked_eggnog_buff'
const slow = 'modifier_debug_slow'

/**
 * speeds maps the hunters' speed, in percent of the usual, to the modifiers
 * that come nearest to it: measured in the game, 207, 262 and 304. They last
 * fastSeconds and are given again each second, so they end with the round: a
 * modifier held for good would stay on the hero after its release. The slow
 * one comes first, as the other two alone are far too fast together.
 */
export const speeds: Record<number, readonly string[]> = {
  100: [],
  200: [fast],
  250: [eggnog],
  300: [slow, fast, eggnog],
}
const fastSeconds = 2.5

/** panelSize makes the timers larger than the score of the hunt. */
const panelSize = 1.4

/** settings are the numbers the host may change between rounds. */
export const settings = {
  /** fly is 1 when a caught hider flies the camera until the round is over. */
  fly: 1,
  /** speed is the hunters' speed in percent, one of the speeds. */
  speed: 250,
  hunters: 3,
  hideSeconds: 60,
  seekSeconds: 7 * 60,
  /** noise is the seconds between two sounds that give the hiders away. */
  noise: 120,
  /** cloakSeconds is how long the mod's own invisibility lasts. */
  cloakSeconds: 5,
  /** size is how big a hiding Haze is, in percent of her own size. */
  size: 50,
  /** Seconds between two uses of each ability. */
  smoke: 45,
  cloak: 45,
  bomb: 20,
  hook: 11,
  pillow: 25,
  grenade: 20,
}

/**
 * curseItem is the game's own Cursed Relic, which every hider gets for one use. Its
 * target also stands still. R stops a hunter only for a hider without it.
 */
const curseItem = 'upgrade_glitch'
const itemKeys =
  Buttons.item1 | Buttons.item2 | Buttons.item3 | Buttons.item4

/** The curse stops the nearest hunter in reach, who is safe for a while after. */
const curseReach = 1500
const curseSeconds = 4
const safeSeconds = 5

type Cooldown = 'smoke' | 'bomb' | 'hook' | 'pillow' | 'grenade'

/** Side is the hero one side plays and what they may do. */
interface Side {
  readonly hero: string
  /**
   * uses are the ability slots left open, 0 to 3, with the setting that holds
   * the cooldown, or undefined for the game's own. Other keys are blocked.
   * Whatever a hero does without those keys stays, such as entering tunnels.
   */
  readonly uses: ReadonlyMap<number, Cooldown | undefined>
  readonly text: string
}

interface Pair {
  readonly names: readonly string[]
  readonly title: string
  readonly hider: Side
  readonly hunter: Side
  /** pulls is the hunter's slot that catches nobody. */
  readonly pulls?: number
  /**
   * cloak is the hider's slot whose key makes them invisible. The ability in
   * it stays locked, so the key does nothing else.
   */
  readonly cloak?: number
  /** small makes the hiders as small as settings.size. */
  readonly small: boolean
}

const pairs: readonly [Pair, Pair] = [
  {
    names: ['рем', 'rem'],
    title: 'Rem против Rat King',
    hider: {
      hero: 'hero_familiar',
      uses: new Map([[0, 'pillow']]),
      text: '1 подушка, 2 инвиз на 5 секунд, Z курса: наведись на ищущего вблизи и кликни, он замрёт. Лезь в туннели',
    },
    hunter: {
      hero: 'hero_ratking',
      uses: new Map([[0, 'grenade']]),
      text: 'Удар и граната ловят сразу. Присядь у решётки, чтобы залезть в туннель',
    },
    cloak: 1,
    small: false,
  },
  {
    names: ['хейз', 'haze'],
    title: 'Haze против Bebop',
    hider: {
      hero: 'hero_haze',
      uses: new Map([[1, 'smoke']]),
      text: 'Дым даёт инвиз. Z курса: наведись на ищущего вблизи и кликни, он замрёт',
    },
    hunter: {
      hero: 'hero_bebop',
      uses: new Map<number, Cooldown | undefined>([
        [0, undefined],
        [1, 'bomb'],
        [2, 'hook'],
      ]),
      text: 'Кулак, апперкот и бомба ловят сразу, крюк только тянет',
    },
    pulls: 2,
    small: true,
  },
]

/** nextPair is the pair of the next round, the first unless the host asks. */
let nextPair: Pair = pairs[0]

/** choosePair sets the next round's heroes by name, and says which. */
export function choosePair(name: string): string | undefined {
  const pair = pairs.find(({ names }) => names.includes(name))
  if (pair === undefined) return undefined
  nextPair = pair
  return `В следующем раунде ${pair.title}.`
}

const slotButtons = [
  Buttons.ability1,
  Buttons.ability2,
  Buttons.ability3,
  Buttons.ultimate,
]

/** keyOfSlot is the button of an ability slot, or none without a slot. */
function keyOfSlot(slot: number | undefined): bigint {
  return (slot === undefined ? undefined : slotButtons[slot]) ?? 0n
}

/** cloakKeys are the keys that make a hider invisible: every closed one. */
function cloakKeys({ cloak, hider }: Pair): bigint {
  if (cloak === undefined) return 0n
  return slotButtons.reduce(
    (all, button, slot) => (hider.uses.has(slot) ? all : all | button),
    0n,
  )
}

/** blockedFor is every ability and item key a side may not press. */
function blockedFor({ uses }: Side): bigint {
  return slotButtons.reduce(
    (all, button, slot) => (uses.has(slot) ? all : all | button),
    itemKeys | Buttons.parry,
  )
}

/** Team numbers: the hunters are one side, so a punch finds an enemy. */
const hiderTeam = 2
const hunterTeam = 3

const hunterStates = [
  'MODIFIER_STATE_SHOOTING_DISABLED',
  'MODIFIER_STATE_ITEMS_DISABLED',
  'MODIFIER_STATE_INFINITE_STAMINA',
]
const hiderStates = [
  'MODIFIER_STATE_SHOOTING_DISABLED',
  'MODIFIER_STATE_MELEE_DISABLED',
]
/** cloakedStates hide a hero's model, health bar and minimap icon. */
const cloakedStates = [
  'MODIFIER_STATE_DO_NOT_DRAW_MODEL',
  'MODIFIER_STATE_UNIT_STATUS_HIDDEN',
  'MODIFIER_STATE_INVISIBLE_ON_MINIMAP',
]
interface Hunter {
  readonly key: string
  readonly player: Player
  readonly home: Home
  caught: number
  /** hook is the hook's entity, whose damage catches nobody. */
  hook: number | undefined
  /** frozen and safe are the seconds left of a curse and of the rest after. */
  frozen: number
  safe: number
  /** hurry is the seconds until the speed is given again. */
  hurry: number
  /** placed and lost are as for a hider. */
  placed: boolean
  lost: number
}

interface Hider {
  readonly key: string
  readonly name: string
  readonly player: Player
  readonly home: Home
  cursed: boolean
  /** placed is true once the hero stood at the round's start. */
  placed: boolean
  /** lost is the seconds the player has been without a living hero. */
  lost: number
  /** armed is true for a hider who holds the Curse item. */
  armed: boolean
  /** cloaked is the seconds of invisibility left, and rest the cooldown. */
  cloaked: number
  rest: number
  /** out is the seconds since the hider was caught, or undefined before. */
  out: number | undefined
  /** parked is true once a caught hider stands at the base again. */
  parked: boolean
  /** flying is 1 with the free camera, and below 0 the seconds until it. */
  flying: number
  /** blocked are the buttons withheld from the hider now. */
  blocked: bigint
}

/** Home is the hero and team a player had before the round. */
interface Home {
  readonly hero: number
  readonly team: number
}

interface Round {
  readonly pair: Pair
  phase: 'move' | 'hide' | 'seek'
  left: number
  /** shown is the seconds until the panels are brought up to date. */
  shown: number
  /** noise is the seconds until the hiders make a sound. */
  noise: number
  hunters: Hunter[]
  hiders: Hider[]
  /** hits are the hiders struck since the last frame, with the hunter. */
  hits: { hider: Hider; hunter: Hunter }[]
  /** waited is the seconds spent waiting for heroes, and asked the calls. */
  waited: number
  asked: number
}

let round: Round | undefined

/** used is true once a round cleared this map of its guardians. */
let used = false

/** hunted holds who has hunted, so the next round takes others. */
const hunted = new Set<string>()

/** restore is what is left to put back after a round, by seconds to wait. */
let restore: { wait: number; run: () => void } | undefined

export function hiding(): boolean {
  return round !== undefined
}

/** mapUsed says whether the next match needs the map loaded again. */
export function mapUsed(): boolean {
  return used
}

function everyone(text: string): void {
  for (const { player, bot } of players()) {
    if (!bot) player.chat(text)
  }
}

function announce(player: Player, title: string, text: string): void {
  if (players().some((who) => who.player.slot === player.slot && !who.bot)) {
    player.announce(title, text)
  }
}

function clock(seconds: number): string {
  const whole = Math.max(0, Math.ceil(seconds))
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

function shuffled<T>(list: readonly T[]): T[] {
  return list
    .map((item) => ({ item, luck: Math.random() }))
    .sort((a, b) => a.luck - b.luck)
    .map(({ item }) => item)
}

function homeOf(player: Player): Home {
  const pawn = player.pawn()
  return { hero: pawn?.hero ?? 0, team: pawn?.team ?? 0 }
}

/** teamTries is how often a refused side is asked for again. */
const teamTries = 4

/**
 * sureSeconds is how long after the warning about people without a hero a
 * second press starts the round without them.
 */
const sureSeconds = 30

/** warned is when the last such warning was given. */
let warned = -Infinity

/** late holds the slots of those who came in the middle of the round. */
const late = new Set<number>()

/** lateWait is the seconds until the next look for them. */
let lateWait = 0

/** flySeconds is how long a hero stands again before the camera leaves it. */
const flySeconds = 2

/** flyHeight is how far over the middle the free camera starts. */
const flyHeight = 1500

/** caughtSeconds is how long a caught hider lies dead. */
const caughtSeconds = 5

/** heroSeconds is the longest wait for everyone's new hero to appear. */
const heroSeconds = 12

/** pickHunters takes people who have not hunted yet, and bots only at need. */
function pickHunters(list: readonly Connection[], count: number): Connection[] {
  const fresh = (who: Connection) => !hunted.has(keyOf(who))
  if (!list.some((who) => !who.bot && fresh(who))) hunted.clear()
  const rank = (who: Connection) => (who.bot ? 2 : fresh(who) ? 0 : 1)
  return shuffled(list)
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, count)
}

/**
 * startHide starts a round, or says why it cannot. The role puts the host on
 * one side; without it chance decides.
 */
export function startHide(
  host: Player | undefined,
  role?: 'hunter' | 'hider',
): string | undefined {
  if (round !== undefined) return 'Прятки уже идут.'
  if (restore !== undefined) return 'Подожди пару секунд, возвращаю героев.'
  if (!gateClosed()) return 'Матч уже идёт. Сначала новый матч (/new), потом прятки.'
  const spot = survey() ? starSpot() : undefined
  if (spot === undefined) {
    return 'Не нашла центр карты. Встань в центре и напиши /center.'
  }
  const list = players().filter((who) => {
    const pawn = who.player.pawn()
    return !who.away && pawn !== undefined && pawn.hero !== 0 && pawn.health > 0
  })
  const slow = players().filter(
    (who) => !who.bot && !who.away && !list.includes(who),
  )
  if (list.length >= 2 && slow.length > 0 && Date.now() - warned > sureSeconds * 1000) {
    warned = Date.now()
    return `Ещё без героя: ${slow.map(({ name }) => name).join(', ')}. Подожди их или нажми ещё раз, тогда начнём без них.`
  }
  if (list.length < 2) return 'Нужно хотя бы два игрока. Для пробы можно добавить ботов.'

  // Bots cannot take the hunters' hero or side, so they hide if anyone else
  // can hunt, and one person hides with them.
  const people = list.filter((who) => !who.bot).length
  const count = Math.max(
    1,
    Math.min(settings.hunters, (people > 0 ? people : list.length) - 1),
  )
  const me = list.find((who) => who.player.slot === host?.slot)
  const others = list.filter((who) => role === undefined || who !== me)
  let chosen = pickHunters(others, count)
  if (role === 'hunter' && me !== undefined) {
    chosen = [me, ...chosen.slice(0, count - 1)]
  }
  for (const who of chosen) hunted.add(keyOf(who))

  warned = -Infinity
  late.clear()
  lateWait = 0
  round = {
    pair: nextPair,
    phase: 'move',
    left: heroSeconds,
    shown: 0,
    noise: settings.noise,
    hunters: chosen.map((who) => ({
      key: keyOf(who),
      player: who.player,
      home: homeOf(who.player),
      caught: 0,
      hook: undefined,
      frozen: 0,
      safe: 0,
      hurry: 0,
      placed: false,
      lost: 0,
    })),
    hiders: list
      .filter((who) => !chosen.includes(who))
      .map((who) => ({
        key: keyOf(who),
        name: who.name,
        player: who.player,
        home: homeOf(who.player),
        cursed: false,
        armed: false,
        placed: false,
        lost: 0,
        cloaked: 0,
        rest: 0,
        out: undefined,
        parked: false,
        flying: 0,
        blocked: 0n,
      })),
    hits: [],
    waited: 0,
    asked: 0,
  }
  nextPair = pairs[0]
  used = true
  everyone(`Прятки: ${round.pair.title}. Раздаю героев.`)
  setGateNews(false)
  clearMap()
  watchInput(Buttons.reload | cloakKeys(round.pair))
  set('citadel_allow_duplicate_heroes', true)

  // The hunters ride the ziplines from their base. Without creeps no lane
  // moves on, so every node is theirs, which also keeps the hiders off.
  const lines = runCommand('citadel_zipline_capture_all', `${hunterTeam}`)
  log('ziplines for the hunters:', lines ? 'ok' : 'refused')

  askForHeroes(round)
  log(`hide and seek: ${round.hunters.length} hunt, ${round.hiders.length} hide`)
  return undefined
}

function facing(player: Player) {
  return player.pawn()?.eyeAngles ?? { pitch: 0, yaw: 0, roll: 0 }
}

function heroId(name: string): number | undefined {
  return heroes.find((hero) => hero.name === name)?.id
}

/** sides lists everyone with the hero and the team the round gives them. */
function sides(now: Round) {
  return [
    ...now.hunters.map(({ player }) => ({
      player,
      hero: now.pair.hunter.hero,
      team: hunterTeam,
    })),
    ...now.hiders.map(({ player }) => ({
      player,
      hero: now.pair.hider.hero,
      team: hiderTeam,
    })),
  ]
}

/** ready tells whether a player lives as the hero the round gave them. */
function ready(player: Player, hero: string): boolean {
  const pawn = player.pawn()
  return pawn !== undefined && pawn.health > 0 && pawn.hero === heroId(hero)
}

/**
 * askForHeroes gives everyone who lacks it their hero, who appears at the
 * team's own base. The game may refuse a side a seventh hero. Then the player
 * gets the hero on their old side, and moves over with it. A bot keeps its
 * own hero, and only moves.
 */
function askForHeroes(now: Round): void {
  now.asked++
  const bots = botSlots()
  for (const { player, hero, team } of sides(now)) {
    const pawn = player.pawn()
    if (ready(player, hero) || (bots.has(player.slot) && standing(player))) {
      if (pawn?.team !== team) moveOver(player, team)
      continue
    }
    if (bots.has(player.slot)) {
      player.respawn()
      continue
    }
    const old = pawn?.team
    const wanted = now.asked > 1 && (old === 2 || old === 3) ? old : team
    player.selectHero(hero, wanted)
  }
}

function botSlots(): Set<number> {
  return new Set(
    players().flatMap((who) => (who.bot ? [who.player.slot] : [])),
  )
}

/** moveOver changes a hero's side, away from the bases, whose guards shoot. */
function moveOver(player: Player, team: number): void {
  const spot = nearStar(player.slot)
  if (spot !== undefined) player.teleport(spot, facing(player))
  if (!player.changeTeam(team)) log(`slot ${player.slot} stays on their side`)
}

/** tickHeroes waits for the heroes, and reports when the round may begin. */
function tickHeroes(now: Round, dt: number): boolean {
  now.waited += dt
  const bots = botSlots()
  const missing = sides(now).filter(
    ({ player, hero, team }) =>
      !bots.has(player.slot) &&
      (!ready(player, hero) ||
        (now.asked <= teamTries && player.pawn()?.team !== team)),
  )
  if (missing.length === 0) return true
  if (now.waited >= 1.5) {
    now.waited = 0
    askForHeroes(now)
  }
  return false
}

/** prepare opens the abilities a side may use and closes the others. */
function prepare(player: Player, { uses }: Side): void {
  for (const { name, slot } of player.abilities()) {
    if (slot < 0 || slot > 3) continue
    const setting = uses.get(slot)
    player.setAbility({
      ability: name,
      upgrades: uses.has(slot) ? 1 : 0,
      ...(setting !== undefined && { cooldown: settings[setting] }),
    })
  }
}

/** hunterBase is where the hunters' side spawns; each turn is another spot. */
function hunterBase(turn = 0): Vector | undefined {
  const spawns = findEntities('info_team_spawn').filter(
    (entity) =>
      readField(entity, 'CBaseEntity', 'm_iTeamNum', 'uint8') === hunterTeam,
  )
  const spawn = spawns[turn % spawns.length]
  return spawn === undefined ? undefined : entityPosition(spawn)?.position
}

/** atBase is how far from a spawn a hunter may stand and still be home. */
const atBase = 2000

/**
 * bringHome takes a hunter to the base. A new hero appears there by itself,
 * but whoever had the right hero and side already stays where they stood.
 */
function bringHome(player: Player, turn: number): void {
  const base = hunterBase(turn)
  const at = player.pawn()?.position
  if (base === undefined || at === undefined) return
  if (Math.hypot(at.x - base.x, at.y - base.y) <= atBase) return
  log(`hunter ${turn + 1} was not at the base`)
  player.teleport({ ...base, z: base.z + 10 }, facing(player))
}

/** standing tells whether a player has a living hero now. */
function standing(player: Player): boolean {
  return (player.pawn()?.health ?? 0) > 0
}

/** placeHunter readies a hunter at the base, who waits there. */
function placeHunter(now: Round, hunter: Hunter, turn: number): void {
  const { player } = hunter
  const { hunter: side, pulls } = now.pair
  if (!standing(player)) return
  hunter.placed = true
  prepare(player, side)
  bringHome(player, turn)
  hunter.hook = player.abilities().find(({ slot }) => slot === pulls)?.entity
  player.blockInput(blockedFor(side))
  player.freeze(now.phase === 'hide')
  announce(player, 'Ты ищешь', side.text)
}

/** placeHider readies a hider in the middle. */
function placeHider(now: Round, hider: Hider, turn: number): void {
  const { player } = hider
  const spot = nearStar(turn) ?? starSpot()
  if (!standing(player) || spot === undefined) return
  hider.placed = true
  hider.blocked = 0n
  prepare(player, now.pair.hider)
  hider.armed = player.giveItem(curseItem)
  player.teleport(spot, facing(player))
  announce(player, 'Прячься!', now.pair.hider.text)
}

/** lateSeconds is how long into the search a missing hero may still come. */
const lateSeconds = 20

/**
 * awaitHero asks for the hero of a player who has none yet, every second and
 * a half. A hero can load slowly, and that must not put anyone out.
 */
function awaitHero(
  { player, lost }: Hunter | Hider,
  hero: string,
  team: number,
  dt: number,
): void {
  if (Math.floor(lost / 1.5) === Math.floor((lost - dt) / 1.5)) return
  const own = botSlots().has(player.slot) || player.pawn()?.hero === heroId(hero)
  if (own) player.respawn()
  else player.selectHero(hero, team)
}

/** beginHiding puts everyone in place once the heroes are there. */
function beginHiding(now: Round): void {
  now.phase = 'hide'
  now.left = settings.hideSeconds
  setRespawnDelay(caughtSeconds)
  const off = sides(now).filter(({ player, team }) => player.pawn()?.team !== team)
  const strange = sides(now).filter(({ player, hero }) => !ready(player, hero))

  // Should the game refuse a side of more than six, everyone is an enemy.
  if (off.length > 0) setFreeForAll(true)
  log(`hide and seek begins: ${off.length} on the wrong team, ${strange.length} without the hero`)
  now.hunters.forEach((hunter, turn) => placeHunter(now, hunter, turn))
  now.hiders.forEach((hider, turn) => placeHider(now, hider, turn))
  log(`hide and seek, hiding: ${now.hiders.map(({ name }) => name).join(', ')}`)
  const names = (player: Player | undefined) =>
    player?.abilities().filter(({ slot }) => slot >= 0 && slot < 4).map(({ name }) => name).join(' ')
  log(`${now.hiders.filter(({ armed }) => armed).length} hiders hold the Curse`)
  log('hunter abilities:', names(now.hunters[0]?.player))
  log('hider abilities:', names(now.hiders[0]?.player))
}

function beginSeeking(now: Round): void {
  now.phase = 'seek'
  now.left = settings.seekSeconds
  now.noise = settings.noise
  for (const { player } of now.hunters) player.freeze(false)
  log('hide and seek: the hunters are out')
  everyone('Ищущие выехали с базы!')
}

/** alive are the hiders nobody has caught yet. */
function alive(now: Round): Hider[] {
  return now.hiders.filter(({ out }) => out === undefined)
}

/** catchHider puts one hider out, by a hunter or by their own death. */
function catchHider(now: Round, hider: Hider, by: Hunter | undefined): void {
  if (hider.out !== undefined) return
  hider.out = 0
  if (by !== undefined) by.caught++
  hidePanel(hider.player.slot)
  const pawn = hider.player.pawn()
  if (pawn !== undefined) {
    doom(pawn.entity)
    hider.player.kill()
  }
  const hunter = players().find((who) => who.player.slot === by?.player.slot)
  const how = hunter === undefined ? 'погибает сам' : `ищет ${hunter.name}`
  log(`caught: ${hider.name}, ${hunter?.name ?? 'died'}`)
  everyone(`Попался: ${hider.name} (${how}). Прячутся ещё: ${alive(now).length}.`)
  announce(hider.player, 'Тебя поймали', settings.fly === 1
      ? 'Оживёшь на базе, потом смотри сверху: WASD и мышь'
      : 'Ты оживёшь на базе и подождёшь там конца раунда')
}

onMelee(({ attackerPlayer, hits }) => {
  if (round?.phase !== 'seek') return
  const hunter = round.hunters.find(
    ({ player }) => player.slot === attackerPlayer.slot,
  )
  if (hunter === undefined) return
  for (const hider of alive(round)) {
    const pawn = hider.player.pawn()
    if (pawn !== undefined && hits.includes(pawn.entity)) {
      catchHider(round, hider, hunter)
    }
  }
})

function isHook(entity: number): boolean {
  const found = entity === 0 ? undefined : entityClass(entity)
  return /hook/i.test(`${found?.className} ${found?.designerName}`)
}

// Whatever a hunter hits a hider with catches them, but not the hook. The
// catch waits for the next frame, because it kills and this runs inside a hit.
watchHits((hit: DamageEvent) => {
  if (round?.phase !== 'seek') return
  const hunter = round.hunters.find(
    ({ player }) => player.pawn()?.entity === hit.attacker,
  )
  if (hunter === undefined) return
  if (hit.ability !== 0 && hit.ability === hunter.hook) return
  if (isHook(hit.inflictor)) return
  const hider = alive(round).find(
    ({ player }) => player.pawn()?.entity === hit.victim,
  )
  if (hider !== undefined) round.hits.push({ hider, hunter })
})

onInput((player, pressed) => {
  if ((pressed & Buttons.reload) !== 0n) curse(player)
  if (round !== undefined && (pressed & cloakKeys(round.pair)) !== 0n) {
    cloak(player)
  }
})

/** cloak makes a hider invisible for a while. */
export function cloak(player: Player): void {
  const now = round
  if (now === undefined || now.pair.cloak === undefined) return
  const hider = alive(now).find((each) => each.player.slot === player.slot)
  if (hider === undefined) return
  log(`${hider.name} asks for the cloak: ${now.phase}, rest ${Math.ceil(hider.rest)}`)
  if (now.phase !== 'seek') {
    player.chat('Инвиз заработает, когда ищущие выедут с базы.')
    return
  }
  // Lock the ability on this key again, should the player have learned it.
  prepare(player, now.pair.hider)
  if (hider.rest > 0) return
  hider.cloaked = settings.cloakSeconds
  hider.rest = settings.cloak
}

/** canCurse says whether a hider may use the Curse item now. */
function canCurse(now: Round, { armed, cursed }: Hider): boolean {
  return now.phase === 'seek' && armed && !cursed
}

onAbilityCast(({ player, name, target }) => {
  const now = round
  if (now === undefined || name !== curseItem) return
  const hider = alive(now).find((each) => each.player.slot === player.slot)
  if (hider === undefined || !canCurse(now, hider)) return
  const hunter = now.hunters.find((each) => each.player.pawn()?.entity === target)
  log(`${hider.name} casts the Curse on ${hunter === undefined ? target : 'a hunter'}`)
  const hit = hunter ?? nearestHunter(now, player)
  if (hit === undefined) hider.cursed = true
  else stopHunter(hider, hit)
})

/** curse is what R does: it stops the nearest hunter, once a round. */
export function curse(player: Player): void {
  if (round?.phase !== 'seek') return
  const hider = alive(round).find((each) => each.player.slot === player.slot)
  if (hider !== undefined) log(`${hider.name} asks for the curse`)
  if (hider === undefined || hider.cursed) return
  if (hider.armed) {
    player.chat('Курса теперь предмет: нажми Z, наведись на ищущего вблизи и кликни.')
    return
  }
  const best = nearestHunter(round, player)
  if (best === undefined) player.chat('Рядом нет ищущего, курса осталась у тебя.')
  else stopHunter(hider, best)
}

/** nearestHunter is the closest one in reach whom a curse may stop. */
function nearestHunter(now: Round, player: Player): Hunter | undefined {
  const from = player.pawn()?.position
  if (from === undefined) return undefined
  let best: Hunter | undefined
  let nearest = curseReach
  for (const hunter of now.hunters) {
    const at = hunter.player.pawn()?.position
    if (at === undefined || hunter.frozen > 0 || hunter.safe > 0) continue
    const far = Math.hypot(at.x - from.x, at.y - from.y, at.z - from.z)
    if (far <= nearest) {
      nearest = far
      best = hunter
    }
  }
  return best
}

/** stopHunter spends a hider's curse and freezes the hunter. */
function stopHunter(hider: Hider, best: Hunter): void {
  hider.cursed = true
  best.frozen = curseSeconds
  best.player.freeze(true)
  announce(best.player, 'Курса!', 'Ты стоишь 4 секунды')
  announce(hider.player, 'Курса сработала', 'Беги!')
}

/** tickHide moves the round on by dt seconds. */
export function tickHide(dt: number): void {
  if (restore !== undefined) {
    restore.wait -= dt
    if (restore.wait <= 0) {
      const { run } = restore
      restore = undefined
      run()
    }
    return
  }
  if (round === undefined) return
  const now = round
  const spot = starSpot()
  if (spot === undefined) return

  // Whoever left the server is out of the round, and so is a lost hero.
  const here = new Set(
    players().flatMap((who) => (who.away ? [] : `${who.player.slot} ${keyOf(who)}`)),
  )
  const present = (each: Hunter | Hider) =>
    here.has(`${each.player.slot} ${each.key}`)
  now.hunters = now.hunters.filter(present)
  now.hiders = now.hiders.filter(present)

  now.left -= dt
  if (now.left <= 0) {
    if (now.phase === 'move') beginHiding(now)
    else if (now.phase === 'hide') beginSeeking(now)
    else {
      finish(now)
      return
    }
  }
  if (now.phase === 'move') {
    if (tickHeroes(now, dt)) beginHiding(now)
    return
  }
  for (const { hider, hunter } of now.hits.splice(0)) {
    catchHider(now, hider, hunter)
  }
  if (now.hunters.length === 0) {
    finish(now)
    return
  }

  for (const hunter of now.hunters) tickHunter(now, hunter, dt)
  for (const hider of now.hiders) tickHider(now, hider, dt)
  if (alive(now).length === 0) {
    finish(now)
    return
  }
  makeNoise(now, dt)
  holdLate(now, dt)
  holdStates(now)
  now.shown -= dt
  if (now.shown <= 0) {
    now.shown = 0.25
    showPanels(now)
  }
  // The game's own clock over everyone's screen counts the phase down.
  holdMatchClock(Math.max(0, Math.ceil(now.left)))
}

/** makeNoise lets every hider's hero make a sound that the hunters can hear. */
function makeNoise(now: Round, dt: number): void {
  if (now.phase !== 'seek') return
  now.noise -= dt
  if (now.noise > 0) return
  now.noise += settings.noise
  const loud: string[] = []
  for (const { player } of alive(now)) {
    const pawn = player.pawn()
    if (pawn === undefined) continue
    for (const sounds of [phrases, toys]) {
      const [sound] = shuffled(sounds)
      if (sound === undefined) continue
      emitSound(pawn.entity, sound, { volume: noiseVolume })
      loud.push(sound)
    }
  }
  log('the hiders make a noise:', loud.join(' '))
  everyone('Прячущиеся подали голос! Слушайте.')
}

function tickHunter(now: Round, hunter: Hunter, dt: number): void {
  if (!standing(hunter.player)) {
    hunter.placed = false
    hunter.lost += dt
    awaitHero(hunter, now.pair.hunter.hero, hunterTeam, dt)
    return
  }
  if (!hunter.placed) {
    hunter.lost = 0
    placeHunter(now, hunter, now.hunters.indexOf(hunter))
  }
  if (now.phase !== 'seek') return
  hunter.hurry -= dt
  if (hunter.hurry <= 0) {
    hunter.hurry = 1
    for (const each of speeds[settings.speed] ?? []) {
      hunter.player.giveModifier(each, fastSeconds)
    }
  }
  hunter.safe = Math.max(0, hunter.safe - dt)
  if (hunter.frozen <= 0) return
  hunter.frozen -= dt
  if (hunter.frozen > 0) return
  hunter.player.freeze(false)
  hunter.safe = safeSeconds
}

function tickHider(now: Round, hider: Hider, dt: number): void {
  if (hider.out !== undefined) {
    hider.out += dt
    tickCaught(hider, dt)
    return
  }
  if (!hider.placed) {
    hider.lost += dt
    placeHider(now, hider, now.hiders.indexOf(hider))
    if (hider.placed) hider.lost = 0
    else if (now.phase === 'seek' && now.left < settings.seekSeconds - lateSeconds) {
      catchHider(now, hider, undefined)
    } else awaitHero(hider, now.pair.hider.hero, hiderTeam, dt)
    return
  }
  hider.cloaked = Math.max(0, hider.cloaked - dt)
  hider.rest = Math.max(0, hider.rest - dt)
  const pawn = hider.player.pawn()
  if (pawn === undefined || pawn.health <= 0) {
    // While everyone hides nobody can lose, and a hero may blink for a moment.
    hider.lost += dt
    if (now.phase === 'hide') hider.placed = false
    else if (pawn !== undefined || hider.lost > 2) {
      catchHider(now, hider, undefined)
    }
    return
  }
  hider.lost = 0
  // A hero who appears anew comes back at full size.
  if (now.pair.small && settings.size !== 100) resize(pawn.entity, settings.size / 100)
  blockHider(now, hider)
}

/** blockHider keeps the keys closed that the round gives no use. */
function blockHider(now: Round, hider: Hider): void {
  const open =
    keyOfSlot(now.pair.cloak) | (canCurse(now, hider) ? itemKeys : 0n)
  const buttons = blockedFor(now.pair.hider) & ~open
  if (hider.blocked === buttons) return
  if (hider.player.blockInput(buttons)) hider.blocked = buttons
}

/**
 * tickCaught lets a caught hider come back the game's own way, and holds them
 * still at their base until the round is over. Holding them dead with their
 * camera on a hunter made their game crash.
 */
function tickCaught(hider: Hider, dt: number): void {
  const { player } = hider
  const out = hider.out ?? 0
  const pawn = player.pawn()
  if (pawn !== undefined && pawn.health > 0) {
    // A second of grace for the kill to land.
    if (hider.parked || out < 1) {
      if (hider.parked) fly(hider, dt)
      return
    }
    hider.parked = true
    undoom(pawn.entity)
    player.freeze(true)
    hider.flying = -flySeconds
    log(`slot ${player.slot} waits at the base`)
    return
  }
  if (hider.flying > 0) player.unwatch()
  hider.flying = 0
  hider.parked = false
  if (out < caughtSeconds + 3) return
  // The game did not bring them back by itself, so ask now and then.
  if (Math.floor(out / 3) !== Math.floor((out - dt) / 3)) player.respawn()
}

/**
 * fly gives a caught hider the free camera over the middle, once, a little
 * after their hero stands again. The hero stays alive and still at the base,
 * so the game never brings back a hero whose player looks elsewhere.
 */
function fly(hider: Hider, dt: number): void {
  if (hider.flying >= 0) return
  hider.flying += dt
  if (hider.flying < 0) return
  hider.flying = 0
  const spot = starSpot()
  if (settings.fly === 0 || spot === undefined) return
  const above = { ...spot, z: spot.z + flyHeight }
  const taken = hider.player.freeCamera(above, { pitch: 60, yaw: 90, roll: 0 })
  if (taken) hider.flying = 1
  log(`slot ${hider.player.slot} flies the camera:`, taken ? 'ok' : 'refused')
}

/**
 * holdLate keeps those who are not in the round still where they appeared.
 * Someone who lost the server and got another slot is one of them too.
 */
function holdLate(now: Round, dt: number): void {
  lateWait -= dt
  if (now.phase === 'move' || lateWait > 0) return
  lateWait = 1
  const playing = [...now.hunters, ...now.hiders]
  for (const who of players()) {
    const { player } = who
    if (who.bot || who.away || !standing(player)) continue
    if (playing.some((each) => each.player.slot === player.slot && each.key === keyOf(who))) {
      continue
    }
    player.freeze(true)
    if (late.has(player.slot)) continue
    late.add(player.slot)
    player.announce('Раунд уже идёт', 'Подожди на базе, в следующем ты играешь')
    log(`slot ${player.slot} came late and waits`)
  }
}

function releaseLate(): void {
  for (const { player } of players()) {
    if (late.has(player.slot)) player.freeze(false)
  }
  late.clear()
}

function holdStates(now: Round): void {
  const states = new Map<number, readonly string[]>()
  for (const { player } of now.hunters) {
    const pawn = player.pawn()
    if (pawn !== undefined) states.set(pawn.entity, hunterStates)
  }
  for (const hider of alive(now)) {
    const { player, cloaked } = hider
    const pawn = player.pawn()
    if (pawn === undefined) continue
    const extra = cloaked > 0 ? cloakedStates : []
    const items = canCurse(now, hider) ? [] : ['MODIFIER_STATE_ITEMS_DISABLED']
    states.set(pawn.entity, [...hiderStates, ...items, ...extra])
  }
  want('hide', states)
}

function showPanels(now: Round): void {
  const seeking = now.phase === 'seek'
  const time = clock(now.left)
  const hidden = alive(now).length
  const noise = now.noise + 1 < now.left ? `Звук через ${clock(now.noise)}\n` : ''
  for (const who of players()) {
    if (who.bot) continue
    const { slot } = who.player
    const hunter = now.hunters.find(({ player }) => player.slot === slot)
    const hider = alive(now).find(({ player }) => player.slot === slot)
    if (hunter !== undefined) {
      const cursed =
        hunter.frozen > 0 ? `КУРСА: ${Math.ceil(hunter.frozen)}\n` : ''
      showPanel(
        who,
        !seeking
          ? `ТЫ ИЩЕШЬ\nСтарт через ${time}`
          : `${cursed}ИЩИ: ${time}\n${noise}Прячутся: ${hidden}\nПоймано тобой: ${hunter.caught}`,
        panelSize,
      )
    } else if (hider !== undefined) {
      showPanel(
        who,
        !seeking
          ? `ПРЯЧЬСЯ: ${time}\nПотом 2: инвиз, ${curseKey(hider)}: курса`
          : `ПРОДЕРЖИСЬ: ${time}\n${noise}${cloakLine(now, hider)}${curseKey(hider)}: курса ${hider.cursed ? 'потрачена' : hider.armed ? 'готова, потом клик' : 'готова'}`,
        panelSize,
      )
    }
  }
}

/** curseKey is the key the curse is on, the first item's by default. */
function curseKey({ armed }: Hider): string {
  return armed ? 'Z' : 'R'
}

function cloakLine({ pair }: Round, { cloaked, rest }: Hider): string {
  if (pair.cloak === undefined) return ''
  if (cloaked > 0) return `ТЫ НЕВИДИМКА: ${Math.ceil(cloaked)}\n`
  const key = pair.cloak + 1
  return rest > 0
    ? `${key}: инвиз через ${Math.ceil(rest)}\n`
    : `${key}: инвиз готов\n`
}

/** finish gives the points and ends the round. */
function finish(now: Round): void {
  const survivors = alive(now)
  const most = Math.max(0, ...now.hunters.map(({ caught }) => caught))
  const winners =
    survivors.length === 0
      ? now.hunters
      : [...survivors, ...now.hunters.filter(({ caught }) => caught > 0 && caught === most)]
  const names: string[] = []
  for (const { player } of winners) {
    const who = players().find((each) => each.player.slot === player.slot)
    if (who === undefined) continue
    names.push(who.name)
    if (!who.bot) addPoint(who)
  }
  const title =
    survivors.length === 0
      ? 'Поймали всех'
      : now.left <= 0
        ? `Время вышло. Не нашли: ${survivors.length}`
        : 'Ищущие вышли, раунд окончен'
  for (const { player, bot } of players()) {
    if (!bot) player.announce(title, `+1 очко: ${names.join(', ') || 'никому'}`)
  }
  log(`hide and seek over: ${title} ${Math.ceil(now.left)} s left, points: ${names.join(', ')}`)
  everyone(`${title}. +1 очко: ${names.join(', ') || 'никому'}.`)
  endHide()
}

/** endHide ends the round without points and brings everyone back. */
export function endHide(): void {
  if (round === undefined) return
  const { hunters, hiders } = round
  round = undefined
  releaseLate()
  want('hide', new Map())
  hidePanel()
  holdMatchClock(0)
  watchInput(0n)
  clearDoomed()
  restoreSizes()
  for (const { player } of [...hunters, ...hiders]) {
    player.freeze(false)
    player.blockInput(0n)
  }
  setFreeForAll(false)

  for (const { player, flying } of hiders) if (flying > 0) player.unwatch()

  // Everyone gets their own hero and team back; the caught ones too.
  setRespawnDelay()
  const all = [...hunters, ...hiders]
  for (const { player, armed } of hiders) if (armed) player.clearItems()
  const bots = botSlots()
  const giveBack = () => {
    for (const { player, home } of all) {
      const pawn = player.pawn()
      if (home.hero === 0 || (pawn?.hero === home.hero && pawn.team === home.team)) {
        continue
      }
      if (standing(player) && (pawn?.hero === home.hero || bots.has(player.slot))) {
        moveOver(player, home.team)
      } else if (bots.has(player.slot)) player.respawn()
      else if (
        player.selectHero(home.hero, home.team) === undefined &&
        (pawn?.team === 2 || pawn?.team === 3)
      ) {
        // The side is full, so the next try moves the hero over.
        player.selectHero(home.hero, pawn.team)
      }
    }
  }
  giveBack()

  // A caught player can take a while to stand again, so ask a few times.
  let tries = 0
  const settle = () => {
    giveBack()
    const lying = all.filter(({ key, player, home }) => {
      const here = players().some(
        (who) => who.player.slot === player.slot && keyOf(who) === key,
      )
      const away = home.hero !== 0 && player.pawn()?.team !== home.team
      return here && (away || !standing(player))
    })
    for (const { player, home } of lying) {
      if (standing(player)) continue
      if (tries < 2 || !bots.has(player.slot)) player.respawn()
      else replaceBot(player, home)
    }
    if (lying.length > 0 && ++tries < 6) {
      restore = { wait: 2, run: settle }
      return
    }
    log(`after hide and seek: ${lying.length} of ${all.length} not back yet`)
    set('citadel_allow_duplicate_heroes', false)
    setGateNews(true)
  }
  restore = { wait: 4, run: settle }
}

/** replaceBot seats a new bot for one that the game will not revive. */
function replaceBot(player: Player, { hero: id, team }: Home): void {
  const name = players().find((who) => who.player.slot === player.slot)?.name
  const hero = heroes.find((each) => each.id === id)?.name
  if (name === undefined || hero === undefined) return
  player.removeBot()
  addBot({ name, team, hero })
}

/** resetHide forgets the round when a new map loads. */
export function resetHide(): void {
  if (round !== undefined || restore !== undefined) {
    watchInput(0n)
    setRespawnDelay()
    setFreeForAll(false)
    set('citadel_allow_duplicate_heroes', false)
    for (const { player } of players()) {
      player.freeze(false)
      player.blockInput(0n)
    }
  }
  round = undefined
  restore = undefined
  used = false
  setGateNews(true)
}

/**
 * fillWithBots adds bots, who stand still, to try a game alone. Each joins
 * the side with fewer heroes.
 */
export function fillWithBots(count: number): number {
  // New bots have no hero for a moment, so they are counted here.
  const sizes = new Map(
    [hiderTeam, hunterTeam].map((team) => [
      team,
      players().filter((who) => who.player.pawn()?.team === team).length,
    ]),
  )
  let added = 0
  for (const { name: hero } of shuffled(heroes)) {
    if (added >= count) break
    const name = `Бот ${players().filter((who) => who.bot).length + 1}`
    const [team, size] = [...sizes].sort((a, b) => a[1] - b[1])[0] ?? [hiderTeam, 0]
    if (addBot({ name, team, hero }) === undefined) continue
    sizes.set(team, size + 1)
    added++
  }
  return added
}

export function dropBots(): void {
  for (const { player, bot } of [...players()]) {
    if (bot) player.removeBot()
  }
}
