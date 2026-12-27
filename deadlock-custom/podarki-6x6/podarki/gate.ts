// gate holds the match before its first minute until the host types /go. The
// server starts a match as soon as it runs, with or without players, so the
// match clock stands at zero, no creeps come and nobody can be hurt.
import { holdMatchClock, log, matchClock, players } from 'modlock'
import { set } from 'modlock/console'

let closed = false

/** sinceNews counts the seconds since the last reminder. */
let sinceNews = 0

/** watched is the seconds since the gate opened, until its one log line. */
let watched: number | undefined

/** news is false while hide and seek runs behind the closed gate. */
let news = true

export function setGateNews(wanted: boolean): void {
  news = wanted
  sinceNews = 0
}

export function gateClosed(): boolean {
  return closed
}

export function closeGate(): void {
  closed = true
  sinceNews = 0
  watched = undefined
  spawns(false)
  holdMatchClock(0)
}

export function openGate(): void {
  if (!closed) return
  closed = false
  watched = 0
  spawns(true)
  holdMatchClock()
}

function spawns(enabled: boolean): void {
  set('citadel_trooper_spawn_enabled', enabled)
  set('citadel_neutral_spawn_enabled', enabled)
}

/** tickGate reminds waiting players, and logs whether the gate works. */
export function tickGate(dt: number): void {
  if (watched !== undefined) {
    watched += dt
    if (watched < 60) return
    watched = undefined
    report('a minute after /go')
  }
  if (!closed || !news) return
  sinceNews += dt
  if (sinceNews < 30) return
  sinceNews = 0
  report('waiting for /go')
  for (const { player, bot } of players()) {
    if (!bot) player.chat('Ждём остальных. Матч начнётся, когда ведущая напишет /go.')
  }
}

function report(when: string): void {
  log(`${when}: clock ${Math.round(matchClock() ?? -1)}`)
}
