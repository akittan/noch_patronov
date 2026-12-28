// panel hangs a few lines of text beside each player's own hero, where only
// that player sees them. The game draws no center text on an unmodded client,
// but it does draw text that stands in the world, and a line that rides the
// hero stays on the screen all the time.
import {
  createEntity,
  fireInput,
  log,
  type Connection,
  type Entity,
} from 'modlock'

/**
 * offset is where the text hangs from the hero's feet: to the left and at
 * head height, away from the crosshair.
 */
const offset = { x: 0, y: 50, z: 95 }

/** fontSize and unitsPerPixel make letters about 6 units tall. */
const fontSize = 48
const unitsPerPixel = 0.125

interface Panel {
  readonly entity: Entity
  /** pawn is the hero it rides; a new hero needs a new panel. */
  readonly pawn: number
  text: string
}

const panels = new Map<number, Panel>()

/**
 * showPanel puts text beside a player's hero, or changes what stands there.
 * A panel keeps the size it was made with.
 */
export function showPanel(who: Connection, text: string, size = 1): void {
  const { slot } = who.player
  const pawn = who.player.pawn()
  const panel = panels.get(slot)
  if (panel !== undefined && panel.pawn === pawn?.entity) {
    if (panel.text === text) return
    if (fireInput(panel.entity.entity, 'SetMessage', { text })) {
      panel.text = text
      return
    }
  }
  hidePanel(slot)
  if (pawn === undefined) return

  const { x, y, z } = pawn.position
  const entity = createEntity({
    designerName: 'point_worldtext',
    subclass: '',
    team: 4,
    position: { x, y, z: z + offset.z },
    facing: { pitch: 0, yaw: pawn.eyeAngles.yaw, roll: 90 },
    keyValues: [
      { key: 'message', value: { text } },
      { key: 'enabled', value: { boolean: true } },
      { key: 'fullbright', value: { integer: 1 } },
      { key: 'font_size', value: { number: fontSize } },
      { key: 'world_units_per_pixel', value: { number: unitsPerPixel * size } },
      { key: 'justify_horizontal', value: { integer: 1 } },
      { key: 'justify_vertical', value: { integer: 0 } },
      { key: 'reorient_mode', value: { integer: 1 } },
    ],
  })
  if (entity === undefined) return
  entity.showOnlyTo([slot])
  fireInput(entity.entity, 'SetMessage', { text })
  const rides = fireInput(
    entity.entity,
    'SetParent',
    { text: '!activator' },
    pawn.entity,
  )
  fireInput(entity.entity, 'SetLocalOrigin', { vector: offset })
  panels.set(slot, { entity, pawn: pawn.entity, text })
  log(`score panel for ${who.name}:`, rides ? 'ok' : 'does not follow')
}

/** hidePanel takes one player's text away, or everyone's. */
export function hidePanel(slot?: number): void {
  for (const [each, { entity }] of panels) {
    if (slot !== undefined && slot !== each) continue
    entity.remove()
    panels.delete(each)
  }
}

/** forgetPanels drops the record after a map change removed everything. */
export function forgetPanels(): void {
  panels.clear()
}
