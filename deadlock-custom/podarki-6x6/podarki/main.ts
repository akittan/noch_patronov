// Проклятые подарки: a normal 6v6 match for the end of the evening. Points won
// in the earlier games become starting bonuses, and every few minutes of the
// match each player gets a random gift or piece of coal.
//
// The host types in the game's chat:
//   /points NAME N      set a player's points; without words, list everyone's
//   /go                 give the starting bonuses and start handing out gifts
//   /stop               stop handing them out
//   /every MINUTES      change the time between two hand-outs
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

/** interval is the seconds between two hand-outs. */
let interval = 300

/** goodShare is how often a player gets a gift instead of coal. */
const goodShare = 0.65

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
  if (started) payOut(who)
}
hostCommand('points', points)
hostCommand('очки', points)

hostCommand('go', () => {
  started = true
  nextRound = now + interval
  warned = false
  for (const who of players()) payOut(who)
  everyone(
    `Мешок открыт! Каждые ${interval / 60} мин каждому подарок или уголь.`,
  )
})

hostCommand('stop', () => {
  nextRound = undefined
  owed.clear()
  everyone('Мешок закрыт.')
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

onPlayerLeave(({ connection }) => forget(connection.player))

// A new map is a new match. Points stay, and /go gives their bonuses again.
onWorld(() => {
  // A guest who steps away on stream should not be thrown out of the match.
  set('citadel_afk_detection_enabled', false)
  started = false
  nextRound = undefined
  owed.clear()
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
