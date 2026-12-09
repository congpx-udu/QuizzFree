import type { Question } from '../types'
import { shuffle } from './shuffle'

export interface QuizItem { questionId: string; text: string; options: string[]; correctIndex: number }

export function buildQuiz(
  questions: Question[],
  opts: { shuffleQuestions: boolean; shuffleOptions: boolean; onlyIds?: string[] },
  rng: () => number = Math.random,
): QuizItem[] {
  let qs = questions.filter((q) => q.correctIndex !== null && q.options.length >= 2)
  if (opts.onlyIds) qs = qs.filter((q) => opts.onlyIds!.includes(q.id))
  if (opts.shuffleQuestions) qs = shuffle(qs, rng)
  return qs.map((q) => {
    const idx = q.options.map((_, i) => i)
    const order = opts.shuffleOptions ? shuffle(idx, rng) : idx
    return { questionId: q.id, text: q.text, options: order.map((i) => q.options[i]), correctIndex: order.indexOf(q.correctIndex!) }
  })
}

export function scoreQuiz(items: QuizItem[], answers: (number | null)[]) {
  const wrong = items.filter((it, i) => answers[i] !== it.correctIndex).map((it) => it.questionId)
  return { score: items.length - wrong.length, total: items.length, wrongQuestionIds: wrong }
}
