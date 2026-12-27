// outline draws a golden outline round one hero that shows through walls, to
// both teams. It uses the glow every model in the game can have, so guests
// need nothing installed.
import { log, readField, writeField, type FieldType, type FieldValue } from 'modlock'

/** goldBytes is the color with red in the lowest byte, as the game keeps it. */
const goldBytes = 0xff3dc2ff

/** glow is each field of the glow with its value; -1 is both teams. */
const glow: readonly (readonly [string, FieldType, FieldValue])[] = [
  ['m_Glow.m_glowColorOverride', 'uint32', goldBytes],
  ['m_Glow.m_iGlowTeam', 'int32', -1],
  ['m_Glow.m_nGlowRange', 'int32', 0],
  ['m_Glow.m_nGlowRangeMin', 'int32', 0],
  ['m_Glow.m_iGlowType', 'int32', 3],
  ['m_Glow.m_bGlowing', 'bool', true],
]

/** worn is the hero that has the outline and the values it had before. */
let worn: { entity: number; before: (FieldValue | undefined)[] } | undefined

/**
 * outline keeps the outline on one hero, or takes it off with undefined. It
 * returns whether the hero has it. Call it often: the game may reset a glow.
 */
export function outline(entity: number | undefined): boolean {
  if (worn !== undefined && worn.entity !== entity) {
    const { entity: old, before } = worn
    glow.forEach(([field, type], index) => {
      const value = before[index]
      if (value !== undefined) {
        writeField(old, 'CBaseModelEntity', field, type, value)
      }
    })
    worn = undefined
  }
  if (entity === undefined) return false

  const present = glow.map(([field, type]) =>
    readField(entity, 'CBaseModelEntity', field, type),
  )
  const fresh = worn === undefined
  if (fresh) worn = { entity, before: present }
  let all = true
  glow.forEach(([field, type, value], index) => {
    if (present[index] === value) return
    all = writeField(entity, 'CBaseModelEntity', field, type, value) && all
  })
  if (fresh) log(`outline on ${entity}:`, all ? 'taken' : 'refused')
  return all
}

/** forgetOutline drops the record after a map change took the hero away. */
export function forgetOutline(): void {
  worn = undefined
}
