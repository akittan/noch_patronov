// seats keeps room for the streamers. The host marks them on the control
// page, and everyone else is a viewer. Only so many viewers may play at a
// time: one more is told so and shown out after a moment, so a streamer can
// always join. With nobody marked, everyone may join.
//
// Whoever knows the server's address can connect, so the host may also close
// the door. Then a new viewer has to write a code in the chat, which the bot
// gave them in Discord and which works once.
import { log, onChat, players, readFile, writeFile, type Connection } from 'modlock'
import { run } from 'modlock/console'

import { keyOf } from './points'

/** streamersFile holds the marked accounts, on the server alone. */
const streamersFile = 'streamers.txt'

/** friendsFile holds the favourite viewers' accounts, on the server alone. */
const friendsFile = 'friends.txt'

/** doorFile exists with a 1 in it while the door is closed. */
const doorFile = 'door.txt'

/** holdSeconds is how long a seat waits for a viewer who lost the server. */
const holdSeconds = 120

/** barSeconds is how long someone shown out by the host stays out. */
const barSeconds = 10 * 60

/** readSeconds is the time to read why one has to leave. */
const readSeconds = 8

/** codeSeconds is the time to write the code after joining. */
const codeSeconds = 30

/** codeMinutes is how long a code nobody used stays good. */
const codeMinutes = 20

/** viewerSeats is how many viewers may play at once. */
let viewerSeats = 6

const streamers = new Set<string>()

/**
 * friends are favourite viewers: they need no code, always get in and are never
 * shown out with the others, but take a viewer's place and play as one.
 */
const friends = new Set<string>()

/** seats maps each seated viewer to when they were last here. */
const seats = new Map<string, number>()

/** barred maps whom the host showed out to when they may come back. */
const barred = new Map<string, number>()

/** closed is true while new viewers need a code. */
let closed = false

/** codes maps those not used yet to when they end; tickets are viewers let in. */
const codes = new Map<string, number>()
const tickets = new Set<string>()

/** asked maps those who still owe a code to when their time is up. */
const asked = new Map<string, number>()

/** leaving maps those on their way out to when they have to be gone. */
const leaving = new Map<string, number>()

export function loadStreamers(): void {
  for (const [file, list] of [
    [streamersFile, streamers],
    [friendsFile, friends],
  ] as const) {
    for (const line of (readFile(file) ?? '').split('\n')) {
      if (/^\d+$/.test(line.trim())) list.add(line.trim())
    }
  }
  closed = readFile(doorFile)?.trim() === '1'
}

/** guarded reports whether any streamer is marked. */
export function guarded(): boolean {
  return streamers.size > 0
}

export function isStreamer(who: Connection): boolean {
  return streamers.has(keyOf(who))
}

/** isFriend reports whether this is a viewer who may always come and stay. */
export function isFriend(who: Connection): boolean {
  return friends.has(keyOf(who))
}

/** mark puts a person into one of the two lists, or takes them out of it. */
function mark(who: Connection, list: Set<string>): boolean {
  const key = keyOf(who)
  const marked = !list.delete(key)
  if (marked) {
    streamers.delete(key)
    friends.delete(key)
    list.add(key)
    seats.delete(key)
    barred.delete(key)
    leaving.delete(key)
    asked.delete(key)
  }
  save(streamersFile, streamers)
  save(friendsFile, friends)
  return marked
}

function save(file: string, list: Set<string>): void {
  writeFile(file, [...list].map((each) => `${each}\n`).join(''))
}

/** markStreamer marks a person, or takes the mark back, and says which. */
export function markStreamer(who: Connection): string {
  if (who.bot || who.steamId === 0n) return 'Бота нельзя отметить.'
  return mark(who, streamers)
    ? `${who.name}: стример, место всегда есть.`
    : `${who.name}: теперь зритель.`
}

/** markFriend does the same for a favourite viewer. */
export function markFriend(who: Connection): string {
  if (who.bot || who.steamId === 0n) return 'Бота нельзя отметить.'
  return mark(who, friends)
    ? `${who.name}: блат, заходит всегда, играет за зрителей.`
    : `${who.name}: теперь обычный зритель.`
}

export function setSeats(count: number): void {
  viewerSeats = count
}

/** seatState is what the control page shows of the seats. */
export function seatState(): object {
  return {
    viewers: seats.size,
    limit: viewerSeats,
    guarded: streamers.size > 0,
    closed,
  }
}

/** setDoor closes or opens the door. Whoever is already here may stay. */
export function setDoor(close: boolean): string {
  asked.clear()
  if (!close) {
    closed = false
    writeFile(doorFile, '0')
    return 'Коды выключены, зайти может любой, пока есть места.'
  }
  if (streamers.size === 0) return 'Сначала отметь стримеров, иначе код спросит и у них.'
  if (!closed) for (const key of seats.keys()) tickets.add(key)
  closed = true
  writeFile(doorFile, '1')
  return 'Теперь новым зрителям нужен код. Кто уже на сервере, остаётся.'
}

/** addCodes takes new codes from the bot. */
export function addCodes(list: readonly string[]): string {
  const until = Date.now() + codeMinutes * 60 * 1000
  for (const code of list) codes.set(code, until)
  return 'Коды приняты.'
}

onChat(({ player, text }) => {
  const code = /\d{5}/.exec(text)?.[0]
  const who = players().find((each) => each.player.slot === player.slot)
  if (who === undefined || code === undefined) return
  const until = codes.get(code) ?? 0
  codes.delete(code)
  if (Date.now() > until) return
  const key = keyOf(who)
  tickets.add(key)
  barred.delete(key)
  asked.delete(key)
  leaving.delete(key)
  log(`${who.name} came in with a code`)
  player.chat('Код принят, приятной игры!')
})

/** slotUses is how often one slot may change hands on one map. */
const slotUses = 40

/** tries counts how often each person was told to go. */
const tries = new Map<string, number>()

/**
 * kick takes one person off the server. A name that another player shares, or
 * that cannot stand in a command, would hit the wrong one, so the slot is used
 * for it, as it is when the name did not work the last time.
 */
function kick(who: Connection): void {
  const key = keyOf(who)
  const turn = tries.get(key) ?? 0
  tries.set(key, turn + 1)
  const name = who.name.trim().toLowerCase()
  const shared = players().some(
    (other) =>
      other.player.slot !== who.player.slot &&
      other.name.trim().toLowerCase() === name,
  )
  const plain = name !== '' && !shared && !/["\\;\p{Cc}]/u.test(who.name)
  if (plain && turn % 2 === 0) run('kick', `"${who.name}"`)
  else {
    // The server adds 256 to a slot's number each time someone new takes it,
    // and passes over a number nobody has.
    for (let use = 0; use < slotUses; use++) {
      run('kickid', String(who.player.slot + 256 * use))
    }
  }
  log(`asked the server to disconnect ${who.name}, slot ${who.player.slot}`)
}

/** showOut removes a person at once, who may not come back for a while. */
export function showOut(who: Connection): string {
  if (who.bot) {
    who.player.removeBot()
    return `${who.name}: бот убран.`
  }
  const key = keyOf(who)
  seats.delete(key)
  leaving.delete(key)
  tickets.delete(key)
  if (!streamers.has(key) && !friends.has(key)) barred.set(key, Date.now() + barSeconds * 1000)
  kick(who)
  return `${who.name}: на выход.`
}

/** releaseViewers shows every viewer out, to make room for the next ones. */
export function releaseViewers(isHost: (who: Connection) => boolean): string {
  if (streamers.size === 0) return 'Сначала отметь стримеров, иначе выйдут и они.'
  const viewers = players().filter(
    (who) => !who.bot && !isHost(who) && !isStreamer(who) && !isFriend(who),
  )
  for (const who of viewers) showOut(who)
  seats.clear()
  tickets.clear()
  return `Зрителей вышло: ${viewers.length}. Места свободны.`
}

/** needsCode asks a viewer for the code, and shows them out without one. */
function needsCode(who: Connection, key: string, now: number): boolean {
  if (!closed || streamers.size === 0 || tickets.has(key)) return false
  if (!who.ready) return true
  const due = asked.get(key)
  if (due === undefined) {
    asked.set(key, now + codeSeconds * 1000)
    who.player.announce('Напиши код в чат', 'Код дал бот в Discord. Без него через 30 секунд отключит')
    who.player.chat('Напиши в этот чат код, который дал бот в Discord. Без кода через 30 секунд отключит.')
  } else if (now >= due) {
    asked.set(key, now + readSeconds * 1000)
    kick(who)
  }
  return true
}

/** checkSeats seats the viewers and shows out whoever has no seat. */
export function checkSeats(isHost: (who: Connection) => boolean): void {
  const now = Date.now()
  for (const [key, seen] of seats) {
    if (now - seen > holdSeconds * 1000) seats.delete(key)
  }
  for (const [key, until] of barred) if (now > until) barred.delete(key)

  const here = players().filter((who) => !who.bot && !who.away)
  for (const key of tries.keys()) {
    if (!here.some((who) => keyOf(who) === key)) tries.delete(key)
  }
  for (const key of leaving.keys()) {
    if (!here.some((who) => keyOf(who) === key)) leaving.delete(key)
  }
  for (const key of asked.keys()) {
    if (!here.some((who) => keyOf(who) === key)) asked.delete(key)
  }
  for (const who of here) {
    const key = keyOf(who)
    const guest = !isHost(who) && !streamers.has(key)
    if (!guest) {
      seats.delete(key)
      continue
    }
    if (friends.has(key)) {
      seats.set(key, now)
      continue
    }
    if (needsCode(who, key, now)) continue
    const open = seats.size < viewerSeats || streamers.size === 0
    if (!barred.has(key) && (seats.has(key) || open)) {
      seats.set(key, now)
      leaving.delete(key)
      continue
    }
    if (!who.ready) continue
    const due = leaving.get(key)
    if (due === undefined) {
      leaving.set(key, now + readSeconds * 1000)
      const text = barred.has(key)
        ? 'Сейчас играют другие, встань в очередь в Discord'
        : 'Места зрителей заняты, встань в очередь в Discord'
      who.player.announce('Мест пока нет', text)
      who.player.chat(`${text}.`)
    } else if (now >= due) {
      // Try again in a moment, should the server not have done it.
      leaving.set(key, now + readSeconds * 1000)
      kick(who)
    }
  }
}
