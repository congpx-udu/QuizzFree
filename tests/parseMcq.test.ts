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

  test('question numbering variants ("Câu" style)', () => {
    const opts = ['A. a', 'B. b', 'C. c', 'D. d', 'Đáp án: A']
    const r = parseMcq(lines('Câu 1. một?', ...opts, 'Câu hỏi 2: hai?', ...opts, 'CÂU 3: ba?', ...opts))
    expect(r.map((q) => q.text)).toEqual(['một?', 'hai?', 'ba?'])
    expect(r.every((q) => q.correctIndex === 0)).toBe(true)
  })

  test('question numbering variants (bare numbers)', () => {
    const opts = ['A. a', 'B. b', 'C. c', 'D. d', 'Đáp án: A']
    const r = parseMcq(lines('1. một?', ...opts, '2) hai?', ...opts))
    expect(r.map((q) => q.text)).toEqual(['một?', 'hai?'])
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

describe('review fixes', () => {
  test('C1: long numbered question (>3 lines before A) does not swallow the rest; answers not overwritten', () => {
    const r = parseMcq(lines('1. Q1?', 'A. a', 'B. b', 'Đáp án: A', '2. Read:', 'l1', 'l2', 'l3', 'A. x', 'B. y', 'Đáp án: B', '3. Q3?', 'A. m', 'B. n', 'Đáp án: B'))
    expect(r.map((q) => [q.text, q.options, q.correctIndex])).toEqual([
      ['Q1?', ['a', 'b'], 0],
      ['Read: l1 l2 l3', ['x', 'y'], 1],
      ['Q3?', ['m', 'n'], 1],
    ])
  })
  test('C1: numbering restarts per section', () => {
    const r = parseMcq(lines('1. a?', 'A. x', 'B. y', 'Đáp án: A', 'PHẦN II', '1. b?', 'A. x', 'B. y', 'Đáp án: B'))
    expect(r.map((q) => q.correctIndex)).toEqual([0, 1])
  })
  test('C1: a second answer line for the same question warns instead of overwriting', () => {
    const r = parseMcq(lines('Câu 1: x?', 'A. a', 'B. b', 'Đáp án: A', 'Đáp án: B'))
    expect(r[0].correctIndex).toBe(0)
    expect(r[0].warnings).toContain('answer-conflict')
  })
  test('I1: dialogue lines "A: / B:" stay in the question text', () => {
    const r = parseMcq(lines('Câu 1: Choose the best response.', 'A: Would you like some tea?', 'B: ______', 'A. Yes, please', 'B. No, I am', 'C. I like it', 'D. Sure, I do', 'Đáp án: A'))
    expect(r[0]).toEqual({
      text: 'Choose the best response. A: Would you like some tea? B: ______',
      options: ['Yes, please', 'No, I am', 'I like it', 'Sure, I do'], correctIndex: 0, warnings: [],
    })
  })
  test('I2: numbered statements inside a "Câu N" question stay in the question', () => {
    const r = parseMcq(lines('Câu 1: Cho các phát biểu sau:', '1. Nước sôi ở 100 độ.', '2. Trái đất quay.', '3. Mặt trời mọc ở hướng tây.', 'Số phát biểu đúng là', 'A. 1', 'B. 2', 'C. 3', 'Đáp án: B'))
    expect(r).toHaveLength(1)
    expect(r[0].text).toBe('Cho các phát biểu sau: 1. Nước sôi ở 100 độ. 2. Trái đất quay. 3. Mặt trời mọc ở hướng tây. Số phát biểu đúng là')
    expect(r[0].correctIndex).toBe(1)
  })
  test('I3: bold labels on every option do not hide a bold answer', () => {
    const r = parseMcq([
      L('Câu 1: x?'),
      L({ text: 'A.', bold: true }, ' a'), L({ text: 'B.', bold: true }, { text: ' Hà Nội', bold: true }),
      L({ text: 'C.', bold: true }, ' c'), L({ text: 'D.', bold: true }, ' d'),
    ])
    expect(r[0].correctIndex).toBe(1)
    expect(r[0].warnings).toEqual([])
  })
  test.each(['Đáp án đúng: B', 'Đáp án đúng là: B', 'Đáp án là B', 'Chọn B'])('I4: answer line variant "%s"', (line) => {
    const r = parseMcq(lines('Câu 1: x?', 'A. a', 'B. b', 'C. c', 'D. 4', line))
    expect(r[0].options).toEqual(['a', 'b', 'c', '4'])
    expect(r[0].correctIndex).toBe(1)
  })
  test('I4: answer written at the end of the last option line', () => {
    const r = parseMcq(lines('Câu 1: x?', 'A. a', 'B. b', 'C. c', 'D. d    Đáp án: C'))
    expect(r[0].options).toEqual(['a', 'b', 'c', 'd'])
    expect(r[0].correctIndex).toBe(2)
  })
  test('I4: unrecognised "Đáp án…" line never leaks into an option', () => {
    const r = parseMcq(lines('Câu 1: x?', 'A. a', 'B. b', 'Đáp án: 1-A'))
    expect(r[0].options).toEqual(['a', 'b'])
    expect(r[0].warnings).toContain('no-answer')
  })
})
