// queue is the waiting list for the viewers: one message with buttons in a
// public Discord channel. The moderator calls the next ones on the control
// panel. The bot then names them in the channel, and only they can see the
// server's address and a code that lets one person in. Whoever has not played yet goes first.
import { randomInt } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const file = join(import.meta.dirname, 'queue.json')

/** hidden is the flag of an answer that only the person who pressed sees. */
const hidden = 64

/** calledSeconds is how long the address stays open to a called person. */
const calledSeconds = 20 * 60

/** shownNames is how many people the message names. */
const shownNames = 25

const clean = (text) =>
  [...String(text)].slice(0, 32).join('').replace(/[\\*_~`|<>@#[\]()]/g, '\\$&')

function load() {
  try {
    const { waiting, played, called, post } = JSON.parse(readFileSync(file, 'utf8'))
    return { waiting, played, called, post }
  } catch {
    // waiting holds people in the order they came, played how often each was
    // called, and called the code of each and until when they may see it.
    return { waiting: [], played: {}, called: {}, post: undefined }
  }
}

/** createQueue makes the waiting list; call sends one request to Discord. */
export function createQueue({ call, say, channel, address, order }) {
  const state = load()
  const save = () => writeFileSync(file, JSON.stringify(state))

  /** ordered puts those who played less often first. */
  const ordered = () =>
    state.waiting
      .map((who, at) => ({ ...who, at, times: state.played[who.id] ?? 0 }))
      .sort((a, b) => a.times - b.times || a.at - b.at)

  function message() {
    const list = ordered()
    const names = list
      .slice(0, shownNames)
      .map(({ name }, at) => `${at + 1}. ${clean(name)}`)
    if (list.length > shownNames) names.push(`и ещё ${list.length - shownNames}`)
    return {
      content: [
        '## Очередь на игру со стримерами',
        'Нажми «Хочу играть». Когда придёт твоя очередь, бот позовёт тебя здесь. Кто ещё не играл, идёт раньше.',
        '',
        ...(names.length > 0 ? names : ['Пока никого нет.']),
      ].join('\n'),
      allowed_mentions: { parse: [] },
      components: [
        {
          type: 1,
          components: [
            { type: 2, style: 3, label: 'Хочу играть', custom_id: 'q:join' },
            { type: 2, style: 2, label: 'Выйти из очереди', custom_id: 'q:leave' },
          ],
        },
      ],
    }
  }

  /** put shows the list anew at the bottom of the channel. */
  async function put() {
    const old = state.post
    ;({ id: state.post } = await call('POST', `/channels/${channel}/messages`, message()))
    save()
    if (old) await call('DELETE', `/channels/${channel}/messages/${old}`).catch(() => {})
  }

  let changed = false
  let working = Promise.resolve()

  /** show brings the message up to date, once for many presses at a time. */
  function show() {
    if (changed) return
    changed = true
    working = working
      .then(() => new Promise((resolve) => setTimeout(resolve, 1500)))
      .then(async () => {
        changed = false
        await call('PATCH', `/channels/${channel}/messages/${state.post}`, message())
      })
      .catch((error) => {
        changed = false
        if (error.message.includes(' 404 ')) return put()
        throw error
      })
      .catch((error) => say('очередь:', error.message))
  }

  const whisper = (event, content) =>
    call('POST', `/interactions/${event.id}/${event.token}/callback`, {
      type: 4,
      data: { content, flags: hidden, allowed_mentions: { parse: [] } },
    })

  /** pressed answers a press on the list or on a call. */
  async function pressed(event) {
    const user = event.member?.user ?? event.user
    if (user === undefined) return
    const at = state.waiting.findIndex(({ id }) => id === user.id)
    switch (event.data.custom_id) {
      case 'q:join': {
        if (at < 0) {
          const name = event.member?.nick ?? user.global_name ?? user.username
          state.waiting.push({ id: user.id, name })
          save()
          show()
        }
        const place = ordered().findIndex(({ id }) => id === user.id) + 1
        return whisper(event, `Ты в очереди, место ${place}. Заранее открой Deadlock и следи за этим каналом.`)
      }
      case 'q:leave':
        if (at >= 0) {
          state.waiting.splice(at, 1)
          save()
          show()
        }
        return whisper(event, 'Тебя нет в очереди.')
      case 'q:address':
        if (Date.now() > (state.called[user.id]?.until ?? 0)) {
          return whisper(event, 'Адрес только для тех, кого сейчас позвали.')
        }
        return whisper(
          event,
          `1. Открой Deadlock, нажми F7 и вставь:\n\`\`\`\nconnect ${address}\n\`\`\`\n2. На сервере напиши в чат игры свой код: **${state.called[user.id].code}**\nКод на одного человека, никому его не показывай.`,
        )
    }
  }

  /** next calls the first people of the list and returns what happened. */
  async function next(count) {
    const chosen = ordered().slice(0, count)
    if (chosen.length === 0) return 'В очереди никого нет.'
    const codes = new Set()
    while (codes.size < chosen.length) codes.add(String(randomInt(10000, 100000)))
    const answer = await order('codes', [...codes].join(' '))
    if (!answer.startsWith('Коды приняты')) return `Никого не позвала. ${answer}`
    const list = [...codes]
    for (const [at, { id }] of chosen.entries()) {
      state.called[id] = { code: list[at], until: Date.now() + calledSeconds * 1000 }
      state.played[id] = (state.played[id] ?? 0) + 1
    }
    await call('POST', `/channels/${channel}/messages`, {
      content: `${chosen.map(({ id }) => `<@${id}>`).join(' ')}\nВаша очередь играть! Адрес и твой личный код по кнопке, их видишь только ты. Заходите в ближайшие минуты.`,
      allowed_mentions: { users: chosen.map(({ id }) => id) },
      components: [
        {
          type: 1,
          components: [
            { type: 2, style: 1, label: 'Показать адрес и код', custom_id: 'q:address' },
          ],
        },
      ],
    })
    const gone = new Set(chosen.map(({ id }) => id))
    state.waiting = state.waiting.filter(({ id }) => !gone.has(id))
    save()
    await put().catch((error) => say('очередь:', error.message))
    return `Позвала: ${chosen.map(({ name }) => name).join(', ')}. Осталось в очереди: ${state.waiting.length}.`
  }

  return {
    pressed,
    next,
    size: () => state.waiting.length,
    run: () => put().catch((error) => say('очередь:', error.message)),
  }
}
