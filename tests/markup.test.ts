import { expect, test } from 'vitest'
import { chunkMarkup, linesToMarkup, stripMarkup } from '../src/import/markup'
import { L } from './helpers'

test('linesToMarkup wraps formatted runs in fixed tag order and keeps plain text plain', () => {
  const text = linesToMarkup([
    L('Câu 1: Thủ đô?'),
    L('A. ', { text: 'Hà', bold: true, underline: true }, { text: ' Nội', bold: true, underline: true }),
    L('B. ', { text: 'Huế', color: 'FF0000' }, ' và ', { text: 'Vinh', highlight: true }),
    L('C. ', { text: 'Đà Nẵng', color: '000000' }),
  ])
  expect(text).toBe([
    'Câu 1: Thủ đô?',
    'A. [b][u]Hà Nội[/u][/b]',
    'B. [c=#FF0000]Huế[/c] và [h]Vinh[/h]',
    'C. Đà Nẵng',
  ].join('\n'))
})

test('linesToMarkup: the most common colour is the default; list labels are prefixed; blank lines dropped', () => {
  const text = linesToMarkup([
    { ...L({ text: 'chó', color: '333333' }, { text: ' - con chó', color: '333333' }), list: { label: '1.' } },
    L(' '),
    L({ text: 'mèo', color: '#00AA00' }, { text: ' - con mèo', color: '333333' }),
  ])
  expect(text).toBe('1. chó - con chó\n[c=#00AA00]mèo[/c] - con mèo')
})

test('whitespace-only formatted spans are not wrapped', () => {
  expect(linesToMarkup([L('a', { text: ' ', underline: true }, 'b')])).toBe('a b')
})

test('stripMarkup removes tags', () => {
  expect(stripMarkup('[b][u]Câu 2[/u][/b]: [c=#FF0000]x[/c]')).toBe('Câu 2: x')
})

test('chunkMarkup never splits a question block and covers every line', () => {
  const block = (n: number) => [`Câu ${n}: hỏi ${n}?`, 'A. a', 'B. b', 'C. c', 'D. d', 'Đáp án: A']
  const all = Array.from({ length: 100 }, (_, i) => block(i + 1)).flat()
  const chunks = chunkMarkup(all.join('\n'), 'mcq', 100)
  expect(chunks.length).toBeGreaterThan(5)
  expect(chunks.join('\n')).toBe(all.join('\n'))
  for (const c of chunks) {
    expect(c.split('\n')[0]).toMatch(/^Câu \d+:/)
    expect(c.split('\n').length).toBeLessThanOrEqual(100)
  }
})

test('chunkMarkup flashcards: 1000 lines at 400 → 3 chunks; mcq without question starts falls back to size', () => {
  const lines = Array.from({ length: 1000 }, (_, i) => `w${i} - m${i}`).join('\n')
  const chunks = chunkMarkup(lines, 'flashcard', 400)
  expect(chunks.map((c) => c.split('\n').length)).toEqual([400, 400, 200])
  expect(chunkMarkup(lines, 'mcq', 400)).toHaveLength(3)
  expect(chunkMarkup('', 'mcq')).toEqual([])
  expect(chunkMarkup('a\nb', 'mcq')).toEqual(['a\nb'])
})

test('chunkMarkup recognises tagged and bare-numbered question starts', () => {
  const lines = ['intro', ...Array.from({ length: 8 }, (_, i) => [`[b]${i + 1}.[/b] hỏi`, 'A. x', 'B. y']).flat()]
  const chunks = chunkMarkup(lines.join('\n'), 'mcq', 7)
  expect(chunks[1].startsWith('[b]')).toBe(true)
  expect(chunks.join('\n')).toBe(lines.join('\n'))
})
