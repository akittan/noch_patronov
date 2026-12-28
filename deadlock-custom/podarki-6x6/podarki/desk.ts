// desk lets the host's control page (pult.mjs) run the host's commands without
// the game's chat, and shows it the match. The page writes one line to
// pult.txt in the mod's files directory: a number that is new for each order,
// the command and its words, as in "1766870000000 gift #3 item". The answer
// appears in pult-done.txt as the number and what the command said. The match
// is written to pult-state.json every few seconds.
import { log, readFile, writeFile } from 'modlock'

/** freshSeconds is how old an order may be. The number is its time. */
const freshSeconds = 10

/**
 * beatSeconds is how often the match is written. The game waits for each
 * write, which can take long on a rented server, so it is not often.
 */
const beatSeconds = 10

let seen: string | undefined
let sinceBeat = beatSeconds

/** read returns the order in the file, once its line is written to the end. */
function read(): { id: string; name: string; args: string } | undefined {
  const match = /^(\d+) (\S+) ?(.*)\r?\n/.exec(readFile('pult.txt') ?? '')
  if (match === null) return undefined
  return { id: match[1] ?? '', name: match[2] ?? '', args: match[3] ?? '' }
}

/** checkDesk runs an order not seen before; run returns its answer. */
export function checkDesk(run: (name: string, args: string) => string): void {
  const order = read()
  if (seen === undefined) seen = order?.id ?? ''
  if (order === undefined || order.id === seen) return
  seen = order.id
  if (Math.abs(Date.now() - Number(order.id)) > freshSeconds * 1000) return
  const answer = run(order.name, order.args.trim())
  log(`desk: ${order.name} ${order.args}: ${answer || 'ok'}`)
  writeFile('pult-done.txt', `${order.id}\n${answer}\n`)
  sinceBeat = beatSeconds
}

/** showDesk writes the match; seconds is the time since the last call. */
export function showDesk(seconds: number, state: () => unknown): void {
  sinceBeat += seconds
  if (sinceBeat < beatSeconds) return
  sinceBeat = 0
  writeFile('pult-state.json', JSON.stringify(state()))
}
