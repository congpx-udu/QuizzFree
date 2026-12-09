import { describe, expect, test } from 'vitest'
import { buildQuiz, respond, scoreQuiz } from '../src/study/quizSession'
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
    const r = [respond(items[0], 0), respond(items[1], 3), null]
    expect(scoreQuiz(items, r)).toEqual({ score: 1, total: 3, wrongQuestionIds: ['2', '3'] })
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

import { buildCardQuiz } from '../src/study/cardQuiz'

describe('card quiz', () => {
  const C = (id: string, front: string, back: string): Card => ({ id, deckId: 'd', order: 0, front, back, known: false, warnings: [] })
  const deck = [C('1', 'apple', 'quả táo'), C('2', 'book', 'quyển sách'), C('3', 'dog', 'con chó'), C('4', 'cat', 'con mèo'), C('5', 'sun', 'mặt trời')]

  test('front → pick meaning, 4 unique options incl. the right one', () => {
    const items = buildCardQuiz(deck, { shuffle: false, reverse: false })
    expect(items).toHaveLength(5)
    const it = items[0]
    expect(it).toMatchObject({ questionId: '1', text: 'apple' })
    expect(it.options).toHaveLength(4)
    expect(new Set(it.options).size).toBe(4)
    expect(it.options[it.correctIndex]).toBe('quả táo')
  })
  test('reverse → show meaning, pick word', () => {
    const it = buildCardQuiz(deck, { shuffle: false, reverse: true })[1]
    expect(it.text).toBe('quyển sách')
    expect(it.options[it.correctIndex]).toBe('book')
  })
  test('small deck uses all other answers; duplicates and empty cards skipped', () => {
    const items = buildCardQuiz([C('1', 'a', 'x'), C('2', 'b', 'y'), C('3', 'c', 'x'), C('4', 'd', '')], { shuffle: false, reverse: false })
    expect(items.map((i) => i.questionId)).toEqual(['1', '2', '3'])
    expect(items[0].options.slice().sort()).toEqual(['x', 'y'])
  })
  test('needs at least 2 distinct answers', () => {
    expect(buildCardQuiz([C('1', 'a', 'x')], { shuffle: false, reverse: false })).toEqual([])
  })
  test('onlyIds', () => {
    expect(buildCardQuiz(deck, { shuffle: true, reverse: false, onlyIds: ['3'] }).map((i) => i.questionId)).toEqual(['3'])
  })
})
