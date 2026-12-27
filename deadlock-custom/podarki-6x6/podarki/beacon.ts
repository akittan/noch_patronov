// beacon marks the Star so it shows from far off on an unmodded client: big
// words that face each viewer, a turning star that glows through walls and,
// while nobody carries it, a tall golden beam. The beam runs between
// two named points that ride empty effects, because the game draws a beam
// only between named points, and moving the effects moves the beam.
import {
  createEntity,
  createModel,
  createParticle,
  createText,
  fireInput,
  type Entity,
  type Vector,
  type WorldObject,
} from 'modlock'

/** gold is the color of the words and the beam, as 0xRRGGBBAA. */
const gold = 0xffc23dff

/** beamHeight takes the beam over the roofs. */
const beamHeight = 3000

/** beamWidth is the beam's thickness in world units. */
const beamWidth = 24

const emptyEffect = 'particles/generic/null.vpcf'
const beamMaterial = 'materials/physics/wireframe_basic.vmat'

/** The star and the pillar of light come with the game, so guests have them. */
const starModel = 'models/particle/events_christmas_star.vmdl'
const pillarEffect = 'particles/generic/idol_pickup_aura_pillar.vpcf'

/** starScale multiplies the star model's own size. */
const starScale = 2

/** turnPerCall is how many degrees the star turns each time it is shown. */
const turnPerCall = 2

/** beaconResources are what the beacon draws with, for the mod's precache. */
export const beaconResources = [
  emptyEffect,
  beamMaterial,
  starModel,
  pillarEffect,
]

/** Sign is what the beacon shows and where. */
export interface Sign {
  /** foot is the ground under the Star or the carrier's feet. */
  readonly foot: Vector
  readonly text: string
  /** rise is how far over the foot the words float. */
  readonly rise: number
  /** starRise is how far over the foot the star hangs. */
  readonly starRise: number
  /** beam stands the beam and the pillar of light on the foot. */
  readonly beam: boolean
  /** scale multiplies the size of the words. */
  readonly scale: number
}

let words: WorldObject | undefined
let shown: Sign | undefined
let star: WorldObject | undefined
let pillar: WorldObject | undefined
let turn = 0

/** ends are the effects under the beam's two ends, the low one first. */
let ends: WorldObject[] = []

/** parts are the points and the beam, which follow the ends. */
let parts: Entity[] = []

/**
 * beamsRaised picks the next beam's names from a few pairs. The game keeps
 * every name it has seen, so they must repeat, but not at once: a removed
 * point is still there for a moment.
 */
let beamsRaised = 0

function up(at: Vector, by: number): Vector {
  return { x: at.x, y: at.y, z: at.z + by }
}

/** showBeacon puts the beacon at a sign, or moves the one that stands. */
export function showBeacon(sign: Sign): void {
  // The words cannot change size, so a new size takes new words.
  if (words !== undefined && shown?.scale !== sign.scale) {
    words.remove()
    words = undefined
  }
  if (words === undefined) {
    words = createText({
      text: sign.text,
      position: up(sign.foot, sign.rise),
      fontSize: 100,
      scale: sign.scale,
      color: gold,
      faceCamera: true,
      align: 'center',
    })
  } else {
    words.move(up(sign.foot, sign.rise))
    if (shown?.text !== sign.text) words.setText(sign.text)
  }
  shown = sign

  turn = (turn + turnPerCall) % 360
  const starAt = up(sign.foot, sign.starRise)
  const facing = { pitch: 0, yaw: turn, roll: 0 }
  if (star === undefined) {
    star = createModel({
      resource: starModel,
      position: starAt,
      facing,
      scale: starScale,
      color: gold,
      glow: true,
    })
  } else {
    star.move(starAt, facing)
  }

  if (!sign.beam) {
    dropBeam()
    return
  }
  if (parts.length === 0) raiseBeam(sign.foot)
  pillar?.move(sign.foot)
  ends[0]?.move(sign.foot)
  ends[1]?.move(up(sign.foot, beamHeight))
}

/** raiseBeam makes the beam. A part the game refuses is left out. */
function raiseBeam(foot: Vector): void {
  const pair = beamsRaised++ % 4
  const names = [`podarki_low_${pair}`, `podarki_high_${pair}`] as const
  pillar = createParticle({ resource: pillarEffect, position: foot })
  names.forEach((name, index) => {
    const position = up(foot, index * beamHeight)
    const end = createParticle({ resource: emptyEffect, position })
    if (end === undefined) return
    ends.push(end)
    const point = createEntity({
      designerName: 'info_particle_system',
      subclass: '',
      team: 0,
      position,
      keyValues: [{ key: 'targetname', value: { text: name } }],
    })
    if (point === undefined) return
    parts.push(point)
    fireInput(point.entity, 'SetParent', { text: '!activator' }, end.entity)
  })
  const beam = createEntity({
    designerName: 'env_beam',
    subclass: '',
    team: 0,
    position: foot,
    keyValues: [
      { key: 'LightningStart', value: { text: names[0] } },
      { key: 'LightningEnd', value: { text: names[1] } },
      { key: 'texture', value: { text: beamMaterial } },
      { key: 'BoltWidth', value: { number: beamWidth } },
      { key: 'NoiseAmplitude', value: { number: 0 } },
      { key: 'TextureScroll', value: { integer: 0 } },
      { key: 'life', value: { number: 0 } },
      { key: 'rendercolor', value: { color: gold } },
      { key: 'renderamt', value: { integer: 255 } },
      { key: 'spawnflags', value: { integer: 1 } },
    ],
    transmitAlways: true,
  })
  if (beam !== undefined) parts.push(beam)
}

/** dropBeam takes the beam down before what it hangs on. */
function dropBeam(): void {
  pillar?.remove()
  for (const part of parts.reverse()) part.remove()
  for (const end of ends) end.remove()
  pillar = undefined
  ends = []
  parts = []
}

/** hideBeacon takes the beacon down. */
export function hideBeacon(): void {
  words?.remove()
  star?.remove()
  dropBeam()
  forgetBeacon()
}

/** forgetBeacon drops the record after a map change removed everything. */
export function forgetBeacon(): void {
  words = undefined
  shown = undefined
  star = undefined
  pillar = undefined
  ends = []
  parts = []
}
