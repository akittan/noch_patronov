// border draws the edge of the zone where the Star pays: two dashed golden
// lines across the map, one on each side of the middle. Each piece is square
// glyphs of world text, once flat on the street and once upright, facing the
// middle, so the edge shows from a distance too. The lines follow the
// streets, so they are measured and laid a few pieces per frame.
import { createText, log, type Vector, type WorldObject } from 'modlock'

import { acrossField, streetUnder } from './field'

const gold = 0xffc23dff

/** reachAcross is how far to each side of the middle the lines are tried. */
const reachAcross = 9000

/** step is the length of one piece of a line. */
const step = 256

/** maxRise is the highest step between two spots that a piece still spans. */
const maxRise = 160

/** A square glyph advances 1.975 units at scale 1, so 16.2 makes it 32. */
const dashes = '■■■■■■　　'
const dashScale = 16.2

/** uprightHeight is how high over the street the upright line's middle is. */
const uprightHeight = 50

/** perFrame is how many pieces one frame lays. */
const perFrame = 2

/** Side is one of the two lines: toward team 2's base or team 3's. */
type Side = -1 | 1

let made: WorldObject[] = []

/** plan is the work left: a line and a place across the map. */
let plan: { side: Side; across: number }[] = []

/** last is the street at the place before, for the piece between the two. */
let last: Vector | undefined

/** zoneDepth is where the lines lie, as a part of each half. */
let zoneDepth = 0
let up = false
/** drawn has a mark for each piece, # laid or . skipped, for the log. */
let drawn = ''

/** raiseBorder starts laying the lines at a depth, unless they stand. */
export function raiseBorder(depth: number): void {
  if (up) return
  up = true
  zoneDepth = depth
  drawn = ''
  last = undefined
  plan = []
  for (const side of [-1, 1] as const) {
    for (let across = -reachAcross; across <= reachAcross; across += step) {
      plan.push({ side, across })
    }
  }
}

/** tickBorder lays the next few pieces. Call it every frame. */
export function tickBorder(): void {
  if (plan.length === 0) return
  for (const { side, across } of plan.splice(0, perFrame)) {
    if (across === -reachAcross) {
      last = undefined
      drawn += ' '
    }
    const spot = acrossField(side * zoneDepth, across)
    const at = spot && streetUnder(spot)
    const whole =
      at !== undefined && last !== undefined && lay(last, at, side)
    drawn += whole ? '#' : '.'
    last = at
  }
  if (plan.length === 0) log(`zone border:${drawn}`)
}

/** lay draws the piece between two spots, unless the step is too high. */
function lay(from: Vector, to: Vector, side: Side): boolean {
  if (Math.abs(to.z - from.z) > maxRise) return false
  strip(from, to, 6, 0)

  // Upright text reads from its left, so for a viewer in the middle the line
  // toward team 3 runs the other way.
  if (side === 1) strip(to, from, uprightHeight, 90)
  else strip(from, to, uprightHeight, 90)
  return true
}

/** strip writes the dashes from one spot to another, rise over the street. */
function strip(from: Vector, to: Vector, rise: number, roll: number): void {
  const degrees = 180 / Math.PI
  const text = createText({
    text: dashes,
    position: { ...from, z: from.z + rise },
    // The text runs forward, and a positive pitch points down.
    facing: {
      pitch: -Math.atan2(to.z - from.z, step) * degrees,
      yaw: Math.atan2(to.y - from.y, to.x - from.x) * degrees,
      roll,
    },
    fontSize: 100,
    scale: dashScale,
    color: gold,
    align: 'left',
    verticalAlign: 'center',
  })
  if (text !== undefined) made.push(text)
}

/** dropBorder takes the lines away. */
export function dropBorder(): void {
  for (const text of made) text.remove()
  forgetBorder()
}

/** forgetBorder drops the record after a map change removed everything. */
export function forgetBorder(): void {
  made = []
  plan = []
  last = undefined
  up = false
}
