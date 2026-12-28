// pult is the control panel for the moderator: one message with buttons in a
// private Discord channel. Whoever sees the channel can run the match, so the
// panel refuses to appear in a channel that everyone can see. A press becomes
// an order for the mod, which goes and is answered through files (desk.ts).
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { modFile, readFresh } from './files.mjs'

const idFile = join(import.meta.dirname, 'pult-id.txt')

/** refreshSeconds is how often the panel shows the match again. */
const refreshSeconds = Number(process.env.PULT_REFRESH ?? 8)

/** aliveSeconds is how old the mod's news may be before it counts as gone. */
const aliveSeconds = 75

/** hidden is the flag of an answer that only the person who pressed sees. */
const hidden = 64

/** viewChannel is Discord's permission to see a channel. */
const viewChannel = 1024n

const modes = {
  gate: 'Ждём начала, матч стоит на нуле',
  hunt: '★ Идёт охота за Звездой',
  plain: 'Идёт обычный 6 на 6',
  hide: 'Идут прятки',
  stopped: 'Пауза: бед и подарков нет',
}

/** cards are the gifts and the coal by the names the mod knows. */
const cards = {
  item: ['gift', 'Подарок: предмет за 3200'],
  souls: ['gift', 'Подарок: +1500 душ'],
  points: ['gift', 'Подарок: +2 очка способностей'],
  rage: ['gift', 'Подарок: урон +25% на 90 секунд'],
  coat: ['gift', 'Подарок: меньше урона по нему 90 секунд'],
  coal: ['curse', 'Уголь: урон −25% на 90 секунд'],
  hole: ['curse', 'Уголь: больше урона по нему 90 секунд'],
  tax: ['curse', 'Уголь: минус до 800 душ'],
}

/** numbers are the settings: the order, its words, the label and the limits. */
const numbers = {
  every: ['every', '', 'Подарки и уголь: раз в сколько минут', 1, 30],
  delay: ['delay', '', 'Охота: через сколько минут Звезда', 0, 30],
  time: ['time', '', 'Охота: сколько минут идёт раунд', 1, 60],
  zone: ['zone', '', 'Охота: радиус круга', 500, 6000],
  hunters: ['прятки', 'ищут ', 'Прятки: сколько ищущих', 1, 6],
  hide: ['прятки', 'спрятаться ', 'Прятки: секунд, чтобы спрятаться', 10, 180],
  seek: ['прятки', 'поиск ', 'Прятки: длина раунда в минутах', 1, 15],
  fly: ['прятки', 'полёт ', 'Прятки: пойманный летает камерой (1 да, 0 нет)', 0, 1],
  creeps: ['creeps', '', 'Если лагает: крипов в отряде (обычно 4)', 1, 4],
  speed: ['прятки', 'скорость ', 'Прятки: скорость ищущих, 200, 250 или 300 %', 100, 300],
  seats: ['seats', '', 'Сколько зрителей играет одновременно', 0, 24],
  noise: ['прятки', 'звук ', 'Прятки: звук раз в сколько секунд', 10, 600],
  cloak: ['прятки', 'инвиз ', 'Прятки: инвиз раз в сколько секунд', 1, 120],
  cloaked: ['прятки', 'невидимка ', 'Прятки: сколько секунд длится инвиз', 1, 20],
  bots: ['прятки', 'боты ', 'Добавить ботов (0 убирает)', 0, 11],
}

/**
 * An answer stays doneSeconds, as the panel's last line repeats it, or
 * troubleSeconds when something did not work, and a menu nobody used menuSeconds.
 */
const doneSeconds = 4
const troubleSeconds = 15
const menuSeconds = 180

/** refusal finds the answers that say why nothing happened. */
const refusal = /без героя|сначала|напиши|нельзя|никого|не отве|не наш|не вид|нет |ошибк|идут прятки|уже /i

/** risky are the orders that ask again before they run. */
const risky = {
  stop: ['stop', '', 'Поставить на паузу? Беды и подарки остановятся, прятки закончатся без очков.'],
  new: ['new', '', 'Загрузить новый матч? Текущий сразу закончится. Игроков не выкинет.'],
  release: ['release', '', 'Отпустить всех зрителей? Они выйдут с сервера, стримеры останутся.'],
  clear: ['points', 'сброс', 'Обнулить очки у всех игроков?'],
  go: ['go', '', 'Идёт обычный матч. Включить в нём охоту за Звездой?'],
  plain: ['go', 'без', 'Идёт охота за Звездой. Убрать Звезду и оставить обычный матч?'],
}

const sleep = (seconds) =>
  new Promise((resolve) => setTimeout(resolve, seconds * 1000))

/**
 * readState is the match as the mod last wrote it, or undefined. The mod
 * writes rarely, so the time since then comes off whatever counts down.
 */
function readState() {
  try {
    const state = JSON.parse(readFresh('pult-state.json', aliveSeconds) ?? '')
    const age = Math.max(0, (Date.now() - state.at) / 1000)
    const later = (left) => Math.max(0, left - age)
    if (typeof state.gift === 'number') state.gift = later(state.gift)
    if (state.trouble) state.trouble.left = later(state.trouble.left)
    if (state.star && !state.star.paused) {
      if (state.star.coming > 0) state.star.coming = later(state.star.coming)
      else state.star.left = later(state.star.left)
    }
    return state
  } catch {
    return undefined
  }
}

let lastId = 0
let line = Promise.resolve()

/** order gives the mod one command and returns its answer. */
function order(name, args) {
  const run = async () => {
    lastId = Math.max(lastId + 1, Date.now())
    writeFileSync(modFile('pult.txt'), `${lastId} ${name} ${args}\n`)
    for (let wait = 0; wait < 30; wait++) {
      await sleep(0.2)
      try {
        const done = readFileSync(modFile('pult-done.txt'), 'utf8')
        const [id, ...answer] = done.split('\n')
        if (id === String(lastId)) return answer.join(' ').trim() || 'Готово.'
      } catch {
        // The mod has not answered yet.
      }
    }
    return 'Сервер игры не ответил. Он выключен, загружает карту, или на нём никого нет.'
  }
  const result = line.then(run)
  line = result.catch(() => {})
  return result
}

const clean = (text) => String(text).replace(/[\\*_~`|<>@#[\]()]/g, '\\$&')
const cut = (text, length) => [...String(text)].slice(0, length).join('')

/** clocks remembers each shown moment, so that it does not tremble. */
const clocks = new Map()

/** moment writes when something is due, and Discord counts down to it. */
function moment(name, left) {
  const at = Math.round(Date.now() / 1000 + left)
  const before = clocks.get(name)
  if (before === undefined || Math.abs(before - at) > 3) clocks.set(name, at)
  return `<t:${clocks.get(name)}:R>`
}

const clock = (seconds) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

function describe(state, last) {
  const lines = ['## Пульт']
  if (state === undefined) {
    lines.push('Сервер игры не отвечает: он выключен, загружает карту, или на нём никого нет.')
  } else {
    lines.push(`**${modes[state.mode] ?? state.mode}**`)
    if (state.needsNew) lines.push('После пряток сначала нажми «Новый матч».')
    const { star, trouble } = state
    if (star !== undefined && star !== null && state.mode === 'hunt') {
      if (star.coming > 0) lines.push(`Раунд ${star.round}: Звезда появится ${moment('star', star.coming)}. Победы ${star.wins?.join(':')}.`)
      const where = star.carrier
        ? `у игрока ${clean(star.carrier)}`
        : star.fallen
          ? 'лежит на земле'
          : 'в центре'
      if (!(star.coming > 0)) lines.push(
        `Звезда ${where}. Раунд ${star.round}, победы ${star.wins?.join(':')}. Держали: команда 1 ${clock(star.score[0])}, команда 2 ${clock(star.score[1])}. Раунд закончится ${moment('hunt', star.left)}.`,
      )
    }
    if (trouble) lines.push(`Беда «${trouble.name}», закончится ${moment(`trouble ${trouble.name}`, trouble.left)}.`)
    if (typeof state.gift === 'number') lines.push(`Подарки и уголь ${moment('gift', state.gift)}.`)
    if (state.seats?.guarded) {
      lines.push(`Зрителей ${state.seats.viewers} из ${state.seats.limit}. ${state.seats.closed ? 'Новых впускает только по коду.' : 'Коды выключены.'}`)
    }
    for (const [team, title] of [
      [2, 'Команда 1'],
      [3, 'Команда 2'],
    ]) {
      const names = state.players
        .filter((who) => who.team === team)
        .map((who) => `${clean(cut(who.name, 24))} (очков ${who.points}${who.away ? ', вышел' : ''})${who.streamer || who.host ? ' 🎥' : who.friend ? ' 💎' : ''}`)
      if (names.length > 0) lines.push(`${title}: ${names.join(', ')}`)
    }
  }
  if (last !== undefined) lines.push(`-# ${last}`)
  return cut(lines.join('\n'), 1990)
}

const row = (...components) => ({ type: 1, components })
const button = (id, label, style = 2) => ({ type: 2, style, label, custom_id: id })
const select = (id, placeholder, options) => ({
  type: 3,
  custom_id: id,
  placeholder,
  options,
})

/** createPult makes the panel; call sends one request to Discord. */
export function createPult({ call, say, channel, troubles, queue }) {
  /** turn goes into the menus' ids, so a menu forgets what was chosen. */
  let turn = 0
  let last
  let post
  let shown

  /** places says how many viewers there is room for. */
  function places() {
    const seats = readState()?.seats
    if (!seats?.guarded) return ''
    return `Свободных мест: ${Math.max(0, seats.limit - seats.viewers)} (обновляется раз в полминуты). `
  }

  function panel() {
    const state = readState()
    const people = (state?.players ?? []).slice(0, 25)
    const menus = [
      select(
        `p:trouble:${turn}`,
        'Наслать беду на всех',
        Object.entries(troubles)
          .filter(([name]) => state?.mode !== 'plain' || name !== 'звезда')
          .map(([name, text]) => ({ label: text, value: name })),
      ),
      ...(people.length === 0
        ? []
        : [
            select(
              `p:player:${turn}`,
              'Выбрать игрока: очки, подарок, уголь, роль в прятках',
              people.map((who) => ({
                label: cut(who.name, 80) || `Игрок ${who.slot}`,
                value: String(who.slot),
                description: `Очков: ${who.points}`,
              })),
            ),
          ]),
      select(`p:set:${turn}`, 'Настройки', [
        ...Object.entries(numbers).map(([key, [, , label]]) => ({
          label,
          value: key,
        })),
        { label: 'Обнулить очки у всех', value: 'clear' },
      ]),
    ]
    return {
      content: describe(state, last),
      allowed_mentions: { parse: [] },
      components: [
        row(
          button('p:plain', 'Обычный 6 на 6', 1),
          button('p:go', 'Охота за Звездой', 1),
          button('p:hide', 'Прятки', 1),
          state?.sides === false
            ? button('p:apart', 'Стримеры против зрителей')
            : button('p:mixed', 'Не разводить по командам'),
        ),
        row(
          button('p:stop', 'Пауза', 4),
          button('p:new', 'Новый матч', 4),
          ...(queue() ? [button('p:call', 'Позвать зрителей', 3)] : []),
          button('p:release', 'Отпустить зрителей'),
          state?.seats?.closed
            ? button('p:open', 'Выключить коды')
            : button('p:close', 'Впускать по кодам'),
        ),
        ...menus.map((menu) => row(menu)),
      ],
    }
  }

  async function check() {
    const found = await call('GET', `/channels/${channel}`)
    const everyone = found.permission_overwrites?.find(
      ({ id }) => id === found.guild_id,
    )
    if ((BigInt(everyone?.deny ?? 0) & viewChannel) === 0n) {
      throw new Error(
        'Канал пульта видят все. Сделай его закрытым, иначе пульта не будет.',
      )
    }
  }

  /** show puts the panel up, or brings it up to date. */
  async function show() {
    const next = panel()
    const text = JSON.stringify(next)
    if (post !== undefined && text === shown) return
    if (post !== undefined) {
      try {
        await call('PATCH', `/channels/${channel}/messages/${post}`, next)
        shown = text
        return
      } catch (error) {
        if (!error.message.includes(' 404 ')) throw error
        post = undefined
      }
    }
    await check()
    ;({ id: post } = await call('POST', `/channels/${channel}/messages`, next))
    shown = text
    writeFileSync(idFile, post)
  }

  let showing = Promise.resolve()
  function refresh() {
    showing = showing.then(show).catch((error) => say('пульт:', error.message))
    return showing
  }

  /** run keeps the panel up to date for as long as the bot works. */
  async function run() {
    // The old panel's buttons still work, but two panels confuse.
    try {
      const old = readFileSync(idFile, 'utf8').trim()
      if (old) await call('DELETE', `/channels/${channel}/messages/${old}`)
    } catch {
      // There was none, or someone deleted it.
    }
    for (;;) {
      await refresh()
      await sleep(refreshSeconds)
    }
  }

  const reply = (event, type, data) =>
    call('POST', `/interactions/${event.id}/${event.token}/callback`, { type, data })

  /** fade takes the answer to a press away, so that answers do not pile up. */
  function fade(event, seconds) {
    const path = `/webhooks/${event.application_id}/${event.token}/messages/@original`
    // It may be gone already, when a button on it was pressed since.
    setTimeout(() => call('DELETE', path).catch(() => {}), seconds * 1000)
  }

  async function whisper(event, content, components = []) {
    await reply(event, 4, {
      content,
      components,
      flags: hidden,
      allowed_mentions: { parse: [] },
    })
    fade(event, components.length > 0 ? menuSeconds : troubleSeconds)
  }

  /** act runs an order, or a function in its place, and tells the presser, and the panel, how it went. */
  async function act(event, label, name, args, update = false) {
    // Discord wants an answer in three seconds, and the mod may need more.
    await reply(event, update ? 6 : 5, update ? undefined : { flags: hidden })
    const answer = await (typeof args === 'function' ? args() : order(name, args))
    const who = event.member?.nick ?? event.member?.user?.global_name ?? event.member?.user?.username ?? 'Модер'
    say(`пульт: ${who}: ${label}: ${answer}`)
    last = `${clean(who)}: ${clean(label)}. ${clean(answer)}`
    turn++
    await call('PATCH', `/webhooks/${event.application_id}/${event.token}/messages/@original`, {
      content: `**${clean(label)}**\n${clean(answer)}`,
      components: [],
      allowed_mentions: { parse: [] },
    })
    fade(event, refusal.test(answer) ? troubleSeconds : doneSeconds)
    // The mod writes the match right after an order.
    await refresh()
  }

  function ask(event, key) {
    return whisper(event, risky[key][2], [
      row(button(`p:yes:${key}`, 'Да', 4), button('p:no', 'Отмена')),
    ])
  }

  /** personOf finds a player and refuses one who took a leaver's place. */
  function personOf(slot, name) {
    const who = readState()?.players.find((each) => String(each.slot) === slot)
    return who !== undefined && (name === undefined || cut(who.name, 20) === name)
      ? who
      : undefined
  }

  function playerCard(event, slot) {
    const who = personOf(slot)
    if (who === undefined) return whisper(event, 'Этот игрок уже вышел.')
    const id = (what) => `p:do:${slot}:${what}:${cut(who.name, 20)}`
    return whisper(event, `**${clean(who.name)}**, очков: ${who.points}`, [
      row(
        button(id('plus'), '+1 очко', 3),
        button(id('minus'), '−1 очко'),
        button(id('gift'), 'Случайный подарок', 1),
        button(id('curse'), 'Случайный уголь', 4),
      ),
      row(
        select(
          id('card'),
          'Подарок или уголь на выбор',
          Object.entries(cards).map(([value, [, label]]) => ({ label, value })),
        ),
      ),
      row(
        button(id('seek'), 'Прятки: он ищет'),
        button(id('hide'), 'Прятки: он прячется'),
        button(id('center'), 'Звезда ждёт там, где он стоит'),
      ),
      ...(who.host || who.bot
        ? []
        : [
            row(
              button(id('streamer'), who.streamer ? 'Убрать отметку «Стример»' : 'Стример: место всегда есть', 3),
              button(id('friend'), who.friend ? 'Убрать «Блат»' : 'Блат: зритель без кода', 3),
              button(id('kick'), 'Выгнать на 10 минут', 4),
            ),
          ]),
    ])
  }

  function playerAction(event, [slot, what, ...rest]) {
    const who = personOf(slot, rest.join(':'))
    if (who === undefined) return whisper(event, 'Этот игрок уже вышел.')
    const name = who.name
    const run = (label, order, args) => act(event, `${name}: ${label}`, order, args, true)
    switch (what) {
      case 'plus':
        return run('+1 очко', 'points', `#${slot} ${who.points + 1}`)
      case 'minus':
        return run('−1 очко', 'points', `#${slot} ${Math.max(0, who.points - 1)}`)
      case 'gift':
        return run('подарок', 'gift', `#${slot}`)
      case 'curse':
        return run('уголь', 'curse', `#${slot}`)
      case 'card': {
        const card = event.data.values?.[0]
        const [order, label] = cards[card] ?? []
        if (order === undefined) return whisper(event, 'Такого подарка нет.')
        return run(label, order, `#${slot} ${card}`)
      }
      case 'seek':
        return run('начать прятки, он ищет', 'прятки', `ищу #${slot}`)
      case 'hide':
        return run('начать прятки, он прячется', 'прятки', `прячусь #${slot}`)
      case 'streamer':
        return run('стример', 'streamer', `#${slot}`)
      case 'friend':
        return run('блат', 'friend', `#${slot}`)
      case 'kick':
        return run('выгнать', 'kick', `#${slot}`)
      case 'center':
        return run('Звезда ждёт на его месте', 'center', `#${slot}`)
    }
  }

  function askNumber(event, key) {
    if (key === 'clear') return ask(event, key)
    const [, , label, least, most] = numbers[key]
    return reply(event, 9, {
      custom_id: `p:num:${key}`,
      title: cut(label, 45),
      components: [
        row({
          type: 4,
          custom_id: 'number',
          style: 1,
          label: `Число от ${least} до ${most}`,
          min_length: 1,
          max_length: 4,
        }),
      ],
    })
  }

  function setNumber(event, key) {
    const [name, words, label, least, most] = numbers[key]
    const text = event.data.components?.[0]?.components?.[0]?.value?.trim()
    const value = Number(text)
    if (!/^\d+$/.test(text ?? '') || value < least || value > most) {
      return whisper(event, `Нужно число от ${least} до ${most}.`)
    }
    return act(event, `${label}: ${value}`, name, `${words}${value}`)
  }

  /** pressed answers a press on the panel or on what it opened. */
  async function pressed(event) {
    if (event.channel_id !== channel) return
    const [, what, ...rest] = event.data.custom_id.split(':')
    const [chosen] = event.data.values ?? []
    const mode = readState()?.mode
    switch (what) {
      case 'plain':
        if (mode === 'hunt') return ask(event, 'plain')
        return act(event, 'Обычный 6 на 6', 'go', 'без')
      case 'go':
        if (mode === 'plain') return ask(event, 'go')
        return act(event, 'Охота за Звездой', 'go', '')
      case 'hide':
        return act(event, 'Прятки', 'прятки', '')
      case 'apart':
        return act(event, 'Стримеры против зрителей', 'sides', 'on')
      case 'mixed':
        return act(event, 'Не разводить по командам', 'sides', 'off')
      case 'open':
        return act(event, 'Выключить коды', 'door', 'off')
      case 'close':
        return act(event, 'Впускать по кодам', 'door', 'on')
      case 'call':
        if (!queue()) return
        return whisper(event, `В очереди: ${queue().size()}. ${places()}Сколько позвать?`, [
          row(
            select(
              'p:next',
              'Сколько человек',
              [1, 2, 3, 4, 5, 6].map((count) => ({ label: String(count), value: String(count) })),
            ),
          ),
        ])
      case 'next':
        if (!queue()) return
        return act(event, `Позвать зрителей: ${chosen}`, undefined, () => queue().next(Number(chosen)), true)
      case 'release':
      case 'stop':
      case 'new':
        return ask(event, what)
      case 'yes': {
        const [name, args] = risky[rest[0]] ?? []
        if (name === undefined) return
        const label = { release: 'Отпустить зрителей', stop: 'Пауза', new: 'Новый матч', clear: 'Обнулить очки', go: 'Охота за Звездой', plain: 'Обычный 6 на 6' }[rest[0]]
        return act(event, label, name, args, true)
      }
      case 'no':
        await reply(event, 7, { content: 'Отменено.', components: [] })
        return fade(event, 1)
      case 'trouble':
        if (!(chosen in troubles)) return
        return act(event, `Беда «${chosen}»`, 'беда', chosen)
      case 'player':
        turn++
        return playerCard(event, chosen)
      case 'do':
        return playerAction(event, rest)
      case 'set':
        turn++
        return askNumber(event, chosen)
      case 'num':
        return rest[0] in numbers ? setNumber(event, rest[0]) : undefined
    }
  }

  return { run, pressed, order }
}
