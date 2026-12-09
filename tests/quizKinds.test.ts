import { describe, expect, test } from 'vitest'
import { assignKinds, buildQuiz, checkTyped, respond } from '../src/study/quizSession'
import type { Question } from '../src/types'

const Q = (id: string): Question => ({ id, deckId: 'd', order: 0, text: `câu ${id}`, options: ['Hà Nội', 'Huế', 'Đà Nẵng', 'Cần Thơ'], correctIndex: 0, warnings: [] })
const seq = (...xs: number[]) => { let i = 0; return () => xs[i++ % xs.length] }
const base = () => buildQuiz([Q('1'), Q('2'), Q('3'), Q('4')], { shuffleQuestions: false, shuffleOptions: false })

describe('assignKinds', () => {
  test('single kind applies to all', () => {
    expect(assignKinds(base(), ['type']).map((i) => i.kind)).toEqual(['type', 'type', 'type', 'type'])
  })
  test('several kinds are all used, evenly', () => {
    const kinds = assignKinds(base(), ['choice', 'truefalse'], seq(0.3, 0.7)).map((i) => i.kind)
    expect(kinds.filter((k) => k === 'choice')).toHaveLength(2)
    expect(kinds.filter((k) => k === 'truefalse')).toHaveLength(2)
  })
  test('true/false: candidate is the answer (→ Đúng) or another option (→ Sai)', () => {
    const [yes] = assignKinds(base().slice(0, 1), ['truefalse'], seq(0.1))
    expect(yes).toMatchObject({ kind: 'truefalse', candidate: 'Hà Nội', options: ['Đúng', 'Sai'], correctIndex: 0 })
    const [no] = assignKinds(base().slice(0, 1), ['truefalse'], seq(0.9, 0.5))
    expect(no.candidate).not.toBe('Hà Nội')
    expect(no.correctIndex).toBe(1)
  })
  test('answer text kept for every kind', () => {
    expect(assignKinds(base(), ['select', 'type']).every((i) => i.answer === 'Hà Nội')).toBe(true)
  })
})

describe('checkTyped', () => {
  test.each([
    ['Hà Nội', 'hà  nội.', true, false],
    ['Hà Nội', 'ha noi', true, true],
    ['Hà Nội', 'Huế', false, false],
    ['[Nhân gian] Con người, loài người (사람이라는 존재)', 'loài người', true, false],
    ['[Nhân gian] Con người, loài người (사람이라는 존재)', 'nhân gian', true, false],
    ['인간 (人間)', '인간', true, false],
    ['Lời chào hỏi; quản lý nhân sự', 'quản lý nhân sự', true, false],
    ['apple', '', false, false],
  ])('%s ← %s', (answer, input, correct, nearMiss) => {
    expect(checkTyped(input, answer)).toEqual({ correct, nearMiss })
  })
})

describe('respond', () => {
  test('choice / select by index, type by text, truefalse by index', () => {
    const [c, s, t, tf] = assignKinds(base(), ['choice', 'select', 'type', 'truefalse'], seq(0.1))
    const byKind = Object.fromEntries([c, s, t, tf].map((i) => [i.kind, i]))
    expect(respond(byKind.choice, 0)).toEqual({ correct: true, given: 'Hà Nội' })
    expect(respond(byKind.select, 1)).toEqual({ correct: false, given: 'Huế' })
    expect(respond(byKind.type, 'ha noi')).toEqual({ correct: true, given: 'ha noi', nearMiss: true })
    expect(respond(byKind.truefalse, byKind.truefalse.correctIndex).correct).toBe(true)
  })
})
