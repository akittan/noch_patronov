// Проклятые подарки: a 6v6 match for the end of the evening. Both teams hunt
// one Star (star.ts), and the viewers' troubles (troubles.ts) hit everyone.
// Points won in the earlier games become starting bonuses, and every few
// minutes each player gets a random gift or piece of coal.
//
// The host runs the match from a page on their own computer (desk.ts), which
// sends the commands below. The same commands work in the game's chat, for the
// hosts alone:
//   /points NAME N      set a player's points; without words, list everyone's
//   /go                 let the match begin, give the starting bonuses, start the gifts and the hunt
//   /go без             the same without the Star and the starting bonuses
//   /hide               start a round of hide and seek; see hideCommand
//   /new                load the map again for the next match
//   /stop               stop the gifts, the hunt and a running trouble
//   /trouble NAME       start a trouble for everyone; without a name, list them
//   /time MINUTES       change a round's length
//   /delay MINUTES      change how long after /go the Star appears
//   /zone RADIUS        change the size of the circle where the Star pays
//   /center             put the Star's waiting place where you stand
//   /every MINUTES      change the time between two hand-outs
//   /gift NAME [CARD]   give one player a random gift, or the card named
//   /curse NAME [CARD]  give one player random coal, or the card named
//   /streamer NAME      keep a place for a streamer, or take the mark back
//   /friend NAME        let a favourite viewer always in, or take that back
//   /kick NAME          show a player out for ten minutes
//   /release            show every viewer out, for the next ones to come
//   /door ON            ask new viewers for a code from the bot (on, off)
//   /codes N N ...      the bot's new codes
//   /creeps N           creeps in a squad, 4 as usual, fewer when the server lags
//   /sides ON           streamers on one team, viewers on the other (on, off)
//   /seats N            change how many viewers may play at once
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
import { checkDesk, showDesk } from './desk'
import { forget, tick } from './effects'
import { chooseSpot, forgetField, survey } from './field'
import { closeGate, gateClosed, openGate, tickGate } from './gate'
import {
  choosePair,
  cloak,
  curse,
  dropBots,
  endHide,
  fillWithBots,
  hiding,
  mapUsed,
  resetHide,
  settings,
  speeds,
  startHide,
  tickHide,
} from './hide'
import { forgetHolds } from './holds'
import { hostSteamIds } from './hosts'
import { frameBegins, frameEnds } from './lag'
import { nextMatch, rememberMap, tickMatches } from './matches'
import { hidePanel } from './panel'
import {
  applyStats,
  clearPoints,
  grant,
  keyOf,
  loadPoints,
  maxPoints,
  newMatch,
  pointsOf,
  setPoints,
} from './points'
import {
  addCodes,
  checkSeats,
  isFriend,
  isStreamer,
  loadStreamers,
  markFriend,
  markStreamer,
  releaseViewers,
  seatState,
  setDoor,
  setSeats,
  showOut,
} from './seats'
import {
  loadSides,
  resetSides,
  setSides,
  sidesOn,
  sortSides,
  tickSides,
} from './sides'
import {
  pauseStar,
  resetStar,
  setDelay,
  setRound,
  setZone,
  starHere,
  starState,
  starStatus,
  startStar,
  tickStar,
} from './star'
import {
  resetTroubles,
  runningTrouble,
  startTrouble,
  stopTrouble,
  tickTrouble,
} from './troubles'
import { checkVotes, skipOldVote, tellMatch } from './votes'

/** interval is the seconds between two hand-outs. */
let interval = 300

/** goodShare is how often a player gets a gift instead of coal. */
const goodShare = 0.65

/**
 * playing is the kind of match that runs: the hunt for the Star, or a plain
 * one with only the gifts and the viewers' troubles. It is undefined while stopped.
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
let deskTurn = false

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

/** Host is who gave a command: a player in the chat, or the control page. */
interface Host {
  chat(text: string): void
  /** player is missing for the page. */
  readonly player?: Player
}

/** controls holds every host's command by name, for the control page. */
const controls = new Map<string, (host: Host, args: string) => void>()

/**
 * hostCommand registers a command for the control page and, in the chat, for
 * the accounts in hosts.ts and whoever they named.
 */
function hostCommand(
  name: string,
  handler: (host: Host, args: string) => void,
): void {
  controls.set(name, handler)
  command(name, (player, args) => {
    const who = connectionOf(player)
    if (who !== undefined && hosts.has(keyOf(who))) {
      handler({ chat: (text) => player.chat(text), player }, args)
    } else player.chat('Эта команда только для ведущей.')
  })
}

/** order runs a command for the control page and returns what it said. */
function order(name: string, args: string): string {
  const handler = controls.get(name)
  if (handler === undefined) return 'Такой команды нет.'
  const said: string[] = []
  handler({ chat: (text) => said.push(text) }, args)
  return said.join(' ')
}

/**
 * find returns the one player whose name holds text, or whose slot it gives
 * as in #3, or tells the host.
 */
function find(host: Host, text: string): Connection | undefined {
  const wanted = text.trim().toLowerCase()
  const list = players()
  const slot = /^#(\d+)$/.exec(wanted)?.[1]
  if (slot !== undefined) {
    const there = list.find((each) => each.player.slot === Number(slot))
    if (there === undefined) host.chat('Этот игрок уже вышел.')
    return there
  }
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

function handOut(host: Host, args: string, good: boolean): void {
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

function points(host: Host, args: string): void {
  if (args === '') {
    const list = players().filter((each) => !each.bot)
    host.chat(list.map((each) => `${each.name}: ${pointsOf(each)}`).join(', '))
    return
  }
  if (args.trim().toLowerCase() === 'сброс') {
    clearPoints()
    host.chat('Очки у всех обнулены.')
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
const plainWords = ['без', 'обычный', 'plain']

hostCommand('go', (host, args) => {
  const word = args.trim().toLowerCase()
  if (word !== '' && !plainWords.includes(word)) {
    host.chat('Есть /go со Звездой и /go без Звезды.')
    return
  }
  if (hiding()) {
    host.chat('Идут прятки, сначала останови их.')
    return
  }
  if (mapUsed()) {
    host.chat('После пряток сначала загрузи новый матч (/new): карта вернёт башни и стражей.')
    return
  }
  // The last moment for anyone to change team.
  if (gateClosed()) sortSides(isHost, true)
  if (word !== '') {
    halt()
    openGate()
    playing = 'plain'
    openSack()
    everyone('Матч начался! Беды выбирают зрители в Discord.')
    tellSack()
    return
  }
  if (host.player !== undefined) {
    host.chat('Это матч со Звездой. Обычный 6 на 6 включает /go без.')
  }
  openGate()
  playing = 'hunt'
  started = true
  openSack()
  for (const who of players()) payOut(who)
  tellSack()
  if (!startStar()) {
    host.chat('Не нашла центр карты. Встань в центре, напиши /center и снова /go.')
  }
})

/** openSack starts the wait for the first hand-out. */
function openSack(): void {
  nextRound = now + interval
  warned = false
}

function tellSack(): void {
  everyone(
    `Мешок открыт! Каждые ${interval / 60} мин каждому подарок или уголь.`,
  )
}

/** halt stops the gifts, the hunt and a running trouble. */
function halt(): void {
  playing = undefined
  nextRound = undefined
  owed.clear()
  pauseStar()
  stopTrouble()
}

hostCommand('stop', () => {
  if (hiding()) {
    stopHide()
    return
  }
  const plain = playing === 'plain'
  halt()
  everyone(
    plain
      ? 'Пауза: бед и подарков пока не будет.'
      : 'Пауза: мешок закрыт, Звезда спрятана. Счёт сохранён.',
  )
})

function stopHide(): void {
  endHide()
  everyone('Прятки остановлены, очков за раунд нет.')
}

/** hideNumbers are the settings the host may change, with their limits. */
const hideNumbers: Record<
  string,
  { least: number; most: number; set: (value: number) => string }
> = {
  ищут: {
    least: 1,
    most: 6,
    set: (value) => {
      settings.hunters = value
      return `Ищущих: ${value}.`
    },
  },
  полёт: {
    least: 0,
    most: 1,
    set: (value) => {
      settings.fly = value
      return value === 1
        ? 'Пойманные смотрят сверху.'
        : 'Пойманные стоят на базе.'
    },
  },
  скорость: {
    least: 100,
    most: 300,
    set: (value) => {
      const near = Object.keys(speeds).map(Number)
        .sort((a, b) => Math.abs(a - value) - Math.abs(b - value))[0]
      settings.speed = near ?? settings.speed
      return `Скорость ищущих: ${settings.speed}% от обычной.`
    },
  },
  звук: {
    least: 10,
    most: 600,
    set: (value) => {
      settings.noise = value
      return `Прячущиеся подают голос раз в ${value} с.`
    },
  },
  спрятаться: {
    least: 10,
    most: 180,
    set: (value) => {
      settings.hideSeconds = value
      return `Прятаться: ${value} с.`
    },
  },
  поиск: {
    least: 1,
    most: 15,
    set: (value) => {
      settings.seekSeconds = value * 60
      return `Искать: ${value} мин.`
    },
  },
  размер: {
    least: 25,
    most: 100,
    set: (value) => {
      settings.size = value
      return `Размер прячущихся: ${value}%.`
    },
  },
  инвиз: {
    least: 1,
    most: 120,
    set: (value) => {
      settings.smoke = value
      settings.cloak = value
      return `Инвиз раз в ${value} с.`
    },
  },
  невидимка: {
    least: 1,
    most: 20,
    set: (value) => {
      settings.cloakSeconds = value
      return `Инвиз длится ${value} с.`
    },
  },
  бомба: {
    least: 1,
    most: 120,
    set: (value) => {
      settings.bomb = value
      return `Бомба раз в ${value} с.`
    },
  },
  крюк: {
    least: 1,
    most: 120,
    set: (value) => {
      settings.hook = value
      return `Крюк раз в ${value} с.`
    },
  },
  подушка: {
    least: 1,
    most: 120,
    set: (value) => {
      settings.pillow = value
      return `Подушка раз в ${value} с.`
    },
  },
  граната: {
    least: 1,
    most: 120,
    set: (value) => {
      settings.grenade = value
      return `Граната раз в ${value} с.`
    },
  },
  боты: {
    least: 0,
    most: 11,
    set: (value) => {
      if (value === 0) {
        dropBots()
        return 'Боты убраны.'
      }
      return `Ботов добавлено: ${fillWithBots(value)}. Когда появятся, начинай прятки.`
    },
  },
}

/**
 * hideCommand starts a round without words, puts the host on one side with
 * «ищу» or «прячусь», ends it with «стоп», or changes a number between rounds.
 */
function hideCommand(host: Host, args: string): void {
  const [word = '', number = ''] = args.trim().toLowerCase().split(/\s+/)
  const roles = { '': undefined, ищу: 'hunter', прячусь: 'hider' } as const
  if (word === 'стоп') {
    if (hiding()) stopHide()
    return
  }
  if (word in roles) {
    const who = number === '' ? host.player : find(host, number)?.player
    if (number !== '' && who === undefined) return
    const problem = startHide(who, roles[word as keyof typeof roles])
    if (problem !== undefined) host.chat(problem)
    return
  }
  const pair = choosePair(word)
  if (pair !== undefined) {
    host.chat(pair)
    return
  }
  const setting = hideNumbers[word]
  const value = Number(number)
  if (
    setting === undefined ||
    number === '' ||
    !Number.isInteger(value) ||
    value < setting.least ||
    value > setting.most
  ) {
    host.chat(
      setting === undefined
        ? 'Есть /прятки, /прятки ищу, прячусь, стоп, ищут 3, скорость 250, звук 120, спрятаться 60, поиск 7, размер 50, инвиз 45, невидимка 5, бомба 20, крюк 11, подушка 25, граната 20, боты 3.'
        : `Напиши число от ${setting.least} до ${setting.most}, например: /прятки ${word} ${setting.least}`,
    )
    return
  }
  if (hiding()) host.chat('Сначала останови прятки.')
  else host.chat(setting.set(value))
}
hostCommand('hide', hideCommand)
hostCommand('прятки', hideCommand)

command('курса', (player) => curse(player))
command('инвиз', (player) => cloak(player))

hostCommand('new', (host) => {
  everyone('Загружаю новый матч, не выходите.')
  if (!nextMatch()) host.chat('Не получилось загрузить карту заново, нужен перезапуск сервера.')
})

function trouble(host: Host, args: string): void {
  const problem = startTrouble(args)
  if (problem !== undefined) host.chat(problem)
}
hostCommand('trouble', trouble)
hostCommand('беда', trouble)

hostCommand('time', (host, args) => {
  const minutes = Number(args)
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 60) {
    host.chat('Напиши число минут от 1 до 60, например: /time 10')
    return
  }
  setRound(minutes)
  everyone(`Раунд охоты длится ${minutes} мин.`)
})

hostCommand('delay', (host, args) => {
  const minutes = Number(args)
  if (args === '' || !Number.isInteger(minutes) || minutes < 0 || minutes > 30) {
    host.chat('Напиши число минут от 0 до 30, например: /delay 5')
    return
  }
  setDelay(minutes)
  host.chat(
    minutes === 0
      ? 'Звезда появится сразу после начала.'
      : `Звезда появится через ${minutes} мин после начала матча.`,
  )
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

hostCommand('center', (host, args) => {
  const who = args === '' ? host.player : find(host, args)?.player
  const pawn = who?.pawn()
  if (pawn === undefined) return
  chooseSpot(pawn.position)
  host.chat('Звезда теперь ждёт на этом месте, в следующих матчах тоже.')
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

const isHost = (who: Connection) => hosts.has(keyOf(who))

hostCommand('streamer', (host, args) => {
  const who = find(host, args)
  if (who !== undefined) host.chat(markStreamer(who))
})

hostCommand('friend', (host, args) => {
  const who = find(host, args)
  if (who !== undefined) host.chat(markFriend(who))
})

hostCommand('kick', (host, args) => {
  const who = find(host, args)
  if (who === undefined) return
  host.chat(isHost(who) ? 'Ведущую выгнать нельзя.' : showOut(who))
})

hostCommand('release', (host) => host.chat(releaseViewers(isHost)))

hostCommand('door', (host, args) => host.chat(setDoor(args !== 'off')))

hostCommand('codes', (host, args) => host.chat(addCodes(args.split(' '))))

hostCommand('creeps', (host, args) => {
  const count = Number(args)
  if (args === '' || !Number.isInteger(count) || count < 1 || count > 4) {
    host.chat('Напиши число крипов в отряде от 1 до 4, обычно 4.')
    return
  }
  set('citadel_trooper_squad_size', count)
  host.chat(`Крипов в отряде: ${count}. Действует со следующей волны.`)
})

hostCommand('sides', (host, args) => host.chat(setSides(args !== 'off')))

hostCommand('seats', (host, args) => {
  const count = Number(args)
  if (args === '' || !Number.isInteger(count) || count < 0 || count > 24) {
    host.chat('Напиши число мест от 0 до 24, например: /seats 6')
    return
  }
  setSeats(count)
  host.chat(`Мест для зрителей: ${count}.`)
})

/** state is the match as the control page shows it. */
function state(): object {
  return {
    mode: hiding() ? 'hide' : (playing ?? (gateClosed() ? 'gate' : 'stopped')),
    needsNew: mapUsed() && !hiding(),
    star: starState(),
    trouble: runningTrouble(),
    every: interval / 60,
    gift: nextRound === undefined ? undefined : Math.max(0, nextRound - now),
    hide: settings,
    seats: seatState(),
    sides: sidesOn(),
    players: players().map((who) => ({
      slot: who.player.slot,
      name: who.name,
      bot: who.bot,
      away: who.away,
      team: who.player.pawn()?.team ?? 0,
      points: pointsOf(who),
      streamer: isStreamer(who),
      friend: isFriend(who),
      host: isHost(who),
    })),
  }
}

onStart(() => {
  loadPoints()
  loadStreamers()
  loadSides()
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
  resetHide()
  resetSides()
  skipOldVote()
  forget()
  applyStats()
})

onFrame(({ timeSeconds }) => {
  frameBegins()
  frame(timeSeconds)
  frameEnds()
})

function frame(timeSeconds: number): void {
  now = timeSeconds
  const dt = Math.min(0.5, Math.max(0, now - (lastFrame ?? now)))
  lastFrame = now
  tickGate(dt)
  tickStar(dt)
  tickTrouble(dt)
  tickHide(dt)
  if (!hiding() && !mapUsed()) tickSides(dt, isHost, gateClosed())
  tickMatches(dt)
  if (now - lastTick < 0.5 && now >= lastTick) return
  lastTick = now
  tick(now)
  survey()
  checkSeats(isHost)
  // One file is read each time, as every read holds the game up a little.
  deskTurn = !deskTurn
  if (!deskTurn) checkDesk(order)
  showDesk(0.5, state)
  // Until the Star is there, the viewers cannot vote for it to run away.
  tellMatch(playing === 'hunt' && !starHere() ? 'plain' : playing)
  if (deskTurn) checkVotes(playing !== undefined)

  // Pay anyone who was dead or still choosing a hero at /go.
  if (started && playing !== 'plain') {
    for (const who of players()) payOut(who)
    applyStats()
  }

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
}
