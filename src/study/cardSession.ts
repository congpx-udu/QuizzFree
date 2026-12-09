import type { Card } from '../types'
import { shuffle } from './shuffle'

export interface CardItem { cardId: string; front: string; back: string }

export function buildCardQueue(
  cards: Card[],
  opts: { shuffle: boolean; onlyUnknown: boolean; reverse: boolean },
  rng: () => number = Math.random,
): CardItem[] {
  let cs = opts.onlyUnknown ? cards.filter((c) => !c.known) : cards
  if (opts.shuffle) cs = shuffle(cs, rng)
  return cs.map((c) => ({ cardId: c.id, front: opts.reverse ? c.back : c.front, back: opts.reverse ? c.front : c.back }))
}
