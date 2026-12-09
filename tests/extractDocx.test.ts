import { describe, test, expect } from 'vitest'
import { extractDocx } from '../src/import/extractDocx'
import { parseMcq } from '../src/import/parseMcq'
import { parseFlashcardLines } from '../src/import/parseFlashcards'
import { normalizeDefaultColor } from '../src/import/common'
import { buildDocx, type DocxKind } from './fixtures/build'
import { DEMO_ANSWERS, KANJI, demo } from './demo'
import { L } from './helpers'

describe('extractDocx on demo files', () => {
  test.each(['ben_duoi', 'gach_chan', 'in_dam'])('trac_nghiem_dap_an_%s.docx', async (kind) => {
    const qs = parseMcq(await extractDocx(demo(`trac_nghiem_dap_an_${kind}.docx`)))
    expect(qs).toHaveLength(10)
    expect(qs.map((q) => q.correctIndex)).toEqual(DEMO_ANSWERS)
    expect(qs.flatMap((q) => q.warnings)).toEqual([])
    expect(qs[0].text).toBe('Thủ đô của Việt Nam là thành phố nào?')
    expect(qs[0].options).toEqual(['Hồ Chí Minh', 'Hà Nội', 'Đà Nẵng', 'Huế'])
  })

  test('tu_vung_anh_viet.docx', async () => {
    const cards = parseFlashcardLines(await extractDocx(demo('tu_vung_anh_viet.docx')))
    const ok = cards.filter((c) => !c.warnings.length)
    expect(cards[0].warnings).toEqual(['no-separator'])
    expect(ok[0]).toEqual({ front: 'Định dạng', back: 'tiếng Anh: tiếng Việt', warnings: [] })
    expect(ok.slice(1)).toHaveLength(20)
    expect(ok[1]).toMatchObject({ front: 'apple', back: 'quả táo' })
    expect(ok[20]).toMatchObject({ front: 'morning', back: 'buổi sáng' })
  })

  test('kanji pair-line file', async () => {
    const cards = parseFlashcardLines(await extractDocx(demo(KANJI)))
    expect(cards).toHaveLength(26)
    expect(cards[0]).toEqual({ front: '인간 (人間)', back: '[Nhân gian] Con người, loài người (사람이라는 존재, 특히 사회적 관계 속의 사람)', warnings: [] })
    expect(cards[25].front).toBe('연예인 (演藝人)')
    expect(cards.flatMap((c) => c.warnings)).toEqual([])
  })
})

describe('extractDocx on generated fixtures', () => {
  test.each<DocxKind>(['color', 'highlight', 'shading', 'splitRuns', 'table2x2'])('%s → B correct', async (kind) => {
    const qs = parseMcq(await extractDocx(await buildDocx(kind)))
    expect(qs).toHaveLength(1)
    expect(qs[0].options).toEqual(['Hồ Chí Minh', 'Hà Nội', 'Đà Nẵng', 'Huế'])
    expect(qs[0].correctIndex).toBe(1)
    expect(qs[0].warnings).toEqual([])
  })

  test('numbering labels restored; letters restart per question', async () => {
    const qs = parseMcq(await extractDocx(await buildDocx('numbering')))
    expect(qs.map((q) => [q.text, q.options, q.correctIndex])).toEqual([
      ['Thủ đô của Việt Nam là thành phố nào?', ['Hồ Chí Minh', 'Hà Nội', 'Đà Nẵng', 'Huế'], 1],
      ['1 + 1 = ?', ['1', '2', '3', '4'], 1],
    ])
  })

  test('vocab table → cards', async () => {
    const cards = parseFlashcardLines(await extractDocx(await buildDocx('vocabTable')))
    expect(cards.filter((c) => !c.warnings.length).map((c) => [c.front, c.back])).toEqual([['apple', 'quả táo'], ['dog', 'con chó']])
  })
})

test('normalizeDefaultColor nulls the dominant colour', () => {
  const r = normalizeDefaultColor([L({ text: 'nhiều chữ đen', color: '1F1F1F' }), L({ text: 'đỏ', color: 'FF0000' })])
  expect(r.map((l) => l.spans[0].color)).toEqual([null, 'FF0000'])
})

test('normalizeDefaultColor keeps list info', () => {
  expect(normalizeDefaultColor([{ ...L('x'), list: { label: '1.' } }])[0].list).toEqual({ label: '1.' })
})
