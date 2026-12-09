import { describe, test, expect } from 'vitest'
import { parseFlashcardLines, parsePastedCards } from '../src/import/parseFlashcards'
import { L, lines } from './helpers'

describe('parsePastedCards', () => {
  test('splits at first colon', () => {
    expect(parsePastedCards('ratio : tỉ lệ: a chia b')).toEqual([{ front: 'ratio', back: 'tỉ lệ: a chia b', warnings: [] }])
  })
  test('trims, skips blank lines, handles CRLF', () => {
    expect(parsePastedCards('apple: quả táo\r\n\r\n book :quyển sách \r\n')).toEqual([
      { front: 'apple', back: 'quả táo', warnings: [] },
      { front: 'book', back: 'quyển sách', warnings: [] },
    ])
  })
  test('line without colon → no-separator', () => {
    expect(parsePastedCards('hello')).toEqual([{ front: 'hello', back: '', warnings: ['no-separator'] }])
  })
  test('empty side', () => {
    expect(parsePastedCards(': nghĩa')[0].warnings).toEqual(['empty-side'])
  })
})

describe('parseFlashcardLines', () => {
  test('dominant separator; title with other separator is flagged', () => {
    const r = parseFlashcardLines(lines('TỪ VỰNG ANH – VIỆT', 'apple: quả táo', 'book: quyển sách'))
    expect(r).toEqual([
      { front: 'TỪ VỰNG ANH – VIỆT', back: '', warnings: ['no-separator'] },
      { front: 'apple', back: 'quả táo', warnings: [] },
      { front: 'book', back: 'quyển sách', warnings: [] },
    ])
  })
  test('" - " dominant keeps colon in meaning', () => {
    const r = parseFlashcardLines(lines('well-known - nổi tiếng: dùng cho người', 'cat - con mèo'))
    expect(r[0]).toEqual({ front: 'well-known', back: 'nổi tiếng: dùng cho người', warnings: [] })
  })
  test('tab separator (table rows)', () => {
    const r = parseFlashcardLines([L('apple', '\t', 'quả táo'), L('dog', '\t', 'con chó')])
    expect(r.map((c) => [c.front, c.back])).toEqual([['apple', 'quả táo'], ['dog', 'con chó']])
  })
  test('blank lines skipped', () => {
    expect(parseFlashcardLines(lines('', 'a: b', '   '))).toHaveLength(1)
  })
})

describe('parseFlashcardLines pair mode', () => {
  const li = (t: string) => ({ ...L(t), list: { label: '1.' } })
  test('list lines start cards, title skipped, label not in text', () => {
    const r = parseFlashcardLines([
      L('Bài 1: Gốc 人 (Nhân - Người)'),
      li('인간 (人間)'), L('[Nhân gian] Con người'),
      li('인공 (人工)'), L('[Nhân công] Nhân tạo'), L('dòng thêm'),
    ])
    expect(r).toEqual([
      { front: '인간 (人間)', back: '[Nhân gian] Con người', warnings: [] },
      { front: '인공 (人工)', back: '[Nhân công] Nhân tạo dòng thêm', warnings: [] },
    ])
  })
  test('without list info, odd count drops first line', () => {
    const r = parseFlashcardLines(lines('Tiêu đề', 'a', 'nghĩa a', 'b', 'nghĩa b'))
    expect(r.map((c) => [c.front, c.back])).toEqual([['a', 'nghĩa a'], ['b', 'nghĩa b']])
  })
  test('list item without meaning → empty-side', () => {
    const r = parseFlashcardLines([li('x'), li('y'), L('nghĩa y')])
    expect(r[0].warnings).toEqual(['empty-side'])
  })
})

import { parseFlashcardsWithMode } from '../src/import/parseFlashcards'

test('I5: pair mode is reported so the review screen can ask the user to check alignment', () => {
  expect(parseFlashcardsWithMode(lines('a', 'nghĩa a', 'b', 'nghĩa b')).mode).toBe('pairs')
  expect(parseFlashcardsWithMode(lines('a: x', 'b: y')).mode).toBe('separator')
  const li = { ...L('x'), list: { label: '1.' } }
  expect(parseFlashcardsWithMode([li, L('nghĩa')]).mode).toBe('list')
})
