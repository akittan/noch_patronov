import type { Player } from 'modlock'

/** giveOneOf gives a random item the player lacks and returns its title. */
export function giveOneOf(
  player: Player,
  list: readonly (readonly [name: string, title: string])[],
): string | undefined {
  const owned = new Set(player.abilities().map((ability) => ability.name))
  const free = list.filter(([name]) => !owned.has(name))
  while (free.length > 0) {
    const [picked] = free.splice(Math.floor(Math.random() * free.length), 1)
    if (picked !== undefined && player.giveItem(picked[0])) return picked[1]
  }
  return undefined
}
