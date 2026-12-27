// Проклятые подарки: a normal 6v6 match for the end of the evening. Points won
// in the earlier games become starting bonuses, and during the match every
// player may spin a roulette for a gift or a piece of coal.
//
// Players type in the game's chat:
//   /roll               spin the roulette, once per interval
// The host types:
//   /points NAME N      set a player's points; without words, list everyone's
//   /go                 give the starting bonuses and open the roulette
//   /stop               close the roulette
//   /every MINUTES      change the roulette's interval
//   /gift NAME [CARD]   give one player a random gift, or the card named
//   /curse NAME [CARD]  give one player random coal, or the card named
//   /host NAME          let another player use these commands
import {
  command,
  onFrame,
  onPlayerLeave,
  onWorld,
  players,
  type Connection,
  type Player,
} from 'modlock'
import { set } from 'modlock/console'

import { cards, type Card } from './cards'
import { forget, tick } from './effects'
import { hostSteamIds } from './hosts'
import {
  applyStats,
  grant,
  keyOf,
  maxPoints,
  newMatch,
  pointsOf,
  setPoints,
} from './points'

/** interval is the seconds between one player's spins. */
let interval = 300

/** goodShare is how often the roulette gives a gift instead of coal. */
const goodShare = 0.65

/** open is true from /go to /stop. */
let open = false

/** started is true once /go gave the starting bonuses of this match. */
let started = false

/** nextSpin is the game time each player may spin again. */
const nextSpin = new Map<string, number>()

/** told holds the players who heard that their roulette is ready. */
const told = new Set<string>()

const hosts = new Set<string>(hostSteamIds)
let now = 0
let lastTick = 0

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

function spin(player: Player): void {
  const who = connectionOf(player)
  if (who === undefined) return
  if (!open) {
    player.chat('Рулетка пока закрыта.')
    return
  }
  const wait = (nextSpin.get(keyOf(who)) ?? 0) - now
  if (wait > 0) {
    const seconds = Math.ceil(wait)
    const rest = String(seconds % 60).padStart(2, '0')
    player.chat(`Рулетка будет готова через ${Math.floor(seconds / 60)}:${rest}.`)
    return
  }
  if (!alive(who)) {
    player.chat('Сначала возродись, потом крути.')
    return
  }
  const line = pull(who, Math.random() < goodShare)
  if (line === undefined) {
    player.chat('Сейчас не получилось, попробуй ещё раз.')
    return
  }
  nextSpin.set(keyOf(who), now + interval)
  told.delete(keyOf(who))
  everyone(line)
}

command('roll', spin)
command('рулетка', spin)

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
  if (started) payOut(who)
}
hostCommand('points', points)
hostCommand('очки', points)

hostCommand('go', () => {
  open = true
  started = true
  for (const who of players()) payOut(who)
  everyone(
    `Рулетка открыта! Пиши в чат /roll раз в ${interval / 60} мин: подарок или уголь.`,
  )
})

hostCommand('stop', () => {
  open = false
  everyone('Рулетка закрыта.')
})

hostCommand('every', (host, args) => {
  const minutes = Number(args)
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 30) {
    host.chat('Напиши число минут от 1 до 30, например: /every 3')
    return
  }
  // Move the waits already running to the new interval.
  const change = minutes * 60 - interval
  interval = minutes * 60
  for (const [key, time] of nextSpin) nextSpin.set(key, time + change)
  everyone(`Рулетка теперь раз в ${minutes} мин.`)
})

hostCommand('host', (host, args) => {
  const who = find(host, args)
  if (who === undefined) return
  hosts.add(keyOf(who))
  host.chat(`${who.name} теперь тоже ведёт.`)
})

onPlayerLeave(({ connection }) => forget(connection.player))

// A new map is a new match. Points stay, and /go gives their bonuses again.
onWorld(() => {
  // A guest who steps away on stream should not be thrown out of the match.
  set('citadel_afk_detection_enabled', false)
  open = false
  started = false
  nextSpin.clear()
  told.clear()
  lastTick = 0
  newMatch()
  forget()
  applyStats()
})

onFrame(({ timeSeconds }) => {
  now = timeSeconds
  if (now - lastTick < 0.5 && now >= lastTick) return
  lastTick = now
  tick(now)
  if (!started) return

  // Pay anyone who was dead or still choosing a hero at /go.
  for (const who of players()) payOut(who)
  applyStats()

  // Remind each player once when their roulette is ready again.
  if (!open) return
  for (const who of players()) {
    const ready = nextSpin.get(keyOf(who))
    if (ready !== undefined && now >= ready && !told.has(keyOf(who))) {
      told.add(keyOf(who))
      who.player.chat('Рулетка снова готова: /roll')
    }
  }
})
