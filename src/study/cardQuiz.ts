import type { Card } from '../types'
import type { QuizItem } from './quizSession'
import { shuffle } from './shuffle'

/**
 * Multiple-choice quiz from a flashcard deck: show one side, pick the other side among up to 4 options.
 * Wrong options are other cards' answers (distinct text). Cards with an empty side are skipped.
 */
export function buildCardQuiz(
  cards: Card[],
  opts: { shuffle: boolean; reverse: boolean; onlyIds?: string[] },
  rng: () => number = Math.random,
): QuizItem[] {
  const usable = cards
    .map((c) => ({ id: c.id, q: (opts.reverse ? c.back : c.front).trim(), a: (opts.reverse ? c.front : c.back).trim() }))
    .filter((c) => c.q && c.a)
  const answers = [...new Set(usable.map((c) => c.a))]
  if (answers.length < 2) return []
  let pool = opts.onlyIds ? usable.filter((c) => opts.onlyIds!.includes(c.id)) : usable
  if (opts.shuffle) pool = shuffle(pool, rng)
  return pool.map((c) => {
    const wrong = shuffle(answers.filter((a) => a !== c.a), rng).slice(0, 3)
    const options = shuffle([c.a, ...wrong], rng)
    return { questionId: c.id, kind: 'choice' as const, text: c.q, options, correctIndex: options.indexOf(c.a), answer: c.a }
  })
}
