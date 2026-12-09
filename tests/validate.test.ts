import { expect, test } from 'vitest'
import { cardWarnings, questionWarnings } from '../src/import/validate'

const q = { text: 'x?', options: ['a', 'b'], correctIndex: null as number | null, warnings: ['multiple-marked' as const] }

test('picking an answer clears answer warnings', () => {
  expect(questionWarnings({ ...q, correctIndex: 1 })).toEqual([])
})
test('unresolved keeps multiple-marked, else no-answer', () => {
  expect(questionWarnings(q)).toEqual(['multiple-marked'])
  expect(questionWarnings({ ...q, warnings: [] })).toEqual(['no-answer'])
})
test('answer-conflict kept until user picks', () => {
  expect(questionWarnings({ ...q, correctIndex: 0, warnings: ['answer-conflict'] }, false)).toEqual(['answer-conflict'])
  expect(questionWarnings({ ...q, correctIndex: 0, warnings: ['answer-conflict'] }, true)).toEqual([])
})
test('structure warnings', () => {
  expect(questionWarnings({ text: ' ', options: ['a'], correctIndex: 0, warnings: [] })).toEqual(['too-few-options', 'empty-question'])
  expect(questionWarnings({ ...q, correctIndex: 5, warnings: [] })).toEqual(['no-answer'])
})
test('card warnings', () => {
  expect(cardWarnings({ front: 'a', back: 'b' })).toEqual([])
  expect(cardWarnings({ front: 'a', back: '' })).toEqual(['empty-side'])
})
