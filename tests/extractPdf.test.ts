import { describe, test, expect } from 'vitest'
import { extractPdf } from '../src/import/extractPdf'
import { parseMcq } from '../src/import/parseMcq'
import { parseFlashcardLines } from '../src/import/parseFlashcards'
import { buildPdf } from './fixtures/build'
import { DEMO_ANSWERS, demo } from './demo'

describe('extractPdf on demo files', () => {
  test.each(['ben_duoi', 'gach_chan', 'in_dam'])('trac_nghiem_dap_an_%s.pdf', async (kind) => {
    const qs = parseMcq(await extractPdf(demo(`trac_nghiem_dap_an_${kind}.pdf`)))
    expect(qs).toHaveLength(10)
    expect(qs.map((q) => q.correctIndex)).toEqual(DEMO_ANSWERS)
    expect(qs.flatMap((q) => q.warnings)).toEqual([])
    expect(qs[0].text).toBe('Thủ đô của Việt Nam là thành phố nào?')
    expect(qs[0].options).toEqual(['Hồ Chí Minh', 'Hà Nội', 'Đà Nẵng', 'Huế'])
  })

  test('tu_vung_anh_viet.pdf', async () => {
    const ok = parseFlashcardLines(await extractPdf(demo('tu_vung_anh_viet.pdf'))).filter((c) => !c.warnings.length)
    expect(ok.slice(1)).toHaveLength(20)
    expect(ok[1]).toMatchObject({ front: 'apple', back: 'quả táo' })
    expect(ok[20]).toMatchObject({ front: 'morning', back: 'buổi sáng' })
  })
})

describe('extractPdf on generated fixtures', () => {
  test('red text marks answer', async () => {
    const qs = parseMcq(await extractPdf(await buildPdf('color')))
    expect(qs[0]).toEqual({ text: 'What is 1 + 1?', options: ['one', 'two', 'three', 'four'], correctIndex: 1, warnings: [] })
  })
  test('highlight annotation marks answer', async () => {
    expect(parseMcq(await extractPdf(await buildPdf('highlightAnnot')))[0].correctIndex).toBe(2)
  })
  test('I6: a page-wide separator rule under the last option is not an underline', async () => {
    const [q] = parseMcq(await extractPdf(await buildPdf('ruleUnderLast')))
    expect(q.correctIndex).toBe(1)
    expect(q.warnings).toEqual([])
  })
  test('image-only page → no lines', async () => {
    expect(await extractPdf(await buildPdf('noText'))).toEqual([])
  })
})
