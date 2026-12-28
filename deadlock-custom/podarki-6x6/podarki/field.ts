// field finds the middle of the map and tells how deep a hero stands in one
// team's half. It reads the two Patrons, so no map coordinates are written
// down here.
import {
  entityPosition,
  findEntities,
  Layers,
  log,
  readField,
  readFile,
  trace,
  type Vector,
  writeFile,
} from 'modlock'

/** Field is the line between the two bases. */
interface Field {
  readonly middle: Vector
  /** toward is the direction from the middle to team 3's base. */
  readonly toward: { readonly x: number; readonly y: number }
  /** half is the distance from the middle to either base. */
  readonly half: number
}

let field: Field | undefined

/** centerFile keeps the host's choice for the next matches. */
const centerFile = 'center.txt'

/** chosen is the spot the host picked for the Star, or undefined. */
let chosen: Vector | undefined

/** found is the middle's floor, or undefined before the survey. */
let found: Vector | undefined

/** lanesAt is the height of the lanes, measured while the Walkers stand. */
let lanesAt = 0

/** baseOf averages where one team's entities of a class stand. */
function baseOf(className: string, team: number): Vector | undefined {
  const sum = { x: 0, y: 0, z: 0 }
  let count = 0
  for (const entity of findEntities(className)) {
    if (readField(entity, 'CBaseEntity', 'm_iTeamNum', 'uint8') !== team) {
      continue
    }
    const at = entityPosition(entity)?.position
    if (at === undefined) continue
    sum.x += at.x
    sum.y += at.y
    sum.z += at.z
    count++
  }
  return count === 0
    ? undefined
    : { x: sum.x / count, y: sum.y / count, z: sum.z / count }
}

/** survey measures the map once its bases stand, and reports success. */
export function survey(): boolean {
  if (field !== undefined) return true
  for (const className of ['npc_boss_tier3', 'info_team_spawn']) {
    const a = baseOf(className, 2)
    const b = baseOf(className, 3)
    if (a === undefined || b === undefined) continue
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    if (length < 1000) continue
    field = {
      middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 },
      toward: { x: (b.x - a.x) / length, y: (b.y - a.y) / length },
      half: length / 2,
    }
    chosen = savedSpot()
    lanesAt = laneHeight(field.middle.z)
    found = streetUnder(field.middle) ?? field.middle
    log(
      `field from ${className}: half ${Math.round(field.half)}, star at`,
      where(chosen ?? found),
    )
    return true
  }
  return false
}

/** headroom is the free height a floor needs over it to be a street. */
const headroom = 250

/**
 * streetUnder finds the street under a point. The middle of the map has roofs
 * over it and rooms below, so of all floors one above the other it takes the
 * one nearest the height of the lanes, which the Walkers stand on.
 */
export function streetUnder(at: Vector): Vector | undefined {
  const [best] = floorsIn(at, lanesAt).sort(
    (a, b) => Math.abs(a - lanesAt) - Math.abs(b - lanesAt),
  )
  return best === undefined ? undefined : { ...at, z: best }
}

/** laneHeight averages the Walkers' height, or gives other without them. */
function laneHeight(other: number): number {
  const heights = [2, 3]
    .map((team) => baseOf('npc_boss_tier2', team)?.z)
    .filter((z) => z !== undefined)
  return heights.length === 0
    ? other
    : heights.reduce((sum, z) => sum + z, 0) / heights.length
}

/** floorUnder finds the first floor below a hero's feet. */
export function floorUnder(at: Vector): Vector | undefined {
  const result = trace({
    start: { ...at, z: at.z + 30 },
    end: { ...at, z: at.z - 3000 },
    layers: Layers.solid,
  })
  if (result === undefined || !('hit' in result)) return undefined
  return result.hit.startSolid ? undefined : result.hit.position
}

/** floorsIn lists the floors at a point, from the top down. */
function floorsIn(at: Vector, lanes: number): number[] {
  // Go down from floor to floor, stepping through whatever is solid.
  const floors: number[] = []
  const bottom = lanes - 2000
  let from = lanes + 3000
  let roof = Infinity
  for (let step = 0; step < 200 && from > bottom; step++) {
    const result = trace({
      start: { ...at, z: from },
      end: { ...at, z: bottom },
      layers: Layers.solid,
    })
    if (result === undefined || !('hit' in result)) break
    if (result.hit.startSolid) {
      from -= 25
      roof = from
      continue
    }
    const { z } = result.hit.position
    if (roof - z >= headroom) floors.push(z)
    from = z - 5
    roof = from
  }
  return floors
}

/** savedSpot reads the spot an earlier /center saved. */
function savedSpot(): Vector | undefined {
  const [x, y, z] = (readFile(centerFile) ?? '').trim().split(/\s+/).map(Number)
  return x !== undefined &&
    y !== undefined &&
    z !== undefined &&
    [x, y, z].every(Number.isFinite)
    ? { x, y, z }
    : undefined
}

/** where writes a point for the log and for centerFile. */
function where({ x, y, z }: Vector): string {
  return `${Math.round(x)} ${Math.round(y)} ${Math.round(z)}`
}

/** forgetField clears the measurements for a new map. */
export function forgetField(): void {
  field = undefined
  chosen = undefined
  found = undefined
  clear = undefined
}

/** chooseSpot moves the Star's spot, and saves it for the next matches. */
export function chooseSpot(spot: Vector): void {
  chosen = spot
  writeFile(centerFile, `${where(spot)}\n`)
  log('star spot chosen:', where(spot))
}

/** starSpot is where the Star waits: the host's choice or the map's middle. */
export function starSpot(): Vector | undefined {
  return chosen ?? found
}

/** rings are the distances from the Star at which a crowd may stand. */
const rings = [350, 250, 450, 150]

/** clear are the free places round the Star, or undefined before a look. */
let clear: { round: Vector; places: Vector[] } | undefined

/**
 * nearStar gives a clear street spot a few steps from the Star's spot, another
 * one for each turn from 0 on, so that a crowd spreads out.
 */
export function nearStar(turn: number): Vector | undefined {
  const spot = starSpot()
  if (spot === undefined) return undefined
  if (clear?.round !== spot) clear = { round: spot, places: clearRound(spot) }
  const { places } = clear
  return places[turn % places.length] ?? { ...spot, z: spot.z + 10 }
}

/** clearRound finds up to twelve places that nothing parts from the spot. */
function clearRound(spot: Vector): Vector[] {
  const places: Vector[] = []
  const eye = { ...spot, z: spot.z + 60 }
  for (const ring of rings) {
    for (let step = 0; step < 12 && places.length < 12; step++) {
      const angle = (step * Math.PI) / 6
      const x = spot.x + ring * Math.cos(angle)
      const y = spot.y + ring * Math.sin(angle)
      const street = streetUnder({ x, y, z: spot.z })
      if (street === undefined || Math.abs(street.z - spot.z) > 100) continue
      const way = trace({
        start: eye,
        end: { x, y, z: eye.z },
        layers: Layers.solid,
      })
      if (way !== undefined && !('hit' in way)) {
        places.push({ ...street, z: street.z + 10 })
      }
    }
  }
  log(`${places.length} places to stand round the star`)
  return places
}

/**
 * depth is how far from the middle a point lies on the way to the nearer
 * base: 0 in the middle, 1 at a base.
 */
export function depth(at: Vector): number {
  if (field === undefined) return 0
  const along =
    (at.x - field.middle.x) * field.toward.x +
    (at.y - field.middle.y) * field.toward.y
  return Math.abs(along) / field.half
}
