import type { Question } from '../types'
import { shuffle } from './shuffle'

/** choice = option buttons, truefalse = judge one shown answer, type = type the answer, select = dropdown. */
export type QuizKind = 'choice' | 'truefalse' | 'type' | 'select'
export const QUIZ_KINDS: QuizKind[] = ['choice', 'truefalse', 'type', 'select']

export interface QuizItem {
  questionId: string
  kind: QuizKind
  text: string
  /** choice/select: the options; truefalse: ['Đúng', 'Sai']; type: the original options (unused in UI). */
  options: string[]
  correctIndex: number
  /** The correct answer text. */
  answer: string
  /** truefalse only: the answer shown to be judged. */
  candidate?: string
}

export interface QuizResponse { correct: boolean; given: string; nearMiss?: boolean }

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
    const options = order.map((i) => q.options[i])
    const correctIndex = order.indexOf(q.correctIndex!)
    return { questionId: q.id, kind: 'choice', text: q.text, options, correctIndex, answer: options[correctIndex] }
  })
}

/** Give each item one of the chosen kinds, spread evenly in a random rotation. */
export function assignKinds(items: QuizItem[], kinds: QuizKind[], rng: () => number = Math.random): QuizItem[] {
  const list = kinds.length ? kinds : (['choice'] as QuizKind[])
  const rotation = shuffle(list, rng)
  return items.map((it, i) => {
    const kind = rotation[i % rotation.length]
    if (kind !== 'truefalse') return { ...it, kind }
    const wrong = it.options.filter((_, k) => k !== it.correctIndex)
    const showRight = wrong.length === 0 || rng() < 0.5
    const candidate = showRight ? it.answer : wrong[Math.floor(rng() * wrong.length)]
    return { ...it, kind, candidate, options: ['Đúng', 'Sai'], correctIndex: showRight ? 0 : 1 }
  })
}

const norm = (s: string) =>
  s.normalize('NFC').toLowerCase().replace(/[.,;:!?"'“”‘’()[\]{}…]/g, ' ').replace(/\s+/g, ' ').trim()
const noMarks = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').normalize('NFC')

/** Accepted spellings: the whole answer, the answer without (…)/[…], the bracket contents, and its , ; / parts. */
function acceptedAnswers(answer: string): string[] {
  const out = new Set<string>([answer])
  const brackets = [...answer.matchAll(/[[(]([^\])]+)[\])]/g)].map((m) => m[1])
  const stripped = answer.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
  out.add(stripped)
  for (const part of [stripped, ...brackets].flatMap((p) => p.split(/[,;/]/))) out.add(part)
  for (const b of brackets) out.add(b)
  return [...out].map(norm).filter(Boolean)
}

export function checkTyped(input: string, answer: string): { correct: boolean; nearMiss: boolean } {
  const given = norm(input)
  if (!given) return { correct: false, nearMiss: false }
  const accepted = acceptedAnswers(answer)
  if (accepted.includes(given)) return { correct: true, nearMiss: false }
  if (accepted.map(noMarks).includes(noMarks(given))) return { correct: true, nearMiss: true }
  return { correct: false, nearMiss: false }
}

/** value: option index for choice/select/truefalse, typed text for type. */
export function respond(item: QuizItem, value: number | string): QuizResponse {
  if (item.kind === 'type') {
    const r = checkTyped(String(value), item.answer)
    return r.nearMiss ? { correct: r.correct, given: String(value), nearMiss: true } : { correct: r.correct, given: String(value) }
  }
  const k = Number(value)
  return { correct: k === item.correctIndex, given: item.options[k] ?? '' }
}

export function scoreQuiz(items: QuizItem[], responses: (QuizResponse | null)[]) {
  const wrong = items.filter((_, i) => !responses[i]?.correct).map((it) => it.questionId)
  return { score: items.length - wrong.length, total: items.length, wrongQuestionIds: wrong }
}
