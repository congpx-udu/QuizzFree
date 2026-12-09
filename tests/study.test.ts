import { describe, expect, test } from 'vitest'
import { buildQuiz, scoreQuiz } from '../src/study/quizSession'
import { buildCardQueue } from '../src/study/cardSession'
import type { Card, Question } from '../src/types'

const Q = (id: string, correctIndex: number | null): Question => ({ id, deckId: 'd', order: 0, text: id, options: ['a', 'b', 'c', 'd'], correctIndex, warnings: [] })
const seq = (...xs: number[]) => { let i = 0; return () => xs[i++ % xs.length] }

describe('quiz', () => {
  test('skips unresolved questions', () => {
    expect(buildQuiz([Q('1', 0), Q('2', null)], { shuffleQuestions: false, shuffleOptions: false }).map((x) => x.questionId)).toEqual(['1'])
  })
  test('shuffled options keep the right answer', () => {
    const [it] = buildQuiz([Q('1', 2)], { shuffleQuestions: false, shuffleOptions: true }, seq(0.1, 0.9, 0.5, 0.3))
    expect(it.options.slice().sort()).toEqual(['a', 'b', 'c', 'd'])
    expect(it.options[it.correctIndex]).toBe('c')
  })
  test('onlyIds filters', () => {
    expect(buildQuiz([Q('1', 0), Q('2', 1)], { shuffleQuestions: true, shuffleOptions: false, onlyIds: ['2'] }).map((x) => x.questionId)).toEqual(['2'])
  })
  test('score; unanswered counts as wrong', () => {
    const items = buildQuiz([Q('1', 0), Q('2', 1), Q('3', 2)], { shuffleQuestions: false, shuffleOptions: false })
    expect(scoreQuiz(items, [0, 3, null])).toEqual({ score: 1, total: 3, wrongQuestionIds: ['2', '3'] })
  })
})

describe('cards', () => {
  const C = (id: string, known: boolean): Card => ({ id, deckId: 'd', order: 0, front: `f${id}`, back: `b${id}`, known, warnings: [] })
  test('onlyUnknown + reverse', () => {
    expect(buildCardQueue([C('1', true), C('2', false)], { shuffle: false, onlyUnknown: true, reverse: true }))
      .toEqual([{ cardId: '2', front: 'b2', back: 'f2' }])
  })
  test('shuffle keeps all cards', () => {
    const q = buildCardQueue([C('1', false), C('2', false), C('3', false)], { shuffle: true, onlyUnknown: false, reverse: false }, seq(0.9, 0.1))
    expect(q.map((x) => x.cardId).sort()).toEqual(['1', '2', '3'])
  })
})
