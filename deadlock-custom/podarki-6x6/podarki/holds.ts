// holds keeps the game's modifier states, such as endless stamina, on heroes.
// Several rules can want states at once; each names its own, and a hero that
// respawns gets them again.
import { holdModifierState } from 'modlock'

/** wants maps a rule to the states it wants, by hero entity. */
const wants = new Map<string, Map<number, readonly string[]>>()

/** held maps each hero entity to the states held on it now. */
let held = new Map<number, Set<string>>()

/** want replaces the states one rule holds; an empty map releases them. */
export function want(
  rule: string,
  states: Map<number, readonly string[]>,
): void {
  wants.set(rule, states)

  // Gather what every rule wants now.
  const next = new Map<number, Set<string>>()
  for (const heroes of wants.values()) {
    for (const [entity, names] of heroes) {
      const all = next.get(entity) ?? new Set<string>()
      for (const name of names) all.add(name)
      next.set(entity, all)
    }
  }

  // Release what nobody wants, then hold what is new. A state the game
  // refused is not kept, so the next call tries it again.
  for (const [entity, names] of held) {
    for (const name of names) {
      if (!next.get(entity)?.has(name)) holdModifierState(entity, name, false)
    }
  }
  for (const [entity, names] of next) {
    for (const name of names) {
      if (held.get(entity)?.has(name)) continue
      if (!holdModifierState(entity, name, true)) names.delete(name)
    }
  }
  held = next
}

/** forgetHolds drops the record after a map change took the heroes away. */
export function forgetHolds(): void {
  wants.clear()
  held = new Map()
}
