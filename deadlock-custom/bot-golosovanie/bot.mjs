// The vote bot for «Проклятые подарки». While the match runs, it posts a
// message with four troubles to a Discord channel, counts one vote per person
// and hands the winner to the mod through a file. It needs Node.js 22 or
// newer and nothing else, and it must run on the computer that hosts the game.
// In a second, private channel it keeps the control panel (pult.mjs).
//
// Start it with: node bot.mjs
// Its settings are in settings.txt beside it; see settings.example.txt.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { modFile, readFresh } from './files.mjs'
import { createPult } from './pult.mjs'
import { createQueue } from './queue.mjs'

const here = import.meta.dirname

/** troubles are the words the mod knows and what the voters read. */
const troubles = {
  места: 'Все меняются местами с врагами',
  небо: 'Всех подбрасывает в небо',
  бег: 'Минута бесконечной стамины',
  кулаки: 'Минуту нельзя стрелять',
  звезда: 'Звезда сбегает к случайному игроку',
  рентген: 'Минуту враги видны сквозь стены',
  стекло: 'Минуту двойной урон по всем',
  гиганты: 'Минуту все огромные',
  тишина: 'Минуту нельзя жать способности',
  луна: 'Минуту прыжки как на Луне',
}

function readSettings() {
  const found = {}
  let text
  try {
    text = readFileSync(join(here, 'settings.txt'), 'utf8')
  } catch {
    throw new Error('Нет файла settings.txt рядом с ботом.')
  }
  for (const line of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const match = /^\s*(\w+)\s*=\s*(.*?)\s*$/.exec(line)
    if (match) found[match[1]] = match[2]
  }
  if (!found.token) throw new Error('В settings.txt не вписан token.')
  for (const name of ['channel', 'pult', 'queue']) {
    if (found[name] && !/^\d{15,25}$/.test(found[name])) {
      throw new Error(`В settings.txt в ${name} нужен ID канала, одни цифры.`)
    }
  }
  if (!found.channel && !found.pult) {
    throw new Error('В settings.txt не вписан ни channel, ни pult.')
  }
  if (found.queue && !/^(connect\s+)?[\w.-]+:\d+$/i.test(found.address ?? '')) {
    throw new Error('Для очереди впиши в settings.txt address: адрес сервера вида 1.2.3.4:27067.')
  }
  if (found.queue && (!found.pult || found.queue === found.pult || found.queue === found.channel)) {
    throw new Error('Для очереди нужен свой канал и заполненный pult.')
  }
  if (found.channel === found.pult) {
    throw new Error('В settings.txt channel и pult это разные каналы.')
  }
  const minutes = Number(found.minutes || 5)
  if (!(minutes > 0 && minutes <= 30)) {
    throw new Error('В settings.txt в minutes нужно число до 30.')
  }
  return {
    token: found.token,
    channel: found.channel,
    pult: found.pult,
    queue: found.queue,
    address: found.address?.replace(/^connect\s+/i, ''),
    minutes,
  }
}

let settings
try {
  settings = readSettings()
} catch (error) {
  console.error(error.message)
  process.exit(1)
}

const api = process.env.DISCORD_API ?? 'https://discord.com/api/v10'

/** gap is the seconds between the end of one vote and the next one. */
const gap = Number(process.env.VOTE_GAP ?? 15)
const voteSeconds = Math.max(1, settings.minutes * 60 - gap)

const sleep = (seconds) =>
  new Promise((resolve) => setTimeout(resolve, seconds * 1000))

function say(...parts) {
  console.log(new Date().toLocaleTimeString('ru'), ...parts)
}

/** call sends one request to Discord and waits out its rate limits. */
async function call(method, path, body) {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(api + path, {
      method,
      headers: {
        Authorization: `Bot ${settings.token}`,
        'Content-Type': 'application/json',
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    })
    if (response.status === 429 && attempt < 5) {
      const { retry_after: wait = 1 } = await response.json().catch(() => ({}))
      await sleep(wait)
      continue
    }
    if (!response.ok) {
      const hint =
        { 401: 'неверный token', 403: 'у бота нет прав в этом канале', 404: 'канал не найден' }[
          response.status
        ] ?? ''
      throw new Error(`Discord ответил ${response.status} ${hint}`)
    }
    return response.status === 204 ? undefined : response.json()
  }
}

/**
 * matchKind is what the mod said moments ago: 'on' for the hunt, 'plain' for a
 * match without the Star, or undefined when no match runs.
 */
function matchKind() {
  if (readFresh('pult-state.json', 75) === undefined) return undefined
  const kind = readFresh('match.txt', Infinity)?.trim()
  return kind === 'on' || kind === 'plain' ? kind : undefined
}

function matchRuns() {
  return matchKind() !== undefined
}

/** needStar are the troubles that only the hunt has. */
const needStar = ['звезда']

/** vote is the open vote, or undefined between votes. */
let vote

function counts(of) {
  const result = Object.fromEntries(of.options.map((name) => [name, 0]))
  for (const name of of.ballots.values()) result[name]++
  return result
}

/** message is the open vote as Discord shows it. */
function message(of) {
  const count = counts(of)
  return {
    content: `**Какую беду наслать на игроков?**\nГолосование закроется <t:${of.ends}:R>. Один человек, один голос, его можно поменять.`,
    allowed_mentions: { parse: [] },
    components: [
      {
        type: 1,
        components: of.options.map((name) => ({
          type: 2,
          style: 1,
          label: `${troubles[name]} · ${count[name]}`,
          custom_id: `${of.id}:${name}`,
        })),
      },
    ],
  }
}

const pult = settings.pult
  ? createPult({ call, say, channel: settings.pult, troubles, queue: () => queue })
  : undefined

/** queue is the viewers' waiting list, if settings.txt names its channel. */
const queue = settings.queue
  ? createQueue({
      call,
      say,
      channel: settings.queue,
      address: settings.address,
      order: pult.order,
    })
  : undefined

/** pressed answers one button press within Discord's three seconds. */
async function pressed(event) {
  // 3 is a button or a menu, 5 is a filled in form.
  if (event.type !== 3 && event.type !== 5) return
  if (event.data?.custom_id?.startsWith('p:')) return pult?.pressed(event)
  if (event.data?.custom_id?.startsWith('q:')) return queue?.pressed(event)
  const [id, name] = String(event.data?.custom_id ?? '').split(':')
  const user = event.member?.user?.id ?? event.user?.id
  let answer
  if (vote === undefined || id !== vote.id || !vote.options.includes(name)) {
    // 64 shows the answer to this person alone.
    answer = { type: 4, data: { content: 'Это голосование уже закрыто.', flags: 64 } }
  } else {
    vote.ballots.set(user, name)
    answer = { type: 7, data: message(vote) }
  }
  await call('POST', `/interactions/${event.id}/${event.token}/callback`, answer)
}

/** ranked orders the options by votes, ties at random. */
function ranked(of) {
  const count = counts(of)
  return of.options
    .map((name) => ({ name, votes: count[name], luck: Math.random() }))
    .sort((a, b) => b.votes - a.votes || a.luck - b.luck)
}

let lastId = 0

/** strike hands a trouble to the mod and returns whether it started. */
async function strike(name) {
  lastId = Math.max(lastId + 1, Math.floor(Date.now() / 1000))
  writeFileSync(modFile('vote.txt'), `${lastId} ${name}\n`)
  for (let wait = 0; wait < 20; wait++) {
    await sleep(0.5)
    try {
      const done = readFileSync(modFile('vote-done.txt'), 'utf8').trim()
      if (done.startsWith(`${lastId} `)) {
        say(`${name}: ${done.slice(String(lastId).length + 1)}`)
        return done === `${lastId} ok`
      }
    } catch {
      // The mod has not answered yet.
    }
  }
  say(`${name}: мод не ответил`)
  return false
}

let previous

/** round runs one vote from its message to the trouble. */
async function round() {
  const plain = matchKind() === 'plain'
  const options = Object.keys(troubles)
    .filter((name) => name !== previous && !(plain && needStar.includes(name)))
    .map((name) => ({ name, luck: Math.random() }))
    .sort((a, b) => a.luck - b.luck)
    .slice(0, 4)
    .map(({ name }) => name)
  const open = {
    id: String(Date.now()),
    options,
    ballots: new Map(),
    ends: Math.floor(Date.now() / 1000 + voteSeconds),
  }
  vote = open
  let post
  try {
    post = await call(
      'POST',
      `/channels/${settings.channel}/messages`,
      message(open),
    )
  } catch (error) {
    vote = undefined
    throw error
  }
  say('голосование открыто:', options.join(', '))

  while (Date.now() < open.ends * 1000 && matchRuns()) await sleep(1)
  vote = undefined
  let result = 'Голосование остановлено, матч на паузе.'
  if (matchRuns()) {
    // Try the next one when the winner cannot start, such as with all dead.
    result = 'Беда не сработала, в этот раз игрокам повезло.'
    for (const { name, votes } of ranked(open)) {
      if (!(await strike(name))) continue
      previous = name
      result =
        open.ballots.size === 0
          ? `Никто не голосовал, выпало само: **${troubles[name]}**`
          : `Беда выбрана: **${troubles[name]}**. Голосов за неё: ${votes} из ${open.ballots.size}.`
      break
    }
  }
  await call('PATCH', `/channels/${settings.channel}/messages/${post.id}`, {
    content: result,
    components: [],
    allowed_mentions: { parse: [] },
  })
}

/** connect keeps one line to Discord open, for the button presses. */
async function connect() {
  const { url } = await call('GET', '/gateway/bot')
  return new Promise((resolve) => {
    const socket = new WebSocket(`${url}?v=10&encoding=json`)
    let sequence = null
    let answered = true
    let beat
    const send = (op, d) => {
      if (socket.readyState === 1) socket.send(JSON.stringify({ op, d }))
    }
    socket.onmessage = ({ data }) => {
      const packet = JSON.parse(data)
      if (packet.s) sequence = packet.s
      if (packet.op === 10) {
        beat = setInterval(() => {
          // A silent line is dead: close it, and the loop opens a new one.
          if (!answered) {
            clearInterval(beat)
            socket.close()
            resolve(0)
            return
          }
          answered = false
          send(1, sequence)
        }, packet.d.heartbeat_interval)
        // Button presses arrive without any intent.
        send(2, {
          token: settings.token,
          intents: 0,
          properties: { os: process.platform, browser: 'votes', device: 'votes' },
        })
      } else if (packet.op === 11) answered = true
      else if (packet.op === 1) send(1, sequence)
      else if (packet.op === 7 || packet.op === 9) socket.close()
      else if (packet.t === 'READY') say('бот в сети:', packet.d.user.username)
      else if (packet.t === 'INTERACTION_CREATE') {
        pressed(packet.d).catch((error) => say('кнопка:', error.message))
      }
    }
    socket.onerror = () => {}
    socket.onclose = ({ code }) => {
      clearInterval(beat)
      resolve(code)
    }
  })
}

async function stayConnected() {
  for (;;) {
    try {
      const code = await connect()
      if (code === 4004) {
        console.error('Discord не принял token. Проверь settings.txt.')
        process.exit(1)
      }
      say('связь прервалась, подключаюсь снова')
    } catch (error) {
      say(error.message)
      if (error.message.includes(' 401 ')) process.exit(1)
    }
    await sleep(5)
  }
}

async function runVotes() {
  let waiting = false
  for (;;) {
    if (!matchRuns()) {
      if (!waiting) say('жду начала матча')
      waiting = true
      await sleep(1)
      continue
    }
    waiting = false
    try {
      await round()
    } catch (error) {
      say(error.message)
    }
    await sleep(gap)
  }
}

stayConnected()
if (settings.channel) runVotes()
pult?.run()
queue?.run()
