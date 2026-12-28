// votes lets a program outside the game, such as a chat bot, start the trouble
// the viewers chose. It writes one line to vote.txt in the mod's files
// directory: a number that is new for each vote, a space and the trouble's
// name, as in "7 небо". The answer appears in vote-done.txt as "7 ok", or as
// "7" and the reason the trouble did not start.
//
// While a match runs, match.txt says "on", or "plain" for one without the
// Star. The program tells a server that died by pult-state.json, which is
// written again every half a minute (desk.ts).
import { log, readFile, writeFile } from 'modlock'

import { startTrouble } from './troubles'

/** seen is the last vote's number, or undefined before the first look. */
let seen: string | undefined

/** skipOldVote ignores the vote an earlier match left in the file. */
export function skipOldVote(): void {
  seen = read()?.id ?? ''
}

function read(): { id: string; name: string } | undefined {
  const match = /^\s*(\d+)\s+(\S+)\s*$/.exec(readFile('vote.txt') ?? '')
  return match === null ? undefined : { id: match[1] ?? '', name: match[2] ?? '' }
}

/** checkVotes starts the trouble of a vote not seen before. */
export function checkVotes(open: boolean): void {
  if (seen === undefined) skipOldVote()
  const vote = read()
  if (vote === undefined || vote.id === seen) return
  seen = vote.id
  const problem = open ? startTrouble(vote.name) : 'Матч ещё не начат.'
  log(`vote ${vote.id} ${vote.name}:`, problem ?? 'ok')
  writeFile('vote-done.txt', `${vote.id} ${problem ?? 'ok'}\n`)
}

let told = ''

/** tellMatch keeps match.txt true, and writes it only when it changes. */
export function tellMatch(playing: 'hunt' | 'plain' | undefined): void {
  const state =
    playing === undefined ? 'off' : playing === 'plain' ? 'plain' : 'on'
  if (state !== told && writeFile('match.txt', `${state}\n`)) told = state
}
