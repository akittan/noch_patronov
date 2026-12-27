// cards is the sack: every gift and every piece of coal, and what each one
// does to a hero. Change numbers here to rebalance the mode.
import type { Player } from 'modlock'

import { setEffect } from './effects'
import { giveOneOf } from './items'

/** Card is one thing a player can pull out of the sack. */
export interface Card {
  /** id is the word the host types after a player's name. */
  readonly id: string
  readonly title: string
  readonly good: boolean
  /** give applies the card and says what happened, or undefined if it could not. */
  readonly give: (player: Player) => string | undefined
}

/** effectSeconds is how long a buff or debuff lasts. */
const effectSeconds = 90

/** giftItems are passive 3200-soul items that suit any hero. */
const giftItems: readonly (readonly [name: string, title: string])[] = [
  ['upgrade_berserker', 'Berserker'],
  ['upgrade_headhunter', 'Headhunter'],
  ['upgrade_hollow_point_rounds', 'Hollow Point'],
  ['upgrade_sharpshooter', 'Sharpshooter'],
  ['upgrade_chonky', 'Fortitude'],
  ['upgrade_boxing_glove', 'Lifestrike'],
]

export const cards: readonly Card[] = [
  {
    id: 'item',
    title: 'Лишний предмет',
    good: true,
    give: (player) => {
      const title = giveOneOf(player, giftItems)
      return title === undefined ? undefined : `Бесплатный ${title}`
    },
  },
  {
    id: 'souls',
    title: 'Мешок душ',
    good: true,
    give: (player) =>
      player.adjustSouls(1500) ? 'Плюс 1500 душ' : undefined,
  },
  {
    id: 'points',
    title: 'Письмо с наставлением',
    good: true,
    give: (player) =>
      player.adjustAbilityPoints(2, 0) ? 'Плюс 2 очка способностей' : undefined,
  },
  {
    id: 'rage',
    title: 'Злая ёлка',
    good: true,
    give: (player) => {
      setEffect(player, 'deal', 1.25, effectSeconds)
      return `Урон +25% на ${effectSeconds} секунд`
    },
  },
  {
    id: 'coat',
    title: 'Тёплая шуба',
    good: true,
    give: (player) => {
      setEffect(player, 'take', 0.75, effectSeconds)
      return `Получаешь на 25% меньше урона ${effectSeconds} секунд`
    },
  },
  {
    id: 'coal',
    title: 'Уголь в стволе',
    good: false,
    give: (player) => {
      setEffect(player, 'deal', 0.75, effectSeconds)
      return `Урон −25% на ${effectSeconds} секунд`
    },
  },
  {
    id: 'hole',
    title: 'Дырявая шуба',
    good: false,
    give: (player) => {
      setEffect(player, 'take', 1.25, effectSeconds)
      return `Получаешь на 25% больше урона ${effectSeconds} секунд`
    },
  },
  {
    id: 'tax',
    title: 'Афер забрала своё',
    good: false,
    give: (player) => {
      const loss = Math.min(800, player.pawn()?.souls ?? 0)
      return loss > 0 && player.adjustSouls(-loss)
        ? `Минус ${loss} душ`
        : undefined
    },
  },
]
