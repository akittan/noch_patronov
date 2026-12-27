// Проклятые подарки: a 6v6 match for the end of the evening. Both teams hunt
// one Star (star.ts), and the viewers' troubles (troubles.ts) hit everyone.
// Points won in the earlier games become starting bonuses, and every few
// minutes each player gets a random gift or piece of coal.
//
// The host types in the game's chat:
//   /points NAME N      set a player's points; without words, list everyone's
//   /go                 let the match begin, give the starting bonuses, start the gifts and the hunt
//   /go без             the same without the Star, gifts and bonuses: only troubles
//   /new                load the map again for the next match
//   /stop               stop the gifts, the hunt and a running trouble
//   /trouble NAME       start a trouble for everyone; without a name, list them
//   /time MINUTES       change the hunt's length
//   /zone RADIUS        change the size of the circle where the Star pays
//   /center             put the Star's waiting place where you stand
//   /every MINUTES      change the time between two hand-outs
//   /gift NAME [CARD]   give one player a random gift, or the card named
//   /curse NAME [CARD]  give one player random coal, or the card named
//   /host NAME          let another player use these commands
// Anyone may type /star to see who has the Star and the score.
import {
  command,
  onFrame,
  onPlayerLeave,
  onStart,
  onWorld,
  players,
  precache,
  type Connection,
  type Player,
} from 'modlock'
import { set } from 'modlock/console'

import { beaconResources } from './beacon'
import { cards, type Card } from './cards'
import { forget, tick } from './effects'
import { chooseSpot, forgetField, survey } from './field'
import { closeGate, openGate, tickGate } from './gate'
import { forgetHolds } from './holds'
import { hostSteamIds } from './hosts'
import { nextMatch, rememberMap, tickMatches } from './matches'
import { hidePanel } from './panel'
import {
  applyStats,
  grant,
  keyOf,
  maxPoints,
  newMatch,
  pointsOf,
  setPoints,
} from './points'
import {
  pauseStar,
  resetStar,
  setRound,
  setZone,
  starStatus,
  startStar,
  tickStar,
} from './star'
import { resetTroubles, startTrouble, stopTrouble, tickTrouble } from './troubles'
import { checkVotes, skipOldVote, tellMatch } from './votes'

/** interval is the seconds between two hand-outs. */
let interval = 300

/** goodShare is how often a player gets a gift instead of coal. */
const goodShare = 0.65

/**
 * playing is the kind of match that runs: the hunt for the Star, or a plain
 * one with nothing but the viewers' troubles. It is undefined while stopped.
 */
let playing: 'hunt' | 'plain' | undefined

/** started is true once /go gave the starting bonuses of this match. */
let started = false

/** nextRound is the game time of the next hand-out, or undefined while stopped. */
let nextRound: number | undefined
let warned = false

/** owed holds players who were dead at a hand-out and get theirs on respawn. */
const owed = new Set<string>()

const hosts = new Set<string>(hostSteamIds)
let now = 0
let lastTick = 0

/** lastFrame is the previous frame's game time, or undefined before one. */
let lastFrame: number | undefined

function everyone(text: string): void {
  for (const { player, bot } of players()) {
    if (!bot) player.chat(text)
  }
}

function alive(who: Connection): boolean {
  return (who.player.pawn()?.health ?? 0) > 0
}

/** pull gives the first card of a shuffled sack that works on the player. */
function pull(who: Connection, good: boolean): string | undefined {
  const sack = cards.filter((card) => card.good === good)
  while (sack.length > 0) {
    const [card] = sack.splice(Math.floor(Math.random() * sack.length), 1)
    const text = card && hand(who, card)
    if (text !== undefined) return text
  }
  return undefined
}

/** hand gives one card and shows it to the player. */
function hand(who: Connection, card: Card): string | undefined {
  const text = card.give(who.player)
  if (text === undefined) return undefined
  if (!who.bot) who.player.announce(card.title, text)
  return `${who.name}: ${card.title}. ${text}.`
}

function connectionOf(player: Player): Connection | undefined {
  return players().find((each) => each.player.slot === player.slot)
}

/**
 * hostCommand registers a command for the hosts: the accounts in hosts.ts and
 * whoever they named, or, while hosts.ts is empty, the mod's developers.
 */
function hostCommand(
  name: string,
  handler: (host: Player, args: string) => void,
): void {
  command(name, (player, args) => {
    const who = connectionOf(player)
    const allowed =
      who !== undefined &&
      (hosts.has(keyOf(who)) ||
        (hostSteamIds.length === 0 && who.roles.includes('developer')))
    if (allowed) handler(player, args)
    else player.chat('Эта команда только для ведущей.')
  })
}

/** find returns the one player whose name holds text, or tells the host. */
function find(host: Player, text: string): Connection | undefined {
  const wanted = text.trim().toLowerCase()
  const list = players()
  const exact = list.find((each) => each.name.toLowerCase() === wanted)
  const near = list.filter((each) => each.name.toLowerCase().includes(wanted))
  const found =
    wanted === '' ? undefined : (exact ?? (near.length === 1 ? near[0] : undefined))
  if (found === undefined) {
    host.chat(
      wanted !== '' && near.length > 1
        ? `Подходят несколько: ${near.map((each) => each.name).join(', ')}.`
        : 'Не нашла такого игрока. Хватит части ника.',
    )
  }
  return found
}

function handOut(host: Player, args: string, good: boolean): void {
  // A card's name may follow the player's, whose own name may hold spaces.
  const words = args.split(/\s+/).filter((word) => word !== '')
  const last = words.at(-1)?.toLowerCase()
  const card =
    words.length > 1 ? cards.find((each) => each.id === last) : undefined
  const who = find(
    host,
    (card === undefined ? words : words.slice(0, -1)).join(' '),
  )
  if (who === undefined) return
  const line = !alive(who)
    ? undefined
    : card === undefined
      ? pull(who, good)
      : hand(who, card)
  if (line === undefined) host.chat('Не получилось: герой мёртв или не выбран.')
  else everyone(line)
}

/** payOut gives the bonuses a player is owed and tells everyone. */
function payOut(who: Connection): void {
  const given = grant(who)
  if (given.length === 0) return
  applyStats()
  const text = given.join(', ')
  if (!who.bot) who.player.announce('Бонусы за очки', text)
  everyone(`${who.name}, очков ${pointsOf(who)}: ${text}.`)
}

hostCommand('gift', (host, args) => handOut(host, args, true))
hostCommand('curse', (host, args) => handOut(host, args, false))

function points(host: Player, args: string): void {
  if (args === '') {
    const list = players().filter((each) => !each.bot)
    host.chat(list.map((each) => `${each.name}: ${pointsOf(each)}`).join(', '))
    return
  }
  const match = /^(.*\S)\s+(\d+)$/.exec(args)
  const count = Number(match?.[2])
  if (match === null || count > maxPoints) {
    host.chat(`Напиши так: /points мята 4. Не больше ${maxPoints} очков.`)
    return
  }
  const who = find(host, match[1] ?? '')
  if (who === undefined) return
  setPoints(who, count)
  host.chat(`${who.name}: очков ${count}.`)
  if (started && playing !== 'plain') payOut(who)
}
hostCommand('points', points)
hostCommand('очки', points)

/** plainWords are what the host may type after /go for a plain match. */
const plainWords = ['без', 'plain']

hostCommand('go', (host, args) => {
  const word = args.trim().toLowerCase()
  if (word !== '' && !plainWords.includes(word)) {
    host.chat('Есть /go со Звездой и подарками и /go без, там только беды.')
    return
  }
  if (word !== '') {
    halt()
    openGate()
    playing = 'plain'
    everyone('Матч начался! Беды выбирают зрители в Discord.')
    return
  }
  openGate()
  playing = 'hunt'
  started = true
  nextRound = now + interval
  warned = false
  for (const who of players()) payOut(who)
  everyone(
    `Мешок открыт! Каждые ${interval / 60} мин каждому подарок или уголь.`,
  )
  if (!startStar()) {
    host.chat('Не нашла центр карты. Встань в центре, напиши /center и снова /go.')
  }
})

/** halt stops the gifts, the hunt and a running trouble. */
function halt(): void {
  playing = undefined
  nextRound = undefined
  owed.clear()
  pauseStar()
  stopTrouble()
}

hostCommand('stop', () => {
  const plain = playing === 'plain'
  halt()
  everyone(
    plain
      ? 'Пауза: бед пока не будет.'
      : 'Пауза: мешок закрыт, Звезда спрятана. Счёт сохранён.',
  )
})

hostCommand('new', (host) => {
  everyone('Загружаю новый матч, не выходите.')
  if (!nextMatch()) host.chat('Не получилось загрузить карту заново.')
})

function trouble(host: Player, args: string): void {
  const problem = startTrouble(args)
  if (problem !== undefined) host.chat(problem)
}
hostCommand('trouble', trouble)
hostCommand('беда', trouble)

hostCommand('time', (host, args) => {
  const minutes = Number(args)
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 60) {
    host.chat('Напиши число минут от 1 до 60, например: /time 20')
    return
  }
  setRound(minutes)
  everyone(`Охота за Звездой длится ${minutes} мин.`)
})

hostCommand('zone', (host, args) => {
  const radius = Number(args)
  if (!Number.isInteger(radius) || radius < 500 || radius > 6000) {
    host.chat('Напиши радиус круга от 500 до 6000, например: /zone 2500')
    return
  }
  setZone(radius)
  host.chat(`Радиус круга теперь ${radius}.`)
})

hostCommand('center', (host) => {
  const pawn = host.pawn()
  if (pawn === undefined) return
  chooseSpot(pawn.position)
  host.chat('Звезда теперь ждёт здесь, в следующих матчах тоже.')
})

command('star', (player) => {
  const who = connectionOf(player)
  if (who !== undefined) player.chat(starStatus(who))
})

hostCommand('every', (host, args) => {
  const minutes = Number(args)
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 30) {
    host.chat('Напиши число минут от 1 до 30, например: /every 3')
    return
  }
  // Count the running wait from its own start.
  if (nextRound !== undefined) {
    nextRound = Math.max(now, nextRound + minutes * 60 - interval)
    warned = false
  }
  interval = minutes * 60
  everyone(`Подарки и уголь теперь каждые ${minutes} мин.`)
})

hostCommand('host', (host, args) => {
  const who = find(host, args)
  if (who === undefined) return
  hosts.add(keyOf(who))
  host.chat(`${who.name} теперь тоже ведёт.`)
})

onStart(() => {
  precache({ resources: beaconResources })
})

onPlayerLeave(({ connection }) => {
  forget(connection.player)
  hidePanel(connection.player.slot)
})

// A new map is a new match. Points stay, and /go gives their bonuses again.
onWorld((map) => {
  rememberMap(map)
  // A guest who steps away on stream should not be thrown out of the match.
  set('citadel_afk_detection_enabled', false)
  closeGate()
  started = false
  playing = undefined
  nextRound = undefined
  owed.clear()
  lastTick = 0
  lastFrame = undefined
  newMatch()
  forgetHolds()
  forgetField()
  resetStar()
  resetTroubles()
  skipOldVote()
  forget()
  applyStats()
})

onFrame(({ timeSeconds }) => {
  now = timeSeconds
  const dt = Math.min(0.5, Math.max(0, now - (lastFrame ?? now)))
  lastFrame = now
  tickGate(dt)
  tickStar(dt)
  tickTrouble(dt)
  tickMatches(dt)
  if (now - lastTick < 0.5 && now >= lastTick) return
  lastTick = now
  tick(now)
  survey()
  tellMatch(playing, 0.5)
  checkVotes(playing !== undefined)
  if (!started || playing === 'plain') return

  // Pay anyone who was dead or still choosing a hero at /go.
  for (const who of players()) payOut(who)
  applyStats()

  if (nextRound === undefined) return

  // Start a hand-out, then give it to everyone alive; the rest wait.
  if (!warned && now >= nextRound - 10) {
    warned = true
    everyone('Через 10 секунд Афер откроет мешок.')
  }
  if (now >= nextRound) {
    nextRound = now + interval
    warned = false
    for (const who of players()) {
      if (!who.away && who.player.pawn() !== undefined) owed.add(keyOf(who))
    }
  }
  for (const who of players()) {
    if (!owed.has(keyOf(who)) || !alive(who)) continue
    owed.delete(keyOf(who))
    const line = pull(who, Math.random() < goodShare)
    if (line !== undefined) everyone(line)
  }
})
