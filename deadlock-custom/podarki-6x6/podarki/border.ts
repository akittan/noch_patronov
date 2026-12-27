// border draws a dashed circle on the streets: a golden one where the Star
// pays, and one of another color for hide and seek. Each piece is square glyphs of world text, once flat on the
// street and once upright, facing the middle, so the circle shows from a
// distance too. The line follows the streets, so it is measured and laid a
// few pieces per frame.
import { createText, log, type Vector, type WorldObject } from 'modlock'

import { streetUnder } from './field'

const gold = 0xffc23dff

/** pieceLength is about how long one piece of the circle is. */
const pieceLength = 256

/** maxRise is the highest step that a piece slopes over; past it, it is level. */
const maxRise = 160

/**
 * A square glyph advances 1.975 units at scale 1, so a piece of 8 glyphs is
 * 15.8 units long for each unit of scale.
 */
const dashes = '■■■■■■　　'
const lengthPerScale = 15.8

/** uprightHeight is how high over the street the upright line's middle is. */
const uprightHeight = 50

/** perFrame is how many pieces one frame lays. */
const perFrame = 2

interface Circle {
  readonly middle: Vector
  readonly radius: number
  readonly color: number
  /** count is how many pieces the circle has. */
  readonly count: number
}

let circle: Circle | undefined
let made: WorldObject[] = []

/** next is the end of the piece to lay next, counted round the circle. */
let next = 0

/** last is the street under the piece's start, if there is one. */
let last: Vector | undefined

/** drawn has a mark for each piece, # laid or . skipped, for the log. */
let drawn = ''

/** raiseBorder starts laying a circle, unless the same one stands. */
export function raiseBorder(
  middle: Vector,
  radius: number,
  color = gold,
): void {
  if (
    circle !== undefined &&
    circle.radius === radius &&
    circle.color === color &&
    circle.middle.x === middle.x &&
    circle.middle.y === middle.y
  ) {
    return
  }
  dropBorder()
  const count = Math.max(12, Math.round((2 * Math.PI * radius) / pieceLength))
  circle = { middle, radius, color, count }
}

/** tickBorder lays the next few pieces. Call it every frame. */
export function tickBorder(): void {
  for (let piece = 0; piece < perFrame; piece++) {
    if (circle === undefined || next > circle.count) return
    const { middle, radius, color, count } = circle
    const angle = (2 * Math.PI * next) / count
    const at = streetUnder({
      x: middle.x + radius * Math.cos(angle),
      y: middle.y + radius * Math.sin(angle),
      z: middle.z,
    })
    if (next > 0) {
      if (last !== undefined && at !== undefined) {
        lay(last, at, color)
        drawn += '#'
      } else drawn += '.'
    }
    last = at
    if (next++ === count) log(`zone border, radius ${radius}: ${drawn}`)
  }
}

/** lay draws the piece between two spots on the street. */
function lay(from: Vector, to: Vector, color: number): void {
  const end = Math.abs(to.z - from.z) > maxRise ? { ...to, z: from.z } : to
  strip(from, end, 6, 0, color)

  // Upright text reads from its left. The circle goes counterclockwise, which
  // is right to left for a viewer in the middle, so the text runs back.
  strip(end, from, uprightHeight, 90, color)
}

/** strip writes the dashes from one spot to another, rise over the street. */
function strip(
  from: Vector,
  to: Vector,
  rise: number,
  roll: number,
  color: number,
): void {
  const degrees = 180 / Math.PI
  const flat = Math.hypot(to.x - from.x, to.y - from.y)
  const text = createText({
    text: dashes,
    position: { ...from, z: from.z + rise },
    // The text runs forward, and a positive pitch points down.
    facing: {
      pitch: -Math.atan2(to.z - from.z, flat) * degrees,
      yaw: Math.atan2(to.y - from.y, to.x - from.x) * degrees,
      roll,
    },
    fontSize: 100,
    scale: Math.hypot(flat, to.z - from.z) / lengthPerScale,
    color,
    align: 'left',
    verticalAlign: 'center',
  })
  if (text !== undefined) made.push(text)
}

/** dropBorder takes the circle away. */
export function dropBorder(): void {
  for (const text of made) text.remove()
  forgetBorder()
}

/** forgetBorder drops the record after a map change removed everything. */
export function forgetBorder(): void {
  circle = undefined
  made = []
  next = 0
  last = undefined
  drawn = ''
}
