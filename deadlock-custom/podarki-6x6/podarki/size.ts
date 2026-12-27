// size makes heroes bigger or smaller and gives them their own size back.
import { fireInput, log, readField } from 'modlock'

/** usual maps each resized hero's entity to the scale it had before. */
const usual = new Map<number, number>()

/** resize makes a hero so many times its own size, once until it is undone. */
export function resize(entity: number, times: number): void {
  if (usual.has(entity)) return
  const scale = readField(entity, 'CGameSceneNode', 'm_flAbsScale', 'float32')
  const before = typeof scale === 'number' && scale > 0 ? scale : 1
  usual.set(entity, before)
  const done = fireInput(entity, 'SetScale', { number: before * times })
  log(`size of ${entity} from ${before} to ${before * times}:`, done ? 'ok' : 'refused')
}

/** restoreSizes gives every resized hero the old size back. */
export function restoreSizes(): void {
  for (const [entity, scale] of usual) {
    fireInput(entity, 'SetScale', { number: scale })
  }
  usual.clear()
}

/** forgetSizes drops the record after a map change took the heroes away. */
export function forgetSizes(): void {
  usual.clear()
}
