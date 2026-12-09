import { describe, test, expect } from 'vitest'
import { parseMcq } from '../src/import/parseMcq'
import { L, lines } from './helpers'

const q1 = (marks: Partial<Record<'A' | 'B' | 'C' | 'D', object>> = {}) => [
  L({ text: 'Câu 1: ', bold: true }, 'Thủ đô của Việt Nam là thành phố nào?'),
  L({ text: 'A. Hồ Chí Minh', ...(marks.A ?? {}) }),
  L({ text: 'B. Hà Nội', ...(marks.B ?? {}) }),
  L({ text: 'C. Đà Nẵng', ...(marks.C ?? {}) }),
  L({ text: 'D. Huế', ...(marks.D ?? {}) }),
]

describe('parseMcq', () => {
  test('basic with "Đáp án: B" line', () => {
    const r = parseMcq([...q1(), L({ text: 'Đáp án: B', bold: true })])
    expect(r).toEqual([
      { text: 'Thủ đô của Việt Nam là thành phố nào?', options: ['Hồ Chí Minh', 'Hà Nội', 'Đà Nẵng', 'Huế'], correctIndex: 1, warnings: [] },
    ])
  })

  test.each([
    ['underline', { underline: true }],
    ['bold', { bold: true }],
    ['color', { color: 'FF0000' }],
    ['highlight', { highlight: true }],
  ])('%s marks answer', (_n, mark) => {
    const r = parseMcq(q1({ C: mark }))
    expect(r[0].correctIndex).toBe(2)
    expect(r[0].warnings).toEqual([])
  })

  test('bold "Câu 1:" label is not a mark', () => {
    const r = parseMcq(q1())
    expect(r[0].correctIndex).toBeNull()
    expect(r[0].warnings).toEqual(['no-answer'])
  })

  test('all options equally bold → no-answer', () => {
    const b = { bold: true }
    const r = parseMcq(q1({ A: b, B: b, C: b, D: b }))
    expect(r[0].correctIndex).toBeNull()
    expect(r[0].warnings).toEqual(['no-answer'])
  })

  test('two marked → multiple-marked', () => {
    const r = parseMcq(q1({ A: { underline: true }, C: { underline: true } }))
    expect(r[0].correctIndex).toBeNull()
    expect(r[0].warnings).toEqual(['multiple-marked'])
  })

  test('answer line conflicts with mark → line wins + warning', () => {
    const r = parseMcq([...q1({ C: { underline: true } }), L('Đáp án: B')])
    expect(r[0].correctIndex).toBe(1)
    expect(r[0].warnings).toEqual(['answer-conflict'])
  })

  test.each([
    ['đáp án : b', 1],
    ['ĐA: C.', 2],
    ['Answer: d', 3],
  ])('answer line variant %s', (line, idx) => {
    expect(parseMcq([...q1(), L(line)])[0].correctIndex).toBe(idx)
  })

  test('inline options on one line', () => {
    const r = parseMcq([
      L('Câu 1: 1 + 1 = ?'),
      L('A. 1   ', { text: 'B. 2', underline: true }, '   C. 3   D. 4'),
    ])
    expect(r[0].options).toEqual(['1', '2', '3', '4'])
    expect(r[0].correctIndex).toBe(1)
  })

  test('inline options separated by tab', () => {
    const r = parseMcq([L('Câu 1: x?'), L('A. 1\tB. 2\tC. 3\tD. 4'), L('Đáp án: D')])
    expect(r[0].options).toEqual(['1', '2', '3', '4'])
  })

  test('label alone marked', () => {
    const r = parseMcq([
      L('Câu 1: x?'), L('A. một'), L('B. hai'), L({ text: 'C.', underline: true }, ' ba'), L('D. bốn'),
    ])
    expect(r[0].correctIndex).toBe(2)
  })

  test('question numbering variants', () => {
    const opts = ['A. a', 'B. b', 'C. c', 'D. d', 'Đáp án: A']
    const r = parseMcq(lines('Câu 1. một?', ...opts, 'Câu hỏi 2: hai?', ...opts, '3. ba?', ...opts, '4) bốn?', ...opts))
    expect(r.map((q) => q.text)).toEqual(['một?', 'hai?', 'ba?', 'bốn?'])
    expect(r.every((q) => q.correctIndex === 0)).toBe(true)
  })

  test('multi-line question and option continuation', () => {
    const r = parseMcq(lines('Câu 1: Dòng một', 'dòng hai?', 'A. đáp', 'án dài', 'B. b', 'C. c', 'D. d', 'Đáp án: A'))
    expect(r[0].text).toBe('Dòng một dòng hai?')
    expect(r[0].options[0]).toBe('đáp án dài')
  })

  test('header lines before first question ignored', () => {
    const r = parseMcq([
      L({ text: 'ĐỀ TRẮC NGHIỆM – ĐÁP ÁN GHI BÊN DƯỚI', bold: true }),
      L('Đáp án đúng ghi ở dòng "Đáp án: X" dưới mỗi câu'),
      ...q1(),
      L('Đáp án: B'),
    ])
    expect(r).toHaveLength(1)
    expect(r[0].correctIndex).toBe(1)
    expect(r[0].warnings).toEqual([])
  })

  test('mid-sentence "A." / "C." not split', () => {
    const r = parseMcq(lines(
      'Câu 1: Vitamin A. có trong thực phẩm nào?',
      'A. Nước sôi ở 100 độ C. thường', 'B. b', 'C. c', 'D. d', 'Đáp án: A',
    ))
    expect(r[0].text).toBe('Vitamin A. có trong thực phẩm nào?')
    expect(r[0].options).toEqual(['Nước sôi ở 100 độ C. thường', 'b', 'c', 'd'])
  })

  test('numbered line inside answers is not a new question unless sequential', () => {
    const r = parseMcq(lines('Câu 1: x?', 'A. a', 'B. b', 'C. c', 'D. d', 'Đáp án: A', 'Câu 2: y?', 'A. 5. năm', 'B. b', 'Đáp án: B'))
    expect(r).toHaveLength(2)
    expect(r[1].options[0]).toBe('5. năm')
  })

  test('too few options', () => {
    const r = parseMcq(lines('Câu 1: x?', 'A. chỉ một', 'Đáp án: A'))
    expect(r[0].warnings).toContain('too-few-options')
  })

  test('empty question text', () => {
    const r = parseMcq(lines('Câu 1:', 'A. a', 'B. b', 'Đáp án: A'))
    expect(r[0].warnings).toContain('empty-question')
  })
})

test('Word list labels are prepended before parsing', () => {
  const li = (label: string, ...p: Parameters<typeof L>) => ({ ...L(...p), list: { label } })
  const r = parseMcq([li('Câu 1:', 'x?'), li('A.', 'một'), li('B.', { text: 'hai', underline: true }), li('C.', 'ba'), li('D.', 'bốn')])
  expect(r[0]).toEqual({ text: 'x?', options: ['một', 'hai', 'ba', 'bốn'], correctIndex: 1, warnings: [] })
})
