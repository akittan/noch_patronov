// lag writes to the server's log how often the server stood still, so a jump
// of everyone's ping can be told from a bad connection. Players see a high
// ping when the server's frames come late.
import { log } from 'modlock'

/** late is the time between two frames, in milliseconds, that counts. */
const late = 60

/** asleep is a gap so long that the server was loading or empty. */
const asleep = 5000

/** newsSeconds is how often the log hears of late frames. */
const newsSeconds = 60

let last: number | undefined
let began = 0
let stalls = 0
let longest = 0
let slowest = 0
let toldAt = 0

/** frameBegins marks the start of the mod's work in a frame. */
export function frameBegins(): void {
  began = Date.now()
  const gap = began - (last ?? began)
  last = began
  if (gap > late && gap < asleep) {
    stalls++
    longest = Math.max(longest, gap)
  }
}

/** frameEnds marks its end, and logs the last minute if it had late frames. */
export function frameEnds(): void {
  const time = Date.now()
  slowest = Math.max(slowest, time - began)
  if (time - toldAt < newsSeconds * 1000) return
  if (toldAt !== 0 && stalls > 0) {
    log(
      `lag: ${stalls} late frames in a minute, the longest ${longest} ms; the mod's slowest frame ${slowest} ms`,
    )
  }
  toldAt = time
  stalls = 0
  longest = 0
  slowest = 0
}
